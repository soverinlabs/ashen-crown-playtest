import { InstancedMesh, type BufferGeometry, type Material } from 'three/webgpu';
import { buildingIndex } from './buildings';
import { louvres, upperFloors } from './frontage';
import type { lots } from './island';
import { Carving, type Point } from './paint';

const oak = 0x67402a;
const stone = 0xd8b48a;
const shutter = [0x477365, 0x974830, 0x426879];

// The two gable cuts have the same window reveals. Pair the leaves towards
// the centre post, varying the angle of the open leaf on the return wall.
function sideWindows(c: Carving, side: number, y: number, style: number) {
  for (const end of [-1, 1]) {
    const z = end * 1.5;
    const swing = end === side ? 0.14 : 0.065;
    c.block(oak, side * 3.565, y + 0.7, z, 0.23, 0.13, 1.34);
    c.block(oak, side * 3.55, y, end * 1.01, 0.15, 1.32, 0.09);
    louvres(
      c,
      shutter[style],
      (u, v, depth) => [
        side * (3.56 + ((1 - u) * swing) / 2 + depth * 0.052),
        y + v * 0.62,
        end * (0.695 + u * 0.32),
      ],
      7,
    );
  }
}

// A pitched rail just behind the scalloped valance. Seat the knees on the
// wall and close the exposed edges of the flat struts on the original cloth.
function canopy(c: Carving, side: number) {
  for (const sign of [-1, 1]) {
    const x = sign * 2.74;
    c.block(0x55301e, x, 2.47, 3.11 * side, 0.16, 1.12, 0.24);
    c.beam(oak, [x, 2.08, 3.15 * side], [x, 2.73, 4.1 * side], 0.135);
    c.beam(oak, [x, 2.72, 4.1 * side], [0, 2.655, 4.1 * side], 0.115);
    c.beam(0x815236, [x, 3.1, 3 * side], [x, 2.72, 4.1 * side], 0.115);
  }
}

function lookout(c: Carving, side: number) {
  const x = -1.94;
  const y = upperFloors[0] + 2.83;
  for (const centre of [-0.46, 0.46]) {
    louvres(c, 0x41645a, (u, v, d) => [
      x + centre + u * 0.245,
      y + v * 0.515,
      side * (1.36 + 0.098 * d),
    ]);
    louvres(c, 0x41645a, (u, v, d) => [
      x + side * (1.2 + 0.098 * d),
      y + v * 0.515,
      centre + u * 0.245,
    ]);
  }
  c.block(stone, x, y - 0.585, 1.31 * side, 2.29, 0.14, 0.31);
  c.block(stone, x + 1.16 * side, y - 0.585, 0, 0.31, 0.14, 2.6);
}

function dormer(c: Carving, side: number) {
  const x = -1.35 * side;
  const y = upperFloors[1] + 1.15;
  for (const sign of [-1, 1])
    louvres(c, 0x9c5636, (u, v, d) => [
      x + 0.33 * sign + 0.25 * u,
      y + v * 0.49,
      side * (2.8 + 0.09 * d),
    ]);
  c.block(stone, x, y - 0.55, side * 2.77, 1.45, 0.13, 0.34);
}

// Amber wood over the closed door. Stop the rays at the inside of the
// existing stone arch. These remain ordinary residences, with no new signs.
function fanlight(c: Carving, side: number) {
  const base = 2.3;
  c.block(oak, 0, base, side * 3.4, 1.65, 0.12, 0.14);
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.53;
    const x = 0.87 * Math.sin(a);
    const y = 1.97 + 0.87 * Math.cos(a);
    c.face(
      0xd5944c,
      [-0.04, base, side * 3.43],
      [x - 0.033, y, side * 3.38],
      [x + 0.033, y, side * 3.38],
      [0.04, base, side * 3.43],
    );
  }
}

