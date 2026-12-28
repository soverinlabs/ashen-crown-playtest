import { MathUtils, Quaternion, Vector3, type Object3D } from 'three/webgpu';
import type { Split } from '../../sim/split-shipment';
import type { FrontierContext } from '../types';
import type { actor } from './seizure';
import { splitGrip } from './split-lift';

type Porter = ReturnType<typeof actor>;
const { clamp, lerp, smoothstep } = MathUtils;

function boot(root: Object3D, name: string) {
  const foot = root.getObjectByName(name)!;
  const shin = foot.parent!;
  const thigh = shin.parent!;
  return { foot, shin, thigh, planted: false, release: 1, x: 0, z: 0, yaw: 0 };
}

// Ordinary payroll animates only the pitch of each boot. On a cancelled lift
// keep that frame’s pitch and clear the corrections made for a side-step.
export function resetSplitFeet(porter: Porter) {
  for (const name of ['LeftBoot', 'RightBoot']) {
    const boot = porter.root.getObjectByName(name)!;
    boot.rotation.set(boot.rotation.x, 0, 0);
  }
}

// staffLot poses this same actor at the warehouse before every route frame.
// Keep the step clock here, measured at the porter's hips, including the
// distance he walks around the outside of a corner. Backing up unwinds it.
export function splitFeet(ctx: FrontierContext) {
  const sole = new Quaternion(),
    right = new Vector3(1, 0, 0),
    up = new Vector3(0, 1, 0);
  const stride = 1.86;
  let legs: ReturnType<typeof boot>[];
  let lastX = 0,
    lastZ = 0,
    cycle = 0,
    heading = 0,
    weight = 0,
    ready = true;
  return (porter: Porter, travel: number, dt: number, reset: boolean, settle = 0) => {
    const root = porter.root;
    const { x, y, z } = root.position;
    const yaw = root.rotation.y;
    legs ??= [boot(root, 'LeftBoot'), boot(root, 'RightBoot')];
    const dx = x - lastX,
      dz = z - lastZ;
    lastX = x;
    lastZ = z;
    const distance = Math.hypot(dx, dz);
    if (reset || distance > 0.9) {
      cycle = weight = 0;
      ready = true;
      heading = yaw;
      legs[0].planted = legs[1].planted = false;
      legs[0].release = legs[1].release = 1;
      legs[0].yaw = yaw - 0.11;
      legs[1].yaw = yaw + 0.11;
    } else if (dt > 0) {
      const sign = Math.sign(travel);
      cycle = (cycle + sign * distance) % stride;
      if (distance > 1e-5) {
        ready = false;
        const turn = Math.atan2(sign * dx, sign * dz) - heading;
        heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-24 * dt));
      }
      weight = MathUtils.damp(weight, Math.min(1, distance / (dt * 1.6)), 23, dt);
    }
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw);
    const turn = heading - yaw;
    const angle = clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -1.15, 1.15);
    const forward = Math.cos(angle),
      across = Math.sin(angle);
    const stance = 0.34 - 0.2 * Math.abs(across);
    const crouch = porter.hand.parent!.parent!.position.y;
    for (let i = 0; i < 2; i++) {
      const leg = legs[i],
        side = i ? 1 : -1;
      // The sole stays at its landing point through stance. During recovery
      // match its velocity at both ends, rolling over the toe, then the heel.
      const u = MathUtils.euclideanModulo(cycle - 0.058 + (i ? 0 : stride / 2) + stance, stride);
      const swing = clamp((u - 2 * stance) / (stride - 2 * stance), 0, 1);
      const step = stance - u + stride * smoothstep(swing, 0, 1);
      const lift = Math.sin(Math.PI * swing) ** 2 * weight;
      const roll =
        weight *
        (0.38 *
          smoothstep(u, 1.55 * stance, 2 * stance + 0.08) *
          (1 - smoothstep(u, 2 * stance + 0.08, stride / 2 + stance)) -
          0.15 * (1 - smoothstep(u, 0, 0.56 * stance) + smoothstep(u, 1.49, stride)));
      // A side-step opens the leading leg and gathers the trailing leg.
      // Turn each boot in the air, never spin a planted sole with the chest.
      let ax = side * (0.112 + 0.17 * Math.abs(across)) + step * across;
      let az = step * forward - 0.112 * side * across;
      if (ready) {
        ax = side * 0.104;
        az = side * 0.058;
      }
      if (!swing && !leg.planted) {
        ax = side * clamp(side * ax, 0.08, 0.42);
        leg.x = x + cos * ax + sin * az;
        leg.z = z - sin * ax + cos * az;
      }
      leg.release = swing ? Math.min(1, leg.release + distance / 0.32) : 0;
      const free = smoothstep(leg.release, 0, 1);
      ax = lerp((leg.x - x) * cos - (leg.z - z) * sin, ax, free);
      az = lerp((leg.x - x) * sin + (leg.z - z) * cos, az, free);
      if (swing && distance > 1e-5) {
        const delta = yaw + 0.48 * angle + 0.09 * side - leg.yaw;
        leg.yaw += clamp(Math.atan2(Math.sin(delta), Math.cos(delta)), -9 * dt, 9 * dt);
      }
      leg.planted = !swing;
      ax = lerp(side * clamp(side * ax, 0.08, 0.42), side * 0.104, settle);
      az = lerp(clamp(az, -0.41, 0.41), side * 0.058, settle);
      const twist = lerp(leg.yaw - yaw, side * 0.11, settle);
      const worldX = x + ax * cos + az * sin;
      const worldZ = z - ax * sin + az * cos;
      const fx = Math.sin(yaw + twist),
        fz = Math.cos(yaw + twist);
      const toe = ctx.terrain.heightAt(worldX + fx * 0.219, worldZ + fz * 0.219);
      const heel = ctx.terrain.heightAt(worldX - fx * 0.093, worldZ - fz * 0.093);
      const pitch = roll * (1 - settle) - Math.atan2(toe - heel, 0.312);
      const edge = roll > 0 ? 0.219 : -0.093;
      const rock = 0.08 * Math.sin(pitch) + edge * (1 - Math.cos(pitch));
      const ground = roll > 0 ? toe : heel;
      const ankle =
        ground - y + 0.08 * Math.cos(pitch) + edge * Math.sin(pitch) + 0.11 * lift * (1 - settle);
      // Solve the original thigh and calf lengths, leaving the pelvis free
      // to sink under the load and the shoe free to turn under the knee.
      const hipX = lerp(side * 0.104, ax, 0.19),
        hipZ = 0.16 * az;
      const h = ax + Math.sin(twist) * rock - hipX;
      const d = az + Math.cos(twist) * rock - hipZ;
      const height = Math.min(
        0.729 + crouch - ankle - 0.025 * weight * (1 - settle),
        Math.sqrt(Math.max(0, 0.649 ** 2 - h * h - d * d)),
      );
      const bend = Math.acos(
        clamp((height * height + h * h + d * d - 0.35 ** 2 - 0.3 ** 2) / (2 * 0.35 * 0.3), -1, 1),
      );
      const thigh =
        -Math.atan2(d, Math.hypot(h, height)) -
        Math.atan2(0.3 * Math.sin(bend), 0.35 + 0.3 * Math.cos(bend));
      leg.thigh.position.set(hipX, ankle + height, hipZ);
      leg.thigh.rotation.set(thigh, 0, Math.atan2(h, height), 'ZXY');
      leg.shin.rotation.x = bend;
      leg.foot.quaternion
        .copy(leg.thigh.quaternion)
        .multiply(leg.shin.quaternion)
        .invert()
        .multiply(sole.setFromAxisAngle(up, twist))
        .multiply(sole.setFromAxisAngle(right, pitch));
    }
    return weight * Math.cos((cycle * 2 * Math.PI) / stride);
  };
}

