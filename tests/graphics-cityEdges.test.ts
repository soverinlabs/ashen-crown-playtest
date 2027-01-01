import { expect, test } from 'vitest';
import { region, inside } from '../graphics/region.js';
import { neighbours } from '../graphics/neighbours.js';
import { cityTerraces } from '../graphics/westGeo.js';
import { paths, reserve } from '../graphics/rounds.js';

test('new approaches keep two metres clear and their yards separate from the old frontage', () => {
  const layout = region();
  reserve(layout);
  layout.index();
  for (const district of ['Aulon', 'South Docks']) {
    const plots = layout.plots.filter((p) => p.district === district);
    expect(plots.length, district).toBeGreaterThan(15);
    for (const p of plots) {
      const c = Math.cos(p.yaw),
        s = Math.sin(p.yaw);
      for (const a of [-p.w / 2, p.w / 2])
        for (const b of [-p.d / 2, p.d / 2]) {
          const x = p.x + c * a + s * b,
            z = p.z - s * a + c * b;
          if (layout.plots.some((q) => q !== p && inside(q, x, z, 0.4)))
            throw Error('Tight corner ' + [x, z]);
        }
    }
    for (const { points } of layout.roads.filter((r) => r.district === district)) {
      for (let i = 1; i < points.length; i++) {
        const [x, z] = points[i - 1],
          [u, v] = points[i];
        const len = Math.hypot(u - x, v - z),
          steps = Math.ceil(len * 4);
        for (let j = 0; j <= steps; j++)
          for (const side of [-1, 0, 1]) {
            const a = x + ((u - x) * j) / steps + ((v - z) * side) / len,
              b = z + ((v - z) * j) / steps - ((u - x) * side) / len;
            if (!layout.open(a, b)) throw Error('Blocked ' + district + ' approach at ' + [a, b]);
          }
      }
    }
  }
});

test('each new neighbourhood has local traffic and a different mix of trades', () => {
  const layout = region();
  reserve(layout);
  layout.index();
  const routes = neighbours(layout, paths);
  for (const [district, [x, z, radius]] of Object.entries(cityTerraces)) {
    const plots = layout.plots.filter((p) => p.district === district);
    const trades = new Set(plots.map((p) => p.cottage || p.kind));
    expect(trades.size, district).toBeGreaterThanOrEqual(5);
    expect(trades.has('warehouse'), district).toBe(district === 'South Docks');
    expect(trades.has('press'), district).toBe(district === 'Aulon');
    const workers = routes.filter(([, u, v]) => u < x && Math.hypot(u - x, v - z) < radius);
    expect(workers.length, district).toBeGreaterThanOrEqual(3);
  }
});