function terrace(c: Carving, side: number) {
  c.block(stone, 3.4 * side, 7.064, 0, 0.42, 0.105, 5.61);
  c.block(stone, 0, 7.064, 3 * side, 7.19, 0.105, 0.42);
  for (const z of [-2.21, 0, 2.21]) {
    c.block(stone, side * 3.563, 3.625, z, 0.32, 0.155, 1.34);
    c.block(0xad7a53, side * 3.57, 5.49, z, 0.38, 0.16, 1.52);
    if (z === 0) continue;
    louvres(c, 0x675040, (u, v, d) => [side * (3.518 + 0.08 * d), 1.86 + v * 0.39, z + u * 0.47]);
    c.block(stone, side * 3.55, 2.31, z, 0.26, 0.14, 1.24);
  }
}

type Lot = ReturnType<typeof lots>[number];

export function veraKey(b: Lot, index: number) {
  if (b.trade !== undefined || b.civic !== undefined) return -1;
  if (b.style === 7 || b.style === 8) return 7;
  if (b.style > 2) return -1;
  return index >= 21 && index <= 23 ? index : b.style;
}

// Allocate only the families present at the checkpoint. The caller supplies
// the same matrix, finish, visibility and lifetime as the surveyed building.
export function veraBuildings(homes: Lot[], material: Material) {
  const counts = new Map<number, number>();
  for (const b of homes) {
    const key = veraKey(b, buildingIndex(b, -1, 0));
    if (key >= 0) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const batches = new Map<number, InstancedMesh<BufferGeometry, Material>>();
  for (const [key, count] of counts) {
    const c = new Carving();
    for (const side of [-1, 1]) {
      if (key === 7) {
        terrace(c, side);
        continue;
      }
      const urban = key >= 21;
      const style = urban ? key - 21 : key;
      sideWindows(c, side, urban ? 5.15 : 2.5, style);
      if (style === 2) canopy(c, side);
      if (urban) fanlight(c, side);
      if (key === 21) lookout(c, side);
      if (key === 22) dormer(c, side);
    }
    const mesh = new InstancedMesh(c.mesh(material).geometry, material, count);
    mesh.name = `Vera fittings ${key}`;
    mesh.receiveShadow = true;
    batches.set(key, mesh);
  }
  return batches;
}

// Road houses are carved in place. Keep the folds behind the existing
// crossbar and inside the reach of the painted shutter rails.
export function veraWindow(c: Carving, side: number, across: number, z: number) {
  c.block(stone, side * (across + 0.1), 1.263, z, 0.3, 0.13, 2.32);
  c.block(oak, side * (across + 0.09), 2.76, z, 0.29, 0.15, 2.36);
  for (const edge of [-1, 1]) {
    const fold = (i: number, top: boolean): Point => [
      side * (across + 0.151 + (i % 2) * 0.015),
      top ? 2.66 : 1.36,
      z + edge * (0.56 - i * (top ? 0.119 : 0.048)),
    ];
    for (let i = 0; i < 4; i++)
      c.shadedQuad(
        0xe6bd80,
        fold(i, true),
        fold(i, false),
        fold(i + 1, false),
        fold(i + 1, true),
        0.46,
        i % 2 ? 0.69 : 1.08,
      );
  }
}

export function veraFlue(c: Carving, trim: number, x: number, y: number, z: number) {
  c.block(trim, x, y - 0.051, z, 1.02, 0.168, 1.06);
  c.lathe(
    0xad5333,
    x,
    z,
    [
      [y + 0.026, 0.37],
      [y + 0.14, 0.31],
      [y + 0.17, 0.36],
      [y + 0.225, 0.36],
    ],
    8,
  );
  c.lathe(
    0xe08b54,
    x,
    z,
    [
      [y + 0.225, 0.36],
      [y + 0.225, 0.245],
    ],
    8,
  );
  c.lathe(
    0x39231c,
    x,
    z,
    [
      [y + 0.225, 0.245],
      [y + 0.039, 0.205],
    ],
    8,
  );
  c.block(0x211b17, x, y + 0.04, z, 0.45, 0.02, 0.45);
}
