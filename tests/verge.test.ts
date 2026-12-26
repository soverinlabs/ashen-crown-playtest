import { expect, it } from 'vitest';
import { verge } from '../src/frontier/world/verge';
import { settlements } from '../src/frontier/world/island';

it('replays a grass patch without growing through streets, homes, snow, water or valley grass', () => {
  const sample = (east: number, north: number, h = 11) => {
    const out: number[][] = [];
    verge(
      { street: (x) => x - east },
      () => h,
      east,
      north,
      600,
      (...args) => out.push(args),
    );
    return out;
  };
  const a = sample(180, 1600);
  expect(a.length).toBeGreaterThan(0);
  expect(a.every(([x]) => x >= 185.4)).toBe(true);
  expect(a).toEqual(sample(180, 1600));
  // The grazing flock west of town 18 used to stand in an empty 94 m clearing.
  expect(sample(-2500, -880)).not.toHaveLength(0);
  expect(sample(0, 0)).toHaveLength(0);
  expect(sample(180, 1600, 0)).toHaveLength(0);
  expect(sample(180, 1600, 240)).toHaveLength(0);
  for (const s of settlements) expect(sample(s.x - 10, s.z - 10)).toHaveLength(0);
});
