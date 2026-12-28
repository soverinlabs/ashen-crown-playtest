import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { newPayroll, payrollYard, startBooking } from '../src/sim/payroll';
import { payrollScene } from '../src/frontier/world/payroll';
import { rider } from '../src/frontier/ride/actor';
import { loadout } from '../src/frontier/ride/gear';
import { transfer } from '../src/frontier/ride/transfer';
import { expect, test, vi } from 'vitest';
import {
  Box3,
  Group,
  Line3,
  Matrix4,
  Mesh,
  SkinnedMesh,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector3,
} from 'three/webgpu';
import type { FrontierContext } from '../src/frontier/types';
import { introHeading, seizure } from '../src/frontier/world/seizure';
import * as faces from '../src/frontier/world/faces';
import { slipGrip } from '../src/frontier/flow/guardPledge';
import { kitchenShot } from '../src/frontier/flow/harbor';

function street(player?: Group) {
  const scene = new Scene();
  const kitchen = new Group();
  kitchen.name = 'HelenaKitchen';
  const target = new Group();
  target.position.set(-255.68, 1.26, 2.22);
  const rider = Object.assign(new Group(), {
    name: 'char1',
    skeleton: { getBoneByName: (name: string) => (name === 'RightHand' ? target : undefined) },
  });
  scene.add(kitchen, player ?? rider);
  const sim = { year: { tick: 0, household: { day: { stage: 'choice', began: 0 } } }, alpha: 0 };
  const cast = seizure({
    sim,
    scene,
    terrain: { heightAt: () => 0 },
    camera: new PerspectiveCamera(),
    commander: { position: new Vector3(-256.3, 0, 2.05) },
  } as unknown as FrontierContext);
  function draw(t: number) {
    sim.year.tick = Math.floor(t);
    sim.alpha = t % 1;
    cast.draw(t);
  }
  function arm(name: string) {
    return scene.getObjectByName(name + 'Forearm') as Mesh;
  }
  return { draw, arm, target: target.position, scene, introduction: cast.introduction };
}
const palm = (arm: Mesh) => arm.localToWorld(new Vector3(0, -0.32, 0.084));

test('a kitchen close-up after street warm-up keeps the back of Veyra’s head in front of the lens', () => {
  const camera = new PerspectiveCamera(49, 16 / 9, 0.75, 3000);
  for (let frame = 180; frame <= 540; frame++) {
    kitchenShot(camera, frame / 60, 0);
    camera.updateMatrixWorld();
    // Leave room for the full head, even when the shoulder enters from the edge.
    const head = new Vector3(-256.3, 1.56, 2.05).applyMatrix4(camera.matrixWorldInverse);
    expect(-head.z - camera.near).toBeGreaterThan(0.26);
  }
});

test('Helena draws the loaf in and looks at Marcus during her warning', () => {
  const head = new Group();
  const marcus = new Group();
  head.position.y = marcus.position.y = 1.48;
  const cast = vi.spyOn(faces, 'streetFaces').mockReturnValueOnce({ helena: head, marcus });
  const { draw, scene } = street();
  cast.mockRestore();
  const loaf = scene.getObjectByName('HelenaWarmLoaf')!;
  const helena = scene.getObjectByName('Helena')!;
  const angle = () => {
    const eyes = head.localToWorld(new Vector3(0, 0.156, 0.11));
    const to = marcus.localToWorld(new Vector3(0, 0.156, 0.11)).sub(eyes);
    return head.getWorldDirection(new Vector3()).setY(0).angleTo(to.setY(0));
  };
  const reach = () => helena.worldToLocal(loaf.getWorldPosition(new Vector3())).z;
  draw(4.4);
  const offer = reach();
  draw(5.1);
  expect(angle()).toBeGreaterThan(0.7);
  draw(5.9);
  expect(angle()).toBeLessThan(0.23);
  expect(offer - reach()).toBeGreaterThan(0.08);
  draw(6.9);
  expect(angle()).toBeGreaterThan(0.7);
  draw(7.9);
  expect(reach()).toBeGreaterThan(0.48);
});

