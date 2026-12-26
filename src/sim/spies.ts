import { distance, other } from './data';
import type { Region } from './courts';
import type { Building, Keep, Resource } from './keep';
import type { Troop } from './troops';
import type { Pos, Side } from './types';
import type { Deal, Eye, Squad, Year, YearOrder } from './year';

export const spyRules = {
  scout: {
    name: 'Scouts',
    beats: null,
    speed: 2.2,
    sight: 1.5,
    health: 28,
    gold: 25,
    food: 5,
    timber: 0,
    stone: 0,
    damage: 0,
    siege: 0,
    range: 0,
  },
  gold: 40,
  travel: 30,
  duration: 60,
  word: 1,
  interval: 120,
  watch: { base: 20, walls: 15, market: 10, redreach: 15, scale: 100 },
  rout: { losses: 2, loyalty: 5 },
  policy: {
    firstScout: 105,
    scoutInterval: 420,
    firstSpy: 150,
    spyInterval: 300,
    reserve: 15,
    front: 12,
    priority: 22,
    strength: 11,
    plunderBelow: 25,
  },
  fade: 300,
  minimumOpacity: 0.55,
  random: {
    step: 0x9e3779b9,
    mix: 0x21f0aaad,
    finish: 0x735a2d97,
    high: 16,
    low: 15,
    scale: 2 ** 32,
  },
} as const;

export type SpyTarget = 'keep' | Region;
export type SpyOrder = { type: 'spy'; target: SpyTarget };
type Mission = { target: SpyTarget; arrives: number; ends: number };
type Action =
  | { type: 'build'; building: Building }
  | { type: 'raise'; kind: Troop }
  | { type: 'offer'; court: Region; deal: Deal | 'send_food' }
  | { type: 'improve'; village: string; name: string };
type Stamped = { source: 'seen' | 'spied' | 'rumoured'; tick: number };
type Report =
  | { type: 'stores'; stores: Record<Resource, number>; intercepted: boolean }
  | { type: 'keep'; built: Building[]; work: Keep['work'] }
  | { type: 'march'; armies: { name: string; goals: Pos[] }[] }
  | {
      type: 'court';
      court: Region;
      favor: number;
      deed: string;
      proof: string;
      pledges: number;
      due: number | null;
    };
type Sighting = {
  type: 'sighting';
  id: string;
  captain: string;
  kind: Troop;
  pos: Pos;
  hp: number;
};
export type Fact = Stamped & (Report | Action | Sighting | { type: 'quiet' });
export type Knowledge = { spy: Mission | null; facts: Record<string, Fact> };
const ledger = (): Knowledge => ({ spy: null, facts: {} });
export function newIntelligence(seed: number) {
  return {
    state: seed >>> 0,
    player: ledger(),
    enemy: ledger(),
    unseen: { player: [] as Action[], enemy: [] as Action[] },
  };
}

function roll(year: Year, limit: number) {
  const intel = year.intelligence!;
  const { step, mix, finish, high, low, scale } = spyRules.random;
  intel.state = (intel.state + step) >>> 0;
  let bits = intel.state;
  bits = Math.imul(bits ^ (bits >>> high), mix);
  bits = Math.imul(bits ^ (bits >>> low), finish);
  return Math.floor((((bits ^ (bits >>> low)) >>> 0) / scale) * limit);
}

export function catchChance(year: Year, defender: Side) {
  const { watch } = spyRules;
  const { built } = year.realms[defender].keep!;
  return (
    watch.base +
    (built.includes('walls') ? watch.walls : 0) +
    (built.includes('market') ? watch.market : 0) +
    (year.seats.some((seat) => seat.id === 'redreach' && seat.oath === defender)
      ? watch.redreach
      : 0)
  );
}

export function sendSpy(year: Year, side: Side, target: SpyTarget) {
  const known = year.intelligence?.[side];
  if (!known || (target !== 'keep' && !year.seats.some((seat) => seat.id === target)))
    return 'Choose the rival keep or a court.';
  if (known.spy) return 'You already have a spy away.';
  if (year.realms[side].gold < spyRules.gold) return `A spy needs ${spyRules.gold} gold.`;
  year.realms[side].gold -= spyRules.gold;
  const arrives = year.tick + spyRules.travel;
  known.spy = { target, arrives, ends: arrives + spyRules.duration };
  return null;
}

function stores(year: Year, viewer: Side, intercepted: boolean) {
  const { gold, food, timber, stone } = year.realms[other(viewer)];
  year.intelligence![viewer].facts.stores = {
    type: 'stores',
    tick: year.tick,
    source: 'spied',
    intercepted,
    stores: { gold, food, timber: timber!, stone: stone! },
  };
}

export function recordKeep(year: Year, viewer: Side, source: 'spied' | 'seen') {
  const { built, work } = year.realms[other(viewer)].keep!;
  year.intelligence![viewer].facts.keep = {
    type: 'keep',
    source,
    tick: year.tick,
    built: [...built],
    work: work && { ...work },
  };
}

