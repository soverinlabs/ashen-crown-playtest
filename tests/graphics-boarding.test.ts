import { expect, test } from 'vitest';
import { berths, boarding, deckHeight } from '../graphics/boarding.js';
import { region } from '../graphics/region.js';

test('both merchants have a continuous crossing, solid masts and no walkable water alongside', () => {
  const layout = region();
  layout.index();
  for (const [x, z, angle, length] of berths) {
    const point = (u: number, v: number): [number, number] =>
      angle ? [x - v, z + u] : [x + u, z + v];
    expect(layout.open(...point(-length - 0.2, 0))).toBe(true);
    let previous = 0;
    for (let i = 0; i <= 100; i++) {
      const height = boarding(...point(length * (i / 100 - 1), 0)) ?? (i === 0 ? 0 : NaN);
      expect(Math.abs(height - previous)).toBeLessThan(0.04);
      previous = height;
    }
    expect(previous).toBeCloseTo(deckHeight(0));
    for (const [u, v] of [
      [0, -3.29],
      [0, 1.56],
      [0, 5.7],
      [-2.8, 0.9],
      [3, 0],
      [0.57, 3.8],
    ])
      expect(boarding(...point(u, v))).toBeUndefined();
  }
});
