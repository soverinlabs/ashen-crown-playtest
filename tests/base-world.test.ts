import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { memory, senses, styles, think } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { distance, other } from '../src/sim/data';
import { caravanPoint, inRain, rainCenter, scheduleWorld } from '../src/sim/world';
import {
  eyes,
  keeps,
  newYear,
  point,
  recordYear,
  replayYear,
  SEASON,
  sides,
  stepYear,
  THAW,
  type Year,
} from '../src/sim/year';

test('the seeded schedule alternates roads and victims, with fair warning and seasonal bounds', () => {
  expect(scheduleWorld(17)).toEqual(scheduleWorld(17));
  expect(scheduleWorld(17)).not.toEqual(scheduleWorld(18));
  for (let seed = 1; seed <= 30; seed++) {
    const year = newYear(seed, null, 9);
    const { hold, schedule } = year.world!;
    expect(distance(hold, keeps.player)).toBe(distance(hold, keeps.enemy));
    for (const event of schedule) {
      expect(event.announce).toBeGreaterThanOrEqual(0);
      expect(event.start - event.announce).toBeGreaterThanOrEqual(30);
      expect(event.start).toBeGreaterThanOrEqual(120);
      expect(event.start).toBeLessThanOrEqual(THAW - 120);
      expect(event.end).toBeGreaterThan(event.start);
      expect(event.end).toBeLessThanOrEqual(THAW);
    }
    const raids = schedule.filter((event) => event.kind === 'raid');
    expect(raids.map((event) => event.start)).toEqual([180, 360, 540, 720, 900, 1080, 1260]);
    raids.forEach((event, index) => {
      expect(event.place).toEqual(hold);
      expect(event.side).toBe(index % 2 ? other(raids[0].side) : raids[0].side);
    });
    const trips = schedule.filter((event) => event.kind === 'caravan');
    expect(trips).toHaveLength(9);
    const origin = (index: number) => year.seats.find((seat) => seat.id === trips[index].place)!;
    trips.forEach((route, index) => {
      expect(route.start).toBe(120 + index * 150);
      expect(route.end - route.start).toBe(60);
      expect(caravanPoint(route, year.seats, route.start)).toEqual(point(origin(index)));
      expect(caravanPoint(route, year.seats, route.end)).toEqual(
        point(year.seats.find((seat) => seat.id === route.to)!),
      );
      if (index) expect(origin(index).x * origin(index - 1).x).toBeLessThan(0);
    });
    for (const start of [0, SEASON]) {
      const fronts = schedule.filter(
        (event) => event.kind === 'rain' && event.start >= start && event.end <= start + SEASON,
      );
      expect(fronts).toHaveLength(2);
      expect(fronts[0].place).not.toBe(fronts[1].place);
    }
    const snow = schedule.filter((event) => event.kind === 'blizzard');
    expect(snow).toHaveLength(1);
    expect(snow[0].start).toBeGreaterThanOrEqual(SEASON * 2);
    expect(snow[0].end - snow[0].start).toBe(45);
  }
});

test('a supplied schedule survives overlapping warnings and all warnings are public', () => {
  const schedule = scheduleWorld(Math.imul(166, 2654435761));
  const fronts = schedule.filter((event) => event.kind === 'rain');
  expect(fronts.some((event, index) => index && event.announce < fronts[index - 1].end)).toBe(true);
  const year = newYear(17, null, 9, { schedule });
  stepYear(year, THAW);
  expect(year.world!.schedule).toEqual(schedule);
  for (const event of schedule)
    expect(year.news.some((row) => row.tick === event.announce && row.world && !row.side)).toBe(
      true,
    );
  expect(JSON.stringify(replayYear(JSON.parse(JSON.stringify(recordYear(year)))))).toBe(
    JSON.stringify(year),
  );
});