export function refreshReport(year: Year, viewer: Side) {
  const { spy, facts } = year.intelligence![viewer];
  const { tick } = year;
  if (!spy || tick < spy.arrives || tick >= spy.ends) return;
  const rival = other(viewer);
  const realm = year.realms[rival];
  if (spy.target === 'keep') {
    stores(year, viewer, false);
    recordKeep(year, viewer, 'spied');
    const armies = realm.captains!.map(({ name }, army) => {
      const goals: Pos[] = [];
      for (const unit of year.units) {
        if (unit.side !== rival || unit.army !== army) continue;
        const { x, z } = unit.goal;
        if (!goals.some((goal) => goal.x === x && goal.z === z)) goals.push({ x, z });
      }
      return { name, goals };
    });
    facts.march = { type: 'march', source: 'spied', tick, armies };
  } else {
    const seat = year.seats.find((item) => item.id === spy.target)!;
    const { proof, pledges } = seat.hearings[rival];
    facts[seat.id] = {
      type: 'court',
      source: 'spied',
      tick,
      court: seat.id,
      favor: rival === 'player' ? seat.favor : -seat.favor,
      deed: seat.deed[rival],
      proof,
      pledges,
      due: realm.promise?.place === seat.id ? realm.promise.due : null,
    };
  }
}

export function recordSight(year: Year, viewer: Side, visible: Squad[], view: Eye[]) {
  const { facts } = year.intelligence![viewer];
  const leaders = year.realms[other(viewer)].captains!;
  for (const { id, army, kind, hp, x, z } of visible)
    facts[id] = {
      type: 'sighting',
      id,
      captain: leaders[army].name,
      kind,
      hp,
      pos: { x, z },
      tick: year.tick,
      source: 'seen',
    };
  for (const site of year.villages!) {
    if (site.level !== 2 || site.owner !== other(viewer) || !inView(view, site)) continue;
    facts[site.id] = {
      type: 'improve',
      village: site.id,
      name: site.name,
      source: 'seen',
      tick: year.tick,
    };
  }
}

const inView = (view: Eye[], site: Pos) => view.some((eye) => distance(eye, site) <= eye.radius);

export function observeOrder(year: Year, viewer: Side, order: YearOrder, view: Eye[], keep: Pos) {
  const intel = year.intelligence!;
  const { facts, spy } = intel[viewer];
  let site: Pos = keep;
  let action: Action;
  if (order.type === 'build' && order.work === 'improve') {
    const village = year.villages!.find((item) => item.id === order.place)!;
    site = village;
    action = { type: 'improve', village: village.id, name: village.name };
  } else if (order.type === 'build') action = { type: 'build', building: order.work };
  else if (order.type === 'raise') {
    site = year.units.at(-1)!;
    action = { type: 'raise', kind: order.kind };
  } else if (
    order.type === 'court' &&
    !['mill', 'grain', 'store', 'tower', 'aid'].includes(order.deal)
  ) {
    const court = year.seats.find((item) => item.id === order.place)!;
    site = court;
    action = { type: 'offer', court: court.id, deal: order.deal };
  } else return;
  const target = action.type === 'offer' ? action.court : action.type === 'build' ? 'keep' : null;
  const spied = spy && spy.arrives <= year.tick && spy.target === target;
  if (!spied && !inView(view, site)) intel.unseen[viewer].push(action);
  else {
    const key = action.type === 'improve' ? action.village : action.type;
    facts[key] = { ...action, tick: year.tick, source: spied ? 'spied' : 'seen' };
  }
}

export function intelligenceTick(year: Year, side: Side, describe: (action: Action) => string) {
  const { tick, intelligence: intel } = year;
  const known = intel![side];
  const { spy } = known;
  const defender = other(side);
  if (spy?.ends === tick) known.spy = null;
  if (spy?.arrives === tick) {
    if (roll(year, spyRules.watch.scale) < catchChance(year, defender)) {
      known.spy = null;
      const realm = year.realms[side];
      const loss = Math.min(realm.word, spyRules.word);
      realm.word -= loss;
      stores(year, defender, true);
      year.news.push(
        { tick, side, caught: true, text: `Spy caught. Lost ${loss} Word and exposed our stores.` },
        { tick, side: defender, text: 'Caught a spy. Rival stores revealed in What we know.' },
      );
    } else year.news.push({ tick, side, text: `Spy reporting for ${spyRules.duration}s.` });
  }
  refreshReport(year, side);
  if (tick % spyRules.interval) return;
  const pool = intel!.unseen[side];
  const action = pool.length ? pool[roll(year, pool.length)] : null;
  pool.length = 0;
  known.facts[`rumour:${tick}`] = { ...(action ?? { type: 'quiet' }), tick, source: 'rumoured' };
  const text = action ? describe(action) : 'No unseen offers, musters or new work.';
  year.news.push({ tick, side, rumour: true, text: `Rumour · ${text}` });
}