test('Helena meets Veyra’s gaze during the offer and keeps the loaf in frame until set-down', () => {
  const head = new Group();
  head.position.y = 1.48;
  const cast = vi.spyOn(faces, 'streetFaces').mockReturnValueOnce({ helena: head });
  const { draw, scene, target } = street();
  cast.mockRestore();
  const bread = scene.getObjectByName('HelenaWarmLoaf') as Mesh;
  bread.geometry.computeBoundingBox();
  const { min, max } = bread.geometry.boundingBox!;
  const cameras = [16 / 9, 4 / 3, 1, 9 / 16, 0.46].map(
    (aspect) => new PerspectiveCamera(49, aspect),
  );
  const visible = (p: Vector3) =>
    Math.max(Math.abs(p.x), Math.abs(p.y)) < 0.96 && p.z < 1 && p.z > -1;
  for (let frame = 60; frame <= 270; frame++) {
    const t = frame / 20;
    draw(t);
    if (t >= 4.1 && t <= 7.1) expect(Math.abs(head.rotation.x)).toBeLessThan(0.05);
    if (t === 3 || t === 8.2) expect(head.rotation.x).toBeGreaterThan(0.3);
    for (const camera of cameras) {
      const previous = camera.position.clone();
      kitchenShot(camera, t, 0);
      camera.updateMatrixWorld();
      if (t > 3) expect(previous.distanceTo(camera.position)).toBeLessThan(0.4);
      if (t >= 11.7 && t <= 13.1) expect(visible(target.clone().project(camera))).toBe(true);
      if (t > 9.5) continue;
      const eyes = head.localToWorld(new Vector3(0, 0.156, 0.11)).project(camera);
      expect(visible(eyes)).toBe(true);
      if (t >= 5.5 && t <= 7.1) {
        const chin = head.localToWorld(new Vector3(0, 0.028, 0.104)).project(camera);
        // Leave at least 38 pixels between eyes and chin in a 720p capture.
        expect((eyes.y - chin.y) * 360).toBeGreaterThan(38);
      }
      for (const x of [min.x, max.x])
        for (const y of [min.y, max.y])
          for (const z of [min.z, max.z])
            expect(visible(bread.localToWorld(new Vector3(x, y, z)).project(camera))).toBe(true);
    }
  }
});

test('Marcus’s trousers stay inside his tunic as he turns, stops and is detained', () => {
  const { draw, arm } = street();
  const tunic = arm('MarcusRight').parent!.parent! as Mesh;
  const root = tunic.parent!;
  const thighs = ['LeftBoot', 'RightBoot'].map(
    (name) => root.getObjectByName(name)!.parent!.parent! as Mesh,
  );
  const edge = new Raycaster();
  const start = new Vector3(),
    end = new Vector3();
  // Advance the real approach in order. Jumping straight to the turn resets the stride.
  const poses = new Set([549, 578, 600, 759, 2346, 2442, 2530]);
  for (let frame = 0; frame <= 2530; frame++) {
    draw(frame / 60);
    if (!poses.has(frame)) continue;
    root.updateMatrixWorld(true);
    for (const thigh of thighs) {
      const indices = thigh.geometry.index!;
      // Cast along the trouser triangle edges to catch holes between the pleats.
      for (let i = 0; i < indices.count; i++) {
        thigh.getVertexPosition(indices.getX(i), start).applyMatrix4(thigh.matrixWorld);
        const next = i % 3 === 2 ? i - 2 : i + 1;
        thigh.getVertexPosition(indices.getX(next), end).applyMatrix4(thigh.matrixWorld);
        edge.far = start.distanceTo(end);
        edge.set(start, end.sub(start).normalize());
        if (edge.intersectObject(tunic, false).length)
          throw new Error(`Trouser through tunic at frame ${frame}`);
      }
    }
  }
});

test('Marcus shifts his weight and relaxes his free wrist while holding Veyra’s hand', () => {
  const { draw, arm, target } = street();
  const left = arm('MarcusLeft'),
    right = arm('MarcusRight');
  // The rig exposes the wrist. Marcus catches the far side of the palm.
  const contact = target.clone().add(new Vector3(0.012, 0.016, 0.04));
  for (let frame = 700; frame <= 790; frame++) {
    draw(frame / 60);
    expect(palm(right).distanceTo(contact)).toBeLessThan(0.01);
    expect(right.morphTargetInfluences![0]).toBeLessThan(0);
    expect(right.morphTargetInfluences![1]).toBeGreaterThan(0.25);
    if (frame >= 715 && frame < 780) expect(right.morphTargetInfluences![1]).toBe(1);
  }
  const greeting = palm(left);
  expect(left.morphTargetInfluences![0]).toBeGreaterThan(0.4);
  draw(13.4);
  expect(right.morphTargetInfluences![1]).toBe(0);
  draw(15.2);
  expect(right.morphTargetInfluences).toEqual([0, 0]);
  expect(greeting.distanceTo(palm(left))).toBeGreaterThan(0.1);
  expect(left.morphTargetInfluences![0]).toBe(0);
});
test('Helena reacts to the flag before Marcus and both release their gestures', () => {
  const { draw, arm } = street();
  const helena = arm('HelenaRight'),
    marcus = arm('MarcusRight');
  draw(17);
  expect(palm(helena).y).toBeGreaterThan(1.15);
  expect(palm(marcus).y).toBeLessThan(0.8);
  draw(20.5);
  expect(palm(helena).y).toBeLessThan(0.9);
  expect(marcus.morphTargetInfluences![0]).toBeGreaterThan(0.5);
  draw(45);
  for (const wrist of [helena, marcus]) expect(wrist.morphTargetInfluences![0]).toBe(0);
});

