import { expect, test } from 'vitest';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import { contestedTurn } from '../src/frontier/flow/kitchenTurn';
import { stageHeight } from '../src/frontier/world/harbor-stage';
import { arrestShot, harborFlight, kitchenShot, storyTime } from '../src/frontier/flow/harbor';
import { canReadKitchenCopy, claspCue, copyCue, loafCue } from '../src/frontier/flow/kitchenCopy';
import type { FrontierContext } from '../src/frontier/types';
import { seizure } from '../src/frontier/world/seizure';

test.each([16 / 10, 19 / 9, 9 / 16])('kitchen contacts stay in frame at aspect %f', (aspect) => {
  const scene = new Scene();
  const kitchen = new Group();
  kitchen.name = 'HelenaKitchen';
  scene.add(kitchen);
  const camera = new PerspectiveCamera(49, aspect, 0.1, 500);
  camera.rotation.order = 'YXZ';
  const position = new Vector3(-256.3, 0, 2.05);
  const cast = seizure({
    sim: { year: { tick: 0, household: { day: { stage: 'choice', began: 0 } } }, alpha: 0 },
    scene,
    terrain: { heightAt: () => 0 },
    camera,
    commander: { position },
  } as unknown as FrontierContext);
  const key = scene.getObjectByName('MarcusPayKey')!;
  for (const [kind, second] of [
    ['loaf', loafCue],
    ['clasp', claspCue],
    ['key', 18],
    ['copy', copyCue],
  ] as const) {
    const t = storyTime(second);
    cast.draw(t);
    if (kind === 'copy') arrestShot(camera, t, 0, position, 0, cast.marcusPosition);
    else kitchenShot(camera, t, 0);
    camera.updateMatrixWorld();
    expect(key.visible).toBe(kind === 'key');
    const point =
      kind === 'key' ? key.getWorldPosition(new Vector3()) : cast.introContact(kind, new Vector3());
    if (kind === 'copy')
      expect(canReadKitchenCopy(point.x - position.x, point.z - position.z)).toBe(true);
    point.project(camera);
    expect(Math.abs(point.x), kind).toBeLessThan(0.89);
    expect(Math.abs(point.y), kind).toBeLessThan(0.8);
    expect(Math.abs(point.z), kind).toBeLessThan(1);
  }
});

test('the quay and the kitchen share one grounded flour cart', () => {
  const scene = new Scene();
  const camera = new PerspectiveCamera(49, 16 / 10, 0.1, 500);
  const turn = contestedTurn(
    {
      sim: { year: { household: { day: { stage: 'choice' } } } },
      scene,
      camera,
      terrain: { heightAt: () => 0.7 },
    } as unknown as FrontierContext,
    scene,
    true,
  );
  const cart = turn.body;
  turn.update(1.25, 1 / 60);
  kitchenShot(camera, storyTime(1.25), 0.7);
  harborFlight(camera, 1.25);
  camera.updateMatrixWorld();
  expect(scene.getObjectByName('HarborBerth')).toBeDefined();
  expect(cart.position.y).toBeCloseTo(stageHeight(cart.position.x, cart.position.z) + 0.5);
  const axle = cart.position.clone().project(camera);
  expect(Math.abs(axle.x)).toBeLessThan(0.9);
  expect(Math.abs(axle.y)).toBeLessThan(0.9);
  expect(Math.abs(axle.z)).toBeLessThan(1);
  turn.update(8, 1 / 60);
  turn.restore();
  expect(scene.getObjectByName('HarborBerth')).toBeUndefined();
  expect(scene.getObjectByName('KitchenHandcart')).toBe(cart);
  expect(cart.visible).toBe(true);
  expect(cart.position.y).toBeCloseTo(1.2);
  expect(cart.position.x).toBeCloseTo(-260.55);
  expect(turn.live).toBe(false);
});
