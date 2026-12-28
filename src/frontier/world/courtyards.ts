import { DoubleSide } from 'three/webgpu';
import { Carving, dice, noise, type Point } from './paint';
import type { habitat } from './island';

export const crops = [
  'rose',
  'linen',
  'sage',
  'marigold',
  'grape',
  'dates',
  'wheat',
  'dyer',
] as const;

// Open plots vary by bed length while retaining the district’s preferred crop mix.
export function gardenIndex(
  region: ReturnType<typeof habitat>,
  x: number,
  z: number,
  shade: boolean,
) {
  if (shade) return region === 'desert' || noise(x * 0.041, z * 0.041) > 0.72 ? 5 : 4;
  if (region === 'desert') return 3;
  const plot = noise(Math.floor(x / 3.5), Math.floor(z / 3.5));
  const n = 0.7 * plot + 0.3 * noise(x * 0.032, z * 0.032);
  return n < 0.38 ? 0 : n < 0.56 ? 1 : n < 0.72 ? 2 : 3;
}

function harvestYard(c: Carving, random: () => number) {
  // Four tied sheaves on a threshing floor. Fan the ears out above the binding.
  c.block(0xb58957, 0, -0.07, 0, 2.71, 0.32, 3.55);
  for (const [x, z, h] of [
    [-0.68, -1.03, 2.86],
    [0.56, -1.05, 2.47],
    [-0.68, 0.29, 2.25],
    [0.55, 0.1, 2.97],
  ]) {
    const waist = h * 0.39;
    c.lathe(
      0xd39336,
      x,
      z,
      [
        [0.08, 0.51],
        [waist, 0.25],
        [h * 0.76, 0.47],
        [h * 0.9, 0.11],
      ],
      6,
    );
    c.lathe(
      0x984527,
      x,
      z,
      [
        [waist - 0.1, 0.3],
        [waist + 0.1, 0.3],
      ],
      6,
    );
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4 + random() * 0.2;
      const stalk = (r: number, y: number): Point => [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
      const tip = h - random() * 0.24;
      c.beam(j % 2 ? 0xffcb57 : 0xe9ab38, stalk(0.21, waist), stalk(0.52, tip - 0.31), 0.092);
      const ear = stalk(0.63, tip);
      const kernel = (n: number): Point => [
        x + Math.cos(a) * 0.52 + Math.cos((n * Math.PI) / 2) * 0.094,
        tip - 0.33,
        z + Math.sin(a) * 0.52 + Math.sin((n * Math.PI) / 2) * 0.094,
      ];
      for (let n = 0; n < 4; n++)
        c.face(j % 2 ? 0xffdd70 : 0xffbe3b, kernel(n), ear, kernel(n + 1));
    }
    // Loose straw caught under the binding and scattered at its foot.
    for (const sign of [-1, 1]) {
      c.beam(0x9f562a, [x, waist, z + 0.26], [x + sign * 0.175, waist - 0.29, z + 0.39], 0.062);
      for (let n = 0; n < 3; n++) {
        const u = x + sign * (0.16 + n * 0.128),
          v = z + 0.4 + n * 0.047;
        c.face(0xe2b76b, [u, 0.096, v], [u + 0.04, 0.098, v], [u + sign * 0.22, 0.096, v - 0.28]);
      }
    }
  }
  // Three full linen sacks and one resting across the first pair.
  for (const [x, z, y] of [
    [-0.87, 1.32, 0.09],
    [0, 1.27, 0.09],
    [0.88, 1.19, 0.09],
    [-0.43, 1.3, 0.83],
  ]) {
    c.lathe(
      y > 0.1 ? 0xd8b790 : 0xf1d59d,
      x,
      z,
      [
        [y, 0.33],
        [y + 0.37, 0.48],
        [y + 0.77, 0.37],
        [y + 0.86, 0.1],
        [y + 1.03, 0.18, 0.13, 0.06],
      ],
      6,
    );
    c.lathe(
      0x74442d,
      x,
      z,
      [
        [y + 0.82, 0.17],
        [y + 0.9, 0.15],
      ],
      6,
    );
  }
}

