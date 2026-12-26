import { clamp, distance } from './data';
// Land: dry lightning and the heavy summer fronts.
import { landRules, lightning, warnFlood, woodNames } from './land';
import { receipt } from './war-record';
import { earn } from './captains';
import { sidelined } from './loyalty';
import type { Neutral } from './events';
import { burnVillage, reach, stewardAt, villageYield, type Village } from './holdings';
import { capacity } from './keep';
import { parleyRules } from './parley';
import { courtYield } from './politics';
import type { Pos, Side } from './types';
import {
  voteDeadline,
  span,
  clock,
  point,
  SEASON,
  season,
  sides,
  THAW,
  title,
  type Seat,
  type Squad,
  type Year,
} from './year';

export const worldRules = {
  notice: 30,
  margin: 120,
  camp: { latitude: 26, size: 3, hp: 45, gold: 60, returnAfter: 240 },
  bandit: { range: 5, damage: 5, cooldown: 2 },
  raid: { first: 180, interval: 180, duration: 120, size: 2, hp: 58, gold: 20, pace: 0.88 },
  caravan: {
    first: 120,
    interval: 150,
    duration: 60,
    hp: 38,
    radius: 6,
    gold: 30,
    favor: 2,
    loot: 60,
  },
  roads: [
    ['redreach', 'saltmere', -14],
    ['elderfen', 'highmere', 14],
  ] as const,
  rain: { windows: [150, 320], jitter: 90, duration: 60, width: 16, pace: 0.85, range: 3 },
  blizzard: { offset: 30, duration: 45, sight: 4 },
};

type Window = { announce: number; start: number; end: number };
export type Route = Window & { kind: 'caravan'; place: Seat['id']; to: Seat['id']; ford: number };
type Raid = Window & { kind: 'raid'; place: Pos; side: Side };
type Rain = Window & { kind: 'rain'; place: 'north' | 'south' };
type Lightning = Window & { kind: 'lightning'; place: number };
export type WorldEvent =
  Route | Raid | Rain | Lightning | (Window & { kind: 'blizzard'; place: 'valley' });
const lastFront = (SEASON: number) => 2 * SEASON - landRules.floodDelay - landRules.flood;

export function scheduleWorld(seed: number, SEASON = 480): WorldEvent[] {
  const THAW = 3 * SEASON;
  const { notice, margin, raid, caravan, roads, rain, blizzard, camp } = worldRules;
  let state = seed >>> 0;
  const roll = (limit: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * limit);
  };
  const times = (start: number, duration: number) => ({
    announce: start - notice,
    start,
    end: start + duration,
  });
  const list: WorldEvent[] = [];
  const place = { x: 0, z: roll(2) ? camp.latitude : -camp.latitude };
  let target = roll(2);
  for (let start = raid.first; start <= THAW - margin; start += raid.interval) {
    list.push({ kind: 'raid', place, side: sides[target], ...times(start, raid.duration) });
    target = 1 - target;
  }
  let origin = roll(2);
  for (let start = caravan.first; start <= THAW - margin; start += caravan.interval) {
    const [west, east, ford] = roads[roll(roads.length)];
    list.push({
      kind: 'caravan',
      place: origin ? east : west,
      to: origin ? west : east,
      ford,
      ...times(start, caravan.duration),
    });
    origin = 1 - origin;
  }
  for (const offset of [0, SEASON]) {
    let north = roll(2);
    for (const window of rain.windows) {
      list.push({
        kind: 'rain',
        place: north ? 'north' : 'south',
        ...times(Math.min(offset + window + roll(rain.jitter), lastFront(SEASON)), rain.duration),
      });
      north = 1 - north;
    }
  }
  const winter = 2 * SEASON + blizzard.offset;
  list.push({
    kind: 'blizzard',
    place: 'valley',
    ...times(winter + roll(THAW - margin - winter), blizzard.duration),
  });
  if (roll(100) < 34)
    list.push({
      kind: 'lightning',
      place: roll(woodNames.length),
      ...times(SEASON + 35 + roll(55), 1),
    });
  return list.sort((left, right) => left.start - right.start);
}

