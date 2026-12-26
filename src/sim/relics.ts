import { earn } from './captains';
import { distance, other } from './data';
import type { Neutral } from './events';
import { production, reach, stewardAt, villageYield } from './holdings';
import { capacity } from './keep';
import { sidelined, unavailable } from './loyalty';
import { courtYield } from './politics';
import { recordSight } from './spies';
import type { Pos, Side } from './types';
import { receipt } from './war-record';
import {
  span,
  clock,
  point,
  season,
  sides,
  squadEyes,
  type Seat,
  type Squad,
  type Year,
} from './year';

export const wildLimit = 46;
export const ruins = [
  'fallen watchtower',
  'drowned chapel',
  'standing stones',
  'sealed cave',
  'old battlefield',
];
export const treasures = {
  horn: ['Horn of Dawn', 'Once a season: no rout or loyalty loss for 60s.'],
  ember: ['Ember Banner', 'Kilns deal 25% more damage.'],
  veil: ['Veil of the Fen', 'Once a season: hide for 45s. Shards still shine.'],
  ring: ['Oath Ring', 'Guard a town for 60s to gain 1 favor.'],
  glass: ['Seer’s Glass', 'Spot the nearest rival army every 120s.'],
  seal: ['Tithe Seal', 'Your villages yield 25% more while you stand there.'],
  aegis: ['Warden’s Aegis', 'Take 15% less damage in battle.'],
  map: ['Road Map', 'March 15% faster outside the river.'],
  dawn: ['Dawn shard', ''],
  dusk: ['Dusk shard', ''],
  night: ['Night shard', ''],
};
export type Treasure = keyof typeof treasures;
export const shards: Treasure[] = ['dawn', 'dusk', 'night'];
export const relicIds = Object.keys(treasures) as Treasure[];
export type RelicOrder = { type: 'relic'; use: 'horn' | 'veil' };
type Bearer = { side: Side; army: number; name: string };
type Claim = Bearer & { progress: number };
type Site = Pos & {
  kind: number;
  found: boolean;
  seen: Record<Side, boolean>;
  guards: Neutral[];
  search?: Claim;
};
type Item = {
  site: number;
  holder?: Bearer;
  drop?: Pos;
  pickup?: Claim;
  since: number;
  used?: number;
  until?: number;
  loyalty?: number;
  court?: string;
};
export type Relics = {
  sites: Site[];
  items: Record<Treasure, Item>;
  crown?: { side: Side; start: number };
};

export function newRelics(seed: number): Relics {
  const pairSeed = seed | 1;
  let state = (pairSeed ^ (pairSeed >>> 16) ^ 0xb5297a4d) >>> 0;
  function shuffle<Value>(values: Value[]) {
    for (let index = values.length - 1; index > 0; index--) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const swap = Math.floor((state / 4294967296) * (index + 1));
      [values[index], values[swap]] = [values[swap], values[index]];
    }
    return values;
  }
  const sites: Site[] = [];
  const places = [
    [-51, 34],
    [-30, 39],
    [6, 40],
    [30, 39],
    [51, 34],
  ];
  const pairs = shuffle([0, 1, 2, 3, 4]);
  const mirror = (seed & 1) ^ 1;
  const odd = shuffle([1, -1])[mirror];
  for (const [kind, [left, depth]] of places.entries()) {
    for (const sign of [1, -1]) {
      const site: Site = {
        x: left * sign,
        z: depth * sign,
        kind,
        found: false,
        seen: { player: false, enemy: false },
        guards: [],
      };
      const pair = pairs.indexOf(kind);
      if (pair < 2 || (pair === 2 && sign === odd)) {
        for (const offset of [-1, 1]) {
          const pos = { x: site.x + offset * 1.4, z: site.z };
          site.guards.push({
            ...pos,
            goal: pos,
            id: `tomb-${sites.length}-${offset}`,
            side: 'neutral',
            army: -1,
            kind: 'levy',
            hp: 38,
            stance: 'hold',
            moving: false,
            fired: -2,
            hit: -2,
            damage: { player: 0, enemy: 0 },
          });
        }
      }
      sites.push(site);
    }
  }
  const order = shuffle(sites.map((_, index) => index));
  const items = {} as Relics['items'];
  const relics = shuffle(relicIds.filter((id) => !shards.includes(id)));
  for (const [index, id] of [...shards, ...relics].entries())
    items[id] = { site: order[index % 10] ^ mirror, since: 0 };
  return { sites, items };
}

