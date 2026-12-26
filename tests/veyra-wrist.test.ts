import {
  actor,
  contestWagon,
  escortKeySocket,
  prisonLockSocket,
  seizure,
} from '../src/frontier/world/seizure';
import { newPayroll, stepPayroll } from '../src/sim/payroll';
import { payrollScene } from '../src/frontier/world/payroll';
import type { FrontierContext } from '../src/frontier/types';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { rider } from '../src/frontier/ride/actor';
import { footing } from '../src/frontier/ride/footing';
import { rearOffset } from '../src/frontier/flow/wagon';
import { kitchenTurn, rollTurn } from '../src/sim/street-turn';
import { pushBar, wagon } from '../src/frontier/world/handcart';
import { loadout } from '../src/frontier/ride/gear';
import { transfer } from '../src/frontier/ride/transfer';
import { expect, test, vi } from 'vitest';
import {
  Group,
  Mesh,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Scene,
  SkinnedMesh,
  Vector3,
} from 'three/webgpu';

async function veyra() {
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
  const pose = await rider(root).finally(() => loader.mockRestore());
  const mesh = root.getObjectByName('char1') as SkinnedMesh;
  return { model, root, pose, mesh };
}

test('Veyra clears the tunic at rest and retains the original grips and sprint', async () => {
  const { model, root, pose, mesh } = await veyra();
  const { skinIndex, skinWeight, position } = mesh.geometry.attributes;
  const point = new Vector3();
  const hands = ['LeftHand', 'RightHand'].map((name) => {
    const bone = mesh.skeleton.getBoneByName(name)!;
    const id = mesh.skeleton.bones.indexOf(bone);
    const tips: number[] = [];
    for (let i = 0; i < position.count; i++) {
      if (skinIndex.getX(i) !== id || skinWeight.getX(i) <= 0.5) continue;
      // Beyond 19 cm from the wrist in this skeleton's local coordinates.
      if (
        point.fromBufferAttribute(position, i).applyMatrix4(mesh.skeleton.boneInverses[id]).y > 19
      )
        tips.push(i);
    }
    expect(tips.length).toBeGreaterThan(0);
    const bind = bone.quaternion.clone();
    return {
      clear() {
        const side = name === 'LeftHand' ? 1 : -1;
        const edge = Math.min(
          ...tips.map(
            (i) => side * mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).x,
          ),
        );
        expect(edge).toBeGreaterThan(0.245);
      },
      original(expected = bind) {
        expect(bone.quaternion.angleTo(expected)).toBeLessThan(0.001);
      },
      sprint() {
        const clip = model.animations.find((a) => a.name === 'run')!;
        const track = clip.tracks.find((t) => t.name === name + '.quaternion')!;
        this.original(new Quaternion().fromArray(track.values));
      },
    };
  });
  function frame({ pace = 0, seat = 0, draw = 0, equip = 0, action = '', loaded = false } = {}) {
    // Sample at fixed clip time so switching between idle and contact also checks drift.
    pose(
      0,
      pace,
      seat,
      0,
      1,
      0,
      12,
      transfer(seat),
      1,
      'cut',
      0,
      loadout(),
      0,
      draw,
      equip,
      false,
      0,
      action,
      1,
      loaded,
      false,
    );
    root.updateMatrixWorld(true);
  }
  const [left, right] = hands;
  frame();
  hands.forEach((hand) => hand.clear());
  frame({ action: 'greet' });
  left.clear();
  right.original();
  for (const state of [
    { seat: 0.5 },
    { seat: 1 },
    { draw: 1 },
    { equip: 1 },
    { loaded: true },
    { action: 'wagon-push' },
  ]) {
    frame();
    frame(state);
    hands.forEach((hand) => hand.original());
  }
  frame({ pace: 1 });
  hands.forEach((hand) => hand.sprint());
  frame();
  hands.forEach((hand) => hand.clear());
});

async function pusher(dt = 1 / 60) {
  const { root, pose, mesh } = await veyra();
  const bone = (name: string) => mesh.skeleton.getBoneByName(name)!;
  const position = (name: string) => bone(name).getWorldPosition(new Vector3());
  const boots = footing(root, [bone('LeftToeBase'), bone('RightToeBase')], () => 0);
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  const sides = ['Left', 'Right'].map((side, i) => {
    const id = mesh.skeleton.bones.indexOf(bone(side + 'Hand'));
    const palm: number[] = [];
    for (let j = 0; j < skinIndex.count; j++) {
      if (skinIndex.getX(j) === id && skinWeight.getX(j) > 0.55) palm.push(j);
    }
    return { side, palm, sign: i ? -1 : 1 };
  });
  const point = new Vector3();
  const gear = loadout();
  root.rotation.y = Math.PI / 2;
  let clock = 0;
  function frame(
    pushing: boolean,
    speed = 0,
    braked = false,
    cart?: ReturnType<typeof kitchenTurn>,
    returning = false,
  ) {
    boots.reset();
    if (cart) {
      root.rotation.y = Math.PI / 2 + cart.yaw;
      root.position.set(
        cart.travel - rearOffset * Math.cos(cart.yaw),
        0,
        -cart.across + rearOffset * Math.sin(cart.yaw),
      );
    } else root.position.x += speed * dt;
    pose(
      dt,
      Math.abs(speed) / 5.6,
      0,
      0,
      1,
      0,
      (clock += dt),
      transfer(0),
      1,
      'cut',
      0,
      gear,
      0,
      0,
      0,
      speed < 0,
      0,
      braked
        ? 'wagon-strain'
        : pushing
          ? 'wagon-push'
          : returning || speed < 0
            ? 'return-walk'
            : undefined,
      2,
      false,
      false,
      undefined,
      undefined,
      undefined,
      cart ? 0 : undefined,
      undefined,
      !!cart && cart.guard - cart.travel <= 1.18,
    );
    boots.plant(dt, true, pushing || speed < 0 ? 0 : returning ? 0.04 : 0.085);
    root.updateMatrixWorld(true);
  }
  function contact() {
    const inverse = root.quaternion.clone().invert();
    for (const { palm, sign } of sides) {
      let gap = Infinity;
      let penetration = 0;
      for (const i of palm) {
        mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
        point.sub(root.position).applyQuaternion(inverse);
        const forward = point.z;
        const dy = Math.max(0, Math.abs(point.y + root.position.y - 0.5 - pushBar.y) - 0.035);
        const dx = Math.max(0, Math.abs(point.x - sign * pushBar.x) - 0.08);
        const depth = forward - (rearOffset + pushBar.z - 0.0325);
        if (!dx && !dy) penetration = Math.max(penetration, depth);
        gap = Math.min(gap, Math.hypot(dx, dy, depth));
      }
      expect(gap).toBeLessThan(0.006);
      expect(penetration).toBeLessThan(0.006);
    }
    expect(Math.abs(root.position.y)).toBeLessThan(0.008);
  }
  return { root, frame, position, contact, sides, dt };
}