test('a director cannot remove notice, move the hold off center or repeat a victim', () => {
  const schedule = scheduleWorld(17);
  const [first, second] = schedule.filter((event) => event.kind === 'raid');
  const supply = (events: typeof schedule) => newYear(17, null, 9, { schedule: events });
  expect(() => supply([{ ...first, announce: first.start - 29 }])).toThrow();
  expect(() => supply([{ ...first, place: { x: 6, z: 22 } }])).toThrow();
  expect(() => supply([first, { ...second, side: first.side }])).toThrow();
});

function raidFixture() {
  const year = newYear(17, null, 9);
  const world = year.world!;
  const raid = world.schedule.find((event) => event.kind === 'raid')!;
  const [wood, farm] = year.villages!;
  farm.owner = wood.owner = raid.side;
  year.tick = raid.announce - 1;
  stepYear(year);
  expect(world.raid?.target).toBe(farm.id);
  expect(
    year.news.some((row) => row.world && row.text.includes(`${farm.name} in 30s`) && !row.side),
  ).toBe(true);
  stepYear(year, 30);
  expect(world.raid!.party.units).toHaveLength(2);
  return { year, world, farm, raid };
}

test('the party burns only the warned village, resets claims and leaves after the burn', () => {
  const { year, farm, world, raid } = raidFixture();
  year.units = [];
  stepYear(year, 80);
  expect(world.raid).toBeNull();
  expect(world.stats[raid.side]).toMatchObject({ raids: 1, burned: 1 });
  expect(farm).toMatchObject({ owner: 'neutral', taking: 'neutral', seconds: 0, raidSeconds: 0 });
  const burned = year.news.find((row) => row.text.includes(`Bandits burned ${farm.name}`))!;
  expect(farm.burnedUntil).toBe(burned.tick + 60);
  expect(year.villages![0].owner).toBe(raid.side);
});

test('a guard protects the village and a disputed bounty goes to total damage, not the last blow', () => {
  const { year, farm, world, raid } = raidFixture();
  const guard = year.units.find((unit) => unit.side === raid.side)!;
  Object.assign(guard, point(farm), { goal: point(farm) });
  year.units = [guard];
  const [first, second] = world.raid!.party.units;
  Object.assign(first, point(farm));
  first.damage.player = 70;
  Object.assign(second, point(farm));
  second.damage.player = 20;
  stepYear(year);
  expect(farm.owner).toBe(raid.side);
  expect(world.raid?.party.units).toHaveLength(1);
  const before = year.realms.player.gold;
  second.damage.enemy = 100;
  stepYear(year);
  expect(world.raid).toBeNull();
  expect(year.realms.player.gold).toBe(before + 20);
  expect(farm.owner).toBe(raid.side);
});

test('clearing three defenders awards the hold once, cancels the raid and gives four quiet minutes', () => {
  const year = newYear(17, null, 9);
  const world = year.world!;
  expect(world.camp.units).toHaveLength(3);
  year.villages![0].owner = 'enemy';
  year.villages![1].owner = 'player';
  stepYear(year, 150);
  const realm = year.realms.player;
  const before = realm.gold;
  for (const unit of world.camp.units) unit.damage.player = 100;
  stepYear(year);
  expect(realm).toMatchObject({ gold: before + 60, word: 3 });
  expect(world.stats.player.cleared).toBe(1);
  expect(world.returns).toBe(391);
  stepYear(year, 239);
  expect(world.camp.units).toHaveLength(0);
  expect(world.raid).toBeNull();
  expect(world.stats.player.raids + world.stats.enemy.raids).toBe(0);
  stepYear(year);
  expect(world.camp.units).toHaveLength(3);
  expect(world.returns).toBe(0);
  stepYear(year, 149);
  expect(world.raid?.party.units).toHaveLength(2);
});

function caravanFixture() {
  const year = newYear(17, null, 9);
  const world = year.world!;
  const route = world.schedule.find((event) => event.kind === 'caravan')!;
  const from = year.seats.find((seat) => seat.id === route.place)!;
  const to = year.seats.find((seat) => seat.id === route.to)!;
  const unit = year.units[0];
  year.units = [unit];
  year.tick = route.start - 1;
  return { year, world, unit, route, from, to, realm: year.realms.player };
}

