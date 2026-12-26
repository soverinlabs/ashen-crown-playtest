import { earn, lord, newCaptains, rank, veteran, type Captain } from './captains';
import { clamp, distance, other } from './data';
import { capacity } from './keep';
import { changeLoyalty, sidelined, unavailable } from './loyalty';
import { parleyRules } from './parley';
import type { Pos, Side } from './types';
import {
  voteDeadline,
  span,
  clock,
  eyes,
  keeps,
  point,
  seen,
  sides,
  title,
  type Squad,
  type Year,
} from './year';

export const heroRules = {
  move: 10,
  reach: 8,
  gate: 5,
  rescue: 20,
  wound: 90,
  healer: 25,
  treated: 45,
  ransom: { Captain: 40, Veteran: 60, Lord: 80 },
  succession: 60,
  grief: 120,
  answer: 10,
  duel: 15,
  offer: 20,
  capture: 0.08,
} as const;
const rules = heroRules;
const names = [
  'Alda',
  'Bryn',
  'Corin',
  'Dara',
  'Elric',
  'Fara',
  'Galen',
  'Hester',
  'Idris',
  'Jora',
  'Kerr',
  'Linn',
  'Maren',
  'Niall',
  'Oren',
  'Petra',
  'Quill',
  'Runa',
  'Soren',
  'Torin',
  'Una',
  'Viggo',
  'Wren',
  'Yara',
];
type Heir = { name: string; temper: number; xp: number };
type Absence =
  | { kind: 'wounded'; from: Pos; since: number; until: number }
  | { kind: 'captive'; rescue: number; price: number; since: number }
  | { kind: 'fallen'; heir: Heir; until: number };

export function rider(temper: number) {
  return {
    temper,
    wounds: 0,
    banner: null as string | null,
    away: null as Absence | null,
    moving: null as { id: string; until: number } | null,
    grief: 0,
    fighting: false,
  };
}
type Pair = Record<Side, number>;
type Challenge = { armies: Pair; by: Side; until: number; ring: Pos | null; chance: number };
type Offer = { by: Side; army: number; swap?: number; until: number };
export type HeroEvent =
  'wound' | 'capture' | 'death' | 'duel' | 'release' | 'challenge' | 'heir' | 'offer' | 'return';
export type HeroOrder = { type: 'hero'; army: number } & (
  | { action: 'move'; id: string }
  | { action: 'challenge' | 'exchange'; rival: number }
  | { action: 'heal' | 'pay' | 'execute' | 'offer' | 'agree' | 'decline' | 'accept' | 'refuse' }
);

export function newHeroes(seed: number) {
  return {
    state: (seed ^ 0xce17af35) >>> 0,
    half: { player: false, enemy: false },
    used: {} as Record<string, number>,
    challenges: [] as Challenge[],
    offer: null as Offer | null,
    cairns: [] as (Pos & { name: string; side: Side })[],
  };
}
export type Heroes = ReturnType<typeof newHeroes>;
export function musterBanners(year: Year) {
  for (const side of sides)
    for (const [army, leader] of year.realms[side].captains!.entries()) {
      const group = year.units.filter((unit) => unit.side === side && unit.army === army);
      leader.banner = group[leader.temper === 2 ? 1 : 2]?.id ?? group[0]?.id ?? null;
    }
}
function roll(year: Year) {
  const heroes = year.heroes!;
  heroes.state = (heroes.state + 0x9e3779b9) >>> 0;
  let bits = heroes.state;
  bits = Math.imul(bits ^ (bits >>> 16), 0x21f0aaad);
  bits = Math.imul(bits ^ (bits >>> 15), 0x735a2d97);
  return ((bits ^ (bits >>> 15)) >>> 0) / 2 ** 32;
}
function report(year: Year, hero: HeroEvent, owner: Side, text: string) {
  year.news.push({ tick: year.tick, hero, owner, mark: 'hero', morale: true, text });
}
export function heroLines(year: Year) {
  return year.news.filter((item) => item.hero).map((item) => `${clock(item.tick)} · ${item.text}`);
}
const captain = (year: Year, side: Side, army: number) => year.realms[side].captains![army];
const squad = (year: Year, side: Side, army: number, id: string | null) =>
  year.units.find(
    (unit) => unit.id === id && unit.side === side && unit.army === army && unit.hp > 0,
  );