export function carries(
  holder: Pick<Bearer, 'side' | 'army'> | undefined,
  unit: Pick<Squad, 'army' | 'side'>,
) {
  return holder?.side === unit.side && holder.army === unit.army;
}
function equipped(state: Relics, unit: Squad) {
  return relicIds.some((id) => !shards.includes(id) && carries(state.items[id].holder, unit));
}
export function relicSight(year: Year, side: Side) {
  const { items } = year.relics!;
  const rival = other(side);
  let beams = 0;
  for (const id of shards) {
    const bearer = items[id].holder;
    if (bearer?.side === rival) beams |= 1 << bearer.army;
  }
  const veil = items.veil;
  const hidden =
    veil.holder?.side === rival && (veil.until ?? 0) > year.tick ? 1 << veil.holder.army : 0;
  return { rival, beams, hidden: hidden & ~beams };
}
export function relicView(year: Year, side: Side) {
  const { sites, items, crown } = year.relics!;
  return {
    crown,
    sites: sites.map((site) => ({
      ...point(site),
      kind: site.kind,
      known: site.seen[side],
      found: site.found,
      guards: site.seen[side] ? site.guards.map(({ x, z, hp }) => ({ x, z, hp })) : [],
      search: site.search,
    })),
    items: relicIds.map((id) => {
      const { holder, drop, pickup, site, until, used } = items[id];
      return {
        id,
        holder,
        drop,
        pickup,
        until,
        used,
        origin: sites[site].found ? site : undefined,
      };
    }),
  };
}
const owner = (side: Side) => (side === 'player' ? 'Your' : 'Veyra’s');
const tell = (year: Year, text: string) => year.news.push({ tick: year.tick, text, relic: true });
export function useRelic(year: Year, side: Side, id: RelicOrder['use']) {
  if (!year.relics || (id !== 'horn' && id !== 'veil')) return 'Choose the horn or the veil.';
  const item = year.relics.items[id];
  if (item.holder?.side !== side) return 'Find this relic first.';
  const leader = year.realms[side].captains![item.holder.army];
  const error = unavailable(leader, year.tick);
  if (error) return error;
  const turn = Math.floor(year.tick / span(year));
  if ((item.until ?? 0) > year.tick) return 'That relic is already active.';
  if (item.used === turn) return 'Wait for the next season.';
  if (id === 'veil' && shards.some((key) => carries(year.relics!.items[key].holder, item.holder!)))
    return 'The light of a shard cannot be hidden.';
  item.used = turn;
  item.until = year.tick + (id === 'horn' ? 60 : 45);
  if (id === 'horn') item.loyalty = leader.loyalty;
  tell(year, `${leader.name} used the ${treasures[id][0]} until ${clock(item.until)}.`);
  return null;
}

export function holdLoyalty(year: Year) {
  const horn = year.relics?.items.horn;
  if (!horn?.holder || horn.until === undefined || horn.until < year.tick) return;
  const leader = year.realms[horn.holder.side].captains![horn.holder.army];
  if (leader.loyalty < horn.loyalty!) {
    leader.loyalty = horn.loyalty!;
    leader.reason = 'Horn of Dawn';
  }
  horn.loyalty = leader.loyalty;
  leader.shocks.length = 0;
}

export function guardTurn(year: Year, hits: Map<Squad, number>, targets: Neutral[]) {
  for (const site of year.relics!.sites) {
    for (const guard of site.guards) {
      targets.push(guard);
      if (year.tick - guard.fired < 2) continue;
      let range = 6;
      const closest: Squad[] = [];
      for (const unit of year.units) {
        const gap = distance(guard, unit);
        if (gap > range) continue;
        if (gap < range) closest.length = 0;
        range = gap;
        closest.push(unit);
      }
      for (const unit of closest) {
        hits.set(unit, (hits.get(unit) ?? 0) + 4 / closest.length);
        guard.fired = year.tick;
      }
    }
  }
}

