import { expect, it } from 'vitest';
import { sampleSites } from '../scripts/quality-sample.mjs';
import survey from '../docs/island-routes.json';
import { settlements, valleyX, valleyZ } from '../src/frontier/world/island';

it('replays the same predeclared sample across runs', () => {
  const ids = sampleSites(233079);
  expect(ids).toEqual([54, 175, 32, 130, 22, 69, 35, 91, 19, 110]);
  expect(sampleSites('233079')).toEqual(ids);
  expect(sampleSites(233080)).not.toEqual(ids);
  for (const invalid of [undefined, null, '', ' ', NaN, 1.5])
    expect(() => sampleSites(invalid)).toThrow();
});

it('covers the trade route and eight unique distant settlements on the playable island', () => {
  for (let seed = 0; seed < 64; seed++) {
    const ids = sampleSites(seed);
    expect(ids.slice(0, 2)).toEqual([54, 175]);
    expect(new Set(ids).size).toBe(10);
    const pairs = ids.slice(2).map((id: number) => {
      const { x, z } = settlements[id];
      expect(Math.hypot(x, z)).toBeGreaterThan(1100);
      expect(Math.abs(x) > valleyX || Math.abs(z) > valleyZ).toBe(true);
      return (
        (z < 0 ? 'N' : 'S') +
        (x < 0 ? 'W' : 'E') +
        (id < survey.centers.length ? ' center' : ' hamlet')
      );
    });
    expect(pairs).toEqual([
      'NW center',
      'NW hamlet',
      'NE center',
      'NE hamlet',
      'SW center',
      'SW hamlet',
      'SE center',
      'SE hamlet',
    ]);
  }
});
