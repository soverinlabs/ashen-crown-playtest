import { registerRun } from './register-run';
import { roadCourier } from './courier';
import { Group, MathUtils, Vector3, type Object3D, type SkinnedMesh } from 'three/webgpu';
import { releasesEscort, watchPost, winches, type Signal } from '../../sim/south-hollow';
import { handcart } from '../../sim/split-shipment';
import { brass, iron } from '../army/sculpt';
import { part } from '../ride/actor';
import type { FrontierContext } from '../types';
import { portraitCopies } from './faces';
import { Carving, type Point } from './paint';
import { actor } from './seizure';
import { reachGrip } from './reach-grip';
import { gateEscorts, gateFamilies } from './watch-escort';

const oak = 0x855533,
  dark = 0x513222,
  gold = 0xfbc35b,
  red = 0xae321f;
const west = -137.4,
  east = -132.6,
  street = 74;

// The private writ never goes on the public noticeboard. The clerk comes
// down from the register, takes it from the nearer hand and reads the seal.
function gateClerk(
  ctx: FrontierContext,
  stage: Group,
  person: ReturnType<typeof actor>,
  register: Object3D,
  signer: ReturnType<typeof actor>,
) {
  const { terrain, commander, scene } = ctx;
  const { root, hand } = person;
  root.name = 'HollowClerk';
  hand.name = 'HollowClerkForearm';
  // The blue seal stays with the clerk. His other hand posts the public register.
  const permit = new Carving();
  permit.block(0xf6dfaa, 0, 0, 0, 0.255, 0.036, 0.36);
  permit.block(0x245399, 0, 0, 0.021, 0.06, 0.041, 0.336);
  permit.beam(brass, [0, -0.037, 0.08], [0, 0.037, 0.08], 0.096);
  const pass = permit.mesh();
  pass.name = 'HollowSignedPass';
  pass.position.set(0, -0.32, 0.095);
  pass.visible = false;
  person.otherHand.add(pass);
  const deskX = east + 0.88,
    deskZ = street - 1.39;
  const desk = terrain.solids?.add('person', deskX, deskZ, 0.35, 1.75);
  const paper = new Carving();
  paper.block(0xffedc4, 0, 0, 0, 0.36, 0.46, 0.018);
  for (const side of [-1, 1]) {
    paper.block(red, 0, 0.14, side * 0.012, 0.25, 0.025, 0.009);
    for (let i = 0; i < 3; i++)
      paper.block(dark, -0.021, 0.075 - i * 0.046, side * 0.012, 0.2 - 0.03 * i, 0.016, 0.009);
    paper.block(red, 0.066, -0.165, side * 0.014, 0.05, 0.18, 0.01);
  }
  const writ = paper.mesh();
  writ.name = 'HollowExemption';
  part(writ, (b) => b.rod(red, [0.066, -0.096, -0.032], [0.066, -0.096, 0.032], 0.068, 0.068, 14));
  writ.visible = false;
  stage.add(root, writ);
  let side = 1,
    checking = false,
    read = 0;
  let palm: Object3D | undefined;
  const pickup = new Vector3(),
    received = new Vector3();
  function place(x: number, z: number) {
    root.position.set(x, terrain.heightAt(x, z), z);
  }
  const posted = register.position.clone();
  const corner = new Group();
  corner.name = 'HollowPostingGrip';
  corner.position.set(0.37, -0.24, -0.04);
  register.add(corner);
  const pin = reachGrip(hand);
  // The two grips meet before the pass changes parent. Keep the signer
  // outside the family lane and leave the post clear for the clerk.
  const exchange = new Group();
  const give = reachGrip(signer.hand);
  const take = reachGrip(person.otherHand);
  const shoulder = new Vector3();
  let posting = 0;
  function draw(outcome: Signal['outcome'], dt: number, time: number, signed: boolean) {
    const p = commander?.position;
    const exempt = outcome === 'exemption';
    pass.visible = signed;
    if (!signed && pass.parent !== person.otherHand) person.otherHand.add(pass);
    register.visible = outcome === 'proof' || outcome === 'both';
    if (register.visible) {
      // Show the sealed counterfoil before posting the names. The player
      // can still ride through as the clerk waves the family past.
      posting += dt;
      const raised = signed
        ? MathUtils.smoothstep(posting, 0, 0.41) - MathUtils.smoothstep(posting, 1.41, 2.55)
        : 0;
      const pinTime = signed ? Math.max(0, posting - 0.61) : posting;
      checking = pinTime < 2.05;
      writ.visible = false;
      const walk =
        MathUtils.smoothstep(pinTime, 0, 0.74) - MathUtils.smoothstep(pinTime, 1.31, 2.05);
      const reach =
        MathUtils.smoothstep(pinTime, 0.48, 0.93) - MathUtils.smoothstep(pinTime, 1.08, 1.45);
      place(deskX - 0.74 * walk, deskZ + 0.45 * walk);
      root.rotation.y = (signed ? -2.03 : -2.47) * (1 - walk);
      person.pose(time, walk > 0 && walk < 1, 1.81 * raised, 1.1 * walk);
      if (signed && signer.root.visible) {
        const contact =
          MathUtils.smoothstep(posting, 0, 0.37) - MathUtils.smoothstep(posting, 0.54, 0.92);
        signer.hand.parent!.getWorldPosition(exchange.position);
        person.otherHand.parent!.getWorldPosition(shoulder);
        exchange.position.lerp(shoulder, 0.5);
        exchange.position.y -= 0.17;
        give(exchange, contact);
        take(exchange, contact);
        const holder = posting < 0.46 ? signer.hand : person.otherHand;
        if (pass.parent !== holder) holder.add(pass);
      }
      pass.rotation.x = 0.5 * raised;
      person.watch(east, street, walk, -0.19);
      register.position.copy(posted);
      register.rotation.set(0, 0, 0);
      pin(corner, reach);
      if (pinTime < 0.93) {
        register.rotation.y = root.rotation.y;
        register.rotation.x = -0.28 * (1 - reach);
        hand.localToWorld(received.set(0, -0.319, 0.084));
        register.position
          .copy(received)
          .sub(pickup.copy(corner.position).applyQuaternion(register.quaternion));
      }
      if (checking) terrain.solids?.civilians.push(root.position);
      return pinTime < 1.31;
    }
    if (posting > 0) checking = false;
    posting = 0;
    if (!exempt || !p) {
      if (checking) person.resetStride();
      checking = false;
      writ.visible = false;
      place(deskX, deskZ);
      root.rotation.y = -2.47;
      person.pose(time, false);
      if (p && root.position.distanceToSquared(p) < 49) person.watch(p.x, p.z, 0.8);
      return false;
    }
    if (!checking) {
      checking = true;
      read = 0;
      place(deskX, deskZ);
      const rig = (scene.getObjectByName('char1') as SkinnedMesh | undefined)?.skeleton;
      const left =
        (deskX - p.x) * Math.cos(commander.heading) > (deskZ - p.z) * Math.sin(commander.heading);
      side = left ? 1 : -1;
      palm = rig?.getBoneByName(left ? 'LeftHand' : 'RightHand');
    }
    const pos = root.position;
    // Approach the rider's flank, not the horse's neck. Keep the clerk
    // south of the timber, and let the rider move on once the seal is read.
    const stop = side * (commander.mounted ? 1.1 : 0.9);
    const dx = p.x + Math.cos(commander.heading) * stop - pos.x;
    const dz = Math.min(street - 0.94, p.z - Math.sin(commander.heading) * stop) - pos.z;
    const distance = Math.hypot(dx, dz);
    const step = read > 0 ? 0 : Math.min(distance, 1.85 * dt);
    if (step > 0) place(pos.x + (dx * step) / distance, pos.z + (dz * step) / distance);
    if (read > 0 || distance - step < 0.001) read += dt;
    const face =
      distance > 0.4 && !read ? Math.atan2(dx, dz) : Math.atan2(p.x - pos.x, p.z - pos.z);
    const turn = read > 1.35 ? 0 : face - root.rotation.y;
    root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-10 * dt));
    const reach = MathUtils.smoothstep(read, 0, 0.46);
    const examine = MathUtils.smoothstep(read, 0.55, 1.04);
    person.pose(
      time,
      step > 0.0001,
      0,
      reach * (commander.mounted ? 2.24 : 1.32) * (1 - examine) + 1.21 * examine,
    );
    person.watch(p.x, p.z, 1, (commander.mounted ? -0.29 : 0) * (1 - examine) + 0.24 * examine);
    terrain.solids?.civilians.push(pos);
    writ.visible = read > 0;
    if (writ.visible) {
      if (palm) palm.localToWorld(pickup.set(0, 8, 0));
      else
        pickup.set(
          p.x - Math.sin(root.rotation.y) * 0.38,
          p.y + (commander.mounted ? 1.87 : 1),
          p.z - Math.cos(root.rotation.y) * 0.38,
        );
      hand.localToWorld(received.set(0, -0.32, 0.085));
      const pass = MathUtils.smoothstep(read, 0.2, 0.49);
      writ.position.lerpVectors(pickup, received, pass);
      writ.position.y += 0.13;
      writ.rotation.set(-0.31 - 0.34 * examine, root.rotation.y + 0.89 * side, 0.14, 'YXZ');
    }
    return read < 1.35;
  }
  return Object.assign(draw, {
    show(visible: boolean) {
      if (desk) desk.active = visible && !checking;
    },
  });
}

