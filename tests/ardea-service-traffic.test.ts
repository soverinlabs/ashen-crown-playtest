import { expect, test } from 'vitest';
import { Group, Scene, Vector3 } from 'three/webgpu';
import type { FrontierContext } from '../src/frontier/types';
import { shaftGrip } from '../src/frontier/world/handcart';
import { prisonTraffic } from '../src/frontier/world/prisonTraffic';
import { actor, wagonGrip } from '../src/frontier/world/seizure';

test('service driver holds both grips while pulling, braking and settling at the arch', () => {
  const scene = new Scene();
  const group = new Group();
  scene.add(group);
  const ctx = {
    scene,
    time: 0,
    terrain: { heightAt: () => 0 },
    commander: { position: new Vector3() },
  } as unknown as FrontierContext;
  const cast: ReturnType<typeof actor>[] = [];
  const heads: Group[] = [];
  const draw = prisonTraffic(
    ctx,
    group,
    (...args) => {
      const pivot = new Group();
      pivot.position.y = 1.5;
      heads.push(pivot);
      args[5] = pivot;
      const person = actor(...args);
      cast.push(person);
      return person;
    },
    wagonGrip,
  );
  const wagon = group.getObjectByName('ServicePrisonWagon')!;
  const captive = group.getObjectByName('ServicePrisonerSeated')!;
  const palm = new Vector3();
  const start = new Vector3();
  const stop = new Vector3();
  const [, escort, seated, walking] = heads;
  let drift = 0;
  for (let i = 0; i <= 600; i++) {
    draw(i / 60, false);
    group.updateMatrixWorld(true);
    if (!i) start.copy(wagon.position);
    if (i === 540) stop.copy(wagon.position);
    if (i === 468) {
      // The guard has started his call. The captive still watches the cart.
      expect(escort.rotation.x).toBeLessThan(-0.06);
      expect(walking.rotation.x).toBeGreaterThan(0.1);
    }
    if (i === 519) {
      // At the arch, the one on foot looks up, the seated one ducks.
      expect(walking.rotation.x).toBeLessThan(-0.16);
      expect(seated.rotation.x).toBeGreaterThan(0.23);
    }
    for (const side of [-1, 1]) {
      const hand = side < 0 ? cast[0].otherHand : cast[0].hand;
      wagon.worldToLocal(hand.localToWorld(palm.set(0, -0.625, 0.084)));
      drift = Math.max(
        drift,
        Math.hypot(palm.x - side * shaftGrip.x, palm.y - shaftGrip.y, palm.z - shaftGrip.z),
      );
    }
  }
  expect(drift).toBeLessThan(0.04);
  expect(stop.distanceTo(start)).toBeCloseTo(Math.hypot(9.4, 0.36), 5);
  expect(wagon.position.distanceTo(stop)).toBeLessThan(0.0001);
  expect(captive.parent).toBe(wagon);
  expect(captive.position.toArray()).toEqual([0, -0.07, 0.16]);
});
