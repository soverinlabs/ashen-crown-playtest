import { expect, test } from 'vitest';
import { inside, region } from '../graphics/region.js';
import { paths, reserve } from '../graphics/rounds.js';
import { neighbours } from '../graphics/neighbours.js';
import { start } from '../graphics/corridor.js';

test('Aulon transitions into working yards with clear doors, walls and rooted corners', () => {
  const layout = region();
  const city = layout.plots.filter((p) => !p.western && p.z < start);
  const yards = city.filter((p) => p.cottage && p.x < -85);
  expect(new Set(yards.map((p) => p.cottage)).size).toBeGreaterThanOrEqual(5);
  for (const p of city) {
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw);
    for (const u of [-p.w / 2, p.w / 2])
      for (const v of [-p.d / 2, p.d / 2]) {
        const x = p.x + c * u + s * v,
          z = p.z - s * u + c * v;
        expect(layout.land(x, z), 'off land at ' + x + ',' + z).toBe(true);
        expect(
          city.some((q) => q !== p && inside(q, x, z, 0.4)),
          'tight corner at ' + x + ',' + z,
        ).toBe(false);
      }
  }
});

test('the orchard road and its three branches have two metres of walking room and local traffic', () => {
  const layout = region();
  reserve(layout);
  layout.index();
  const lanes = layout.roads.filter(
    (r) => !r.western && r.points.some(([x, z]) => x < -104 && z < 0),
  );
  expect(lanes.length).toBeGreaterThanOrEqual(4);
  for (const { points } of lanes) {
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1],
        [c, d] = points[i];
      const len = Math.hypot(c - a, d - b);
      const n = Math.ceil(len * 4);
      for (let j = 0; j <= n; j++)
        for (const side of [-1, 0, 1]) {
          const x = a + ((c - a) * j) / n + ((d - b) * side) / len;
          const z = b + ((d - b) * j) / n - ((c - a) * side) / len;
          if (!layout.open(x, z)) throw new Error('Blocked orchard lane at ' + x + ',' + z);
        }
    }
  }
  expect(
    neighbours(layout, paths).filter(([, x, z]) => x < -104 && z < 0).length,
  ).toBeGreaterThanOrEqual(3);
});
