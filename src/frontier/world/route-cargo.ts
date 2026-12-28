import {
  CylinderGeometry,
  DoubleSide,
  Group,
  MathUtils,
  Mesh,
  MeshLambertNodeMaterial,
  type Object3D,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import { positionGeometry } from 'three/tsl';
import { district } from '../../sim/intake-road';
import { shipmentFork, warehouseLoad } from '../../sim/payroll';
import {
  cartStart,
  loadSeconds, ferrySeconds,
  merchantHandoff,
  type RouteOperation,
} from '../../sim/route-operation';
import type { FrontierContext } from '../types';
import { wagon } from './handcart';
import { Carving } from './paint';

const oak = 0x744126,
  iron = 0x352c28,
  brass = 0xba8344,
  hemp = 0xd2ab70;
// Keep the tackle solid from above and below, even on narrow diagonal beams.
function solidTackle(mesh: Mesh) {
  mesh.castShadow = mesh.receiveShadow = true;
  if (mesh.material instanceof MeshLambertNodeMaterial) {
    mesh.material.positionNode = positionGeometry;
    mesh.material.side = DoubleSide;
  }
}

const east = Math.PI / 2;
const cartLengthScale = 1.14;
const shaftEye = 1.49 * cartLengthScale;

// A loading rail cantilevers from the warehouse. The slings straddle the two
// iron bands on the actual inspected crate, which never leaves the payroll rig.
function loadingRail(ctx: FrontierContext, start: Vector3, site: Object3D) {
  const frame = new Carving(),
    sling = new Carving(),
    runner = new Carving();
  const dx = cartStart.x - start.x,
    dz = cartStart.z - start.z;
  const top = 3.47 + Math.max(0, ctx.terrain.heightAt(cartStart.x, cartStart.z) - start.y);
  frame.beam(oak, [0.23, top, -0.115], [dx - 0.23, top, dz + 0.115], 0.18, 0.22);
  frame.beam(iron, [0.23, top - 0.1, -0.115], [dx - 0.23, top - 0.1, dz + 0.115], 0.05, 0.26);
  for (const [x, z] of [
    [0, 0],
    [dx, dz],
  ]) {
    frame.beam(oak, [x, top, -1.25], [x, top, z + 0.12], 0.18);
    frame.beam(oak, [x, top + 1.18, -1.25], [x, top, z], 0.11);
    frame.block(iron, x, top, z, 0.22, 0.24, 0.27);
  }
  // The stationary skid remains under the original warehouse collider.
  for (const x of [-0.54, 0.54]) frame.block(oak, x, -0.025, 0, 0.14, 0.12, 0.85);
  for (let i = -2; i <= 2; i++)
    frame.block(i % 2 ? 0x996438 : oak, 0, 0.018, 0.17 * i, 1.43, 0.044, 0.16);
  for (const side of [-1, 1]) {
    runner.block(iron, 0, 0, side * 0.15, 0.25, 0.29, 0.06);
    runner.block(brass, 0, 0.04, side * 0.19, 0.092, 0.092, 0.035);
    for (const end of [-1, 1]) {
      sling.beam(hemp, [0, 1.41, 0], [side * 0.47, 0.82, end * 0.43], 0.057);
      sling.beam(hemp, [side * 0.47, 0.82, end * 0.43], [side * 0.47, 0.52, end * 0.43], 0.057);
      sling.block(iron, side * 0.47, 0.52, end * 0.43, 0.08, 0.11, 0.05);
    }
  }
  runner.block(brass, 0, -0.12, 0, 0.14, 0.1, 0.32);
  sling.block(iron, 0, 1.41, 0, 0.16, 0.12, 0.11);
  const cable = new Carving();
  cable.block(hemp, 0, -0.5, 0, 0.075, 1, 0.075);
  const rail = frame.mesh(),
    straps = sling.mesh(),
    block = runner.mesh(),
    line = cable.mesh();
  rail.name = 'WarehouseRail';
  line.name = 'WarehouseHoistLine';
  rail.position.copy(start);
  straps.name = 'CargoSling';
  block.name = 'CargoPulley';
  block.add(line);
  site.add(rail, straps, block);
  for (const mesh of [rail, straps, block, line]) {
    solidTackle(mesh);
  }
  return (progress: number, crate: Vector3) => {
    rail.position.copy(start);
    const travel = MathUtils.smoothstep(progress, 0.3, 0.82);
    block.position.set(start.x + dx * travel, start.y + top - 0.12, start.z + dz * travel);
    straps.visible = progress > 0 && progress < 1;
    straps.position.copy(crate);
    line.scale.y = straps.visible ? Math.max(0.02, block.position.y - crate.y - 1.41) : 0.18;
  };
}

// The mill's jib reaches the whole stopping window, not just the midpoint.
// The same inspected shipment travels from the wagon to the merchant's skid.
function millHoist(ctx: FrontierContext, site: Object3D) {
  const { terrain } = ctx;
  const x = merchantHandoff.x + 2.55,
    z = merchantHandoff.z - 2.32;
  const floor = terrain.heightAt(x, z);
  const mast = x + 1.05;
  const top = Math.max(floor, terrain.heightAt(merchantHandoff.x, z)) + 4.05;
  const base = new Carving(),
    tower = new Carving(),
    arm = new Carving(),
    gear = new Carving(),
    hooks = new Carving();
  const teal = 0x008876;
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const u = side * 0.43,
        v = end * 0.66;
      const h = terrain.heightAt(x + u, z + v) - floor - 0.14;
      base.beam(oak, [u, h, v], [u, 0.26, v], 0.16);
    }
    base.block(oak, side * 0.46, 0.225, 0, 0.13, 0.14, 1.66);
    base.block(teal, side * 0.55, 0.24, 0, 0.06, 0.14, 1.66);
    for (const end of [-1, 1]) {
      base.block(brass, side * 0.58, 0.24, end * 0.66, 0.025, 0.14, 0.08);
      // Seat the four irons on the existing teal bands of the lid.
      hooks.beam(hemp, [0, 1.46, 0], [side * 0.47, 0.94, end * 0.33], 0.06);
      hooks.block(iron, side * 0.47, 0.94, end * 0.33, 0.11, 0.085, 0.09);
    }
    gear.block(iron, 0, 0, side * 0.12, 0.22, 0.27, 0.05);
    gear.block(brass, 0, 0, side * 0.15, 0.087, 0.087, 0.03);
  }
  gear.block(iron, 0, -0.045, 0, 0.19, 0.19, 0.24);
  gear.block(brass, 0, -0.14, 0, 0.12, 0.07, 0.13);
  for (let i = -4; i <= 4; i++)
    base.block(i % 2 ? oak : 0xa06738, 0, 0.325, 0.18 * i, 1.16, 0.07, 0.17);
  const h = top - floor;
  tower.beam(oak, [mast - x, -0.42, 0], [mast - x, h + 0.53, 0], 0.24);
  for (const y of [0.26, 1.31, h - 0.3, h + 0.46])
    tower.block(iron, mast - x, y, 0, 0.29, 0.135, 0.29);
  tower.block(teal, mast - x, 1.71, 0, 0.25, 0.66, 0.25);
  tower.block(brass, mast - x, 1.71, 0, 0.26, 0.11, 0.26);
  tower.block(oak, mast - x, 0.12, 0, 0.56, 0.42, 0.62);
  tower.block(iron, mast - x, h, 0, 0.41, 0.31, 0.41);
  arm.beam(oak, [0, -0.91, 0], [-1.21, -0.08, 0], 0.15);
  arm.block(oak, -2.36, 0, 0, 4.92, 0.24, 0.23);
  arm.block(iron, -2.36, -0.134, 0, 4.92, 0.06, 0.26);
  arm.beam(hemp, [0, 0.47, 0], [-4.65, 0.12, 0], 0.075);
  hooks.block(iron, 0, 1.46, 0, 0.15, 0.1, 0.12);
  const cable = new Carving();
  cable.block(hemp, 0, -0.5, 0, 0.075, 1, 0.075);
  // The nested iron rail slides out for wagons stopped wide of the dock.
  const rail = new Carving();
  rail.block(iron, 2.31, 0, 0, 4.62, 0.12, 0.14);
  rail.block(brass, 0.06, 0, 0, 0.12, 0.18, 0.18);
  const skid = base.mesh(),
    extension = rail.mesh(),
    support = tower.mesh(),
    boom = arm.mesh(),
    runner = gear.mesh(),
    sling = hooks.mesh(),
    line = cable.mesh();
  skid.name = 'MillReceivingSkid';
  skid.position.set(x, floor, z);
  support.name = 'MillMast';
  support.position.copy(skid.position);
  boom.name = 'MillJib';
  boom.add(extension);
  solidTackle(extension);
  runner.name = 'MillPulley';
  boom.position.set(mast, top, z);
  sling.name = 'MillSling';
  line.name = 'MillHoistLine';
  for (const mesh of [skid, support, boom, runner, sling, line]) {
    site.add(mesh);
    solidTackle(mesh);
  }
  const post = terrain.solids?.add('stone', mast, z, 0.19, h);
  const hit = terrain.solids?.add('crate', x, z - 0.37, 0.54, 0.36, x, z + 0.37);
  if (site !== ctx.scene) {
    for (const item of [post, hit])
      if (item) Object.defineProperty(item, 'active', { get: () => site.parent === ctx.scene });
  }
  // The raised millrace runs beside the wagon lane. The receiving skid
  // forms the deck of the punt. Keep a single crate through lift and landing.
  const channel = new Carving(), hull = new Carving();
  channel.block(0x316e76,0,-.045,-2,2.04,.27,6.36);
  for (const side of [-1,1]) {
    channel.block(oak,side*1.06,-.06,-2,.16,.55,6.5);
    channel.block(0x618d8d,side*.93,.096,-2,.055,.01,6.3);
    channel.block(oak,0,.01,-2+side*3.22,2.26,.4,.14);
    for (let i=0; i<5; i++) {
      channel.block(oak,side*1.09,.02,1-i*1.5,.22,.82,.22);
      channel.block(iron,side*1.09,.32,1-i*1.5,.24,.066,.24);
    }
    hull.block(oak,side*.65,.18,0,.15,.31,1.87);
    hull.block(teal,side*.65,.34,0,.16,.08,1.87);
    hull.block(oak,0,.21,side*.95,1.38,.34,.12);
  }
  hull.block(oak,0,.1,0,1.32,.15,1.9);
  for (let i=0;i<22;i++) {
    channel.block(i%3 ? 0x64999c : 0x97b7b4, ((i*7)%17-8)*.087,.097,.95-i*.28,.12+(i%4)*.065,.013,.024);
  }
  const race = channel.mesh(), punt = hull.mesh();
  race.position.set(x,floor,z);
  race.name = 'Millrace';
  race.visible = punt.visible = false;
  site.add(race);
  skid.add(punt);
  const bed = new Vector3(x, floor + 0.345, z);
  const level = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -east);
  const hook = new Vector3(),
    down = new Vector3(0, -1, 0),
    span = new Vector3();
  let age = 0;
  return (s: RouteOperation | undefined, dt: number, reset: boolean, crate: Object3D) => {
    const delivered = s?.result === 'merchant';
    const staffed = s?.grainCrew === 'mill';
    race.visible = punt.visible = staffed;
    age = staffed ? (delivered ? ferrySeconds : s.ferry ?? 0)
      : !delivered ? 0 : reset ? 2 : Math.min(2, age + dt);
    const glide = staffed ? MathUtils.smoothstep(age,1.8,ferrySeconds) : 0;
    const bob = .036*Math.sin(glide * Math.PI * 4);
    skid.position.set(x,floor+bob,z-4*glide);
    bed.y = skid.position.y + .345;
    bed.z = skid.position.z;
    const lower = MathUtils.smoothstep(age, 1.03, 1.44);
    if (hit) hit.height = lower === 1 ? 1.3 : 0.36;
    let swing = 0;
    if (delivered || s?.ferry !== undefined) {
      const rise = MathUtils.smoothstep(age, 0.21, 0.53);
      const traverse = MathUtils.smoothstep(age, 0.51, 1.07);
      swing = Math.sin(2 * Math.PI * traverse);
      const height = Math.max(crate.position.y + 1.11, bed.y + 1.37);
      const lift = MathUtils.lerp(crate.position.y, height, rise);
      crate.position.lerp(bed, traverse);
      crate.position.x -= 0.075 * swing;
      crate.position.y = MathUtils.lerp(lift, bed.y, lower);
      crate.quaternion.slerp(level, traverse);
      crate.rotateX(-0.08 * swing);
    }
    // Start tracking as the cart approaches. Lower the irons before removing
    // the lashings and reel them back in only once the crate is resting.
    const approach = s?.loaded ? 1 - MathUtils.smoothstep(Math.abs(crate.position.z - z), 2.5, 6) : 0;
    const engage = MathUtils.smoothstep(age, 0, 0.21) * (1 - MathUtils.smoothstep(age, 1.44, 1.79));
    const reach = Math.max(approach, engage);
    sling.position.lerpVectors(bed, crate.position, reach);
    if (glide) sling.position.z = z;
    sling.quaternion.copy(level).slerp(crate.quaternion, reach);
    sling.position.y = MathUtils.lerp(top - 1.73, crate.position.y, engage);
    hook.set(0, 1.46, 0).applyQuaternion(sling.quaternion).add(sling.position);
    runner.position.copy(hook);
    runner.position.x += 0.13 * swing;
    runner.position.y = top - 0.16;
    // Keep the trolley on timber even at the far edge of the stopping window.
    extension.position.x = -Math.max(4.75, Math.hypot(runner.position.z - z, mast - runner.position.x) + 0.16);
    boom.rotation.y = Math.atan2(runner.position.z - z, mast - runner.position.x);
    runner.rotation.y = boom.rotation.y;
    line.position.copy(runner.position);
    span.subVectors(hook, runner.position);
    line.scale.y = span.length();
    line.quaternion.setFromUnitVectors(down, span.normalize());
    return age >= 0.21;
  };
}

