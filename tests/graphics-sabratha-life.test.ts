import { height, outer } from '../graphics/islandGround.js';
import { test, expect } from 'vitest';
import { Group, MeshStandardMaterial } from 'three';
import { region } from '../graphics/region.js';
import { workFor, workplaces } from '../graphics/districtWork.js';
import { reserve } from '../graphics/rounds.js';
import { caravanRoute, caravanCourt, freightTrips } from '../graphics/sabrathaLife.js';
import { islandMarkets, islandResident, islandCustomer } from '../graphics/islandLife.js';
import { pierHeight, sabrathaPort } from '../graphics/sabrathaPort.js';
import { assignTrip } from '../graphics/westRounds.js';
import { place } from '../graphics/life.js';
import { identity } from '../graphics/residents/people.mjs';
import { dialogue } from '../graphics/dialogue.js';
import { district } from '../graphics/districtVoices.js';
const town = islandMarkets.find((t) => t.id === 'sabratha')!;
const states = ['crisis', 'recovery', 'prosperous'];
test('unpaid crews leave the wharf and return as trade recovers', () => {
  const courts = states.map(caravanCourt);
  const shifts = states.map((state) => freightTrips(town.start, state));
  expect(shifts.map((trips) => trips.filter((t) => t[6] === 'carry').length)).toEqual([0, 1, 2]);
  expect(shifts.map((trips) => trips.at(-1)?.[0])).toEqual(Array(3).fill(town.start + 11));
  expect(courts.map((c) => c.gear.map((item) => item[3]))).toEqual([
    [1, 1],
    [2, 2],
    [3, 3],
  ]);
  for (const wing of [0, 1]) {
    expect(courts[0].shifts[wing][0]).toBeGreaterThan(courts[1].shifts[wing][0]);
    expect(courts[1].shifts[wing][0]).toBeGreaterThan(courts[2].shifts[wing][0]);
    expect(new Set(courts.map((c) => c.work[wing][0])).size).toBe(1);
  }
});
test('both freight routes clear pier cargo and stay on deck throughout each round trip', () => {
  const layout = Object.assign(region(), {
    height: (x: number, z: number) => pierHeight(x, z) ?? 0,
    outer: () => true,
  });
  const wood = new MeshStandardMaterial();
  sabrathaPort(
    new Proxy(
      { wood, finish: () => ({ children: [{ material: wood }] }) },
      { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
    ),
    layout,
  );
  layout.index();
  for (const state of states) {
    for (const trip of freightTrips(town.start, state)) {
      const [id, x, z, , end] = trip;
      const c = {
        x,
        z,
        yaw: 0,
        mode: trip[6],
        m: { person: identity(id), root: new Group(), motion: { stride: 1, period: 1 } },
      };
      expect(islandResident(id)).toBe(town);
      expect(c.m.person.base).not.toBe(8);
      assignTrip(c, trip);
      let min = Infinity,
        max = -Infinity;
      for (let frame = 0; frame <= 1200; frame++) {
        place(c.m, c.x, c.z, c.yaw, c.mode, frame / 10);
        const p = c.m.root.position;
        if (!layout.open(p.x, p.z) || pierHeight(p.x, p.z) === undefined)
          throw Error('Pier route blocked at ' + p.x + ',' + p.z);
        min = Math.min(p.z, min);
        max = Math.max(p.z, max);
      }
      expect(max).toBeCloseTo(z);
      expect(min).toBeCloseTo(end);
    }
  }
  wood.dispose();
});
test('stable, collector and wharf give answers appropriate to their actual job', () => {
  const line = dialogue(14, district);
  for (const [offset, job] of [
    [1, 14],
    [3, 19],
    [11, 8],
  ]) {
    const answer = line(town.start + offset, 'ask', 1, 'day', {
      x: town.x,
      z: town.z,
      mode: offset === 11 ? 'walk' : 'work',
      job,
    })[1];
    expect(offset === 11 ? town.quay : town.voices[job]).toContain(answer);
  }
});

test('harbour choices change who waits for wages, buys feed and hands over a parcel', () => {
  const layout = Object.assign(region(), {
    markets: [{ site: town, x: town.x, z: town.z }],
    height,
    outer,
  });
  reserve(layout);
  layout.index();
  for (const [i, state] of states.entries()) {
    const market = { ...town, ...caravanCourt(state) };
    expect(market.queue.filter((c) => c.side === 1)).toHaveLength([3, 1, 2][i]);
    const routes = market.queue.map((_, index) => caravanRoute(market, index));
    for (const [j, trip] of routes.entries()) {
      const [id, x, z, , end] = trip;
      const walker = { mode: 'walk', m: { person: identity(id), motion: {} } };
      assignTrip(walker, trip);
      expect(walker.m.errand[4]).toEqual(market.queue[j].wait);
      for (let step = z; step <= end; step += 0.1) {
        if (!layout.open(x, step)) throw Error('Blocked queue at ' + x + ',' + step);
        expect(Math.abs(step - town.z)).toBeGreaterThan(1);
      }
      for (const [, x2, z2, , end2] of routes.slice(j + 1)) {
        if (x === x2) expect(Math.max(z2 - end, z - end2)).toBeGreaterThan(1);
      }
    }
    const index = market.queue.findIndex((c) => c.localWork);
    const [, x, z] = routes[index];
    const sender = { ...market.queue[index], x, z, village: town.id };
    const work = workFor({});
    work.guide = () => {};
    work.arrived = () => {};
    work.nearest = workplaces(layout);
    const offer = work.offer(sender);
    expect(offer.item).toEqual(['a loaf', 'oats', 'a jug'][i]);
    expect(offer.goal.id).toBe(town.start + [3, 1, 1][i]);
    expect(work.take(offer)).toBe(true);
    expect(work.deliver(offer, town.start)).toBe(false);
    expect(work.deliver(offer, offer.goal.id)).toBe(true);
    expect(work.completed(sender)).toBe(true);
    expect(work.offer(sender)).toBeUndefined();
    expect(work.coins).toBe(6);
  }
});
test('a returning player gets a personal reply from the same customer after delivery', () => {
  const line = dialogue(14, district);
  const index = town.queue.findIndex((c) => c.localWork);
  const id = town.start + 16 + index;
  const sender = islandCustomer(id);
  expect(sender).toBe(town.queue[index]);
  const ctx = { x: sender.x, z: sender.z, mode: 'walk' };
  expect(line(id, 'ask', 1, 'day', ctx)[1]).toBe(sender.reply);
  expect(line(id, 'ask', 6, 'day', { ...ctx, done: true })[1]).toBe(sender.thanks);
  expect(town.news).toContain(line(id, 'ask', 10, 'day', { ...ctx, done: true })[1]);
});
