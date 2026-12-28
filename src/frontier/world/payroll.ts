import type { FreightStroke, FreightWork } from '../flow/payrollContact';
import {porters} from './split-cart';
import { prisonCage, prisonerChain } from './prisonCage';
import {
  Bone,
  DoubleSide,
  Group,
  Mesh,
  MeshLambertNodeMaterial,
  MeshStandardNodeMaterial,
  MathUtils,
  Quaternion,
  Vector3,
  type Object3D,
  type SkinnedMesh,
} from 'three/webgpu';
import { positionGeometry } from 'three/tsl';
import {
  payrollYard,
  bookingPhase,
  canReadCase,
  intakeCase,
  intakeRail,
  jailerPost,
  jailerTurn,
  keyProgress,
  needsList,
  payCartBearing,
  releaseTime,
  warehouseLoad,
  witnessPost,
  westCrossing,
  yardLots,
  type Payroll,
  type Point,
} from '../../sim/payroll';
import type { RouteOperation } from '../../sim/route-operation';
import { handcart } from '../../sim/split-shipment';
import type { Solid } from '../ride/solids';
import type { FrontierContext } from '../types';
import { caseGrip, part, purseTake } from '../ride/actor';
import { brass, edge, iron, steel, type Sculpt } from '../army/sculpt';
import { actFaces, streetFaces } from './faces';
import { wagon, shaftGrip } from './handcart';
import { Carving } from './paint';
import { reachGrip } from './reach-grip';
import { actor, pace, streetCustody, wagonGrip } from './seizure';
import { yardCrew } from '../../sim/convoy';
import { acknowledgeCover, loaderPost } from './marketSignals';
import { familyLedger } from './helena';

const gold = 0xffce58,
  blue = 0x1c4469,
  hide = 0x632f19,
  red = 0xb31719;
const east = Math.PI / 2;
const jailerSeat = 0.16,
  grilleLift = 0.39;

// The same eight-point mint stamp appears on every purse and Rook's shield.
function seal(b: Sculpt, x: number, y: number, z: number, r: number) {
  b.rod(blue, [x, y, z], [x, y, z + r * 0.08], r, r, r < 0.1 ? 16 : 24);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    b.rod(
      gold,
      [x, y, z + r * 0.12],
      [x + Math.sin(a) * r * 0.87, y + Math.cos(a) * r * 0.87, z + r * 0.12],
      r * 0.18,
      r * 0.029,
      r < 0.1 ? 4 : 6,
    );
  }
  b.rod(brass, [x, y, z + r * 0.12], [x, y, z + r * 0.3], r * 0.3, r * 0.2, r < 0.1 ? 6 : 12);
}

function purse(b: Sculpt) {
  // The coin pile spreads over the floor, pulling folds into the drawstring.
  // Keep the waist of the tie and the seal fixed during the lift.
  const rows = [
    [0, 0.082, 0.065, 0, 0.36],
    [0.032, 0.129, 0.096, 0.032, 0.63],
    [0.116, 0.147, 0.115, 0, 1.16],
    [0.206, 0.126, 0.094, 0.156, 1],
    [0.274, 0.052, 0.044, 0.128, 0.57],
    [0.315, 0.074, 0.061, 0.265, 1.28],
    [0.323, 0.056, 0.049, 0.194, 0.68],
    [0.296, 0.018, 0.012, 0, 0.24],
  ];
  const sides = 18;
  for (const [row, [y, w, d, fold, value]] of rows.entries()) {
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides;
      const pinch =
        i === 0 ? 0 : fold * (0.5 - 0.5 * Math.cos(a * 6 + 0.76 * Math.sin(3 * a + y * 11)));
      const point = b.point(
        [w * Math.sin(a) * (1 - pinch), y - 0.059 * pinch, d * Math.cos(a) * (1 - pinch)],
        0xb56c38,
        value * (1 - 2.2 * pinch),
      );
      const next = i === sides - 1 ? point - i : point + 1;
      if (row) b.quad(point - sides, next - sides, next, point);
      if (i > 1 && (row === 0 || row === rows.length - 1)) {
        const start = point - i;
        if (row) b.quad(start, point - 1, point, start);
        else b.quad(start, point, point - 1, start);
      }
    }
  }
  b.loft(brass, 12, [
    [0.25, 0.086, 0.07],
    [0.263, 0.077, 0.061],
    [0.277, 0.068, 0.056],
  ]);
  for (const side of [-1, 1]) {
    b.rod(brass, [0, 0.268, 0.058], [side * 0.05, 0.205, 0.096], 0.009, 0.009, 4);
    b.rod(gold, [side * 0.05, 0.205, 0.096], [side * 0.047, 0.181, 0.102], 0.011, 0.015, 4);
  }
  seal(b, 0, 0.126, 0.109, 0.071);
}

function movingLoad(body: Object3D) {
  // A replay returns the load to its exact first-frame transform. When draw
  // order changes, Three's static-material observer can skip that matrix upload.
  // Explicit vertex nodes keep the whole rig dynamic, including the axle.
  const cargo = new MeshStandardNodeMaterial({
    vertexColors: true,
    side: DoubleSide,
    metalness: 0.32,
    roughness: 0.48,
  });
  cargo.positionNode = positionGeometry;
  body.traverse((piece) => {
    if (!(piece instanceof Mesh)) return;
    if (piece.material instanceof MeshLambertNodeMaterial)
      piece.material.positionNode = positionGeometry;
    else piece.material = cargo;
  });
}

export function payWagon() {
  const cart = wagon('payroll');
  const rack = new Carving();
  // Raised open coffer. The hinge is on the far side from the rider.
  rack.block(hide, 0, 0.47, 0, 0.84, 0.45, 1.21);
  rack.block(0x382521, 0, 0.747, 0, 0.86, 0.106, 1.22);
  for (const side of [-1, 1]) {
    rack.block(0x603824, side * 0.41, 0.733, 0, 0.066, 0.212, 1.18);
    rack.block(0x663c28, 0, 0.733, side * 0.585, 0.8, 0.212, 0.066);
    rack.block(0xa0713d, side * 0.414, 0.846, 0, 0.078, 0.026, 1.24);
    rack.block(0xa0713d, 0, 0.846, side * 0.587, 0.78, 0.026, 0.072);
  }
  for (let j = 0; j < 6; j++) {
    rack.plank(j % 2 ? 0x60412b : 0x75472d, -0.43, 0.9 + j * 0.115, 0, 0.066, 0.114, 1.21);
  }
  for (const z of [-0.57, -0.36, 0.36, 0.57]) {
    rack.block(0x483831, -0.428, 1.183, z, 0.077, 0.683, 0.042);
    // Shallow peened rivets seat into the hinge strap.
    for (const y of [0.9, 1.13, 1.36, 1.475]) {
      const point: [number, number, number] = [-0.382, y, z];
      const x = -0.39,
        radius = 0.014;
      for (const side of [-radius, radius]) {
        rack.face(brass, [x, y - side, z + side], [x, y - side, z - side], point);
        rack.face(0xa67842, [x, y - side, z - side], [x, y + side, z - side], point);
      }
    }
    rack.block(0x493730, 0.51, 0.575, z, 0.074, 0.485, 0.05);
  }
  rack.block(0x835932, -0.428, 1.531, 0, 0.084, 0.04, 1.22);
  const chest = rack.mesh();
  chest.name = 'PayChest';
  chest.castShadow = chest.receiveShadow = true;
  cart.body.add(chest);
  const bags = [-0.38, 0, 0.38].map((z, row) => {
    const bag = part(cart.body, purse, 0.207, 0.8, z);
    bag.name = 'WagonPurse' + row;
    bag.rotation.y = east;
    // Each purse owns two rows of coins. Empty the chest as the payroll leaves.
    const coins = part(cart.body, (b) => {
      for (let i = row * 6; i < row * 6 + 6; i++) {
        const x = -0.25 + 0.13 * (i % 3),
          z = -0.47 + 0.19 * Math.floor(i / 3);
        b.rod(i % 2 ? gold : brass, [x, 0.8, z], [x, 0.84 + 0.021 * (i % 5), z], 0.058, 0.058, 8);
      }
      if (row !== 2) return;
      // Chain the far purse to the corner.
      for (let i = 0; i < 8; i++) {
        const x = 0.24 + 0.031 * i;
        b.rod(
          i % 2 ? 0x574738 : 0xa99074,
          [x, 1.07 - i * 0.028, 0.38],
          [x + 0.034, 1.04 - i * 0.028, 0.38],
          i % 2 ? 0.024 : 0.016,
        );
      }
    });
    coins.name = 'WagonCoins' + row;
    bag.attach(coins);
    return bag;
  });
  movingLoad(cart.body);
  return { ...cart, bags };
}

function clerkCase() {
  // The handle is the origin. Keep the case upright under the wrist.
  const c = new Carving();
  c.block(red, 0, -0.225, 0, 0.119, 0.3, 0.39);
  c.block(0xde3124, 0, -0.131, 0, 0.13, 0.115, 0.401);
  c.block(hide, 0, 0, 0, 0.026, 0.024, 0.18);
  for (const end of [-1, 1]) {
    c.block(brass, 0, -0.044, end * 0.088, 0.022, 0.09, 0.021);
    c.block(brass, 0, -0.225, end * 0.184, 0.136, 0.309, 0.019);
    c.block(brass, 0, -0.225 + end * 0.144, 0, 0.138, 0.017, 0.39);
    c.block(gold, end * 0.071, -0.177, 0, 0.021, 0.088, 0.071);
  }
  const box = c.mesh();
  box.name = 'SignedOrders';
  box.castShadow = box.receiveShadow = true;
  return box;
}

function watchShield(hand: Object3D) {
  const disk = part(
    hand,
    (b) => {
      b.rod(hide, [0, 0, 0.025], [0, 0, 0.127], 0.338, 0.345, 32);
      b.rod(brass, [0, 0, 0.127], [0, 0, 0.144], 0.355, 0.35, 32);
      b.rod(blue, [0, 0, 0.144], [0, 0, 0.165], 0.324, 0.32, 32);
      for (let i = 0; i < 16; i++) {
        const x = 0.294 * Math.sin((i * Math.PI) / 8),
          y = 0.294 * Math.cos((i * Math.PI) / 8);
        b.rod(gold, [x, y, 0.165], [x, y, 0.186], 0.015, 0.009, 8);
      }
      seal(b, 0, 0, 0.165, 0.277);
      // Keep the captain's baton in the clips behind the shield during the exchange.
      b.rod(hide, [-0.19, -0.18, -0.012], [-0.19, 0.095, -0.012], 0.018);
      b.rod(red, [-0.19, 0.095, -0.012], [-0.19, 0.193, -0.012], 0.029, 0.064, 10);
      for (const y of [-0.105, 0.053])
        b.rod(brass, [-0.19, y, -0.03], [-0.19, y, 0.036], 0.023, 0.025);
    },
    0,
    -0.625,
    0.084,
  );
  disk.rotation.set(0.66, -0.21, 0);
  return disk;
}

function leadRope(parent: Group) {
  const up = new Vector3(0, 0, 1),
    start = new Vector3(),
    end = new Vector3(),
    next = new Vector3(),
    axis = new Vector3();
  const line = new Group();
  parent.add(line);
  const segments = Array.from({ length: 8 }, () =>
    part(line, (b) => b.rod(0xb8884e, [0, 0, 0], [0, 0, 1], 0.016, 0.016, 8)),
  );
  return (axle: Vector3, grip: Vector3, driving: boolean) => {
    line.visible = driving;
    if (!driving) return;
    start.set(axle.x + 1.46, axle.y + 0.19, axle.z - 0.42);
    end.copy(start);
    for (let j = 0; j < segments.length; j++) {
      const fraction = (j + 1) / segments.length;
      const piece = segments[j];
      next.lerpVectors(start, grip, fraction);
      next.y -= 0.13 * Math.sin(Math.PI * fraction);
      axis.subVectors(next, end);
      piece.position.copy(end);
      piece.scale.z = axis.length() + 0.004;
      piece.quaternion.setFromUnitVectors(up, axis.normalize());
      end.copy(next);
    }
  };
}

// Looking east, the rider sees the rear of the wagon. The grille lifts inward
// under its roof, clear of both the prisoner and guard on the road behind it.
function prisonGate(body: Object3D, key: Object3D) {
  const { gate, bolt } = prisonCage(body);
  // The prison key leaves the guard's last grip and seats in the keyhole.
  // Keep the turn in grille coordinates so even a moving van carries the key.
  const inserted = key.clone();
  inserted.name = 'TurningKey';
  gate.add(inserted);
  const sleeve = key.parent!;
  const axis = key.position.clone().normalize();
  const aim = new Vector3(),
    rotation = new Quaternion();
  const start = new Vector3(),
    lock = new Vector3(0, -0.504, -0.36);
  const shaft = new Vector3();
  const held = new Quaternion(),
    release = new Quaternion(),
    seated = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -east);
  return (
    freed: boolean,
    dt: number,
    jailer: boolean,
    ready: number,
    elapsed: number,
    reset: boolean,
  ) => {
    if (!freed || reset) {
      gate.rotation.x = 0;
      if (ready > 0 && (dt > 0 || reset)) {
        // Present the key outside the bars. A fixed shoulder lift sends
        // the hand through the rear gate when Rook stops the wagon.
        gate.localToWorld(aim.set(0.13, -0.22, -0.54));
        sleeve.parent!.worldToLocal(aim).sub(sleeve.position);
        sleeve.quaternion.slerp(rotation.setFromUnitVectors(axis, aim.normalize()), ready);
      }
      key.quaternion.copy(sleeve.quaternion).invert();
      key.rotateY(0.14);
      gate.worldToLocal(key.getWorldPosition(start));
      gate.getWorldQuaternion(held).invert().multiply(key.getWorldQuaternion(inserted.quaternion));
    }
    inserted.visible = freed && elapsed < 0.61;
    if (inserted.visible) {
      const seat = jailer ? jailerSeat : 0.22;
      const reach = MathUtils.smoothstep(elapsed, 0, seat);
      inserted.position.lerpVectors(start, lock, reach);
      inserted.position.y += (jailer ? 0.04 : 0.13) * Math.sin(Math.PI * reach);
      inserted.quaternion.slerpQuaternions(held, seated, reach);
      inserted.rotateY(east * MathUtils.smoothstep(elapsed, seat, 0.34));
      if (jailer && elapsed <= grilleLift) {
        // Roll the shoulder under the cuirass as the bow reaches his palm.
        // The grille carries the key as he takes his hand away.
        if (dt > 0 || reset) {
          sleeve.parent!.worldToLocal(inserted.getWorldPosition(aim)).sub(sleeve.position);
          const correction = MathUtils.clamp(aim.length() - key.position.length(), -0.04, 0.04);
          sleeve.quaternion.setFromUnitVectors(axis, aim.normalize());
          sleeve.position.addScaledVector(aim, correction * reach);
          release.copy(sleeve.quaternion);
        }
        if (reach < 1) {
          gate.worldToLocal(key.getWorldPosition(inserted.position));
          // Line up the shaft with the aperture before it touches the lock.
          // The hand can still be down at the guard's hip on an early order.
          aim.set(0, -0.504, -0.102).sub(inserted.position);
          shaft.set(0, -1, 0).applyQuaternion(inserted.quaternion);
          rotation.setFromUnitVectors(shaft, aim.normalize()).multiply(inserted.quaternion);
          inserted.quaternion.slerpQuaternions(
            held,
            rotation,
            Math.min(1, elapsed / (seat * 0.62)),
          );
        }
      }
    }
    if (jailer && freed && elapsed > grilleLift && elapsed < 0.79 && dt > 0) {
      sleeve.quaternion.slerp(release, 1 - MathUtils.smoothstep(elapsed, grilleLift, 0.79));
    }
    bolt.position.x = 0.22 * MathUtils.smoothstep(elapsed, 0.28, 0.4);
    gate.rotation.x = -1.48 * MathUtils.smoothstep(elapsed, grilleLift, 0.9);
    return freed ? inserted : key;
  };
}

