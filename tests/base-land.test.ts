import { createHash } from 'node:crypto';
import { BufferGeometry, InstancedMesh, MeshBasicMaterial } from 'three';
import { expect, test } from 'vitest';
import { answerAlarm, memory, resolveTurn, senses, styles } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { distance } from '../src/sim/data';
import { flooded, inBreak, landPace, onIce, woodNames } from '../src/sim/land';
import type { Pos } from '../src/sim/types';
import { scheduleWorld, type WorldEvent } from '../src/sim/world';
import { canopy } from '../src/view/year-wild';
import {
  eyes,
  forest,
  issue,
  march,
  newYear,
  point,
  recordYear,
  replayYear,
  SEASON,
  seen,
  stepYear,
  THAW,
  woods,
  type Squad,
  type Year,
} from '../src/sim/year';

const summer = (schedule: WorldEvent[] = []) => {
  const year = newYear(17, null, 9, { schedule });
  year.tick = SEASON;
  return year;
};
const post = (unit: Squad, pos: Pos) => Object.assign(unit, point(pos), { goal: point(pos) });
const edge = { x: -33, z: 11 };
const order = { type: 'ignite', id: 'player0', wood: 0 } as const;
const rain = { kind: 'rain', place: 'north', announce: 490, start: 520, end: 580 } as const;
const strike = { kind: 'lightning', place: 0, announce: 490, start: 520, end: 521 } as const;
function exact(year: Year) {
  const replay = replayYear(JSON.parse(JSON.stringify(recordYear(year))));
  expect(JSON.stringify(replay)).toBe(JSON.stringify(year));
}

test('the edge order belongs to a ready Kiln in summer and round trips with field orders', () => {
  const year = newYear(17, null, 9, { schedule: [] });
  expect(issue(year, 'player', order)).toMatch(/summer/);
  stepYear(year, SEASON);
  expect(issue(year, 'player', order)).toMatch(/edge/);
  expect(issue(year, 'enemy', order)).toMatch(/Kiln/);
  expect(issue(year, 'player', { ...order, id: 'player1' })).toMatch(/Kiln/);
  expect(issue(year, 'player', { ...order, wood: 4 })).toMatch(/edge/);
  expect(
    issue(year, 'player', { type: 'field', ids: [order.id], stance: 'hold', pos: edge }),
  ).toBeNull();
  stepYear(year, 44);
  expect(issue(year, 'player', order)).toBeNull();
  expect(year.news.at(-1)).toMatchObject({
    world: true,
    text: expect.stringContaining('West Wood'),
  });
  expect(year.news.at(-1)?.side).toBeUndefined();
  expect(issue(year, 'player', order)).toMatch(/already/);
  stepYear(year, THAW);
  expect(year.land!.fires[0]?.ash).toBe(true);
  exact(year);
});

test('an actual Kiln shot inside the wood kindles it; merely standing there does not', () => {
  const year = summer();
  const kiln = post(year.units[0], woods[0]);
  stepYear(year);
  expect(year.land!.fires[0]).toBeNull();
  const rival = post(year.units[10], { x: -25, z: 11 });
  stepYear(year);
  expect(kiln.fired).toBe(year.tick);
  expect(year.land!.fires[0]).toMatchObject({ ...woods[0], start: year.tick, ash: false });
  post(rival, { x: 50, z: 0 });
  const before = kiln.hp;
  stepYear(year, 3);
  expect(kiln.hp).toBe(before - 9);
});

test('the burn grows from the order, reveals only reached squads, then leaves a fast road', () => {
  const year = summer();
  const observer = post(year.units[0], edge);
  const foe = post(year.units[10], woods[0]);
  expect(seen(eyes(year, 'player'), foe)).toBe(false);
  expect(issue(year, 'player', order)).toBeNull();
  expect(forest(foe, year.land)).toBe(true);
  expect(forest({ x: -32.9, z: 11 }, year.land)).toBe(false);
  observer.kind = 'scout';
  foe.kind = 'scout';
  stepYear(year, 20);
  expect(foe.hp).toBe(100);
  expect(year.land!.fires[0]!.radius).toBeGreaterThan(4);
  stepYear(year, 10);
  expect(foe.hp).toBeLessThan(100);
  expect(seen(eyes(year, 'player'), foe)).toBe(true);
  post(foe, { x: 50, z: 0 });
  stepYear(year, 30);
  expect(year.land!.fires[0]!.ash).toBe(true);
  post(foe, { x: -23, z: 11 });
  expect(forest(foe, year.land)).toBe(false);
  expect(seen(eyes(year, 'player'), foe)).toBe(true);
  expect(forest(foe)).toBe(true);
  const target = { x: -14, z: 11 };
  const pace = (land?: Year['land']) =>
    distance(foe, march(foe, target, year.tick, 9, null, false, false, false, land));
  expect(pace(year.land)).toBeCloseTo(pace() * 1.25);
});