test.each([
  [31, 6, true],
  [30, 6, false],
  [45, 6.1, false],
] as const)(
  'escort needs a strict majority (%i seconds, distance %d)',
  (seconds, gap, rewarded) => {
    const { year, world, unit, route, to, realm } = caravanFixture();
    for (let index = 0; index < 60; index++) {
      const pos = caravanPoint(route, year.seats, year.tick + 1);
      pos.z += index < seconds ? gap : 12;
      Object.assign(unit, pos, { goal: pos });
      stepYear(year);
    }
    const before = realm.gold;
    stepYear(year);
    expect(world.wagon).toBeNull();
    expect(realm.gold).toBe(before + 7 + (rewarded ? 30 : 0));
    expect(to.favor).toBe(rewarded ? 2 : 0);
    expect(world.stats.player.escorted).toBe(Number(rewarded));
    expect(realm.captains![unit.army].earned.Shield).toBe(rewarded ? 2 : 0);
  },
);

test('equal numbers score neither side; only Press can hit, paying gold at both courts’ expense', () => {
  const { year, unit, world, from, to, realm } = caravanFixture();
  const pos = { x: from.x - 5, z: from.z };
  Object.assign(unit, pos, { goal: pos });
  const rival = { ...unit, id: 'rival', side: 'enemy' as const, x: from.x + 5 };
  rival.goal = point(rival);
  year.units.push(rival);
  stepYear(year);
  expect(world.wagon!.escort).toEqual({ player: 0, enemy: 0 });
  expect(world.wagon!.cart.hit).toBe(-10);
  year.units = [unit];
  unit.kind = 'archer';
  unit.stance = 'press';
  const before = realm.gold;
  const start = year.tick;
  while (world.wagon && year.tick < start + 20) {
    Object.assign(unit, point(world.wagon.cart));
    stepYear(year);
  }
  expect(world.stats.player.plundered).toBe(1);
  expect(year.tick - start).toBeGreaterThanOrEqual(17);
  expect(unit.hp).toBeLessThan(50);
  expect(world.stats.player.escorted).toBe(0);
  expect(realm.gold).toBe(before + 60 + Math.floor((year.tick - start) / 5) * 7);
  expect(realm.word).toBe(0);
  expect([from.favor, to.favor]).toEqual([-5, -5]);
});

function underRain(wet: boolean) {
  const year = newYear(17, null, 9);
  const rain = year.world!.schedule.find((event) => event.kind === 'rain')!;
  year.tick = rain.start - 1;
  stepYear(year, 30);
  const archer = year.units[0],
    foe = year.units[9];
  const start = { x: -38, z: wet ? 0 : -10 };
  Object.assign(archer, start, { kind: 'archer', goal: { x: -28, z: start.z } });
  const target = { x: -29, z: start.z };
  Object.assign(foe, target, { kind: 'levy', goal: target });
  year.units = [archer, foe];
  stepYear(year);
  return { rain, year, foe, moved: distance(start, archer) };
}

test('only the moving 16-wide rain band slows marches and cuts archer range by three', () => {
  const wet = underRain(true),
    dry = underRain(false);
  const { rain, year } = wet;
  expect(rainCenter(rain, year.tick)).toBeCloseTo(0);
  expect(inRain(rain, { x: 50, z: 8 }, year.tick)).toBe(true);
  expect(inRain(rain, { x: -50, z: 8.1 }, year.tick)).toBe(false);
  expect(wet.moved).toBeCloseTo(dry.moved * 0.85);
  expect(wet.foe.hp).toBe(100);
  expect(dry.foe.hp).toBeLessThan(100);
  expect(year.world!.stats.player.wet).toBe(1);
  expect(dry.year.world!.stats.player.wet).toBe(0);
  stepYear(year, 30);
  expect(year.world!.rain).toBeNull();
});

