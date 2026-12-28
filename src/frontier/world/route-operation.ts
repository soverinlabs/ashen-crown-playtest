import {splitCart} from './split-cart';
import {
  DoubleSide,
  Group,
  MathUtils,
  MeshLambertNodeMaterial,
  Quaternion,
  type Object3D,
  Vector3,
} from 'three/webgpu';
import {
  armyBuyer,
  driverPost,
  eastBend, watchLine,
  saleDuration,
  transferSeconds,
  millPost,
  watchAuthorized,
  paths,
  type RouteOperation,
} from '../../sim/route-operation';
import { reachSeconds, shieldsPack, unloadSeconds } from '../../sim/shipment';
import { brass, iron } from '../army/sculpt';
import type { FrontierContext } from '../types';
import { portraitCopies } from './faces';
import { Carving, type Point } from './paint';
import { actor } from './seizure';
import { armyInspector } from './inspector';

type Receiver = NonNullable<RouteOperation['result']>;
const colors = { army: 0xc12b20, watch: 0x245399, merchant: 0x008876 };
const trim = 0xffd25d;
const wood = 0x704326;

// A single horizontal spar, hoisted by the halyard up the side of the pole.
// The split Army tail, Watch chevron and river waves read from either side.
function standard(id: Receiver) {
  const c = new Carving();
  c.beam(wood, [-0.64, 0, 0], [0.64, 0, 0], 0.055);
  for (const side of [-1, 1]) {
    c.beam(brass, [0.56 * side, 0, 0], [0.65 * side, 0, 0], 0.073);
    c.beam(0xceb185, [0.48 * side, 0, 0], [0, 0.34, -0.04], 0.026);
  }
  const fabric = (u: number, v: number): Point => {
    const side = Math.abs(2 * u - 1);
    const hem = id === 'army' ? 0.4 * side : id === 'watch' ? 0.39 * (1 - side) : 0.1;
    return [
      (u - 0.5) * 1.08,
      -v * (1.11 + hem),
      0.04 + v * (0.116 + 0.058 * Math.sin(16 * u + v * 1.8)),
    ];
  };
  for (let i = 0; i < 24; i++) {
    const u = i / 24;
    const stripe = (a: number) =>
      id === 'merchant'
        ? 0.1 * Math.sin(a * 4 * Math.PI)
        : Math.abs(2 * a - 1) * (id === 'army' ? 0.22 : -0.22);
    const lines = (a: number) => [0, 0.04, 0.42 + stripe(a), 0.56 + stripe(a), 0.93, 1];
    const left = lines(u),
      right = lines(u + 1 / 24);
    for (let j = 0; j < 5; j++) {
      const gold = j % 2 === 0 || i === 0 || i === 23;
      c.face(
        gold ? trim : colors[id],
        fabric(u, left[j]),
        fabric(u, left[j + 1]),
        fabric(u + 1 / 24, right[j + 1]),
        fabric(u + 1 / 24, right[j]),
      );
    }
  }
  const flag = c.mesh(new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide }));
  flag.name = id + 'Standard';
  flag.castShadow = flag.receiveShadow = true;
  return flag;
}