function freightStamp(paint: Carving, lot: number) {
  for (const sign of [-1, 1]) {
    const x = sign * (lot === 1 ? 0.16 : 0.24);
    const top = lot === 0 ? -x : lot === 1 ? x : 0;
    paint.beam(0xffedba, [x, -0.22, 0], [top, 0.22, 0], 0.098, 0.008);
  }
}

// The awnings obscure the cases from the saddle. Each handler lays out the
// same sorting mat in front of their lot, including both ordinary shipments.
function sortingMats(ctx: FrontierContext, stage: Group, yardLots: Point[]) {
  for (const [i, { x, z }] of yardLots.entries()) {
    const mat = new Carving();
    mat.block(0x503d2c, 0, 0.12, -0.012, 0.78, 1.02, 0.016);
    for (const sign of [-1, 1]) {
      mat.block(0xc4a374, sign * 0.353, 0.12, -0.004, 0.026, 1.01, 0.006);
      mat.block(0xc4a374, 0, sign * 0.325, -0.004, 0.73, 0.017, 0.006);
    }
    freightStamp(mat, i);
    const rug = mat.mesh();
    rug.name = 'SortingMat';
    rug.receiveShadow = true;
    const g = rug.geometry.scale(1.92, 1.92, 1).rotateX(-east);
    const p = g.attributes.position;
    const center = z + 1.75;
    for (let j = 0; j < p.count; j++)
      p.setY(j, p.getY(j) + 0.032 + ctx.terrain.heightAt(x + p.getX(j), center + p.getZ(j)));
    rug.position.set(x, 0, center);
    stage.add(rug);
  }
}

// Repeat the same chalk stencil on the lid and exposed faces. A rider coming
// through the gate sees the ends first, someone on foot mainly sees the front.
function stampLot(box: Object3D, lid: Object3D, lot: number) {
  const paint = new Carving();
  freightStamp(paint, lot);
  const face = paint.mesh();
  face.name = 'LotStamp';
  face.position.set(0, 0.407, 0.414);
  const end = face.clone();
  end.rotation.y = east;
  end.position.set(0.686, 0.407, 0);
  box.add(face, end);
  const top = face.clone();
  top.rotation.x = -east;
  top.position.set(0, 0.047, 0.325);
  lid.add(top);
  if (lot) {
    // An opened decoy can still be checked from the aisle.
    const inside = top.clone();
    inside.position.y = -0.05;
    inside.rotation.x = east;
    lid.add(inside);
  }
}

function staffLot(ctx: FrontierContext, stage: Group, i: number, lid: Object3D, handle: Object3D, yardLots: Point[]) {
  const { x, z } = yardLots[i];
  const post = loaderPost(yardLots[i]);
  const faces = streetFaces(ctx.scene);
  const portrait = [faces?.porter, faces?.grainDriver, faces?.baker][i];
  const person = actor(
    0x266060,
    [0x96502f, 0xb68056, 0xbe9570][i],
    false,
    false,
    'parent',
    portrait?.clone(),
  );
  if(!i)porters.set(ctx,person);
  person.root.name = i ? 'YardLoader' : 'WarehousePorter';
  person.hand.name = i ? 'LoaderForearm' : 'PorterForearm';
  person.otherHand.name = i ? 'LoaderClothArm' : 'PorterPaperArm';
  person.root.rotation.y = east;
  stage.add(person.root);
  const grasp = reachGrip(person.hand);
  const wipe = reachGrip(person.otherHand);
  const chest = person.otherHand.parent!.parent!;

  let age = 1.37 * i,
    retreat = 0,
    reach = 0,
    response = 0;
  function move(
    s: Payroll,
    hero: Point,
    dt: number,
    waiting: boolean,
    progress: number,
    loaded = false,
    lean = 0,
  ) {
    age += dt;
    // Plant the loader's hand before moving the hinge. Keep the grip all the
    // way through a reseal, then step back out of the path of the hoist.
    reach = waiting ? 0 : progress >= 1 ? 1 : Math.min(1, reach + dt / 0.12);
    const grip = MathUtils.smoothstep(reach, 0, 1);
    const lift = MathUtils.smoothstep(progress, 0.12 / 0.38, 1);
    lid.rotation.x = -1.73 * lift;
    retreat = loaded ? Math.min(1, retreat + dt / 0.48) : 0;
    const sidestep = MathUtils.smoothstep(retreat, 0, 1);
    const footZ = post.z - sidestep * 0.62;
    person.root.position.set(post.x, ctx.terrain.heightAt(post.x, footZ), footZ);
    person.pose(age, retreat > 0 && retreat < 1, 0, grip * (0.58 + lift * 0.64) * (1 - sidestep));
    if (lean) {
      // Pivot the shoulders together around the belt before solving either
      // arm. The feet stay planted and the lid hand keeps its own contact.
      const pitch = chest.rotation.x;
      chest.rotation.x += lean;
      chest.position.z -= 0.71 * (Math.sin(pitch + lean) - Math.sin(pitch));
      chest.position.y += 0.71 * (Math.cos(pitch) - Math.cos(pitch + lean));
    }
    if (waiting) {
      // Only answer a quiet check after the player reads this particular lot.
      response = (s.inspectedLots ?? 0) & (1 << i) ? Math.min(1, response + dt / 0.72) : 0;
      const beat = Math.sin(Math.PI * response);
      const shake = i ? Math.sin(4 * Math.PI * response) * beat * 1.12 : 0;
      person.watch(hero.x, hero.z + shake, 0.92, i ? 0 : 0.38 * beat * beat);
    } else {
      person.watch(x, z, 0.84);
      grasp(handle, grip * (1 - MathUtils.smoothstep(retreat, 0, 0.31)));
    }
    if (lean) person.watch(x, z, Math.min(1, lean * 4), 0.46 - lean);
    ctx.terrain.solids?.civilians.push(person.root.position);
    return lift;
  }
  return { person, move, wipe };
}