const pair = () => ({ player: 0, enemy: 0 });
function neutral(id: string, pos: Pos, hp: number): Neutral {
  return {
    ...point(pos),
    goal: point(pos),
    id,
    side: 'neutral',
    army: -1,
    kind: 'levy',
    hp,
    stance: 'hold',
    moving: false,
    fired: -10,
    hit: -10,
    damage: pair(),
  };
}
function party(place: Pos, kind: 'camp' | 'raid') {
  const { size, hp } = worldRules[kind];
  const units = Array.from({ length: size }, (_, index) =>
    neutral(
      `${kind}-${index}`,
      {
        x: place.x + (index - (size - 1) / 2) * 1.6,
        z: place.z + (index % 2 ? 1 : -1),
      },
      hp,
    ),
  );
  return { units, damage: pair() };
}
type Party = ReturnType<typeof party>;
export type World = {
  schedule: WorldEvent[];
  hold: Pos;
  camp: Party;
  returns: number;
  raid: { event: Raid; target: string; party: Party } | null;
  wagon: {
    route: Route;
    cart: Neutral;
    escort: Record<Side, number>;
    pressing: Record<Side, number>;
    guards: Record<Side, number[]>;
  } | null;
  rain: Rain | null;
  blizzard: Window | null;
  stats: Record<
    Side,
    {
      raids: number;
      burned: number;
      cleared: number;
      escorted: number;
      plundered: number;
      wet: number;
    }
  >;
};
function checkedSchedule(input: WorldEvent[], SEASON: number) {
  const THAW = 3 * SEASON;
  if (!Array.isArray(input) || input.length > THAW) throw Error('Invalid world schedule.');
  const schedule = structuredClone(input).sort((left, right) => left.start - right.start);
  const { margin, notice, roads } = worldRules;
  const busy = { rain: 0, blizzard: 0, raid: 0, caravan: 0, lightning: 0 };
  let previousRaid: Raid | undefined;
  let previousOrigin: Side | undefined;
  for (const event of schedule) {
    const { announce, start, end, kind } = event;
    if (
      ![announce, start, end].every(Number.isInteger) ||
      announce < 1 ||
      start - announce < notice ||
      start < margin ||
      start > THAW - margin ||
      end <= start ||
      end > THAW ||
      !Object.hasOwn(busy, kind) ||
      (kind === 'raid' ? announce : start) <= busy[kind]
    )
      throw Error('Invalid world event window.');
    busy[kind] = end;
    if (kind === 'lightning') {
      if (
        start < SEASON ||
        end > SEASON * 2 ||
        end !== start + 1 ||
        start - announce !== notice ||
        !Number.isInteger(event.place) ||
        !woodNames[event.place]
      )
        throw Error('Invalid lightning strike.');
      busy.lightning = THAW;
    } else if (kind === 'raid') {
      if (
        event.place.x !== 0 ||
        !Number.isFinite(event.place.z) ||
        Math.abs(event.place.z) > 29 ||
        !sides.includes(event.side) ||
        (previousRaid &&
          (previousRaid.side === event.side || previousRaid.place.z !== event.place.z))
      )
        throw Error('Invalid bandit raid.');
      previousRaid = event;
    } else if (kind === 'caravan') {
      const road = roads.find(
        ([west, east, ford]) =>
          ford === event.ford &&
          ((west === event.place && east === event.to) ||
            (east === event.place && west === event.to)),
      );
      const origin = road?.[0] === event.place ? 'player' : 'enemy';
      if (!road || origin === previousOrigin) throw Error('Invalid caravan route.');
      previousOrigin = origin;
    } else if (
      kind === 'rain'
        ? start > lastFront(SEASON) || end > SEASON * 2 || !['north', 'south'].includes(event.place)
        : start < SEASON * 2 || event.place !== 'valley'
    ) {
      throw Error('Invalid weather front.');
    }
  }
  return schedule;
}
export function newWorld(seed: number, supplied?: WorldEvent[], SEASON = 480): World {
  const schedule =
    supplied === undefined ? scheduleWorld(seed, SEASON) : checkedSchedule(supplied, SEASON);
  const hold = schedule.find((event) => event.kind === 'raid')?.place ?? {
    x: 0,
    z: worldRules.camp.latitude,
  };
  const stats = () => ({ raids: 0, burned: 0, cleared: 0, escorted: 0, plundered: 0, wet: 0 });
  return {
    schedule,
    hold,
    camp: party(hold, 'camp'),
    returns: 0,
    raid: null,
    wagon: null,
    rain: null,
    blizzard: null,
    stats: { player: stats(), enemy: stats() },
  };
}