test('the guard has a continuous coif below his helmet before portraits load', () => {
  const guard = actor(0x653447, 0x97512d, true, false, 'escort');
  const torso = guard.root.children[0];
  guard.root.updateMatrixWorld(true);
  for (const height of [1.6, 1.635, 1.65, 1.67, 1.69]) {
    for (const angle of [120, 150, 180, 210, 240]) {
      const yaw = (angle * Math.PI) / 180;
      const origin = torso.localToWorld(new Vector3(Math.sin(yaw), height, Math.cos(yaw)));
      const center = torso.localToWorld(new Vector3(0, height, 0));
      const ray = new Raycaster(origin, center.sub(origin).normalize(), 0, 0.94);
      expect(ray.intersectObject(torso).length).toBeGreaterThan(0);
    }
  }
});

test.each([0, -1, 1])('the opposing guard plants both hands through steering %i', (steer) => {
  const { body } = wagon(false, false, true);
  const guard = actor(0x653447, 0x97512d, true, false, 'escort');
  const resist = contestWagon(guard);
  const cart = kitchenTurn();
  const p = new Vector3();
  let contacts = 0;
  for (let i = 0; i < 195; i++) {
    rollTurn(cart, { grip: true, steer, push: i < 105, brace: false }, 1 / 60);
    body.position.set(-258.6 + cart.travel, 0.5, 1.85 - cart.across);
    body.rotation.y = Math.PI / 2 + cart.yaw;
    const gap = cart.guard - cart.travel;
    const previous = guard.root.position.clone();
    resist(body, gap, i / 60, () => 0);
    if (i) expect(guard.root.position.distanceTo(previous)).toBeLessThan(0.055);
    guard.root.updateMatrixWorld(true);
    body.updateMatrixWorld(true);
    const inverse = body.matrixWorld.clone().invert();
    for (const hand of [guard.otherHand, guard.hand]) {
      let near = Infinity;
      const positions = hand.geometry.attributes.position;
      for (let j = 0; j < positions.count; j++) {
        if (positions.getY(j) > -0.55) continue;
        p.fromBufferAttribute(positions, j).applyMatrix4(hand.matrixWorld).applyMatrix4(inverse);
        // Front face of the upper oak board.
        if (Math.abs(p.x) < 0.475 && Math.abs(p.y - 0.68) < 0.08)
          near = Math.min(near, p.z - 0.7225);
      }
      expect(near).toBeGreaterThan(-0.006);
      if (gap <= 1.18) {
        expect(near).toBeLessThan(0.006);
        contacts++;
      }
    }
  }
  expect(contacts).toBeGreaterThan(100);
});

test('releasing mid-turn preserves the planted foot and regripping recovers both palms', async () => {
  const { frame, position, contact, sides, dt } = await pusher();
  const cart = kitchenTurn();
  for (let i = 0; i < 48; i++) {
    rollTurn(cart, { grip: true, steer: i < 35 ? 1 : -1, push: true, brace: false }, dt);
    frame(true, cart.speed, false, cart);
  }
  contact();
  const planted = sides.map(({ side }) => position(side + 'Foot'));
  const hand = position('LeftHand');
  frame(false);
  const shift = planted.map((p, i) => position(sides[i].side + 'Foot').distanceTo(p));
  expect(Math.max(...shift)).toBeLessThan(0.09);
  expect(Math.min(...shift)).toBeLessThan(0.012);
  for (let i = 0; i < 30; i++) frame(false);
  expect(position('LeftHand').distanceTo(hand)).toBeGreaterThan(0.4);
  for (let i = 0; i < 25; i++) frame(true, 0, false, cart);
  contact();
});

test.each([60, 30])(
  'Veyra steps off the kitchen handles and pivots on alternating boots at %i Hz',
  async (hz) => {
    const { root, frame, position, sides } = await pusher(1 / hz);
    const cart = kitchenTurn();
    for (let i = 0; i < hz / 2; i++) frame(true, 0, false, cart);
    const lifted = new Set<string>();
    const plants = new Map<string, Vector3>();
    // The return path bends around the wheel and ends in a stationary turn.
    for (let i = 0; i < hz; i++) {
      root.rotation.y -= 4.8 / hz;
      frame(false, 0, false, undefined, true);
      if (i === Math.floor(hz / 2)) lifted.clear();
      const toes = sides.map(({ side }) => position(side + 'ToeBase'));
      expect(Math.min(...toes.map((p) => p.y))).toBeLessThan(0.075);
      for (const [j, { side }] of sides.entries()) {
        const toe = toes[j];
        if (toe.y > 0.085) lifted.add(side);
        if (toe.y > 0.06) plants.delete(side);
        else if (!plants.has(side)) plants.set(side, toe);
        else expect(toe.distanceTo(plants.get(side)!)).toBeLessThan(0.15);
      }
      if (i === Math.floor(hz / 2) - 1) expect(lifted.size).toBe(2);
    }
    expect(lifted.size).toBe(2);
  },
);

