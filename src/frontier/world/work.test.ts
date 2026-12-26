import { expect, it } from 'vitest';
import { gaitFor, workRoutes } from './work';

it('keeps adjacent pedestrians out of lockstep across reloads', () => {
  for (let i = 1; i < 15 + workRoutes.length; i++) {
    const a = gaitFor(i),
      b = gaitFor(i + 1);
    expect(gaitFor(i)).toEqual(a);
    expect(Math.abs(a.speed - b.speed)).toBeGreaterThan(0.18);
    expect(Math.abs(a.phase - b.phase)).toBeGreaterThan(1);
    expect(Math.abs(a.pause - b.pause)).toBeGreaterThan(0.5);
    expect(Math.abs(a.speed / a.reach - b.speed / b.reach)).toBeGreaterThan(0.1);
  }
});
