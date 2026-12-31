import { expect, test } from 'vitest';
import { workFor, workplaces } from '../graphics/districtWork.js';
import { entrance, navigation } from '../graphics/districtMenu.js';
import { region } from '../graphics/region.js';
import { reserve, stalls, workstations, paths } from '../graphics/rounds.js';
import { westernMarkets } from '../graphics/westLife.js';
import { countryRounds, westPool } from '../graphics/westRounds.js';
import { neighbours } from '../graphics/neighbours.js';
import { elevation } from '../graphics/westGeo.js';
import { dialogue } from '../graphics/dialogue.js';
import { district } from '../graphics/districtVoices.js';

const layout = region();
reserve(layout);
layout.index();

test('all western markets have grounded traders, local requests and separate recipients', () => {
  const work = workFor({});
  work.nearest = workplaces(layout);
  const doors = layout.plots.map(entrance);
  const nav = navigation(layout);
  for (const market of westernMarkets) {
    const workers = workstations.filter((w) => w[5] === market.village);
    const shops = stalls.filter((s) => s.village === market.village);
    expect(workers).toHaveLength(2);
    expect(shops).toHaveLength(2);
    for (const [, x, z] of workers) expect(elevation(x, z)).toBe(0);
    for (const { x, z, side } of shops) {
      expect(elevation(x, z)).toBe(0);
      expect(layout.open(x + 2 * side, z)).toBe(true);
      expect(layout.blocked(x, z, 4)).toBe(true);
    }
    const senders = doors.filter((door) => door.village === market.village && door.localWork);
    const goals = new Map();
    for (const sender of senders) {
      for (let seed = 0; seed < 8; seed++) {
        work.seed = seed;
        const offer = work.offer(sender)!;
        expect(workers.some(([id]) => id === offer.goal.id)).toBe(true);
        goals.set(offer.goal.id, offer.goal);
      }
    }
    expect(goals.size).toBe(2);
    for (const goal of goals.values()) {
      nav.mark(goal);
      expect(nav.path(market).at(-1)).toEqual({ x: goal.x, z: goal.z });
    }
  }
});

test('western trading roads connect all six plazas to the harbour', () => {
  const nav = navigation(layout);
  const harbour = layout.plots.map(entrance).find((d) => d.kind === 'customs')!;
  nav.mark(harbour);
  for (const market of westernMarkets) {
    const route = nav.path(market);
    const last = route.at(-1)!;
    expect(Math.hypot(last.x - harbour.x, last.z - harbour.z)).toBeLessThan(1.72);
    expect(route.every((step) => layout.open(step.x, step.z))).toBe(true);
  }
});

test('travellers stay on land, trade in every plaza and remember their own local conversation', () => {
  const p = { x: 0, z: 0 };
  const routes = countryRounds(layout);
  expect(routes.length).toBeGreaterThan(100);
  for (const trip of routes) {
    for (let d = 0; d < trip[8].length; d += 0.24) {
      trip[8].at(d, p);
      if (!layout.open(p.x, p.z)) throw Error('Blocked path at ' + JSON.stringify(p));
    }
  }
  const trips = neighbours(layout, paths);
  const cast = trips.map((t) => ({
    x: 0,
    z: 0,
    m: { visitId: 0, person: { id: t[0], phase: 0.5 }, job: t[7], motion: {} },
  }));
  const populate = westPool(layout, cast, trips);
  const talk = dialogue(117, district);
  for (const market of westernMarkets) {
    populate(market);
    const visible = cast.filter((c) => Math.hypot(c.x - market.x, c.z - market.z) < 40);
    expect(visible.length).toBeGreaterThan(18);
    const id = visible[0].m.visitId;
    const context = { ...market, mode: 'walk', job: visible[0].m.job };
    expect(talk(id, 'ask', 3, 'day', context)[0]).toContain(market.name);
    expect(talk(id, 'ask', 3, 'day', { ...context, mode: 'carry' })[1]).toBeTruthy();
  }
});