export function rainCenter(front: Rain, tick: number) {
  return (
    (front.place === 'north' ? 1 : -1) *
    (60 + worldRules.rain.width) *
    ((tick - front.start) / (front.end - front.start) - 0.5)
  );
}
export function inRain(front: Rain | null | undefined, pos: Pos, tick: number) {
  return (
    !!front &&
    tick >= front.start &&
    tick < front.end &&
    Math.abs(pos.z - rainCenter(front, tick)) <= worldRules.rain.width / 2
  );
}
export function caravanPoint(route: Route, seats: Seat[], tick: number): Pos {
  const from = seats.find((seat) => seat.id === route.place)!;
  const to = seats.find((seat) => seat.id === route.to)!;
  const bridge = { x: 0, z: route.ford };
  const first = distance(from, bridge);
  const last = distance(bridge, to);
  const travelled = clamp((tick - route.start) / (route.end - route.start), 0, 1) * (first + last);
  const [start, end, fraction] =
    travelled < first
      ? [from, bridge, travelled / first]
      : [bridge, to, (travelled - first) / last];
  const curve = 2 * fraction * (1 - fraction);
  return {
    x: start.x + (end.x - start.x) * fraction + (curve * 12) / 14,
    z: start.z + (end.z - start.z) * fraction + (curve * 32) / 12,
  };
}

export function worldLabel(event: WorldEvent, seats: Seat[]) {
  const name = (id: string) => seats.find((seat) => seat.id === id)!.name;
  switch (event.kind) {
    case 'raid':
      return `Bandit raid on ${event.side === 'player' ? 'your lands' : 'Veyra’s lands'}`;
    case 'caravan':
      return `Caravan: ${name(event.place)} → ${name(event.to)}`;
    case 'rain':
      return `Rain from the ${event.place}`;
    case 'lightning':
      return `Dry lightning at ${woodNames[event.place]}`;
    case 'blizzard':
      return 'Blizzard across the valley';
  }
}
export function worldView(world: World, tick: number) {
  const { hold, returns, raid, wagon, rain, blizzard } = world;
  const next = world.schedule.find(
    (event) =>
      event.start > tick &&
      (event.kind !== 'lightning' || event.announce <= tick) &&
      (event.kind !== 'raid' || (event.start >= returns && (event.announce > tick || raid))),
  );
  const marker = (unit: Neutral) => ({ ...point(unit), hp: unit.hp });
  return {
    hold,
    returns,
    next,
    rain,
    blizzard,
    garrison: world.camp.units.map(marker),
    raid: raid && {
      target: raid.target,
      side: raid.event.side,
      start: raid.event.start,
      units: raid.party.units.map(marker),
    },
    wagon: wagon && {
      route: wagon.route,
      ...marker(wagon.cart),
      pressing: Math.max(wagon.pressing.player, wagon.pressing.enemy),
    },
    incoming: world.schedule.find(
      (event): event is Route =>
        event.kind === 'caravan' && event.announce <= tick && tick < event.start,
    ),
  };
}
function news(year: Year, text: string) {
  year.news.push({ tick: year.tick, text, world: true });
}
function raidTarget(year: Year, side: Side) {
  const value = (site: Village) =>
    villageYield(site, season(year.tick), stewardAt(site, year.units, year.realms[side])) *
    courtYield(site, year.seats);
  return year
    .villages!.filter((site) => site.owner === side)
    .sort((left, right) => value(right) - value(left))[0];
}
export function worldTick(year: Year) {
  const world = year.world!;
  const { tick, seats } = year;
  if (tick === world.returns) {
    world.camp = party(world.hold, 'camp');
    world.returns = 0;
    news(year, 'Bandits have rebuilt their hold.');
  }
  for (const event of world.schedule) {
    if (event.kind === 'lightning') {
      if (tick === event.announce)
        news(year, `${worldLabel(event, seats)} in 30s. Move clear of the trees.`);
      if (tick === event.start) lightning(year, event.place);
      continue;
    }
    if (tick === event.announce) {
      const notice = `in ${event.start - tick}s`;
      if (event.kind === 'raid') {
        const site = raidTarget(year, event.side);
        if (!site || world.returns > event.start) {
          news(
            year,
            `No bandit raid at ${clock(event.start)}: ${!site ? 'no held village' : 'hold cleared'}.`,
          );
          continue;
        }
        world.raid = { event, target: site.id, party: { units: [], damage: pair() } };
        news(year, `Bandit raid on ${site.name} ${notice}. Guard the village.`);
      } else {
        const rule =
          event.kind === 'rain'
            ? 'March −15%, archers −3 range.' +
              (event.start >= span(year) ? warnFlood(year, event.start) : '')
            : event.kind === 'blizzard'
              ? 'Sight −4 for 45s.'
              : `Stay within ${worldRules.caravan.radius} to escort. Press within ${parleyRules.plunder.range} for ${parleyRules.plunder.seconds}s to plunder; guards fight back.`;
        news(year, `${worldLabel(event, seats)} ${notice}. ${rule}`);
      }
    }
    if (tick === event.start) {
      if (event.kind === 'raid') {
        if (!world.raid) continue;
        const site = year.villages!.find((site) => site.id === world.raid!.target)!;
        if (site.owner !== event.side || world.returns) {
          news(year, `Raid on ${site.name} called off.`);
          world.raid = null;
          continue;
        }
        world.raid.party = party(event.place, 'raid');
        world.stats[event.side].raids++;
        news(year, `Bandits ride for ${site.name}.`);
      } else if (event.kind === 'caravan') {
        const cart = neutral('wagon', caravanPoint(event, seats, tick), worldRules.caravan.hp);
        cart.moving = true;
        world.wagon = {
          route: event,
          cart,
          escort: pair(),
          pressing: pair(),
          guards: { player: [], enemy: [] },
        };
        news(year, `${worldLabel(event, seats)} set out.`);
      } else {
        if (event.kind === 'rain') world.rain = event;
        else world.blizzard = event;
        news(year, `${worldLabel(event, seats)} until ${clock(event.end)}.`);
      }
    }
    if (tick === event.end && (event.kind === 'rain' || event.kind === 'blizzard')) {
      world[event.kind] = null;
      news(year, event.kind === 'rain' ? 'Rain cleared.' : 'Blizzard passed. Sight restored.');
    }
  }
  const { wagon, raid } = world;
  if (wagon) Object.assign(wagon.cart, caravanPoint(wagon.route, seats, tick));
  if (raid && raid.event.start < tick) {
    const site = year.villages!.find((site) => site.id === raid.target)!;
    for (const unit of raid.party.units) {
      const ratio = Math.min(1, worldRules.raid.pace / distance(unit, site));
      unit.x += (site.x - unit.x) * ratio;
      unit.z += (site.z - unit.z) * ratio;
      unit.moving = ratio < 1;
    }
  }
}

