import { test, expect } from 'vitest';
import { region, piers } from '../graphics/region.js';
import { paths, reserve } from '../graphics/rounds.js';

test('streets, work routes and pier centers stay connected after indexing', () => {
  const layout = region();
  reserve(layout);
  layout.index();
  const segments = paths.map(([, x, z, u, v]) => [
    [x, z],
    [u, v],
  ]);
  // Stalls and dock cargo may occupy part of a lane. Check connectivity around them.
  const seen = new Set<string>(['42,-37']);
  const queue = [[42, -37]];
  for (const [x, z] of queue) {
    for (const [u, v] of [
      [x + 1, z],
      [x - 1, z],
      [x, z + 1],
      [x, z - 1],
    ]) {
      const key = [u, v].join();
      if (!seen.has(key) && layout.open(u, v) && layout.open((x + u) / 2, (z + v) / 2)) {
        seen.add(key);
        queue.push([u, v]);
      }
    }
  }
  for (const { points } of layout.roads)
    for (const [x, z] of points)
      expect(
        queue.some(([u, v]) => Math.hypot(x - u, z - v) <= 1.5),
        'unreachable street at ' + [x, z],
      ).toBe(true);
  for (const [x, z, w] of piers)
    segments.push([
      [x - 1, z],
      [x + w - 0.5, z],
    ]);
  for (const [[x, z], [u, v]] of segments)
    for (let i = 0; i <= 100; i++) {
      const a = x + ((u - x) * i) / 100,
        b = z + ((v - z) * i) / 100;
      expect(layout.open(a, b), 'obstruction at ' + a + ',' + b).toBe(true);
    }
  for (const p of layout.plots) expect(layout.open(p.x, p.z)).toBe(p.kind === 'gate');
  expect(layout.open(120, -42)).toBe(false);
});