// The same lookout answers at the bell and takes one road. Stay on the
// shoulders so the mounted rider and families can still use the center.
function watchEscort(ctx: FrontierContext, stage: Group, person: ReturnType<typeof actor>) {
  const { terrain } = ctx;
  const { root } = person;
  root.name = 'HollowWatchLookout';
  person.hand.name = 'WatchReceivingArm';
  root.visible = false;
  stage.add(root);
  person.patrol();
  const gateRoad = [{ x: watchPost.x, z: 72.2 }];
  const portRoad = [
    { x: -154.3, z: 44.5 },
    { x: -154.3, z: -14 },
  ];
  let prior: Signal | undefined;
  let sent = 0,
    leg = 0;
  let previous: Signal['route']['split'];
  let guide = 0;
  return (
    signal: Signal | undefined,
    dt: number,
    time: number,
    shipment?: Signal['route']['split'],
  ) => {
    const reset = previous !== shipment;
    previous = shipment;
    if (shipment) {
      root.visible = true;
      const guard = shipment.detail ?? watchPost;
      const dx = guard.x - root.position.x,
        dz = guard.z - root.position.z;
      const walking = !reset && Math.hypot(dx, dz) > 0.001;
      root.position.set(guard.x, terrain.heightAt(guard.x, guard.z), guard.z);
      // Guide the last turn, then lower the hand to the parked case. A recall
      // cuts the signal even if the cart stops within sight of the post.
      const escort = shipment.detail?.action === 'escort';
      const cart =
        !shipment.detail && (shipment.phase === 'moving' || shipment.phase === 'received')
          ? handcart(shipment)
          : undefined;
      const near = cart
        ? 1 - MathUtils.smoothstep(Math.hypot(cart.x - guard.x, cart.z - guard.z), 3, 8)
        : 0;
      const arm = shipment.phase === 'received' ? 0.66 : 1.94;
      guide = reset ? near * arm : MathUtils.damp(guide, near * arm, 10, dt);
      const yaw = walking
        ? Math.atan2(dx, dz)
        : escort
          ? 1.5
          : cart && near
            ? Math.atan2(cart.x - guard.x, cart.z - guard.z)
            : -Math.PI / 2;
      const delta = yaw - root.rotation.y;
      if (reset) person.resetStride();
      root.rotation.y = reset
        ? yaw
        : root.rotation.y + Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 11));
      person.pose(time + dt, walking, escort ? 1.24 : 0, guide);
      if (cart && near)
        person.watch(cart.x, cart.z, near, shipment.phase === 'received' ? 0.43 : 0.12);
      return;
    }
    root.visible = signal?.pass === 'escort' && signal.route.entry !== 'barricade';
    if (signal !== prior) {
      prior = signal;
      leg = sent = 0;
      person.resetStride();
      root.position.set(watchPost.x, terrain.heightAt(watchPost.x, watchPost.z), watchPost.z);
      root.rotation.y = 2.1;
    }
    if (!signal || !root.visible) return;
    const p = ctx.commander?.position;
    const pos = root.position;
    const sentToPort =
      signal.escortOrder === 'signal' || (signal.alarm && signal.escortOrder !== 'gate');
    const ordered = sentToPort || signal.escortOrder === 'gate';
    if (ordered) sent += dt;
    const target = (sentToPort ? portRoad : gateRoad)[leg];
    const salute =
      MathUtils.smoothstep(sent, 0, 0.24) * (1 - MathUtils.smoothstep(sent, 0.34, 0.63));
    let moving = false;
    if (target && sent > 0.38) {
      const dx = target.x - pos.x,
        dz = target.z - pos.z;
      const d = Math.hypot(dx, dz);
      const turn = Math.atan2(dx, dz) - root.rotation.y;
      const angle = Math.atan2(Math.sin(turn), Math.cos(turn));
      root.rotation.y += angle * (1 - Math.exp(-11 * dt));
      const travel = Math.min(d, Math.max(0, Math.cos(angle)) * 1.72 * dt);
      const x = pos.x + (dx * travel) / (d || 1),
        z = pos.z + (dz * travel) / (d || 1);
      const clear = !p || Math.hypot(p.x - x, p.z - z) >= (ctx.commander.mounted ? 1.2 : 0.76);
      if (travel && clear && !terrain.solids?.nearest(x, z, 0.32)) {
        pos.set(x, terrain.heightAt(x, z), z);
        moving = true;
        if (travel >= d) leg++;
      }
    }
    person.pose(time, moving, 0, 2.04 * salute);
    if (p && !moving && pos.distanceToSquared(p) < 49) person.watch(p.x, p.z, 0.8);
    terrain.solids?.civilians.push(pos);
  };
}

