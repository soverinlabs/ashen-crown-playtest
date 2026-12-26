import { DoubleSide, Group, MeshLambertNodeMaterial } from 'three/webgpu';
import type { FrontierContext } from '../types';
import type { Kind } from '../ride/solids';
import { freight } from './buildings';
import { masonry } from './masonry';
import { Carving, dice, type Point } from './paint';

const oak = 0x71472e,
  dark = 0x483126,
  iron = 0x322d29,
  brass = 0xc58f42;
const stone = 0x8b8172,
  cap = 0xb8a78e,
  ochre = 0xda8329,
  linen = 0xffde92;
const south = Math.PI / 2;

// The same ochre fletching marks both approaches and the two South Hollow piers.
function wayboard(c: Carving) {
  c.lathe(
    dark,
    0,
    0,
    [
      [-0.3, 0.13],
      [0.3, 0.13],
      [2.55, 0.086],
      [2.81, 0],
    ],
    8,
  );
  for (const y of [0.28, 0.4, 2.5])
    c.lathe(
      iron,
      0,
      0,
      [
        [y, 0.132],
        [y + 0.08, 0.132],
      ],
      8,
    );
  for (const z of [-0.13, 0.13]) {
    c.block(oak, 0, 2.03, z, 1.31, 0.54, 0.085);
    const f = z + Math.sign(z) * 0.045;
    for (const s of [-1, 1]) {
      c.face(oak, [0.65, 2.03, f], [0.65, 2.03 + 0.27 * s, f], [1, 2.03, f]);
      c.beam(ochre, [-0.62, 2.03 + 0.21 * s, f], [0.61, 2.03 + 0.21 * s, f], 0.047, 0.02);
      c.beam(linen, [0.14, 2.03 + 0.135 * s, f], [0.48, 2.03, f], 0.08, 0.022);
      c.beam(brass, [-0.49, 2.03 + 0.14 * s, f], [-0.29, 2.03, f], 0.07, 0.022);
    }
    c.block(linen, 0.04, 2.03, f, 0.7, 0.068, 0.02);
  }
}

function pier(c: Carving, rock: Carving, roofed: boolean) {
  const h = roofed ? 2.35 : 1.66;
  rock.lathe(
    stone,
    0,
    0,
    [
      [-0.6, 1.31],
      [0.31, 1.31],
      [0.55, 1.13],
      [h, 1.01],
    ],
    10,
  );
  rock.lathe(
    cap,
    0,
    0,
    [
      [h - 0.18, 1.02],
      [h - 0.04, 1.16],
      [h + 0.1, 1.16],
      [h + 0.16, 1.09],
      [h + 0.16, 0],
    ],
    10,
  );
  c.lathe(
    dark,
    0,
    0,
    [
      [h, 0.17],
      [h + 3.55, 0.112],
      [h + 3.84, 0],
    ],
    10,
  );
  c.lathe(
    brass,
    0,
    0,
    [
      [h + 3.48, 0.12],
      [h + 3.64, 0.16],
      [h + 3.84, 0],
    ],
    10,
  );
  if (roofed) {
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const x = side * 0.65,
          z = end * 0.65;
        c.block(dark, x, h + 0.97, z, 0.18, 1.79, 0.18);
        c.block(iron, x, h + 0.28, z, 0.21, 0.18, 0.21);
        c.beam(oak, [x, h + 1.23, z], [x * 0.2, h + 1.82, z], 0.12);
        c.beam(oak, [0, h + 2.7, 1.26 * end], [1.36 * side, h + 1.8, 1.26 * end], 0.16);
      }
      c.block(oak, 0, h + 1.79, side * 0.65, 2.37, 0.18, 0.2);
      c.block(dark, side * 0.69, h + 1.83, 0, 0.16, 0.18, 2.6);
      for (let i = 0; i < 5; i++) {
        const y = h + 2.79 - i * 0.19;
        const x = i * 0.29 * side;
        for (let j = 0; j < 8; j++) {
          const z = -1.34 + j * 0.335;
          const edge = x + side * (0.35 + 0.018 * ((i + j) % 3));
          const tile = [0x4d5355, 0x61615d, 0x595d5c][(i * 5 + j) % 3];
          c.shadedQuad(
            tile,
            [x, y, z],
            [edge, y - 0.19, z],
            [edge, y - 0.19, z + 0.335],
            [x, y, z + 0.335],
            0.64,
            1.05,
          );
        }
      }
    }
    c.block(0x454949, 0, h + 2.79, 0, 0.16, 0.14, 2.84);
  }
  // Slit pennants on a bound spar. Keep the middle of the gate open to the chase camera.
  const top = h + (roofed ? 1.67 : 2.66);
  const offset = roofed ? -0.87 : 0;
  c.block(oak, 0, top, offset, 1.48, 0.09, 0.085);
  if (roofed) c.block(oak, 0, top, offset / 2, 0.1, 0.08, -offset);
  for (let i = 0; i < 14; i++) {
    const point = (j: number, t: number): Point => [
      (j - 7) * 0.084,
      top - t * (1.35 + Math.abs(j - 7) * 0.055),
      offset - 0.07 + t * (0.066 * Math.sin(j * 0.9) - 0.15),
    ];
    for (const [start, end, tint] of [
      [0, 0.1, linen],
      [0.1, 0.68, ochre],
      [0.68, 0.76, linen],
      [0.76, 1, ochre],
    ]) {
      c.face(
        i === 0 || i === 13 ? brass : tint,
        point(i, start),
        point(i + 1, start),
        point(i + 1, end),
        point(i, end),
      );
    }
  }
}