test('one named, seeded dry strike at most, with exactly 30s notice and no repeat in a supplied schedule', () => {
  const schedules = Array.from({ length: 50 }, (_, seed) => scheduleWorld(seed));
  const bolts = schedules.map((events) => events.filter((event) => event.kind === 'lightning'));
  expect(bolts.some((events) => events.length)).toBe(true);
  for (const events of bolts) expect(events.length).toBeLessThanOrEqual(1);
  expect(() => summer([strike, { ...strike, announce: 550, start: 580, end: 581 }])).toThrow();
  expect(() => summer([{ ...strike, place: -1 }])).toThrow();
  expect(() => summer([{ ...strike, announce: 491 }])).toThrow();
  const year = summer([strike]);
  stepYear(year, 10);
  expect(
    year.news.some(
      (item) => !item.side && item.text.includes(woodNames[0]) && item.text.includes('30s'),
    ),
  ).toBe(true);
  stepYear(year, 29);
  expect(year.land!.fires[0]).toBeNull();
  stepYear(year);
  expect(year.land!.fires[0]).toMatchObject({ ...woods[0], start: strike.start });
});

test('a rain band puts out a burning wood when it reaches it, not at the other end of the valley', () => {
  const year = summer([strike, rain]);
  stepYear(year, 63);
  expect(year.land!.fires[0]?.ash).toBe(false);
  stepYear(year, 12);
  expect(year.land!.fires[0]?.ash).toBe(true);
  expect(year.news.some((item) => item.text.includes('Rain put out'))).toBe(true);
});

test('rain prevents a fresh fire and winter forbids lighting even dry trees', () => {
  const year = summer([rain]);
  post(year.units[0], edge);
  stepYear(year, 78);
  expect(issue(year, 'player', order)).toMatch(/wet/);
  expect(year.land!.fires[0]).toBeNull();
  stepYear(year, 2 * SEASON - year.tick);
  expect(issue(year, 'player', order)).toMatch(/summer/);
  expect(() => summer([{ ...rain, announce: 865, start: 895, end: 955 }])).toThrow();
});

test('scorched trees shed crowns and snow without touching the next wood or a fresh war', () => {
  const mesh = (size: number) =>
    new InstancedMesh(new BufferGeometry(), new MeshBasicMaterial(), size);
  const trees = mesh(8),
    snow = mesh(4);
  const tend = canopy(trees, snow, 1);
  const year = summer([strike]);
  stepYear(year, 100);
  expect(tend(senses(year, 'player').land)).toBe(true);
  expect(trees.instanceMatrix.array[13]).toBeLessThan(0);
  expect(trees.instanceMatrix.array[29]).toBeLessThan(0);
  expect(snow.instanceMatrix.array[13]).toBeLessThan(0);
  expect(snow.instanceMatrix.array[29]).toBe(0);
  expect(tend(senses(year, 'player').land)).toBe(false);
  expect(tend(senses(summer(), 'player').land)).toBe(true);
  expect(trees.instanceMatrix.array[13]).toBe(0);
  expect(snow.instanceMatrix.array[13]).toBe(0);
});