test('the flag descends intact on its cords outside the bakery awning', () => {
  const { draw, scene } = street();
  const hoist = scene.getObjectByName('KitchenFlagHoist')!;
  const flag = scene.getObjectByName('KitchenFlag')!;
  const cords = scene.getObjectByName('KitchenFlagCords')!;
  const anchor = hoist.position.clone();
  const bounds = new Box3();
  let height = Infinity;
  for (let frame = 300; frame < 400; frame++) {
    draw(frame / 20);
    expect(hoist.position.equals(anchor)).toBe(true);
    expect(flag.visible && cords.visible).toBe(true);
    const bar = flag.getWorldPosition(new Vector3());
    expect(bar.y).toBeLessThanOrEqual(height);
    height = bar.y;
    expect(cords.localToWorld(new Vector3(0, -1, 0)).distanceTo(bar)).toBeLessThan(0.001);
    bounds.setFromObject(flag);
    expect(bounds.max.z).toBeLessThan(4.21);
    expect(bounds.min.y).toBeGreaterThan(2.1);
    expect(bounds.max.y - bounds.min.y).toBeGreaterThan(2.1);
  }
  expect(anchor.y - height).toBeGreaterThan(1.2);
  draw(23);
  expect(flag.visible || cords.visible).toBe(false);
});

test('after lowering the flag both rigid arms park along the eave and reset on replay', () => {
  const { draw, scene } = street();
  const arms = ['KitchenFlagLeftArm', 'KitchenFlagRightArm'].map((name) =>
    scene.getObjectByName(name)!,
  );
  const tip = (arm: (typeof arms)[number]) => arm.localToWorld(new Vector3(0, 0, -1));
  draw(19.99);
  const out = arms.map(tip);
  for (const point of out) expect(point.z).toBeCloseTo(3.96);
  draw(21.4);
  for (const arm of arms) {
    expect(tip(arm).z).toBeGreaterThan(4.1);
    expect(tip(arm).z).toBeLessThan(4.7);
    expect(tip(arm).distanceTo(arm.getWorldPosition(new Vector3()))).toBeCloseTo(1);
  }
  draw(44);
  expect(tip(arms[0]).x).toBeLessThan(-260.8);
  expect(tip(arms[1]).x).toBeGreaterThan(-258.2);
  for (const arm of arms) expect(tip(arm).z).toBeCloseTo(4.96);
  draw(15.5);
  expect(arms.map(tip)).toEqual(out);
});

test('the officer lifts the brush between cuts and clears the counter on retreat', () => {
  const { scene, draw } = street();
  const officer = scene.getObjectByName('Officer')!;
  const brush = scene.getObjectByName('MarkingBrush') as Mesh;
  const p = brush.geometry.attributes.position;
  const rim: Vector3[] = [];
  for (let i = 0; i < p.count; i++)
    if (p.getY(i) < -0.606) rim.push(new Vector3().fromBufferAttribute(p, i));
  expect(rim.length).toBeGreaterThan(2);
  const tip = new Vector3();
  for (let frame = 30 * 30; frame <= 43 * 30; frame++) {
    const t = frame / 30;
    draw(t);
    const { x, z } = officer.position;
    expect(Math.hypot(Math.max(x + 257.5, 0), Math.max(4.86 - z, 0))).toBeGreaterThan(0.37);
    if (t < 32.4 || t > 35.55) {
      expect(brush.quaternion.w).toBeCloseTo(1);
      continue;
    }
    brush.updateWorldMatrix(true, false);
    const depth = Math.max(...rim.map((v) => tip.copy(v).applyMatrix4(brush.matrixWorld).z));
    expect(depth).toBeLessThan(6.076);
    if (t >= 34.14 && t <= 34.24) expect(depth).toBeLessThan(5.995);
    const second = t >= 34.46;
    const phase = (t - (second ? 34.46 : 33.25)) / 0.67;
    if (phase < 0 || phase > 1) continue;
    const paint = phase * phase * (3 - 2 * phase);
    tip.set(0, -0.607, 0.083).applyMatrix4(brush.matrixWorld);
    expect(tip.x).toBeCloseTo(-257 + (second ? 1 - paint : paint) * 0.92);
    expect(tip.y).toBeCloseTo(1.88 - paint * 1.24);
    expect(Math.abs(depth - (second ? 6.057 : 6.067))).toBeLessThan(0.009);
  }
});

