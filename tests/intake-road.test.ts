import { expect, test } from 'vitest';
import { intakeRoad } from '../src/sim/intake-road';

test('the axle turns continuously, clears the intake arch and stays inside', () => {
  let previous = intakeRoad(-219);
  expect(previous.z).toBe(0);
  for (let i = 1; i <= 18100; i++) {
    const next = intakeRoad(-219 + i / 100);
    expect(Math.hypot(next.x - previous.x, next.z - previous.z)).toBeLessThan(0.010001);
    expect(Math.abs(next.yaw - previous.yaw)).toBeLessThan(0.002501);
    if (next.z < -7.9) {
      expect(next.x).toBe(-190);
      expect(next.yaw).toBeCloseTo(Math.PI);
    }
    previous = next;
  }
  expect(previous).toMatchObject({ x: -190, z: -149, parked: true });
  expect(intakeRoad(500)).toEqual(previous);
});