function mount(year: Year, side: Side, army: number) {
  const leader = captain(year, side, army);
  leader.away = null;
  leader.banner =
    year.units.find((unit) => unit.side === side && unit.army === army && unit.hp > 0)?.id ?? null;
}
export function successor(side: Side, heir: Heir) {
  const leader = newCaptains(side)[heir.temper];
  leader.name = heir.name;
  leader.xp = leader.earned.Hunter = heir.xp;
  if (leader.xp >= veteran) leader.specialty = 'Hunter';
  return leader;
}
export function carryHeir(side: Side, name: string, temper: number) {
  if (
    typeof name === 'string' &&
    names.includes(name.replace(/ [1-9]\d*$/, '')) &&
    Number.isInteger(temper) &&
    temper >= 0 &&
    temper < 3
  )
    return successor(side, { name, temper, xp: 0 });
}
function nextHeir(year: Year, leader: Captain): Heir {
  const taken = new Set(year.heroes!.cairns.map((site) => site.name));
  for (const side of sides)
    for (const person of year.realms[side].captains!) {
      taken.add(person.name);
      if (person.away?.kind === 'fallen') taken.add(person.away.heir.name);
    }
  let pool = names.filter((name) => !taken.has(name));
  for (let generation = 2; !pool.length; generation++)
    pool = names.map((name) => `${name} ${generation}`).filter((name) => !taken.has(name));
  return {
    name: pool[Math.floor(roll(year) * pool.length)],
    temper: Math.floor(roll(year) * 3),
    xp: Math.floor(leader.xp / 2),
  };
}

export function deathChance(leader: Captain) {
  return (leader.temper === 0 ? 0.018 : 0.009) * (leader.xp >= lord ? 0.5 : 1);
}
function lose(
  year: Year,
  side: Side,
  army: number,
  place: Pos,
  captor: boolean,
  execution = false,
) {
  const leader = captain(year, side, army);
  const { tick } = year;
  const heroes = year.heroes!;
  const chance = execution ? 0 : roll(year);
  const rival = other(side);
  leader.banner = leader.moving = null;
  heroes.challenges = heroes.challenges.filter((match) => match.armies[side] !== army);
  if (chance < deathChance(leader)) {
    const heir = nextHeir(year, leader);
    leader.away = { kind: 'fallen', heir, until: tick + rules.succession };
    heroes.cairns.push({ ...point(place), side, name: leader.name });
    heroes.half[side] = true;
    if (!execution)
      for (const peer of year.realms[side].captains!) {
        if (peer === leader || peer.away?.kind === 'fallen') continue;
        if (!peer.grief && peer.loyalty < 10) changeLoyalty(peer, true, `Mourning ${leader.name}`);
        else if (!peer.grief) continue;
        peer.grief = tick + rules.grief;
      }
    report(
      year,
      'death',
      side,
      `${execution ? `${title(rival)} executed ${leader.name}. Every court: −3 favor for the executioner. ${title(side)}: −1 loyalty.` : `${leader.name} was killed. Other captains rally for 120s.`} ${heir.name} rides in 60s. Next reward costs half.`,
    );
  } else if (captor && chance < deathChance(leader) + rules.capture) {
    const price = rules.ransom[rank(leader.xp)];
    leader.away = { kind: 'captive', since: tick, rescue: 0, price };
    report(
      year,
      'capture',
      side,
      `${title(rival)} captured ${leader.name}. Ransom: ${price} gold. Hold the ${rival === 'player' ? 'Dawn' : 'Dusk'} Keep gate for 20s or wait for the thaw.`,
    );
  } else {
    leader.wounds++;
    leader.away = { kind: 'wounded', from: point(place), since: tick, until: tick + rules.wound };
    report(
      year,
      'wound',
      side,
      `${leader.name} was wounded. Carried home for 90s. A healer can halve the wait.`,
    );
  }
}