test('Veyra and Marcus track the officer through the street before the arrest', () => {
  const head = new Group();
  head.position.y = 1.48;
  const cast = vi.spyOn(faces, 'streetFaces').mockReturnValueOnce({ marcus: head });
  const { draw, arm, scene } = street();
  cast.mockRestore();
  const captain = scene.getObjectByName('Officer')!;
  const marcus = scene.getObjectByName('Marcus')!;
  const eyes = new Vector3();
  const target = new Vector3();
  draw(23);
  const rest = palm(arm('MarcusLeft')).y;
  for (let frame = 480; frame <= 660; frame++) {
    const t = frame / 20;
    draw(t);
    const { x, z } = captain.position;
    expect(Math.abs(introHeading(t) - Math.atan2(x + 256.3, z - 2.05))).toBeLessThan(0.31);
    target.subVectors(captain.position, marcus.position).setY(0).normalize();
    head.getWorldDirection(eyes).setY(0).normalize();
    expect(eyes.dot(target)).toBeGreaterThan(0.92);
    if (t === 25) expect(palm(arm('MarcusLeft')).y).toBeGreaterThan(rest + 0.2);
  }
  expect(marcus.rotation.y).toBeCloseTo(-0.49);
  expect(introHeading(12)).toBeCloseTo(1.57);
  expect(introHeading(45)).toBeCloseTo(1.57);
});

async function kitchenRider() {
  // Use the shipped skeleton and vertex weights without decoding textures in Node.
  const buffer = readFileSync('public/ride/veyra.glb');
  const length = buffer.readUInt32LE(12);
  const gltf = JSON.parse(buffer.toString('utf8', 20, 20 + length));
  gltf.materials = gltf.materials.map(() => ({}));
  buffer.write(JSON.stringify(gltf).padEnd(length), 20, length);
  const model = await new GLTFLoader().parseAsync(
    buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
    '',
  );
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(model);
  const root = new Group();
  root.position.set(-256.3, 0, 2.05);
  root.rotation.y = 1.57;
  const pose = await rider(root).finally(() => loader.mockRestore());
  const mesh = root.getObjectByName('char1') as SkinnedMesh;
  return { root, mesh, pose, ...street(root) };
}

test('Veyra takes the guard’s wax or cord and releases without changing her walk pose', async () => {
  const { root, mesh, pose } = await kitchenRider();
  // Recorded intake approach, with the slip unfolded, drawn toward records and returned.
  root.position.set(-191.654, 0, -147.559);
  root.rotation.y = 2.287;
  pose(
    1 / 60,
    0,
    0,
    0,
    1,
    0,
    2,
    transfer(0),
    1,
    'cut',
    0,
    loadout(),
    0,
    0,
    0,
    false,
    0,
    undefined,
    0,
    false,
    false,
  );
  const grip = slipGrip(mesh)!;
  const hand = mesh.skeleton.getBoneByName('RightHand')!;
  const palm = () => hand.localToWorld(new Vector3(0, 8, 0));
  const idle = palm();
  const point = (x: number, y: number, z: number) => new Vector3(x, y, z).add(root.position);
  const top = point(0.572, 1.281, 0.374);
  for (const [wax, knot] of [
    [point(0.59, 0.932, 0.429), top],
    [point(0.28, 1.023, 0.41), point(0.574, 1.307, 0.362)],
  ]) {
    grip.pull(wax, knot, 1);
    expect(palm().distanceTo(wax)).toBeLessThan(0.005);
  }
  const cord = new Line3(point(0.799, 0.94, 0.41), top);
  grip.pull(cord.start, cord.end, 1);
  expect(palm().distanceTo(cord.closestPointToPoint(palm(), true, new Vector3()))).toBeLessThan(
    0.005,
  );
  expect(palm().distanceTo(cord.start)).toBeGreaterThan(0.05);
  grip.restore();
  expect(palm().distanceTo(idle)).toBeLessThan(1e-6);
  grip.pull(point(3, 1, 0), point(3, 1.3, 0), 1);
  expect(palm().distanceTo(idle)).toBeLessThan(1e-6);
});