function claimant(year: Year, pos: Pos, vacant: boolean) {
  let choice: Squad | undefined, side: Side | undefined;
  for (const unit of year.units) {
    if (distance(unit, pos) > 4 || sidelined(year, unit)) continue;
    if (side && side !== unit.side) return;
    side = unit.side;
    if (vacant && equipped(year.relics!, unit)) continue;
    if (!choice || (unit.kind === 'scout' && choice.kind !== 'scout')) choice = unit;
  }
  return choice;
}
function claim(year: Year, unit: Squad, previous?: Claim): Claim {
  if (previous && carries(previous, unit)) return previous;
  const { side, army } = unit;
  return { side, army, name: year.realms[side].captains![army].name, progress: 0 };
}
function take(year: Year, item: Item, { side, army, name }: Claim) {
  item.holder = { side, army, name };
  item.since = year.tick;
  delete item.drop;
  delete item.pickup;
}
function drop(year: Year, id: Treasure, pos: Pos) {
  const item = year.relics!.items[id];
  item.drop = point(pos);
  item.since = year.tick;
  delete item.holder;
  delete item.until;
  delete item.court;
  tell(year, `${treasures[id][0]} fell at ${location(pos)}. Hold it for 10s.`);
}
export function location(pos: Pos) {
  return `${Math.round(Math.abs(pos.x))} ${pos.x < 0 ? 'west' : 'east'}, ${Math.round(Math.abs(pos.z))} ${pos.z < 0 ? 'north' : 'south'}`;
}
export function lostArmy(year: Year, unit: Squad) {
  if (year.units.some((ally) => ally.hp > 0 && carries(unit, ally))) return;
  for (const id of relicIds) if (carries(year.relics!.items[id].holder, unit)) drop(year, id, unit);
}

function explore(year: Year, state: Relics) {
  if (state.sites.every((site) => site.found && site.seen.player && site.seen.enemy)) return;
  const eyes = { player: squadEyes(year, 'player'), enemy: squadEyes(year, 'enemy') };
  for (const [index, site] of state.sites.entries()) {
    for (const side of sides)
      if (!site.seen[side] && eyes[side].some((eye) => distance(eye, site) <= eye.radius))
        site.seen[side] = true;
    if (site.found) continue;
    if (site.guards.length) {
      for (const guard of site.guards) {
        guard.hp -= guard.damage.player + guard.damage.enemy;
        guard.damage.player = guard.damage.enemy = 0;
      }
      site.guards = site.guards.filter((guard) => guard.hp > 0);
      continue;
    }
    const unit = claimant(year, site, false);
    if (!unit) {
      delete site.search;
      continue;
    }
    const search = (site.search = claim(year, unit, site.search));
    const where = `the ${site.z < 0 ? 'northern' : 'southern'} ${ruins[site.kind]}`;
    if (!search.progress)
      tell(
        year,
        `${owner(unit.side)} ${unit.kind === 'scout' ? 'scouts' : 'troops'} search ${where}.`,
      );
    search.progress += unit.kind === 'scout' ? 2 : 1;
    if (search.progress < 20) continue;
    site.found = true;
    delete site.search;
    for (const id of relicIds) {
      const item = state.items[id];
      if (item.site !== index) continue;
      earn(year, unit.side, unit.army, shards.includes(id) ? 'shard' : 'relic', treasures[id][0]);
      tell(
        year,
        `${owner(unit.side)} captain ${search.name} found the ${treasures[id][0]} at ${where}.`,
      );
      if (shards.includes(id) || !equipped(state, unit)) take(year, item, search);
      else drop(year, id, site);
    }
  }
}