// The lookout carries orders from the bell. The guard with the blue standard
// stays with the queue until the clerk can take over, then joins the port file.
function barrierGuard(ctx: FrontierContext, stage: Group, person: ReturnType<typeof actor>) {
  const { root } = person;
  root.name = 'HollowWatchEscort';
  gateEscorts.set(ctx, person);
  stage.add(root);
  person.patrol();
  const badge = part(root, (b) => {
    b.rod(oak, [0.23, 0.78, -0.22], [0.23, 2.65, -0.22], 0.036, 0.036);
    b.rod(gold, [0.23, 2.61, -0.22], [0.23, 2.78, -0.22], 0.089, 0.014);
    for (let i = 0; i < 10; i++) {
      const x = 0.23 + i * 0.081,
        z = -0.22 + 0.065 * Math.sin(i * 0.67);
      const drop = i * 0.016;
      b.rod(i === 4 ? gold : 0x145dcf, [x, 2.59 - drop, z], [x, 2.06 + drop, z], 0.061, 0.061);
    }
  });
  badge.name = 'WatchRoadStandard';
  const lane = -136.48,
    stand = 72.64;
  let previous: Signal | undefined,
    elapsed = 0;
  return (s: Signal | undefined, dt: number, time: number) => {
    root.visible = s?.pass === 'escort' && s.route.entry !== 'barricade';
    if (s !== previous) {
      previous = s;
      elapsed = 0;
      root.position.set(lane, ctx.terrain.heightAt(lane, stand), stand);
      root.rotation.y = 1.23;
      person.resetStride();
    }
    if (!s || !root.visible) return;
    const released = releasesEscort(s);
    if (s.outcome) elapsed += dt;
    const depart = released && elapsed > (s.outcome === 'both' ? 0.88 : 0.51);
    const facing = depart ? Math.PI : s.outcome ? 0.42 : 1.23;
    root.rotation.y = MathUtils.lerp(root.rotation.y, facing, 1 - Math.exp(-9 * dt));
    const p = ctx.commander?.position;
    const next = Math.max(stand - 10, root.position.z - 1.94 * dt);
    const moving =
      depart &&
      root.rotation.y > 2.76 &&
      next < root.position.z &&
      (!p || Math.hypot(p.x - lane, p.z - next) >= (ctx.commander.mounted ? 1.2 : 0.76)) &&
      !ctx.terrain.solids?.nearest(lane, next, 0.33);
    if (moving) root.position.set(lane, ctx.terrain.heightAt(lane, next), next);
    const wave =
      MathUtils.smoothstep(elapsed, 0, 0.33) *
      (1 - MathUtils.smoothstep(elapsed, 0.5, released ? 0.98 : 2.55));
    person.pose(time, moving, released ? 0 : 1.58 * wave, released ? 2.28 * wave : 0);
    if (!depart) person.watch(released ? east : -134.38, released ? street : 77, 0.77);
    ctx.terrain.solids?.civilians.push(root.position);
  };
}