export function splitStride(ctx: FrontierContext, cart: Object3D) {
  const feet = splitFeet(ctx);
  let lastDistance = 0,
    previous: Split | undefined,
    grip: ReturnType<typeof splitGrip>,
    push = 0;
  return (porter: Porter, b: Split, t: number, dt: number, yaw: number) => {
    const x = cart.position.x - 1.43 * Math.sin(yaw);
    const z = cart.position.z - 1.43 * Math.cos(yaw);
    porter.root.position.set(x, ctx.terrain.heightAt(x, z), z);
    porter.root.rotation.y = yaw;
    const hold = 1 - smoothstep(b.confiscation ?? 0, 0.1, 0.46);
    porter.pose(t, false, hold, hold);
    const reset = previous !== b;
    previous = b;
    const backing = b.distance < lastDistance;
    lastDistance = b.distance;
    const force = b.phase === 'moving' ? 1 : b.phase === 'retreat' ? 0.28 : 0;
    push = reset ? 0 : MathUtils.damp(push, force, 13, dt);
    const torso = porter.hand.parent!.parent!;
    // Follow the handles down steep pitches with the knees and waist.
    const descent = clamp(porter.root.position.y - cart.position.y, 0, 0.25) * hold;
    const lean = 0.16 * push + 0.85 * descent;
    torso.rotation.x += lean;
    torso.position.z -= 0.71 * lean;
    torso.position.y -= 0.44 * descent;
    const sway = feet(porter, backing ? -1 : 1, dt, reset);
    torso.position.x += 0.027 * sway;
    torso.position.y -= 0.027 * sway * sway + 0.016 * push;
    grip ??= splitGrip(porter, cart);
    grip(hold);
  };
}