test('the clerk and Veyra share the case handle through the take stroke and claim', async () => {
  const { root, mesh, pose } = await kitchenRider();
  const scene = new Scene();
  scene.add(root);
  const s = newPayroll('trade', 4, undefined, false, 'guard');
  startBooking(s, 0);
  const { intakeDesk } = payrollYard(s);
  const position = root.position.set(intakeDesk.x + 0.24, 0, intakeDesk.z + 1.45);
  const ctx = {
    scene,
    time: 1,
    commander: { position, heading: 0, mounted: false },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext;
  const draw = payrollScene(ctx);
  const hand = mesh.skeleton.getBoneByName('RightHand')!;
  for (let i = 0; i < 55; i++) {
    ctx.time += 1 / 60;
    if (i === 1) draw.hands.stroke = { work: 'take', lot: -1, amount: 1 };
    if (i === 26) {
      draw.hands.stroke = undefined;
      s.caseOwner = 'player';
    }
    draw(s, 1 / 60);
    root.rotation.y = 0;
    pose(
      1 / 60,
      0,
      0,
      0,
      1,
      0,
      ctx.time,
      transfer(0),
      1,
      'cut',
      0,
      loadout(),
      0,
      0,
      0,
      false,
      0,
      ctx.handling?.action,
      ctx.time - (ctx.handling?.start ?? 0),
      false,
      false,
    );
    draw.syncPurse();
    if (i < 20) continue;
    const box = scene.getObjectByName(i < 26 ? 'SignedOrders' : 'RecoveredCase')!;
    const palm = box.worldToLocal(hand.localToWorld(new Vector3(0, 8, 0)));
    expect(Math.hypot(palm.x, palm.y)).toBeLessThan(0.005);
    expect(Math.abs(palm.z)).toBeLessThan(0.09);
    if (i < 26) {
      const clerk = scene.getObjectByName('ClerkCaseArm')!;
      const other = box.worldToLocal(clerk.localToWorld(new Vector3(0, -0.319, 0.084)));
      expect(other.length()).toBeLessThan(0.005);
      expect(other.distanceTo(palm)).toBeGreaterThan(0.05);
    }
  }
});

test('Veyra reaches the loaf in frame and lets go when the gesture reverses', async () => {
  const { root, mesh, pose, introduction, draw, scene } = await kitchenRider();
  const loaf = scene.getObjectByName('HelenaWarmLoaf') as Mesh;
  const hand = mesh.skeleton.getBoneByName('RightHand')!;
  const right = mesh.skeleton.bones.indexOf(hand);
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  const ray = new Raycaster();
  const point = new Vector3(),
    center = new Vector3();
  for (const progress of [0, 0.5, 1, 0]) {
    const t = 6.18 + progress * 0.72;
    root.rotation.y = introHeading(t);
    pose(
      1 / 20,
      0,
      0,
      0,
      1,
      0,
      t,
      transfer(0),
      1,
      'cut',
      0,
      loadout(),
      0,
      0,
      0,
      false,
      0,
      'deliver',
      (t - 3) * 0.175,
      false,
      false,
    );
    introduction.loaf = progress;
    draw(t);
    root.updateMatrixWorld(true);
    loaf.getWorldPosition(center);
    for (const aspect of [16 / 9, 1, 9 / 16, 0.46]) {
      const camera = new PerspectiveCamera(49, aspect);
      kitchenShot(camera, t, 0);
      camera.updateMatrixWorld();
      for (const obj of [loaf, hand, mesh.skeleton.getBoneByName('Head')!]) {
        const p = obj.getWorldPosition(point).project(camera);
        expect(Math.abs(p.x)).toBeLessThan(0.95);
        expect(Math.abs(p.y)).toBeLessThan(0.48);
      }
    }
    let gap = Infinity;
    for (let i = 0; i < skinIndex.count; i++) {
      if (skinIndex.getX(i) !== right || skinWeight.getX(i) <= 0.6) continue;
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
      ray.ray.origin.copy(point);
      ray.ray.direction.subVectors(center, point).normalize();
      gap = Math.min(gap, ray.intersectObject(loaf, false)[0]?.distance ?? Infinity);
    }
    if (progress === 1) expect(gap).toBeLessThan(0.01);
    if (progress === 0) expect(gap).toBeGreaterThan(0.1);
  }
});

test('Veyra keeps her free hand low and the skinned palm in contact during the clasp', async () => {
  const { root, mesh, pose, draw, arm } = await kitchenRider();
  const wrist = mesh.skeleton.getBoneByName('LeftHand')!;
  const right = mesh.skeleton.bones.findIndex((b) => b.name === 'RightHand');
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  const cup = mesh.skeleton.getBoneByName('RightKnuckle')!;
  const digits = mesh.skeleton.getBoneByName('RightDigits')!;
  const points: number[] = [];
  const tips: number[] = [];
  const finger = mesh.skeleton.bones.indexOf(digits);
  for (let i = 0; i < skinIndex.count; i++) {
    if (skinIndex.getX(i) === right && skinWeight.getX(i) > 0.6) points.push(i);
    if (skinIndex.getZ(i) === finger && skinWeight.getZ(i) > 0.6) tips.push(i);
  }
  expect(tips.length).toBeGreaterThan(0);
  const rest = new Vector3(),
    point = new Vector3();
  for (let frame = 0; frame <= 180; frame += 3) {
    const age = frame / 60;
    pose(
      1 / 20,
      0,
      0,
      0,
      1,
      0,
      age + 11,
      transfer(0),
      1,
      'cut',
      0,
      loadout(),
      0,
      0,
      0,
      false,
      0,
      'clasp',
      age,
      false,
      false,
    );
    draw(11 + age);
    if (!frame) wrist.getWorldPosition(rest);
    expect(wrist.getWorldPosition(point).distanceTo(rest)).toBeLessThan(0.06);
    // Curl only after contact. Both joints must be neutral by withdrawal.
    if (age >= 1 && age <= 1.5) {
      expect(cup.quaternion.w).toBeLessThan(0.998);
      expect(digits.quaternion.w).toBeLessThan(0.98);
    } else if (age <= 0.6 || age >= 2.2) {
      expect(cup.quaternion.w).toBeCloseTo(1, 6);
      expect(digits.quaternion.w).toBeCloseTo(1, 6);
    }
    if (age < 0.66 || age > 2.18) continue;
    root.updateMatrixWorld(true);
    const contact = palm(arm('MarcusRight'));
    let gap = Infinity;
    for (const i of points) {
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
      gap = Math.min(gap, point.distanceTo(contact));
    }
    expect(gap).toBeLessThan(0.02);
    if (age >= 1.1 && age <= 1.6) {
      // Both hands must read in silhouette. Marcus curls above Veyra's fingers.
      const other = arm('MarcusRight');
      const local = other.geometry.attributes.position;
      let high = -Infinity;
      let low = -Infinity;
      for (let i = 0; i < local.count; i++)
        if (local.getY(i) < -0.33)
          high = Math.max(
            high,
            other.getVertexPosition(i, point).applyMatrix4(other.matrixWorld).y,
          );
      for (const i of tips)
        low = Math.max(low, mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).y);
      expect(high - low).toBeGreaterThan(0.016);
    }
  }
});

