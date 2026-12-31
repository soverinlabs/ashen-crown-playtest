import { expect, test } from 'vitest';
import { dx, dz } from '../graphics/corridor.js';
import { project } from '../graphics/districtAtlas.js';
import { entrance, hamlets, navigation } from '../graphics/districtMenu.js';
import { reserve } from '../graphics/rounds.js';
import { region } from '../graphics/region.js';

test('both landmarks retain their island survey positions with a kilometre between them', () => {
  expect(project(42, -44)).toEqual([602, 434]);
  const [x, y] = project(dx - 78, dz + 84);
  expect(x).toBeCloseTo(544, 8);
  expect(y).toBeCloseTo(496, 8);
  expect(Math.hypot(dx - 120, dz + 128)).toBeCloseTo(1000, 8);
});

test('routes between the hall, countryside and harbour stay on walkable ground in both directions', () => {
  const layout = region();
  reserve(layout);
  layout.index();
  const doors = layout.plots.map(entrance);
  const hall = doors.find((d) => d.kind === 'hall')!;
  const customs = doors.find((d) => d.kind === 'customs')!;
  const nav = navigation(layout);
  const stops = [hall, ...hamlets, customs];
  for (const point of stops) {
    nav.mark(point);
    for (const from of [hall, customs]) {
      if (point === from) continue;
      const route = nav.path(from);
      expect(route.length).toBeGreaterThan(0);
      let length = 0;
      let last = from;
      for (const next of route) {
        const d = Math.hypot(next.x - last.x, next.z - last.z);
        if (d > 2.2 || !layout.open(next.x, next.z))
          throw new Error('Invalid step to ' + JSON.stringify(next));
        length += d;
        last = next;
      }
      expect(Math.hypot(last.x - point.x, last.z - point.z)).toBeLessThan(1.72);
      if (point === hall || point === customs) expect(length).toBeGreaterThan(1000);
    }
  }
});