test('a summer front warns, sweeps to the nearer banks, spares a bridge and breaks the damaged one', () => {
  const year = summer([rain]);
  stepYear(year, 10);
  expect(
    year.news.some(
      (item) => item.tick === rain.announce && item.text.includes('9:00') && !item.side,
    ),
  ).toBe(true);
  stepYear(year, 30);
  const [west, east, safe, builder] = year.units;
  post(builder, { x: -4, z: -14 });
  const bridge = { type: 'bridge', crossing: -14, repair: false } as const;
  expect(issue(year, 'player', bridge)).toBeNull();
  stepYear(year, 19);
  expect(flooded(year.land!, year.tick)).toBe(false);
  post(west, { x: -1, z: 0 });
  post(east, { x: 1, z: -4 });
  post(safe, { x: 1, z: 14 });
  stepYear(year);
  expect(west).toMatchObject({ x: -2.5, z: 6, hp: 82 });
  expect(east).toMatchObject({ x: 2.5, z: 2, hp: 82 });
  expect(safe).toMatchObject({ x: 1, z: 14, hp: 100 });
  expect(year.bridge!.opens).toBeGreaterThan(THAW);
  post(west, { x: -4, z: 6 }).goal = { x: 7, z: 3 };
  let crossed = false;
  for (let second = 1; second < 60; second++) {
    stepYear(year);
    expect(flooded(year.land!, year.tick)).toBe(true);
    expect(onIce(west)).toBe(false);
    if (Math.abs(west.x) < 2.5 && Math.abs(west.z - 14) <= 2) crossed = true;
  }
  expect(crossed).toBe(true);
  stepYear(year);
  expect(flooded(year.land!, year.tick)).toBe(false);
  expect(year.bridge).not.toBeNull();
  const gold = year.realms.player.gold;
  expect(issue(year, 'player', { ...bridge, repair: true })).toBeNull();
  expect(year.realms.player.gold).toBe(gold - 25);
  expect(year.bridge).toBeNull();
});

test('six in a fixed six-unit stretch for five consecutive seconds, then a second five to escape', () => {
  const year = summer();
  year.tick = 2 * SEASON;
  const crowd = year.units.slice(0, 6);
  for (const [index, unit] of crowd.entries())
    post(unit, { x: index % 2 ? 1 : -1, z: index === 5 ? 3.1 : -3 });
  stepYear(year, 6);
  expect(year.land!.crack).toBeNull();
  post(crowd[5], { x: 1, z: 3 });
  stepYear(year, 4);
  expect(year.land!.crack).toBeNull();
  post(crowd[5], { x: 3, z: 3 });
  stepYear(year);
  post(crowd[5], { x: 1, z: 3 });
  stepYear(year, 5);
  const crack = year.land!.crack!;
  expect(crack).toEqual({ z: 0, start: year.tick + 5, end: year.tick + 65 });
  expect(
    year.news.some((item) => item.tick === year.tick && item.text.includes('Ice cracking')),
  ).toBe(true);
  expect(senses(year, 'enemy').land).not.toHaveProperty('load');
  post(crowd[5], { x: 4, z: 3 });
  stepYear(year, 4);
  const health = crowd[0].hp;
  stepYear(year);
  expect(crowd[0].x).toBe(-2.5);
  expect(crowd[1].x).toBe(2.5);
  expect(health - crowd[0].hp).toBeGreaterThanOrEqual(45);
  expect(crowd[5].hp).toBeGreaterThan(90);
  const runner = post(year.units[7], { x: -5, z: 0 });
  runner.goal = { x: 6, z: 0 };
  for (const unit of crowd) post(unit, { x: 0, z: 8 });
  for (let second = 1; second < 60; second++) {
    stepYear(year);
    expect(inBreak(runner, 0)).toBe(false);
    expect(year.land!.crack).toBe(crack);
  }
  expect(runner.x).toBe(6);
  stepYear(year);
  expect(year.land!.crack).toBeNull();
  expect(year.land!.stats.cracks).toBe(1);
});

test('four nearby battle deaths within thirty seconds scar one site, not the whole map', () => {
  const year = summer();
  const site = { x: -16, z: 2 };
  const losses = year.facts!.losses;
  for (const age of [31, 22, 7]) losses.push({ ...site, tick: year.tick - age, side: 'player' });
  const victim = post(year.units[1], site);
  victim.hp = 1;
  const killer = post(year.units[9], { x: -14, z: 2 });
  stepYear(year);
  expect(year.land!.fields).toHaveLength(0);
  post(year.units[2], site).hp = 1;
  killer.fired = -10;
  stepYear(year);
  expect(year.land!.fields).toEqual([site]);
  expect(landPace(year.land!, site)).toBe(0.85);
  expect(landPace(year.land!, { x: -9, z: 2 })).toBe(1);
  stepYear(year, 55);
  expect(year.land!.fields).toEqual([site]);
});