// Verlet particles keep the traces moving as the horse brakes or turns.
// The hitch refresh after posing the mare never adds time.
function trace(length: number) {
  const points = Array.from({ length: length + 1 }, () => new Vector3());
  const previous = points.map(() => new Vector3());
  const delta = new Vector3(), start = new Vector3(), finish = new Vector3();
  let lastStep = 0;
  return (a: Vector3, b: Vector3, dt: number, reset: boolean) => {
    const span = a.distanceTo(b);
    const extra = MathUtils.clamp(1.06 - span, 0, 0.21);
    const rest = (span + extra) / length;
    // A large pose correction can take up all slack before the next physics step.
    const repin = dt === 0 && Math.abs(span - points[0].distanceTo(points[length])) > 0.05;
    if (reset || repin || dt > 0.15 || points[0].distanceTo(a) > 1 || points[length].distanceTo(b) > 1) {
      const sag = Math.min(0.31, Math.sqrt(0.375 * span * extra));
      for (let i = 0; i <= length; i++) {
        const t = i / length;
        points[i].lerpVectors(a, b, t).y -= 4 * sag * t * (1 - t);
        previous[i].copy(points[i]);
      }
      lastStep = 0;
      return points;
    }
    start.copy(points[0]);
    finish.copy(points[length]);
    const steps = Math.max(1, Math.ceil(dt * 90));
    const h = dt / steps;
    for (let k = 1; k <= steps; k++) {
      points[0].lerpVectors(start, a, k / steps);
      points[length].lerpVectors(finish, b, k / steps);
      if (!h) break;
      const inertia = lastStep ? Math.exp(-5 * h) * h / lastStep : 0;
      lastStep = h;
      for (let i = 1; i < length; i++) {
        const p = points[i];
        delta.subVectors(p, previous[i]);
        previous[i].copy(p);
        p.addScaledVector(delta, inertia).y -= 9.81 * h * h;
      }
      for (let pass = 0; pass < 8; pass++) {
        for (let j = 0; j < length; j++) {
          const i = pass % 2 ? length - j - 1 : j;
          delta.subVectors(points[i + 1], points[i]);
          const size = delta.length();
          if (!size) continue;
          delta.multiplyScalar((1 - rest / size) * (i === 0 || i === length - 1 ? 1 : 0.5));
          if (i) points[i].add(delta);
          if (i + 1 < length) points[i + 1].sub(delta);
        }
      }
    }
    return points;
  };
}