// The side case is separate from the main chest. The same two handholds
// travel between the cart rail and the inspector, including on recovery.
function roadInspection(
  ctx: FrontierContext,
  stage: Group,
  soldier: ReturnType<typeof actor>,
  buyer: ReturnType<typeof actor>,
) {
  const { root, otherHand, hand } = soldier;
  root.name = 'RoadInspector';
  otherHand.name = 'InspectorLeft';
  hand.name = 'InspectorRight';
  const casework = new Carving();
  casework.block(0xdcb774, 0, 0, 0, 0.49, 0.24, 0.22);
  casework.block(0xffedbb, 0, 0.126, 0, 0.52, 0.05, 0.235);
  for (const side of [-1, 1]) {
    const x = side * 0.17;
    casework.block(0x153e46, x, 0, 0, 0.054, 0.32, 0.25);
    casework.block(iron, side * 0.26, 0, 0, 0.035, 0.044, 0.22);
  }
  casework.block(trim, 0, 0, -0.115, 0.11, 0.14, 0.025);
  const pack = casework.mesh();
  pack.name = 'AmmunitionCase';
  pack.castShadow = pack.receiveShadow = true;
  stage.add(root, pack);
  const sideways = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2);
  const opposite = sideways.clone().multiply(sideways);
  const receivedRotation = new Quaternion();
  const held = new Vector3();
  const received = new Vector3();
  const target = new Vector3();
  const palm = new Vector3(0, -0.625, 0.084);
  const length = palm.length();
  palm.normalize();
  const reach = new Quaternion();
  const driver = actor(colors.army, 0xc98f60, true, false, '', portraitCopies(ctx.scene)('escort'));
  driver.root.name = 'ArmyCartDriver';
  driver.hand.name = 'DriverRight';
  driver.otherHand.name = 'DriverLeft';
  stage.add(driver.root);
  const mill = actor(
    colors.army,
    0xaa7848,
    true,
    false,
    'escort',
    portraitCopies(ctx.scene)('guard'),
  );
  const drawSplit=splitCart(ctx,stage,pack,mill);
  mill.root.name = 'MillGuard';
  mill.hand.name = 'MillGuardRight';
  mill.otherHand.name = 'MillGuardLeft';
  stage.add(mill.root);
  let gripTime = 0;
  let warningArm = 0;
  const rear = new Vector3();
  const axle = new Vector3();
  const driverSeat = new Vector3();
  const { smoothstep, lerp } = MathUtils;
  return (s: RouteOperation, t: number, dt: number, reset: boolean, cart?: Object3D) => {
    const { inspector, inspection, inspectionTime: age, cargo } = s;
    root.visible = !!inspector;
    pack.visible = !!inspector && !!cart;
    if (!inspector) return;
    const { x, z } = inspector;
    const dx = x - root.position.x,
      dz = z - root.position.z;
    const walking = !reset && Math.hypot(dx, dz) > 1e-5;
    if (reset) soldier.resetStride();
    root.position.set(x, ctx.terrain.heightAt(x, z), z);
    const seized = s.convoy?.phase === 'unloading' || s.convoy?.phase === 'settled';
    const take = inspection === 'seized' && !seized;
    const guard = s.millGuard;
    const atMill = guard?.action === 'seized' || guard?.action === 'buyback';
    mill.root.visible = !!guard;
    if (guard) {
      if (reset) mill.resetStride();
      const vec = mill.root.position;
      const delta = guard.x - vec.x,deltaZ=guard.z-vec.z;
      const moving = !reset && Math.hypot(delta,deltaZ) > 1e-5;
      vec.set(guard.x, ctx.terrain.heightAt(guard.x, guard.z), guard.z);
      // Keep the retreating guard facing the threat as he steps away from the wheel.
      const warning =
        guard.action === 'yield' && ctx.handling?.action === 'clear-wheel'
          ? ctx.time - ctx.handling.start
          : 1;
      const recoil = smoothstep(warning, 0.07, 0.24) * (1 - smoothstep(warning, 0.51, 0.88));
      const rider = warning < 0.88 && ctx.commander?.position;
      const facing = rider
        ? Math.atan2(rider.x - guard.x, rider.z - guard.z)
        : atMill
          ? -Math.PI / 2 +
            1.36 * smoothstep(inspection === 'returned' ? transferSeconds - age : age, 0.29, 0.7)
          : moving && guard.action !== 'yield'
            ? Math.atan2(delta,deltaZ)
            : guard.action === 'close'
              ? -Math.PI / 2
              : Math.atan2(cargo.x - guard.x, cargo.z - guard.z);
      const turn = facing - mill.root.rotation.y;
      mill.root.rotation.y = reset
        ? facing
        : mill.root.rotation.y +
          Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 14));
      const raised = guard.action === 'close' ? 1.7 : 1.3 * recoil;
      warningArm = reset ? raised : MathUtils.damp(warningArm, raised, 11, dt);
      mill.pose(t + 0.4, moving, warningArm, 1.64 * recoil);
      mill.watch(
        rider ? rider.x : cargo.x,
        rider ? rider.z : cargo.z,
        1,
        atMill ? 0.23 : -0.28 * recoil,
      );
      ctx.terrain.solids?.civilians.push(vec);
    }
    const give = inspection === 'returned';
    const sold = s.sale === 'sold' || s.sale === 'witnessed';
    const exchange = sold ? 1 : s.sale === 'exchange' ? (age - transferSeconds) / saleDuration : 0;
    const buyerGrip = smoothstep(exchange, 0.02, 0.36);
    const release = smoothstep(exchange, 0.36, 0.56);
    const receive = smoothstep(exchange, 0.56, 1);
    const grip = take
      ? smoothstep(age, 0, 0.22) * (1 - release)
      : give
        ? 1 - smoothstep(age, 0.45, transferSeconds)
        : 0;
    const carry = take
      ? smoothstep(age, 0.22, transferSeconds)
      : give
        ? 1 - smoothstep(age, 0, 0.45)
        : 0;
    const rider = (s.inspectorLead || sold) && ctx.commander?.position;
    const screen = s.shipment?.screen;
    const active = screen?.action === 'hold' || screen?.action === 'held';
    const focus = active
      ? screen
      : s.sale === 'exchange' || s.sale === 'chase' || s.sale === 'abandoned'
        ? armyBuyer
        : rider && Math.hypot(rider.x - x, rider.z - z) < 7
          ? rider
          : cargo;
    const toward = Math.atan2(focus.x - x, focus.z - z);
    // Pivot the seized pack away from the wheel. The player can see him
    // keeping hold of it even before the wagon starts to move again.
    const facing = walking
      ? Math.atan2(dx, dz)
      : take && !atMill && !s.sale
        ? 1.37 * smoothstep(age, 0.29, 0.7)
        : toward;
    const turn = facing - root.rotation.y;
    root.rotation.y = reset
      ? facing
      : root.rotation.y + Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 12));
    const hail =
      inspection === 'closing'
        ? smoothstep(age, 0, 0.3)
        : take
          ? 1 - grip
          : inspection === 'cleared' || inspection === 'diverted'
            ? 1 - smoothstep(age, 0.22, 0.8)
            : 0;
    const answer =
      s.inspectorLead === 'turned' || s.inspectorLead === 'pledged'
        ? smoothstep(age, 0, 0.35) - smoothstep(age, 1.25, 1.8)
        : s.inspectorLead && !walking
          ? 0.4
          : 0;
    soldier.pose(t, walking, active ? 1.67 : 2.12 * hail, 2.48 * answer);
    soldier.watch(focus.x, focus.z, 1, 0.19 * grip + 0.17 * Math.sin(answer * Math.PI));
    ctx.terrain.solids?.civilians.push(root.position);

    // The case hangs over the right wheel, below the lashing and above the rim.
    if (!cart) return drawSplit(s.split,t,dt);
    // This is the same officer waiting behind the warehouse cart. He pushes
    // from the rear and walks round the wheel to collect the loose case.
    const c =
      s.convoy ??
      (!s.loaded && s.start !== 'intercept' && s.entry !== 'barricade'
        ? { phase: 'waiting', driver: driverPost }
        : undefined);
    driver.root.visible = !!c;
    const unload = seized ? (s.convoy?.unload ?? unloadSeconds) : 0;
    if (c) {
      const { root } = driver;
      const previousX = root.position.x,
        previousZ = root.position.z;
      if (reset) driver.resetStride();
      const round = (smoothstep(unload, 0, 1.16) * Math.PI) / 2;
      if (seized && s.convoy?.unload === undefined)
        cart.localToWorld(root.position.set(1.13 * Math.sin(round), 0, -1.18 * Math.cos(round)));
      else root.position.set(c.driver.x, 0, c.driver.z);
      root.position.y = ctx.terrain.heightAt(root.position.x, root.position.z);
      const walking =
        !reset && Math.hypot(root.position.x - previousX, root.position.z - previousZ) > 1e-5;
      cart.localToWorld(rear.set(0, 0, -1.18));
      const pushing =
        c.phase === 'hauling' &&
        Math.hypot(root.position.x - rear.x, root.position.z - rear.z) < 0.1;
      const blocked = c.phase === 'unloading' && shieldsPack(s, ctx.commander.position);
      const facing = blocked || c.phase === 'stopped' ? ctx.commander.position : cargo;
      const target = Math.atan2(facing.x - root.position.x, facing.z - root.position.z);
      const angle = target - root.rotation.y;
      root.rotation.y =
        reset || pushing || (seized && !blocked)
          ? target
          : root.rotation.y +
            Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 9));
      gripTime = reset
        ? Number(pushing)
        : MathUtils.clamp(gripTime + (pushing ? dt : -dt) * 5, 0, 1);
      driver.pose(t + 0.58, walking, c.phase === 'stopped' ? 1.9 : blocked ? 1.16 : 0);
      ctx.terrain.solids?.civilians.push(root.position);
    }
    cart.localToWorld(pack.position.set(0.66, 0.73, 0));
    const holder = atMill ? mill : soldier;
    pack.quaternion.copy(cart.quaternion).multiply(sideways).slerp(holder.root.quaternion, carry);
    holder.root.localToWorld(held.set(0, 1.23, 0.55));
    pack.position.lerp(held, carry);
    pack.position.y += 0.11 * Math.sin(Math.PI * carry);
    if (c) {
      const lift = smoothstep(unload, 1.4, 1.95);
      driver.root.localToWorld(driverSeat.set(0, 1.16, 0.48));
      pack.position.lerp(driverSeat, lift);
      pack.position.y += 0.08 * Math.sin(lift * Math.PI);
      for (const arm of [driver.hand, driver.otherHand]) {
        arm.scale.setScalar(1);
        const strength = Math.max(gripTime, smoothstep(unload, reachSeconds, 1.4));
        if (!strength) continue;
        const side = arm === driver.hand ? 1 : -1;
        if (unload >= reachSeconds) pack.localToWorld(axle.set(side * 0.26, 0, 0));
        else cart.localToWorld(axle.set(side * 0.31, 0.7, -0.65));
        driver.root.worldToLocal(axle).sub(arm.position);
        arm.scale.setScalar(lerp(1, MathUtils.clamp(axle.length() / length, 0.82, 1.08), strength));
        arm.quaternion.slerp(reach.setFromUnitVectors(palm, axle.normalize()), strength);
      }
    }
    // The buyer takes the near handle with his left hand. Keep his right
    // hand free to present the road pass if the rider later brings the cart.
    const receivingArm = buyer.otherHand;
    receivingArm.scale.setScalar(1);
    if (buyerGrip) {
      buyer.root.localToWorld(received.set(-0.043, 0.97, 0.435));
      pack.position.lerp(received, receive);
      pack.quaternion.slerp(
        receivedRotation.copy(buyer.root.quaternion).multiply(opposite),
        receive,
      );
      pack.localToWorld(target.set(0.26, 0, 0));
      buyer.root.worldToLocal(target).sub(receivingArm.position);
      receivingArm.scale.setScalar(
        lerp(1, MathUtils.clamp(target.length() / length, 0.83, 1.08), buyerGrip),
      );
      receivingArm.quaternion.slerp(reach.setFromUnitVectors(palm, target.normalize()), buyerGrip);
    }
    for (const arm of [holder.otherHand, holder.hand]) {
      arm.scale.setScalar(1);
      if (!grip) continue;
      pack.localToWorld(target.set(arm === holder.hand ? 0.26 : -0.26, 0, 0));
      holder.root.worldToLocal(target).sub(arm.position);
      arm.scale.setScalar(lerp(1, MathUtils.clamp(target.length() / length, 0.83, 1.08), grip));
      reach.setFromUnitVectors(palm, target.normalize());
      arm.quaternion.slerp(reach, grip);
    }
    drawSplit(s.split,t,dt);
  };
}