test('a Kiln escapes the flames along a promised court boundary instead of repeatedly walking into it', () => {
  const year = summer();
  const book = memory(undefined, false);
  const kiln = post(year.units[9], { x: 25, z: -12.1 });
  const court = year.seats.find((seat) => seat.id === 'saltmere')!;
  year.parley!.share = { id: 7, until: 600, courts: { player: 'saltmere', enemy: 'redreach' } };
  year.land!.fires[1] = { ...point(kiln), start: year.tick, radius: 1, ash: false };
  for (let second = 0; second < 15; second++) {
    answerAlarm(year, 'enemy', book);
    stepYear(year);
    expect(distance(kiln, court)).toBeGreaterThan(12);
  }
  expect(distance(kiln, woods[1])).toBeGreaterThan(6);
  expect(kiln.hp).toBeGreaterThan(85);
});

test.each([undefined, ...styles])(
  '%s uses public sightings, detours, flood alarms and a three-squad ice screen',
  (style) => {
    const side = style ? 'player' : 'enemy';
    const book = memory(style, false);
    const year = summer();
    const own = year.units.filter((unit) => unit.side === side);
    const kiln = post(own[0], edge);
    const hidden = post(
      year.units.find((unit) => unit.side !== side)!,
      woods[0],
    );
    expect(senses(year, side).foes.find((unit) => unit.id === hidden.id)).toBeUndefined();
    resolveTurn(year, side, [], book);
    expect(year.land!.fires[0]).toBeNull();
    year.marks[side].push({ ...point(hidden), tick: year.tick, id: hidden.id, kind: hidden.kind });
    resolveTurn(year, side, [], book);
    expect(year.journal.some((row) => row.side === side && row.command.type === 'ignite')).toBe(
      true,
    );
    post(kiln, { x: -29, z: 11 });
    answerAlarm(year, side, book);
    expect(distance(kiln.goal, woods[0])).toBeGreaterThan(6);
    year.land!.fires[0]!.ash = true;
    post(kiln, { x: -37, z: 11 }).goal = { x: -17, z: 11 };
    resolveTurn(year, side, [], book);
    expect(kiln.goal).toEqual(woods[0]);
    year.land!.floods.push({ start: year.tick + 6, end: year.tick + 66 });
    post(kiln, { x: 1, z: 0 });
    answerAlarm(year, side, book);
    expect(kiln.goal.x).toBeGreaterThanOrEqual(2.5);
    year.tick = 2 * SEASON;
    for (const unit of own.slice(0, 6)) post(unit, { x: -6, z: 0 }).goal = { x: 8, z: 0 };
    post(hidden, { x: 1, z: 0 });
    resolveTurn(year, side, [], book);
    expect(own.filter((unit) => onIce(unit.goal))).toHaveLength(3);
    const lure = own.find((unit) => onIce(unit.goal))!;
    post(lure, lure.goal);
    year.land!.crack = { z: 0, start: year.tick + 5, end: year.tick + 65 };
    answerAlarm(year, side, book);
    expect(Math.abs(lure.goal.x)).toBeGreaterThanOrEqual(2.5);
  },
);

test.each([
  [6, '7038abe964b6251baef4400a81e0de424e72837563f20600d3a10ed2872adec1'],
  [7, 'e81a4ace09b7c1f00d495f4c5cad007bf7c40b67c497fd40d481fb1fc41de7f4'],
  [8, '269db59f4772510fdc26c255a4f7ec86c38121ccb840cc4af5fd4147e4eb106e'],
] as const)('format %i has fixed cover and its original war bytes', (version, digest) => {
  const year = newYear(411, null, version);
  expect(year).not.toHaveProperty('land');
  expect(senses(year, 'player')).not.toHaveProperty('land');
  expect(forest(woods[1], year.land)).toBe(true);
  stepYear(year, THAW);
  expect(createHash('sha256').update(JSON.stringify(year)).digest('hex')).toBe(digest);
  exact(year);
});

test.each([0, 7, 12, 27])(
  'complete war %i replays through the same hazards and orders',
  (index) => {
    exact(baseTrial(index).year);
  },
);
