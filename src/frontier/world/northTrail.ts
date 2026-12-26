import type { Terrain } from '../types';
import { type Carving, dice, type Point, tau } from './paint';

// On the verge, pointing along the next rideable cut through the trees.
// Village exit, saddle, turn into cover, pine fork, far side of the pass.
const blazes = [
  [-181, -80, -155, -90, 0.91],
  [-114, -32.7, -87, -56, 1],
  [-88, -59.7, -75, -75, 0.75],
  [-73, -86.5, -52, -101, 1.12],
  [-48, -110, -45, -110, 0.67],
] as const;

// Add to the weathered rail batch, including the cut boards' exposed end grain.
export function northTrail(wood: Carving, terrain: Terrain) {
  const random = dice(193);
  for (const [x, z, east, north, scale] of blazes) {
    if (terrain.solids?.nearest(x, z, 1.55)) continue;
    wood.at([x, terrain.heightAt(x, z), z], Math.atan2(north - z, east - x), scale);
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8,
        r = 0.28 + random() * 0.08,
        h = 0.13 + random() * 0.22;
      wood.lathe(
        [0x615749, 0x877760, 0x747166, 0x5e6055][i % 4],
        r * Math.cos(a),
        r * Math.sin(a),
        [
          [-0.26, 0.16, 0.17],
          [h * 0.55, 0.18, 0.15],
          [h, 0.093, 0.12, random() * 0.1 - 0.05],
          [h + 0.02, 0.004, 0.004],
        ],
        5,
        a,
      );
    }
    wood.lathe(
      0x765138,
      0,
      0,
      [
        [-0.21, 0.172],
        [0.4, 0.144],
        [1.75, 0.111],
        [2.45, 0.125],
        [2.53, 0.083],
        [2.65, 0.012, 0.012, -0.035],
      ],
      8,
    );
    for (const y of [0.39, 1.9, 2.31])
      wood.lathe(
        0x433b33,
        0,
        0,
        [
          [y, 0.109],
          [y + 0.006, 0.151],
          [y + 0.04, 0.151],
          [y + 0.046, 0.109],
        ],
        8,
      );
    // Twin split boards straddle the post, so their markings read from either approach.
    for (const side of [-1, 1]) {
      const edge = (depth: number): Point[] => [
        [-0.45, 1.951, depth * side],
        [0.72, 1.976, depth * side],
        [0.96, 2.139, depth * side],
        [0.74, 2.304, depth * side],
        [-0.421, 2.282, depth * side],
      ];
      const front = edge(0.171),
        back = edge(0.106);
      wood.face(0x285457, ...front);
      wood.face(0x70402b, ...back);
      for (let i = 0; i < front.length; i++) {
        const j = (i + 1) % front.length;
        wood.face(i === 3 ? 0xbb9462 : 0x856040, front[i], front[j], back[j], back[i]);
      }
      for (const u of [0.25, 0.48])
        for (const dir of [-1, 1]) {
          const z = side * 0.177;
          wood.face(
            0xffdda0,
            [u, 2.134 + dir * 0.115, z],
            [u + 0.089, 2.134 + dir * 0.115, z],
            [u + 0.236, 2.134, z],
            [u + 0.135, 2.134, z],
          );
        }
      for (const y of [2.026, 2.208]) wood.block(0x352d26, 0, y, side * 0.179, 0.043, 0.045, 0.027);
      // Two uneven tails of the dyed binding, buckled out over the shaft.
      const hem: Point[] = [
        [-0.095, 1.82, 0.098],
        [-0.16, 1.67, 0.128],
        [-0.14, 1.451, 0.143],
        [-0.206, 1.268, 0.095],
        [-0.234, 1.04 + side * 0.095, 0.137],
      ];
      const left = hem.map(([u, y, v]): Point => [u - 0.068, y, v * side]);
      const right = hem.map(([u, y, v], i): Point => [
        u + 0.064,
        y + (i === 4 ? 0.085 : 0),
        (v + 0.036) * side,
      ]);
      for (let i = 1; i < hem.length; i++)
        wood.shadedQuad(0xc04424, left[i - 1], right[i - 1], right[i], left[i], 0.68, 1.22);
    }
    for (let i = 0; i < 4; i++) {
      const y = 1.724 + 0.042 * i;
      wood.lathe(
        i % 2 ? 0xbe4825 : 0x9c3519,
        0,
        0,
        [
          [y, 0.106],
          [y + 0.019, 0.147],
          [y + 0.045, 0.106],
        ],
        10,
      );
    }
    const [a, , b] = wood.point([-0.4, 0, 0]),
      [u, , v] = wood.point([0.89, 0, 0]);
    terrain.solids?.add('stone', x, z, 0.472 * scale, 0.37 * scale);
    terrain.solids?.add('fence', x, z, 0.144 * scale, 2.65 * scale);
    terrain.solids?.add('fence', a, b, 0.174 * scale, 2.304 * scale, u, v);
  }
  wood.at([0, 0, 0]);
}
