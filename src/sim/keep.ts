import { other } from './data';
import { receipt } from './war-record';
import { recordKeep } from './spies';
import { marketRate } from './politics';
import type { Side } from './types';
import type { Troop } from './troops';
import type { Year } from './year';

export type Building =
  'kilnYard' | 'mothLoft' | 'granary' | 'market' | 'walls' | 'fletcher' | 'siegeYard';
type Design = {
  id: Building;
  name: string;
  timber: number;
  stone: number;
  gold: number;
  seconds: number;
  effect: string;
  needs: Building | null;
  unlocks?: Troop;
};
export const buildings: Design[] = [
  {
    id: 'fletcher',
    name: 'Fletcher',
    timber: 40,
    stone: 0,
    gold: 0,
    seconds: 25,
    effect: 'Recruit Archers.',
    needs: null,
    unlocks: 'archer',
  },
  {
    id: 'siegeYard',
    name: 'Siege yard',
    timber: 60,
    stone: 30,
    gold: 0,
    seconds: 40,
    effect: 'Recruit Rams to break gates. Fit Levies with ladders.',
    needs: null,
    unlocks: 'ram',
  },
  {
    id: 'kilnYard',
    name: 'Kiln yard',
    timber: 40,
    stone: 20,
    gold: 0,
    seconds: 30,
    effect: 'Recruit Kilns.',
    needs: null,
    unlocks: 'kiln',
  },
  {
    id: 'mothLoft',
    name: 'Moth loft',
    timber: 50,
    stone: 0,
    gold: 0,
    seconds: 30,
    effect: 'Recruit Moths.',
    needs: null,
    unlocks: 'moth',
  },
  {
    id: 'granary',
    name: 'Granary',
    timber: 30,
    stone: 30,
    gold: 0,
    seconds: 40,
    effect: 'Store 600 food. Mill yields 25% more.',
    needs: null,
  },
  {
    id: 'market',
    name: 'Market',
    timber: 40,
    stone: 20,
    gold: 20,
    seconds: 40,
    effect: 'Trade 20 goods every 5s.',
    needs: null,
  },
  {
    id: 'walls',
    name: 'Walls',
    timber: 0,
    stone: 80,
    gold: 0,
    seconds: 60,
    effect: '+120 keep health. Squads within 9 take 20% less damage. Towers shoot harder.',
    needs: null,
  },
];
export const design = (id: Building) => buildings.find((item) => item.id === id)!;
export const startingPrices = { gold: 1, food: 0.8, timber: 1, stone: 1.25 };
export type Resource = keyof typeof startingPrices;
export const resources = Object.keys(startingPrices) as Resource[];
export type Trade = { type: 'trade'; give: Resource; get: Resource };
export type Keep = {
  built: Building[];
  work: { id: Building; finish: number } | null;
  seen: Partial<Record<Building, { first: number; complete: boolean }>>;
  tradeAt: number;
  hungry: boolean;
};
type Realm = Year['realms'][Side];
export const newKeep = (): Keep => ({ built: [], work: null, seen: {}, tradeAt: 0, hungry: false });
export const wallHealth = 120;
export const upkeep = (mouths: number, winter: boolean) =>
  winter ? Math.floor(mouths * 1.5) : mouths;
export function capacity(realm: Realm, resource: Resource) {
  if (resource === 'food') return realm.keep?.built.includes('granary') ? 600 : 400;
  return resource === 'gold' ? 500 : 300;
}