test('Helena supports the loaf between her palms and releases her thumbs at the counter', () => {
  const { draw, arm } = street();
  const hands = [arm('HelenaLeft'), arm('HelenaRight')];
  for (const t of [3, 5, 7, 8.9]) {
    draw(t);
    const a = palm(hands[0]);
    const b = palm(hands[1]);
    expect(a.distanceTo(b)).toBeGreaterThan(0.41);
    expect(a.distanceTo(b)).toBeLessThan(0.45);
    for (const hand of hands) {
      const mesh = hand.geometry.attributes.position;
      const v = new Vector3();
      let thumb = -Infinity;
      for (let j = 0; j < mesh.count; j++) {
        hand.getVertexPosition(j, v);
        if (v.z > 0.16) thumb = Math.max(thumb, hand.localToWorld(v).y);
      }
      expect(thumb - a.y).toBeGreaterThan(0.07);
      expect(thumb - a.y).toBeLessThan(0.14);
    }
  }
  draw(9.5);
  for (const hand of hands) expect(hand.morphTargetInfluences![1]).toBe(0);
});

test.each([false, true])('Helena wraps all ten pads on the crust, guard visible %s', (seen) => {
  const { draw, arm, scene } = street();
  const loaf = scene.getObjectByName('HelenaWarmLoaf') as Mesh;
  const ray = new Raycaster();
  const point = new Vector3();
  if (seen) {
    const guard = new Group();
    guard.name = 'TurnGuard';
    guard.position.set(-256.86, 0, -6.05);
    scene.add(guard);
    for (let i = 198; i < 246; i++) draw(i / 60);
  }
  for (const t of [4.1, 5.9]) {
    draw(t);
    scene.updateMatrixWorld(true);
    for (const hand of [arm('HelenaLeft'), arm('HelenaRight')]) {
      const toLoaf = new Matrix4().copy(loaf.matrixWorld).invert().multiply(hand.matrixWorld);
      // Seven rings per digit in castPalm. Test the three distal rings
      // against the actual crust from the near side of the loaf.
      let start = hand.geometry.attributes.position.count - 7 * (4 * 8 + 10);
      const tips: Vector3[] = [];
      for (const sides of [8, 8, 8, 8, 10]) {
        const tip = new Vector3();
        let gap = Infinity;
        for (let j = 0; j < sides * 3; j++) {
          hand.getVertexPosition(start + j, point).applyMatrix4(toLoaf);
          if (j < sides) tip.add(point);
          const side = Math.sign(point.x);
          ray.ray.origin.set(0.4 * side, point.y, point.z);
          ray.ray.direction.set(-side, 0, 0);
          ray.ray.applyMatrix4(loaf.matrixWorld);
          const hit = ray.intersectObject(loaf, false)[0];
          if (hit) gap = Math.min(gap, side * (point.x - loaf.worldToLocal(hit.point).x));
        }
        expect(gap).toBeGreaterThan(-0.0035);
        expect(gap).toBeLessThan(0.0035);
        tips.push(tip.divideScalar(sides));
        start += 7 * sides;
      }
      const [little, ring, middle, index, thumb] = tips;
      // The outer digits support the bottom quarter. All four fingertips
      // stay under the centre while the thumb opposes them above it.
      expect(little.y).toBeLessThan(-0.08);
      expect(ring.y).toBeLessThan(-0.075);
      expect(Math.max(middle.y, index.y)).toBeLessThan(-0.02);
      expect(thumb.y).toBeGreaterThan(0.028);
      expect(little.z - ring.z).toBeGreaterThan(0.02);
      expect(index.y - middle.y).toBeGreaterThan(ring.y - little.y);
    }
  }
});