// The fork is a delivery radius, not a socket. Walk to the near rail of the
// player's stopped wagon and plant the Watch pennant on its actual brass pin.
function watchDetail(ctx: FrontierContext, person: ReturnType<typeof actor>) {
  const { root, hand, otherHand } = person;
  const post = root.position.clone();
  const facing = root.rotation.y;
  const staff = new Carving();
  staff.beam(wood, [0, -0.08, 0], [0, 1.22, 0], 0.044);
  staff.beam(brass, [0, 1.22, 0], [0, 1.31, 0], 0.067);
  const pennant = staff.mesh();
  pennant.name = 'WatchCartPennant';
  const silk = standard('watch');
  silk.name = 'WatchCartSilk';
  silk.scale.setScalar(0.49);
  silk.position.set(-0.29, 1.18, 0);
  pennant.add(silk);
  root.parent!.add(pennant);
  hand.name = 'WatchCargoGrip';
  otherHand.name = 'WatchCargoBrace';
  const target = new Vector3(),
    palm = new Vector3(0, -0.625, 0.084);
  const length = palm.length(),
    direction = palm.clone().normalize(),
    reach = new Quaternion();
  const turn = (a: number, b: number, f: number) =>
    a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f;
  return (cart: Object3D | undefined, t: number, age: number, lift: number) => {
    hand.scale.setScalar(1);
    otherHand.scale.setScalar(1);
    let grip = 0;
    if (cart) {
      const side = cart.worldToLocal(target.copy(post)).x >= 0 ? 1 : -1;
      cart.localToWorld(target.set(side * 1.11, 0, 0));
      const dx = target.x - post.x,
        dz = target.z - post.z;
      const duration = Math.max(0.4, Math.hypot(dx, dz) / 1.68);
      const f = MathUtils.clamp((age - 0.32) / duration, 0, 1);
      // Accelerate and brake on the first and last step.
      const travel = f < 0.1 ? 5 * f * f : f > 0.9 ? 0.9 - 5 * (1 - f) ** 2 : f - 0.05;
      root.position.lerpVectors(post, target, travel / 0.9);
      root.position.y = ctx.terrain.heightAt(root.position.x, root.position.z);
      const arrival = age - duration - 0.32;
      root.rotation.y = turn(
        turn(facing, Math.atan2(dx, dz), MathUtils.smoothstep(age, 0.1, 0.53)),
        cart.rotation.y - (side * Math.PI) / 2,
        MathUtils.smoothstep(arrival, -0.34, 0.14),
      );
      person.pose(t, f > 0 && f < 1, lift, 0.2 + 0.54 * MathUtils.smoothstep(age, 0, 0.35));
      grip = MathUtils.smoothstep(arrival, -0.16, 0.28);
      if (grip) {
        for (const arm of [hand, otherHand]) {
          cart.localToWorld(target.set(0.57 * side, 0.67, (arm === hand ? 0.34 : -0.34) * side));
          root.worldToLocal(target).sub(arm.position);
          arm.scale.setScalar(
            MathUtils.lerp(1, MathUtils.clamp(target.length() / length, 0.83, 1.08), grip),
          );
          arm.quaternion.slerp(reach.setFromUnitVectors(direction, target.normalize()), grip);
        }
      }
      person.watch(cart.position.x, cart.position.z, MathUtils.smoothstep(age, 0, 0.35), 0.32);
    } else root.position.copy(post);
    hand.localToWorld(pennant.position.copy(palm));
    pennant.rotation.y = root.rotation.y - Math.PI / 2;
    pennant.rotation.z = 0.14 * (1 - grip);
  };
}