test.each([60, 30])(
  'the released handles drive Veyra back a step before she regrips at %i Hz',
  async (hz) => {
    const { root, frame, position, contact, sides } = await pusher(1 / hz);
    const cart = kitchenTurn();
    cart.travel = 1.6;
    for (let i = 0; i < hz / 2; i++) frame(true, 0, true, cart);
    contact();
    const hand = position('LeftHand').x - root.position.x;
    const lifted = new Set<string>();
    const plants = new Map<string, Vector3>();
    for (let i = 0; i < hz * 1.5; i++) {
      frame(false, -0.72);
      for (const { side } of sides) {
        const toe = position(side + 'ToeBase');
        if (toe.y > 0.1) lifted.add(side);
        if (toe.y > 0.06) plants.delete(side);
        else if (!plants.has(side)) plants.set(side, toe);
        else expect(toe.distanceTo(plants.get(side)!)).toBeLessThan(0.1);
      }
    }
    expect(lifted.size).toBe(2);
    expect(position('LeftHand').x - root.position.x).toBeLessThan(hand - 0.25);
    cart.travel = root.position.x + rearOffset;
    const feet = sides.map(({ side }) => position(side + 'Foot'));
    frame(true, 0, false, cart);
    for (const [i, { side }] of sides.entries())
      expect(position(side + 'Foot').distanceTo(feet[i])).toBeLessThan(0.07);
    for (let i = 0; i < hz / 3; i++) frame(true, 0, false, cart);
    contact();
  },
);

test.each([60, 30])('Veyra absorbs guard contact before the axle stops at %i Hz', async (hz) => {
  const free = await pusher(1 / hz),
    checked = await pusher(1 / hz);
  const cart = kitchenTurn();
  function sample(actor: typeof free) {
    const local = (name: string) => actor.root.worldToLocal(actor.position(name));
    const shoulder = local('LeftArm').lerp(local('RightArm'), 0.5);
    return { shoulder, gaze: local('headfront').sub(local('Head')).normalize().y };
  }
  function lengths(actor: typeof free) {
    return actor.sides.flatMap(({ side }) => {
      const elbow = actor.position(side + 'ForeArm');
      return [
        elbow.distanceTo(actor.position(side + 'Arm')),
        elbow.distanceTo(actor.position(side + 'Hand')),
      ];
    });
  }
  const lengthsAtRest = lengths(checked);
  let give = 0,
    lower = 0,
    drive = 0,
    gaze = 0;
  for (let i = 0; i < 130; i++) {
    rollTurn(cart, { grip: true, push: true, brace: false, steer: i < 24 ? 1 : 0 }, 1 / 60);
    if ((i + 1) % (60 / hz)) continue;
    // Replay identical wheel travel, changing only whether the guard met the board.
    free.frame(true, cart.speed, cart.speed < 0.1, { ...cart, guard: 10 });
    checked.frame(true, cart.speed, cart.speed < 0.1, cart);
    if (cart.guard - cart.travel > 1.18) continue;
    checked.contact();
    lengths(checked).forEach((length, part) => expect(length).toBeCloseTo(lengthsAtRest[part], 5));
    const a = sample(checked),
      b = sample(free);
    const move = a.shoulder.sub(b.shoulder);
    if (cart.speed > 1.3) {
      give = Math.max(give, -move.z);
      lower = Math.max(lower, -move.y);
      drive = Math.max(drive, move.z);
      gaze = Math.max(gaze, a.gaze - b.gaze);
    }
  }
  expect(give).toBeGreaterThan(0.035);
  expect(lower).toBeGreaterThan(0.045);
  expect(drive).toBeGreaterThan(0.025);
  expect(gaze).toBeGreaterThan(0.07);
  for (let i = 0; i < hz / 2; i++) {
    free.frame(false);
    checked.frame(false);
  }
  expect(sample(checked).shoulder.distanceTo(sample(free).shoulder)).toBeLessThan(0.001);
});

test.each([60, 30])(
  'Veyra holds the kitchen cart through a pivot, guard stop and recoil at %i Hz',
  async (hz) => {
    const { root, frame, position, contact, sides } = await pusher(1 / hz);
    const cart = kitchenTurn();
    const { body, roll } = wagon(false, false, true);
    const [left, right] = body.children;
    let previous = sides.map(({ side }) => position(side + 'Foot'));
    const plants = new Map<string, Vector3>();
    for (let i = 0; i < 240; i++) {
      const steer = i < 35 ? 1 : i < 85 ? -1 : i < 110 ? 1 : 0;
      rollTurn(cart, { grip: true, steer, push: i < 105, brace: i > 105 && i < 130 }, 1 / 60);
      if ((i + 1) % (60 / hz)) continue;
      roll(cart.rolled, cart.yaw);
      expect((left.rotation.x + right.rotation.x) / 4).toBeCloseTo(cart.rolled, 6);
      expect((left.rotation.x - right.rotation.x) / 2).toBeCloseTo(1.3 * cart.yaw, 6);
      frame(true, cart.speed, Math.abs(cart.speed) < 0.1, cart);
      const feet = sides.map(({ side }) => position(side + 'Foot'));
      if (i > 17) {
        contact();
        const movement = feet.map((p, j) => p.distanceTo(previous[j]));
        expect(Math.min(...movement)).toBeLessThan(hz === 60 ? 0.012 : 0.03);
        expect(Math.max(...movement)).toBeLessThan(7.2 / hz);
        const [left, right] = feet.map((p) => root.worldToLocal(p.clone()).x);
        expect(left - right).toBeGreaterThan(0.13);
        // A motionless support foot can hide the other boot skating through
        // an entire reversal. Check each toe until it lifts 2 cm off the road.
        for (const { side } of sides) {
          const toe = position(side + 'ToeBase');
          if (toe.y >= 0.06) plants.delete(side);
          else if (!plants.has(side)) plants.set(side, toe);
          else expect(toe.distanceTo(plants.get(side)!)).toBeLessThan(0.08);
        }
      }
      previous = feet;
    }
    expect(cart.speed).toBeLessThan(0);
  },
);

