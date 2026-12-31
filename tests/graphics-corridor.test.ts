import { expect, test } from 'vitest';
import { farmPlots, countryRoads, elevation, start, end, west } from '../graphics/corridor.js';
import { coast, region, shore } from '../graphics/region.js';
import { reserve } from '../graphics/rounds.js';

test('both trunk roads and their three cross lanes stay open at walking resolution', () => {
  const layout = region();
  reserve(layout);
  layout.index();
  expect(countryRoads).toHaveLength(5);
  for (const road of countryRoads) {
    for (let i = 1; i < road.points.length; i++) {
      const [x, z] = road.points[i - 1],
        [a, b] = road.points[i];
      const count = Math.ceil(Math.hypot(a - x, b - z) * 4);
      for (let j = 0; j <= count; j++) {
        const u = x + ((a - x) * j) / count,
          v = z + ((b - z) * j) / count;
        if (!layout.open(u, v) || elevation(u, v) > 0.001)
          throw Error('Obstructed lane at ' + [u, v]);
      }
    }
  }
});
test('shoreline and walking bounds agree through both town transitions', () => {
  const layout = region();
  for (const [z, x] of shore) {
    if (z < start || z > end) continue;
    expect(coast(z)).toBeCloseTo(x, 6);
    expect(layout.land(x + 0.1, z)).toBe(false);
    expect(layout.land(x - 1, z)).toBe(true);
    expect(layout.land(west(z) + 1, z)).toBe(true);
  }
});

test('rural foundations stay on dry land including their rotated corners', () => {
  const layout = region();
  for (const { x, z, w, d, yaw } of farmPlots) {
    for (const a of [-w / 2, w / 2])
      for (const b of [-d / 2, d / 2]) {
        const u = x + a * Math.cos(yaw) + b * Math.sin(yaw);
        const v = z - a * Math.sin(yaw) + b * Math.cos(yaw);
        expect(layout.land(u, v), 'foundation at ' + [u, v]).toBe(true);
      }
  }
});
