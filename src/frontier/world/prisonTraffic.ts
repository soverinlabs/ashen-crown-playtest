import { districtX, districtZ } from '../../sim/intake-road';
import { MathUtils, Mesh, Vector3, type Group, type Object3D } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FrontierContext } from '../types';
import { portraitCopies } from './faces';
import { shaftGrip, wagon } from './handcart';
import { prisonCage } from './prisonCage';
import type { actor, wagonGrip } from './seizure';

// Only the secondary wagon stays locked. Batch rigid fittings and the seated
// prisoner's folded legs, leaving the head, chest and walking cast animated.
function batchFixed(parent: Object3D, parts: Mesh[]) {
  parent.updateWorldMatrix(true, true);
  const local = parent.matrixWorld.clone().invert();
  const geometry = mergeGeometries(
    parts.map((m) => m.geometry.applyMatrix4(local.clone().multiply(m.matrixWorld))),
  );
  const merged = new Mesh(geometry, parts[0].material);
  merged.castShadow = merged.receiveShadow = true;
  parent.add(merged);
  for (const mesh of parts) mesh.removeFromParent();
}

// A separate detail enters the service arch as the main escort approaches receiving.
// Integrate a short acceleration and a longer braking ramp on the saved road clock.
function travel(t: number) {
  const start = 0.6,
    brake = 1.2,
    end = 9;
  const seconds = MathUtils.clamp(t, 0, end);
  const distance =
    seconds < start
      ? seconds ** 2 / (2 * start)
      : seconds > end - brake
        ? end - (start + brake) / 2 - (end - seconds) ** 2 / (2 * brake)
        : seconds - start / 2;
  return distance / (end - (start + brake) / 2);
}

