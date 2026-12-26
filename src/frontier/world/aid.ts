import { InstancedMesh, type Matrix4 } from 'three/webgpu';
import { trades } from '../../sim/trades';
import { Carving } from './paint';

// The shop roofs are keyed to workshop() in buildings.ts. Keep each addition
// attached to the existing structure, beyond the street and above head height.
function afterWork(c: Carving, kind: 'nets' | 'forge' | 'cloth' | 'salt') {
  const oak = 0x5f3823,
    flax = 0xffdb93;
  if (kind === 'salt') {
    // A shared meal on the narrow terrace between the granaries and parapet.
    for (const x of [-2.78, 2.78]) {
      c.block(oak, x, 6.81, 2.32, 0.21, 0.78, 0.88);
    }
    c.block(0x99532f, 0, 7.18, 2.33, 6.52, 0.14, 1.16);
    c.block(0x156c6a, 0, 7.27, 2.58, 6.36, 0.06, 1.65);
    for (const side of [-1, 1]) {
      c.block(0x146064, side * 1.59, 6.84, 3.39, 3.18, 0.87, 0.06);
      c.block(0xfac15d, side * 1.59, 6.54, 3.43, 3.18, 0.083, 0.035);
      const x = side * 2.73;
      // Water ewers with an open lip and ochre bands.
      c.lathe(
        0xb74d25,
        x,
        2.32,
        [
          [7.3, 0.21],
          [7.71, 0.36],
          [7.95, 0.17],
          [8.13, 0.14],
          [8.2, 0.21],
          [8.2, 0.13],
          [8.1, 0.12],
        ],
        10,
      );
      c.lathe(
        flax,
        x,
        2.32,
        [
          [7.67, 0.353],
          [7.71, 0.368],
          [7.77, 0.32],
        ],
        10,
      );
      for (const seat of [0.62, 1.73]) {
        const at = seat * side;
        c.lathe(
          0xfce5ae,
          at,
          2.6,
          [
            [7.3, 0.26],
            [7.47, 0.43],
            [7.47, 0.35],
          ],
          9,
        );
        c.lathe(
          0xce5724,
          at,
          2.6,
          [
            [7.445, 0.368],
            [7.445, 0],
          ],
          9,
        );
        c.lathe(
          0xf3ab46,
          at - 0.19,
          2.04,
          [
            [7.3, 0.29, 0.15],
            [7.41, 0.31, 0.17],
            [7.5, 0, 0],
          ],
          8,
        );
        c.lathe(
          0x8e3921,
          at + 0.32,
          2.08,
          [
            [7.3, 0.1],
            [7.56, 0.132],
            [7.56, 0.094],
            [7.49, 0],
          ],
          7,
        );
      }
    }
  } else if (kind === 'forge') {
    // Rebuilt, hooded brick flues with open sides above the two existing stacks.
    for (const x of [-1.77, 1.77]) {
      const y = x < 0 ? 10.9 : 9.7;
      c.block(0x291919, x, y + 0.1, 0, 1.6, 0.04, 1.6);
      for (const side of [-1, 1]) {
        for (const z of [-0.76, 0.76])
          c.block(0xa44a2a, x + side * 0.76, y + 0.61, z, 0.29, 1.06, 0.29);
        for (const band of [0.25, 0.5, 0.75])
          c.block(0xffab37, x + side * 0.76, y + band, 0.76, 0.31, 0.052, 0.305);
        c.beam(0xb94d25, [x + side * 1.16, y + 0.88, 0], [x, y + 1.64, 0], 0.19, 2.34);
        c.beam(0xe5923e, [x + side * 1.16, y + 0.88, 1.18], [x, y + 1.64, 1.18], 0.21, 0.093);
      }
      c.block(0x6b3021, x, y + 1.65, 0, 0.24, 0.19, 2.44);
    }
  } else if (kind === 'nets') {
    // A repaired lateen sail spread on the roof beams, with a stitched luff.
    const a: [number, number, number] = [-2.94, 9.32, -2.57],
      b: [number, number, number] = [-2.94, 9.32, 2.57],
      d: [number, number, number] = [2.94, 9.32, 2.57];
    c.face(0xffebb3, a, b, d);
    c.face(
      0x147979,
      [-2.94, 9.335, -2.57],
      [-2.94, 9.335, -2.25],
      [2.57, 9.335, 2.57],
      [2.94, 9.335, 2.57],
    );
    c.block(0xc57832, 0, 9.35, 2.51, 5.88, 0.065, 0.132);
    for (const x of [-2.91, 2.91]) c.block(oak, x, 9.33, 0, 0.132, 0.146, 5.52);
  } else {
    // Bolts just off the loom, unrolled over the front edge of the drying frame.
    for (let i = -1; i <= 1; i++) {
      const x = i * 2.07,
        dye = i === 0 ? 0xd78d2a : i < 0 ? 0x20726f : 0x643b72;
      c.block(dye, x, 9.45, 0.49, 1.66, 0.096, 4.86);
      c.block(dye, x, 8.29, 2.88, 1.66, 2.36, 0.095);
      for (const z of [-1.62, 2.38]) c.block(flax, x, 9.5, z, 1.66, 0.038, 0.17);
      for (const y of [7.27, 7.54]) c.block(flax, x, y, 2.936, 1.66, 0.095, 0.033);
      for (let j = -3; j <= 3; j++) c.block(flax, x + j * 0.245, 7.02, 2.88, 0.113, 0.195, 0.04);
    }
  }
}