type Favor = (year: Year, seat: Seat, side: Side, amount: number, deed: string) => void;
function passive(year: Year, id: Treasure, item: Item, holder: Bearer, favor: Favor) {
  const { tick } = year;
  const { side } = holder;
  if (id === 'ring') {
    const seat = year.seats.find(
      (seat) =>
        seat.guard === side &&
        year.units.some(
          (unit) => carries(holder, unit) && !sidelined(year, unit) && distance(unit, seat) < reach,
        ),
    );
    if (!seat) {
      delete item.court;
      return;
    }
    if (seat.id !== item.court) {
      item.court = seat.id;
      item.since = tick - 1;
    }
    if ((tick - item.since) % 60 === 0) favor(year, seat, side, 1, 'guarded us with the Oath Ring');
  }
  if (id === 'glass' && tick > item.since && (tick - item.since) % 120 === 0) {
    const army = year.units.filter((unit) => carries(holder, unit));
    const { hidden } = relicSight(year, side);
    const rivals = year.units.filter((unit) => unit.side !== side && !(hidden & (1 << unit.army)));
    const gap = (foe: Squad) => Math.min(...army.map((unit) => distance(foe, unit)));
    const nearest = rivals.sort((first, second) => gap(first) - gap(second))[0];
    if (!nearest) return;
    const seen = rivals.filter((unit) => unit.army === nearest.army);
    recordSight(year, side, seen, []);
    year.marks[side] = year.marks[side].filter((mark) => !seen.some((unit) => mark.id === unit.id));
    for (const unit of seen)
      year.marks[side].push({ ...point(unit), id: unit.id, kind: unit.kind, tick });
    year.news.push({
      tick,
      side,
      text: `Seer’s Glass · ${clock(tick)} · Rival army at ${location(nearest)}.`,
    });
  }
  if (id === 'seal' && tick % 15 === 0) {
    const realm = year.realms[side];
    for (const village of year.villages!) {
      if (
        village.owner !== side ||
        village.burnedUntil >= tick ||
        !year.units.some(
          (unit) =>
            carries(holder, unit) && distance(unit, village) <= reach && !sidelined(year, unit),
        )
      )
        continue;
      const { resource } = production[village.kind];
      const bonus =
        (villageYield(village, season(tick, year), stewardAt(village, year.units, realm)) *
          courtYield(village, year.seats)) /
        4;
      const before = realm[resource]!;
      realm[resource] = Math.min(
        capacity(realm, resource),
        Math.round((before + bonus) * 1000) / 1000,
      );
      receipt(year, side, village.kind, resource, realm[resource]! - before);
    }
  }
}

export function relicTick(year: Year, favor: Favor) {
  const state = year.relics!;
  const { tick } = year;
  holdLoyalty(year);
  for (const id of relicIds) {
    const item = state.items[id];
    const holder = item.holder;
    if (holder && year.realms[holder.side].captains![holder.army].routUntil > tick) {
      const unit = year.units.find((unit) => carries(holder, unit));
      if (unit) drop(year, id, unit);
    }
    if (item.drop && tick > item.since) {
      const unit = claimant(year, item.drop, !shards.includes(id));
      if (!unit) {
        delete item.pickup;
        continue;
      }
      const pickup = (item.pickup = claim(year, unit, item.pickup));
      if (++pickup.progress >= 10) {
        tell(year, `${pickup.name} recovered the ${treasures[id][0]} at ${location(item.drop)}.`);
        take(year, item, pickup);
      }
    }
    if (item.holder) passive(year, id, item, item.holder, favor);
  }
  explore(year, state);
  for (const side of sides) {
    const count = shards.filter((id) => state.items[id].holder?.side === side).length;
    if (count && count < 3 && tick % span(year) === 0 && tick < 3 * span(year)) {
      const realm = year.realms[side];
      realm.word = Math.min(10, realm.word + 1);
    }
    if (state.crown?.side === side && count < 3) {
      delete state.crown;
      tell(year, 'A shard fell. The reforging stopped.');
    }
    if (count !== 3 || tick < 2 * span(year)) continue;
    if (!state.crown) {
      state.crown = { side, start: tick };
      tell(
        year,
        `${owner(side)} captains hold all three shards. The crown will be reforged at ${clock(tick + 60)} unless one falls.`,
      );
    } else if (tick - state.crown.start >= 60) {
      year.end = 'crown';
      year.winner = side;
      const text = `${owner(side)} captains reforged the Ashen Crown.`;
      tell(year, text);
      year.story = { rank: 10, text: `${clock(tick)} · ${text}` };
    }
  }
}