function dyeYard(c: Carving) {
  const wood = 0x764528;
  c.block(0x906747, 0, -0.07, 0, 2.7, 0.32, 3.55);
  // Stagger the drying rails so both rows read from above the lane.
  for (const s of [-1, 1]) {
    const z = s * 0.92,
      h = s < 0 ? 2.91 : 2.22;
    for (const x of [-1.32, 1.32]) {
      c.block(wood, x, h / 2, z, 0.17, h + 0.22, 0.17);
      c.block(0xb07d43, x, h - 0.12, z, 0.22, 0.25, 0.23);
      c.beam(wood, [x, h - 0.85, z], [x * 0.45, h, z], 0.11);
    }
    c.block(0xb17b45, 0, h, z, 3.04, 0.14, 0.16);
    for (let j = 0; j < 3; j++) {
      const x = (j - 1) * 0.84;
      const dye = (s < 0 ? [0xbc462b, 0x344281, 0xe1a233] : [0x424880, 0xcd6730, 0x923d2e])[j];
      const hem = 0.39 + j * 0.22;
      const row = (k: number): Point[] => {
        const fold = Math.sin(k * 2.64 + j),
          u = x + (k - 3) * 0.132;
        const v = z + fold * 0.07,
          y = hem + fold * 0.044;
        return [
          [u, y + 0.32, v - 0.28],
          [u, h + 0.064, z - 0.102],
          [u, h + 0.094, z + 0.1],
          [u, h * 0.66, v + 0.19],
          [u, y + 0.18, v + 0.28],
          [u, y + 0.117, v + 0.29],
          [u, y, v + 0.31],
        ];
      };
      let a = row(0);
      for (let k = 1; k <= 6; k++) {
        const b = row(k);
        for (let n = 0; n < 6; n++) {
          const fold = (i: number) => 0.86 + 0.34 * Math.sin(i * 2.64 + j);
          const ridge = n === 1 ? 1.32 : n === 0 ? 0.68 : 1;
          c.shadedQuad(
            n === 4 ? 0xffd991 : dye,
            a[n],
            b[n],
            b[n + 1],
            a[n + 1],
            fold(k - 1) * ridge,
            fold(k) * ridge,
          );
        }
        a = b;
      }
    }
  }
  for (const x of [-0.55, 0.55]) {
    const dye = x < 0 ? 0x253472 : 0x9e351a;
    // The stirrer leans over the rim. A short wash stains the boards beneath.
    c.beam(wood, [x, 0.39, 0], [x * 1.82, 1.43, -0.19], 0.08);
    c.beam(dye, [x, 0.39, 0], [x * 1.23, 0.68, -0.056], 0.127);
    for (let i = 0; i < 8; i++) {
      const spill = (n: number, r: number): Point => [
        x + Math.cos((n * Math.PI) / 4) * r,
        0.096,
        Math.sin((n * Math.PI) / 4) * r,
      ];
      c.shadedQuad(
        dye,
        spill(i, 0.21),
        spill(i, 0.43 + 0.09 * noise(i, x)),
        spill(i + 1, 0.43 + 0.09 * noise(i + 1, x)),
        spill(i + 1, 0.21),
        0.43,
        1.16,
      );
    }
    c.lathe(
      0x8c5839,
      x,
      0,
      [
        [0.08, 0.37],
        [0.65, 0.48],
        [0.65, 0.4],
        [0.58, 0.4],
      ],
      8,
    );
    c.lathe(
      0x463634,
      x,
      0,
      [
        [0.45, 0.46],
        [0.53, 0.47],
      ],
      8,
    );
    c.lathe(
      dye,
      x,
      0,
      [
        [0.58, 0.4],
        [0.58, 0],
      ],
      8,
    );
  }
}