// Mount once after town collision has been built. The renderer only observes
// deliveries. Rebuilding a completed operation restores its raised standard.
export function routeOperationWorld(ctx: FrontierContext) {
  const stage = new Group();
  stage.name = 'RouteStations';
  stage.visible = false;
  ctx.scene.add(stage);
  const { terrain } = ctx;
  const portrait = portraitCopies(ctx.scene);
  const posts = new Carving();
  const obstacles: import('../ride/solids').Solid[] = [];
  function post(x: number, z: number, tall: boolean, color: number, band = trim) {
    const y = terrain.heightAt(x, z);
    const h = tall ? 4.4 : 1.55;
    posts.at([x, y, z]);
    posts.lathe(
      0x978573,
      0,
      0,
      [
        [-0.35, 0.26],
        [0.16, 0.24],
        [0.23, 0.19],
        [0.24, 0.1],
      ],
      8,
    );
    posts.lathe(
      wood,
      0,
      0,
      [
        [0.19, 0.115],
        [0.53, 0.097],
        [h, 0.068],
      ],
      10,
    );
    posts.lathe(iron, 0, 0, [
      [0.2, 0.13],
      [0.34, 0.13],
      [0.36, 0.106],
    ]);
    for (let i = 0; i < 4; i++) {
      const base = 0.72 + i * 0.17;
      posts.lathe(i % 2 ? color : band, 0, 0, [
        [base, 0.11],
        [base + 0.17, 0.11],
      ]);
    }
    posts.lathe(
      brass,
      0,
      0,
      [
        [h - 0.1, 0.08],
        [h - 0.04, 0.1],
        [h, 0.08],
        [h + 0.15, 0],
      ],
      8,
    );
    const hit = terrain.solids?.add('stone', x, z, 0.22, h);
    if (hit) {
      hit.active = false;
      obstacles.push(hit);
    }
    return y;
  }
  post(eastBend.x, eastBend.z + 2.2, false, colors.army, colors.watch);
  post(millPost.x + 2.2, millPost.z, false, colors.merchant);

  function receiver(id: Receiver, side: number, person: ReturnType<typeof actor>) {
    const approach = (id === 'merchant' ? paths.mill : paths.road).at(-1)!;
    const { b, dx, dz } = approach;
    const x = b.x + side * 2.85 * dz,
      z = b.z - side * 2.85 * dx;
    const y = post(x, z, true, colors[id]);
    const facing = Math.atan2(-dx, -dz);
    posts.at([x, y, z], -facing);
    posts.beam(0xd4be94, [0, 0.58, 0.119], [0, 4.26, 0.119], 0.023);
    posts.block(iron, 0, 0.57, 0.11, 0.26, 0.047, 0.07);
    posts.block(brass, 0, 4.26, 0.089, 0.14, 0.094, 0.14);
    const flag = standard(id);
    flag.position.set(x - dx * 0.159, 0, z - dz * 0.159);
    flag.rotation.order = 'YXZ';
    flag.rotation.y = facing;
    const { root } = person;
    root.name = id + 'Receiver';
    const u = b.x + side * 1.81 * dz,
      v = b.z - side * 1.81 * dx;
    root.position.set(u, terrain.heightAt(u, v), v);
    root.rotation.y = facing + side * 0.72;
    stage.add(root, flag);

    const takeCart = id === 'watch' ? watchDetail(ctx, person) : undefined;
    if (id === 'merchant') person.hand.name = 'MillHoistSignal';
    // Fit the idle stance to the mill or fork grade.
    person.pose(0, false);
    const stance = ['LeftBoot', 'RightBoot'].map((name) => {
      const boot = root.getObjectByName(name)!;
      const hip = boot.parent!.parent!;
      const sole = boot.localToWorld(new Vector3(0, -0.08, 0.063));
      return { hip, height: hip.position.y + terrain.heightAt(sole.x, sole.z) - sole.y };
    });
    // Present the stamped pass in the same hand that signals the rider.
    const paper = new Carving();
    paper.block(0xf6dfaa, 0, 0, 0, 0.255, 0.036, 0.36);
    paper.block(colors[id], 0, 0, 0.021, 0.06, 0.041, 0.336);
    if (id === 'merchant') paper.beam(0xb31719, [0, -0.026, 0.08], [0, 0.026, 0.08], 0.127);
    paper.beam(brass, [0, -0.037, 0.08], [0, 0.037, 0.08], 0.096);
    const pass = paper.mesh();
    pass.name = id + 'Pass';
    pass.position.set(0, id === 'merchant' ? -0.319 : -0.625, 0.15);
    (side > 0 ? person.otherHand : person.hand).add(pass);
    let lift = 0;
    let sawCart = Infinity;
    let accepted = Infinity;
    let crate: Object3D | undefined;

    return (
      s: RouteOperation | undefined,
      t: number,
      dt: number,
      reset: boolean,
      cart?: Object3D,
    ) => {
      const awarded = s?.result === id || s?.shipment?.owner === id;
      const unfed =
        !awarded &&
        ((id === 'watch' && s?.entry === 'mill') || (id === 'merchant' && s?.entry === 'watch'));
      const ready =
        !unfed &&
        !s?.result &&
        (!s?.shipment || s.shipment.owner === 'sabina') &&
        (id !== 'watch' || (s && watchAuthorized(s)));
      const height = y + (awarded ? 3.92 : ready ? 3.02 : 1.84);
      flag.position.y = reset ? height : MathUtils.damp(flag.position.y, height, 8, dt);
      flag.rotation.x = -0.055 + 0.055 * Math.sin(t * 2.2 + z);
      const p = ctx.commander.position;
      const collecting = id === 'army' && !!s?.sale && !awarded;
      // The right hand directs the real lift and reverses with the hoist.
      // Keep the stamped pass in the other hand until custody actually changes.
      const ferry = id === 'merchant' ? s?.ferry : undefined;
      if (ferry !== undefined) crate ??= ctx.scene.getObjectByName('WeaponsCrate');
      const approach =
        (ferry !== undefined ? crate?.position : undefined) ??
        (collecting ? s.inspector : s?.cargo) ??
        p;
      const guide =
        ferry === undefined
          ? 0
          : MathUtils.smoothstep(ferry, 0, 0.21) - MathUtils.smoothstep(ferry, 1.44, 1.8);
      const high =
        ferry === undefined
          ? 0
          : MathUtils.smoothstep(ferry, 0.21, 0.53) - MathUtils.smoothstep(ferry, 1.03, 1.44);
      const distance = Math.hypot(approach.x - u, approach.z - v);
      if (id === 'army')
        root.rotation.y =
          facing + side * 0.72 * (collecting ? MathUtils.smoothstep(distance, 1.25, 3.5) : 1);
      if (reset || (s && !s.loaded) || distance > 12) sawCart = Infinity;
      if ((!s || s.loaded) && distance < 10) sawCart = Math.min(sawCart, t);
      if (reset || !awarded) accepted = Infinity;
      if (awarded) accepted = reset ? -Infinity : Math.min(accepted, t);
      const arrival = t - sawCart;
      const delay = id === 'army' ? 0.16 : 0.43;
      const response = t - accepted;
      pass.visible = awarded && !reset && response < 1.32;
      if (pass.visible) {
        const present = MathUtils.smoothstep(response, 0, 0.22);
        pass.scale.setScalar(present * (1 - MathUtils.smoothstep(response, 1, 1.32)));
        pass.rotation.z = side * present * 0.32;
      }
      const hail =
        MathUtils.smoothstep(arrival, delay, delay + 0.41) *
        (1 - MathUtils.smoothstep(arrival, delay + 0.68, delay + 1.45));
      const salute =
        MathUtils.smoothstep(response, 0.04, 0.35) *
        (1 - MathUtils.smoothstep(response, 0.8, 1.33));
      const target = awarded
        ? salute * (id === 'merchant' ? 1.42 : 2.17)
        : ready
          ? hail * (side > 0 ? 1.55 : 1.08)
          : 0;
      lift = reset ? 0 : MathUtils.damp(lift, target, 16, dt);
      if (takeCart && awarded && cart) {
        takeCart(cart, t + side + z, response, lift);
        terrain.solids?.civilians.push(root.position);
        return;
      }
      const refuse = unfed
        ? MathUtils.smoothstep(arrival, 0.12, 0.53) * (1 - MathUtils.smoothstep(distance, 6, 10))
        : 0;
      if (id !== 'army') {
        let yaw = facing + side * (0.72 + 1.55 * refuse);
        if (guide) {
          const turn = Math.atan2(approach.x - u, approach.z - v) - yaw;
          yaw += guide * Math.atan2(Math.sin(turn), Math.cos(turn));
        }
        root.rotation.y = reset ? yaw : MathUtils.damp(root.rotation.y, yaw, 7, dt);
      }
      person.pose(
        t + side + z,
        false,
        side > 0 ? lift : 0,
        side < 0 ? lift : takeCart ? 0.2 : 1.2 * refuse + 1.14 * guide + 0.9 * high,
      );
      takeCart?.(undefined, t, 0, 0);
      for (const { hip, height } of stance) hip.position.y = height;
      const look = Math.max(guide, MathUtils.smoothstep(arrival, 0, 0.17));
      const up = MathUtils.smoothstep(arrival, delay, delay + 0.47) * (1 - guide);
      person.watch(
        MathUtils.lerp(approach.x, p.x, up),
        MathUtils.lerp(approach.z, p.z, up),
        look * (1 - refuse) * (1 - MathUtils.smoothstep(Math.hypot(p.x - u, p.z - v), 7, 13)),
        MathUtils.lerp(0.18 - 0.62 * high, ctx.commander.mounted ? -0.18 : 0, up),
      );
      terrain.solids?.civilians.push(root.position);
    };
  }

  // Other scenes also own the originals. Clones keep their head pivots independent.
  const buyer = actor(colors.army, 0xbb7954, true, false, 'captain', portrait('collector'));
  buyer.otherHand.name = 'ArmyBuyerLeft';
  const receivers = [
    receiver('watch', 1, actor(colors.watch, 0xc88a65, true, false, 'escort', portrait('guard'))),
    receiver('army', -1, buyer),
    receiver(
      'merchant',
      1,
      actor(colors.merchant, 0xb47451, false, false, 'parent', portrait('grainDriver')),
    ),
  ];
  const fixtures = posts.mesh();
  const patrol = new Group();
  stage.add(patrol);
  const sentry = actor(colors.watch, 0xc88a65, true, false, 'escort', portrait('guard'));
  sentry.root.name = 'GrainPostWatch';
  patrol.add(sentry.root);
  sentry.root.position.set(watchLine.x, terrain.heightAt(watchLine.x, watchLine.z), watchLine.z);
  const inspect = roadInspection(ctx, patrol, armyInspector(portrait('jailer')), buyer);
  fixtures.castShadow = fixtures.receiveShadow = true;
  stage.add(fixtures);
  let signalArm = 0;
  let previous: RouteOperation | undefined;
  let elapsed = 0;
  return (s: RouteOperation | undefined, dt: number, cart?: Object3D, preview = false) => {
    const reset = s !== previous || stage.visible !== (!!s || preview);
    previous = s;
    if (reset) {
      stage.visible = !!s || preview;
      patrol.visible = !!s;
      for (const hit of obstacles) hit.active = stage.visible;
      elapsed = 0;
    }
    if (!stage.visible) return;
    elapsed += dt;
    for (const draw of receivers) draw(s, elapsed, dt, reset, cart);
    sentry.root.visible = s?.grainCrew === 'watch';
    if (s && sentry.root.visible) {
      const dx = s.inspector.x-watchLine.x, dz = s.inspector.z-watchLine.z;
      const halt = MathUtils.smoothstep(3-Math.hypot(dx,dz),0,1.9);
      const facing = Math.atan2(dx, dz);
      const turn = facing - sentry.root.rotation.y;
      sentry.root.rotation.y = reset ? facing : sentry.root.rotation.y +
        Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 9));
      const wave = s.drawing ? 0.8 + 0.28 * Math.sin(elapsed * 6) : 0;
      const raised = halt * 1.8 + wave * (1 - halt);
      signalArm = reset ? raised : MathUtils.damp(signalArm, raised, 9, dt);
      sentry.pose(elapsed, false, signalArm, halt * 1.3);
    }
    if (s) inspect(s, elapsed, dt, reset, cart);
  };
}