export function bannerDown(year: Year, unit: Squad, attacked: boolean) {
  const leader = captain(year, unit.side, unit.army);
  if (leader.banner !== unit.id) return;
  if (leader.temper === 2) changeLoyalty(leader, false, 'Lost the banner', 2);
  const captor =
    attacked &&
    year.units.some(
      (foe) =>
        foe.side !== unit.side &&
        foe.hp > 0 &&
        !sidelined(year, foe) &&
        distance(foe, unit) <= rules.reach,
    );
  lose(year, unit.side, unit.army, unit, captor);
}

function clearOffer(year: Year, side: Side, army: number) {
  const offer = year.heroes!.offer;
  if (offer && (offer.by === side ? offer.army : offer.swap) === army) year.heroes!.offer = null;
}
function release(year: Year, side: Side, army: number, how: string) {
  clearOffer(year, side, army);
  mount(year, side, army);
  report(year, 'release', side, `${captain(year, side, army).name} ${how}.`);
}
function ransom(year: Year, side: Side, army: number) {
  const held = captain(year, side, army).away;
  if (held?.kind !== 'captive') return 'No such captive.';
  const payer = year.realms[side];
  const jailer = year.realms[other(side)];
  if (payer.gold < held.price) return `You need ${held.price} gold.`;
  payer.gold -= held.price;
  jailer.gold = Math.min(capacity(jailer, 'gold'), jailer.gold + held.price);
  jailer.word = Math.min(parleyRules.wordCap, jailer.word + 1);
  release(
    year,
    side,
    army,
    `returned for a ransom of ${held.price} gold. ${title(other(side))}: +1 Word`,
  );
  return null;
}

type Combatant = Pick<Captain, 'xp' | 'temper' | 'wounds'>;
export function duelChance(ours: Combatant, theirs: Combatant) {
  const skill = (person: Combatant) =>
    (person.xp >= lord ? 16 : person.xp >= veteran ? 8 : 0) +
    [4, 0, 2][person.temper] -
    5 * person.wounds;
  return clamp(50 + skill(ours) - skill(theirs), 20, 80);
}
export const pairKey = (side: Side, army: number, rival: number) =>
  side === 'player' ? `${army}:${rival}` : `${rival}:${army}`;
export function heroView(year: Year, side: Side, view: ReturnType<typeof eyes>) {
  const { challenges, offer, used, half, cairns } = year.heroes!;
  const rival = other(side);
  const prisoners = year.realms[rival].captains!.flatMap(({ name, away }, army) =>
    away?.kind === 'captive' ? [{ name, army, ...away }] : [],
  );
  const litters = sides.flatMap((owner) =>
    year.realms[owner].captains!.flatMap(({ name, away }) => {
      if (away?.kind !== 'wounded' || year.tick - away.since > 16) return [];
      const home = keeps[owner];
      const along = (age: number) => ({
        x: away.from.x + ((home.x - away.from.x) * age) / 16,
        z: away.from.z + ((home.z - away.from.z) * age) / 16,
      });
      const age = year.tick - away.since;
      const pos = along(age);
      if (side !== owner && !view.some((eye) => distance(eye, pos) <= eye.radius)) return [];
      return [{ name, owner, pos, previous: along(Math.max(0, age - 1)) }];
    }),
  );
  return {
    prisoners,
    litters,
    offer,
    used,
    half: half[side],
    cairns: cairns.filter(
      (site) => site.side === side || view.some((eye) => distance(eye, site) <= eye.radius),
    ),
    challenges: challenges.map((item) => ({
      ...item,
      rival: captain(year, rival, item.armies[rival]).name,
    })),
  };
}
function duelists(year: Year, armies: Pair) {
  const banners = sides.map((side) => {
    const leader = captain(year, side, armies[side]);
    return (
      leader &&
      !unavailable(leader, year.tick) &&
      !leader.moving &&
      squad(year, side, armies[side], leader.banner)
    );
  });
  const [first, second] = banners;
  if (first && second && distance(first, second) <= rules.reach)
    return { x: (first.x + second.x) / 2, z: (first.z + second.z) / 2 };
}
function refuse(year: Year, match: Challenge) {
  const side = other(match.by);
  const leader = captain(year, side, match.armies[side]);
  year.realms[side].word = Math.max(0, year.realms[side].word - 1);
  if (leader.temper === 2) changeLoyalty(leader, false, 'Refused a duel');
  report(
    year,
    'challenge',
    side,
    `${leader.name} refused ${captain(year, match.by, match.armies[match.by]).name}’s challenge. −1 Word${leader.temper === 2 ? ', −1 loyalty' : ''}.`,
  );
  year.heroes!.challenges = year.heroes!.challenges.filter((item) => item !== match);
}