export function signalRoad({ terrain }: FrontierContext) {
  const road = new Group();
  road.name = 'SouthHollowRoad';
  const timber = new Carving(),
    rock = new Carving(),
    verge = new Carving();
  const random = dice(817);
  function place(x: number, z: number, yaw: number, r: number, h: number, kind: Kind) {
    const origin: Point = [x, terrain.heightAt(x, z), z];
    timber.at(origin, yaw);
    rock.at(origin, yaw);
    const item = terrain.solids?.add(kind, x, z, r, h);
    if (item) Object.defineProperty(item, 'active', { get: () => road.visible });
  }
  for (const [x, z, yaw] of [
    [-159, -18, south - 0.28],
    [-152, 39.6, 0],
    [-202, 40, 0],
    [-145, 39.8, 0],
    [-131.6, 53.7, south],
  ]) {
    place(x, z, yaw, 0.18, 2.5, 'fence');
    wayboard(timber);
  }
  for (const side of [-1, 1]) {
    place(-135 + side * 4.35, 61, 0, 1.29, 5.2, 'stone');
    pier(timber, rock, side === -1);
  }

  // Mill tally yard, with the river carrier's bands still looped over the freight.
  for (const [x, z, yaw] of [
    [-205, 41, -0.28],
    [-204, 40.6, -0.28],
    [-194, 46.8, 0.18],
    [-192.91, 46.8, 0.07],
    [-193.4, 47.8, -0.03],
  ]) {
    place(x, z, yaw, 0.52, 0.86, 'fence');
    freight(timber, 0, 0.37, 0);
  }

  // Seasoning racks. Air gaps, cross battens and a pair of iron dogs bind each stack.
  for (const [x, z, yaw, rows] of [
    [-182, 39, 0, 5],
    [-178.4, 39.4, 0, 3],
    [-151, 20, south, 4],
    [-151.4, 23.5, south, 2],
    [-139.1, 57, south, 3],
  ]) {
    const p = Math.cos(yaw),
      q = Math.sin(yaw);
    const y = terrain.heightAt(x, z);
    timber.at([x, y, z], yaw);
    const beam = terrain.solids?.add('fence', x - p, z - q, 0.66, 0.18 + rows * 0.19, x + p, z + q);
    if (beam) Object.defineProperty(beam, 'active', { get: () => road.visible });
    for (const side of [-1, 1]) {
      const low = Math.min(0, terrain.heightAt(x + side * p, z + side * q) - y) - 0.15;
      timber.block(dark, side, (0.2 + low) / 2, 0, 0.24, 0.2 - low, 1.3);
    }
    for (let row = 0; row < rows; row++) {
      const h = 0.22 + row * 0.19;
      for (const side of [-1, 1]) timber.block(dark, side * 1, h, 0, 0.1, 0.07, 1.2);
      for (let i = 0; i < 4; i++) {
        const zLocal = (i - 1.5) * 0.29;
        const length = 2.86 + random() * 0.3;
        timber.block(
          [0x956239, 0x845334, 0xa7794a][(row + i) % 3],
          0,
          h + 0.095,
          zLocal,
          length,
          0.12,
          0.27,
        );
        for (const side of [-1, 1])
          timber.block(0xc19466, (length / 2) * side, h + 0.095, zLocal, 0.012, 0.11, 0.25);
      }
    }
    for (const side of [-1, 1]) {
      const h = 0.18 + rows * 0.19;
      timber.block(iron, 0.75 * side, h, 0, 0.065, 0.04, 1.22);
      for (const edge of [-1, 1])
        timber.block(iron, 0.75 * side, h / 2, edge * 0.59, 0.065, h, 0.04);
    }
  }

  // Intermittent dressed shoulders. Each corner follows the grade, including
  // at the mill descent. Leave the two crossings and the signal works bare.
  function shoulder(x: number, z: number, yaw: number, length: number, side: number) {
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    const point = (u: number, v: number, dy: number): Point => {
      const a = x + u * cos - side * v * sin,
        b = z + u * sin + side * v * cos;
      return [a, terrain.heightAt(a, b) + dy, b];
    };
    for (let u = 0; u < length;) {
      const end = u + 0.45 + 0.59 * random();
      const v = 2.23 + random() * 0.1;
      const w = v + 0.22 + 0.17 * random();
      const top = 0.045 + random() * 0.047;
      const a = point(u, v, top),
        b = point(end, v, top),
        c = point(end, w, top),
        d = point(u, w, top);
      verge.face(random() < 0.5 ? 0x9b907e : 0x847b6b, a, b, c, d);
      for (const [first, last] of [
        [a, b],
        [b, c],
        [c, d],
        [d, a],
      ]) {
        verge.face(
          0x615b52,
          first,
          last,
          [last[0], last[1] - 0.19, last[2]],
          [first[0], first[1] - 0.19, first[2]],
        );
      }
      u = end + 0.018 + random() * 0.04;
    }
  }
  shoulder(-178, -11.52, -0.273, 13, -1);
  shoulder(-161, -12.57, 1.287, 9, -1);
  shoulder(-155, 15, south, 11, -1);
  shoulder(-155, 29, south, 10, 1);
  shoulder(-209, 46.15, -0.337, 8, -1);
  shoulder(-198, 43, 0, 10, 1);
  shoulder(-186, 43, 0, 13, -1);
  shoulder(-167, 43, 0, 14, 1);
  shoulder(-151, 43, 0, 8, -1);
  for (const side of [-1, 1]) shoulder(-135, 54, south, 10, side);

  const wood = timber.mesh(new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide }));
  const piers = rock.mesh(masonry()),
    kerb = verge.mesh(wood.material);
  wood.castShadow = piers.castShadow = true;
  wood.receiveShadow = piers.receiveShadow = kerb.receiveShadow = true;
  road.add(wood, piers, kerb);
  return road;
}
