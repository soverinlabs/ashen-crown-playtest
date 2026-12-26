import { SCALE, type FrontierContext } from '../types';
import type { Carving } from './paint';

// One location for the stall, collision footprint and approach cue.
export const dealer = { x: -257 / SCALE, z: -5 / SCALE };
// Meet the farm worker beside the cart, clear of the bell tower.
export function farmStop(site: { x: number; z: number }) {
  return { x: site.x - 1.8, z: site.z };
}
export function riverStop(site: { x: number; z: number }) {
  return { x: site.x - 2.1, z: site.z - 1.2 };
}
export const stallYaw = 1.38;
export const seller = {
  x: dealer.x - (1.94 * Math.cos(stallYaw)) / SCALE,
  z: dealer.z - (1.94 * Math.sin(stallYaw)) / SCALE,
};
export function fishStall(ctx: FrontierContext, wood: Carving) {
  const base = ctx.toWorld(dealer);
  const { x, z } = base;
  const c = Math.cos(stallYaw),
    s = Math.sin(stallYaw);
  ctx.terrain.solids?.add('stone', x - 1.2 * c, z - 1.2 * s, 0.56, 1.65, x + 1.2 * c, z + 1.2 * s);
  ctx.terrain.solids?.add('person', seller.x * SCALE, seller.z * SCALE, 0.33, 1.85);
  wood.at(base.toArray(), stallYaw);
  for (const side of [-1, 1]) {
    wood.block(0x50321e, side * 1.3, 1.1, 0, 0.11, 2.8, 0.11);
    wood.block(0x38261b, 0, 0.56, side * 0.38, 2.72, 0.65, 0.08);
    wood.block(0x945834, 0, 1, side * 0.42, 2.74, 0.12, 0.07);
  }
  for (const side of [-1, 1]) {
    wood.beam(0x57331b, [side * 1.3, 1.91, 0], [side * 0.87, 2.48, 0], 0.09);
    const a = side * 1.04;
    wood.lathe(
      0x995b31,
      a,
      0.72,
      [
        [0, 0.18],
        [0.48, 0.28],
        [0.53, 0.25],
      ],
      12,
    );
    for (const h of [0.11, 0.39, 0.49])
      wood.lathe(
        0x4d2c1b,
        a,
        0.72,
        [
          [h, 0.21 + h * 0.18],
          [h + 0.026, 0.21 + h * 0.18],
        ],
        12,
      );
  }
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.31;
    const dye = i % 2 ? 0x933d27 : 0xc0a072;
    for (const side of [-1, 1])
      wood.face(
        dye,
        [a - side * 0.155, 2.68, 0],
        [a - side * 0.155, 2.46, side * 0.84],
        [a + side * 0.155, 2.46, side * 0.84],
        [a + side * 0.155, 2.68, 0],
      );
    wood.block(dye, a, 2.35, 0.8, 0.31, 0.21, 0.055);
    wood.block(0x845638, a, 0.9, 0, 0.3, 0.09, 0.88);
    for (let j = 0; j < 2; j++)
      wood.lathe(
        j ? 0x7a8581 : 0xabb1a0,
        a,
        j * 0.35 - 0.17,
        [
          [0.94, 0.105],
          [1.04, 0.08],
          [1.08, 0.02],
        ],
        7,
      );
  }
}
