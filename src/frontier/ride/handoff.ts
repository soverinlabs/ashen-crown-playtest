import { MathUtils, Vector3 } from 'three/webgpu';
import type { Sculpt } from '../army/sculpt';
import type { FrontierContext } from '../types';

export type Exchange = NonNullable<FrontierContext['handling']>['workshop'];
export type Palm = { x: number; y: number; z: number };

// At a distance Veyra packs or draws the goods himself. Never throw a parcel across the street.
export function handoff(
  position: Vector3,
  seller: Palm | undefined,
  buying: boolean,
  elapsed: number,
) {
  const smooth = MathUtils.smoothstep;
  const transfer = smooth(elapsed, 0.39, 0.59);
  if (seller) {
    const gap = Math.hypot(seller.x - position.x, seller.y - position.y, seller.z - position.z);
    const reach = (1 - smooth(gap, 0.16, 0.43)) * (buying ? 1 - transfer : transfer);
    position.x += (seller.x - position.x) * reach;
    position.y += (seller.y - position.y) * reach;
    position.z += (seller.z - position.z) * reach;
  }
  return buying
    ? smooth(elapsed, 0.32, 0.42) * (1 - smooth(elapsed, 0.72, 0.91))
    : smooth(elapsed, 0.12, 0.31) * (1 - smooth(elapsed, 0.57, 0.69));
}

export function timber(s: Sculpt) {
  for (const z of [-0.067, 0.067, 0]) {
    const y = z === 0 ? 0.065 : -0.04;
    s.rod(z === 0 ? 0xe1a859 : 0xb26e33, [-0.31, y, z], [0.31, y, z], 0.071, 0.071, 8);
  }
  for (const x of [-0.17, 0.17]) {
    for (const side of [-1, 1]) s.rod(0xe6cc91, [x, -0.09, side * 0.135], [x, 0.126, 0], 0.016);
    s.rod(0xe6cc91, [x, -0.09, -0.135], [x, -0.09, 0.135], 0.016);
  }
}

export function masonry(s: Sculpt, kiln: boolean) {
  for (const side of [-1, 1]) {
    const x = side * 0.119;
    s.loft(kiln ? 0xcd6434 : 0xaaa9a2, 8, [
      [-0.07, 0.104, 0.12, 0, x],
      [-0.045, 0.121, 0.139, 0, x],
      [0.08, 0.121, 0.139, 0, x],
      [0.105, 0.105, 0.12, 0, x],
    ]);
    for (const z of [-0.138, 0.138]) s.rod(0x684026, [x, -0.066, z], [x, 0.112, z], 0.014);
    s.rod(0x925a31, [x, 0.11, -0.138], [x, 0.11, 0.138], 0.014);
  }
}

export function bread(s: Sculpt) {
  for (const x of [-0.125, 0.125])
    for (const y of [-0.059, 0.072]) {
      s.loft(0xe2a046, 12, [
        [y - 0.069, 0.082, 0.11, 0, x],
        [y, 0.123, 0.162, 0, x],
        [y + 0.068, 0.076, 0.114, 0, x],
      ]);
      for (const z of [-0.06, 0, 0.06])
        s.rod(
          0xffda89,
          [x - 0.069, y + 0.065, z - 0.018],
          [x + 0.069, y + 0.065, z + 0.018],
          0.012,
        );
    }
}
