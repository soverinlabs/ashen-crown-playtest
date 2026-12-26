import { expect, test } from 'vitest';
import { crowdPose, crowdStep, crowdTurns } from '../src/frontier/world/crowdStep';

function at(halfSteps: number, id = 1, length = 0.62, pace = 1) {
  const pose = crowdPose();
  crowdStep(pose, (halfSteps - 0.5) * Math.PI, length, pace, id);
  return pose;
}

test('the support foot cancels root travel through alternating steps, including negative phase', () => {
  for (const step of [-3, -2, 0, 1]) {
    for (const length of [0.48, 0.62, 0.73]) {
      for (let tick = 0; tick <= 40; tick++) {
        const u = tick / 40;
        const pose = at(step + u, 101, length);
        const ground = step % 2 === 0 ? pose.left : pose.right;
        expect(ground + length * u).toBeCloseTo(length * 0.5, 8);
      }
    }
  }
});

test('knee leads the boot, the ankle rolls through and different identities recover differently', () => {
  const poses = Array.from({ length: 32 }, (_, id) => at(0.4, id));
  for (const [id, pose] of poses.entries()) {
    expect(pose.rightBend).toBeGreaterThan(0.14);
    expect(pose.leftBend).toBeLessThan(0.05);
    expect(pose.rightBend).toBeGreaterThan(at(0.6, id).rightBend);
    expect(pose.pitch).toBeLessThan(0);
    expect(at(0.75, id).pitch).toBeGreaterThan(0);
    expect(at(1.4, id).leftBend).toBeCloseTo(pose.rightBend, 8);
    expect(at(2.4, id).lift).toBeCloseTo(pose.lift, 8);
  }
  for (const field of ['right', 'lift', 'rightBend', 'pitch'] as const) {
    expect(new Set(poses.map((p) => p[field])).size).toBeGreaterThan(20);
  }
});

test('no knee or ankle snap across contact, and coming to rest flattens both soles', () => {
  for (const step of [-2, -1, 0, 1, 2]) {
    for (const delta of [-0.0001, 0, 0.0001]) {
      const pose = at(step + delta);
      for (const field of ['lift', 'leftBend', 'rightBend', 'pitch'] as const) {
        expect(Math.abs(pose[field])).toBeLessThan(1e-6);
      }
    }
    const stopped = at(step + 0.4, 37, 0.73, 0);
    for (const value of Object.values(stopped)) expect(Math.abs(value)).toBe(0);
  }
});

test('even wide boots clear the ground during heel recovery and toe extension', () => {
  let minimum = 1;
  let maximum = 0;
  for (const pace of [0.2, 0.75, 1]) {
    for (let id = -32; id <= 32; id++) {
      for (let tick = 0; tick < 200; tick++) {
        const { lift, pitch } = at(tick / 100, id, 0.73, pace);
        const edge = (pitch > 0 ? -0.097 : 0.205) * 1.24;
        minimum = Math.min(minimum, Math.abs(lift) + edge * pitch);
        maximum = Math.max(maximum, Math.abs(pitch));
      }
    }
  }
  expect(minimum).toBeGreaterThanOrEqual(0);
  expect(maximum).toBeLessThan(0.45);
});

test('stationary walkers lift the outside boot first and trade support through a half turn', () => {
  const pivot = crowdTurns();
  const a = {},
    b = {};
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const left = crowdPose(),
      right = crowdPose();
    pivot(right, a, t * Math.PI, t, 0);
    pivot(left, b, -t * Math.PI, t, 0);
    expect(left.lift).toBeCloseTo(-right.lift, 8);
    expect(left.left).toBeCloseTo(right.right, 8);
    expect(left.rightBend).toBeCloseTo(right.leftBend, 8);
    if (i % 20 === 10) {
      const outside = i % 40 === 10;
      expect(right.lift * (outside ? -1 : 1)).toBeGreaterThan(0.05);
      expect(outside ? right.leftBend : right.rightBend).toBeGreaterThan(0.09);
    }
    if (i % 20 === 0) expect(Math.abs(right.lift)).toBeLessThan(1e-8);
    // World-space position of the supporting boot over the second step.
    if (i >= 20 && i <= 40) {
      const yaw = (t - 0.375) * Math.PI;
      const x = -0.113 * Math.cos(yaw) + right.left * Math.sin(yaw);
      const z = 0.113 * Math.sin(yaw) + right.left * Math.cos(yaw);
      expect(Math.hypot(x + 0.113, z)).toBeLessThan(0.01);
    }
  }
  for (let i = 1; i <= 40; i++) {
    const pose = crowdPose();
    pivot(pose, a, Math.PI, 1 + i / 80, 0);
    if (i === 40) expect(pose).toEqual(crowdPose());
  }
});

test('turns respect pauses, culling, angle wrap and ordinary forward motion', () => {
  const pivot = crowdTurns();
  const actor = {};
  const sample = (heading: number, time: number, pace = 0) => {
    const pose = at(0.36, 5, 0.6, pace);
    pivot(pose, actor, heading, time, pace);
    return pose;
  };
  const idle = sample(Math.PI - 0.01, 0);
  expect(sample(-Math.PI + 0.01, 0.05)).toEqual(idle);
  const midTurn = sample(-Math.PI + 0.31, 0.15);
  expect(Math.abs(midTurn.lift)).toBeGreaterThan(0.04);
  expect(sample(-Math.PI + 0.31, 0.15)).toEqual(midTurn);
  expect(sample(-Math.PI + 0.61, 0.25, 1)).toEqual(at(0.36, 5, 0.6, 1));
  expect(sample(0, 3)).toEqual(idle);
  expect(sample(Math.PI, 0)).toEqual(idle);
});