test('a blizzard costs both armies four sight everywhere for exactly 45 seconds', () => {
  const year = newYear(17, null, 9);
  const snow = year.world!.schedule.find((event) => event.kind === 'blizzard')!;
  year.tick = snow.start - 1;
  const radii = () => sides.flatMap((side) => eyes(year, side).map((eye) => eye.radius));
  const normal = radii();
  stepYear(year);
  expect(radii()).toEqual(normal.map((radius) => radius - 4));
  stepYear(year, 44);
  expect(radii()).toEqual(normal.map((radius) => radius - 4));
  stepYear(year);
  expect(radii()).toEqual(normal);
});

test('Veyra and the personas use the same public route and choose Press only when Word permits', () => {
  const { year, unit, from, realm } = caravanFixture();
  unit.army = 2;
  Object.assign(unit, point(from));
  stepYear(year);
  realm.gold = 12;
  for (const style of [undefined, ...styles]) {
    for (const word of [1, 3]) {
      realm.word = word;
      const book = memory(style, false);
      const plans = think(senses(year, 'player'), book);
      expect(book.routes[unit.id]).toBe(word === 1 ? 'wagon:guard' : 'wagon:loot');
      expect(plans.find((plan) => plan.ids?.includes(unit.id))?.do).toBe(
        word === 1 ? 'hold' : 'attack',
      );
    }
  }
});

test('each policy can guard the raid target, clear a close hold and wait out a front', () => {
  const { year, farm, world, raid } = raidFixture();
  const [guard, first, second, marcher] = year.units.filter((unit) => unit.side === raid.side);
  year.units = [guard, first, second, marcher];
  Object.assign(guard, point(farm));
  for (const unit of [first, second]) Object.assign(unit, { x: 4, z: world.hold.z });
  const latitude = rainCenter(world.rain!, year.tick);
  Object.assign(marcher, { x: 35, z: latitude, goal: { x: 5, z: 0 } });
  for (const style of [undefined, ...styles]) {
    const book = memory(style, false);
    const plans = think(senses(year, raid.side), book);
    expect(book.routes).toMatchObject({
      [guard.id]: 'guard',
      [first.id]: 'camp',
      [second.id]: 'camp',
      [marcher.id]: 'wait',
    });
    const order = (id: string) => plans.find((plan) => plan.ids?.includes(id));
    expect(order(guard.id)?.pos).toEqual(point(farm));
    expect(order(marcher.id)?.pos).toEqual(point(marcher));
  }
});

test.each([3, 19, 41])('a complete format 9 war replays byte for byte (%i)', (index) => {
  const { year } = baseTrial(index);
  expect(year.winner).toBeTruthy();
  expect(JSON.stringify(replayYear(JSON.parse(JSON.stringify(recordYear(year)))))).toBe(
    JSON.stringify(year),
  );
});

test.each([
  [6, '7038abe964b6251baef4400a81e0de424e72837563f20600d3a10ed2872adec1'],
  [7, 'e81a4ace09b7c1f00d495f4c5cad007bf7c40b67c497fd40d481fb1fc41de7f4'],
  [8, '269db59f4772510fdc26c255a4f7ec86c38121ccb840cc4af5fd4147e4eb106e'],
] as const)('format %i keeps the original war JSON and no world fields', (version, digest) => {
  const year: Year = newYear(411, null, version, { schedule: scheduleWorld(5) });
  stepYear(year, THAW);
  const json = JSON.stringify(year);
  expect(createHash('sha256').update(json).digest('hex')).toBe(digest);
  expect(JSON.stringify([year, recordYear(year), senses(year, 'enemy')])).not.toMatch(
    /"world"|"schedule"|"blizzard"/,
  );
  expect(JSON.stringify(replayYear(recordYear(year)))).toBe(json);
});
