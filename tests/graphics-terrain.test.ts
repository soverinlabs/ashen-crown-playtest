import { expect, test } from 'vitest';
import { open } from '../graphics/terrain.js';

test('waterfront paths connect the market, stable, fountain and landing', () => {
  for (let i = -449; i <= 273; i++) expect(open(0, i / 10), 'street ' + i).toBe(true);
  for (const [z, end] of [
    [17.35, 19],
    [-23.8, 17.4],
  ]) {
    for (let i = 0; i <= end * 10; i++) expect(open(i / 10, z), 'branch ' + i).toBe(true);
  }
  for (const [x, z] of [
    [-4, 9],
    [-2.14, 22.7],
    [2.06, 20],
    [2.38, 1],
  ])
    expect(open(x, z)).toBe(true);
  for (const [x, z] of [
    [-4, -40],
    [0, 27.7],
    [-0.68, -46.69],
    [6, 14],
    [20, 18],
    [2.65, 18.2],
    [17.85, 18.2],
  ])
    expect(open(x, z)).toBe(false);
});
