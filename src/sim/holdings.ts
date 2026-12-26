import type { Region } from './courts';
import { distance } from './data';
import { capacity, type Resource } from './keep';
import type { Owner, Pos, Side } from './types';
import type { Squad, Year } from './year';
import { earn } from './captains';
import { receipt } from './war-record';
import { changeLoyalty, sidelined } from './loyalty';
import { appeal, courtYield, note } from './politics';

export const BASE_VERSION = 9;
export const reach = 4.5;
export const improvement = { timber: 30, stone: 15 };
export const production = {
  farm: { resource: 'food', Spring: 6, Summer: 10, Winter: 3 },
  wood: { resource: 'timber', Spring: 5, Summer: 5, Winter: 5 },
  quarry: { resource: 'stone', Spring: 4, Summer: 4, Winter: 4 },
} as const;
type Site = Pos & { id: string; name: string; region: Region; kind: keyof typeof production };
export const villages: Site[] = [
  { id: 'hazelwick', name: 'Hazelwick', region: 'redreach', kind: 'wood', x: -41, z: -12 },
  { id: 'ryefold', name: 'Ryefold', region: 'redreach', kind: 'farm', x: -21, z: -23 },
  { id: 'greycut', name: 'Greycut', region: 'elderfen', kind: 'quarry', x: -26, z: 20 },
  { id: 'slateford', name: 'Slateford', region: 'elderfen', kind: 'quarry', x: -7, z: 25 },
  { id: 'fenacre', name: 'Fenacre', region: 'glasscourt', kind: 'farm', x: -7, z: -9 },
  { id: 'barleyend', name: 'Barley End', region: 'glasscourt', kind: 'farm', x: 7, z: 9 },
  { id: 'chalkwell', name: 'Chalkwell', region: 'saltmere', kind: 'quarry', x: 26, z: -20 },
  { id: 'alderholt', name: 'Alderholt', region: 'saltmere', kind: 'wood', x: 7, z: -25 },
  { id: 'thornwood', name: 'Thornwood', region: 'highmere', kind: 'wood', x: 41, z: 12 },
  { id: 'goldwold', name: 'Goldwold', region: 'highmere', kind: 'farm', x: 21, z: 23 },
];
export type Village = Site & {
  lastBurn?: number;
  holder?: number;
  owner: Owner;
  taking: Owner;
  seconds: number;
  raidSeconds: number;
  raidLimit: number;
  level: 1 | 2;
  burnedUntil: number;
};
export function newVillages(): Village[] {
  return villages.map((site) => ({
    ...site,
    owner: 'neutral',
    taking: 'neutral',
    seconds: 0,
    raidSeconds: 0,
    raidLimit: raidTime,
    level: 1,
    burnedUntil: 0,
  }));
}

type Realm = Year['realms'][Side];
export function materialShortage(realm: Realm, cost: typeof improvement) {
  if ((realm.timber ?? 0) < cost.timber) return `You need ${cost.timber} timber.`;
  if ((realm.stone ?? 0) < cost.stone) return `You need ${cost.stone} stone.`;
  return null;
}

export function improveReason(village: Village, realm: Realm, tick: number, side: Side) {
  if (village.burnedUntil > tick) return `Burned for ${village.burnedUntil - tick}s more.`;
  if (village.owner !== side) return 'Claim this village first.';
  if (village.level === 2) return 'Already improved.';
  return materialShortage(realm, improvement);
}

export const claimTime = (village: Village) => (village.owner === 'neutral' ? 15 : 25);
export const raidTime = 10;
export function burnVillage(year: Year, village: Village) {
  if (village.owner !== 'neutral' && village.holder !== undefined)
    changeLoyalty(
      year.realms[village.owner].captains![village.holder],
      false,
      `${village.name} burned`,
    );
  delete village.holder;
  village.owner = village.taking = 'neutral';
  village.seconds = village.raidSeconds = 0;
  village.raidLimit = raidTime;
  village.burnedUntil = year.tick + 60;
  village.lastBurn = year.tick;
}
export const fastRaid = 6;
export function stewardAt(village: Village, units: Squad[], realm: Realm) {
  return units.some(
    (unit) =>
      unit.side === village.owner &&
      distance(unit, village) <= reach &&
      realm.captains?.[unit.army].specialty === 'Steward',
  );
}
type Season = keyof Omit<typeof production.farm, 'resource'>;
export function villageYield(village: Village, season: Season, steward = false) {
  return production[village.kind][season] * (village.level === 2 ? 1.5 : 1) * (steward ? 1.2 : 1);
}