function harness(ctx: FrontierContext, body: Mesh, site: Object3D) {
  const group = new Group(),
    base = new Mesh(
      new CylinderGeometry(0.03, 0.03, 1, 7).rotateX(Math.PI / 2).translate(0, 0, 0.5),
      new MeshLambertNodeMaterial({ color: hemp }),
    );
  const saddle = ctx.scene.getObjectByName('MareSaddle');
  group.name = 'CargoHarness';
  site.add(group);
  base.castShadow = true;
  base.material.positionNode = positionGeometry;
  const straps = [-1, 1].map((side) => {
    const links = Array.from({ length: 6 }, () => base.clone());
    group.add(...links);
    return { side, links, solve: trace(links.length) };
  });
  const origin = new Vector3(),
    end = new Vector3(),
    axis = new Vector3(),
    forward = new Vector3(0, 0, 1);
  group.visible = false;
  return (attached: boolean, dt = 0, reset = false) => {
    const fresh = reset || !group.visible;
    group.visible = attached;
    if (!attached) return;
    const { position, heading, mounted } = ctx.commander;
    const yaw = heading ?? 0;
    for (const { side, links, solve } of straps) {
      body.localToWorld(origin.set(side * 0.42, 0.12, shaftEye));
      const width = side * (mounted ? 0.37 : 0.23);
      // Rear girth ring on the animated pad, including weight transfer.
      if (saddle && mounted) saddle.localToWorld(end.set(width, 1.175, -0.37));
      else
        end.set(
          position.x + Math.cos(yaw) * width - Math.sin(yaw) * 0.37,
          position.y + (mounted ? 1.17 : 0.98),
          position.z - Math.sin(yaw) * width - Math.cos(yaw) * 0.37,
        );
      const points = solve(origin, end, dt, fresh);
      for (let j = 0; j < links.length; j++) {
        const link = links[j];
        link.position.copy(points[j]);
        axis.subVectors(points[j + 1], link.position);
        link.scale.z = axis.length();
        link.quaternion.setFromUnitVectors(forward, axis.normalize());
      }
    }
  };
}

