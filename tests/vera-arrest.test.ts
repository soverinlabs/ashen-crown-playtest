import { Box3, MathUtils, PerspectiveCamera, Ray, Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { arrestAisle, protestX } from '../src/frontier/world/seizure';
import { arrestShot } from '../src/frontier/flow/harbor';

test('walking past the rear flour wheel keeps Veyra’s arms clear of the sacks', () => {
  const player = { x: -259.831, z: 1.813 };
  const sacks = new Box3(new Vector3(-259.58, 0.72, 0.4), new Vector3(-258.36, 1.61, 1.48));
  for (const aspect of [16 / 9, 4 / 3]) {
    const camera = new PerspectiveCamera(49, aspect);
    for (const t of [4, 12, 20.5, 24]) {
      arrestShot(camera, t, 0, player, 3, { x: t < 6 ? -251 : -255.09, z: t < 6 ? 2.83 : 2.05 });
      const hand = new Vector3(player.x + 0.17, 1.08, player.z);
      const ray = new Ray(camera.position, hand.sub(camera.position).normalize());
      expect(ray.intersectsBox(sacks)).toBe(false);
    }
  }
});

test('walking during the arrest keeps both people in view and the camera steady', () => {
  const { smoothstep } = MathUtils;
  for (const aspect of [16 / 9, 4 / 3]) {
    const camera = new PerspectiveCamera(49, aspect, 0.1, 3000);
    const point = new Vector3();
    const previous = new Vector3();
    let step = 0;
    let edge = 0;
    for (let bearing = 0; bearing < 8; bearing++) {
      for (const start of [23, 26.4, 29.8, 36.5, 37.45, 39, 41, 43.9]) {
        for (let frame = 0; frame <= 1320; frame++) {
          const t = 23 + frame / 60;
          const walk = Math.max(0, t - start);
          // Return to reading distance before the escort leaves the kitchen.
          const travel =
            t < 37.45 ? Math.min(walk, 37.45 - t + 1.55) : Math.min(walk, t - 37.45 + 1.55);
          const actor = {
            x: -256.3 + 2.15 * travel * Math.cos((bearing * Math.PI) / 4),
            z: 2.05 + 2.15 * travel * Math.sin((bearing * Math.PI) / 4),
          };
          const stop = smoothstep(t, 33.12, 34.6);
          const { x: mx, z: mz } =
            t >= 37.78
              ? arrestAisle(t, -252)
              : { x: MathUtils.lerp(-255.09, protestX, stop), z: 2.05 + 2.43 * stop };
          arrestShot(camera, t, 0, actor, walk, { x: mx, z: mz });
          if (frame) step = Math.max(step, camera.position.distanceTo(previous));
          previous.copy(camera.position);
          camera.updateMatrixWorld();
          if (t >= 36.5 && t <= 37.45) {
            point.set(-256.54, 1.26, 6.067).project(camera);
            edge = Math.max(edge, Math.abs(point.x), Math.abs(point.y));
          }
          for (const y of [0.75, 1.7]) {
            for (const { x, z } of [actor, { x: mx, z: mz }]) {
              point.set(x, y, z).project(camera);
              edge = Math.max(edge, Math.abs(point.x), Math.abs(point.y));
            }
          }
        }
      }
    }
    expect(edge).toBeLessThan(0.97);
    expect(step).toBeLessThan(0.14);
  }
});

test('a player returning to read the notice can see over or past the prison rails', () => {
  // The contested first turn puts the cage between the old camera and Veyra.
  const cage = new Box3(new Vector3(-257.97, 0.8, -1.43), new Vector3(-256.49, 2.36, -0.31));
  const player = { x: -256.076, z: 0.8 };
  const friend = { x: protestX, z: 4.7 };
  for (const aspect of [16 / 9, 4 / 3]) {
    const camera = new PerspectiveCamera(49, aspect);
    arrestShot(camera, 37.45, 0, player, 14, friend);
    for (const dx of [-0.18, 0, 0.18]) {
      for (const height of [1.04, 1.65]) {
        const target = new Vector3(player.x + dx, height, player.z);
        const ray = new Ray(camera.position, target.sub(camera.position).normalize());
        expect(ray.intersectsBox(cage)).toBe(false);
      }
    }
  }
});

test('the captain and escort leave the posted warning visible after the paint stroke', () => {
  const friend = { x: protestX, z: 4.7 };
  for (const aspect of [16 / 9, 4 / 3]) {
    const camera = new PerspectiveCamera(49, aspect);
    for (const player of [
      { x: -256.3, z: 2.05, walk: 0 },
      { x: -256.076, z: 0.8, walk: 14 },
    ]) {
      arrestShot(camera, 37.45, 0, player, player.walk, friend);
      const ray = new Ray(
        camera.position,
        new Vector3(-256.54, 1.26, 6.067).sub(camera.position).normalize(),
      );
      for (const [x, z] of [
        [-257.988, 4.36],
        [protestX, 3.89],
        [protestX, 4.7],
        [protestX, 5.51],
      ]) {
        const body = new Box3(
          new Vector3(x - 0.29, 0, z - 0.34),
          new Vector3(x + 0.29, 1.93, z + 0.34),
        );
        expect(
          ray.intersectsBox(body),
          [aspect, player.walk, x, z, camera.position.toArray()].join(','),
        ).toBe(false);
      }
    }
  }
});
