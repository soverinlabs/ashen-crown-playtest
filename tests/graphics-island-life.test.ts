import { expect, test } from 'vitest';
import { Group } from 'three';
import { place } from '../graphics/life.js';
import { region } from '../graphics/region.js';
import { height, outer } from '../graphics/islandGround.js';
import { sites, arteries } from '../graphics/islandSites.js';
import { islandTowns } from '../graphics/islandTowns.js';
import { islandMarkets, islandResident } from '../graphics/islandLife.js';
import { reserve, stalls, paths } from '../graphics/rounds.js';
import { identity } from '../graphics/residents/people.mjs';
import { neighbours } from '../graphics/neighbours.js';
import { westPool } from '../graphics/westRounds.js';
import { dialogue } from '../graphics/dialogue.js';
import { district } from '../graphics/districtVoices.js';
import { entrance, navigation } from '../graphics/districtMenu.js';
import { workFor, workplaces } from '../graphics/districtWork.js';

test('a small pool covers side streets before filling the market lane', () => {
  const market = { village: 'local', x: 0, z: 0 };
  const roads = [0, 65].map((z) => ({
    village: 'local',
    width: 4,
    points: [
      [0, z],
      [44, z],
    ],
  }));
  const trips = neighbours({ roads, open: () => true }, [], market, 2);
  expect(trips.map((t) => Math.round(t[2] / 65))).toEqual([expect.closeTo(0), 1]);
});

const towns = islandTowns(sites, height, arteries);
const layout = Object.assign(region(), {
  height,
  outer,
  islandRoads: [...arteries, ...towns.roads],
  islandPlots: towns.plots,
  markets: towns.markets,
});
layout.obstacles.push(...towns.plots);
reserve(layout);
layout.index();

test('each island market supports real purchases and distinct, grounded workers without blocking the main aisles', () => {
  const ids = new Set();
  for (const town of islandMarkets) {
    const workers = layout.workstations.filter((w) => w[5] === town.id);
    const counters = layout.stalls.filter((s) => s.town === town.id);
    expect(workers.map((w) => w[4])).toEqual(town.workers);
    expect(counters).toHaveLength(town.major ? 2 : 1);
    for (const { x, z, side, stock } of counters) {
      expect(stalls.some((s) => s.id === stock)).toBe(true);
      expect(height(x, z), town.name).toBeCloseTo(0);
      expect(layout.open(x + 2 * side, z), town.name).toBe(true);
    }
    for (const id of [...workers.map((w) => w[0]), ...counters.map((c) => c.id)]) {
      expect(identity(id).base).not.toBe(8);
      expect(islandResident(id)).toBe(town);
      expect(ids.has(id)).toBe(false);
      ids.add(id);
    }
    for (let i = -10; i <= 10; i++) {
      expect(layout.open(town.x + i, town.z), town.name).toBe(true);
      expect(layout.open(town.x, town.z + i), town.name).toBe(true);
    }
  }
});

test('local building requests lead to the correct resident, including beyond the old routing bounds', () => {
  const nav = navigation(layout);
  const work = workFor({});
  work.nearest = workplaces(layout);
  const doors = towns.plots.map(entrance);
  for (const town of islandMarkets) {
    const publicDoor = doors.find(
      (d) => d.village === town.id && d.localWork && layout.open(d.x, d.z),
    );
    expect(publicDoor, town.name).toBeTruthy();
    expect(publicDoor.name).toContain(town.name);
    expect(publicDoor.name).not.toContain('undefined');
    const goals = new Map();
    for (let seed = 0; seed < 24; seed++) {
      work.seed = seed;
      const offer = work.offer(publicDoor);
      expect(offer, town.name).toBeTruthy();
      goals.set(offer.goal.id, offer.goal);
    }
    expect(goals.size, town.name).toBe(2);
    for (const [id, goal] of goals) {
      expect(islandResident(id)).toBe(town);
      nav.mark(goal);
      expect(nav.path(publicDoor).at(-1), town.name).toEqual({ x: goal.x, z: goal.z });
    }
  }
});

