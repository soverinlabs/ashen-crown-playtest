import { MathUtils, Vector3 } from 'three/webgpu';
import type { actor } from './seizure';

type Person = ReturnType<typeof actor>;
type Point = { x: number; z: number; outboard?: boolean };
const { clamp, lerp, smoothstep } = MathUtils;
const up = new Vector3(0, 1, 0);

// The walkers pass along the north lane. Use the shoulder facing the
// loaders through the whole turn, even if the crew pauses mid-gesture.
export function loaderPost(lot: Point) {
  return { x: lot.x - 1.04, z: lot.z + 0.08, outboard: true };
}

function bearing(person: Person, target: Point, outboard = target.outboard) {
  const aim =
    Math.atan2(target.x - person.root.position.x, target.z - person.root.position.z) -
    person.root.rotation.y;
  return clamp(Math.atan2(Math.sin(aim), Math.cos(aim)), outboard ? -2.36 : -0.55, 1.1);
}

// Apply once after the actor's ordinary pose. Both clocks start with the
// player's action, so stopping to inspect the scene preserves the exchange.
export function callWitness(person: Person, age: number, target: Point, cargo = false) {
  if (!(age > 0 && age < 0.65)) return;
  const side = target.outboard ? -1 : 1;
  const palm = target.outboard ? person.otherHand : person.hand;
  const upper = palm.parent!;
  if (upper === person.root) return;
  const chest = upper.parent!;
  const rise = smoothstep(age, 0, 0.25) - smoothstep(age, 0.39, 0.65);
  const wrist = smoothstep(age, 0.065, 0.3) - smoothstep(age, 0.425, 0.65);
  const angle = bearing(person, target);
  // Open palm beside the brow at the market. At the seal, follow
  // the line to the load and extend the elbow instead of waving again.
  if (target.outboard) chest.rotation.y = lerp(chest.rotation.y, 0.36 * angle, rise);
  else chest.rotation.y += rise * (cargo ? 0.36 * angle : 0.22);
  upper.rotation.x = lerp(upper.rotation.x, cargo ? -1.3 : -1.96, rise);
  if (!cargo) upper.rotation.y = rise * 0.58;
  upper.rotation.z += rise * (cargo ? side * 0.06 : 0.23);
  // Swing the reach about the shoulder after lifting so he can point
  // either side of his chest without changing the ordinary pose order.
  if (cargo) upper.rotateOnWorldAxis(up, (0.7 * angle - side * 0.49) * rise);
  palm.rotation.x = lerp(palm.rotation.x, cargo ? -0.1 : -1.18, wrist);
  palm.rotation.y = wrist * (cargo ? side * 0.05 : -0.44);
  person.watch(target.x, target.z, rise, cargo ? 0.22 : -0.12);
}

// The witness answers on the exposed side. At the loading bay, fold the
// palm inward to attest instead of echoing the high market signal.
export function answerMarcus(person: Person, age: number, target: Point, cargo = false) {
  if (!(age > 0.3 && age < 1.15)) return;
  const palm = target.outboard ? person.otherHand : person.hand;
  const upper = palm.parent!;
  if (upper === person.root) return;
  const chest = upper.parent!;
  const turn = smoothstep(age, 0.3, 0.55) - smoothstep(age, 0.8, 1.15);
  const reach = smoothstep(age, 0.37, 0.66) - smoothstep(age, 0.85, 1.15);
  const fold = smoothstep(age, 0.51, 0.78) - smoothstep(age, 0.84, 1.12);
  if (target.outboard) {
    const angle = bearing(person, target);
    chest.rotation.y = lerp(chest.rotation.y, 0.42 * angle, turn);
    upper.rotation.x = lerp(upper.rotation.x, -1.44, reach);
    upper.rotateOnWorldAxis(up, (0.63 * angle + 0.3) * reach);
    palm.rotation.x = lerp(palm.rotation.x, -0.89, fold);
    palm.rotation.z += fold * 0.36;
    person.watch(target.x, target.z, turn, 0.19 * fold);
    return;
  }
  chest.rotation.y += 0.34 * turn;
  upper.rotation.x = lerp(upper.rotation.x, cargo ? -1.24 : -1.68, reach);
  upper.rotation.y = reach * 0.42;
  upper.rotation.z += 0.3 * reach;
  palm.rotation.x = lerp(palm.rotation.x, cargo ? -1.28 : -1.24, fold);
  palm.rotation.z -= fold * (cargo ? 1.08 : 0.23);
  person.watch(target.x, target.z, turn, 0.23 * fold);
}

// Only the addressed loader answers. Keep the chest and lid arm planted
// while the free hand comes up in receipt, followed by a short nod.
export function acknowledgeCover(person: Person, age: number, target: Point) {
  if (!(age > 0.69 && age < 1.5)) return;
  const palm = person.otherHand;
  const upper = palm.parent!;
  const look = smoothstep(age, 0.69, 0.92) - smoothstep(age, 1.24, 1.5);
  const wave = smoothstep(age, 0.76, 1.02) - smoothstep(age, 1.19, 1.5);
  const nod = smoothstep(age, 0.98, 1.13) - smoothstep(age, 1.13, 1.32);
  upper.rotation.x = lerp(upper.rotation.x, -1.86, wave);
  upper.rotateOnWorldAxis(up, clamp(bearing(person, target, true) + 0.4, -1.96, 0.05) * wave);
  palm.rotation.x = lerp(palm.rotation.x, -1.13, wave);
  person.watch(target.x, target.z, look, 0.32 * nod);
}