const costs = ['timber', 'stone', 'gold'] as const;
export function priceTag(item: Design) {
  return costs
    .filter((key) => item[key])
    .map((key) => `${item[key]} ${key}`)
    .join(' · ');
}
export function buildReason(realm: Realm, tick: number, id: Building) {
  const keep = realm.keep;
  const item = design(id);
  if (!keep || !item) return 'Choose a building at your keep.';
  if (keep.built.includes(id)) return `${item.name} already built.`;
  if (keep.work)
    return `${design(keep.work.id).name} under way · ${keep.work.finish - tick}s left.`;
  if (item.needs && !keep.built.includes(item.needs))
    return `Build the ${design(item.needs).name} first.`;
  const missing = costs.filter((key) => realm[key]! < item[key]);
  return missing.length ? `Short of ${missing.join(' and ')}. Costs ${priceTag(item)}.` : null;
}
export function recruitReason(realm: Realm, tick: number, kind: Troop) {
  if (!realm.keep) return null;
  const item = buildings.find((entry) => entry.unlocks === kind);
  if (!item || realm.keep.built.includes(item.id)) return null;
  return `Build the ${item.name} first. ${buildReason(realm, tick, item.id) ?? priceTag(item)}`;
}
export function startWork(year: Year, side: Side, id: Building) {
  const realm = year.realms[side];
  const reason = buildReason(realm, year.tick, id);
  if (reason) return reason;
  const item = design(id);
  for (const key of costs) realm[key]! -= item[key];
  realm.keep!.work = { id, finish: year.tick + item.seconds };
  year.news.push({ tick: year.tick, side, text: `${item.name} started · ${item.seconds}s.` });
  return null;
}
export function keepTick(year: Year, side: Side) {
  const keep = year.realms[side].keep!;
  const work = keep.work;
  if (work && work.finish === year.tick) {
    keep.built.push(work.id);
    keep.work = null;
    if (work.id === 'walls') year.keeps[side] += wallHealth;
    year.news.push({
      tick: year.tick,
      side,
      mark: 'building',
      text: `${design(work.id).name} finished.`,
    });
  }
}
export function observeKeep(year: Year, side: Side) {
  recordKeep(year, side, 'seen');
  const { seen } = year.realms[side].keep!;
  const rival = year.realms[other(side)].keep!;
  for (const { id, name } of buildings) {
    const complete = rival.built.includes(id);
    if (!complete && rival.work?.id !== id) continue;
    if (!seen[id]) {
      seen[id] = { first: year.tick, complete };
      year.news.push({
        tick: year.tick,
        side,
        text: `Scouts saw a rival ${name}${complete ? '' : ' under construction'}.`,
      });
    } else if (complete) seen[id].complete = true;
  }
}
export function hunger(year: Year, side: Side) {
  const { food, keep } = year.realms[side];
  if (!keep || keep.hungry === (food === 0)) return;
  keep.hungry = !food;
  year.news.push({
    tick: year.tick,
    side,
    text: keep.hungry
      ? 'Hungry: squads deal 25% less damage.'
      : 'Hunger ended. Squads fight at full strength.',
  });
}

export const lot = 20;
export function quote(prices: typeof startingPrices, give: Resource, get: Resource, rate = 1) {
  return Math.floor((lot * prices[give] * rate) / prices[get]);
}
export function tradeReason(
  realm: Realm,
  tick: number,
  prices: Year['prices'],
  give: Resource,
  get: Resource,
  rate = 1,
) {
  if (!prices || !realm.keep?.built.includes('market')) return 'Build a Market first.';
  if (!resources.includes(give) || !resources.includes(get) || give === get)
    return 'Choose two different goods.';
  if (realm.keep.tradeAt > tick) return `Trade again in ${realm.keep.tradeAt - tick}s.`;
  if (realm[give]! < lot) return `You need ${lot} ${give}.`;
  const amount = quote(prices, give, get, rate);
  if (!amount) return 'This lot buys less than one unit.';
  if (realm[get]! + amount > capacity(realm, get)) return `Make room for ${amount} ${get}.`;
  return null;
}
export function trade(year: Year, side: Side, { give, get }: Trade) {
  const realm = year.realms[side];
  const rate = marketRate(year.seats, side);
  const reason = tradeReason(realm, year.tick, year.prices, give, get, rate);
  if (reason) return reason;
  const prices = year.prices!;
  const amount = quote(prices, give, get, rate);
  realm[give]! -= lot;
  realm[get]! += amount;
  receipt(year, side, 'Trade', give, -lot);
  receipt(year, side, 'Trade', get, amount);
  realm.keep!.tradeAt = year.tick + 5;
  prices[give] = Math.max(startingPrices[give] / 2, prices[give] * 0.95);
  prices[get] = Math.min(startingPrices[get] * 2, prices[get] * 1.05);
  year.news.push({ tick: year.tick, side, text: `Traded ${lot} ${give} for ${amount} ${get}.` });
  return null;
}
export function drift(prices: typeof startingPrices) {
  for (const key of resources) prices[key] += (startingPrices[key] - prices[key]) * 0.01;
}
