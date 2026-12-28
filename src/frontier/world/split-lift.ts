import { MathUtils, Object3D, Vector3 } from 'three/webgpu';
import { yardLots } from '../../sim/payroll';
import type { Split } from '../../sim/split-shipment';
import type { FrontierContext } from '../types';
import { loaderPost } from './marketSignals';
import { reachGrip } from './reach-grip';
import type { actor } from './seizure';

type Porter = ReturnType<typeof actor>;
const { lerp, smoothstep } = MathUtils;
const post = loaderPost(yardLots[0]);
const deckHeight = 0.725;

// Accelerate into a steady pace and brake over the last part of the step.
function travel(time: number, start: number, end: number, ramp: number) {
  const elapsed = MathUtils.clamp(time - start, 0, end - start);
  const left = end - start - elapsed;
  const speed = 1 / (end - start - ramp);
  if (elapsed < ramp) return (speed * elapsed * elapsed) / (2 * ramp);
  if (left < ramp) return 1 - (speed * left * left) / (2 * ramp);
  return speed * (elapsed - ramp / 2);
}

// Use the same palm sockets as the loader's ordinary work at the warehouse.
function grips(porter: Porter, frame: Object3D) {
  const left = reachGrip(porter.otherHand),
    right = reachGrip(porter.hand);
  const target = new Object3D();
  return (weight: number, x: number, y: number, z: number) => {
    if (!weight) return;
    frame.localToWorld(target.position.set(-x, y, z));
    left(target, weight);
    frame.localToWorld(target.position.set(x, y, z));
    right(target, weight);
  };
}

export function splitGrip(porter: Porter, cart: Object3D) {
  const solve = grips(porter, cart);
  // Clear the side rails between letting go of the case and taking the handles.
  return (weight: number, pull = 1) =>
    solve(
      weight,
      lerp(0.26, 0.29, pull),
      lerp(deckHeight, 0.86, pull) + 0.72 * pull * (1 - pull),
      -1.02 * pull,
    );
}

export function splitLift(
  ctx: FrontierContext,
  cart: Object3D,
  pack: Object3D,
  feet: ReturnType<typeof import('./split-stride').splitFeet>,
) {
  const forward = new Vector3(),
    held = new Vector3(),
    deck = new Vector3();
  let irons: ReturnType<typeof grips>,
    handles: ReturnType<typeof splitGrip>,
    previous: Split | undefined;
  return (porter: Porter, b: Split, t: number, dt: number) => {
    irons ??= grips(porter, pack);
    handles ??= splitGrip(porter, cart);
    const u = b.lift;
    // Road inspection places the case on the actual wagon brackets each frame.
    // Step outboard to collect it, then round the driver behind the wagon.
    forward.set(0, 0, 1).applyQuaternion(pack.quaternion).setY(0).normalize();
    const approach = travel(u, 0, 0.5, 0.09);
    const carry = travel(u, 0.56, 1.73, 0.08);
    // Ease into the wider first half of the arc while pivoting off the rail.
    const arc = carry - 0.4 * carry * (1 - carry) ** 2;
    const back = smoothstep(u, 1.83, 2.16);
    const yaw = cart.rotation.y;
    const behind = lerp(0.58, 1.43, back);
    const pickupX = pack.position.x - forward.x * 0.53;
    const pickupZ = pack.position.z - forward.z * 0.53;
    const x =
      lerp(lerp(post.x, pickupX, approach), cart.position.x - Math.sin(yaw) * behind, arc) -
      1.85 * Math.sin(Math.PI * arc);
    const z = lerp(
      lerp(post.z - 0.62, pickupZ, approach),
      cart.position.z - Math.cos(yaw) * behind,
      smoothstep(arc, 0.065, 0.935),
    );
    const { root } = porter;
    root.position.set(x, ctx.terrain.heightAt(x, z), z);
    const face = Math.atan2(forward.x, forward.z);
    const pivot = lerp(Math.PI / 2, face, smoothstep(u, 0, 0.39)) - 0.9 * smoothstep(u, 0.54, 0.95);
    root.rotation.y = lerp(pivot, yaw, smoothstep(u, 0.95, 1.65));
    const lower = smoothstep(u, 1.51, 1.77);
    const bend = lower - smoothstep(u, 1.84, 2.1);
    const reach = smoothstep(u, 0.13, 0.47) - 0.72 * bend;
    porter.pose(t, false, reach, reach, 0, 1, 0, 0, bend);
    feet(porter, u < 1.83 ? 1 : -1, dt, b !== previous, smoothstep(u, 2.02, 2.2));
    previous = b;

    // Fold at the waist as the knee bends, keeping the hem over the hips.
    const torso = porter.hand.parent!.parent!;
    const lean = bend * 0.54;
    torso.rotation.x += lean;
    torso.position.y += 0.71 * (1 - Math.cos(lean));
    torso.position.z -= 0.71 * Math.sin(lean);

    const lift = smoothstep(u, 0.52, 0.64);
    const clear = 0.1 * (1 - smoothstep(u, 0.57, 1.08));
    root.localToWorld(held.set(0, 1.23 + clear - 0.42 * lower, 0.5 + 0.08 * lower));
    cart.localToWorld(deck.set(0, deckHeight, 0));
    const land = smoothstep(u, 1.69, 1.78);
    pack.position.lerp(held, lift).lerp(deck, land);
    pack.quaternion.slerp(root.quaternion, lift).slerp(cart.quaternion, land);
    if (u <= 1.8) irons(smoothstep(u, 0.4, 0.52), 0.26, 0, 0);
    else handles(1, smoothstep(u, 1.8, 2.16));
  };
}