test('Helena seats the loaf before opening her grip and clears the counter on withdrawal', () => {
  const { draw, arm, scene } = street();
  const loaf = scene.getObjectByName('HelenaWarmLoaf') as Mesh;
  const table = loaf.parent!.parent!;
  const hands = [arm('HelenaLeft'), arm('HelenaRight')];
  const center = new Vector3();
  const point = new Vector3();
  const previous = new Vector3();
  const toTable = new Matrix4();
  let clearance = Infinity;
  let separation = 0;
  let slide = 0;
  let turn = 0;
  let yaw = 0;
  for (let frame = 510; frame <= 675; frame++) {
    draw(frame / 60);
    scene.updateMatrixWorld(true);
    toTable.copy(table.matrixWorld).invert();
    loaf.getWorldPosition(center).applyMatrix4(toTable);
    if (frame > 510) turn = Math.max(turn, Math.abs(yaw - loaf.rotation.y));
    yaw = loaf.rotation.y;
    if (frame > 546) slide = Math.max(slide, center.distanceTo(previous));
    previous.copy(center);
    for (const hand of hands) {
      let nearest = Infinity;
      for (let j = 0; j < hand.geometry.attributes.position.count; j++) {
        hand.getVertexPosition(j, point).applyMatrix4(hand.matrixWorld).applyMatrix4(toTable);
        nearest = Math.min(nearest, point.distanceTo(center));
        if (Math.abs(point.x) < 0.87 && Math.abs(point.z) < 0.38)
          clearance = Math.min(clearance, point.y - 0.86);
      }
      if (center.y > 0.96) {
        expect(hand.morphTargetInfluences![1]).toBeGreaterThan(0.99);
        separation = Math.max(separation, nearest);
      }
    }
    if (frame >= 546) expect(center.y).toBeCloseTo(0.955, 4);
  }
  expect(clearance).toBeGreaterThan(0.01);
  expect(separation).toBeLessThan(0.2);
  expect(slide).toBeLessThan(0.001);
  expect(turn).toBeLessThan(0.045);
});

test('Helena withdraws before the notice and holds her hand to her chest as Marcus is seized', () => {
  const { draw, arm, scene } = street();
  const helena = scene.getObjectByName('Helena')!;
  const hand = arm('HelenaRight');
  const shoulder = hand.parent!;
  const chest = shoulder.parent!;
  const local = () => helena.worldToLocal(palm(hand));
  draw(35.25);
  const reaching = local();
  const standing = helena.position.clone();
  draw(37.45);
  const paused = local();
  expect(reaching.y - paused.y).toBeGreaterThan(0.12);
  const braced = chest.rotation.x;
  draw(37.83);
  expect(braced - chest.rotation.x).toBeGreaterThan(0.08);
  draw(38.35);
  const caught = chest.worldToLocal(palm(hand));
  expect(Math.abs(caught.x)).toBeLessThan(0.05);
  expect(paused.z - local().z).toBeGreaterThan(0.15);
  draw(39.8);
  expect(chest.worldToLocal(palm(hand)).distanceTo(caught)).toBeLessThan(0.004);
  expect(helena.position.distanceTo(standing)).toBeLessThan(0.001);
  draw(42);
  expect(local().y).toBeLessThan(0.8);
  expect(hand.morphTargetInfluences![0]).toBe(0);
  draw(37.45);
  expect(local().distanceTo(paused)).toBeLessThan(0.001);
});
test('Helena shields the loaf only from a visible guard, then recovers if he leaves', () => {
  function run(mode: 'hidden' | 'near' | 'left' | 'gone' | 'far') {
    const head = new Group();
    head.position.y = 1.48;
    const cast = vi.spyOn(faces, 'streetFaces').mockReturnValueOnce({ helena: head });
    const { draw, scene } = street();
    cast.mockRestore();
    const guard = new Group(),
      verge = new Group();
    guard.name = 'TurnGuard';
    verge.visible = mode !== 'hidden';
    verge.position.set(-256.86, 0, -6.05);
    if (mode === 'left') verge.position.set(-253, 0, 4);
    if (mode === 'far') verge.position.z = -15;
    verge.add(guard);
    scene.add(verge);
    const helena = scene.getObjectByName('Helena')!;
    const bread = scene.getObjectByName('HelenaWarmLoaf')!;
    const look = () => head.getWorldDirection(new Vector3()).setY(0).normalize();
    const load = () => helena.worldToLocal(bread.getWorldPosition(new Vector3()));
    for (let i = 198; i < 240; i++) draw(i / 60);
    const before = look();
    if (mode === 'gone') verge.removeFromParent();
    draw(4);
    expect(look().angleTo(before)).toBeLessThan(0.07);
    for (let i = 241; i <= 249; i++) draw(i / 60);
    const glance = look(),
      loaf = load();
    for (let i = 250; i <= 279; i++) draw(i / 60);
    const returned = load();
    draw(5.9);
    return { glance, loaf, returned, settled: look() };
  }
  const base = run('hidden'),
    near = run('near'),
    left = run('left'),
    gone = run('gone');
  expect(run('far').glance.angleTo(base.glance)).toBeLessThan(0.001);
  expect(base.loaf.z - near.loaf.z).toBeGreaterThan(0.075);
  expect(left.loaf.x - near.loaf.x).toBeGreaterThan(0.045);
  expect(near.glance.angleTo(base.glance)).toBeGreaterThan(0.4);
  expect(near.glance.angleTo(left.glance)).toBeGreaterThan(0.75);
  expect(gone.returned.distanceTo(base.returned)).toBeLessThan(0.005);
  expect(gone.settled.angleTo(base.settled)).toBeLessThan(0.001);
  expect(near.settled.angleTo(base.settled)).toBeLessThan(0.001);
});

