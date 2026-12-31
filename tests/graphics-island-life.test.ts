import { expect, test } from 'vitest';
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
