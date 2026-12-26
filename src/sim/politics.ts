import { regions, type Region } from './courts';
import { receipt } from './war-record';
import type { Legacy } from './legacy';
import { clamp, distance, other } from './data';
import type { Village } from './holdings';
import { capacity, type Resource } from './keep';
import type { Side } from './types';
import type { Call, Seat, Year } from './year';

export const politics = {
  rivals: {
    redreach: 'saltmere',
    saltmere: 'redreach',
    elderfen: 'glasscourt',
    glasscourt: 'elderfen',
    highmere: null,
  },
  // houses: rival pairs are the only courts that can open a feud
  divisor: 3,
  jealousy: { oaths: 3, interval: 30, loss: 1 },
  watch: 6,
  yieldBonus: 0.25,
  marketBonus: 0.1,
  harvest: { food: 5, interval: 15 },
  tribute: { gold: 30, goods: 20, seasons: [1, 2] },
  goods: {
    redreach: 'food',
    elderfen: 'timber',
    glasscourt: 'gold',
    saltmere: 'stone',
    highmere: 'food',
  },
  defend: { seconds: 60, favor: 3, word: 0 },
  avenge: { seconds: 90, favor: 3, word: 1 },
  memories: 4,
  ranks: { veteran: 16, lord: 41, weight: { Raider: 3, Steward: 4, Hunter: 1, Shield: 1 } },
  policy: {
    gift: { fragile: 6, risk: 4, benefit: 3, food: 80, materials: 40, scouting: 15 },
    watchPriority: 76,
    patrol: {
      defend: 162,
      avenge: 165,
      friendly: 25,
      distance: 2,
      danger: 14,
      taking: 60,
      approaching: 24,
      limit: 5,
    },
    response: {
      health: 35,
      guardRadius: 10,
      raidRange: 48,
      targets: 2,
      defendRange: 30,
      backupRange: 15,
    },
  },
} as const;

type Deed =
  | 'raided'
  | 'defended'
  | 'avenged'
  | 'gift'
  | 'lie'
  | 'broken promise'
  | 'broken truce'
  | 'broken share';
type Memory = { tick: number; side: Side; deed: Deed; village?: string };
export type Appeal = {
  need: 'defend' | 'avenge';
  place: Region;
  village: string;
  opened: number;
  expires: number;
};
const ledger = () => ({ opened: 0, done: 0 });
const account = () => ({
  lost: 0,
  lastBurn: -1,
  tribute: { gold: 0, food: 0, timber: 0, stone: 0 },
  appeals: [] as Appeal[],
});
export const newPolitics = () => ({
  player: account(),
  enemy: account(),
  spoken: [] as Region[],
  memory: {} as Partial<Record<Region, Memory[]>>,
  history: Object.fromEntries(
    regions.map((id) => [id, { player: {}, enemy: {} }]),
  ) as Legacy['courts'],
  requests: {
    gold: ledger(),
    food: ledger(),
    escort: ledger(),
    trade: ledger(),
    defend: ledger(),
    avenge: ledger(),
  },
});
export type Politics = ReturnType<typeof newPolitics>;
type Grant = (year: Year, seat: Seat, side: Side, amount: number, deed: string) => void;

export function note(year: Year, place: Region, side: Side, deed: Deed, village?: string) {
  if (!year.politics) return;
  if (deed !== 'gift' && deed !== 'lie' && deed !== 'broken promise') {
    const account = year.politics.history[place][side];
    account[deed] = (account[deed] ?? 0) + 1;
  }
  const lines = (year.politics.memory[place] ??= []);
  lines.push({ tick: year.tick, side, deed, ...(village && { village }) });
  if (lines.length > politics.memories) lines.shift();
}

function news(year: Year, politics: Year['news'][number]['politics'], text: string, side?: Side) {
  year.news.push({ tick: year.tick, text, politics, ...(side && { side }) });
}

function lose(year: Year, place: Region, side: Side, amount: number, cause: string) {
  const seat = year.seats.find((seat) => seat.id === place)!;
  const before = seat.favor;
  seat.favor = clamp(before + (side === 'player' ? -amount : amount), -16, 16);
  const loss = Math.abs(before - seat.favor);
  if (!loss) return;
  const state = year.politics!;
  state[side].lost += loss;
  const first = !state.spoken.includes(place);
  if (first) state.spoken.push(place);
  const line =
    place === 'highmere' ? 'Too many oaths in one hand.' : `I resent favors to ${cause}.`;
  const reason = place === 'highmere' ? 'holding too many oaths' : `favoring ${cause}`;
  const result = `${side === 'player' ? 'You lose' : 'Veyra loses'} ${loss} favor at ${seat.name} for ${reason}.`;
  news(year, 'rivalry', first ? `${seat.ruler}: ${line} ${result}` : result);
}

export function rivalry(year: Year, seat: Seat, side: Side, gain: number) {
  const rival = politics.rivals[seat.id];
  if (rival && gain >= politics.divisor)
    lose(year, rival, side, Math.floor(gain / politics.divisor), seat.name);
}

export function marketRate(seats: Seat[], side: Side) {
  return seats.some((seat) => seat.id === 'glasscourt' && seat.oath === side)
    ? 1 + politics.marketBonus
    : 1;
}

