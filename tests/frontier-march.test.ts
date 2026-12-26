import { expect, it } from 'vitest';
import { followSlot, march } from '../src/frontier/army/march';

it.each([true, false])('stops stepping in a blocked queue, mounted=%s', (rider) => {
  const body = { speed: 1, phase: 4 };
  for (let i = 0; i < 30; i++) march(body, 0, 1 / 60, rider);
  expect(body).toEqual({ speed: 0, phase: 4 });
  march(body, 1, 0, rider);
  expect(body).toEqual({ speed: 0, phase: 4 });
  march(body, 100, 1 / 60, rider);
  expect(body.phase).toBeGreaterThan(4);
  expect(body.phase).toBeLessThan(4.34);
});

it.each([30, 60, 120])('keeps stride tied to distance at %i fps', (fps) => {
  const inner = { speed: 0, phase: 0 };
  const outer = { speed: 0, phase: 0 };
  for (let i = 0; i < fps; i++) {
    march(inner, 3.25 / fps, 1 / fps, false);
    march(outer, 6.5 / fps, 1 / fps, false);
  }
  expect(inner.phase).toBeCloseTo(6.2);
  expect(outer.phase).toBeCloseTo(12.4);
  expect(inner.speed).toBeCloseTo(0.5);
  expect(outer.speed).toBeCloseTo(1);
});

it('walks a rider to a reassigned slot on the bridge bank without snapping', () => {
  const body = { x: -22.395, z: -65.485, speed: 1, phase: 0 };
  for (let i = 0; i < 60; i++) {
    const { x, z } = body;
    body.x = -23;
    body.z = -59.506;
    followSlot(body, x, z, 0.009, true);
    expect(Math.hypot(body.x - x, body.z - z)).toBeLessThan(0.135001);
  }
  expect(body.x).toBe(-23);
  expect(body.z).toBe(-59.506);
});
