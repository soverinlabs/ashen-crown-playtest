import { rulers, type Region } from './courts';
import { receipt } from './war-record';
import { clamp, distance, other } from './data';
import { capacity, hunger, resources, type Resource } from './keep';
import { sidelined } from './loyalty';
import { note } from './politics';
import type { Side } from './types';
import { sides, title, type Seat, type Year } from './year';

export const parleyRules = {
  lifetime: 20,
  cooldown: 45,
  maximum: 100,
  lot: 10,
  defaultGive: 20,
  truce: { durations: [60, 120], word: 3, favor: 2 },
  share: { duration: 120, radius: 12, word: 1, favor: 2 },
  reward: 1,
  wordCap: 10,
  policy: {
    first: 15,
    fight: 14,
    margin: 1.1,
    double: 2,
    peace: 20,
    advantage: 10,
    winterWarning: 180,
    fullStrength: 100,
    need: { gold: 40, food: 90, stone: 40, timber: 50 },
    give: 30,
    request: 20,
    surplus: 10,
    desperate: 15,
    raiderGold: 35,
    personaInterval: 120,
    personaFirst: 45,
  },
  plunder: { range: 4, seconds: 17, retaliation: 9, word: 2, favor: 5 },
} as const;
const rules = parleyRules;
export type Goods = { resource: Resource; amount: number };
export type Terms =
  | { kind: 'trade'; give: Goods; get: Goods }
  | { kind: 'truce'; duration: (typeof rules.truce.durations)[number]; payment?: Goods }
  | { kind: 'share'; mine: Region; yours: Region };
export type Offer = { id: number; side: Side; expires: number; terms: Terms };
export type ParleyOrder =
  | { type: 'parley'; terms: Terms }
  | { type: 'answer'; offer: number; accept: boolean; reason?: string };
type Agreement = { id: number; until: number };
export function newParley() {
  const ledger = () => ({ next: 0, broken: 0, trucesBroken: 0, gained: 0, lost: 0, reply: '' });
  return {
    sequence: 0,
    open: [] as Offer[],
    player: ledger(),
    enemy: ledger(),
    truce: null as (Agreement & { payment?: Goods; payer: Side }) | null,
    share: null as (Agreement & { courts: Record<Side, Region> }) | null,
  };
}
export type Parley = ReturnType<typeof newParley>;

const goods = (item: Goods) => `${item.amount} ${item.resource}`;
export function describe(terms: Terms, incoming = false) {
  if (terms.kind === 'trade')
    return `Give ${goods(incoming ? terms.get : terms.give)} for ${goods(incoming ? terms.give : terms.get)}`;
  if (terms.kind === 'truce')
    return `Truce ${terms.duration}s · ${terms.payment ? `${incoming ? 'receive' : 'pay'} ${goods(terms.payment)}` : 'no payment'}`;
  return `Share ${rules.share.duration}s · You: ${rulers[incoming ? terms.yours : terms.mine].realm} · Veyra: ${rulers[incoming ? terms.mine : terms.yours].realm}`;
}