test('reused fitted walkers take clear routes and keep conversations local when the player travels', () => {
  const trips = neighbours(layout, paths);
  const cast = trips.map((t) => ({
    x: 0,
    z: 0,
    m: { visitId: 0, person: { id: t[0], phase: 0.5 }, job: t[7], motion: {} },
  }));
  const populate = westPool(layout, cast, trips);
  const line = dialogue(14, district);
  for (const town of islandMarkets) {
    populate(town);
    const locals = cast.filter((c) => Math.hypot(c.x - town.x, c.z - town.z) < 40);
    expect(locals.length, town.name).toBeGreaterThan(12);
    expect(locals.some((c) => town.errands.includes(c.m.job))).toBe(true);
    for (const c of locals) {
      expect(layout.open(c.x, c.z)).toBe(true);
      expect(islandResident(c.m.visitId)).toBe(town);
    }
    expect(town.gear, town.name).toHaveLength(2);
    if (town.gear) {
      const customers = locals.filter(
        (c) => c.m.visitId >= town.start + 16 && c.m.visitId < town.start + 20,
      );
      expect(customers, town.name).toHaveLength(4);
      const faces = new Set(customers.map((c) => identity(c.m.person.id).base));
      expect(faces.size, town.name).toBe(4);
      expect(new Set(customers.map((c) => c.m.job)).size, town.name).toBeGreaterThanOrEqual(3);
      expect(
        customers.every((c) => town.errands.includes(c.m.job)),
        town.name,
      ).toBe(true);
      const counters = layout.stalls.filter((s) => s.town === town.id);
      const stops = [
        ...counters,
        ...counters.flatMap((s) => s.gear ?? []),
        ...layout.workstations.filter((w) => w[5] === town.id).map(([, x, z]) => ({ x, z })),
      ];
      for (const c of customers) {
        expect(Math.abs(c.x - town.x)).toBeCloseTo(3);
        const [, , length, , wait] = c.m.errand;
        if (!town.queue) {
          const far = c.z < town.z ? c.z : c.z + length;
          expect(
            stops.some((s) => Math.abs(s.x - c.x) < 2.5 && Math.abs(s.z - far) < 0.01),
            town.name,
          ).toBe(true);
          expect([4.2, 6.4]).toContain(wait);
        }
        for (let step = 0; step <= length; step += 0.15)
          expect(layout.open(c.x, c.z + step)).toBe(true);
      }
      const gear = counters[0].gear;
      expect(gear).toHaveLength(2);
      for (const { x, z } of gear) {
        expect(layout.open(x, z)).toBe(false);
        for (const a of [-1, 1])
          for (const b of [-0.5, 0.5]) expect(height(x + a, z + b)).toBeCloseTo(0);
      }
    }
    const id = locals[0].m.visitId;
    const context = { x: town.x, z: town.z, mode: 'walk', job: locals[0].m.job };
    const [question, answer] = line(id, 'ask', 1, 'day', context);
    expect(question).toContain(town.name);
    expect(town.news).toContain(answer);
    expect(line(id, 'ask', 2, 'day', context)[1]).not.toBe(answer);
    expect(town.cargo).toContain(line(id, 'ask', 3, 'day', { ...context, mode: 'carry' })[1]);
  }
});
test('all island markets connect to Aulon through the live road graph', () => {
  const nav = navigation(layout);
  const target = layout.plots.map(entrance).find((d) => d.kind === 'hall');
  nav.mark(target);
  // Simulate an exhausted frame and a moving player. The following frames
  // must resume the search instead of starting a fresh flood.
  const start = islandMarkets[0];
  expect(nav.path(start, 4, 0)).toBeNull();
  const moving = { x: start.x + 1, z: start.z };
  expect(nav.path(moving, 4, 0)).toBeNull();
  expect(nav.path(moving, 4)).toHaveLength(4);
  const gaps = [];
  for (const town of islandMarkets) {
    const path = nav.path(town);
    if (!path.length) {
      gaps.push(town.name);
      continue;
    }
    expect(
      path.every((p) => layout.open(p.x, p.z)),
      town.name,
    ).toBe(true);
    const end = path.at(-1);
    expect(Math.hypot(end.x - target.x, end.z - target.z), town.name).toBeLessThan(1.72);
  }
  expect(gaps).toEqual([]);
}, 20000);

test('eastern, western and Sabratha sellers check both ends of the counter without moving the furniture or leaving the stall', () => {
  const sellers = layout.stalls.filter((s) => s.shift);
  expect(sellers).toEqual(layout.stalls.filter((s) => s.town || s.village));
  expect(new Set(sellers.map((s) => s.shift.join(','))).size).toBeGreaterThan(30);
  const gear = sellers.flatMap((s) => s.gear ?? []);
  for (const { id, x, z, side, width, shift } of sellers) {
    const [period, start, span] = shift;
    expect(Math.abs(span) + 0.45).toBeLessThan(width / 2);
    const root = new Group(),
      station = new Group();
    new Group().add(root);
    root.add(station);
    const m = {
      root,
      work: { station },
      shift,
      person: identity(id),
      motion: { stride: 1, period: 1 },
    };
    for (const [t, dz] of [
      [0, 0],
      [4.1, span],
      [8.2, 0],
      [period + 4.1, -span],
    ]) {
      place(m, x, z, (side * Math.PI) / 2, 'work', start + t);
      expect(root.position.z).toBeCloseTo(z + dz);
      expect(station.position.z).toBeCloseTo(z);
      expect(layout.open(x + 2 * side, z + dz)).toBe(true);
      for (const g of gear) {
        if (Math.abs(g.x - x) < 1.5) expect(Math.abs(g.z - z - dz)).toBeGreaterThan(1.1);
      }
    }
  }
});

test('all eastern job holders speak about their work and rotate answers', () => {
  const line = dialogue(14, district);
  for (const town of islandMarkets.filter((m) => m.voices)) {
    const staff = layout.workstations
      .filter((w) => w[5] === town.id)
      .map((w) => ({ id: w[0], job: w[4] }));
    for (const { id, job } of [...staff, ...layout.stalls.filter((s) => s.town === town.id)]) {
      const context = { x: town.x, z: town.z, mode: 'work', job };
      const answer = line(id, 'ask', 1, 'day', context)[1];
      expect(town.voices[job], town.name + ' ' + job).toContain(answer);
      expect(line(id, 'ask', 2, 'day', context)[1]).not.toBe(answer);
    }
  }
});
