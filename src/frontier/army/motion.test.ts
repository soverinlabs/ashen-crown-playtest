import { describe, expect, it } from 'vitest';
import { block, fence, idleShift, strideAt, thrust } from './motion';

describe('company motion', () => {
  it.each([24, 60, 120])('plants the feet of a blocked file at %i fps', (fps) => {
    let pace = 0;
    for (let i = 0; i < fps; i++) pace = strideAt(pace, 3.5 / fps, 1 / fps, false);
    expect(pace).toBeGreaterThan(0.99);
    expect(strideAt(pace, 0, 0, false)).toBe(pace);
    for (let i = 0; i < fps / 2; i++) pace = strideAt(pace, 0, 1 / fps, false);
    expect(pace).toBeLessThan(0.005);
  });

  it('keeps the leading strike, staggers the follow-through and holds some files in reserve', () => {
    const line = (age: number, lead = 3) =>
      Array.from({ length: 12 }, (_, col) => thrust(age, col, lead, col / 12));
    expect(line(0.32)[3]).toBe(1);
    expect(line(0.32).filter((n) => n > 0.5)).toHaveLength(1);
    const later = line(0.98).filter((n) => n > 0.5);
    expect(later.length).toBeGreaterThan(1);
    expect(later.length).toBeLessThan(10);
    for (const frame of [line(-1), line(0.5, -1), line(2)])
      expect(frame.every((n) => !n)).toBe(true);
  });

  it('passes a block through the first two ranks after impact', () => {
    expect(block(-0.1, 0, 0, 0)).toBe(0);
    expect(block(0.22, 0, 0, 0)).toBe(1);
    expect(block(0.22, 5, 0, 0)).toBe(0);
    expect(block(0.4, 0, 1, 0)).toBeGreaterThan(0);
    expect(block(0.4, 0, 2, 0)).toBe(0);
    expect(block(2, 1, 0, 0)).toBe(0);
  });

  it('leaves gaps between weight shifts and varies which foot takes the weight', () => {
    expect(idleShift(1, 0.2, -0.5)).toBe(-1);
    expect(idleShift(1, 0.7, -0.5)).toBe(1);
    expect(idleShift(1, 0.2, 0)).toBeCloseTo(0);
    const period = 5.1 + 0.2 * 4.8;
    expect(idleShift(1 + period, 0.2, -0.5)).toBe(1);
    expect(idleShift(1 + 2 * period, 0.2, -0.5)).toBe(-1);
  });

  it('keeps the front line fencing between blows without outshining a confirmed strike', () => {
    const frames = Array.from({ length: 240 }, (_, i) => i / 60);
    const line = Array.from({ length: 12 }, (_, col) => ({ col, variety: (col * 0.37) % 1 }));
    let feints = 0,
      guards = 0,
      busiest = 0;
    for (const now of frames) {
      let busy = 0;
      for (const { col, variety } of line) {
        const { feint, guard } = fence(now, col, 0, variety, variety - 0.5);
        expect(feint).toBeLessThanOrEqual(0.6);
        expect(feint > 0.05 && guard > 0.05).toBe(false);
        if (feint > 0.2) feints++;
        if (guard > 0.2) guards++;
        if (feint > 0.2 || guard > 0.2) busy++;
      }
      busiest = Math.max(busiest, busy);
    }
    expect(feints / (240 * 12)).toBeGreaterThan(0.08);
    expect(guards / (240 * 12)).toBeGreaterThan(0.15);
    expect(busiest).toBeLessThan(12);
    expect(fence(1, 0, 2, 0.5, 0)).toEqual({ feint: 0, guard: 0 });
    expect(fence(1, 0, 1, 0.5, 0).guard).toBe(0);
  });
});