function loot(from: Realm, to: Realm, resource: Resource, amount: number) {
  const taken = Math.min(amount, from[resource]!, capacity(to, resource) - to[resource]!);
  from[resource]! -= taken;
  to[resource]! += taken;
  return taken;
}

export function tendVillage(year: Year, village: Village, season: Season) {
  const { tick, realms } = year;
  if (village.burnedUntil >= tick) return;
  const { owner, name } = village;
  const { resource } = production[village.kind];
  let sole: Owner = 'neutral';
  let holder: Squad | undefined, press: Squad | undefined;
  const protectedVillage = owner !== 'neutral' && year.parley?.truce;
  for (const unit of protectedVillage ? [] : year.units) {
    if (distance(unit, village) > reach || sidelined(year, unit)) continue;
    if (unit.side === owner || (sole !== 'neutral' && sole !== unit.side)) {
      sole = 'neutral';
      break;
    }
    sole = unit.side;
    holder ??= unit;
    if (
      unit.kind !== 'scout' &&
      unit.stance === 'press' &&
      (!press || realms[sole].captains![unit.army].specialty === 'Raider')
    )
      press = unit;
  }
  if (sole !== village.taking || sole === 'neutral') {
    village.taking = sole;
    village.seconds = village.raidSeconds = 0;
    village.raidLimit = raidTime;
  }
  if (sole !== 'neutral') {
    village.seconds++;
    village.raidSeconds = press && owner !== 'neutral' ? village.raidSeconds + 1 : 0;
    if (village.seconds === 1 || village.raidSeconds === 1) appeal(year, village, sole, 'defend');
    const taker = sole === 'player' ? 'You' : 'Veyra';
    village.raidLimit =
      village.raidSeconds && press && realms[sole].captains![press.army].specialty === 'Raider'
        ? fastRaid
        : raidTime;
    if (owner !== 'neutral' && press && village.raidSeconds >= village.raidLimit) {
      earn(year, sole, press.army, 'raid', name);
      year.politics![sole].lastBurn = tick;
      note(year, village.region, sole, 'raided', name);
      appeal(year, village, sole, 'avenge');
      const gold = loot(realms[owner], realms[sole], 'gold', 20);
      const goods = loot(realms[owner], realms[sole], resource, 10);
      receipt(year, sole, 'Plunder', 'gold', gold);
      receipt(year, sole, 'Plunder', resource, goods);
      burnVillage(year, village);
      year.news.push({
        tick,
        mark: 'raid',
        text: `${taker} raided ${name}: ${Math.floor(gold)} gold, ${Math.floor(goods)} ${resource}. Burned for 60s.`,
      });
    } else if (village.seconds >= claimTime(village)) {
      earn(year, sole, holder!.army, 'claim', name);
      village.owner = sole;
      if (sole === 'player') year.firstVillage ??= village.kind;
      village.holder = holder!.army;
      const loss =
        owner === 'neutral' ? '' : owner === 'player' ? ' You lost it.' : ' Veyra lost it.';
      year.news.push({ tick, mark: 'claim', text: `${taker} claimed ${name}.${loss}` });
    }
    if (owner !== village.owner) {
      village.taking = 'neutral';
      village.raidLimit = raidTime;
      village.seconds = village.raidSeconds = 0;
    }
  }
  if (tick % 15 === 0 && village.owner !== 'neutral') {
    const realm = realms[village.owner];
    const amount =
      villageYield(village, season, stewardAt(village, year.units, realm)) *
      courtYield(village, year.seats);
    const before = realm[resource]!;
    realm[resource] = Math.min(
      capacity(realm, resource),
      Math.round((realm[resource]! + amount) * 1000) / 1000,
    );
    receipt(year, village.owner, village.kind, resource, realm[resource]! - before);
  }
}