test('Veyra braces, drives the wagon from alternating planted boots, stops and lets go', async () => {
  const { frame, position, contact, sides, root } = await pusher();
  frame(false);
  const rest = position('LeftHand').x;
  frame(true);
  expect(position('LeftHand').x - rest).toBeLessThan(0.04);
  for (let i = 0; i < 20; i++) frame(true);
  contact();
  const lean = position('LeftArm').x - root.position.x;
  let maxLean = 0;
  const highs = [0, 0];
  let previous = sides.map(({ side }) => position(side + 'Foot'));
  for (let i = 1; i <= 144; i++) {
    frame(true, 1.05);
    contact();
    maxLean = Math.max(maxLean, position('LeftArm').x - root.position.x);
    const next = sides.map(({ side }) => position(side + 'Foot'));
    for (let j = 0; j < 2; j++) highs[j] = Math.max(highs[j], next[j].y);
    // Check actual world-space contact after the terrain pass.
    expect(Math.min(...next.map((p, j) => p.distanceTo(previous[j])))).toBeLessThan(0.012);
    previous = next;
  }
  expect(maxLean - lean).toBeGreaterThan(0.1);
  expect(Math.min(...highs)).toBeGreaterThan(0.22);
  for (let i = 0; i < 40; i++) frame(true);
  contact();
  for (const { side } of sides) expect(position(side + 'Foot').y).toBeLessThan(0.16);
  const stopped = position('Hips').y;
  const planted = position('LeftFoot');
  for (let i = 0; i < 50; i++) {
    frame(true, 0, true);
    contact();
    expect(position('LeftFoot').distanceTo(planted)).toBeLessThan(0.01);
  }
  expect(position('Hips').y).toBeLessThan(stopped - 0.09);
  for (let i = 0; i < 35; i++) frame(true);
  expect(position('Hips').y).toBeCloseTo(stopped, 2);
  const held = position('LeftHand');
  frame(false);
  expect(position('LeftHand').distanceTo(held)).toBeLessThan(0.04);
  for (let i = 0; i < 24; i++) frame(false);
  expect(position('LeftHand').x - root.position.x).toBeCloseTo(rest, 1);
});

test('the mounted theft reaches across the saddle and recovers both shoulders', async () => {
  const { root, pose, mesh } = await veyra();
  const bone = (name: string) => mesh.skeleton.getBoneByName(name)!;
  const gear = loadout();
  root.position.y = transfer(1).lift;
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 'Right' : 'Left';
    const hand = bone(side + 'Hand');
    const head = bone('head_end');
    function frame(t: number, active = true) {
      pose(
        1 / 60,
        0,
        1,
        0,
        1,
        0,
        t,
        transfer(1),
        1,
        'cut',
        0,
        gear,
        0,
        0,
        0,
        false,
        0,
        active ? 'purse-take-' + side.toLowerCase() : undefined,
        t,
        false,
        false,
      );
      root.updateMatrixWorld(true);
      return hand.localToWorld(new Vector3(0, 8, 0));
    }
    const rest = frame(0, false);
    const upright = head.getWorldPosition(new Vector3());
    const hold = frame(0.34);
    expect(sign * hold.x).toBeGreaterThan(0.6);
    expect(hold.z).toBeLessThan(-0.24);
    expect(sign * head.getWorldPosition(new Vector3()).x).toBeGreaterThan(0.25);
    for (let i = 0; i < 8; i++) expect(frame(0.34).distanceTo(hold)).toBeLessThan(0.001);
    const hauled = frame(0.86);
    expect(hauled.y - hold.y).toBeGreaterThan(0.31);
    expect(sign * hauled.x).toBeGreaterThan(0.38);
    frame(0.45);
    expect(frame(0, false).distanceTo(rest)).toBeLessThan(0.001);
    expect(head.getWorldPosition(new Vector3()).distanceTo(upright)).toBeLessThan(0.001);
  }
});

test('Rook signals on approach and the intercepted escort recoils, then both release', () => {
  const scene = new Scene();
  const draw = payrollScene({
    scene,
    commander: { position: new Vector3(-238, 0, 1), heading: 0 },
    terrain: { heightAt: () => 0 },
    time: 0,
  } as unknown as FrontierContext);
  const s = newPayroll();
  s.ally = true;
  s.watchGold = 8;
  s.favor = 'tomas';
  s.rook = { x: -241, z: 0.42 };
  s.escort = { x: -245, z: 0.42 };
  const advance = (frames: number) => {
    for (let i = 0; i < frames; i++) draw(s, 1 / 60);
  };
  advance(30);
  const get = (name: string) => scene.getObjectByName(name)!;
  const signal = () => get('RookForearm').localToWorld(new Vector3(0, -0.319, 0.084));
  const guard = () => get('PayEscortGuard').localToWorld(new Vector3(0, -0.625, 0.084));
  const escort = get('PayEscort');
  expect(signal().y).toBeLessThan(0.9);
  s.escort.x = s.rook.x - 2.1;
  advance(21);
  expect(signal().y).toBeGreaterThan(1.73);
  expect(guard().y).toBeLessThan(0.9);
  s.escort.x = s.rook.x - 1.22;
  s.covered = true;
  advance(18);
  expect(guard().y).toBeGreaterThan(1.25);
  expect(escort.rotation.y).toBeLessThan(Math.PI / 2 - 0.55);
  const shield = get('RookShield');
  const shieldSide = () => get('Rook').worldToLocal(shield.getWorldPosition(new Vector3())).x;
  // Leave enough room beside the crest to see which man yields.
  expect(shieldSide()).toBeLessThan(-0.64);
  expect(shield.worldToLocal(guard()).x).toBeGreaterThan(0.46);
  const held = signal();
  const flinch = guard();
  draw(s, 0);
  expect(signal().distanceTo(held)).toBeLessThan(1e-6);
  expect(guard().distanceTo(flinch)).toBeLessThan(1e-6);
  advance(60);
  expect(signal().y).toBeGreaterThan(1.3);
  expect(signal().y).toBeLessThan(1.6);
  s.escort.x -= 2;
  advance(45);
  expect(signal().y).toBeLessThan(0.9);
  expect(guard().y).toBeLessThan(0.9);
  expect(shieldSide()).toBeGreaterThan(-0.35);
  expect(get('PayEscortGuard').rotation.y).toBeCloseTo(0, 6);
  expect(escort.rotation.y).toBeCloseTo(Math.PI / 2, 2);
  s.escort.x += 2;
  advance(20);
  expect(shieldSide()).toBeLessThan(-0.64);
  draw(newPayroll(), 0);
  expect(get('RookForearm').rotation.x).toBeCloseTo(0, 6);
  expect(shieldSide()).toBeGreaterThan(-0.35);
  expect(get('PayEscortGuard').rotation.y).toBeCloseTo(0, 6);
  expect(guard().y).toBeLessThan(0.9);
});