function valid(item: Goods, step: number) {
  return (
    item &&
    resources.includes(item.resource) &&
    Number.isInteger(item.amount) &&
    item.amount > 0 &&
    item.amount <= rules.maximum &&
    item.amount % step === 0
  );
}
function exchange(terms: Terms, side: Side): [Side, Goods][] {
  if (terms.kind === 'trade')
    return [
      [side, terms.give],
      [other(side), terms.get],
    ];
  if (terms.kind === 'truce' && terms.payment) return [[side, terms.payment]];
  return [];
}
export function termsError(year: Year, side: Side, terms: Terms, accepting = false) {
  const table = year.parley;
  if (!table || !terms) return 'Choose terms.';
  switch (terms.kind) {
    case 'trade':
      if (
        !valid(terms.give, rules.lot) ||
        !valid(terms.get, rules.lot) ||
        terms.give.resource === terms.get.resource
      )
        return `Choose different goods in lots of ${rules.lot}, up to ${rules.maximum}.`;
      break;
    case 'truce':
      if (table.truce) return 'A truce is already in force.';
      if (
        !rules.truce.durations.includes(terms.duration) ||
        (terms.payment !== undefined && !valid(terms.payment, 1))
      )
        return 'Invalid truce length or payment.';
      break;
    case 'share': {
      if (table.share) return 'We are already sharing courts.';
      const mine = year.seats.find((seat) => seat.id === terms.mine);
      const yours = year.seats.find((seat) => seat.id === terms.yours);
      if (!mine || !yours || mine === yours) return 'Choose two different courts.';
      if (
        year.units.some(
          (unit) =>
            (accepting || unit.side === side) &&
            distance(unit, unit.side === side ? yours : mine) <= rules.share.radius,
        )
      )
        return 'Withdraw from the other court’s ring first.';
      break;
    }
    default:
      return 'Unknown terms.';
  }
  for (const [payer, { resource, amount }] of exchange(terms, side)) {
    const recipient = year.realms[other(payer)];
    if ((accepting || payer === side) && year.realms[payer][resource]! < amount)
      return `${title(payer)} cannot spare ${amount} ${resource}.`;
    if (
      (accepting || payer !== side) &&
      recipient[resource]! + amount > capacity(recipient, resource)
    )
      return `${title(other(payer))} cannot store ${amount} ${resource}.`;
  }
  return null;
}
function news(year: Year, text: string) {
  year.news.push({ tick: year.tick, text, parley: true });
}
export function negotiate(year: Year, side: Side, order: ParleyOrder) {
  const table = year.parley;
  if (!table) return 'No parley in this war.';
  const { tick } = year;
  if (order.type === 'parley') {
    if (table.open.some((offer) => offer.side === side)) return 'An offer is still open.';
    if (tick < table[side].next) return `Wait ${table[side].next - tick}s before proposing again.`;
    const error = termsError(year, side, order.terms);
    if (error) return error;
    const terms = structuredClone(order.terms);
    table.open.push({ id: ++table.sequence, side, expires: tick + rules.lifetime, terms });
    table[side].next = tick + rules.cooldown;
    table[side].reply = '';
    news(year, `${title(side)} proposed: ${describe(terms, side === 'enemy')}.`);
    return null;
  }
  const offer = table.open.find((item) => item.id === order.offer && item.side !== side);
  if (
    !offer ||
    typeof order.accept !== 'boolean' ||
    (order.reason !== undefined && typeof order.reason !== 'string')
  )
    return 'No such offer to answer.';
  const { terms, id } = offer;
  if (order.accept) {
    const error = termsError(year, offer.side, terms, true);
    if (error) return error;
    for (const [payer, { resource, amount }] of exchange(terms, offer.side)) {
      year.realms[payer][resource]! -= amount;
      year.realms[other(payer)][resource]! += amount;
      receipt(year, 'player', 'Trade', resource, payer === 'player' ? -amount : amount);
    }
    hunger(year, offer.side);
    if (terms.kind === 'truce') {
      table.truce = {
        id,
        until: tick + terms.duration,
        payer: offer.side,
        ...(terms.payment && { payment: terms.payment }),
      };
    } else if (terms.kind === 'share') {
      const courts =
        offer.side === 'player'
          ? { player: terms.mine, enemy: terms.yours }
          : { player: terms.yours, enemy: terms.mine };
      table.share = { id, until: tick + rules.share.duration, courts };
      for (const unit of year.units) unit.respectShare = id;
    }
  }
  table.open.splice(table.open.indexOf(offer), 1);
  const reply =
    `${title(side)} ${order.accept ? 'accepted' : 'declined'} the ${terms.kind}. ${order.reason ?? ''}`.trim();
  table[offer.side].reply = reply;
  if (order.accept) year.news.push({ tick, parley: true, mark: 'bargain', text: reply });
  else news(year, reply);
  return null;
}

type Favor = (year: Year, seat: Seat, side: Side, amount: number, deed: string) => void;
export function breakTerms(year: Year, side: Side, kind: 'truce' | 'share', favor: Favor) {
  const table = year.parley!;
  const court = kind === 'share' ? table.share!.courts[other(side)] : null;
  table[kind] = null;
  const account = table[side];
  account.broken++;
  if (kind === 'truce') account.trucesBroken++;
  const loss = Math.min(year.realms[side].word, rules[kind].word);
  year.realms[side].word -= loss;
  account.lost += loss;
  let lostFavor = 0;
  for (const seat of year.seats) {
    note(year, seat.id, side, kind === 'truce' ? 'broken truce' : 'broken share');
    if (!court || court === seat.id) {
      const before = seat.favor;
      favor(year, seat, side, -rules[kind].favor, `broke the ${kind}`);
      lostFavor += Math.abs(before - seat.favor);
    }
  }
  year.facts?.breaches.push({
    tick: year.tick,
    text: `${title(side)} broke the ${kind}${court ? ` at ${rulers[court].realm}` : ''}`,
    word: loss,
    favor: lostFavor,
  });
  news(
    year,
    `${title(side)} broke the ${kind}: −${loss} Word, −${rules[kind].favor} favor at ${court ? rulers[court].realm : 'every court'}.`,
  );
}
export function parleyTick(year: Year, favor: Favor) {
  const table = year.parley!;
  for (const offer of table.open) {
    if (offer.expires > year.tick) continue;
    table[offer.side].reply = `The ${offer.terms.kind} offer lapsed.`;
    news(year, `${title(offer.side)}: ${table[offer.side].reply}`);
  }
  if (table.open.length) table.open = table.open.filter((offer) => offer.expires > year.tick);
  if (table.share) {
    const { courts } = table.share;
    const intruder = year.units.find(
      (unit) =>
        !sidelined(year, unit) &&
        distance(
          unit,
          year.seats.find((seat) => seat.id === courts[other(unit.side)])!,
        ) <= rules.share.radius,
    );
    if (intruder) breakTerms(year, intruder.side, 'share', favor);
  }
  for (const kind of ['share', 'truce'] as const) {
    if (table[kind]?.until !== year.tick) continue;
    table[kind] = null;
    for (const side of sides) {
      const realm = year.realms[side];
      const after = clamp(realm.word + rules.reward, 0, rules.wordCap);
      table[side].gained += after - realm.word;
      realm.word = after;
    }
    news(year, `Both kept the ${kind}: +${rules.reward} Word each (up to ${rules.wordCap}).`);
  }
}
