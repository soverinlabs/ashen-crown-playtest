import { it, expect } from 'vitest';
import { crops, garden, gardenIndex } from '../src/frontier/world/courtyards';

it('keeps each instanced garden within its footprint and triangle budget', () => {
  for (const crop of crops) {
    const { geometry } = garden(crop);
    const p = geometry.getAttribute('position').array;
    expect(p).toEqual(garden(crop).geometry.getAttribute('position').array);
    expect(p.every(Number.isFinite)).toBe(true);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    // Instance scale matches outlands. Cloth can overhang the soil.
    expect(Math.max(Math.abs(min.x), max.x) * 0.9).toBeLessThanOrEqual(1.4);
    expect(Math.max(Math.abs(min.z), max.z) * 0.9).toBeLessThanOrEqual(1.83);
    expect(max.y * 0.9).toBeLessThanOrEqual(3.04);
    expect(geometry.index!.count / 3).toBeLessThan(900);
  }
  expect(crops[gardenIndex('desert', 0, 0, true)]).toBe('dates');
  expect(crops[gardenIndex('desert', 0, 0, false)]).toBe('marigold');
});

it('varies the five Salt house roadside beds without adding trellises or work stations', () => {
  const beds = [
    [1889.8, -1137.5],
    [1889.8, -1132.5],
    [1889.7, -1127.5],
    [1889.5, -1114.5],
    [1889.4, -1109.5],
  ];
  const planting = () => beds.map(([x, z]) => gardenIndex('meadow', x, z, false));
  const row = planting();
  expect(planting()).toEqual(row);
  expect(new Set(row).size).toBeGreaterThanOrEqual(3);
  expect(row.every((crop) => crop < crops.indexOf('grape'))).toBe(true);
});
