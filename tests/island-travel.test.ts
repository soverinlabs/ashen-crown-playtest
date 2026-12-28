import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Solids } from '../src/frontier/ride/solids';
import { Island, settlements } from '../src/frontier/world/island';

import { expect, it } from 'vitest';
import type { FrontierContext } from '../src/frontier/types';
import { traffic } from '../src/frontier/world/travel';

function road(seed = 719) {
  let fence = Infinity;
  const sim = { year: { tick: 0 }, alpha: 0, speed: 1 };
  const solids = {
    civilians: [] as unknown[],
    free: (x: number, _z: number, r: number) => Math.abs(x - fence) > r,
  };
  const island = {
    workshops: [],
    routes: [{ x: 20000, z: 20000, dx: 40, dz: 0, length2: 1600 }],
    streets: new Set(),
    street: () => 0,
  };
  const hero = { x: 20020, z: 20022 };
  let draw: ReturnType<typeof traffic> | undefined;
  function frame(time: number) {
    sim.year.tick = Math.floor(time);
    sim.alpha = time - sim.year.tick;
    solids.civilians.length = 0;
    draw ??= traffic(
      {
        terrain: { solids, island, heightAt: () => 4 },
        commander: { position: hero },
        sim,
      } as unknown as FrontierContext,
      seed,
    );
    const poses: {
      x: number;
      z: number;
      task: number;
      pace: number;
      yaw: number;
      step: number;
      glance: number;
    }[] = [];
    draw(1 / 60, (p, yaw, _, pace) =>
      poses.push({
        x: p.pos.x,
        z: p.pos.z,
        task: p.task,
        pace,
        yaw,
        step: p.step,
        glance: p.glance,
      }),
    );
    expect(poses).toHaveLength(1);
    return poses[0];
  }
  return {
    frame,
    hero,
    block: (x: number) => {
      fence = x;
    },
  };
}

it('works at opposite stops, varies cadence, and matches a fresh load at the same tick', () => {
  const route = road();
  const stops = new Set<number>();
  for (let i = 0; i < 1200; i++) {
    const p = route.frame(i / 10);
    if (p.task > 0.1) {
      expect(p.pace).toBe(0);
      expect(Math.abs(Math.cos(p.yaw))).toBeGreaterThan(0.95);
      stops.add(p.x);
    }
  }
  expect(stops.size).toBe(2);
  expect(route.frame(120.4)).toEqual(road().frame(120.4));
  expect(route.frame(120.4).step).not.toBe(road(720).frame(120.4).step);
});
it('looks into a turn before pivoting and tracks a passing rider without moving the stop', () => {
  const route = road();
  let t = 0;
  while (t < 40 && route.frame(t).pace < 1) t += 0.05;
  const walkTime = t;
  const walk = route.frame(walkTime);
  while (t < 80 && route.frame(t).glance < 0.1) t += 0.02;
  const lead = route.frame(t);
  expect(lead.glance).toBeGreaterThanOrEqual(0.1);
  expect(lead.yaw).toBeCloseTo(walk.yaw);
  expect(route.frame(t + 0.4).yaw).toBeGreaterThan(lead.yaw);
  for (const side of [-1, 1]) {
    const pass = road();
    pass.hero.x = walk.x + side * Math.cos(walk.yaw) * 1.6;
    pass.hero.z = walk.z - side * Math.sin(walk.yaw) * 1.6;
    const passing = pass.frame(walkTime);
    expect(passing.glance * side).toBeGreaterThan(0.9);
    expect(passing.x).toBeCloseTo(walk.x);
    expect(passing.z).toBeCloseTo(walk.z);
  }
});

it('keeps a resident visible on one side of a fence for repeated round trips', () => {
  const route = road();
  route.block(20030);
  for (let i = 0; i < 1200; i++) expect(route.frame(i / 10).x).toBeLessThan(20029.67);
});
it('holds at the last safe point when an obstacle interrupts a step', () => {
  const route = road();
  let t = 0;
  while (t < 40 && route.frame(t).pace < 1) t += 0.1;
  const prior = route.frame(t);
  const ahead = prior.x + Math.sin(prior.yaw) * 0.331;
  route.block(ahead);
  const waiting = route.frame(t + 1 / 60);
  expect(waiting.x).toBe(prior.x);
  expect(waiting.pace).toBe(0);
  route.block(Infinity);
  expect(route.frame(t + 2 / 60).pace).toBeGreaterThan(0.9);
});

it('samples active streets across the island for distinct tasks, gait and clearances', () => {
  const bytes = gunzipSync(readFileSync('src/frontier/world/island.bin'));
  const island = new Island(new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2));
  const terrain = { island, heightAt: island.floor.bind(island) } as FrontierContext['terrain'];
  const grid = (terrain.solids = new Solids(terrain));
  const position = { x: 0, z: 0 };
  const sim = { year: { tick: 0 }, alpha: 0, speed: 1 };
  const commander = { position, mounted: false };
  const draw = traffic({ terrain, sim, commander } as unknown as FrontierContext, 719);
  let nearest = Infinity,
    closestHero = Infinity,
    active = 0,
    samples = 0;
  const working = new Set<string>();
  const cadence = new Set<number>(),
    tasks = new Set<boolean>();
  for (const site of settlements) {
    position.x = site.x;
    position.z = site.z;
    const before = samples;
    for (const tick of [3, 17, 49, 87]) {
      commander.mounted = tick === 49 || tick === 87;
      grid.civilians.length = 0;
      sim.year.tick = tick;
      draw(1 / 60, (p) => {
        if (p.city) return;
        samples++;
        if (p.cargo && p.task > 0.2) {
          if (p.cargo === 'fish' || p.cargo === 'water') expect(p.carry).toBeGreaterThan(0.12);
          working.add(p.cargo);
        }
        cadence.add(p.step);
        if (p.task > 0.2) tasks.add(p.pack);
        closestHero = Math.min(
          closestHero,
          Math.hypot(p.pos.x - position.x, p.pos.z - position.z) - (commander.mounted ? 0.48 : 0),
        );
        for (const q of grid.civilians)
          if (q !== p.pos) nearest = Math.min(nearest, Math.hypot(p.pos.x - q.x, p.pos.z - q.z));
      });
    }
    if (samples > before) active++;
  }
  expect(samples).toBeGreaterThan(20000);
  expect([...working].sort()).toEqual(['fish', 'grain', 'water', 'wood']);
  expect(active).toBe(settlements.length);
  expect(cadence.size).toBeGreaterThan(100);
  expect(tasks.size).toBe(2);
  expect(nearest).toBeGreaterThan(0.7);
  expect(closestHero).toBeGreaterThan(0.85);
});