type Favor = (
  year: Year,
  seat: Year['seats'][number],
  side: Side,
  amount: number,
  deed: string,
) => void;
export function heroOrder(year: Year, side: Side, order: HeroOrder, favor: Favor) {
  const { heroes, tick } = year;
  const { army, action } = order;
  if (!heroes || !Number.isInteger(army) || !captain(year, side, army)) return 'Choose a captain.';
  const foe = other(side);
  const leader = captain(year, side, army);
  const { away, name } = leader;
  const realm = year.realms[side];
  const match = heroes.challenges.find((item) => item.armies[side] === army);
  const offer = heroes.offer;
  switch (action) {
    case 'move':
      if (!leader.banner || match || leader.moving || unavailable(leader, tick))
        return 'The captain cannot move now.';
      if (leader.banner === order.id || !squad(year, side, army, order.id))
        return 'Pick another squad of this army.';
      leader.moving = { id: order.id, until: tick + rules.move };
      break;
    case 'heal':
      if (away?.kind !== 'wounded' || away.until <= tick + rules.treated)
        return 'No treatment needed.';
      if (realm.gold < rules.healer) return `You need ${rules.healer} gold.`;
      realm.gold -= rules.healer;
      away.until = tick + rules.treated;
      report(year, 'return', side, `The healer will have ${name} riding again in 45s.`);
      break;
    case 'pay':
      return ransom(year, side, army);
    case 'offer':
    case 'exchange': {
      if (offer || away?.kind !== 'captive') return 'No captive available for parley.';
      if (action === 'offer' && realm.gold < away.price) return `You need ${away.price} gold.`;
      const swap = action === 'exchange' ? order.rival : undefined;
      if (
        action === 'exchange' &&
        (!Number.isInteger(order.rival) ||
          captain(year, foe, order.rival)?.away?.kind !== 'captive')
      )
        return 'Choose a captive to exchange.';
      heroes.offer = {
        by: side,
        army,
        until: tick + rules.offer,
        ...(swap !== undefined && { swap }),
      };
      report(
        year,
        'offer',
        side,
        `${title(side)}: ${swap === undefined ? `${away.price} gold` : captain(year, foe, swap).name} for ${name}? Answer within 20s.`,
      );
      break;
    }
    case 'agree':
    case 'decline':
      if (!offer || offer.by !== foe || army !== offer.army) return 'No offer to answer.';
      if (action === 'decline') {
        heroes.offer = null;
        report(
          year,
          'offer',
          side,
          `${title(side)} declined the offer for ${captain(year, foe, army).name}.`,
        );
      } else if (offer.swap === undefined) return ransom(year, foe, army);
      else {
        release(year, foe, army, 'was freed in an exchange');
        release(year, side, offer.swap, 'was freed in the exchange');
      }
      break;
    case 'execute': {
      const prisoner = captain(year, foe, army);
      if (prisoner.away?.kind !== 'captive') return 'No such captive.';
      clearOffer(year, foe, army);
      for (const peer of year.realms[foe].captains!)
        changeLoyalty(peer, false, `${prisoner.name} executed`);
      for (const seat of year.seats) favor(year, seat, side, -3, `executed ${prisoner.name}`);
      lose(year, foe, army, keeps[side], false, true);
      break;
    }
    case 'challenge': {
      const rival = order.rival;
      const target = captain(year, foe, rival);
      if (
        !Number.isInteger(rival) ||
        !target ||
        match ||
        heroes.challenges.some((item) => item.armies[foe] === rival)
      )
        return 'Choose two free captains.';
      const key = pairKey(side, army, rival);
      const season = Math.floor(tick / span(year));
      if (heroes.used[key] === season) return 'Those captains have met this season.';
      const armies =
        side === 'player' ? { player: army, enemy: rival } : { player: rival, enemy: army };
      const enemy = squad(year, foe, rival, target.banner);
      if (tick + rules.answer + rules.duel > voteDeadline(year))
        return 'Not enough time for a duel before the thaw.';
      if (!enemy || !seen(eyes(year, side), enemy) || !duelists(year, armies))
        return 'Bring both banners within reach.';
      heroes.used[key] = season;
      heroes.challenges.push({
        armies,
        by: side,
        until: tick + rules.answer,
        ring: null,
        chance: duelChance(leader, target),
      });
      report(
        year,
        'challenge',
        side,
        `${name} challenged ${target.name}. Answer within 10s or lose 1 Word.`,
      );
      break;
    }
    case 'accept':
    case 'refuse': {
      if (!match || match.by === side || match.ring) return 'No challenge to answer.';
      if (action === 'refuse') refuse(year, match);
      else {
        const ring = duelists(year, match.armies);
        if (!ring || tick + rules.duel > voteDeadline(year)) return 'The banners are out of reach.';
        match.ring = ring;
        match.until = tick + rules.duel;
        const challenger = captain(year, foe, match.armies[foe]);
        leader.fighting = challenger.fighting = true;
        report(
          year,
          'duel',
          side,
          `${name} and ${challenger.name} duel. Both armies stand still for 15s.`,
        );
      }
      break;
    }
    default:
      return 'Unknown captain order.';
  }
  return null;
}