test.each([
  [0, 1, 0],
  [1, 1, Math.PI / 2],
  [1, 1, -Math.PI / 2],
  [1, 1.5, 0],
])(
  'one purse moves from Veyra through the taut loop to Rook’s belt (seat %i, distance %f, heading %f)',
  async (seat, distance, heading) => {
    const { root, pose, mesh } = await veyra();
    const scene = new Scene(),
      position = new Vector3(-254, 0, 0);
    scene.add(root);
    const ctx = {
      scene,
      commander: { position, mounted: !!seat, heading },
      terrain: { heightAt: () => 0 },
      time: 0,
    } as unknown as FrontierContext;
    const draw = payrollScene(ctx),
      s = newPayroll(),
      dt = 1 / 60;
    draw(s, 0);
    stepPayroll(s, position, 0, 'KeyE');
    draw(s, 0.19);
    position.set(s.rook.x, 0, s.rook.z - distance);
    root.rotation.y = heading;
    root.position
      .copy(position)
      .add(
        new Vector3(
          -Math.sin(heading) * 0.105 * seat,
          transfer(seat).lift,
          -Math.cos(heading) * 0.105 * seat,
        ),
      );
    // Let the captain turn to face the approach, as on the street.
    for (let i = 0; i < 30; i++) draw(s, dt);
    stepPayroll(s, position, 0, 'KeyE');
    draw(s, 0);
    const get = (name: string) => scene.getObjectByName(name)!;
    const bag = get('RookPayment'),
      cord = get('PurseLoop'),
      forearm = get('RookForearm');
    const hand = mesh.skeleton.getBoneByName(
      ctx.handling!.action.endsWith('right') ? 'RightHand' : 'LeftHand',
    )!;
    const gear = loadout();
    let previous: Vector3 | undefined;
    for (let i = 0; i <= 60; i++) {
      const age = i * dt;
      ctx.time = age;
      if (i) draw(s, dt);
      pose(
        dt,
        0,
        seat,
        0,
        1,
        0,
        age,
        transfer(seat),
        1,
        'cut',
        0,
        gear,
        0,
        0,
        0,
        false,
        0,
        ctx.handling?.action,
        age,
        false,
        false,
        undefined,
        undefined,
        ctx.handling?.receiver,
      );
      root.updateMatrixWorld(true);
      draw.syncPurse();
      const knot = bag.localToWorld(new Vector3(0, 0.25, 0));
      const palm = forearm.localToWorld(new Vector3(0, -0.319, 0.084));
      if (previous) expect(previous.distanceTo(palm)).toBeLessThan(0.1);
      previous = palm;
      if (age <= 0.24)
        expect(knot.distanceTo(hand.localToWorld(new Vector3(0, 8, 0)))).toBeLessThan(0.001);
      else if (age < 0.42) {
        expect(cord.visible).toBe(true);
        expect(knot.distanceTo(cord.localToWorld(new Vector3()))).toBeLessThan(0.001);
        expect(palm.distanceTo(cord.localToWorld(new Vector3(0, 0, 1)))).toBeLessThan(0.001);
      } else if (age < 0.84) expect(knot.distanceTo(palm)).toBeLessThan(0.001);
      else
        expect(
          knot.distanceTo(get('Rook').localToWorld(new Vector3(0.255, 0.96, 0.15))),
        ).toBeLessThan(0.001);
    }
    draw(newPayroll(), 0);
    expect(bag.visible).toBe(false);
    expect(cord.visible).toBe(false);
    expect(forearm.quaternion.angleTo(new Quaternion())).toBeLessThan(0.001);
  },
);

