import { Group, Mesh, Vector3, type Object3D } from 'three/webgpu';
import { expect, it } from 'vitest';
import type { FrontierContext } from '../src/frontier/types';
import { actor } from '../src/frontier/world/seizure';
import { porters, splitCart } from '../src/frontier/world/split-cart';
import type { Split } from '../src/sim/split-shipment';

function fixture(heightAt = (_x: number, _z: number) => 0) {
  const ctx = { terrain: { heightAt } } as unknown as FrontierContext;
  const stage = new Group(),
    pack = new Group();
  const porter = actor(0, 0, false, false, 'parent');
  stage.add(pack, porter.root);
  porters.set(ctx, porter);
  const draw = splitCart(ctx, stage, pack, actor(0, 0, true));
  const b: Split = {
    rack: { x: -233.367, z: 17.95 },
    distance: 0,
    lift: 0,
    phase: 'loading',
    lane: 'road',
    withdraw: true,
    seen: false,
    diverted: false,
  };
  function frame(t: number) {
    pack.position.set(b.rack.x, 1.23, 15.74);
    pack.quaternion.identity();
    draw(b, t, 1 / 60);
  }
  return { porter, pack, b, frame, draw, cart: stage.getObjectByName('PorterHandcart')! };
}

function gap(hand: Object3D, item: Object3D, side: number, carrying: boolean) {
  const grip = carrying ? new Vector3(side * 0.26, 0, 0) : new Vector3(side * 0.29, 0.86, -1.02);
  return hand.localToWorld(new Vector3(0, -0.319, 0.084)).distanceTo(item.localToWorld(grip));
}

it('keeps both palms on the case from pickup to deck contact', () => {
  const { frame, pack, b, porter, cart } = fixture();
  const last = new Vector3();
  let worst = 0,
    step = 0;
  for (let i = 0; i <= 132; i++) {
    b.lift = i / 60;
    frame(b.lift);
    if (i) step = Math.max(step, last.distanceTo(pack.position));
    last.copy(pack.position);
    if (i >= 32 && i <= 107) {
      const d = Math.max(gap(porter.hand, pack, 1, true), gap(porter.otherHand, pack, -1, true));
      worst = Math.max(worst, d);
    }
  }
  expect(worst).toBeLessThan(0.025);
  expect(step).toBeLessThan(0.18);
  expect(cart.worldToLocal(last).distanceTo(new Vector3(0, 0.725, 0))).toBeLessThan(0.001);
});

it('keeps both hands on the handles through a turn and recall', () => {
  const { frame, b, porter, cart } = fixture();
  b.phase = 'moving';
  b.lift = 2.2;
  let worst = 0;
  for (let i = 0; i <= 600; i++) {
    if (i > 300) b.phase = 'retreat';
    b.distance = (Math.min(i, 600 - i) * 4.15) / 60;
    frame(i / 60);
    const d = Math.max(gap(porter.hand, cart, 1, false), gap(porter.otherHand, cart, -1, false));
    worst = Math.max(worst, d);
  }
  expect(worst).toBeLessThan(0.025);
});

it('rolls both rims along the cross-slope and retraces a bend on recall', () => {
  const ground = (_x: number, z: number) => 0.1 * (z - 18);
  const { frame, b, cart } = fixture(ground);
  b.lift = 2.2;
  b.phase = 'moving';
  const wheels = cart.children.filter(
    (part): part is Mesh => part instanceof Mesh && part.position.x !== 0,
  );
  expect(wheels).toHaveLength(2);
  for (const mesh of cart.children) {
    expect(mesh.castShadow && mesh.receiveShadow).toBe(true);
  }
  const poses: number[][] = [];
  const p = new Vector3();
  let error = 0;
  for (let i = 0; i <= 120; i++) {
    if (i > 60) b.phase = 'retreat';
    b.distance = 10 + Math.min(i, 120 - i) / 20;
    frame(i / 60);
    cart.updateMatrixWorld();
    const pose = [cart.rotation.y, ...wheels.map((w) => w.rotation.x)];
    if (i <= 60) poses.push(pose);
    else expect(pose).toEqual(poses[120 - i]);
    for (const wheel of wheels) {
      const points = wheel.geometry.getAttribute('position');
      let clearance = Infinity;
      for (let k = 0; k < points.count; k++) {
        p.fromBufferAttribute(points, k).applyMatrix4(wheel.matrixWorld);
        clearance = Math.min(clearance, p.y - ground(p.x, p.z));
      }
      error = Math.max(error, Math.abs(clearance));
    }
  }
  expect(error).toBeLessThan(0.009);
});

it('returns both boots to the warehouse pose after cancellation', () => {
  const { porter, b, frame, draw } = fixture();
  for (let i = 0; i <= 50; i++) {
    b.lift = i / 60;
    frame(b.lift);
  }
  porter.pose(1, false);
  draw(undefined, 1, 1 / 60);
  for (const name of ['LeftBoot', 'RightBoot']) {
    const foot = porter.root.getObjectByName(name)!;
    expect(foot.rotation.y).toBeCloseTo(0);
    expect(foot.rotation.z).toBeCloseTo(0);
  }
});
