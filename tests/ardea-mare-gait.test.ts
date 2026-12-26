import { expect, test } from 'vitest';
import { Vector3 } from 'three/webgpu';
import { MareGait } from '../src/frontier/ride/gait';

test.each([
  { speed: 1.65, yaw: 1.5, reverse: false },
  { speed: 1.65, yaw: -1.5, reverse: true },
  { speed: 4.5, yaw: -1.5, reverse: false },
  { speed: 4.5, yaw: 0, reverse: false },
  { speed: 0, yaw: 1.75, reverse: false },
])(
  'hoof targets stay planted on a continuous turn at $speed m/s and yaw $yaw',
  ({ speed, yaw, reverse }) => {
    const gait = new MareGait(),
      up = new Vector3(0, 1, 0);
    const dt = 1 / 60,
      velocity = reverse ? -speed : speed;
    const feet = Array.from({ length: 4 }, (_, i) => ({
      front: i < 2,
      left: i % 2 === 0,
      planted: false,
      contact: new Vector3(),
      strikes: 0,
      drift: 0,
      height: 0,
    }));
    for (let frame = 1; frame <= 180; frame++) {
      const t = frame * dt,
        heading = yaw * t;
      const root = yaw
        ? new Vector3(
            (velocity * (1 - Math.cos(heading))) / yaw,
            0,
            (velocity * Math.sin(heading)) / yaw,
          )
        : new Vector3(0, 0, velocity * t);
      gait.advance(dt, speed, reverse, yaw);
      for (const foot of feet) {
        const target = new Vector3();
        const lift = gait.place(target, foot.front, foot.left);
        target.applyAxisAngle(up, heading).add(root);
        foot.height = Math.max(foot.height, lift);
        if (lift === 0) {
          if (!foot.planted) {
            foot.contact.copy(target);
            foot.strikes++;
          }
          foot.drift = Math.max(foot.drift, target.distanceTo(foot.contact));
        }
        foot.planted = lift === 0;
      }
    }
    for (const foot of feet) {
      expect(foot.strikes).toBeGreaterThanOrEqual(2);
      expect(foot.height).toBeGreaterThan(0.13);
      expect(foot.drift).toBeLessThan(0.001);
    }
  },
);
