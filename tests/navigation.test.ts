import { expect, it } from 'vitest';
import { bearingOf } from '../src/frontier/flow/navigation';

it('matches the north-up survey on foot and mounted through repeated turns', () => {
  for (const [heading, degrees] of [
    [Math.PI, 0],
    [Math.PI / 2, 90],
    [0, 180],
    [-Math.PI / 2, 270],
    [-Math.PI * 5, 0],
  ])
    expect(bearingOf(heading)).toBeCloseTo(degrees);
});