export function bandits(year: Year, hits: Map<Squad, number>) {
  const world = year.world!;
  const units = [...world.camp.units, ...(world.raid?.party.units ?? [])];
  const { range, cooldown, damage } = worldRules.bandit;
  for (const unit of units) {
    if (year.tick - unit.fired < cooldown) continue;
    let nearest = range;
    const targets: Squad[] = [];
    for (const squad of year.units) {
      const gap = distance(unit, squad);
      if (gap > nearest) continue;
      if (gap < nearest) targets.length = 0;
      nearest = gap;
      targets.push(squad);
    }
    for (const target of targets) {
      hits.set(target, (hits.get(target) ?? 0) + damage / targets.length);
      unit.fired = year.tick;
    }
  }
  return units;
}
function wounded(unit: Neutral, tick: number, total?: Record<Side, number>) {
  const { player, enemy } = unit.damage;
  const amount = player + enemy;
  if (!amount) return false;
  const share = Math.min(1, unit.hp / amount);
  if (total) for (const side of sides) total[side] += unit.damage[side] * share;
  unit.hp -= amount;
  unit.hit = tick;
  unit.damage = pair();
  return unit.hp <= 0;
}
function winner(year: Year, damage: Record<Side, number>) {
  return damage.player === damage.enemy
    ? sides[(year.seed + year.tick) % 2]
    : damage.player > damage.enemy
      ? 'player'
      : 'enemy';
}
function gold(year: Year, side: Side, amount: number, source: 'Roads' | 'Plunder' = 'Roads') {
  const realm = year.realms[side];
  receipt(year, side, source, 'gold', Math.min(amount, capacity(realm, 'gold') - realm.gold));
  realm.gold = Math.min(capacity(realm, 'gold'), realm.gold + amount);
}
function defeated(year: Year, group: Party) {
  if (!group.units.length) return;
  group.units = group.units.filter((unit) => !wounded(unit, year.tick, group.damage));
  if (!group.units.length) return winner(year, group.damage);
}
type Favor = (year: Year, seat: Seat, side: Side, amount: number, deed: string) => void;
export function settleWorld(year: Year, favor: Favor) {
  const world = year.world!;
  const { tick } = year;
  const { raid, wagon, stats } = world;
  const cleared = defeated(year, world.camp);
  if (cleared) {
    stats[cleared].cleared++;
    gold(year, cleared, worldRules.camp.gold);
    year.realms[cleared].word = Math.min(10, year.realms[cleared].word + 1);
    world.returns = tick + worldRules.camp.returnAfter;
    const returnTime =
      world.returns < voteDeadline(year)
        ? `Bandits return at ${clock(world.returns)}.`
        : 'No more raids this year.';
    news(year, `${title(cleared)} cleared the hold: +60 gold, +1 Word. ${returnTime}`);
    if (raid && tick < raid.event.start) {
      world.raid = null;
      news(year, 'The approaching raid was called off.');
    }
  }
  if (raid && tick >= raid.event.start) {
    const site = year.villages!.find((site) => site.id === raid.target)!;
    const slain = defeated(year, raid.party);
    if (slain) {
      gold(year, slain, worldRules.raid.gold);
      news(year, `${title(slain)} defeated the raiders at ${site.name}: +20 gold.`);
      world.raid = null;
    } else if (site.owner !== raid.event.side || tick >= raid.event.end) {
      news(year, `Bandits abandoned the raid on ${site.name}.`);
      world.raid = null;
    } else if (
      raid.party.units.some((unit) => distance(unit, site) <= 1) &&
      !year.units.some(
        (unit) =>
          unit.side === site.owner && !sidelined(year, unit) && distance(unit, site) <= reach,
      )
    ) {
      stats[site.owner].burned++;
      burnVillage(year, site);
      news(year, `Bandits burned ${site.name} for 60s. ${title(raid.event.side)} lost it.`);
      world.raid = null;
    }
  }
  if (!wagon) return;
  const { cart, route, escort, pressing } = wagon;
  const rules = worldRules.caravan;
  const destination = year.seats.find((seat) => seat.id === route.to)!;
  const risk = parleyRules.plunder;
  const nearby = pair();
  const attackers = pair();
  for (const unit of year.units) {
    if (sidelined(year, unit)) continue;
    const gap = distance(unit, cart);
    if (unit.stance === 'press') {
      if (unit.kind !== 'ram' && unit.kind !== 'scout' && gap <= risk.range) attackers[unit.side]++;
    } else if (gap <= rules.radius) {
      nearby[unit.side]++;
      const guards = wagon.guards[unit.side];
      guards[unit.army] = (guards[unit.army] ?? 0) + 1;
    }
  }
  for (const side of sides) pressing[side] = attackers[side] ? pressing[side] + 1 : 0;
  const subdued = wounded(cart, tick);
  const side = winner(year, pressing);
  if (subdued && pressing[side] >= risk.seconds && tick < route.end) {
    stats[side].plundered++;
    gold(year, side, rules.loot, 'Plunder');
    year.realms[side].word = Math.max(0, year.realms[side].word - risk.word);
    for (const seat of year.seats)
      if (seat.id === route.place || seat === destination)
        favor(year, seat, side, -risk.favor, 'plundered the caravan');
    news(
      year,
      `${title(side)} plundered the caravan: +${rules.loot} gold, −${risk.favor} favor at both courts, −${risk.word} Word.`,
    );
    world.wagon = null;
  } else if (tick < route.end) {
    cart.hp = Math.max(1, cart.hp);
    if (nearby.player !== nearby.enemy) escort[winner(year, nearby)]++;
  } else {
    const side = sides.find((side) => escort[side] * 2 > route.end - route.start);
    if (side) {
      stats[side].escorted++;
      const guards = wagon.guards[side];
      const best = guards.reduce((most, seconds) => Math.max(most, seconds), 0);
      earn(year, side, guards.indexOf(best), 'guard', `the caravan to ${destination.name}`);
      gold(year, side, rules.gold);
      favor(year, destination, side, rules.favor, 'escorted the caravan');
      news(year, `${title(side)} escorted the caravan: +30 gold, +2 favor at ${destination.name}.`);
    } else news(year, `Caravan reached ${destination.name} without an escort.`);
    world.wagon = null;
  }
}