function finishDuel(year: Year, match: Challenge) {
  const winner = roll(year) * 100 < match.chance ? match.by : other(match.by);
  const loser = other(winner);
  const won = captain(year, winner, match.armies[winner]);
  const lost = captain(year, loser, match.armies[loser]);
  won.fighting = lost.fighting = false;
  earn(year, winner, match.armies[winner], 'duel', lost.name);
  changeLoyalty(won, true, 'Won a duel');
  report(
    year,
    'return',
    winner,
    `${won.name} beat ${lost.name} in the duel. +3 XP and +1 loyalty.`,
  );
  lose(year, loser, match.armies[loser], match.ring!, false);
}

export function heroTick(year: Year) {
  const { tick } = year;
  const heroes = year.heroes!;
  if (heroes.offer && tick >= heroes.offer.until) heroes.offer = null;
  for (const match of heroes.challenges) {
    if (match.ring) {
      if (match.until <= tick) finishDuel(year, match);
    } else if (!duelists(year, match.armies)) {
      heroes.challenges = heroes.challenges.filter((item) => item !== match);
      report(
        year,
        'challenge',
        match.by,
        `${captain(year, match.by, match.armies[match.by]).name}’s challenge ended when the banners parted.`,
      );
    } else if (tick >= match.until) refuse(year, match);
  }
  for (const side of sides)
    for (const [army, leader] of year.realms[side].captains!.entries()) {
      const { name, away, moving } = leader;
      if (leader.grief && tick >= leader.grief) {
        changeLoyalty(leader, false, 'Mourning ended');
        leader.grief = 0;
      }
      if (moving && tick >= moving.until) {
        if (squad(year, side, army, moving.id)) leader.banner = moving.id;
        else
          year.news.push({
            tick,
            side,
            text: `${name} stayed with the old banner. The new squad fell.`,
          });
        leader.moving = null;
      }
      if (!away) continue;
      if (away.kind === 'captive') {
        const gate = keeps[other(side)];
        const guards = year.units.filter(
          (unit) => !sidelined(year, unit) && distance(unit, gate) <= rules.gate,
        );
        away.rescue =
          guards.length && guards.every((unit) => unit.side === side) ? away.rescue + 1 : 0;
        if (away.rescue >= rules.rescue) release(year, side, army, 'was rescued at the keep gate');
        else if (tick === voteDeadline(year)) release(year, side, army, 'was released at the thaw');
      } else if (tick >= away.until) {
        if (away.kind === 'fallen') {
          const heir = successor(side, away.heir);
          year.realms[side].captains![army] = heir;
          report(
            year,
            'heir',
            side,
            `${heir.name}, heir to ${name}, takes command. ${heir.nature} · ${heir.xp} XP.`,
          );
        } else report(year, 'return', side, `${name} has recovered and rides again.`);
        mount(year, side, army);
      }
    }
}