export function hollowGate(ctx: FrontierContext) {
  const { terrain, scene } = ctx;
  const stage = new Group();
  stage.name = 'HollowGate';
  stage.visible = false;
  scene.add(stage);
  const y = terrain.heightAt(-135, street);
  const grid = terrain.solids;
  const posts = new Carving();
  const fixtures = [west, east].map((x) => {
    posts.at([x, y, street]);
    for (const z of [-0.26, 0.26]) {
      posts.block(dark, 0, 0.91, z, 0.34, 2.64, 0.22);
      posts.block(oak, 0, 2.23, z, 0.38, 0.1, 0.26);
      for (const h of [0.51, 1.48, 2.12]) posts.block(iron, 0, h, z, 0.36, 0.1, 0.24);
      for (const s of [-1, 1]) posts.block(brass, 0.1 * s, 1.48, z * 1.46, 0.044, 0.043, 0.032);
    }
    posts.block(0x8e8171, 0, 0, 0, 0.67, 0.92, 0.87);
    posts.block(0xb4a58e, 0, 0.4, 0, 0.73, 0.12, 0.92);
    if (x === east) posts.block(oak, 0, 0.895, 0, 0.31, 0.22, 0.4);
    return grid?.add('stone', x, street, 0.46, 2.28);
  });
  posts.block(dark, 0, 1.8, -0.402, 1.06, 1.29, 0.105);
  for (const s of [-1, 1]) posts.block(oak, 0, 1.8 + s * 0.64, -0.42, 1.15, 0.085, 0.16);
  const frame = posts.mesh();
  frame.castShadow = frame.receiveShadow = true;
  stage.add(frame);
  const bar = new Carving();
  bar.block(oak, 2.21, 0, 0, 5.59, 0.28, 0.23);
  bar.block(dark, 2.21, 0.129, 0, 5.6, 0.047, 0.237);
  bar.block(iron, -0.43, 0, 0, 0.35, 0.49, 0.27);
  for (let i = 0; i <= 8; i++) {
    const x = i * 0.59;
    bar.block(i % 2 ? red : iron, x, 0, 0, 0.16, 0.328, 0.26);
    bar.block(gold, x, 0, -0.136, 0.053, 0.055, 0.022);
  }
  const beam = bar.mesh();
  beam.name = 'HollowBarrier';
  beam.position.set(west, y + 1.18, street);
  beam.castShadow = beam.receiveShadow = true;
  stage.add(beam);
  const barrier = grid?.add('fence', west, street, 0.16, 1.4, east, street);
  const portrait = portraitCopies(scene);
  const worker = actor(0x755133, 0xb97950, false, false, 'parent', portrait('puller'));
  const operator = worker.root;
  const workerX = west - 0.238,
    workerZ = street - 1.24;
  operator.position.set(workerX, terrain.heightAt(workerX, workerZ), workerZ);
  worker.hand.name = 'HollowWinchForearm';
  const grip = reachGrip(worker.hand);
  fixtures.push(grid?.add('person', workerX, workerZ, 0.34, 1.73));
  stage.add(operator);
  const scarf = part(worker.otherHand.parent!, (b) => {
    b.rod(0x258274, [0, -0.16, 0], [0, -0.25, 0], 0.103, 0.098, 12);
    b.rod(brass, [0, -0.18, 0], [0, -0.19, 0], 0.105, 0.105, 12);
  });
  const crank = part(
    stage,
    (b) => {
      b.rod(iron, [0, 0, 0.63], [0, 0, -0.1], 0.087, 0.087, 12);
      b.rod(brass, [0, 0, 0], [0, 0, -0.15], 0.134, 0.1, 12);
      const rim = (i: number): Point => [
        0.44 * Math.cos((i * Math.PI) / 12),
        0.44 * Math.sin((i * Math.PI) / 12),
        0,
      ];
      for (let i = 0; i < 24; i++) {
        b.rod(i % 4 ? oak : brass, rim(i), rim(i + 1), 0.057, 0.057, 8);
        if (i % 4 === 0) b.rod(iron, [0, 0, 0], rim(i), 0.045, 0.031);
      }
      b.rod(brass, [0.31, 0, 0], [0.31, 0, -0.38], 0.034, 0.052, 12);
      b.rod(dark, [0.31, 0, -0.08], [0.31, 0, -0.33], 0.041, 0.041, 12);
    },
    west,
    operator.position.y + 1.28,
    street - 0.52,
  );
  crank.name = 'HollowWinch';
  const handle = new Group();
  handle.name = 'HollowHandle';
  handle.position.set(0.31, 0, -0.3);
  crank.add(handle);
  const page = new Carving();
  page.block(0xffe1a3, 0, 0, 0, 0.84, 1.06, 0.028);
  for (let i = 0; i < 7; i++) {
    page.block(
      i ? dark : red,
      -0.064,
      0.385 - i * 0.081,
      -0.02,
      0.44 + 0.13 * Math.sin(i),
      i ? 0.016 : 0.04,
      0.016,
    );
    page.block(dark, 0.29, 0.385 - i * 0.081, -0.02, 0.092, 0.015, 0.016);
  }
  for (let i = 0; i < 5; i++)
    page.beam(
      dark,
      [-0.334 + i * 0.065, -0.32 + 0.09 * (i % 2), -0.025],
      [-0.269 + i * 0.065, -0.32 + 0.09 * ((i + 1) % 2), -0.025],
      0.019,
    );
  const register = page.mesh();
  register.name = 'HollowRegister';
  register.position.set(east, y + 1.8, street - 0.48);
  part(register, (b) => {
    b.rod(red, [0.19, -0.32, 0], [0.19, -0.32, -0.062], 0.145, 0.139, 20);
    b.rod(brass, [0.19, -0.32, -0.062], [0.19, -0.32, -0.075], 0.075, 0.065, 6);
    b.rod(iron, [0, 0.48, 0], [0, 0.48, -0.046], 0.036);
  });
  stage.add(register);
  const courier = roadCourier(ctx, stage, portrait);
  const runner = registerRun(ctx, stage, portrait);
  const escort = watchEscort(
    ctx,
    stage,
    actor(0x245399, 0xc88a65, true, false, 'escort', portrait('guard')),
  );
  const guard = barrierGuard(
    ctx,
    stage,
    actor(0x126cc8, 0xb47451, true, false, 'escort', portrait('captain')),
  );
  const family = [
    actor(0x416e65, 0xad7549, false, false, 'parent', portrait('parent')),
    actor(0xcb8539, 0xc88855, false, false, 'child', portrait('child')),
  ];
  family[1].root.scale.setScalar(0.66);
  gateFamilies.set(ctx, family);
  family.forEach(({ root }, i) => {
    root.name = i ? 'HollowChild' : 'HollowParent';
    stage.add(root);
  });
  const signer = actor(0x607043, 0xb47451, false, false, 'parent', portrait('porter'));
  signer.root.visible = false;
  signer.root.name = 'HollowTomas';
  signer.hand.name = 'GateSignerHand';
  stage.add(signer.root);
  const clerk = gateClerk(
    ctx,
    stage,
    actor(0x6b3640, 0x985c43, false, false, 'parent', portrait('porter')),
    register,
    signer,
  );
  let elapsed = 0,
    travel = 0;
  let cleared = false;
  function show(visible: boolean) {
    stage.visible = visible;
    clerk.show(visible);
    for (const hit of fixtures) if (hit) hit.active = visible;
    if (barrier) barrier.active = visible && !cleared;
  }
  show(false);
  function draw(open: number, outcome: Signal['outcome'], dt: number, signal?: Signal,shipment?:Signal['route']['split']) {
    runner(signal?.register, dt, elapsed);
    courier(signal?.courier, dt, elapsed);
    escort(signal, dt, elapsed,shipment??signal?.route.split);
    guard(signal, dt, elapsed);
    const raised =
      outcome === 'sealed' || outcome === 'exemption' ? 0 : MathUtils.clamp(open, 0, 1);
    beam.rotation.z = raised * 1.47;
    crank.rotation.z = raised * Math.PI * 2.25;
    scarf.visible = signal?.route.entry === 'barricade';
    operator.name = scarf.visible ? 'HollowNeighbor' : 'HollowGateWorker';
    worker.pose(elapsed, false, 0.36, 1.1);
    worker.watch(west, street, 0.85, 0.25);
    grip(handle, 1);
    // The ratchet holds a partial lift. The road opens on the same stroke that commits the deal.
    cleared = raised === 1 && winches(outcome ?? undefined);
    const signed =
      outcome === 'both' &&
      signal?.pass === 'escort' &&
      signal.escortOrder === 'signal' &&
      !signal.alarm &&
      !!signal.route.witness;
    if (signal?.route.witness && signal.escortOrder === 'signal') {
      const x = east - 0.12,
        z = street - 1.88;
      signer.root.visible = true;
      signer.root.name = signal.route.witness === 'Tomas' ? 'HollowTomas' : 'GateWitness';
      signer.root.position.set(x, terrain.heightAt(x, z), z);
      signer.pose(elapsed, false);
      signer.root.rotation.y = 1.11;
      grid?.civilians.push(signer.root.position);
    } else if (!signal?.route.brothersSeparated) signer.root.visible = false;
    const reading = clerk(outcome, dt, elapsed, signed);
    show(true);
    if (!cleared && travel > 0) {
      travel = 0;
      for (const person of family) person.resetStride();
    }
    if (cleared) travel += dt;
    elapsed += dt;
    family.forEach((person, i) => {
      const { root } = person;
      const distance = MathUtils.clamp((travel - 0.34 * i) * 1.38, 0, 10);
      const x = -134.38 + 0.74 * i + MathUtils.smoothstep(distance, 2.9, 7.35) * 0.96;
      const z = 77 + 0.43 * i - distance;
      root.position.set(x, terrain.heightAt(x, z), z);
      root.rotation.y =
        Math.PI -
        0.26 *
          MathUtils.smoothstep(distance, 2.9, 5.125) *
          (1 - MathUtils.smoothstep(distance, 5.125, 7.35));
      person.pose(elapsed + 0.64 * i, distance > 0 && distance < 10);
      if (distance === 0) person.watch(west, street, 0.6);
      grid?.civilians.push(root.position);
    });
    return reading || (cleared && family.some(({ root }) => root.position.z >= street - 0.4));
  }
  return Object.assign(draw, { show, signer });
}