export function garden(kind: (typeof crops)[number]) {
  const c = new Carving();
  const i = crops.indexOf(kind);
  const random = dice(58199 + i);
  if (kind === 'wheat' || kind === 'dyer') {
    if (kind === 'wheat') harvestYard(c, random);
    else dyeYard(c);
    const mesh = c.mesh();
    mesh.material.side = DoubleSide;
    return mesh;
  }
  const petal = [0xe05b9c, 0xfff1c7, 0x9ac361, 0xffa42e, 0x84649f, 0xc45929][i];
  const highlight = [0xffacc7, 0xfffbeb, 0xc5da65, 0xffda62, 0xa878a1, 0xe6953b][i];
  c.block(0x533523, 0, 0, 0, 2.6, 0.44, 3.5);
  for (const side of [-1, 1]) {
    c.block(side < 0 ? 0x99603b : 0xa46b42, side * 1.32, 0.12, 0, 0.16, 0.48, 3.6);
    c.block(0xbf895a, 0, 0.12, side * 1.72, 2.5, 0.48, 0.16);
    for (const end of [-1, 1]) {
      c.block(
        0x69432c,
        1.27 * side,
        i >= 4 ? 1.37 : 0.24,
        1.67 * end,
        0.2,
        i >= 4 ? 2.9 : 0.56,
        0.2,
      );
      // Two faces of one bent strap with a nail through each leaf.
      const x = 1.407 * side,
        z = 1.807 * end;
      for (const [dx, dz] of [
        [-0.38 * side, 0],
        [0, -0.38 * end],
      ]) {
        const plate = (r: number, h: number): Point => [x + dx * r, h, z + dz * r];
        c.shadedQuad(
          0x51403a,
          plate(0, 0.09),
          plate(0, 0.29),
          plate(1, 0.29),
          plate(1, 0.09),
          0.49,
          1.28,
        );
        const pin = (r: number, h: number): Point => [
          x + dx * r + (dx ? 0 : side * 0.008),
          h,
          z + dz * r + (dz ? 0 : end * 0.008),
        ];
        c.face(0xc99657, pin(0.7, 0.13), pin(0.84, 0.19), pin(0.7, 0.25), pin(0.56, 0.19));
      }
    }
  }
  // Overlapping arching leaves, with the lower tips spreading outside the plant.
  function foliage(x: number, y: number, z: number, rise: number, radius: number) {
    const phase = random() * Math.PI * 2;
    for (let n = 0; n < 8; n++) {
      const a = phase + n * 2.4;
      const r = radius * (0.96 - n * 0.055 + random() * 0.04);
      const u = Math.cos(a) * r,
        v = Math.sin(a) * r;
      const shoulder = y + rise * (0.61 + random() * 0.23);
      const w = kind === 'sage' ? 0.21 : 0.35;
      c.shadedQuad(
        random() < 0.45 ? 0x567532 : 0x789338,
        [x, y, z],
        [x + 0.59 * u - v * w, shoulder, z + 0.59 * v + u * w],
        [x + u, y + rise * (0.31 + n * 0.092), z + v],
        [x + 0.53 * u + v * w, shoulder - 0.04, z + 0.53 * v - u * w],
        0.46,
        1.21,
      );
    }
  }
  for (let row = -2; row <= 2; row++)
    for (let col = -1; col <= 1; col++) {
      const x = col * 0.79 + (random() - 0.5) * 0.18;
      const z = row * 0.63 + (random() - 0.5) * 0.14;
      const y = 0.49 + random() * 0.21;
      foliage(x, 0.21, z, y - 0.21, 0.45);
      c.face(0x465621, [x - 0.032, 0.21, z - 0.018], [x, y, z], [x + 0.032, 0.21, z + 0.018]);
      const size = 0.14 + random() * 0.08;
      const tip = (a: number): Point => [
        x + Math.sin(a) * size,
        y + 0.045 + random() * 0.055,
        z + Math.cos(a) * size,
      ];
      const phase = random() * 6.28;
      for (let j = 0; j < 5; j++) {
        const a = phase + j * 1.257;
        c.face(j === 0 ? highlight : petal, [x, y, z], tip(a), tip(a + 1.04));
      }
    }
  if (i >= 4) {
    for (const side of [-1, 1]) c.block(0x895535, 1.28 * side, 2.78, 0, 0.14, 0.14, 3.59);
    for (let j = -2; j <= 2; j++) {
      const z = j * 0.71;
      c.block(0x966339, 0, 2.86, z, 2.76, 0.14, 0.12);
      if (kind === 'grape') {
        for (const x of [-0.92, 0, 0.92]) {
          if (random() < 0.17) continue;
          foliage(x, 2.82, z, 0.29, 0.54);
          c.lathe(
            0x633853,
            x,
            z,
            [
              [2.38, 0.04],
              [2.7, 0.16],
              [2.84, 0.04],
            ],
            3,
          );
        }
      } else {
        for (const side of [-1, 1]) {
          const x = side * 1.51;
          c.face(
            j % 2 ? 0xd98531 : 0xe2963d,
            [0, 3.31, z - 0.355],
            [0, 3.31, z + 0.355],
            [x, 2.89, z + 0.355],
            [x, 2.89, z - 0.355],
          );
          c.face(0xb6512b, [x, 2.9, z - 0.355], [x, 2.9, z + 0.355], [x, 2.57, z]);
        }
      }
    }
  }
  const mesh = c.mesh();
  mesh.material.side = DoubleSide;
  return mesh;
}