test.each([false, true])(
  'cart reach can be interrupted and resumed without a second cast (mounted %s)',
  async (mounted) => {
    const { root, pose, mesh } = await veyra();
    const scene = new Scene();
    scene.add(root);
    let s = newPayroll(undefined, 4, undefined, true, undefined, kitchenTurn());
    const position = new Vector3(s.wagon.x, 0, s.wagon.z);
    if (mounted) position.z -= 1.44;
    else position.x -= 1.6;
    const heading = Math.PI / 2;
    const ctx = {
      scene,
      commander: { position, mounted, heading },
      terrain: { heightAt: () => 0 },
      time: 0,
    } as unknown as FrontierContext;
    const draw = payrollScene(ctx),
      gear = loadout(),
      seat = Number(mounted);
    root.position.copy(position);
    root.position.y += transfer(seat).lift;
    root.rotation.y = heading;
    function frame(ticks: number, key?: string) {
      const dt = ticks / 60;
      ctx.time += dt;
      stepPayroll(s, position, dt, key);
      draw(s, dt);
      const elapsed = ctx.time - (ctx.handling?.start ?? ctx.time);
      pose(
        dt,
        0,
        seat,
        0,
        1,
        0,
        ctx.time,
        transfer(seat),
        1,
        'cut',
        0,
        gear,
        0,
        0,
        0,
        false,
        0,
        ctx.handling?.action,
        elapsed,
        false,
        false,
        undefined,
        undefined,
        undefined,
        undefined,
        ctx.handling?.castSource,
      );
      root.updateMatrixWorld(true);
      return draw.syncPurse();
    }
    frame(0);
    const get = (name: string) => scene.getObjectByName(name)!;
    const bag = get('WagonPurse0'),
      transferBag = get('LoosePurse'),
      snare = get('PurseSnare');
    const source = bag.getWorldPosition(new Vector3());
    expect(frame(0, 'KeyE')).toBe('taking');
    const palm = mesh.skeleton.getBoneByName(
      ctx.handling!.action.endsWith('right') ? 'RightHand' : 'LeftHand',
    )!;
    const loop = get('PurseLoop'),
      rim = get('PurseLoopOverRim');
    function sample(tick: number) {
      frame(1);
      const grip = palm.localToWorld(new Vector3(0, 8, 0));
      const line = rim.visible ? rim : loop;
      if (tick >= 8) {
        expect(line.visible).toBe(true);
        expect(line.localToWorld(new Vector3(0, 0, 1)).distanceTo(grip)).toBeLessThan(0.001);
        expect(loop.position.distanceTo(snare.position)).toBeLessThan(0.001);
      }
      if (tick === 16 || tick === 30) {
        // Sample the real drawcord, including the wrist-side half over the rim.
        const points = (line as Mesh).geometry.getAttribute('position');
        const transverse = new Vector3()
          .subVectors(grip, line.position)
          .cross(new Vector3(0, 1, 0))
          .normalize();
        const center = new Vector3();
        for (let i = 0; i < points.count; i++)
          center.add(new Vector3().fromBufferAttribute(points, i));
        line.localToWorld(center.divideScalar(points.count));
        const lateral = Math.abs(center.sub(line.position).dot(transverse));
        if (tick === 16) expect(lateral).toBeGreaterThan(0.05);
        else expect(lateral).toBeLessThan(0.01);
      }
      const local = root.worldToLocal(grip);
      if (!mounted && tick === 22) {
        expect(local.z).toBeGreaterThan(0.42);
        expect(Math.abs(local.x)).toBeLessThan(0.37);
      }
      if (tick === 51) expect(Math.abs(local.x)).toBeGreaterThan(0.3);
    }
    for (let i = 1; i <= 22; i++) sample(i);
    expect(bag.visible && snare.visible && !transferBag.visible).toBe(true);
    for (let i = 23; i <= 38; i++) sample(i);
    expect(transferBag.visible && !bag.visible).toBe(true);
    const interrupt = transferBag.position.clone();
    expect(interrupt.distanceTo(source)).toBeGreaterThan(0.03);
    position.x += 0.3;
    expect(frame(1)).toBeUndefined();
    expect(ctx.handling).toBeUndefined();
    expect(bag.visible && !snare.visible && !transferBag.visible).toBe(true);
    expect(bag.getWorldPosition(new Vector3()).distanceTo(source)).toBeLessThan(0.001);
    expect(s.gold).toBe(4);
    position.x -= 0.3;
    frame(0, 'KeyE');
    frame(38);
    s = structuredClone(s);
    ctx.time += 2;
    expect(frame(0)).toBe('taking');
    expect(ctx.time - ctx.handling!.start).toBeCloseTo(38 / 60);
    expect(!bag.visible && snare.visible && transferBag.visible).toBe(true);
    for (let i = 39; i <= 51; i++) sample(i);
    expect(s.gold).toBe(4);
    const last = transferBag.position.clone();
    const hand = mesh.skeleton.getBoneByName(
      ctx.handling!.action.endsWith('right') ? 'RightHand' : 'LeftHand',
    )!;
    expect(frame(1)).toBeUndefined();
    expect(s.gold).toBe(12);
    expect(s.purses).toBe(2);
    expect(transferBag.visible && !snare.visible && !bag.visible).toBe(true);
    expect(last.distanceTo(transferBag.position)).toBeLessThan(0.04);
    const knot = transferBag.localToWorld(new Vector3(0, 0.25, 0));
    expect(knot.distanceTo(hand.localToWorld(new Vector3(0, 8, 0)))).toBeLessThan(0.001);
    frame(17);
    expect(ctx.handling).toBeUndefined();
    expect(transferBag.visible || bag.visible).toBe(false);
  },
);

test('Veyra keeps the same fitted profile when a cached mesh is reused', async () => {
  const { mesh, model } = await veyra();
  const { position, normal } = mesh.geometry.attributes;
  const sample = () => {
    let tip = 0;
    const profile: number[] = [];
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i);
      if (Math.abs(x) > 0.08 || y < 1.48 || y > 1.642 || z < 0.05) continue;
      if (y > 1.55 && y < 1.58) tip = Math.max(tip, z);
      profile.push(x, y, z, normal.getX(i), normal.getY(i), normal.getZ(i));
    }
    expect(tip).toBeGreaterThan(0.145);
    expect(tip).toBeLessThan(0.153);
    expect(profile.every(Number.isFinite)).toBe(true);
    return profile;
  };
  const first = sample();
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(model);
  await rider(new Group()).finally(() => loader.mockRestore());
  expect(sample()).toEqual(first);
});

