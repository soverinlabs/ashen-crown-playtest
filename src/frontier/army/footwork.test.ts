import { describe, expect, it } from 'vitest';
import { alignRanks, bearerSlot, stepOff } from './footwork';

function soldier(variety: number) {
  return { facing: 0, lagX: 0, lagZ: 0, variety, jitter: 0 };
}

describe('marching footwork', () => {
  it('keeps the ranks in place on a flank march, a diagonal and an about-face', () => {
    for (const heading of [Math.PI / 2, -Math.PI / 4, Math.PI])
      expect(alignRanks(0, heading, false, 1)).toBe(0);
  });

  it('plants the first step, then releases different soldiers at different times', () => {
    const slow = soldier(0.1);
    const fast = soldier(0.9);
    for (const foot of [slow, fast]) {
      stepOff(foot, Math.PI / 2, 0.06, 0, 1 / 60, false, false);
      expect(foot.lagX).toBeCloseTo(0.06);
      for (let i = 1; i < 12; i++) stepOff(foot, Math.PI / 2, 0.06, 0, 1 / 60, false, false);
    }
    expect(fast.facing).toBeGreaterThan(slow.facing);
    expect(fast.lagX).toBeLessThan(slow.lagX);
    expect(slow.lagZ).toBe(0);
  });

  it.each([30, 60, 120])('settles after a reversal at %i fps without drifting on pause', (fps) => {
    for (const rider of [false, true]) {
      const foot = soldier(0.4);
      for (let i = 0; i < fps * 4; i++) {
        stepOff(foot, Math.PI, 0, -5 / fps, 1 / fps, rider, false);
        expect(Math.abs(foot.lagZ)).toBeLessThanOrEqual((rider ? 2.4 : 1.65) + 1e-6);
        if (i === 5) {
          const paused = { ...foot };
          stepOff(foot, Math.PI, 0, 0, 0, rider, false);
          expect(foot).toEqual(paused);
        }
      }
      expect(foot.facing).toBe(Math.PI);
      expect(foot.lagZ).toBe(0);
    }
  });

  it('takes the short turn across the angle boundary and resets on return to view', () => {
    const foot = soldier(0.3);
    foot.facing = Math.PI - 0.1;
    stepOff(foot, -Math.PI + 0.1, 0, 0, 0.01, false, false);
    expect(foot.facing).toBeGreaterThan(Math.PI - 0.1);
    foot.lagZ = 1;
    stepOff(foot, 1, 20, 30, 0.01, false, true);
    expect(foot).toMatchObject({ facing: 1, lagX: 0, lagZ: 0 });
  });

  it('gradually forms a front at a crossing or in combat', () => {
    const first = alignRanks(0, Math.PI / 2, true, 0.1);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(0.1);
    expect(alignRanks(first, Math.PI / 2, true, 3)).toBeCloseTo(Math.PI / 2);
  });
});

it('keeps the flag on a living soldier through losses and changes of flank', () => {
  for (const columns of [1, 4, 6, 8, 9, 12, 13]) {
    for (let count = 1; count <= 162; count++)
      for (const file of [columns - 3, 1, 2, Math.floor(columns / 2)]) {
        const slot = bearerSlot(count, columns, file, columns === 1 ? 0 : 3);
        if (!(slot >= 0 && slot < count)) throw Error('Missing bearer at ' + slot);
      }
  }
  expect(bearerSlot(1, 1, -2, 0)).toBe(0);
  expect(bearerSlot(27, 9, 4, 1)).toBe(13);
});
