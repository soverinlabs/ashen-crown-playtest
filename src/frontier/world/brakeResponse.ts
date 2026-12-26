import { MathUtils } from 'three/webgpu';
import type { actor } from './seizure';

const { smoothstep } = MathUtils;
type Person = ReturnType<typeof actor>;

// Set both feet before the guard shoves. Lean with the axle as it rocks.
// A bystander blocking the last step also blocks both grips.
export function holdBrake(
  person: Person,
  time: number,
  moving: boolean,
  approach: number,
  haul: number,
  travel: number,
  grip: (person: Person, amount: number, rim?: boolean) => void,
) {
  const hold = smoothstep(approach, 0.86, 1);
  const settle = smoothstep(approach, 0.65, 0.98);
  const loaded = 1 - smoothstep(haul, 0.8, 1.55);
  const load = settle * loaded;
  const tip = smoothstep(travel, 0.22, 0.43);
  const rim = hold * loaded;
  person.hand.rotation.set(0, 0, 0);
  person.hand.scale.setScalar(1);
  person.pose(time, moving, 1.42 * hold, 1.22 * rim, 0, 1, (-0.39 + 0.67 * tip) * settle, 0, load);
  if (hold) grip(person, hold);
  if (rim) grip(person, rim, true);
}
