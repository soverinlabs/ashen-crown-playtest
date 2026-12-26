import { expect, test } from 'vitest';
import { Vector3 } from 'three/webgpu';
import type { Terrain } from '../types';
import { Solids, borderPace, width, depth } from './solids';

test('a gallop cannot tunnel through a fence, but a jump clears it', () => {
  const grid = new Solids({ heightAt: () => 0 } as Terrain);
  const rider = new Vector3(-4, 0, -1);
  const rail = grid.add('fence', 0, -15, 0.09, 0.94, 0, 15);
  grid.move(rider, Math.PI / 2, 10, 0.65, 0);
  expect(rider.x).toBeLessThan(-0.73);
  expect(grid.nearest(rider.x, rider.z, 2, 0, Math.PI / 2)).toBe(rail);
  expect(grid.nearest(rider.x, rider.z, 2, 0, -Math.PI / 2)).toBeUndefined();
  grid.move(rider, Math.PI / 2, 3, 0.65, 1.1);
  expect(rider.x).toBeGreaterThan(1);
  expect(grid.free(0, -1, 0.32, 0)).toBe(false);
});

test('only the mare steps onto low logs and isolated stones', () => {
  for (const kind of ['stone', 'log', 'stump', 'fence'] as const) {
    const grid = new Solids({ heightAt: () => 0 } as Terrain);
    grid.add(kind, 0, 0, 0.45, 0.48);
    for (const r of [0.32, 0.65]) {
      const p = new Vector3(-2, 0, 0);
      grid.move(p, Math.PI / 2, 4, r, 0);
      expect(p.x > 1).toBe(r === 0.65 && kind !== 'fence');
    }
  }
});
test('both travellers stop in mist with room to turn away, even at a corner', () => {
  const grid = new Solids({ heightAt: () => 0 } as Terrain);
  for (const r of [0.32, 0.65])
    for (const a of [0, Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI / 4]) {
      const x = Math.sign(Math.round(Math.sin(a))) * (width - r - 6),
        z = Math.sign(Math.round(Math.cos(a))) * (depth - r - 6);
      const p = new Vector3(x, 0, z);
      for (let i = 0; i < 240; i++) grid.move(p, a, borderPace(p.x, p.z, a, r) * 0.25, r, 0);
      expect(borderPace(p.x, p.z, a, r)).toBe(0);
      expect(grid.free(p.x, p.z, r, 0)).toBe(true);
      expect(borderPace(p.x, p.z, a + Math.PI, r)).toBe(1);
    }
});

test('a close mare routes around a fence before allowing a mount', () => {
  const grid = new Solids({ heightAt: () => 0 } as Terrain);
  grid.add('fence', 0, -2, 0.09, 0.94, 0, 2);
  const p = new Vector3(-0.85, 0, 0),
    goal = new Vector3(0.85, 0, 0);
  expect(grid.canMount(p, goal)).toBe(false);
  const route = grid.detour(p, goal);
  expect(route.length).toBeGreaterThan(4);
  for (const q of route.reverse()) {
    const d = q.distanceTo(p);
    expect(grid.moveMare(p, Math.atan2(q.x - p.x, q.z - p.z), d)).toBeCloseTo(d);
  }
  expect(grid.canMount(p, goal)).toBe(true);
});
test('a rider turns around a tall stone on an open road', () => {
  const grid = new Solids({ heightAt: () => 0 } as Terrain);
  grid.add('stone', 0, 1.5, 0.44, 2);
  const p = new Vector3();
  const angle = grid.steer(p, 0);
  expect(angle).not.toBe(0);
  expect(grid.move(p, angle, 1.6, 0.65, 0, undefined, false)).toBeCloseTo(1.6);
});

test('a marching rank stays on the approach side of a wall and respects live props', () => {
  const grid = new Solids({ heightAt: () => 0 } as Terrain);
  grid.add('stone', 0, -3, 0.05, 10, 0, 3);
  const p = new Vector3(0.03, 0, 0);
  expect(grid.pushRank(p, 0.3, { x: -0.4, z: 0 })).toBe(true);
  expect(p.x).toBeLessThan(-0.35);
  const log = grid.add('log', 4, 0, 0.2, 0.3);
  p.set(4.1, 0, 0);
  expect(grid.pushRank(p, 0.3, undefined, true)).toBe(false);
  expect(grid.pushRank(p, 0.3)).toBe(true);
  log.active = false;
  p.set(4.1, 0, 0);
  expect(grid.pushRank(p, 0.3)).toBe(false);
});

test('a stair supports the player only within its rotated footprint, even across grid boundaries', () => {
  const grid = new Solids({ heightAt: () => 0 } as Terrain);
  grid.tread([-2, 0.4, 4], [2, 0.4, 8], 0.6);
  expect(grid.floor(-1, 5)).toBe(0.4);
  expect(grid.floor(1, 7)).toBe(0.4);
  expect(grid.floor(-1, 7)).toBe(0);
});

test('Veyra can pass a stationary pedestrian without walking through them', () => {
  const grid = new Solids({ heightAt: () => 0 } as Terrain);
  const p = (grid.player = new Vector3(-2, 0, 0));
  grid.civilians.push(new Vector3());
  for (let i = 0; i < 140; i++) {
    grid.move(p, Math.PI / 2, 0.035, 0.32, 0);
    expect(p.length()).toBeGreaterThanOrEqual(0.67);
  }
  expect(p.x).toBeGreaterThan(1);
});

test('a stalled march frame cannot carry infantry or cavalry through a thin wall', () => {
  const grid = new Solids({ heightAt: () => 0 } as Terrain);
  const wall = grid.add('stone', 0, -3, 0.05, 10, 0, 3);
  for (const radius of [0.36, 0.85]) {
    const p = new Vector3(2, 0, 0.5);
    expect(grid.pushRank(p, radius, { x: -2, z: -0.5 })).toBe(true);
    expect(p.x).toBeLessThan(-radius);
  }
  wall.active = false;
  const p = new Vector3(2, 0, 0);
  expect(grid.pushRank(p, 0.36, { x: -2, z: 0 })).toBe(false);
  expect(p.x).toBe(2);
});