// Replace the striped canopy with finished work on a rack, clear of the door.
export function workshopAid() {
  const displays = trades.map((trade) => {
    if (trade !== 'nets' && trade !== 'forge' && trade !== 'cloth' && trade !== 'salt') return;
    const c = new Carving();
    for (const x of [-2.42, 2.42]) {
      c.block(0x68402b, x, 2.98, 3.74, 0.16, 0.18, 1.04);
      c.block(0x845732, x, 3.46, 3.94, 0.13, 1, 0.15);
    }
    c.block(0x92623a, 0, 3.04, 3.98, 5.7, 0.14, 0.59);
    c.block(0x77422d, 0, 3.92, 3.97, 5.2, 0.12, 0.13);
    if (trade === 'nets') {
      for (const side of [-1, 1]) {
        const z = 4.07 + side * 0.08;
        c.beam(0xebbf77, [-2.15 * side, 3.92, z], [1.71 * side, 3.25, z], 0.105);
        c.beam(0x37959b, [1.35 * side, 3.31, z], [2.69 * side, 3.08, z], 0.35, 0.105);
        c.beam(0xf7d183, [2.29 * side, 3.15, z], [2.41 * side, 3.13, z], 0.36, 0.12);
      }
    } else
      for (let i = -3; i <= 3; i++) {
        // Four baskets of food, matching the four meals given.
        if (trade === 'salt' && i % 2 === 0) continue;
        const x = i * (trade === 'salt' ? 0.63 : 0.72);
        if (trade === 'forge') {
          c.beam(0xdd9452, [x - 0.11, 3.11, 4.09], [x + 0.09, 3.97, 4.09], 0.105);
          c.block(0x434c51, x + 0.09, 3.91, 4.1, 0.53, 0.24, 0.23);
          c.block(0xcbdad9, x + 0.29, 3.91, 4.1, 0.13, 0.29, 0.25);
        } else if (trade === 'cloth') {
          for (let j = -2; j <= 2; j++) {
            const z = 4.31 + (j % 2) * 0.055;
            c.beam(
              i % 2 ? 0xba4232 : 0x248286,
              [x + j * 0.13, 3.99, 3.99],
              [x + j * 0.13, 2.96, z],
              0.132,
              0.078,
            );
            c.block(0xf2bc50, x + j * 0.13, 3.07, z + 0.015, 0.132, 0.073, 0.08);
          }
        } else {
          c.lathe(
            0xb47235,
            x,
            4,
            [
              [3.11, 0.22],
              [3.38, 0.32],
              [3.43, 0.33],
              [3.43, 0],
            ],
            10,
          );
          for (const y of [3.21, 3.34]) c.block(0xf6c17a, x, y, 4.28, 0.44, 0.037, 0.05);
          for (const j of [-1, 0, 1])
            c.lathe(
              j ? 0xf6b64e : 0xffdf93,
              x + j * 0.154,
              4,
              [
                [3.42, 0.075, 0.21],
                [3.52, 0.084, 0.22],
                [3.59, 0, 0],
              ],
              8,
            );
        }
      }
    afterWork(c, trade);
    const mesh = c.mesh();
    return new InstancedMesh(mesh.geometry, mesh.material, 1024);
  });
  const batches = displays.filter((m) => m !== undefined);
  function update(
    counters: readonly { id: number; trade: number; matrix: Matrix4 }[],
    aided?: readonly number[],
  ) {
    for (const m of batches) m.count = 0;
    if (aided?.length)
      for (const counter of counters) {
        const m = displays[counter.trade];
        if (m && aided.includes(counter.id)) m.setMatrixAt(m.count++, counter.matrix);
      }
    for (const m of batches) {
      m.visible = m.count > 0;
      if (!m.visible) continue;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }
  return { batches, update };
}