test('Marcus draws both wrists back, checks the opening and bends into his escape', () => {
  const scene = new Scene();
  const kitchen = new Group();
  kitchen.name = 'HelenaKitchen';
  scene.add(kitchen);
  const head = new Group();
  head.position.y = 1.48;
  const cast = vi
    .spyOn(faces, 'streetFaces')
    .mockReturnValueOnce({ marcus: head, helena: new Group() });
  const day = {
    stage: 'follow',
    began: 0,
    blockedAt: 8,
    turn: { across: 1.42, yaw: 0.88, travel: 1.8 },
    keyTakenAt: undefined as number | undefined,
    unlockedAt: undefined as number | undefined,
  };
  const sim = { year: { tick: 15, household: { day } }, alpha: 0 };
  const stage = seizure({
    sim,
    scene,
    terrain: { heightAt: () => 0 },
    camera: new PerspectiveCamera(),
    commander: { position: new Vector3(-235.72, 0, -0.48) },
  } as unknown as FrontierContext);
  cast.mockRestore();
  const arm = (side: string) => scene.getObjectByName('Marcus' + side + 'Forearm') as Mesh;
  const left = arm('Left'),
    right = arm('Right');
  const chest = right.parent!.parent!;
  const cart = scene.getObjectByName('PrisonCart')!;
  const link = scene.getObjectByName('MarcusRestraint')!;
  // The key hangs outside the cloak at the blocked road, both from the
  // approach and from alongside the hook. Check before the hand covers it.
  stage.draw(45);
  const escort = scene.getObjectByName('PrisonEscort0')!;
  const key = scene.getObjectByName('GrainRoadKey')!;
  escort.updateWorldMatrix(true, true);
  for (const eye of [new Vector3(0.46, 9.18, -12.11), new Vector3(-3, 2.6, -2.67)]) {
    escort.localToWorld(eye);
    for (const y of [0, -0.09, -0.17, -0.22]) {
      const target = key.localToWorld(new Vector3(0, y, 0));
      const extent = eye.distanceTo(target);
      const ray = new Raycaster(eye, target.sub(eye).normalize(), 0, extent);
      expect(ray.intersectObject(escort, true).every((hit) => hit.object === key)).toBe(true);
    }
  }
  for (let frame = 0; frame <= 162; frame++) {
    sim.year.tick = 15 + Math.floor(frame / 60);
    sim.alpha = (frame % 60) / 60;
    if (frame === 0) day.keyTakenAt = 15;
    if (frame === 60) day.unlockedAt = 16;
    stage.draw(45);
    const a = palm(left),
      b = palm(right);
    if (frame >= 24 && frame <= 71) {
      expect(link.visible).toBe(true);
      expect(Math.max(a.x, b.x)).toBeLessThan(cart.position.x - 0.89);
      expect(a.distanceTo(b)).toBeLessThan(0.29);
    }
    if (frame === 60) expect(head.rotation.x).toBeGreaterThan(0.2);
    if (frame === 90) {
      expect(link.visible).toBe(false);
      expect(a.distanceTo(b)).toBeGreaterThan(0.55);
      expect(a.y - b.y).toBeGreaterThan(0.14);
    }
    if (frame === 114) {
      expect(chest.rotation.x).toBeGreaterThan(0.19);
      expect(head.rotation.x).toBeLessThan(-0.07);
    }
    if (frame === 162) expect(chest.rotation.x).toBeLessThan(0.14);
  }
});