export function prisonTraffic(
  ctx: FrontierContext,
  group: Group,
  cast: typeof actor,
  grip: typeof wagonGrip,
) {
  const head = portraitCopies(ctx.scene);
  const carrier = cast(0x674134, 0xa76a42, true, false, 'escort', head('driver'));
  const guard = cast(0x4c344b, 0x975432, true, false, '', head('escort'));
  const rider = cast(0xb37839, 0xac7046, false, false, 'parent', head('grainDriver'));
  const walker = cast(0x6f7553, 0xb9794d, false, false, 'parent', head('parent'));
  const { body, roll } = wagon(true);
  const cage = prisonCage(body);
  body.name = 'ServicePrisonWagon';
  batchFixed(
    body,
    body.children.filter((n): n is Mesh => n instanceof Mesh && n.material === cage.gate.material),
  );
  carrier.root.name = 'ServiceCarrier';
  guard.root.name = 'ServiceEscort';
  rider.root.name = 'ServicePrisonerSeated';
  walker.root.name = 'ServicePrisonerWalking';
  guard.patrol();
  group.add(body, carrier.root, guard.root, walker.root);
  rider.pose(0, false, 0, 0, 1);
  const legs: Mesh[] = [];
  for (const limb of rider.root.children) {
    if (!limb.getObjectByName('LeftBoot') && !limb.getObjectByName('RightBoot')) continue;
    limb.traverse((n) => {
      if (n instanceof Mesh) legs.push(n);
    });
  }
  if (legs.length) batchFixed(rider.root, legs);
  body.add(rider.root);
  rider.root.position.set(0, -0.07, 0.16);
  rider.root.rotation.y = Math.PI;
  const hold = grip();
  const contacts = Array.from({ length: 8 }, () => new Vector3());
  const floor = ctx.terrain.heightAt;
  const yaw = Math.PI + Math.atan2(0.36, 9.4);
  const dx = Math.cos(yaw) * 0.65,
    dz = -Math.sin(yaw) * 0.65;

  let staged = false;
  return (elapsed: number, walkable: boolean) => {
    // The service party waits beyond the kitchen. Keep its geometry in the
    // scene, but skip ground samples, posing and contacts until approached.
    if (
      staged &&
      elapsed === 0 &&
      body.position.distanceToSquared(ctx.commander.position) > 35 ** 2
    )
      return;
    staged = elapsed === 0;
    const t = Math.max(0, elapsed);
    const distance = travel(t);
    const poseTime = t || ctx.time;
    const x = districtX - 202.1 - 0.36 * distance,
      z = districtZ - 5.1 - 9.4 * distance;
    // Bank about the axle using the live grade under each wheel,
    // keeping the seated prisoner and both shaft grips in the wagon frame.
    const left = floor(x - dx, z - dz),
      right = floor(x + dx, z + dz);
    const bank = Math.atan2(right - left, 1.3);
    body.position.set(x, (left + right) / 2 + 0.5 / Math.cos(bank), z);
    body.rotation.set(0, yaw, bank, 'YXZ');
    roll(distance * Math.hypot(9.4, 0.36));
    const moving = distance > 0 && distance < 1;
    body.localToWorld(carrier.root.position.set(0, -0.5, 1.35));
    carrier.root.position.y = floor(carrier.root.position.x, carrier.root.position.z);
    carrier.root.rotation.copy(body.rotation);
    // Pull into the shafts as the axle starts. Settle back before it stops.
    // The prisoner faces backwards, so his weight comes forward on departure.
    // All reactions use the existing road clock, including on a resumed journey.
    const pull = MathUtils.smoothstep(t, 0, 0.32) - MathUtils.smoothstep(t, 0.6, 1.18);
    const brake = MathUtils.smoothstep(t, 7.76, 8.48) - MathUtils.smoothstep(t, 8.92, 9.36);
    const effort =
      0.23 * (MathUtils.smoothstep(t, 0, 0.6) - MathUtils.smoothstep(t, 7.8, 9)) +
      0.32 * pull -
      0.39 * brake;
    carrier.pose(poseTime, moving, 0, 0, 0, 1, effort);
    hold(carrier, body, shaftGrip);
    carrier.watch(districtX - 203.8, districtZ - 17, brake, -0.14);
    rider.pose(poseTime, false, pull, pull, 1);
    // His head is wagon-local. Follow the foot escort, then duck at the arch.
    rider.watch(-0.87, -2, 0.54 + 0.36 * brake, 0.12 + 0.21 * brake);
    rider.detain(1);

    // Leave the latch clear. The escort slows a step behind his charge and
    // calls up to the receiving door once the wagon has cleared the arch.
    const foot = travel(t - 0.24),
      escort = travel(t - 0.46);
    const px = districtX - 202.12 - 0.25 * foot,
      pz = districtZ - 3.39 - 9.46 * foot;
    const gx = districtX - 201.08 - 0.35 * escort,
      gz = districtZ - 3.18 - 9.42 * escort;
    walker.root.position.set(px, floor(px, pz), pz);
    walker.root.rotation.y = Math.PI + 0.026;
    walker.pose(poseTime, foot > 0 && foot < 1);
    walker.detain(1);
    walker.watch(x, z, 0.86, 0.22);
    // The call draws the second prisoner's gaze after the guard raises his arm.
    const look = MathUtils.smoothstep(t, 7.86, 8.56) - MathUtils.smoothstep(t, 9.61, 10.4);
    walker.watch(districtX - 205.6, districtZ - 17, look, -0.21);
    const signal = MathUtils.smoothstep(t, 7.4, 8.13) - MathUtils.smoothstep(t, 9.08, 9.8);
    guard.root.position.set(gx, floor(gx, gz), gz);
    guard.root.rotation.y = yaw + 0.54 * MathUtils.smoothstep(t, 8.85, 9.48);
    guard.pose(poseTime, escort > 0 && escort < 1, signal * 2.45);
    guard.watch(px, pz, 0.84 * (1 - signal));
    guard.watch(districtX - 202.5, districtZ - 18, signal, -0.18);

    const grid = ctx.terrain.solids;
    if (walkable && grid) {
      grid.civilians.push(carrier.root.position, walker.root.position, guard.root.position);
      grid.wagon(body.position, contacts, ctx.commander.mounted, yaw);
    }
  };
}