export function courtYield(site: Village, seats: Seat[]) {
  if (site.owner === 'neutral' || site.kind === 'farm') return 1;
  const court = site.kind === 'wood' ? 'elderfen' : 'saltmere';
  return seats.some((seat) => seat.id === court && seat.oath === site.owner)
    ? 1 + politics.yieldBonus
    : 1;
}

export function payCourts(year: Year, seasonLength: number) {
  const { jealousy, harvest, tribute } = politics;
  const payday = tribute.seasons.some((season) => year.tick === season * seasonLength);
  if (!payday && year.tick % harvest.interval && year.tick % jealousy.interval) return;
  for (const side of ['player', 'enemy'] as const) {
    const held = year.seats.filter((seat) => seat.oath === side);
    if (!(year.tick % jealousy.interval) && held.length >= jealousy.oaths)
      lose(year, 'highmere', side, jealousy.loss, 'too many oaths');
    const realm = year.realms[side];
    const deposit = (resource: Resource, amount: number) => {
      const paid = Math.min(amount, capacity(realm, resource) - realm[resource]!);
      realm[resource]! += paid;
      return paid;
    };
    for (const seat of held) {
      if (payday) {
        const resource = politics.goods[seat.id];
        const paid = year.politics![side].tribute;
        const gold = deposit('gold', tribute.gold);
        const goods = deposit(resource, tribute.goods);
        receipt(year, side, 'Tribute', 'gold', gold);
        receipt(year, side, 'Tribute', resource, goods);
        paid.gold += gold;
        paid[resource] += goods;
        const account = year.politics!.history[seat.id][side];
        if (gold || goods) account.tribute = (account.tribute ?? 0) + 1;
        const parts = resource === 'gold' ? { gold: gold + goods } : { gold, [resource]: goods };
        const amount = Object.entries(parts)
          .filter(([, value]) => value > 0)
          .map(([name, value]) => `${value < 1 ? 'under 1' : Math.floor(value)} ${name}`)
          .join(', ');
        if (amount)
          news(
            year,
            'tribute',
            `${seat.name} tribute to ${side === 'player' ? 'you' : 'Veyra'}: ${amount}.`,
          );
      }
      if (seat.id === 'highmere' && !(year.tick % harvest.interval))
        receipt(year, side, 'Highmere', 'food', deposit('food', harvest.food));
    }
  }
}

export function reportCall(
  year: Year,
  side: Side,
  call: Call | Appeal,
  status: 'opened' | 'done' | 'expired',
) {
  if (!year.politics) return;
  if (status !== 'expired') year.politics.requests[call.need][status]++;
  const seat = year.seats.find((seat) => seat.id === call.place)!;
  const request =
    'village' in call
      ? `to ${call.need} ${call.village}`
      : `for ${{ trade: 'a trade', escort: 'an escort', gold: 'gold', food: 'food' }[call.need]}`;
  const subject = side === 'player' ? 'You' : 'Veyra';
  const text =
    status === 'opened'
      ? `${seat.name} asks ${side === 'player' ? 'you' : 'Veyra'} ${request} within ${call.expires - year.tick}s.`
      : status === 'expired'
        ? `${seat.name}’s request ${request} lapsed.`
        : `${subject} answered ${seat.name}’s request ${request}.`;
  news(year, 'village' in call ? 'appeal' : 'call', text, side);
}

export function appeal(year: Year, site: Village, attacker: Side, need: Appeal['need']) {
  const side = other(attacker);
  const seat = year.seats.find((seat) => seat.id === site.region)!;
  if (need === 'defend' && (side === 'player' ? seat.favor <= 0 : seat.favor >= 0)) return;
  const calls = year.politics![side].appeals;
  if (need === 'defend' && calls.some((call) => call.need === need && call.village === site.name))
    return;
  const call = {
    need,
    place: seat.id,
    village: site.name,
    opened: year.tick,
    expires: year.tick + politics[need].seconds,
  };
  calls.push(call);
  reportCall(year, side, call, 'opened');
}

export function resolveAppeals(year: Year, reach: number, grant: Grant) {
  for (const side of ['player', 'enemy'] as const) {
    const state = year.politics![side];
    if (!state.appeals.length) continue;
    state.appeals = state.appeals.filter((call) => {
      const site = year.villages!.find((site) => site.name === call.village)!;
      const done =
        call.need === 'avenge'
          ? call.opened < year.tick && state.lastBurn === year.tick
          : site.burnedUntil <= year.tick &&
            site.owner !== other(side) &&
            year.units.some((unit) => unit.side === side && distance(unit, site) <= reach) &&
            !year.units.some((unit) => unit.side !== side && distance(unit, site) <= reach);
      if (!done && year.tick < call.expires) return true;
      reportCall(year, side, call, done ? 'done' : 'expired');
      if (done) {
        const reward = politics[call.need];
        const deed = call.need === 'avenge' ? 'avenged' : 'defended';
        const seat = year.seats.find((seat) => seat.id === call.place)!;
        grant(year, seat, side, reward.favor, `squads ${deed} ${site.name}`);
        const realm = year.realms[side];
        realm.word = Math.min(10, realm.word + reward.word);
        note(year, seat.id, side, deed, site.name);
      }
      return false;
    });
  }
}