test('Rook takes the actual knot, keeps both wrists tied while held, and gives back the arm on cancel', () => {
  const scene = new Scene();
  const commander = { position: new Vector3(-238.5, 0, -0.14), mounted: true, heading: 0 };
  const handling = {
    action: 'signal-rook',
    start: 0,
    castSource: undefined as Vector3 | undefined,
  };
  const draw = payrollScene({
    scene,
    commander,
    handling,
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const s = newPayroll();
  Object.assign(s, {
    ally: true,
    watchGold: 8,
    taken: true,
    captured: true,
    caseOwner: 'tomas',
    covered: true,
    favor: 'tomas',
    job: 'cover',
    tomas: { x: -241.61, z: 0.602 },
    rook: { x: -242.17, z: -0.398 },
    escort: { x: -245, z: 3 },
  });
  draw(s, 0);
  const knot = scene.getObjectByName('TomasBinding')!;
  const palm = scene.getObjectByName('RookForearm')!;
  const center = () => knot.localToWorld(new Vector3(0, 0, 0.5));
  const gap = () => center().distanceTo(palm.localToWorld(new Vector3(0, -0.319, 0.084)));
  for (let i = 0; i < 60; i++) draw(s, 1 / 60);
  s.untieBy = 'rook';
  for (const stop of [12, 32, 41, 54]) {
    for (let tick = 1; tick <= stop; tick++) {
      const d = 1.15 - 0.22 * Math.min(1, tick / 18);
      s.rook.x = s.tomas.x - d * 0.49;
      s.rook.z = s.tomas.z - d * 0.872;
      s.untieTicks = tick;
      draw(s, 1 / 60);
      expect(knot.visible).toBe(true);
      expect(handling.castSource).toBeDefined();
      if (tick >= 36) expect(gap()).toBeLessThan(0.002);
      if (tick === 41) {
        const held = center();
        draw(s, 0);
        expect(center().distanceTo(held)).toBeLessThan(1e-6);
        expect(gap()).toBeLessThan(0.002);
      }
    }
    delete s.untieTicks;
    delete s.untieBy;
    if (stop === 54) s.captured = false;
    for (let i = 0; i < 36; i++) draw(s, 1 / 60);
    expect(handling.castSource).toBeUndefined();
    expect(knot.visible).toBe(s.captured);
    expect(gap()).toBeGreaterThan(0.18);
    if (s.captured) s.untieBy = 'rook';
  }
});

test('Veyra signals Rook or takes the actual knot on foot and lets go when interrupted', async () => {
  const { root, pose, mesh } = await veyra();
  const scene = new Scene();
  const commander = { position: root.position, mounted: false, heading: 0 };
  const handling = {
    action: 'untie-tomas',
    start: 0,
    castSource: undefined as Vector3 | undefined,
  };
  const draw = payrollScene({
    scene,
    commander,
    handling,
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const s = newPayroll();
  Object.assign(s, {
    taken: true,
    captured: true,
    tomas: { x: -241.61, z: 0.602 },
    rook: { x: -242.17, z: -0.398 },
    escort: { x: -245, z: 3 },
    caseOwner: 'tomas',
  });
  root.position.set(s.tomas.x, 0, s.tomas.z - 0.82);
  draw(s, 0);
  const hand = mesh.skeleton.getBoneByName('RightHand')!;
  const palm = () => hand.localToWorld(new Vector3(0, 8, 0));
  const knot = scene.getObjectByName('TomasBinding')!;
  const center = () => knot.localToWorld(new Vector3(0, 0, 0.5));
  function frame(action: string, i: number, seat = 0) {
    pose(
      1 / 60,
      0,
      seat,
      0,
      1,
      0,
      12 + i / 60,
      transfer(seat),
      1,
      'cut',
      0,
      loadout(),
      0,
      0,
      0,
      false,
      0,
      action,
      i / 60,
      false,
      false,
      undefined,
      undefined,
      undefined,
      undefined,
      handling.castSource,
    );
    root.updateMatrixWorld(true);
  }
  s.untieBy = 'veyra';
  for (let i = 1; i <= 54; i++) {
    s.untieTicks = i;
    draw(s, 1 / 60);
    frame(handling.action, i);
    if (i >= 36) {
      expect(handling.castSource!.distanceTo(center())).toBeLessThan(1e-6);
      expect(palm().distanceTo(center())).toBeLessThan(0.012);
    }
  }
  delete s.untieBy;
  delete s.untieTicks;
  for (let i = 0; i < 40; i++) {
    draw(s, 1 / 60);
    frame('', i);
  }
  expect(knot.visible).toBe(true);
  expect(handling.castSource).toBeUndefined();
  expect(palm().distanceTo(center())).toBeGreaterThan(0.18);
  frame('', 0, 1);
  const low = palm().y;
  frame('signal-rook', 20, 1);
  expect(palm().y).toBeGreaterThan(low + 0.42);
  for (let i = 0; i < 20; i++) frame('', i, 1);
  expect(palm().y).toBeLessThan(low + 0.12);
});

test.each([30, 60])(
  'a mounted mill order sweeps the right arm and returns to both reins at %d Hz',
  async (hz) => {
    const rider = await veyra(),
      control = await veyra();
    function frame({ root, pose, mesh }: typeof rider, elapsed: number, action?: string) {
      pose(
        1 / hz,
        0,
        1,
        0,
        1,
        0,
        12 + elapsed,
        transfer(1),
        1,
        'cut',
        0,
        loadout(),
        0,
        0,
        0,
        false,
        0,
        action,
        elapsed,
        false,
        false,
      );
      root.updateMatrixWorld(true);
      const point = (name: string) =>
        mesh.skeleton.getBoneByName(name)!.getWorldPosition(new Vector3());
      return {
        head: point('Head'),
        right: point('RightHand'),
        left: point('LeftHand'),
        elbow: point('RightForeArm'),
        shoulder: point('RightArm'),
      };
    }
    for (let i = -1; i <= hz; i++) {
      const elapsed = i / hz;
      const active = elapsed >= 0 && elapsed < 0.88;
      const base = frame(control, elapsed);
      const { left, right, head, elbow, shoulder } = frame(
        rider,
        elapsed,
        active ? 'clear-wheel' : undefined,
      );
      expect(left.distanceTo(base.left)).toBeLessThan(0.001);
      expect(elbow.distanceTo(shoulder)).toBeCloseTo(base.elbow.distanceTo(base.shoulder), 4);
      expect(right.distanceTo(elbow)).toBeCloseTo(base.right.distanceTo(base.elbow), 4);
      if (elapsed === 0.2) expect(right.y).toBeGreaterThan(head.y + 0.16);
      if (elapsed === 0.5) {
        expect(right.x).toBeLessThan(-0.63);
        expect(right.y).toBeCloseTo(shoulder.y, 1);
      }
      if (!active) {
        expect(right.distanceTo(base.right)).toBeLessThan(0.001);
        expect(head.distanceTo(base.head)).toBeLessThan(0.001);
      }
    }
  },
);

test('the escort keeps his key until the palm closes, then Veyra lifts it and wears it until unlock', () =>
  keyTransfer(false));
test('the key teeth keep their orientation through the oblique hook, belt and interrupted lock', () =>
  keyTransfer(true));

async function keyTransfer(oblique: boolean) {
  const { root, mesh, pose } = await veyra();
  const scene = new Scene();
  const kitchen = new Group();
  kitchen.name = 'HelenaKitchen';
  scene.add(kitchen, root);
  const day = {
    stage: 'lead',
    began: 0,
    resolved: 0,
    acceptedAt: -5,
    toldHelenaAt: 17,
    turn: { ...kitchenTurn(), across: 1.42, yaw: 0.88, travel: 1.8 },
    keyTakenAt: undefined as number | undefined,
    unlockedAt: undefined as number | undefined,
  };
  const ctx = {
    sim: { year: { tick: 0, household: { day } }, alpha: 0 },
    scene,
    terrain: { heightAt: () => 0 },
    camera: new PerspectiveCamera(),
    commander: { position: root.position },
  } as unknown as FrontierContext;
  const cast = seizure(ctx);
  cast.draw(45);
  const escort = scene.getObjectByName('PrisonEscort0')!;
  const key = scene.getObjectByName('GrainRoadKey')!;
  const anchor = escortKeySocket(escort, new Vector3());
  root.rotation.y = escort.rotation.y + (oblique ? Math.atan2(0.205, 0.185) : 0);
  const offset = oblique ? new Vector3(-0.1, 1.025, 0.409) : new Vector3(-0.07, 1.025, 0.4);
  root.position.copy(anchor).sub(offset.applyQuaternion(root.quaternion));

  const hand = mesh.skeleton.getBoneByName('RightHand')!;
  const palm = () => hand.localToWorld(new Vector3(0, 8, 0));
  function frame(action: string, i: number, seat = 0) {
    pose(
      1 / 60,
      0,
      seat,
      0,
      1,
      0,
      12 + i / 60,
      transfer(seat),
      1,
      'cut',
      0,
      loadout(),
      0,
      0,
      0,
      false,
      0,
      action,
      i / 60,
      false,
      false,
      undefined,
      undefined,
      undefined,
      undefined,
      anchor,
    );
    root.updateMatrixWorld(true);
  }

  const keyPos = () => key.getWorldPosition(new Vector3());
  const tooth = () => key.localToWorld(new Vector3(0.054, -0.21, 0));
  function seat() {
    const from = key.parent;
    const before = tooth();
    cast.draw(45);
    if (key.visible && from !== key.parent) expect(tooth().distanceTo(before)).toBeLessThan(0.006);
  }
  function step(i: number, active = true) {
    ctx.time = i / 60;
    const action = active ? 'snatch-key' : '';
    ctx.handling = active ? { action, start: 0, castSource: anchor } : undefined;
    frame(action, i);
    seat();
  }
  for (let i = 0; i < 22; i++) step(i);
  expect(palm().distanceTo(keyPos())).toBeLessThan(0.01);
  for (let i = 22; i < 46; i++) step(i, false);
  expect(key.parent).toBe(escort);
  expect(keyPos().distanceTo(anchor)).toBeLessThan(1e-6);
  expect(palm().distanceTo(keyPos())).toBeGreaterThan(0.21);
  for (let i = 0; i <= 57; i++) {
    if (i === 22) day.keyTakenAt = 0.36;
    step(i);
    if (i < 22) expect(key.parent).toBe(escort);
    if (i >= 18 && i <= 50) expect(palm().distanceTo(keyPos())).toBeLessThan(0.01);
    if (i === 37) expect(keyPos().y).toBeGreaterThan(anchor.y + 0.2);
  }
  step(58, false);
  expect(key.parent).toBe(mesh.skeleton.getBoneByName('Hips'));
  expect(key.visible).toBe(true);
  const cart = scene.getObjectByName('PrisonCart')!;
  const gate = scene.getObjectByName('PrisonGate')!;
  const bolt = scene.getObjectByName('PrisonLatch')!;
  const link = scene.getObjectByName('MarcusRestraint')!;
  const socket = prisonLockSocket(gate, anchor);
  const hole = cart.worldToLocal(socket.clone());
  expect(hole.distanceTo(new Vector3(0, 1.006, -0.824))).toBeLessThan(1e-5);
  root.rotation.y = cart.rotation.y;
  cart.localToWorld(root.position.set(0.12, -0.5, -1.35));
  function turn(i: number, active = true) {
    ctx.time = 1 + i / 60;
    const action = active ? 'unlock-marcus' : '';
    ctx.handling = active ? { action, start: 1, castSource: socket } : undefined;
    frame(action, i);
    seat();
  }
  function verifyKey() {
    const tip = key.localToWorld(new Vector3(0, -0.225, 0));
    const inside = gate.worldToLocal(tip);
    expect(inside.distanceTo(new Vector3(0, -0.504, -0.052))).toBeLessThan(0.005);
    expect(palm().distanceTo(keyPos())).toBeLessThan(0.01);
  }
  for (let i = 0; i <= 51; i++) turn(i);
  verifyKey();
  for (let i = 52; i <= 83; i++) turn(i, false);
  expect(gate.position.y).toBe(1.51);
  expect(link.visible).toBe(true);
  expect(key.parent).toBe(mesh.skeleton.getBoneByName('Hips'));
  // Release mid-turn and re-grip before the withdrawal finishes.
  for (let i = 0; i <= 48; i++) turn(i);
  turn(49, false);
  turn(50, false);
  const regrip = keyPos();
  turn(0);
  expect(keyPos().distanceTo(regrip)).toBeLessThan(0.04);
  expect(key.parent).toBe(hand);
  const angle = new Quaternion();
  for (let i = 0; i <= 52; i++) {
    turn(i);
    if (i === 36) hand.getWorldQuaternion(angle);
    if (i >= 36) verifyKey();
  }
  expect(hand.getWorldQuaternion(new Quaternion()).angleTo(angle)).toBeGreaterThan(1.1);
  day.unlockedAt = 0;
  turn(53);
  expect(key.visible).toBe(false);
  ctx.sim.alpha = 0.18;
  turn(64);
  expect(bolt.position.x).toBeLessThan(-0.27);
  expect(gate.position.y).toBe(1.51);
  ctx.sim.alpha = 0.95;
  turn(110, false);
  expect(link.visible).toBe(false);
  expect(gate.position.y).toBeCloseTo(2.39);
}