export function routeCargo(ctx: FrontierContext, site: Object3D = ctx.scene) {
  let crate = site.getObjectByName('WeaponsCrate')!;
  let moved = false;
  const receiving = district(warehouseLoad.x, warehouseLoad.z);
  const riversideCart = district(cartStart.x, cartStart.z);
  const home = new Vector3(
    warehouseLoad.x,
    ctx.terrain.heightAt(warehouseLoad.x, warehouseLoad.z),
    warehouseLoad.z,
  );
  const lift = loadingRail(ctx, home, site);
  const unload = millHoist(ctx, site);
  const { body } = wagon(true),
    rack = new Carving(),
    lash = new Carving();
  // The 1.4 m weapons chest fits between the end boards of the longer bed.
  // Scale only the woodwork. Its child wheel pair keeps the original radius.
  body.geometry.scale(1, 1, cartLengthScale);
  // The shared wagon bakes two identical spoke sets into one indexed mesh.
  // Split its draw range so each rim rolls its own arc through a bend.
  const leftWheel = body.children[0] as Mesh;
  const rightWheel = leftWheel.clone();
  const count = leftWheel.geometry.index!.count / 2;
  rightWheel.geometry = leftWheel.geometry.clone();
  leftWheel.geometry.setDrawRange(0, count);
  rightWheel.geometry.setDrawRange(count, count);
  leftWheel.name = 'CargoLeftWheel';
  rightWheel.name = 'CargoRightWheel';
  body.add(rightWheel);
  const hitch = harness(ctx, body, site);
  body.name = 'ShipmentCart';
  for (const side of [-1, 1]) {
    const z = side * 0.34;
    lash.block(hemp, 0, 1.13, z, 0.89, 0.038, 0.045);
    for (const end of [-1, 1]) {
      lash.beam(hemp, [end * 0.44, 1.13, z], [end * 0.54, 0.69, z], 0.04, 0.045);
      rack.block(iron, end * 0.54, 0.64, z, 0.06, 0.23, 0.093);
      rack.block(brass, end * 0.57, 0.67, z, 0.025, 0.066, 0.06);
    }
    // A pair of iron brackets seats the detachable ammunition case above the rim.
    rack.block(iron, 0.643, 0.55, side * 0.17, 0.25, 0.04, 0.055);
    rack.block(iron, 0.54, 0.6, side * 0.17, 0.044, 0.13, 0.055);
    rack.block(brass, side * 0.42, 0.12, shaftEye, 0.12, 0.14, 0.08);
  }
  const ties = lash.mesh();
  ties.name = 'CargoTies';
  body.add(rack.mesh(), ties);
  body.traverse((node) => {
    if (node instanceof Mesh) {
      node.castShadow = node.receiveShadow = true;
      if (node.material instanceof MeshLambertNodeMaterial)
        node.material.positionNode = positionGeometry;
    }
  });
  site.add(body);
  const identity = new Quaternion(),
    seats = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -east);
  const contacts = Array.from({ length: 8 }, () => new Vector3());
  const shafts = contacts.slice(6);
  let run: RouteOperation | undefined;
  function clear(x: number, z: number, yaw: number) {
    const grid = ctx.terrain.solids;
    if (!grid) return true;
    // Each 60 Hz step advances at most 12 cm, or 30 cm at a turning shaft.
    // Overlapping probes include the wheel rims, rear corners and both shafts.
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw);
    for (let i = 0; i < 10; i++) {
      const w = (i % 2 ? 1 : -1) * (i < 6 ? 0.34 : 0.42);
      const d = i < 6 ? ((i >> 1) - 1) * 0.55 : i < 8 ? 1.04 : 1.51;
      if (!grid.free(x + w * cos + d * sin, z - w * sin + d * cos, i < 6 ? 0.39 : 0.25, 0))
        return false;
    }
    return true;
  }
  function draw(s: RouteOperation | undefined, dt: number, forkPreview = false, riverside = !!s?.riverside) {
    if (moved !== riverside || !crate.parent) {
      moved = riverside;
      crate = site.getObjectByName('WeaponsCrate')!;
      const at = moved ? receiving : warehouseLoad;
      home.set(at.x, ctx.terrain.heightAt(at.x, at.z), at.z);
    }
    const reset = run !== s;
    const t = s?.loaded ? 1 - s.loading / loadSeconds : forkPreview ? 1 : 0;
    ties.visible = t >= 1;
    const { x, z } = s?.cargo ?? (forkPreview ? shipmentFork : moved ? riversideCart : cartStart);
    const yaw = s?.heading ?? (forkPreview ? -Math.PI / 4 : east);
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw);
    const right = ctx.terrain.heightAt(x + 0.65 * cos, z - 0.65 * sin),
      left = ctx.terrain.heightAt(x - 0.65 * cos, z + 0.65 * sin);
    const rise =
      ctx.terrain.heightAt(x + 0.5 * sin, z + 0.5 * cos) -
      ctx.terrain.heightAt(x - 0.5 * sin, z - 0.5 * cos);
    if (!s || run !== s) leftWheel.rotation.x = rightWheel.rotation.x = 0;
    else {
      const delta = yaw - body.rotation.y;
      const mid = yaw - delta / 2;
      const travel =
        ((x - body.position.x) * Math.sin(mid) + (z - body.position.z) * Math.cos(mid)) *
        Math.hypot(1, rise);
      leftWheel.rotation.x += (travel + 0.65 * delta) / 0.5;
      rightWheel.rotation.x += (travel - 0.65 * delta) / 0.5;
    }
    run = s;
    body.position.set(x, (left + right) / 2 + 0.5, z);
    body.rotation.set(-Math.atan(rise), yaw, Math.atan2(right - left, 1.3), 'YXZ');
    // The existing road wagon collider only handles eastbound carts.
    for (let i = 0; i < contacts.length; i++) {
      const width = (i % 2 ? 1 : -1) * (i < 6 ? 0.34 : 0.38);
      const length = (i < 6 ? ((i >> 1) - 1) * 0.45 : 1.12) * cartLengthScale;
      contacts[i].set(
        x + width * cos + length * sin,
        body.position.y,
        z - width * sin + length * cos,
      );
    }
    const solids = ctx.terrain.solids;
    if (solids) {
      solids.hitchShafts = s?.carrying ? shafts : undefined;
      solids.civilians.push(...contacts);
    }
    hitch(!!s?.carrying && t >= 1, dt, reset);
    if (!s?.loaded && !forkPreview) {
      crate.position.copy(home);
      crate.quaternion.identity();
    } else {
      // Deck is 0.245 m above the axle. Lowest plank starts at local y = 0.015.
      body.localToWorld(crate.position.set(0, 0.23, 0));
      crate.quaternion.copy(body.quaternion).multiply(seats);
      if (t < 1) {
        const rise = MathUtils.smoothstep(t, 0, 0.32),
          lower = MathUtils.smoothstep(t, 0.82, 1);
        const height = Math.max(home.y + 1.5, crate.position.y + 0.77);
        const settled = crate.position.y;
        crate.position.lerp(home, 1 - MathUtils.smoothstep(t, 0.3, 0.82));
        crate.position.y = MathUtils.lerp(MathUtils.lerp(home.y, height, rise), settled, lower);
        crate.quaternion.slerp(identity, 1 - lower);
      }
    }
    lift(t, crate.position);
    if (unload(s, dt, reset, crate)) ties.visible = false;
  }
  return Object.assign(draw, {
    body,
    clear,
    hitch: () => hitch(!!run?.carrying && run.loading === 0),
  });
}