// Keep the lid hand separate. Seat the fingers on the face of the docket,
// with the thumb behind the 18 mm edge. The pose lives in the corner's
// frame so it follows the same paper from the blades through the handoff.
function presentDocket(arm: Mesh, corner: Object3D) {
  const approach = new Group();
  corner.add(approach);
  const grip = reachGrip(arm);
  const shoulder = arm.parent!;
  const axis = new Vector3(),
    swing = new Quaternion();
  const pos = arm.geometry.attributes.position;
  const rest = pos.clone(),
    pinch = pos.clone(),
    fit = new Float32Array(pos.count);
  const wrist = new Vector3(),
    inArm = arm.matrixWorld.clone(),
    p = new Vector3(),
    q = new Vector3();
  // castPalm ends in four 8-sided fingers and one 10-sided thumb, seven
  // rings each, from tips to knuckles. Keep the original pad cross sections.
  const thumb = pos.count - 7 * 10,
    fingers = thumb - 4 * 7 * 8;
  for (let j = 0; j < pos.count; j++) {
    const { x, y, z } = p.fromBufferAttribute(rest, j);
    fit[j] = MathUtils.smoothstep(-y, 0.025, 0.292);
    if (j >= thumb) {
      const row = Math.floor((j - thumb) / 10);
      const mid = [0.048, 0.046, 0.036, 0.032, 0.023, 0.014, 0.006][row];
      const depth = [0.016, 0.0195, 0.021, 0.024, 0.035, 0.045, 0.057][row];
      pinch.setXYZ(j, -y - 0.315, z - 0.099, -0.018 - depth - (x - mid));
    } else if (j >= fingers) {
      const finger = Math.floor((j - fingers) / 56);
      const row = Math.floor(((j - fingers) % 56) / 8);
      const curl = (0.034 - 0.006 * finger) * [1, 0.89, 0.5, 0.16, 0.04, 0, 0][row];
      const depth = [0.014, 0.0164, 0.019, 0.024, 0.025, 0.019, 0.004][row];
      pinch.setXYZ(j, -y - 0.353, z - 0.084, depth - 0.018 - (x - curl));
    } else pinch.setXYZ(j, 0, z - 0.084, -0.02);
  }

  let hold = 0;
  return (weight: number, release?: number, lift = 0) => {
    if (!hold && !weight) return;
    // After setting it down the empty hand relaxes from its last actual pose.
    hold = release !== undefined ? Math.max(0, hold - release / 0.24) : weight;
    // Clear the edge before opening the fingers or lowering the arm.
    approach.position.x = -0.108 * (1 - MathUtils.smoothstep(hold, 0.55, 1));
    weight = MathUtils.smoothstep(hold, 0, 0.62);
    grip(approach, weight);
    if (lift > 0) {
      // Fan the elbow away from the ribs as he raises the sheet. Rotating
      // the whole arm about shoulder and grip keeps the fingertips planted.
      shoulder.parent!.worldToLocal(approach.getWorldPosition(axis)).sub(shoulder.position);
      shoulder.quaternion.premultiply(swing.setFromAxisAngle(axis.normalize(), -1.18 * lift));
    }
    arm.updateWorldMatrix(true, false);
    inArm.copy(arm.matrixWorld).invert().multiply(approach.matrixWorld);
    // Resolve the forearm along the paper edge as it rolls upright.
    // Keep the wrist outside the paper, including the edge-on pose.
    wrist.set(Math.min(-0.18, inArm.elements[1]), 0, inArm.elements[9]).normalize();
    for (let j = 0; j < pos.count; j++) {
      if (!fit[j]) continue;
      p.fromBufferAttribute(rest, j);
      q.fromBufferAttribute(pinch, j);
      if (j < fingers) {
        const d = p.y + 0.311;
        q.x = -0.046 - wrist.z * p.x + wrist.x * d;
        q.z += wrist.x * p.x + wrist.z * d;
      }
      q.applyMatrix4(inArm);
      p.lerp(q, weight * fit[j]);
      pos.setXYZ(j, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
    arm.geometry.computeVertexNormals();
  };
}

function weaponsCrate(ctx: FrontierContext, stage: Group, hands: { stroke?: FreightStroke }, yardLots: Point[]) {
  const warehouseLoad = yardLots[0];
  const lids: Object3D[] = [];
  const rag = new Carving();
  rag.block(0xad8353, 0, 0, 0, 0.12, 0.022, 0.46);
  for (const edge of [-0.17, 0.17]) rag.block(0x5b3430, 0, 0.013, edge, 0.12, 0.006, 0.025);
  // Linen lashed around a wood-backed pad. The trailing grip lets the
  // loader clear the entire mark, including its far edge, from the short end.
  rag.block(0x78441f, 0, 0.028, 0, 0.094, 0.034, 0.38);
  rag.beam(0x985832, [0, 0.03, 0], [-0.59, 0.287, 0], 0.05);
  rag.beam(hide, [-0.48, 0.24, 0], [-0.59, 0.287, 0], 0.066);
  const cloth = rag.mesh();
  cloth.name = 'StampCloth';
  const stem = new Group();
  stem.name = 'ClothGrip';
  stem.position.set(-0.54, 0.265, 0);
  cloth.add(stem);
  const palm = new Vector3(), offset = new Vector3();
  const workers: ReturnType<typeof staffLot>[] = [];
  let wiping = -1, contact = 0, sweep = 0;
  function wipeLean(lot: number) {
    return wiping === lot ? contact * (0.16 + 0.52 * sweep) : 0;
  }
  cloth.visible = false;
  sortingMats(ctx, stage, yardLots);
  const { x, z } = warehouseLoad;
  const load = new Group();
  load.name = 'WeaponsCrate';
  load.position.set(x, ctx.terrain.heightAt(x, z), z);
  stage.add(load);
  let chest: Solid | undefined;
  const wood = new Carving(),
    cover = new Carving();
  const teal = 0x2b7776;
  wood.block(hide, 0, 0.35, 0, 1.22, 0.65, 0.76);
  for (let i = 0; i < 5; i++) {
    const plank = [0x815132, 0x996438, 0x78441f][i % 3];
    const h = 0.09 + i * 0.157;
    for (const side of [-1, 1]) {
      wood.block(plank, 0, h, side * 0.376, 1.36, 0.15, 0.064);
      if (i === 4 && side < 0) {
        // The shipping bill rests on this short rail with a cutout for the thumb.
        wood.block(plank, -0.642, 0.7165, -0.1225, 0.076, 0.107, 0.465);
        wood.block(plank, -0.642, 0.6765, 0.1925, 0.076, 0.027, 0.165);
        wood.block(plank, -0.642, 0.7165, 0.315, 0.076, 0.107, 0.08);
      } else wood.block(plank, side * 0.642, h, 0, 0.076, 0.15, 0.71);
    }
    cover.block(plank, 0, 0, 0.079 + i * 0.164, 1.4, 0.082, 0.158);
  }
  for (const side of [-1, 1]) {
    const bx = side * 0.47;
    for (const end of [-1, 1]) {
      wood.block(teal, bx, 0.41, end * 0.41, 0.12, 0.79, 0.033);
      for (const h of [0.11, 0.72]) wood.block(brass, bx, h, end * 0.432, 0.044, 0.044, 0.026);
    }
    cover.block(teal, bx, 0.04, 0.41, 0.12, 0.03, 0.84);
    cover.block(iron, bx, 0, 0, 0.19, 0.118, 0.11);
    cover.block(iron, bx, -0.037, 0.41, 0.065, 0.012, 0.77);
    for (const z of [0.1, 0.41, 0.72]) {
      cover.block(brass, bx, -0.044, z, 0.032, 0.006, 0.032);
      cover.block(brass, bx, 0.061, z, 0.038, 0.017, 0.038);
    }
  }
  const frame = wood.mesh(),
    lid = cover.mesh();
  lid.position.set(0, 0.846, -0.41);
  lid.name = 'WeaponsLid';
  // The porter works from the short end, clear of the rider's approach.
  // Bolt the lifting iron to the hinged lid so the grip travels with the wood.
  const handle = part(
    lid,
    (b) => {
      for (const z of [-0.1, 0.1]) b.rod(iron, [0.09, -0.055, z], [0, 0, z], 0.021);
      b.rod(brass, [0, 0, -0.115], [0, 0, 0.115], 0.027);
    },
    -0.769,
    0.055,
    0.515,
  );
  handle.name = 'CrateHandle';
  const porter = staffLot(ctx, stage, 0, lid, handle, yardLots);
  workers.push(porter);
  for (const mesh of [frame, lid]) {
    mesh.castShadow = mesh.receiveShadow = true;
    load.add(mesh);
  }
  part(load, (b) => {
    for (const k of [-1, 0, 1]) {
      const u = 0.185 * k;
      b.rod(hide, [-0.58, 0.707, u], [-0.315, 0.707, u], 0.039, 0.038, 10);
      b.rod(brass, [-0.59, 0.707, u], [-0.54, 0.707, u], 0.049, 0.042, 10);
      for (let i = 0; i < 5; i++) {
        const x = -0.53 + 0.036 * i;
        b.rod(iron, [x, 0.707, u], [x + 0.015, 0.707, u], 0.043, 0.043, 10);
      }
      b.rod(brass, [-0.335, 0.707, u - 0.086], [-0.335, 0.707, u + 0.086], 0.023);
      b.rod(steel, [-0.314, 0.707, u], [0.38, 0.707, u], 0.063, 0.041, 6);
      b.rod(steel, [0.38, 0.707, u], [0.583, 0.707, u], 0.041, 0.001, 6);
      for (const side of [-1, 1]) {
        const base = u + side * 0.057,
          tip = u + side * 0.036;
        b.rod(edge, [-0.31, 0.707, base], [0.38, 0.707, tip], 0.009, 0.007, 6);
        b.rod(edge, [0.38, 0.707, tip], [0.583, 0.707, u], 0.007, 0.001, 6);
      }
    }
  });
  const wax = part(lid, (b) => b.rod(red, [0, 0.042, 0.73], [0, 0.084, 0.73], 0.115, 0.1, 14));
  wax.name = 'LotWax';
  // Match wood, hardware, handle and wax without duplicating the hidden
  // weapons, merchant seal, docket or moving load.
  const otherLots = yardLots.slice(1);
  const loaders = otherLots.map(({ x, z }, i) => {
    const box = new Group();
    box.name = 'WarehouseLot';
    box.position.set(x, ctx.terrain.heightAt(x, z), z);
    const cover = lid.clone();
    lids[i + 1] = cover;
    cover.name = 'WarehouseLid';
    const grip = cover.getObjectByName('CrateHandle')!;
    grip.name = 'WarehouseHandle';
    const seal = cover.getObjectByName('LotWax')!;
    box.add(frame.clone(), cover);
    stampLot(box, cover, i + 1);
    const goods = part(box, (b) => {
      if (!i) {
        for (const z of [-0.2, 0, 0.2]) {
          b.rod(0xe3ce9c, [-0.52, 0.685, z], [0.52, 0.685, z], 0.1, 0.1, 12);
          for (const x of [-0.35, 0.35])
            b.rod(hide, [x, 0.685, z], [x + 0.04, 0.685, z], 0.106, 0.106, 12);
        }
      } else {
        for (const x of [-0.36, 0, 0.36])
          for (const z of [-0.17, 0.17]) {
            b.rod(0x985837, [x, 0.49, z], [x, 0.72, z], 0.129, 0.129, 12);
            b.rod(brass, [x, 0.72, z], [x, 0.76, z], 0.154, 0.154, 14);
            b.rod(hide, [x, 0.76, z], [x, 0.78, z], 0.042, 0.042, 10);
          }
      }
    });
    goods.name = i ? 'BrassSpools' : 'CanvasRolls';
    stage.add(box);
    const loader = staffLot(ctx, stage, i + 1, cover, grip, yardLots);
    workers.push(loader);
    let progress = 0;
    return (s: Payroll, hero: Point, dt: number, reset: boolean) => {
      const open = !!((s.brokenLots ?? 0) & (1 << (i + 1)));
      const stroke = hands.stroke;
      const target = open ? 1 : stroke?.work === 'lift' && stroke.lot === i + 1 ? stroke.amount * 0.65 : 0;
      progress = reset ? Number(open) : progress + MathUtils.clamp(target - progress, -dt / 0.38, dt / 0.38);
      goods.visible = loader.move(s, hero, dt, !open && progress < 0.01, progress, false, wipeLean(i + 1)) > 0;
      if (s.coverLot === i + 1 && s.coverTicks !== undefined && s.coverTicks < 90)
        acknowledgeCover(
          loader.person,
          s.coverTicks / 60,
          yardCrew((s.crewTicks ?? 0) / 60).porter,
        );
      seal.visible = !goods.visible;
    };
  });
  lids[0] = lid;
  stampLot(load, lid, 0);
  const ribbon = part(lid, (b) => {
    b.rod(teal, [0, 0.042, 0.42], [0, 0.075, 0.42], 0.247, 0.23, 16);
    for (const side of [-1, 1])
      for (const end of [-1, 1])
        b.rod(gold, [side * 0.147, 0.09, 0.42], [0, 0.09, 0.42 + end * 0.185], 0.02);
  });
  ribbon.name = 'MerchantSeal';
  const paper = new Carving();
  paper.block(0xe7cb91, 0, 0, 0, 0.39, 0.49, 0.018);
  for (let i = 0; i < 5; i++)
    paper.block(hide, -0.009, 0.175 - i * 0.051, 0.012, 0.26 - 0.023 * (i % 3), 0.013, 0.009);
  const docket = paper.mesh();
  docket.name = 'ShippingDocket';
  const corner = new Group();
  corner.name = 'DocketCorner';
  corner.position.set(-0.18, -0.14, 0.018);
  docket.add(corner);
  const pinch = presentDocket(porter.person.otherHand, corner);
  part(docket, (b) => b.rod(red, [0.07, -0.132, 0.012], [0.07, -0.132, 0.022], 0.067, 0.06, 14));
  load.add(docket);
  const stowed = 0.93;
  let progress = 0,
    taken = 0;
  // A ruled intake sheet, with the same wax mark as the shipping docket.
  const page = new Carving();
  page.block(0xf6dfae, 0, 0, 0, 0.36, 0.49, 0.018);
  page.block(red, -0.075, 0, 0.013, 0.008, 0.43, 0.005);
  for (let i = 0; i < 6; i++) {
    const y = 0.18 - i * 0.042;
    page.block(hide, -0.117, y, 0.012, 0.044, 0.013, 0.008);
    page.block(hide, 0.05, y, 0.012, 0.185 - 0.014 * (i % 3), 0.012, 0.008);
  }
  const manifest = page.mesh();
  part(manifest, (b) => b.rod(red, [-0.006, -0.132, 0.012], [-0.006, -0.132, 0.022], 0.067, 0.06, 14));
  manifest.name = 'PrisonList';
  manifest.rotation.x = -east;
  manifest.position.set(0.3, 0.779, 0.01);
  manifest.visible = false;
  load.add(manifest);
  movingLoad(load);
  // Project the moving material itself. No screen-space proxy determines ownership.
  function anchor(work: FreightWork, lot: number, start: Vector3, end: Vector3) {
    const lid = lids[lot];
    if (work === 'match') {
      docket.getWorldPosition(start);
      manifest.getWorldPosition(end);
    } else if (work === 'read') {
      const depth = lid.rotation.x < -1.5 ? -0.064 : 0.064;
      if (hands.stroke?.work === 'read' && cloth.visible && cloth.parent === lid) cloth.getWorldPosition(start);
      else lid.localToWorld(start.set(-0.24, depth, 0.34));
      lid.localToWorld(end.set(0.24, depth, 0.34));
    } else {
      lid.localToWorld(start.set(0.41, 0.08, 0.76));
      lid.parent!.localToWorld(work === 'seal' ? end.set(0.41, 0.92, 0.35) : end.set(0.41, 1.59, -0.54));
    }
  }
  let compare = 0;
  function draw(s: Payroll, dt: number, loaded: boolean, hero: Point, reset: boolean) {
    const state = s.load;
    const stroke = hands.stroke;
    const reading = stroke?.work === 'read';
    if (reset || (stroke && (!reading || wiping !== stroke.lot))) contact = sweep = 0;
    if (reading) wiping = stroke.lot;
    contact = MathUtils.clamp(contact + dt / (reading ? 0.15 : -0.24), 0, 1);
    sweep = MathUtils.damp(sweep, reading ? stroke.amount : 0, 22, dt);
    compare = reset ? 0 : MathUtils.damp(compare, stroke?.work === 'match' ? stroke.amount : 0, 18, dt);
    if (compare < 0.001) compare = 0;
    for (const move of loaders) move(s, hero, dt, reset);
    // Once hoisted, the cart carries the chest and its collision footprint.
    if (!chest && ctx.terrain.solids) {
      const solids = ctx.terrain.solids;
      const register = ({ x, z }: Point) =>
        solids.add('crate', x - 0.32, z, 0.42, 0.93, x + 0.32, z);
      chest = register(warehouseLoad);
      otherLots.forEach(register);
    }
    if (chest) chest.active = !loaded;
    const open = !loaded && (state === 'open' || state === 'evidence');
    const target = stroke?.lot === 0 && stroke.work === 'lift' ? stroke.amount * 0.84
      : stroke?.work === 'seal' ? 1 - stroke.amount * 0.58 : Number(open);
    if (reset) progress = Number(open);
    else progress += MathUtils.clamp(target - progress, -dt / 0.38, dt / 0.38);
    const lift = porter.move(
      s, hero, dt, state === 'sealed' && !progress, progress, loaded, wipeLean(0) + 0.61 * compare,
    );
    cloth.visible = contact > 0;
    if (cloth.visible) {
      const surface = lids[wiping];
      const worker = workers[wiping];
      if (cloth.parent !== surface) surface.add(cloth);
      const inside = surface.rotation.x < -1.5;
      const plant = MathUtils.smoothstep(contact, 0, 1);
      cloth.rotation.set(inside ? Math.PI : 0, 0, (inside ? -0.48 : 1.16) * (1 - plant));
      cloth.position.set(-0.24 + sweep * 0.48, inside ? -0.064 : 0.064, 0.34);
      worker.wipe(stem, plant);
      // The pad travels in his hand as he reaches in and takes it away.
      surface.worldToLocal(worker.person.otherHand.localToWorld(palm.set(0, -0.319, 0.084)));
      cloth.position.copy(palm).sub(offset.copy(stem.position).applyQuaternion(cloth.quaternion));
    }
    wax.visible = (state === 'sealed' || open) && lift === 0;
    ribbon.visible = state === 'passage' && progress < 0.1;
    // Veyra has seen the number. The porter returns the original to the box,
    // where it stays through reloading, resealing and the hoist.
    taken = state !== 'evidence' ? 0 : reset || loaded ? stowed : Math.min(stowed, taken + dt);
    docket.visible = lift > 0;
    // The next hoist is legal once the porter has put the original back.
    // A tentative reseal must leave the open-crate grip live until release.
    const motion = state === 'evidence' ? taken / stowed : state === 'open' && stroke?.work === 'seal' ? 1 : progress;
    const show =
      MathUtils.smoothstep(taken, 0, 0.34) * (1 - MathUtils.smoothstep(taken, 0.59, stowed));
    // Lift clear of the front rail before rolling the rigid sheet upright.
    const rise = 0.559 * show + 0.35 * show * (1 - show);
    docket.position.set(-0.46 - 0.15 * show, 0.779 + rise, 0.06 + 0.52 * show);
    docket.rotation.set(-east + 1.04 * show, 0.93 * show, 0);
    manifest.visible = (s.guardTrade || s.entry === 'records') &&
      state === 'open' && s.caseOwner === 'player' && lift > 0.72;
    if (compare) {
      docket.position.x += compare * 0.39;
      docket.position.y += compare * 0.026;
      docket.position.z -= compare * 0.05;
    }
    if (!docket.visible || taken === stowed) {
      pinch(0, reset ? undefined : dt);
      return motion;
    }
    porter.person.watch(hero.x, hero.z, show, ctx.commander.mounted ? -0.43 : -0.06);
    pinch(MathUtils.smoothstep(progress, 0.49, 1), undefined, show);
    return motion;
  }
  return Object.assign(draw, { anchor });
}

const convoys = new WeakMap<FrontierContext, ReturnType<typeof buildConvoy>>();
// The intake desk is visible from the gate before Veyra decides what
// to do with the list. Reuse its physical stand in the next operation.
export function streetLedger(ctx: FrontierContext, parent: Group, evidence: Payroll['evidence']) {
  preparePayroll(ctx);
  convoys.get(ctx)!.ledger.place(parent, evidence);
}

export function streetPayroll(
  ctx: FrontierContext,
  parent: Group,
  state: Payroll,
  wagon: ReturnType<typeof payWagon>['body'],
) {
  preparePayroll(ctx);
  return convoys.get(ctx)!.onStreet(parent, state, wagon);
}

export function preparePayroll(ctx: FrontierContext) {
  if (!convoys.has(ctx)) convoys.set(ctx, buildConvoy(ctx));
  return convoys.get(ctx)!.site;
}

export function payrollScene(ctx: FrontierContext, entry?: Payroll['entry']) {
  const convoy = convoys.get(ctx) ?? buildConvoy(ctx);
  convoys.delete(ctx);
  for (const fit of convoy.fittings) fit(entry);
  ctx.scene.add(convoy.site);
  ctx.payrollTime = 0;
  return convoy.draw;
}

// All travel and ownership come from the simulation. The scene only interpolates
// facing, gestures and the short transfer between the two physical grips.
function buildConvoy(ctx: FrontierContext) {
  const site = new Group(),
    stage = new Group();
  site.name = 'Payroll';
  stage.name = 'Convoy';
  site.add(stage);
  const ledger = familyLedger(ctx, site);
  // Fit the costumes without borrowing a face or helmet from the live intro.
  const fittings: ((entry?: Payroll['entry']) => void)[] = [];
  function outfit(...args: Parameters<typeof actor>) {
    const portrait = args[5];
    if (portrait)
      args[5] = portrait.clone(
        portrait === faces?.porter ||
          portrait === faces?.parent ||
          portrait === faces?.driver ||
          portrait === faces?.escort,
      );
    const person = actor(...args);
    if (portrait)
      fittings.push((entry) => {
        // Other openings retain the moving street cast. Only the trade
        // transfers custody. Tomas and the clerk already wear animated copies.
        if (
          !entry ||
          (entry === 'trade' && (portrait === faces?.marcus || portrait === faces?.jailer))
        )
          person.fitPortrait(portrait);
      });
    return person;
  }
  const faces = streetFaces(ctx.scene);
  const { terrain, commander } = ctx;
  const grid = terrain.solids;
  const pay = payWagon(),
    prison = wagon(true);
  pay.body.name = 'PayWagon';
  prison.body.name = 'PrisonCart';
  const orders = clerkCase();
  const recovered = orders.clone();
  recovered.name = 'RecoveredCase';
  recovered.visible = false;
  const page = new Carving();
  page.block(0xffedc8, 0, -0.153, 0, 0.009, 0.306, 0.335);
  for (let i = 0; i < 5; i++)
    page.block(hide, 0.006, -0.05 - i * 0.034, -0.01, 0.004, 0.012, i % 2 ? 0.164 : 0.232);
  page.block(red, 0.006, -0.24, 0.088, 0.014, 0.067, 0.067);
  const register = page.mesh();
  register.position.set(0.086, -0.09, 0);
  orders.add(register);
  register.name = 'TomasRegister';
  register.visible = false;
  const pageEdge = new Group();
  pageEdge.position.set(0.003, -0.234, 0.164);
  register.add(pageEdge);
  stage.add(pay.body, prison.body, orders, recovered);
  const hands: { stroke?: FreightStroke } = {};
  const freight = new Group();
  site.add(freight);
  let crate = weaponsCrate(ctx, freight, hands, yardLots);
  let lots = yardLots;
  const claim = new Carving();
  claim.block(0xf4ddaa, 0, 0, 0, 0.26, 0.018, 0.175);
  claim.block(red, 0.065, 0.013, 0, 0.044, 0.01, 0.044);
  const slip = claim.mesh();
  slip.visible = false;
  site.add(slip);
  const fromGrip = new Vector3(), toGrip = new Vector3();
  function anchor(work: FreightWork, lot: number, start: Vector3, end: Vector3) {
    if (work === 'present') {
      if (hand) hand.getWorldPosition(start);
      else start.copy(commander.position).y += 1;
      guard.person.otherHand.localToWorld(end.set(0, -0.25, 0.04));
      return;
    }
    if (work !== 'take') return crate.anchor(work, lot, start, end);
    orders.localToWorld(start.set(0, -0.21, 0));
    end.copy(commander.position);
    end.y += commander.mounted ? 1.65 : 0.92;
  }
  const lead = leadRope(stage);
  const holdWagon = wagonGrip();
  const contacts = () => Array.from({ length: 8 }, () => new Vector3());
  const payContacts = contacts(),
    prisonContacts = contacts();
  // The campaign clock stays stopped during this standalone job. Only draw advances
  // the street clock, so pausing the raid pauses the market as well.
  let run: Payroll | undefined;
  let time = 0,
    reset = false;
  let hand: Object3D | undefined, leftHand: Object3D | undefined;
  // Select the near arm once per exchange so turning cannot switch hands mid-throw.
  let purseHand: Object3D | undefined;
  const receivingPalm = new Vector3(),
    offer = new Vector3();
  function leftOfRider(point: Point) {
    const yaw = commander.heading;
    return (
      (point.x - commander.position.x) * Math.cos(yaw) >
      (point.z - commander.position.z) * Math.sin(yaw)
    );
  }
  function reachForPurse(point: Point, taking = false) {
    const left = leftOfRider(point);
    purseHand = left ? (leftHand ?? hand) : hand;
    const arm = left ? 'left' : 'right';
    ctx.handling = {
      action: (taking ? 'purse-take-' : 'purse-') + arm,
      start: ctx.time,
      receiver: taking ? undefined : receivingPalm,
      castSource: taking ? from : undefined,
    };
  }
  const grip = new Vector3();
  const toward = (p: Point, q: Point) => Math.atan2(q.x - p.x, q.z - p.z);
  function resident(name: string, person: ReturnType<typeof actor>, betweenShafts = false) {
    const { root } = person;
    root.name = name;
    stage.add(root);
    let placed = false,
      lastMove = -Infinity;
    return {
      person,
      place(
        p: Point,
        facing: number,
        dt: number,
        left = 0,
        right = 0,
        sidestep = false,
        turnRate = Infinity,
        press = 0,
      ) {
        if (reset) {
          person.resetStride();
          placed = false;
          lastMove = -Infinity;
        }
        const dx = p.x - root.position.x,
          dz = p.z - root.position.z;
        const moved = placed && dx * dx + dz * dz > 1e-9;
        if (moved) lastMove = time;
        // Rendering can outpace the fixed 60 Hz simulation. Do not put a
        // walker into idle or turn towards the rider on an intervening frame.
        const moving = time - lastMove < 1 / 60;
        const angle = sidestep
          ? facing
          : betweenShafts
            ? east
            : moved
              ? Math.atan2(dx, dz)
              : moving
                ? root.rotation.y
                : facing;
        const delta = angle - root.rotation.y;
        const turnLimit = dt > 0 ? turnRate * dt : 0;
        root.rotation.y = placed
          ? root.rotation.y +
            MathUtils.clamp(
              Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-13 * dt)),
              -turnLimit,
              turnLimit,
            )
          : angle;
        root.position.set(p.x, terrain.heightAt(p.x, p.z), p.z);
        if (dt > 0 || !placed) person.pose(time, moving, left, right, 0, 1, press);
        if (root.visible) grid?.civilians.push(root.position);
        placed = true;
      },
    };
  }
  const tomas = resident(
    'Tomas',
    outfit(0x607043, 0xb47451, false, false, 'parent', faces?.porter),
  );
  const clerk = resident(
    'PayClerk',
    outfit(0x6b3640, 0x985c43, false, false, 'parent', faces?.parent),
  );
  const rook = resident(
    'Rook',
    outfit(blue, 0xaa6945, true, false, 'captain', faces?.captain, true),
  );
  const shield = watchShield(rook.person.otherHand);
  shield.name = 'RookShield';
  rook.person.hand.name = 'RookSignal';
  const forearm = rook.person.receivingArm!;
  forearm.name = 'RookForearm';
  const lowerPurse = reachGrip(forearm);
  const beltLoop = new Group();
  beltLoop.position.set(0.255, 0.78 + 0.25 * 0.72, 0.15);
  rook.person.root.add(beltLoop);
  const escort = resident(
    'PayEscort',
    outfit(0x86271b, 0x97512d, true, false, 'escort', faces?.escort),
  );
  escort.person.hand.name = 'PayEscortSignal';
  escort.person.otherHand.name = 'PayEscortGuard';
  const teamster = resident(
    'PayDriver',
    outfit(0x694734, 0xab6243, true, false, '', faces?.driver),
    true,
  );
  const driver = resident(
    'PrisonCarrier',
    outfit(0x78402e, 0xae6c4a, true, false, 'escort', faces?.puller),
    true,
  );
  const marcus = resident(
    'Marcus',
    outfit(0x293d5a, 0xb97448, true, false, 'marcus', faces?.marcus),
  );
  tomas.person.hand.name = 'TomasRightForearm';
  tomas.person.otherHand.name = 'TomasLeftForearm';
  const hemp = 0xe0ae6a;
  const cuffs = [tomas.person.hand, tomas.person.otherHand].map((arm) =>
    part(
      arm,
      (b) => {
        const coil = (i: number): [number, number, number] => [
          0.073 * Math.cos((i * Math.PI) / 5),
          (i - 15) * 0.0033,
          0.073 * Math.sin((i * Math.PI) / 5),
        ];
        for (let i = 0; i < 30; i++) b.rod(i < 10 ? hide : hemp, coil(i), coil(i + 1), 0.019);
      },
      0,
      -0.22,
      0.072,
    ),
  );
  const binding = part(stage, (b) => {
    b.rod(hemp, [0, 0, 0], [0, 0, 1], 0.025);
    b.rod(hide, [0, -0.032, 0.5], [0, 0.032, 0.5], 0.046);
    b.rod(hemp, [0, 0, 0.5], [0, -0.17, 0.6], 0.019);
  });
  binding.name = 'TomasBinding';
  const knot = new Group();
  knot.position.z = 0.5;
  binding.add(knot);
  const untieTarget = new Vector3();
  clerk.person.hand.name = 'ClerkCaseArm';
  const snatch = reachGrip(tomas.person.hand);
  const carry = reachGrip(clerk.person.hand);
  const support = reachGrip(tomas.person.otherHand);
  const highHandle = new Group();
  highHandle.position.set(0.068, 1.43, 0.285);
  tomas.person.root.add(highHandle);
  const handle = new Group();
  const clerkShoulder = new Vector3();
  const handleAxis = new Vector3();
  const reach = reachGrip(marcus.person.hand);
  const guard = resident('PrisonGuard', outfit(0x852d19, 0x9d6042, true, false, '', faces?.jailer));
  guard.person.patrol();
  // The soldier rig puts both sleeves beside the cuirass, with hips separate.
  // Turn all three together so the key follows the shoulder and the feet stay planted.
  const helmet = faces?.jailer;
  const cuirass = guard.person.root.children[0];
  const shoulders = new Group();
  shoulders.name = 'PrisonGuardShoulders';
  shoulders.add(cuirass, guard.person.hand, guard.person.otherHand);
  guard.person.root.add(shoulders);
  escort.person.patrol();
  const keyArm = guard.person.otherHand;
  const key = part(
    keyArm,
    (b) => {
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8,
          c = ((i + 1) * Math.PI) / 8;
        b.rod(
          gold,
          [0.1 * Math.cos(a), 0.103 + 0.1 * Math.sin(a), 0],
          [0.1 * Math.cos(c), 0.103 + 0.1 * Math.sin(c), 0],
          0.023,
          0.023,
          8,
        );
      }
      b.rod(gold, [0, 0.012, 0], [0, -0.354, 0], 0.026, 0.022, 10);
      b.rod(brass, [0, -0.154, 0], [0, -0.198, 0], 0.04, 0.039, 10);
      for (const y of [-0.255, -0.324]) b.rod(gold, [-0.01, y, 0], [0.109, y, 0], 0.025, 0.026, 8);
    },
    0,
    -0.625,
    0.084,
  );
  key.name = 'PrisonKey';
  const payment = part(stage, purse);
  payment.name = 'RookPayment';
  const paidFrom = new Vector3(),
    received = new Vector3();
  function giverGrip() {
    // A skinned hand starts at the wrist. Unrigged attachment points already
    // represent the object socket in world space.
    if (purseHand instanceof Bone) purseHand.localToWorld(paidFrom.set(0, 8, 0));
    else if (purseHand) purseHand.getWorldPosition(paidFrom);
    else paidFrom.copy(grip);
  }
  let paid = false,
    payAge = 1;
  payment.scale.setScalar(0.72);
  const personal = part(tomas.person.root, purse, -0.257, 0.775, 0.145);
  personal.scale.setScalar(0.69);
  personal.name = 'TomasPurse';
  const transfer = part(stage, purse);
  transfer.name = 'LoosePurse';
  // A weighted brass loop catches the drawstring. The two spans share a point
  // on the lip so neither a cast nor a full purse can cut through the lid.
  const snare = part(stage, (b) => {
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8,
        c = ((i + 1) * Math.PI) / 8;
      b.rod(
        gold,
        [0.1 * Math.cos(a), 0, 0.1 * Math.sin(a)],
        [0.1 * Math.cos(c), 0, 0.1 * Math.sin(c)],
        0.019,
        0.019,
        7,
      );
    }
  });
  snare.name = 'PurseSnare';
  const lace = part(stage, (b) => {
    for (const side of [-1, 1]) {
      const x = side * 0.021;
      for (let i = 0; i < 8; i++) {
        b.rod(side > 0 ? 0xffdc86 : 0xa3582a, [x, 0, i / 8], [x, 0, (i + 1) / 8], 0.019, 0.019, 6);
      }
    }
  });
  lace.name = 'PurseLoop';
  const overRim = lace.clone();
  overRim.name = 'PurseLoopOverRim';
  overRim.geometry = lace.geometry.clone();
  stage.add(overRim);
  const rest = lace.geometry.getAttribute('position').clone();
  const rim = new Vector3(),
    neck = new Vector3(),
    down = new Vector3(),
    inverse = new Quaternion();
  function stretch(piece: typeof lace, a: Vector3, b: Vector3, span?: 'inside' | 'outside') {
    direction.subVectors(b, a);
    piece.position.copy(a);
    piece.scale.z = direction.length();
    // Keep short spans attached until the endpoints coincide. Dropping the
    // cord early leaves a gap just as the loop crests the lip of the wagon.
    piece.visible = piece.scale.z > 1e-6;
    if (!piece.visible) return;
    piece.quaternion.setFromUnitVectors(forward, direction.normalize());
    // Hang the slack in world space. Both ends stay fixed as tension builds.
    const tension = MathUtils.smoothstep(age, 0.25, purseTake.lift);
    const slack = MathUtils.lerp(0.27, 0.025, tension);
    const sag = Math.min(0.18, slack * Math.hypot(direction.x, direction.z) * piece.scale.z);
    // The outside span follows the wrist's sweeping throw, then straightens
    // under load. Keep the shorter span inside the chest clear of the lid.
    const bow =
      span === 'outside'
        ? (purseHand === leftHand ? 1 : -1) * (0.22 - 0.2 * tension) * Math.min(1, piece.scale.z)
        : 0;
    down
      .set(-direction.z * bow, -sag, direction.x * bow)
      .applyQuaternion(inverse.copy(piece.quaternion).invert());
    down.z /= piece.scale.z;
    const points = piece.geometry.getAttribute('position');
    const width = span ? 0.63 : 1;
    for (let i = 0; i < points.count; i++) {
      const t = rest.getZ(i);
      const bend = 4 * t * (1 - t);
      points.setXYZ(
        i,
        width * rest.getX(i) + down.x * bend,
        width * rest.getY(i) + down.y * bend,
        t + down.z * bend,
      );
    }
    points.needsUpdate = true;
  }
  const caseStart = new Vector3(),
    casePalm = new Vector3();
  let caseHand: Object3D | undefined, sourceHand: Object3D | undefined;
  // At full interaction range even the leaning rider cannot reach the rail.
  // Catch the handle with the same drawcord used on the pay wagon.
  const caseLine = lace.clone();
  caseLine.geometry = lace.geometry.clone();
  caseLine.name = 'CaseCord';
  caseLine.visible = false;
  function syncCase() {
    caseLine.visible = false;
    if (!recovered.visible) return;
    if (caseHand) caseHand.localToWorld(casePalm.set(0, 8, 0));
    else casePalm.copy(grip);
    if (sourceHand && !directClaim && caseAge <= 0.24) sourceHand.localToWorld(caseStart.set(0, -0.319, 0.084));
    const cast = MathUtils.smoothstep(caseAge, 0.03, 0.24);
    const pull = MathUtils.smoothstep(caseAge, 0.24, 0.6);
    recovered.position.lerpVectors(caseStart, casePalm, directClaim ? 1 : pull);
    if (!directClaim && cast > 0 && pull < 1) {
      target.lerpVectors(casePalm, recovered.position, cast);
      stretch(caseLine, casePalm, target);
    }
    // Swing the broad face into view as she brings the case against her side.
    const yaw = (commander.heading ?? 0) - startYaw;
    recovered.rotation.y = startYaw + Math.atan2(Math.sin(yaw), Math.cos(yaw)) * pull;
    recovered.rotation.x = 0.26 * Math.sin(Math.PI * pull);
    if (directClaim) recovered.translateZ(0.06 * (1 - pull));
  }
  let previousOwner: Payroll['caseOwner'] | undefined,
    onRail = false,
    read = false,
    readAge = Infinity,
    presenting = 0,
    beforeGuard = false,
    detained = 0,
    tiedAge = 0,
    freeing = 0,
    byRook = false,
    handover = 0,
    caseAge = 1,
    startYaw = 0,
    keyLift = 0,
    turn = 0,
    reaching = 0,
    standAside = 0,
    halt = 0,
    commandArm = 0,
    challengeAge = 0,
    reactionAge = 0,
    block = 0,
    escortRecoil = 0,
    brace = 0,
    arrival = 0,
    releaseAge = 0,
    leftReach = 0,
    rightReach = 0;
  const from = new Vector3(),
    target = new Vector3();
  let drawnBag = pay.bags[0];
  let previousPurses: number | undefined,
    oldTaken = false,
    playerTaking = false,
    winding = false,
    age = 1;
  const liftGate = prisonGate(prison.body, key);
  const tether = prisonerChain(stage);
  const mount = new Vector3();
  const direction = new Vector3(),
    up = new Vector3(0, 1, 0),
    forward = new Vector3(0, 0, 1);
  function cart(body: typeof pay.body, p: Point, points: Vector3[], yaw = east) {
    body.position.set(p.x, terrain.heightAt(p.x, p.z) + 0.5, p.z);
    body.rotation.y = yaw;
    grid?.wagon(body.position, points, commander.mounted, yaw);
  }
  // Roll around the line from shoulder to grip to clear the case without
  // pulling the hand off its contact point. Both axes are in torso space.
  function openElbow(wrist: Object3D, angle: number) {
    const shoulder = wrist.parent!;
    wrist.localToWorld(direction.set(0, -0.319, 0.084));
    shoulder.parent!.worldToLocal(direction).sub(shoulder.position).normalize();
    shoulder.rotateOnWorldAxis(direction, angle);
  }
  function drawOrders(carries: boolean, booked: boolean, rack: Point, bracePage = 0, overlap = 0) {
    register.visible = carries && presenting > 0.24;
    register.scale.y = MathUtils.smoothstep(presenting, 0.24, 0.95);
    register.rotation.z = MathUtils.smoothstep(presenting, 0.16, 0.96) * 1.2;
    orders.visible = previousOwner !== 'player';
    recovered.visible = !orders.visible && caseAge < 1.18;
    if (ctx.handling?.receiver === caseStart) {
      if (caseAge >= 0.68) ctx.handling = undefined;
      else ctx.handling.start = ctx.time - caseAge;
    }
    syncCase();
    if (!orders.visible) return;
    if (booked) {
      orders.position.set(rack.x, prison.body.position.y + 1.47, rack.z);
      orders.rotation.y = east;
    } else {
      const holder = carries ? tomas.person : clerk.person;
      holder.hand.localToWorld(orders.position.set(0, -0.319, 0.084));
      orders.rotation.y =
        holder.root.rotation.y - (carries ? east * MathUtils.smoothstep(presenting, 0, 0.56) : 0);
    }
    if (overlap && !booked) {
      const yaw = Math.atan2(handleAxis.x, handleAxis.z) - orders.rotation.y;
      orders.rotation.y += Math.atan2(Math.sin(yaw), Math.cos(yaw)) * overlap;
      orders.translateZ((carries ? 0.046 : -0.046) * overlap);
    }
    // A finger follows the unrolling paper. Use its actual moving corner.
    if (register.visible && bracePage > 0) {
      pageEdge.position.z = 0.164 + 0.29 * (1 - bracePage);
      support(pageEdge, bracePage);
      openElbow(tomas.person.otherHand, -1.24 * bracePage);
    }
    if (!carries && caseAge < 0.24) {
      const pass = MathUtils.smoothstep(caseAge, 0, 0.24);
      orders.position.lerp(caseStart, 1 - pass);
      orders.position.y += (booked ? 1.1 : 0.16) * Math.sin(Math.PI * pass);
      const yaw = orders.rotation.y - startYaw;
      orders.rotation.y = startYaw + Math.atan2(Math.sin(yaw), Math.cos(yaw)) * pass;
    }
  }
  function contactFor(faction: 'Watch' | 'Army' | 'Merchant', mill = false) {
    const merchant = faction === 'Merchant';
    const person = merchant
      ? actor(
          mill ? 0xb98037 : 0x127768,
          0xb47451,
          false,
          false,
          'parent',
          faces?.grainDriver?.clone(),
        )
      : faction === 'Army'
        ? actor(0x972918, 0xb47451, true, false, 'captain', faces?.collector?.clone())
        : actor(blue, 0xb47451, true, false, 'escort', faces?.guard?.clone());
    if (faction === 'Watch') watchShield(person.otherHand);
    person.patrol();
    if (merchant) person.otherHand.name = 'MerchantStopArm';
    const dispatch = part(
      person.hand,
      (b) => {
        b.rod(0xffedc8, [-0.24, 0, 0], [0.24, 0, 0], 0.054, 0.054, 16);
        for (const x of [-0.13, 0.13]) {
          b.rod(red, [x - 0.024, 0, 0], [x + 0.024, 0, 0], 0.058);
          b.rod(brass, [x, 0, 0.045], [x, 0, 0.07], 0.029);
        }
        if (merchant) {
          // A folded ribbon and wax stamp leave the opposite binding free to grip.
          b.rod(red, [0.13, 0, 0.05], [0.17, 0, 0.19], 0.026, 0.021, 6);
          b.rod(red, [0.17, -0.023, 0.19], [0.17, 0.023, 0.19], 0.053, 0.053, 12);
          b.rod(brass, [0.17, -0.025, 0.19], [0.17, 0.025, 0.19], 0.028);
        }
      },
      0,
      merchant ? -0.319 : -0.625,
      0.084,
    );
    dispatch.name = 'WarehouseDispatch';
    const contact = resident(faction + 'WarehouseContact', person);
    if (!merchant) return { ...contact, checkSeal: undefined };
    const binding = new Group();
    binding.position.x = -0.13;
    dispatch.add(binding);
    const steady = reachGrip(person.otherHand);
    function checkSeal(weight: number) {
      // Draw the roll across the chest before the free hand meets the binding.
      person.hand.parent!.rotation.y -= 0.34 * weight;
      person.hand.rotation.x -= 0.62 * weight;
      steady(binding, weight);
      openElbow(person.otherHand, -0.86 * weight);
    }
    return { ...contact, checkSeal };
  }
  const contactsByFaction = new Map<string, ReturnType<typeof contactFor>>();
  // Warm the Watch shield and dispatch shadows under the loading screen.
  const watch = contactFor('Watch');
  contactsByFaction.set('Watch', watch);
  fittings.push(() => watch.person.root.removeFromParent());
  let contact: ReturnType<typeof contactFor> | undefined;
  let crew: typeof contact;
  let passageAge = 0,
    checking = 0,
    release = 0;

  function inView(u: number, v: number) {
    target.set(u, terrain.heightAt(u, v) + 1, v).project(ctx.camera);
    return Math.abs(target.x) < 1.13 && Math.abs(target.y) < 1.25 && Math.abs(target.z) <= 1;
  }

  // After the crossing conversation the freed man no longer has a street
  // interaction. Transfer his rig while the rider is away from both marks.
  function merchantPassage(s: Payroll, dt: number) {
    if (!s.freed || !s.informed) return false;
    const { x, z } = warehouseLoad;
    if (!crew) {
      const rider = commander.position;
      if (Math.hypot(rider.x - westCrossing.x, rider.z - westCrossing.z) < 11) return false;
      if (ctx.camera && !reset) {
        if (inView(s.marcus.x, s.marcus.z) || inView(x - 1, z + 3.6)) return false;
      }
      crew = contactsByFaction.get('Merchant') ?? contactFor('Merchant');
      contactsByFaction.set('Merchant', crew);
      stage.add(crew.person.root);
      marcus.person.resetStride();
      marcus.person.root.position.set(x - 0.58, 0, z + 3.55);
      marcus.person.root.rotation.y = -east;
    }
    const allowed = s.load === 'passage';
    const refused = s.load === 'evidence';
    if (allowed || refused) passageAge += dt;
    const beat = (a: number, b: number) => MathUtils.smoothstep(passageAge, a, b);
    const bar = refused ? beat(0.08, 0.48) - beat(1.62, 2.38) : 0;
    const yieldLane = allowed ? beat(0.19, 0.98) : 0;
    const waveThrough = yieldLane * (1 - beat(1.95, 2.64));
    // Tomas shows the register. Answer with the sealed dispatch, then take
    // the rear corner of the load, clear of the mare's turn.
    const answer =
      MathUtils.smoothstep(vouchTime, 0.32, 0.87) - MathUtils.smoothstep(vouchTime, 1.68, 2.35);
    const moveAside = MathUtils.smoothstep(vouchTime, 1.48, 2.71);
    const attempt = beat(0, 0.56);
    const leave = allowed ? beat(0.55, 3.87) : 0;
    const recoil = refused ? beat(0.67, 1.12) : 0;
    const turnBack = refused ? beat(1.05, 1.82) : 0;
    const retreat = refused ? beat(1.16, 2.75) : 0;
    // Marcus takes the same first step either way. The merchant either
    // fills the gap with his body and dispatch or steps clear of the lane.
    crew.place(
      mount.set(x - 2.05 + 0.12 * bar - moveAside, 0, z + 3.03 + 0.52 * bar - 0.42 * yieldLane),
      east - 1.82 * yieldLane - 0.24 * answer,
      dt,
      0.45 + 1.03 * waveThrough + bar * 1.14 + 1.8 * answer,
      0.57 + bar * 0.78 + 1.84 * answer,
      true,
    );
    if (bar && (dt > 0 || reset)) {
      const forearm = crew.person.otherHand;
      // The ordinary pose resets both rotations before each new frame.
      // Bend the elbow upward into a stop signal, then sweep him back.
      forearm.parent!.rotation.z -= bar * 0.55;
      forearm.rotation.x -= bar * 0.94;
      forearm.rotation.z -= bar * beat(0.58, 1.13) * 0.44;
      crew.person.hand.parent!.rotation.z -= bar * 0.38;
    }
    // Once the rider leaves, Marcus is in hiding or under escort. Keep his
    // final step visible, then retire the yard actor and its civilian collider.
    const traveler = marcus.person.root;
    if ((dt > 0 || reset) && (vouchTime || traveler.parent)) {
      const speaker = vouchTime > 0 ? s.tomas : traveler.position;
      crew.person.watch(speaker.x, speaker.z, 0.85);
    }
    if (!traveler.parent) return true;
    if (
      dt > 0 &&
      passageAge >= 4 &&
      ctx.camera &&
      traveler.position.distanceToSquared(commander.position) > 100 &&
      !inView(traveler.position.x, traveler.position.z)
    ) {
      traveler.removeFromParent();
      return true;
    }
    marcus.place(
      mount.set(
        x - 0.58 - 0.44 * (attempt - recoil) - 3.51 * leave + 1.73 * retreat,
        0,
        z + 3.55 + 0.48 * (allowed ? beat(0.56, 1.76) : 0) + 2.12 * retreat,
      ),
      -east + 2.94 * turnBack,
      dt,
      0.7 * (recoil - turnBack),
      0,
      refused || passageAge < 0.94,
    );
    if (dt > 0 || reset) {
      const blocker = crew.person.root.position;
      const look = beat(0, 0.34);
      marcus.person.watch(commander.position.x, commander.position.z, 0.76 * (1 - look));
      marcus.person.watch(blocker.x, blocker.z, look - beat(0.96, 1.48), 0.15 * bar);
    }
    return true;
  }
  function fastenTether(end: Vector3) {
    direction.subVectors(end, tether.position);
    tether.scale.z = direction.length();
    tether.quaternion.setFromUnitVectors(forward, direction.normalize());
  }
  // In a live street transfer the prisoner stays at the wagon. Standalone
  // operations without a retained street stage the exchange at the warehouse.
  function tradeCustody(freed: boolean, dt: number) {
    if (freed) releaseAge += dt;
    const beat = (a: number, b: number) => MathUtils.smoothstep(releaseAge, a, b);
    const unlock = beat(0.08, 0.39) - beat(0.62, 0.95);
    const drop = beat(0.58, 0.89);
    const clear = beat(0.66, 1.4);
    const street = streetCustody.get(ctx);
    // Stage the wrist, key and footsteps in the wagon's frame. At Riverside
    // Marcus must pass both guards and walk back out through the gate.
    const angle = street ? street.cart.rotation.y - east : 0;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const intake = street && street.cart.position.z < -4;
    const along = intake ? 5 * pace(releaseAge, 1.38, 4.4) : 2.35 * beat(0.89, 3.1);
    const side = intake ? 0.48 * beat(0.89, 1.65) : (street ? 1.35 : 0.58) * beat(0.89, 1.93);
    const wave = intake
      ? beat(4.4, 4.82) - beat(5.05, 5.4)
      : beat(2.65, 3.18) - beat(3.42, 3.96);
    const x = street?.captive.position.x ?? warehouseLoad.x - 0.58;
    const z = street?.captive.position.z ?? warehouseLoad.z + 3.55;
    const post = street?.guard.position;
    const captive = marcus.person.root.position;
    const turn = beat(0, 0.34);
    const facing = street?.captive.rotation.y ?? -east;
    const toGuard = MathUtils.lerp(facing, angle - east, turn);
    marcus.place(
      mount.set(x - along * cos + side * sin, 0, z + along * sin + side * cos),
      toGuard + 0.45 * beat(0.69, 1.13) - (intake ? 0.99 * beat(4.29, 4.95) : 0),
      dt,
      0,
      1.67 * wave,
      releaseAge < 1.1,
    );
    if (street && releaseAge < 0.66) {
      marcus.person.root.rotation.y = toGuard;
      captive.y = MathUtils.lerp(street.captive.position.y, captive.y, turn);
    }
    shoulders.rotation.set(0, 0, 0);
    shoulders.position.x = 0;
    // Step around the wheel from the western handoff post to the chain.
    const arc = intake ? Math.sin(unlock * Math.PI) : 0;
    guard.place(
      mount.set(
        MathUtils.lerp(post?.x ?? x - 1.13, x - 0.87 * cos - 0.095 * sin, unlock) - 0.27 * arc -
          (0.19 * cos + 0.6 * sin) * clear,
        0,
        MathUtils.lerp(post?.z ?? z - 0.095, z + 0.87 * sin - 0.095 * cos, unlock) + 0.14 * arc +
          (0.19 * sin - 0.6 * cos) * clear,
      ),
      (intake ? MathUtils.lerp(east, Math.PI, unlock) : street?.guard.rotation.y ?? east) - 1.75 * beat(1.38, 2.46),
      dt,
      0.23 + 1.43 * unlock,
      0.92 - 0.71 * drop,
      true,
    );
    if (dt > 0 || reset) {
      marcus.person.detain(1 - drop);
      marcus.person.watch(commander.position.x, commander.position.z, 0.8 * (1 - clear));
      guard.person.watch(captive.x, captive.z, 0.93, 0.41 * unlock);
      keyArm.rotation.y = 0;
    }
    key.visible = true;
    key.quaternion.copy(keyArm.quaternion).invert();
    key.rotateY(0.14 + 1.72 * beat(0.4, 0.57));
    tether.visible = marcus.person.root.visible && drop < 1;
    if (tether.visible) {
      marcus.person.hand.localToWorld(tether.position.set(0, -0.22, 0.072));
      if (street) street.cart.localToWorld(target.set(0, 0.787, -0.815));
      else guard.person.hand.localToWorld(target.set(0, -0.625, 0.084));
      tether.position.lerp(target, drop);
      tether.position.y -= 0.35 * Math.sin(drop * Math.PI);
      fastenTether(target);
    }
  }
  let checkAge = 0,
    signal = 0;
  // The ride update sets the visible body's yaw afresh each frame. Turn
  // only that body, leaving travel, horse and follow camera on their heading.
  let body: Object3D | undefined, attention = 0, facing = 0;
  function watchWork(dt: number) {
    const stroke = hands.stroke;
    if (reset) attention = 0;
    if (!stroke && !attention) return;
    if (!body && hand) {
      let joint = hand;
      while (joint.parent && joint.parent !== ctx.scene) joint = joint.parent;
      if (joint.parent === ctx.scene && joint !== hand) body = joint;
    }
    if (!body) return;
    attention = MathUtils.clamp(attention + dt / (stroke ? 0.32 : -0.42), 0, 1);
    if (stroke) {
      const focus = stroke.work === 'take' ? orders.position : stroke.work === 'present' ? guard.person.root.position : lots[stroke.lot];
      facing = Math.atan2(focus.x - commander.position.x, focus.z - commander.position.z);
    }
  }
  // Pose the arm during the stroke, while the clerk still has the handle.
  // Apply the body turn before the ride solves the elbow in local space.
  let directClaim = false;
  const exchangeGrip = new Vector3();
  const offeredAt = new Vector3();
  const exchangeTurn = { x: 0, z: 0, yaw: 0 };
  function workTurn(heading: number) {
    const yaw = facing - heading;
    const limit = commander.mounted ? 0.52 : Math.PI;
    return MathUtils.clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)), -limit, limit)
      * MathUtils.smoothstep(attention, 0, 1);
  }
  function reachAcross() {
    const stroke = hands.stroke;
    const taking = stroke?.work === 'take';
    const paying = stroke?.work === 'present' && slip.visible;
    if (ctx.handling && ctx.handling.cartOffset !== exchangeTurn) return;
    exchangeTurn.yaw = workTurn(commander.heading);
    if (!attention || (!taking && !paying && stroke)) {
      if (ctx.handling?.receiver === exchangeGrip) ctx.handling = undefined;
      return;
    }
    if (!ctx.handling && (taking || paying)) {
      ctx.handling = { action: 'purse-right', start: ctx.time, receiver: exchangeGrip, cartOffset: exchangeTurn };
    }
    if (ctx.handling?.receiver !== exchangeGrip) return;
    if (taking) orders.localToWorld(exchangeGrip.set(0, 0, -0.06));
    if (paying) exchangeGrip.copy(toGrip);
    ctx.handling.start = ctx.time - 0.25 * attention;
  }
  // Read the live grip again after the horse and arms have advanced for this frame.
  function syncPurse(afterRide = true) {
    if (afterRide && attention && body) {
      if (ctx.handling?.cartOffset === exchangeTurn) body.rotation.y = commander.heading + exchangeTurn.yaw;
      else body.rotation.y += workTurn(body.rotation.y);
    }
    if (afterRide && hand && ctx.handling?.cartOffset === exchangeTurn) {
      if (ctx.handling.receiver === exchangeGrip && !slip.visible) {
        caseGrip.get(hand)?.(exchangeGrip, MathUtils.smoothstep(attention, 0, 0.95));
      } else if (directClaim && ctx.handling.receiver === caseStart) {
        caseGrip.get(hand)?.(caseStart, 1 - MathUtils.smoothstep(caseAge, 0.28, 0.6));
      }
    }
    if (afterRide && slip.visible && hand) {
      hand.localToWorld(fromGrip.set(0, 8, 0));
      const give = hands.stroke?.work === 'present' ? hands.stroke.amount : 0;
      slip.position.lerpVectors(fromGrip, toGrip, MathUtils.smoothstep(give, 0.7, 1));
    }
    ledger.sync();
    if (afterRide && recovered.visible) syncCase();
    lace.visible = overRim.visible = snare.visible = false;
    if (paid && (!afterRide || payAge <= 0.44)) {
      if (payAge <= 0.42) giverGrip();
      const pass = MathUtils.smoothstep(payAge, 0.24, 0.42);
      const stow = MathUtils.smoothstep(payAge, 0.53, 0.82);
      if (payAge < 0.82) forearm.localToWorld(received.set(0, -0.319, 0.084));
      else beltLoop.getWorldPosition(received);
      neck.lerpVectors(paidFrom, received, pass);
      // At the edge of reach the two palms cannot meet. Rook takes the
      // far end of the same drawcord before hauling in the weighted pouch.
      if (payAge > 0.105 && payAge < 0.42) {
        rim.lerpVectors(paidFrom, received, MathUtils.smoothstep(payAge, 0.105, 0.24));
        stretch(lace, neck, rim);
      }
      payment.scale.setScalar(MathUtils.lerp(1, 0.72, stow));
      payment.rotation.set(0.12 * Math.sin(Math.PI * pass), rook.person.root.rotation.y, 0);
      payment.position
        .copy(neck)
        .sub(direction.set(0, 0.25 * payment.scale.y, 0).applyQuaternion(payment.quaternion));
    }
    if (playerTaking && age < purseTake.stow) {
      // Veyra's hand bone starts at the wrist and uses centimetres.
      if (purseHand) purseHand.localToWorld(grip.set(0, 8, 0));
      else grip.copy(commander.position).add(target.set(0, commander.mounted ? 1.87 : 1, 0.24));
      drawnBag.getWorldPosition(from);
      from.y += 0.25;
      const pull = MathUtils.smoothstep(age, purseTake.lift, purseTake.receive);
      // The arrest leaves Veyra behind the wagon on foot. Route the line
      // over the first rim it actually crosses, including the short rear lip.
      const axle = pay.body.position;
      const dx = grip.x - from.x,
        dz = grip.z - from.z;
      const end = dx ? (axle.x + Math.sign(dx) * 0.587 - from.x) / dx : Infinity;
      const side = dz ? (axle.z + (dz > 0 ? 0.43 : -0.41) - from.z) / dz : Infinity;
      rim.lerpVectors(from, grip, Math.min(1, end, side));
      // Raise the loop smoothly near the tall lid without snapping as the
      // moving wrist crosses the centreline behind the chest.
      const lid = MathUtils.smoothstep(rim.z - axle.z, 0.21, 0.4);
      rim.y = Math.max(rim.y, axle.y + 1.25 + 0.69 * lid);
      // The loose end leaves the hand and catches the purse before the pull.
      const cast = MathUtils.smoothstep(age, 0.12, purseTake.catch);
      const first = from.distanceTo(rim);
      const second = rim.distanceTo(grip);
      const travel = (1 - cast + pull) * (first + second);
      if (travel < first) {
        neck.lerpVectors(from, rim, travel / first);
        stretch(lace, neck, rim, 'inside');
        stretch(overRim, rim, grip, 'outside');
      } else {
        neck.lerpVectors(rim, grip, second ? (travel - first) / second : 1);
        stretch(lace, neck, grip, 'outside');
      }
      snare.visible = age > 0.12 && age < purseTake.receive;
      snare.position.copy(neck);
      snare.scale.setScalar(0.81 + 0.57 * Math.sin(Math.PI * cast));
      // Let the load trail the knot, pivoting about the drawstring.
      const stow = MathUtils.smoothstep(age, 0.94, purseTake.stow);
      const swing = Math.sin(pull * Math.PI) * (0.49 - 0.74 * pull);
      transfer.rotation.set(0, east * (1 + pull), 0);
      direction.subVectors(grip, from);
      direction.y = 0;
      direction.normalize().multiplyScalar(swing);
      direction.y = 1;
      transfer.quaternion.premultiply(inverse.setFromUnitVectors(up, direction.normalize()));
      transfer.scale.setScalar(1 - 0.74 * stow);
      transfer.position
        .copy(age < purseTake.catch ? from : neck)
        .addScaledVector(direction, -0.25 * transfer.scale.y);
    }
    if (playerTaking && age < purseTake.receive) return 'taking';
    if (paid && payAge < 0.44) return 'paying';
  }
  let vouchTime = 0, offered = 0;
  const draw = (
    s: Payroll,
    dt: number,
    loaded = false,
    order?: RouteOperation['order'],
    atHollow = false,
    atBarrier = false,
    ordersRaised = false,
    split?: RouteOperation['split'],
  ) => {
    // Once the brothers leave for the Hollow, retire their street bodies and collisions together.
    marcus.person.root.visible = !atHollow;
    tomas.person.root.visible = !atHollow && !atBarrier;
    // A replay replaces the simulation object and reuses this rig and its
    // colliders. Never interpolate an old grip or heading into the new run.
    reset = run !== s;
    if (reset) {
      run = s;
      paid = s.watchGold > 0 && !s.delivered;
      payAge = 1;
      checkAge = signal = checking = release = 0;
      passageAge = s.load === 'evidence' || s.load === 'passage' ? 4 : 0;
      crew?.person.root.removeFromParent();
      crew = undefined;
      contact?.person.root.removeFromParent();
      contact = undefined;
      if (s.entry) {
        stage.removeFromParent();
        const faction =
          s.entry === 'escort'
            ? 'Army'
            : s.entry === 'trade' || s.entry === 'mill'
              ? 'Merchant'
              : 'Watch';
        // Keep the mill dispatcher distinct from the teal loaders, including after a replay.
        const key = s.entry === 'mill' ? 'Mill' : faction;
        contact = contactsByFaction.get(key) ?? contactFor(faction, s.entry === 'mill');
        contactsByFaction.set(key, contact);
        site.add(contact.person.root);
      } else if (!stage.parent) site.add(stage);
      // Return the same actors and chain to the wagon on a payroll replay.
      const custody = s.entry === 'trade' ? site : stage;
      custody.add(marcus.person.root, guard.person.root, tether);
      const records =
        s.entry && (s.entry !== 'expose' || canReadCase(s) || s.caseOwner === 'player')
          ? site
          : stage;
      records.add(clerk.person.root, orders, recovered, caseLine);
      recovered.visible = caseLine.visible = false;
      caseHand = undefined;
      slip.visible = false;
      previousOwner = undefined;
      previousPurses = undefined;
      oldTaken = playerTaking = winding = onRail = false;
      age = 1;
      caseAge = Infinity;
      directClaim = false;
      handover = 0;
      read = s.readCase;
      readAge = Infinity;
      presenting = 0;
      beforeGuard = false;
      vouchTime = order === 'tomas' ? 3 : 0;
      detained = s.captured ? 1 : 0;
      tiedAge = s.captured ? 2 : 0;
      freeing = 0;
      byRook = false;
      keyLift = leftReach = rightReach = time = 0;
      standAside = reaching = 0;
      // A restored lock must agree with the saved wrist, including a partly turned key.
      // Trade saves record a completed handoff, without a payroll lock timer.
      releaseAge = s.entry === 'trade' && s.freed ? 6 : releaseTime(s);
      commandArm = halt = brace = arrival = 0;
      challengeAge = reactionAge = block = escortRecoil = 0;
    }
    time += dt;
    // Street walkers derive their frame delta from this clock across replays.
    ctx.payrollTime = (ctx.payrollTime ?? 0) + dt;
    actFaces(ctx.scene, time);
    const hero = commander.position;
    // Bone-space grips survive dismounts and the bob of a moving saddle.
    if (!hand) {
      const rig = (ctx.scene.getObjectByName('char1') as SkinnedMesh | undefined)?.skeleton;
      hand = rig?.getBoneByName('RightHand');
      leftHand = rig?.getBoneByName('LeftHand');
    }
    if (ctx.handling?.action.startsWith('purse-') && reset) ctx.handling = undefined;
    watchWork(dt);
    if (hand) hand.getWorldPosition(grip);
    else grip.copy(hero).add(target.set(0, commander.mounted ? 1.87 : 1, 0.24));
    const { warehouseLoad, intakeDesk, yardLots: nextLots } = payrollYard(s);
    if (lots !== nextLots) {
      freight.clear();
      lots = nextLots;
      crate = weaponsCrate(ctx, freight, hands, lots);
    }
    const crateMotion = crate(s, dt, loaded, hero, reset);
    const carries = s.caseOwner === 'tomas';
    const rack = intakeCase(s);
    const booked = !s.entry && s.caseOwner === 'intake' && rack === intakeRail;
    if (previousOwner && (previousOwner !== s.caseOwner || booked !== onRail)) {
      caseStart.copy(orders.position);
      startYaw = orders.rotation.y;
      caseAge = 0;
      if (s.caseOwner === 'player') {
        sourceHand = onRail
          ? undefined
          : previousOwner === 'tomas'
            ? tomas.person.hand
            : clerk.person.hand;
        const reached = ctx.handling?.receiver === exchangeGrip;
        directClaim = reached;
        if (reached) {
          caseStart.copy(exchangeGrip);
          caseAge = 0.24 * attention;
          ctx.handling = { action: 'purse-right', start: ctx.time - caseAge, receiver: caseStart, cartOffset: exchangeTurn };
        }
        const left = !reached && leftOfRider(caseStart);
        caseHand = left ? (leftHand ?? hand) : hand;
        if (!ctx.handling?.action.startsWith('purse-'))
          ctx.handling = {
            action: left ? 'purse-left' : 'purse-right',
            start: ctx.time,
            receiver: caseStart,
          };
      }
    }
    onRail = booked;
    previousOwner = s.caseOwner;
    caseAge += dt;
    // The family desk is shared by the street and warehouse encounters.
    ledger.draw(s, dt, reset, hand, leftHand);
    if (contact) {
      if (s.load !== 'sealed') checkAge += dt;
      const step = MathUtils.smoothstep(checkAge, 0, 0.68);
      const trade = s.entry === 'trade';
      const point = mount.set(
        warehouseLoad.x - (trade ? 4.04 : 1.6),
        hero.y,
        warehouseLoad.z + (trade ? 4.77 : 3.95) - step * 0.56,
      );
      const greeting = Math.max(0, 1 - MathUtils.smoothstep(point.distanceToSquared(hero), 10, 50));
      // Follow only the cart in the yard. A recall removes the order instantly,
      // so ease the arms back down without waiting for a new transfer clock.
      const cart = split && split.distance < 8 ? handcart(split) : undefined;
      const check =
        split?.phase === 'loading'
          ? MathUtils.smoothstep(split.lift, 0, 0.4) - MathUtils.smoothstep(split.lift, 1.12, 1.57)
          : 0;
      checking = reset ? check : MathUtils.damp(checking, check, 26, dt);
      const send =
        cart && split && (split.phase === 'loading' || split.phase === 'moving')
          ? MathUtils.smoothstep(split.lift, 1.33, 2) *
            (1 - MathUtils.smoothstep(split.distance, 0.9, 4))
          : 0;
      release = reset ? send : MathUtils.damp(release, send, 15, dt);
      if (reset && split) signal = 0.45;
      signal = MathUtils.damp(
        signal,
        s.load === 'sealed'
          ? 0.85 * greeting
          : s.load === 'passage'
            ? s.entry === 'mill' && loaded
              ? 0.45
              : 1.85
            : s.load === 'open'
              ? 1.29
              : 0.48,
        8,
        dt,
      );
      // The dispatcher stays at her post. Lead the departing cart with the
      // empty arm, then turn back to the load instead of tracking a distant rider.
      const onDuty = s.entry === 'mill' && loaded && s.load === 'passage';
      const focus = onDuty || s.load === 'open' ? warehouseLoad : hero;
      const facing = toward(point, focus);
      contact.place(
        point,
        cart ? MathUtils.lerp(facing, cart.yaw, release) : facing,
        dt,
        0.56 + 1.07 * release,
        MathUtils.lerp(signal, 1.06, checking) + 1.58 * release,
        true,
        s.entry === 'mill' ? 3.6 : Infinity,
      );
      if (dt > 0 || reset) {
        if (checking > 0.001) contact.checkSeal?.(checking);
        if (release > 0.001) {
          const arm = contact.person.otherHand;
          // Open the elbow and lean from the waist without moving the civilian collider.
          arm.rotation.x += 0.35 * release;
          const torso = arm.parent!.parent!;
          torso.rotation.x -= 0.16 * release;
          torso.position.z += 0.71 * 0.16 * release;
        }
        const look = cart ?? (onDuty ? warehouseLoad : hero);
        contact.person.watch(look.x, look.z, 0.78, 0.48 * checking + 0.16 * release);
        if (onDuty && !cart && greeting) contact.person.watch(hero.x, hero.z, 0.85 * greeting);
      }
      if (trade) {
        tradeCustody(s.freed, dt);
        if (bookingPhase(s) === 'secured') {
          marcus.person.root.visible = false;
          tether.visible = false;
        }
        slip.visible = bookingPhase(s) === 'claim' && !!s.booking &&
          Math.hypot(hero.x - s.booking.guard.x, hero.z - s.booking.guard.z) < 3;
        if (slip.visible) {
          const extension = hands.stroke?.work === 'present' ? hands.stroke.amount : 0;
          guard.person.otherHand.rotation.x -= 0.65 * extension;
          anchor('present', -1, fromGrip, toGrip);
          slip.position.lerpVectors(fromGrip, toGrip, extension);
          slip.rotation.set(0.4, facing, -0.16);
        }
      }
      if (orders.parent !== site) return crateMotion;
      // The witness can skip intake. Once the seal breaks, the clerk keeps the case.
      const handing =
        canReadCase(s) ||
        needsList(s) ||
        (s.entry !== 'expose' && s.load === 'evidence' && s.caseOwner === 'intake');
      offered = reset ? 0 : MathUtils.damp(offered, hands.stroke?.work === 'take' ? hands.stroke.amount : 0, 16, dt);
      // Turn and step up to the visitor instead of offering through a fixed
      // point on the desk. Keep the two grips within one natural arm span.
      const meet = MathUtils.smoothstep(offered, 0, 0.8);
      const dx = hero.x - intakeDesk.x, dz = hero.z - intakeDesk.z;
      const bearing = Math.atan2(dx, dz) - 0.37;
      const approach = meet * Math.max(0, 1 - 0.94 / Math.max(0.01, Math.hypot(dx, dz)));
      offeredAt.set(intakeDesk.x + dx * approach, 0, intakeDesk.z + dz * approach);
      clerk.place(
        offeredAt, Math.atan2(Math.sin(bearing), Math.cos(bearing)) * meet,
        dt,
        0,
        handing
          ? 1.21 + offered * 0.5
          : s.caseOwner === 'player'
            ? 1.21 * (1 - MathUtils.smoothstep(caseAge, 0.16, 0.52))
            : 0.45,
      );
      if (dt > 0 || reset) clerk.person.watch(hero.x, hero.z, 0.78);
      drawOrders(carries, booked, rack);
      reachAcross();
      return crateMotion;
    }
    const bearing = payCartBearing(s.wagon);
    cart(pay.body, s.wagon, payContacts, bearing);
    cart(prison.body, s.prison, prisonContacts);
    pay.roll(s.wagon.x + 254);
    prison.roll(s.prison.x + 232);
    for (let i = 0; i < 3; i++) pay.bags[i].visible = i >= 3 - s.purses;
    const reachCase = carries ? 1 - MathUtils.smoothstep(caseAge, 0.18, 0.49) : 0;
    // Tomas keeps the original. Lift it for Veyra, then show it to the jailer
    // only if she actually challenges the names with him beside the wagon.
    if (s.readCase && !read) readAge = 0;
    read = s.readCase;
    readAge += dt;
    const challenging = read && carries && s.inspecting && !s.counted;
    const atDeal =
      s.freed &&
      s.informed &&
      Math.hypot(s.tomas.x - witnessPost.x, s.tomas.z - witnessPost.z) < 0.13;
    // The rider can keep signalling after issuing the order. Sustain the
    // raised register through that gesture, without holding up the convoy.
    if (atDeal && order === 'tomas') {
      const holding = ordersRaised && vouchTime >= 0.35 && vouchTime < 0.87;
      vouchTime += dt * (holding ? 0.24 : 1);
    }
    const vouch =
      MathUtils.smoothstep(vouchTime, 0, 0.35) * (1 - MathUtils.smoothstep(vouchTime, 1.06, 1.62));
    const showing =
      atDeal && ((!loaded && (s.load === 'open' || s.load === 'evidence')) || vouch > 0);
    const sharing = read && carries && !s.captured && (challenging || readAge < 1.35 || showing);
    presenting = MathUtils.clamp(presenting + (sharing ? 1 : -1) * dt * 2.5, 0, 1);
    // Lower the page toward the guard before turning back to the rider.
    if (challenging || !presenting || !carries) beforeGuard = challenging;
    detained = MathUtils.damp(detained, s.captured ? 1 : 0, s.captured ? 13 : 8, dt);
    const reachPurse = !playerTaking && s.tomasGold ? 1 - MathUtils.smoothstep(age, 0.23, 0.51) : 0;
    leftReach = MathUtils.damp(leftReach, 1.11 * reachPurse, 19, dt);
    const lift = Math.max(0.28 * reachCase, presenting * 1.12);
    rightReach = MathUtils.damp(rightReach, carries ? 0.63 + lift : 0, 19, dt);
    if (leftReach < 0.001) leftReach = 0;
    if (rightReach < 0.001) rightReach = 0;
    // Tomas catches the handle as the clerk strides past. Use both actual
    // shoulder sockets so the case never travels through empty space.
    const approach =
      s.job === 'case' && s.caseOwner === 'clerk'
        ? 1 -
          MathUtils.smoothstep(Math.hypot(s.clerk.x - s.tomas.x, s.clerk.z - s.tomas.z), 1.1, 1.9)
        : 0;
    // If called off, let both shoulders unwind with the case still in the clerk's palm.
    handover = s.caseOwner === 'clerk' && !s.captured ? Math.max(approach, handover - 6 * dt) : 0;
    const exchange =
      carries && !s.captured ? 1 - MathUtils.smoothstep(caseAge, 0.06, 0.26) : handover;
    const threat = s.captured && !s.covered && !s.pursuit;
    // Watch the retreating escort until the rider comes close enough to take the cord.
    const ticks = s.captured ? (s.untieTicks ?? 0) : 0;
    if (ticks) byRook = s.untieBy === 'rook';
    // The player can release and regrip without a one-frame snap to idle.
    freeing = Math.max(ticks, Math.min(36, freeing) - dt * 88);
    const cutting = freeing > 0 && byRook;

    const catchTie = MathUtils.smoothstep(freeing, 18, 36);
    const strain = MathUtils.smoothstep(freeing, 36, 48) - MathUtils.smoothstep(freeing, 48, 54);
    tiedAge = s.captured ? tiedAge + dt : detained > 0.01 ? tiedAge : 0;
    const guarded =
      s.captured && s.covered && Math.hypot(s.tomas.x - hero.x, s.tomas.z - hero.z) > 2.6;
    const jailerAt = jailerPost(s);
    const look =
      freeing > 0
        ? cutting
          ? s.rook
          : hero
        : exchange
          ? s.clerk
          : threat || guarded
            ? s.escort
            : beforeGuard
              ? jailerAt
              : crew && vouchTime > 0 && vouchTime < 2.35
                ? crew.person.root.position
                : atDeal && !loaded && s.load !== 'sealed'
                  ? warehouseLoad
                  : hero;
    // Carry momentum through the about-face. A repeated position between
    // simulation ticks must not pull the carrier back toward the clerk.
    const pivoting = carries && !s.captured && caseAge < 0.55;
    tomas.place(
      s.tomas,
      pivoting ? tomas.person.root.rotation.y : toward(s.tomas, look),
      dt,
      leftReach + 2.32 * vouch,
      rightReach,
      presenting > 0.1,
      ticks ? 6 : detained > 0.02 || (atDeal && vouchTime > 0) ? 5 : pivoting ? 9 : Infinity,
    );
    personal.visible = s.tomasGold > 0;
    const clutch = reachCase * MathUtils.smoothstep(caseAge, 0.03, 0.16);
    clerk.place(s.clerk, east, dt, 0.94 * clutch, s.caseOwner === 'clerk' ? 0.48 : 0);
    let bracePage = 0;
    if (dt > 0 || reset) {
      tomas.person.detain(detained);
      if (detained > 0.01) {
        // Keep wrists low through the interception. Strain once against the cord, then ease.
        const tug =
          MathUtils.smoothstep(tiedAge, 0.58, 0.91) *
          (1 - MathUtils.smoothstep(tiedAge, 1.08, 1.75));
        const raise =
          detained *
          MathUtils.lerp(
            -0.28 + 0.5 * MathUtils.smoothstep(tiedAge, 0.36, 0.64) + 0.39 * tug,
            0.48 + 0.235 * strain,
            MathUtils.smoothstep(freeing, 0, 30),
          );
        tomas.person.hand.parent!.rotation.x -= raise;
        tomas.person.otherHand.parent!.rotation.x -= raise;
        const offer = detained * (0.57 + 0.09 * strain) * MathUtils.smoothstep(freeing, 8, 32);
        tomas.person.hand.rotation.x += offer;
        tomas.person.otherHand.rotation.x += offer;
      }
      // Draw the handle in before the other arm reaches. At full extension
      // the loose edge falls well beyond the opposite fingertips.
      const show =
        carries && !exchange && !s.captured ? MathUtils.smoothstep(presenting, 0, 0.73) : 0;
      if (show) {
        snatch(highHandle, show);
        openElbow(tomas.person.hand, 2.17 * Math.pow(show, 0.58));
      }
      bracePage =
        show *
        MathUtils.smoothstep(presenting, 0.25, 0.96) *
        (1 - MathUtils.smoothstep(vouch, 0, 0.24));
      tomas.person.watch(
        look.x,
        look.z,
        0.78,
        exchange * 0.19 + show * (beforeGuard ? 0.04 : 0.15),
      );
      if (exchange) {
        // Turn the tunics around the waist, leaving hips and planted feet in place.
        const pull = tomas.person.hand.parent!.parent!,
          resist = clerk.person.hand.parent!.parent!;
        pull.rotation.y -= 0.48 * exchange;
        pull.rotation.x += 0.15 * exchange;
        pull.position.z -= 0.71 * 0.15 * exchange;
        resist.rotation.y += 0.63 * exchange;
        resist.rotation.x -= 0.08 * exchange;
        resist.position.z += 0.71 * 0.08 * exchange;
        clerk.person.hand.parent!.getWorldPosition(clerkShoulder);
        tomas.person.hand.parent!.getWorldPosition(handle.position);
        // Carry outside the hip. Grip either side of the midpoint so both
        // wrists occupy the same handle without passing through one another.
        handleAxis.subVectors(clerkShoulder, handle.position).setY(0).normalize();
        handle.position.lerp(clerkShoulder, 0.5);
        handle.position.x += 0.448 * handleAxis.z;
        handle.position.z -= 0.448 * handleAxis.x;
        handle.position.y -= 0.13;
        const shaft = Math.atan2(handleAxis.x, handleAxis.z) - 0.6;
        handleAxis.set(Math.sin(shaft), 0, Math.cos(shaft));
        handle.position.addScaledVector(handleAxis, 0.046);
        carry(handle, exchange);
        handle.position.addScaledVector(handleAxis, -0.092);
        snatch(handle, exchange);
      }
      if (carries && !s.captured && caseAge > 0.05 && caseAge < 0.74) {
        // Let his stride and elbow absorb the weight before resuming the carrying swing.
        tomas.person.hand.localToWorld(handle.position.set(0, -0.319, 0.084));
        handle.position.lerp(
          orders.position,
          Math.exp(-9 * dt) * (1 - MathUtils.smoothstep(caseAge, 0.32, 0.74)),
        );
        snatch(handle, 1);
      }
      if (carries)
        clerk.person.watch(s.tomas.x, s.tomas.z, 1 - MathUtils.smoothstep(caseAge, 0.42, 1.14));
    }
    binding.visible =
      cuffs[0].visible =
      cuffs[1].visible =
        !atHollow && s.captured && detained > 0.8;
    if (binding.visible) {
      cuffs[0].getWorldPosition(binding.position);
      cuffs[1].getWorldPosition(direction).sub(binding.position);
      binding.scale.z = direction.length();
      binding.quaternion.setFromUnitVectors(forward, direction.normalize());
    }
    const screening = s.favor === 'tomas' && s.covered;
    const squadTarget =
      s.favor === 'prison'
        ? s.prison
        : s.favor === 'tomas'
          ? screening
            ? s.escort
            : s.tomas
          : s.favor === 'wagon'
            ? s.wagon
            : s.ally
              ? s.escort
              : hero;
    // Rook steps to the guard's side to count. Clear the westbound lane
    // before Marcus passes through it, including an immediate key snatch.
    if (s.freed && !reset) releaseAge += dt;
    const counting = s.favor === 'prison' && s.counted;
    standAside = Math.min(1, standAside + (counting ? dt / 0.82 : 0));
    const aside = MathUtils.smoothstep(standAside, 0, 1);
    const station = mount.set(s.rook.x, 0, MathUtils.lerp(s.rook.z, s.prison.z - 1.72, aside));
    // Delivering a wagon pays the Watch at the office, not Rook's open hand.
    if (!paid && s.watchGold > 0 && !s.delivered) {
      paid = true;
      reachForPurse(s.rook);
      giverGrip();
      offer.set(0, 0, 0);
      payAge = 0;
      // The same purse cannot finish entering the saddle as it leaves for Rook.
      if (playerTaking) age = purseTake.stow;
    }
    payAge += dt;
    const liftHand = MathUtils.smoothstep(payAge, 0, 0.24);
    const catchPurse = liftHand * (1 - MathUtils.smoothstep(payAge, 0.73, 0.84));
    // Signal across the last few strides, then put the shield between the
    // jailer and the escape lane. Keep the purse hand free until it is stowed.
    const stopping =
      s.favor === 'prison' &&
      !s.freed &&
      (s.counted
        ? s.inspecting && standAside < 0.65
        : !s.inspecting &&
          s.prison.x < intakeRail.x &&
          Math.hypot(s.rook.x - s.prison.x, s.rook.z - s.prison.z) < 3.2);
    const covering = counting && (s.inspecting || (s.freed && releaseAge < 2));
    halt = MathUtils.damp(halt, stopping && payAge >= 0.97 ? 1 : 0, 11, dt);
    // Signal on approach, but wait for the actual interception to flinch.
    // An early order from the far end of the street cannot turn the escort.
    const challenge =
      s.favor === 'tomas' &&
      payAge >= 0.97 &&
      Math.hypot(s.rook.x - s.escort.x, s.rook.z - s.escort.z) < (challengeAge ? 3 : 2.65);
    challengeAge = challenge ? challengeAge + dt : 0;
    reactionAge = screening && challengeAge >= 0.18 ? reactionAge + dt : 0;
    const high = 1 - MathUtils.smoothstep(reactionAge, 0.33, 0.81);
    block = MathUtils.damp(block, challenge ? 0.57 + 0.43 * high : 0, 11, dt);
    escortRecoil = MathUtils.damp(escortRecoil, reactionAge ? 0.32 + 0.68 * high : 0, 14, dt);
    if (escortRecoil < 0.001) escortRecoil = 0;
    const guarding = covering || (s.ally && (!s.favor || s.covered || s.seized));
    brace = MathUtils.damp(brace, guarding && payAge >= 0.59 ? 1 : 0, 8, dt);
    const attend = cutting
      ? s.tomas
      : payAge < 0.74
        ? hero
        : covering
          ? target.set(jailerAt.x, 0, jailerAt.z)
          : challenge
            ? s.escort
            : squadTarget;
    // Counter-rotate the shield by the same angle that raises the forearm.
    const tuckShield = cutting ? MathUtils.smoothstep(freeing, 0, 10) : 0;
    const shieldLift = MathUtils.lerp(0.66 + 0.45 * brace + 0.23 * block, 0.56, tuckShield);
    // Rook keeps the bent arm high beside the helmet until the guard obeys.
    // Drop it as the bolt turns, leaving the key hand in silhouette.
    const direct =
      covering && payAge >= 0.97 ? 1 - MathUtils.smoothstep(releaseAge, 0.06, 0.38) : 0;
    // The order may end on any frame, including a missed inspection.
    // Bound the whole gesture so a sudden cancellation cannot snap the hand down.
    commandArm = MathUtils.clamp(Math.max(halt, direct), commandArm - 3 * dt, commandArm + 5 * dt);
    const bend = commandArm * MathUtils.smoothstep(standAside, 0.18, 0.52);
    const signalLift = s.ally
      ? 0.4 +
        0.72 * (1 - liftHand) +
        0.94 * catchPurse +
        2.42 * commandArm -
        0.25 * bend +
        1.79 * block
      : 1.12;
    rook.place(
      station,
      toward(station, attend),
      dt,
      shieldLift,
      signalLift,
      counting || screening || challenge || payAge < 0.74,
      cutting ? 6 : 5,
    );
    // Lift to meet a rider. Turn toward the near shoulder without moving
    // Rook's feet, then fold the elbow to bring the knot to the belt loop.
    const arm = rook.person.hand;
    arm.rotation.set(-signalLift, 0, 0.46 * commandArm + 0.06 * bend + 0.57 * block, 'YXZ');
    forearm.rotation.set(-0.82 * block - 0.64 * bend, 0, -0.21 * block);
    if (paid && payAge < 0.97) {
      // Commit to the catch direction before Veyra regains movement. Turning
      // away after payment must not yank the captain’s sleeve back toward him.
      if (payAge <= 0.44) {
        const side = purseHand === leftHand ? 1 : -1;
        const heading = commander.heading || 0;
        offer.set(
          hero.x + 0.35 * side * Math.cos(heading),
          hero.y + (commander.mounted ? 1.93 : 1.33),
          hero.z - 0.35 * side * Math.sin(heading),
        );
        rook.person.root.worldToLocal(offer).sub(arm.position);
      }
      arm.rotation.y =
        MathUtils.clamp(Math.atan2(offer.x, Math.max(0.15, offer.z)), -0.85, 0.85) * catchPurse;
      const lift = Math.atan2(offer.y, Math.hypot(offer.x, offer.z));
      arm.rotation.x -= (0.1 + lift) * catchPurse;
      lowerPurse(
        beltLoop,
        MathUtils.smoothstep(payAge, 0.53, 0.82) * (1 - MathUtils.smoothstep(payAge, 0.84, 0.97)),
      );
      forearm.localToWorld(receivingPalm.set(0, -0.319, 0.084));
    }
    if (cutting) lowerPurse(knot, catchTie);
    const handling = ctx.handling;
    if (handling && (handling.action === 'signal-rook' || handling.action === 'untie-tomas')) {
      if (ticks && binding.visible) {
        (cutting ? arm : knot).getWorldPosition(untieTarget);
        handling.castSource = untieTarget;
      } else handling.castSource = undefined;
    }
    // Sweep the shield wide before the escort flinches. A straight lift
    // covers the escort's helmet from the rider's side of the lane.
    rook.person.otherHand.rotation.z =
      -0.88 * Math.max(MathUtils.smoothstep(block, 0, 0.74), tuckShield * 1.4);
    shield.rotation.x = shieldLift;
    shield.rotation.y = MathUtils.lerp(-0.21, 0.8, Math.max(block, tuckShield));
    if (dt > 0 || reset) {
      const glance =
        MathUtils.smoothstep(payAge, 0.3, 0.58) * (1 - MathUtils.smoothstep(payAge, 0.71, 0.91));
      rook.person.watch(
        attend.x,
        attend.z,
        covering ? 0.88 : 0.65,
        0.39 * glance - (commander.mounted ? 0.19 : 0) * catchPurse,
      );
    }
    const captain = rook.person.root.position;
    payment.visible = paid;
    const opponent = screening
      ? s.rook
      : threat || (carries && !s.pursuit && !s.freed)
        ? s.tomas
        : hero;
    // With the kitchen cart across a lane he must pass the stalled
    // drivers before either can pull away. Raise the near hand at the
    // first axle and wave the last driver through at the head of the line.
    const waiting =
      !screening && !threat && !(s.pursuit && !s.trappedPay) && (s.trappedPay || s.trappedPrison);
    const first = s.trappedPay ? s.wagon : s.prison;
    const last = s.trappedPrison ? s.prison : s.wagon;
    const firstDriver = s.escort.x - (first.x + 1.35);
    const passing = s.escort.x - (last.x + 1.35);
    const signalDriver = waiting
      ? MathUtils.smoothstep(firstDriver, -0.45, 0.06) - MathUtils.smoothstep(passing, 0.49, 0.95)
      : 0;
    // Rock away at the waist. Catch the shield side with the near arm
    // while the free arm trails behind the turn.
    escort.place(
      s.escort,
      waiting ? east : toward(s.escort, opponent) - 0.62 * escortRecoil,
      dt,
      1.4 * escortRecoil,
      threat ? 1.14 : 0,
      threat || screening,
      s.contested && !threat && !screening ? 6 : Infinity,
      0.41 * signalDriver - 1.35 * escortRecoil,
    );
    if (dt > 0 || reset) {
      const guard = escort.person.otherHand;
      if (escortRecoil > 0) {
        escort.person.hand.rotation.x += 0.85 * escortRecoil;
        escort.person.hand.rotation.z += 0.7 * escortRecoil;
        guard.rotation.set(guard.rotation.x, 0.49 * escortRecoil, -0.15 * escortRecoil, 'YXZ');
        guard.morphTargetInfluences![0] = escortRecoil;
      } else if (guard.rotation.order === 'YXZ') {
        guard.rotation.set(guard.rotation.x, 0, guard.rotation.z, 'XYZ');
      }
      escort.person.watch(opponent.x, opponent.z, 0.83, -0.17 * escortRecoil);
      if (signalDriver > 0) {
        const wave = MathUtils.smoothstep(passing, 0.04, 0.53);
        const lift =
          MathUtils.smoothstep(firstDriver, -0.28, 0.07) *
          (1 - MathUtils.smoothstep(firstDriver, 0.07, 1.5));
        const arm = escort.person.hand;
        arm.rotation.x = MathUtils.lerp(
          arm.rotation.x,
          -0.19 + 0.36 * lift - 1.19 * wave,
          signalDriver,
        );
        arm.rotation.z = MathUtils.lerp(
          arm.rotation.z,
          1.91 + 0.39 * lift - 1.54 * wave,
          signalDriver,
        );
        const bend = arm.morphTargetInfluences!;
        bend[0] = MathUtils.lerp(bend[0], 0.98 - 0.72 * wave, signalDriver);
        const next = MathUtils.smoothstep(firstDriver, 0.18, 1);
        escort.person.watch(
          MathUtils.lerp(first.x, last.x, next) + 1.35,
          MathUtils.lerp(first.z, last.z, next),
          0.89 * signalDriver,
        );
      }
    }
    teamster.place(
      mount.set(s.wagon.x + 1.35 * Math.sin(bearing), 0, s.wagon.z + 1.35 * Math.cos(bearing)),
      bearing,
      dt,
    );
    holdWagon(teamster.person, pay.body, shaftGrip);
    driver.place(mount.set(s.prison.x + 1.35, 0, s.prison.z), east, dt);
    holdWagon(driver.person, prison.body, shaftGrip);
    if (dt > 0 || reset) {
      driver.person.watch(captain.x, captain.z, halt);
      if (signalDriver > 0) {
        const acknowledge = MathUtils.smoothstep(firstDriver, -0.1, 0.45) * signalDriver;
        if (s.trappedPay) teamster.person.watch(s.escort.x, s.escort.z, acknowledge);
        if (s.trappedPrison) driver.person.watch(s.escort.x, s.escort.z, acknowledge);
      }
    }
    if (!s.freed) {
      const extend = MathUtils.smoothstep(keyProgress(s), 0.04, 0.88);
      reaching = reset ? extend : Math.max(extend, reaching - dt * 6);
    }
    const picking = reaching * (1 - MathUtils.smoothstep(releaseAge, 0.34, 0.61));
    // Turn through the open side as soon as the bolt clears. The first step
    // still belongs to the simulation, after the full unlock interval.
    const pivot = s.freed && releaseAge < 0.79;
    const escape = east - Math.PI * MathUtils.smoothstep(releaseAge, 0.39, 0.76);
    const across =
      s.freed && Math.hypot(s.marcus.x - westCrossing.x, s.marcus.z - westCrossing.z) < 0.25;
    if ((across && !s.informed) || arrival > 0) arrival = Math.min(1.46, arrival + dt);
    const beckon =
      MathUtils.smoothstep(arrival, 0.23, 0.56) * (1 - MathUtils.smoothstep(arrival, 1, 1.46));
    if (!merchantPassage(s, dt)) {
      marcus.place(
        s.marcus,
        pivot ? escape : s.freed ? toward(s.marcus, hero) : east,
        dt,
        2.54 * beckon,
        0,
        pivot,
      );
      if (dt > 0 || reset) {
        marcus.person.detain(1 - MathUtils.smoothstep(releaseAge, 0.34, 0.6));
        marcus.person.watch(
          hero.x,
          hero.z,
          0.82 * (1 - MathUtils.smoothstep(releaseAge, 0.15, 0.64) + beckon),
        );
      }
    }
    // Answer the captain's raised arm as he closes on the van. An immediate
    // order then needs only the short motion from the ready hand to the lock.
    keyLift =
      reset && s.freed && releaseAge < jailerSeat
        ? 1
        : MathUtils.damp(keyLift, s.inspecting ? 1 : halt, 8, dt);
    // A short retreat gives the turn a planted step as the key leaves his hand.
    const jailer = reaching < 0.5;
    const releaseGrip = jailer ? grilleLift : 0.34;
    const recoil = MathUtils.smoothstep(releaseAge, releaseGrip, 0.86);
    // Plant one foot out from the wheel so the extended sleeve
    // spans the distance to the keyhole without stretching.
    const stepOut = jailer ? MathUtils.smoothstep(releaseAge, 0, jailerSeat) : 0;
    const plant = stepOut * 0.196;
    const focus = stepOut * (1 - MathUtils.smoothstep(releaseAge, grilleLift, 0.57));
    const post = mount.set(
      jailerAt.x - 0.24 * recoil,
      0,
      jailerAt.z - MathUtils.lerp(plant, 0.46, recoil),
    );
    // An inspection can interrupt a full glance. Ease that interruption
    // without delaying the normal sweep (peak rate 3.75 per second).
    const targetTurn = jailerTurn(s);
    // An immediate order can catch the guard looking back. Finish the
    // shoulder turn with his step so the hand reaches the lock on time.
    const limit = (4 + 2.6 * focus) * dt;
    turn = reset ? targetTurn : MathUtils.clamp(targetTurn, turn - limit, turn + limit);
    const watchingMarcus = s.freed && releaseAge > releaseGrip && s.prison.x - s.marcus.x < 3;
    guard.place(
      post,
      watchingMarcus ? toward(post, s.marcus) : east,
      dt,
      // The inside hand trails his hip. Lift it only during an inspection.
      -0.86,
      0,
      watchingMarcus || plant > 0,
    );
    if (dt > 0 || reset) {
      if (covering) guard.person.watch(captain.x, captain.z, brace);
      else if (beforeGuard) guard.person.watch(s.tomas.x, s.tomas.z, bracePage, 0.14);
      // Turn the breastplate toward the lock and lean over the planted hip.
      // Let the feet take over the turn as the guard steps out of the way.
      if (focus) guard.person.watch(s.prison.x - 0.82, s.prison.z, focus, 0.16);
      const twist = MathUtils.clamp(guard.person.root.rotation.y - east + 0.54, 0, 0.54) * focus;
      shoulders.rotation.z = 0.07 * focus;
      shoulders.position.x = 0.8 * shoulders.rotation.z;
      // Lead with the eyes toward the prisoner. The helmet passes
      // broadside halfway through the turn, when the rear becomes unsafe.
      shoulders.rotation.y = turn * (-1.1 - cuirass.rotation.y) - twist;
      keyArm.rotation.y = 0;
      keyArm.rotation.z = -0.59;
      if (helmet) {
        const look = turn * (2 - turn);
        helmet.rotation.y = MathUtils.lerp(helmet.rotation.y, -1.36, look);
        helmet.rotation.x = MathUtils.lerp(helmet.rotation.x, 0.08, look);
      }
    }
    key.visible = !s.freed;
    tether.visible = !s.freed || (!s.informed && releaseAge < 0.34);
    const heldKey = liftGate(s.freed, dt, jailer, keyLift, releaseAge, reset);
    if (dt > 0 || reset) reach(heldKey, picking);
    if (tether.visible) {
      marcus.person.hand.localToWorld(tether.position.set(0, -0.22, 0.072));
      fastenTether(prison.body.localToWorld(target.set(0, 0.787, -0.815)));
    }
    lead(pay.body.position, grip, s.driving);
    drawOrders(carries, booked, rack, bracePage, atHollow ? 0 : exchange);
    const pocketed = !oldTaken && s.taken;
    const removed =
      previousPurses !== undefined && previousPurses - s.purses === 1 && previousPurses > 1;
    if (s.reachTicks !== undefined) {
      // The street clock owns the reach. Keep the original bag and coins on
      // the wagon until the snare is loaded, even after a pause or reload.
      if (!winding) {
        drawnBag = pay.bags[3 - s.purses];
        reachForPurse(drawnBag.getWorldPosition(from), true);
      }
      winding = playerTaking = true;
      age = s.reachTicks / 60;
    } else if (winding && pocketed) {
      winding = false;
      age = purseTake.receive;
    } else {
      if (winding) {
        winding = playerTaking = false;
        if (ctx.handling?.action.startsWith('purse-take-')) ctx.handling = undefined;
        age = Infinity;
      }
      if (removed) {
        drawnBag = pay.bags[2 - s.purses];
        drawnBag.getWorldPosition(from);
        playerTaking = pocketed;
        if (playerTaking) reachForPurse(from, true);
        age = 0;
      }
      age += dt;
    }
    oldTaken = s.taken;
    previousPurses = s.purses;
    transfer.visible = playerTaking ? age < purseTake.stow : age < 0.51 && s.tomasGold > 0;
    if (winding) {
      transfer.visible = age > purseTake.lift;
      drawnBag.visible = !transfer.visible;
    }
    if (
      ctx.handling?.action.startsWith('purse-') &&
      ctx.handling.receiver !== caseStart &&
      ctx.handling.receiver !== ledger.receiver
    ) {
      // The world clock advances behind the pause dialog. Keep the arm in
      // phase with the frozen transfer when play resumes.
      const taking = ctx.handling.action.startsWith('purse-take-');
      const elapsed = taking ? age : payAge;
      if (elapsed >= (taking ? purseTake.stow : 0.68)) ctx.handling = undefined;
      else ctx.handling.start = ctx.time - elapsed;
    }
    syncPurse(false);
    if (!playerTaking && transfer.visible) {
      tomas.person.otherHand.localToWorld(target.set(0, -0.319, 0.084));
      const phase = MathUtils.smoothstep(age, 0, 0.27);
      transfer.position.lerpVectors(from, target, phase);
      transfer.position.y += 0.2 * Math.sin(Math.PI * phase) - 0.25 * phase;
      const stow = MathUtils.smoothstep(age, 0.27, 0.51);
      transfer.rotation.set(0, east * (1 - phase) + tomas.person.root.rotation.y * stow, 0);
      transfer.scale.setScalar(MathUtils.lerp(1, personal.scale.x, stow));
      personal.visible = false;
      transfer.position.lerp(personal.getWorldPosition(target), stow);
    }
    return crateMotion;
  };
  // The first reach changes who controls these people, never where they stand.
  function onStreet(parent: Group, s: Payroll, wagon: ReturnType<typeof payWagon>['body']) {
    const cast = [escort, teamster, tomas, clerk].map(({ person }) => person.root);
    parent.add(...cast, orders);
    fittings.push(() => stage.add(...cast, orders));
    return (seconds: number) => {
      const dt = Math.min(0.1, Math.max(0, seconds - time));
      time = seconds;
      const hero = commander.position;
      // At the outer wheel, turn to look down the stalled column before
      // stepping out. Carry this heading into the live convoy.
      const atWheel = s.escort.x < s.wagon.x + 1.35;
      escort.place(s.escort, atWheel ? east : toward(s.escort, hero), dt, 0, 0, false, 6);
      escort.person.watch(hero.x, hero.z, 0.83);
      tomas.place(s.tomas, toward(s.tomas, hero), dt);
      clerk.place(s.clerk, east, dt, 0, 0.48);
      clerk.person.hand.localToWorld(orders.position.set(0, -0.319, 0.084));
      orders.rotation.y = east;
      teamster.place(mount.set(s.wagon.x + 1.35, 0, s.wagon.z), east, dt);
      holdWagon(teamster.person, wagon, shaftGrip);
    };
  }
  // Follow the live handoff through recovery, including the gate swinging clear.
  // A restored, completed action starts beyond these windows.
  function handoff() {
    if (vouchTime > 0 && vouchTime < 2.71) return 'dispatch';
    if (run?.freed && !run.informed && releaseAge < 1.65) return 'grille';
  }
  return { site, fittings, onStreet, ledger, draw: Object.assign(draw, { syncPurse, handoff, hands, anchor }) };
}
