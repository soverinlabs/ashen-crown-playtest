import { workshopSign } from './shop-sign';
import type { habitat, lots } from './island';
import { trades } from '../../sim/trades';
import {
  cottageTrim,
  townhouse,
  upperFloors,
  gallery,
  windowGarden,
  timberDoor,
  louvres,
} from './frontage';
import { civicBuilding, citadel, terrace } from './citadel';
import {
  attribute,
  cameraPosition,
  mix,
  varying,
  positionWorld,
  positionGeometry,
  smoothstep,
  vec3,
} from 'three/tsl';
import { Carving, dice, noise, paint, type Point } from './paint';
import {
  type BufferGeometry,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  MeshLambertNodeMaterial,
  type Node,
  Float32BufferAttribute,
} from 'three/webgpu';
import towers from './towers.json';

// Merchant freight uses the same broad dyed binding at the jetty and the hoists.
export function freight(c: Carving, x: number, y: number, z: number) {
  c.block(0xa76c37, x, y, z, 0.86, 0.8, 0.86);
  c.block(0x2b7776, x, y, z, 0.27, 0.83, 0.89);
  for (const s of [-1, 1]) {
    c.block(0x312b2a, x + s * 0.3, y, z, 0.08, 0.83, 0.89);
    c.beam(0xc1a278, [x, y + 0.89, z], [x + s * 0.3, y + 0.4, z], 0.05);
  }
}

function tower(index: number) {
  const [points, faces] = towers[index] as [number[], number[][]];
  const c = new Carving();
  const point = (i: number): [number, number, number] => [
    points[3 * i],
    points[3 * i + 1],
    points[3 * i + 2],
  ];
  for (const [a, b, d, color] of faces) c.face(color, point(a), point(b), point(d));
  return c.mesh(plasterMaterial());
}

// Keep both street fronts inside the established 3.5 deep solid. The stones
// shade into the foundation below grade, even where the lane slopes away.
function doorstep(c: Carving, style: number, hip: boolean, s: number) {
  const random = dice(481 + 17 * style + s + (hip ? 5 : 0));
  const stones = [0xa69079, 0xc4ac92, 0xb4a18b, 0x96836d];
  for (const side of [false, true]) {
    const end = side ? 3.1 : 3.6;
    for (const row of [0, 1]) {
      const y = row ? 0.58 : -2.13;
      const top = row ? 1.08 : 0.55;
      for (let start = -end; start < end;) {
        let stop = start + 0.75 + random() * 0.61;
        if (stop > end - 0.43) stop = end;
        if (side || start < -0.79 || stop > 0.79) {
          const d = side ? 3.6 : 3.1;
          const a = start + 0.014;
          const b = stop - 0.014;
          const shade = stones[Math.floor(random() * stones.length)];
          const point = (u: number, h: number): [number, number, number] =>
            side ? [s * d, h, -s * u] : [s * u, h, s * d];
          c.shadedQuad(
            shade,
            point(a, y),
            point(a + 0.03, top),
            point(b - 0.025, top - random() * 0.022),
            point(b, y),
            row ? 0.7 : 0.38,
            0.96,
          );
        }
        start = stop;
      }
    }
  }

  c.block(0x74685b, 0, -0.995, 3.27 * s, 2.06, 2.09, 0.44);
  for (const dir of [-1, 1]) {
    const x = dir * 1.02;
    c.shadedQuad(
      0xd9bf98,
      [0, 0.13, s * 3.09],
      [0, 0.1, s * 3.49],
      [x, 0.16, s * 3.49],
      [x, 0.18, s * 3.09],
      0.73,
      1,
    );
    c.face(
      0xb19b80,
      [0, 0.1, s * 3.49],
      [0, 0.05, s * 3.49],
      [x, 0.05, s * 3.49],
      [x, 0.16, s * 3.49],
    );
    c.face(
      0x998571,
      [x, 0.16, s * 3.49],
      [x, 0.05, s * 3.49],
      [x, 0.05, s * 3.09],
      [x, 0.18, s * 3.09],
    );
  }

  const x = (hip ? -s : s) * (1.59 + random() * 0.62);
  const z = 3.29 * s;
  c.block(0xad9275, x, -0.945, z, 0.83, 2.19, 0.41);
  c.lathe(
    style === 2 ? 0x477878 : 0xbf613b,
    x,
    z,
    [
      [0.15, 0.21, 0.12],
      [0.5, 0.35, 0.19],
      [0.66, 0.31, 0.16],
    ],
    7,
  );
  c.lathe(
    0xeaac6b,
    x,
    z,
    [
      [0.65, 0.34, 0.18],
      [0.73, 0.34, 0.18],
    ],
    7,
  );
  c.lathe(
    0x412e1d,
    x,
    z,
    [
      [0.73, 0.34, 0.18],
      [0.72, 0],
    ],
    7,
  );
  for (let i = 0; i < 9; i++) {
    const dx = (i - 4) * 0.125;
    const y = 1.1 + random() * 0.41 - Math.abs(dx) * 0.5;
    const dz = (random() - 0.5) * 0.33;
    c.shadedQuad(
      i % 2 ? 0xa2ae52 : 0x74873e,
      [x + dx * 0.3, 0.72, z],
      [x + dx * 0.82 - 0.091, y - 0.15, z + dz],
      [x + dx, y, z + dz],
      [x + dx * 0.82 + 0.091, y - 0.18, z + dz * 0.66],
      0.46,
      1.2,
    );
  }
}

// Three finishes per region retain each district's established mix of roof styles.
// Weathered cedar and verdigris in the west, pale clay on dry coasts, slate up high.
const finishes = {
  alpine: [0x4f586b, 0x404658, 0x716b69],
  marsh: [0x527874, 0x425c65, 0x886947],
  forest: [0x875034, 0x464c46, 0x946332],
  desert: [0xc76d39, 0x9a6341, 0xdd9f61],
  meadow: [0xb85932, 0x454958, 0xd4824a],
};
const dyes = Object.fromEntries(
  Object.entries(finishes).map(([zone, colors]) => [
    zone,
    finishes.meadow.map((source) => {
      const base = new Color(source);
      return colors.map((hex) => {
        const tile = new Color(hex);
        return tile.setRGB(tile.r / base.r, tile.g / base.g, tile.b / base.b);
      });
    }),
  ]),
) as Record<ReturnType<typeof habitat>, Color[][]>;

// Separate local material choice from the silhouette. The atlas uses the same bins.
export function roofVariant(finish: number) {
  return finish < 0.27 ? 1 : finish < 0.64 ? 0 : 2;
}

function shopFinish(finish: number) {
  return Math.floor(finish * 13) % 3;
}

export function dyeRoof(
  buffer: InstancedBufferAttribute,
  index: number,
  style: number,
  zone: ReturnType<typeof habitat>,
  finish: number,
) {
  const dye = dyes[zone][style % 3][roofVariant(finish)];
  buffer.setXYZ(index, dye.r, dye.g, dye.b);
  // Reuse the lot's finish, independent of instance order and visibility.
  if (buffer.itemSize === 4) buffer.setW(index, shopFinish(finish));
}

// One coordinate across each clay pan, independent of the building's yaw.
// Keep the roll inside the existing roof planes so the camera and shadow
// meshes don't acquire thousands of extra triangles. Other faces retain zero.
export function tileRolls(geometry: BufferGeometry, starts: number[]) {
  const span = new Float32Array(geometry.attributes.position.count);
  const index = geometry.index!;
  for (const start of starts) {
    span[index.getX(start)] = span[index.getX(start + 1)] = -1;
    span[index.getX(start + 2)] = span[index.getX(start + 5)] = 1;
  }
  geometry.setAttribute('tileRoll', new Float32BufferAttribute(span, 1));
}

export function clayRelief() {
  const u = attribute<'float'>('tileRoll', 'float');
  const roll = smoothstep(0.13, 0.77, u.abs()).mul(0.26);
  const groove = smoothstep(0.72, 1, u.abs()).mul(0.58);
  const close = smoothstep(23, 58, cameraPosition.distance(positionWorld)).oneMinus();
  return roll.sub(groove).add(u.mul(0.15)).mul(close).add(1);
}

function house(style: number, hip = false, urban = false, shop = 0) {
  const ridge = hip ? 2.1 : 4;
  const c = new Carving();
  const tiles = [
    [0xb85932, 0xd07342, 0xad482a, 0xbf5a38],
    [0x454958, 0x596277, 0x505563, 0x3e4651],
    [0xd4824a, 0xbd5d37, 0xc87143, 0xbd6a39],
  ][style];
  const random = dice(139 + style);
  const roof = tiles[0];
  const panels: [number, number][] = [];
  const painted: [number, number][] = [];
  const stripes: [number, number, number][] = [];
  const rolls: number[] = [];
  const plaster = (hip ? [0xe8c488, 0xbf7955, 0xe6cd9d] : [0xe1bb82, 0xbeb29e, 0xe1ab76])[style];
  const shutter = [0x577366, 0x805035, 0x476776][style];
  const wood = 0x49332b;
  const h = urban ? upperFloors[style] : [4, 6.7, 4.4][style];
  c.block(0x827567, 0, -0.46, 0, urban ? 7.2 : 7.14, 3.34, urban ? 6.2 : 6.14);
  c.block(plaster, 0, (h + 1) / 2, 0, 7, h - 1, 6);
  for (const s of [-1, 1]) {
    c.block(wood, 0, h - 0.14, 3 * s, 7.4, 0.24, 0.24);
    c.block(wood, 0, 1.1, 3 * s, 7.15, 0.19, 0.15);
    for (const x of [-3.4, -1, 1, 3.4]) c.beam(wood, [x, 1, s * 3], [x, h, s * 3], 0.16, 0.18);
    if (!urban) {
      doorstep(c, style, hip, s);
      cottageTrim(c, style, hip, s);
      timberDoor(c, s, 3.095, 0.775, 2.48);
      for (const x of [-0.825, 0.825])
        c.beam(0x8f7356, [x, -0.01, s * 3.11], [x, 2.46, s * 3.11], 0.15, 0.22);
      c.block(0x8f7356, 0, 2.55, 3.11 * s, 1.95, 0.2, 0.29);
      for (const x of [-2.14, 2.14])
        for (let y = 2.5; y < h - 0.5; y += 2.65) {
          c.shadedQuad(
            0x342e29,
            [x - 0.44, y - 0.585, s * 3.018],
            [x - 0.44, y + 0.585, s * 3.018],
            [x + 0.44, y + 0.585, s * 3.018],
            [x + 0.44, y - 0.585, s * 3.018],
            1.32,
            0.43,
          );
          c.block(0xad9275, x, y - 0.63, 3.12 * s, 1.24, 0.12, 0.27);
          c.beam(wood, [x, y - 0.585, 3.052 * s], [x, y + 0.585, 3.052 * s], 0.09, 0.08);
          {
            for (const side of [-1, 1])
              louvres(c, shutter, (u, v, d) => [
                x + side * 0.69 + u * 0.195,
                y + v * 0.585,
                s * (3.055 + d * 0.11),
              ]);
            if (style === 0 || y > 3) {
              c.block(0x874831, x, y - 0.53, 3.27 * s, 1.1, 0.23, 0.31);
              c.at([x, y - 0.415, 3.28 * s], s > 0 ? 0 : Math.PI);
              windowGarden(c, 0, 0, 0, 3, 359 + 19 * s + Math.round(x * 2));
              c.at([0, 0, 0]);
            }
          }
        }
    }
    for (const z of [-2.91, 0, 2.91])
      c.beam(wood, [s * 3.49, 1, z], [s * 3.49, h - 0.06, z], 0.2, 0.19);
    for (let y = 2.5; y < h - 0.5; y += 2.65) {
      for (const z of [-1.5, 1.5]) {
        c.shadedQuad(
          0x342e29,
          [s * 3.515, y - 0.67, z - 0.48],
          [s * 3.515, y + 0.67, z - 0.48],
          [s * 3.515, y + 0.67, z + 0.48],
          [s * 3.515, y - 0.67, z + 0.48],
          1.3,
          0.44,
        );
        c.block(0xb69c7b, 3.59 * s, y - 0.7, z, 0.33, 0.15, 1.28);
        c.beam(wood, [3.55 * s, y - 0.67, z], [3.55 * s, y + 0.67, z], 0.1, 0.09);
      }
      c.block(wood, 3.52 * s, y - 1.3, 0, 0.16, 0.15, 6.25);
      c.block(wood, 0, y + 1.19, 3.05 * s, 7.24, 0.14, 0.22);
    }
    c.block(wood, 3.52 * s, h - 0.13, 0, 0.23, 0.23, 6.07);
    if (style === 1 && hip) {
      c.block(wood, 0, 3.97, 3.34 * s, 6.7, 0.18, 0.99);
      c.block(wood, 0, 4.84, 3.79 * s, 6.7, 0.12, 0.13);
      for (let i = -8; i <= 8; i++) c.block(wood, i * 0.4, 4.43, 3.78 * s, 0.09, 0.85, 0.09);
      for (const x of [-2.6, 1.8, 2.58]) {
        c.block(
          x === 1.8 ? 0x436b69 : 0xe6cda4,
          x,
          4.53,
          s * 3.89,
          0.69,
          x < 0 ? 0.83 : 0.68,
          0.06,
        );
      }
    }
    if (hip) {
      // Carry the same lapped courses around the hips, down to the fascia.
      const cap = c.indexCount;
      const point = (row: number, side: number): [number, number, number] => [
        s * (ridge + ((4 - ridge) * row) / 10),
        h + 2.04 - 0.225 * row,
        side * s * 0.35 * row,
      ];
      c.face(roof, point(0, 0), point(1, 1), point(1, -1));
      for (let row = 1; row < 10; row++) {
        c.shadedQuad(
          tiles[row % 4],
          point(row, -1),
          point(row + 1, -1),
          point(row + 1, 1),
          point(row, 1),
          0.56,
          1.12,
        );
      }
      panels.push([cap, c.indexCount]);
      for (const end of [-1, 1])
        c.beam(wood, [4 * s, h - 0.25, 3.5 * end], [ridge * s, h + 2, 0], 0.15);
    } else {
      for (const z of [-0.56, 0.56]) {
        c.block(shutter, 3.54 * s, h + 0.54, z, 0.14, 0.76, 0.57);
        c.block(wood, 3.6 * s, h + 0.14, z, 0.2, 0.11, 0.75);
      }
      c.block(wood, 3.52 * s, h + 0.83, 0, 0.21, 1.84, 0.23);
      for (const end of [-1, 1]) c.beam(wood, [3.53 * s, h, 3 * end], [3.53 * s, h + 2, 0], 0.22);
    }
    if (style === 2) {
      // Two folds per panel and a scalloped hem. Both faces share the cloth surface.
      const seam = (j: number): Point[] => {
        const x = (j - 9) * 0.32,
          fold = j % 2;
        const sag = 0.065 * (1 - (x * x) / (2.88 * 2.88));
        return [
          [x, 3.28, 3 * s],
          [x, 2.98 - sag - 0.045 * fold, 3.68 * s],
          [x, 2.8 - sag, 4.22 * s],
          [x, 2.69 - sag - 0.075 * fold, (4.195 + fold * 0.05) * s],
        ];
      };
      for (let j = 0; j < 18; j++) {
        const a = seam(j),
          b = seam(j + 1);
        const start = c.indexCount;
        c.shadedQuad(0xffedce, a[0], a[1], b[1], b[0], 0.67, 0.96);
        c.shadedQuad(0xffedce, a[1], a[2], b[2], b[1], 0.96, 1.08);
        c.shadedQuad(0xefd8ac, a[2], a[3], b[3], b[2], 0.68, 1.12);
        stripes.push([start, c.indexCount, Math.abs(Math.floor(j / 2) - 4)]);
      }
      for (const x of [-2.74, 2.74])
        c.face(wood, [x, 2, 3.15 * s], [x, 2.16, 3.15 * s], [x, 2.82, 4.1 * s], [x, 2.66, 4.1 * s]);
    }
    if (!hip) c.face(plaster, [3.5 * s, h, -3 * s], [3.5 * s, h + 2, 0], [3.5 * s, h, 3 * s]);
    const start = c.indexCount;
    c.face(
      roof,
      [-ridge * s, h + 2, 0],
      [ridge * s, h + 2, 0],
      [4 * s, h - 0.25, -3.5 * s],
      [-4 * s, h - 0.25, -3.5 * s],
    );
    // Lift the lower tile edges over the next row.
    const courses = urban ? 10 : style === 1 ? 8 : 7,
      columns = urban ? 16 : 14;
    for (let row = 0; row < courses; row++) {
      const a = row / courses,
        b = (row + 1) / courses;
      const top = ridge + (4 - ridge) * a,
        bottom = ridge + (4 - ridge) * b;
      const stagger = row % 2;
      for (let j = 0; j < columns + stagger; j++) {
        const edge = ((j - 0.5 * stagger) * 2) / columns - 1;
        const x = Math.max(-1, edge),
          end = Math.min(1, edge + 2 / columns - 0.001);
        const y = h + 2.035 - 2.25 * a,
          lip = h + 2.106 - 2.25 * b;
        if (!urban && b === 1) {
          const left: Point = [x * bottom * s, lip, 3.5 * s],
            right: Point = [end * bottom * s, lip, 3.5 * s];
          const t = (x + end) * bottom * 0.5 * s;
          const peak: Point = [t, lip + 0.073, 3.59 * s];
          const base: Point = [(x + end) * top * 0.5 * s, y + 0.045, 3.5 * a * s];
          c.face(tiles[j % 4], base, left, peak);
          c.face(tiles[(j + 1) % 4], base, peak, right);
          c.face(tiles[2], left, peak, right);
        }
        // Overlapping courses shade the upper edge and expose a lighter clay lip.
        if (style !== 1) rolls.push(c.indexCount);
        c.shadedQuad(
          tiles[Math.floor(random() * 4)],
          [x * top * s, y, 3.5 * a * s],
          [x * bottom * s, lip, 3.5 * b * s],
          [end * bottom * s, lip, 3.5 * b * s],
          [end * top * s, y, 3.5 * a * s],
          0.57 - 0.09 * a,
          1.22 - 0.15 * a,
        );
      }
    }
    panels.push([start, c.indexCount]);
    c.block(wood, 0, h - 0.26, 3.46 * s, 8.07, 0.21, 0.17);
    for (const x of [-3.34, 3.34])
      c.beam(wood, [x, h - 0.95, s * 3], [x, h - 0.31, s * 3.48], 0.16);
    if (style === 1 && !urban)
      for (const x of [-1, 1]) c.beam(wood, [0, 3.75, 3.08 * s], [x, 5.94, 3.08 * s], 0.15);
    if (!hip && style !== 2 && !(urban && style === 0)) {
      const x = -1.35 * s;
      c.block(plaster, x, h + 1.04, s * 2, 1.56, 1.47, 1.48);
      c.block(shutter, x, h + 1.15, s * 2.75, 1.22, 1.03, 0.08);
      c.block(wood, x, h + 1.15, s * 2.8, 0.12, 1.03, 0.08);
      c.face(
        plaster,
        [x - 0.78, h + 1.77, s * 2.74],
        [x + 0.78, h + 1.77, s * 2.74],
        [x, h + 2.4, s * 2.74],
      );
      for (const end of [-1, 1]) {
        const e = x + end;
        panels.push([c.indexCount, c.indexCount + 6]);
        c.face(
          tiles[1],
          [x, h + 2.42, s * 0.68],
          [x, h + 2.42, s * 3],
          [e, h + 1.65, s * 3],
          [e, h + 1.65, s * 0.68],
        );
        c.beam(wood, [x, h + 2.42, s * 3], [e, h + 1.65, s * 3], 0.14);
      }
    }
  }
  if (urban) gallery(c, style, h, painted, shop);
  if (urban) c.block(wood, 0, h + 2, 0, 2 * ridge + 0.12, 0.17, 0.19);
  else {
    const start = c.indexCount;
    const count = Math.ceil((2 * ridge) / 0.86);
    for (let i = 0; i < count; i++) {
      const ring = (j: number, k: number): Point => [
        -ridge + (2 * ridge * j) / count,
        h + 2.03 + 0.19 * Math.sin((k * Math.PI) / 3),
        0.19 * Math.cos((k * Math.PI) / 3),
      ];
      if (i === 0 || i === count - 1) {
        const j = i === 0 ? 0 : count;
        c.face(tiles[2], ring(j, 0), ring(j, 1), ring(j, 2), ring(j, 3));
      }
      for (let k = 0; k < 3; k++)
        c.shadedQuad(
          tiles[i % 4],
          ring(i, k),
          ring(i + 1, k),
          ring(i + 1, k + 1),
          ring(i, k + 1),
          0.68,
          1.16,
        );
    }
    panels.push([start, c.indexCount]);
  }
  const stack = [2.5, -2.34, 0.42][shop];
  c.block(
    shop === 2 ? 0xab6542 : 0x736050,
    stack,
    h + 1,
    0.65,
    shop === 2 ? 1.26 : 0.72,
    3.8,
    0.78,
  );
  c.block(0x473b35, stack, h + 2.95, 0.65, shop === 2 ? 1.42 : 0.88, 0.21, 0.95);

  for (const pot of shop === 1 ? [0] : [-1, 1])
    c.lathe(
      0x934a30,
      stack + (shop === 2 ? pot * 0.36 : 0),
      shop === 2 ? 0.65 : 0.655 + pot * 0.185,
      [
        [h + 3, 0.16],
        [h + 3.35, 0.13],
        [h + 3.4, 0.17],
        [h + 3.48, 0.17],
      ],
      urban ? 8 : 7,
    );
  // Positive weights dye tile and timber. Negative values mark shop paint and
  // two optional cloth bands so neighbouring shops need no separate meshes.
  const finish = attribute<'vec4'>('roofFinish', 'vec4');
  const maskNode = attribute<'float'>('finishMask', 'float');
  const tile = mix(vec3(1), finish.xyz, maskNode.max(0));
  const accent = finish.w
    .equal(0)
    .select(
      vec3(0.59, 0.105, 0.042),
      finish.w.equal(1).select(vec3(0.065, 0.284, 0.29), vec3(0.8, 0.43, 0.087)),
    );
  const pattern = maskNode.equal(-1).or(maskNode.equal(finish.w.add(2).negate()));
  const dye = varying(painted.length || stripes.length ? pattern.select(accent, tile) : tile);
  const mesh = c.mesh(plasterMaterial(style === 1 ? dye : dye.mul(clayRelief())));
  const g = mesh.geometry;
  if (rolls.length) tileRolls(g, rolls);
  const { position, color } = g.attributes;
  const mask = new Float32Array(position.count);
  const trim = new Color(shutter);
  for (let i = 0; i < position.count; i++) {
    if (
      Math.abs(color.getX(i) - trim.r) < 1e-5 &&
      Math.abs(color.getY(i) - trim.g) < 1e-5 &&
      Math.abs(color.getZ(i) - trim.b) < 1e-5
    )
      mask[i] = 0.34;
  }
  for (const [from, to] of panels) for (let j = from; j < to; j++) mask[g.index!.getX(j)] = 1;
  for (const [from, to] of painted) for (let j = from; j < to; j++) mask[g.index!.getX(j)] = -1;
  for (const [from, to, band] of stripes)
    for (let j = from; j < to; j++) mask[g.index!.getX(j)] = [-1, -2, -3, -2, -1][band];
  g.setAttribute('roofFinish', new InstancedBufferAttribute(new Float32Array(1024 * 4).fill(1), 4));
  g.setAttribute('finishMask', new Float32BufferAttribute(mask, 1));
  return mesh;
}

function plasterMaterial(dye: Node<'vec3'> = vec3(1)) {
  const material = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
  const point = positionWorld.xz.add(positionWorld.y.mul(0.73));
  const wash = paint.sample(point.mul(0.078)).r;
  const grain = paint.sample(point.mul(0.42)).g;
  material.colorNode = vec3(
    wash
      .mul(0.53)
      .add(0.69)
      .mul(
        grain.mul(0.42).add(0.78),
        smoothstep(-0.3, 1.65, positionGeometry.y).mul(0.44).add(0.56),
      ),
  ).mul(dye);
  return material;
}

const workshopStart = 26;
const courtyardStart = workshopStart + trades.length;
const marketStart = courtyardStart + 2;
export const modelCount = marketStart + 2;

// Only the drawing batch changes. Doors, visibility and collision use the surveyed model.
export function buildingBatch(index: number, finish: number) {
  const variant = shopFinish(finish);
  return index === 23 && variant ? marketStart + variant - 1 : index;
}
export function buildingIndex(
  { style, civic, u, v, trade }: ReturnType<typeof lots>[number],
  id: number,
  span: number,
) {
  if (trade !== undefined) return workshopStart + trade;
  // Preserve the lot, doors and workshop IDs. Low plots cannot carry a dome.
  if ((style === 7 || style === 8) && civic === undefined) {
    // Offset by about one courtyard type per frontage. Pure random rolls
    // regularly give four neighbors identical roofs.
    const phase = u * 0.033 + v * 0.047 + noise(id, span);
    const choice = phase - Math.floor(phase);
    if (choice < 0.31) return style + 2;
    if (style === 8 && choice < 0.55) return 9;
    return courtyardStart + (choice > 0.77 ? 1 : 0);
  }
  if (style >= 9 && id === 2) return 24;
  if (style >= 9 && id === 4) return 25;
  return civic === undefined && townhouse(style, u, v, span)
    ? 21 + style
    : civic !== undefined
      ? 15 + civic
      : style >= 7
        ? style + 2
        : style < 3 && noise(v, u) < 0.44
          ? style + 6
          : style;
}

export function buildingModel(style: number) {
  if (style >= marketStart) return house(2, true, true, style - marketStart + 1);
  if (style >= courtyardStart) return terrace(style === courtyardStart ? 'vine' : 'kiln');
  if (style >= workshopStart) return workshop(style - workshopStart);
  if (style >= 24) return citadel(style - 24, true);
  return style >= 21
    ? house(style - 21, style === 23, true)
    : style >= 15
      ? civicBuilding(style - 15)
      : style >= 11
        ? citadel(style - 11)
        : style >= 9
          ? terrace(style === 10 ? 'dome' : 'cloth')
          : style >= 6
            ? house(style - 6, true)
            : style < 3
              ? house(style)
              : tower(style - 3);
}

// Shared arched shopfronts keep the lane clear. The roof shows the trade at map scale.
function workshop(index: number) {
  const c = new Carving(),
    kind = trades[index],
    timber = 0x613e27;
  const plaster = [0xedd6a4, 0xc46943, 0x938573, 0xbe9671, 0xeaba85, 0xd58e64, 0xd9a267, 0xf0dcb5][
    index
  ];
  c.block(0x887563, 0, -0.63, 0, 7.2, 3.52, 6.2);
  c.block(plaster, 0, 3.6, 0, 7, 5.4, 6);
  gallery(c, 2, 6.3);
  c.block(0xe4bd8a, 0, 6.3, 0, 7.6, 0.28, 6.7);
  for (const s of [-1, 1]) {
    c.block(timber, 0, 6.61, 3.1 * s, 7.45, 0.34, 0.21);
    for (const z of [-1.6, 0, 1.6])
      louvres(c, timber, (u, v, d) => [s * (3.51 + 0.06 * d), 4.7 + v * 0.66, z + u * 0.395]);
  }
  if (kind === 'kiln' || kind === 'forge') {
    for (const x of [-1.77, 1.77]) {
      const h = x < 0 ? 10.9 : 9.7;
      if (kind === 'kiln') {
        c.lathe(
          0xa54b31,
          x,
          0,
          [
            [6.4, 1.55],
            [7.6, 1.55],
            [h - 0.35, 0.68],
            [h, 0.76],
            [h, 0.51],
          ],
          12,
        );
        c.lathe(
          0x3e2319,
          x,
          0,
          [
            [h - 0.05, 0.55],
            [h - 0.05, 0],
          ],
          12,
        );
        // Iron binding below the shoulder. A darker second band catches
        // soot on the inner lip, leaving the actual chimney open.
        c.lathe(
          0x583832,
          x,
          0,
          [
            [7.39, 1.565],
            [7.54, 1.565],
          ],
          12,
        );
        c.lathe(
          0x754436,
          x,
          0,
          [
            [h - 0.066, 0.51],
            [h, 0.51],
          ],
          12,
        );
      } else {
        c.block(0x544844, x, (6.4 + h) / 2, 0, 1.7, h - 6.4, 1.7);
        for (const y of [7, h - 0.7]) c.block(0x312d2b, x, y, 0, 2, 0.19, 2);
        c.block(0x241d1b, x, h - 0.05, 0, 1.66, 0.14, 1.66);
        for (const s of [-1, 1]) {
          c.block(0x76665a, x, h, 0.86 * s, 2, 0.19, 0.28);
          c.block(0x69594f, x + 0.86 * s, h, 0, 0.28, 0.19, 1.44);
          c.block(0xac7446, x + 0.66 * s, h - 0.69, 1.01, 0.14, 0.15, 0.051);
        }
      }
    }
  } else if (kind === 'grain' || kind === 'salt') {
    for (const x of [-1.78, 1.78]) {
      c.lathe(
        kind === 'grain' ? 0xb67945 : 0xf5deb3,
        x,
        0,
        [
          [6.42, 1.6],
          [8.6, 1.6],
        ],
        12,
      );
      for (const y of [6.9, 8.34])
        c.lathe(
          timber,
          x,
          0,
          [
            [y, 1.64],
            [y + 0.11, 1.64],
          ],
          12,
        );
      // Raised seams on the roofs. Darken the return beneath the eave.
      const cap = kind === 'grain' ? 0xd6a34d : 0x506675;
      for (let i = 0; i < 12; i++) {
        const edge = (j: number, y: number, r: number): Point => [
          x + r * Math.cos((j * Math.PI) / 6),
          y,
          r * Math.sin((j * Math.PI) / 6),
        ];
        const a = edge(i, 8.6, 1.9),
          b = edge(i + 1, 8.6, 1.9);
        c.shadedQuad(
          cap,
          a,
          edge(i, 10.5, 0.027),
          edge(i + 1, 10.5, 0.027),
          b,
          0.62,
          1.48,
          1.1,
          0.92,
        );
        c.shadedQuad(timber, edge(i, 8.53, 1.9), a, b, edge(i + 1, 8.53, 1.9), 0.52, 1.26);
        if (i % 3 === 0) c.beam(0x9d784c, edge(i, 8.6, 1.911), [x, 10.5, 0], 0.059);
      }
    }
  } else if (kind === 'hoist') {
    c.block(timber, -1.9, 8.6, 0, 0.5, 4.4, 0.5);
    c.block(timber, 0.53, 10.4, 0, 6, 0.4, 0.44);
    c.beam(timber, [-1.9, 7, 0], [1.65, 10.4, 0], 0.31);
    c.block(0x352719, 2.8, 9, 0, 0.08, 2.5, 0.08);
    for (const x of [-1.9, 2.8]) {
      c.block(0x3e332d, x, 10.4, 0, 0.36, 0.466, 0.496);
      for (const s of [-1, 1]) c.block(0xce8b46, x, 10.4, s * 0.25, 0.13, 0.13, 0.052);
    }
    c.lathe(
      0xd79957,
      -1.9,
      0,
      [
        [7.01, 0.39],
        [7.52, 0.39],
      ],
      8,
    );
    freight(c, 2.8, 6.87, 0);
    for (const x of [-1, 1])
      for (const z of [-1.89, 1.89]) {
        c.block(0xaf743f, x, 7.08, z, 1.8, 1.31, 1.5);
        for (const d of [-0.65, 0.65]) c.block(timber, x + d, 7.08, z, 0.14, 1.36, 1.56);
      }
  } else {
    for (const x of [-2.93, 2.93])
      for (const z of [-2.4, 2.4]) c.block(timber, x, 7.8, z, 0.19, 2.85, 0.19);
    for (const z of [-2.4, 2.4]) c.block(timber, 0, 9.06, z, 6.8, 0.25, 0.21);
    for (let i = 0; i < 13; i++) {
      const x = (i - 6) * 0.51;
      c.block(timber, x, 9.23, 0, 0.14, 0.16, 5.34);
      if (kind === 'vine') {
        for (const z of [-1.5, 0, 1.5]) {
          // Vary the crown, but always root it in the cross beam.
          const h = 9.51 + noise(i, z) * 0.43;
          const leaf = i % 3 ? 0x57733c : 0x899442;
          c.lathe(
            leaf,
            x,
            z,
            [
              [9.22, 0.23, 0.74],
              [h - 0.17, 0.415, 1.12],
            ],
            4,
            Math.PI / 4,
          );
          const corner = (k: number): Point => [
            x + 0.415 * Math.cos((k * Math.PI) / 2 + Math.PI / 4),
            h - 0.17,
            z + 1.12 * Math.sin((k * Math.PI) / 2 + Math.PI / 4),
          ];
          for (let k = 0; k < 4; k++)
            c.face(leaf, corner(k), [x + 0.068, h, z + 0.17], corner(k + 1));
          if (i % 2 && z !== 0)
            c.lathe(
              0x643859,
              x,
              z,
              [
                [8.56 + noise(i, z) * 0.26, 0.04],
                [9.09, 0.167],
                [9.21, 0.054],
              ],
              3,
            );
        }
      } else if (kind === 'cloth') {
        const colour = i % 3 ? 0xb13823 : 0xffdf96;
        for (const side of [-1, 1]) {
          const a: Point = [x - 0.255, 9.33, side * 2.835],
            b: Point = [x + 0.255, 9.33, side * 2.835];
          c.shadedQuad(colour, a, [x - 0.255, 9.78, 0], [x + 0.255, 9.78, 0], b, 0.79, 1.32);
          c.face(colour, a, b, [x, 8.94 + noise(i, side) * 0.067, side * 2.88]);
        }
      }
    }
    if (kind === 'cloth') {
      c.block(timber, 0, 9.685, 0, 6.61, 0.19, 0.18);
      for (const x of [-3.06, 0, 3.06]) c.block(timber, x, 9.44, 0, 0.13, 0.38, 0.14);
    }
    if (kind === 'nets')
      for (const z of [-2.35, 2.35]) {
        const knot = (i: number, j: number): Point => [
          (i - 6) * 0.51,
          9.2 - j * (0.26 + 0.078 * Math.sin((i * Math.PI) / 12)),
          z,
        ];
        for (let i = 0; i <= 12; i++) {
          const [x, y] = knot(i, 6);
          c.shadedQuad(
            0x397575,
            [x - 0.035, y, z],
            [x - 0.035, 9.2, z],
            [x + 0.035, 9.2, z],
            [x + 0.035, y, z],
            1.25,
            0.68,
          );
          if (i % 3 === 0) c.block(0xcd874b, ...knot(i, 6), 0.165, 0.26, 0.16);
          if (i === 12) continue;
          const lower = ([u, v, d]: Point): Point => [u, v - 0.053, d];
          for (let j = 1; j <= 6; j++) {
            const a = knot(i, j),
              b = knot(i + 1, j);
            c.shadedQuad(0x4a8988, lower(a), a, b, lower(b), 0.53, 1.16);
          }
        }
      }
  }
  serviceBay(c, kind);
  shopStock(c, kind);
  workshopSign(c, kind);
  return c.mesh(plasterMaterial());
}

// Inside the rear bay between the two existing stone piers. Goods here are
// fixed to a sill or drying rail, never to the retracting counter shade.
function serviceBay(c: Carving, kind: (typeof trades)[number]) {
  const oak = 0x724527,
    iron = 0x383235,
    rope = 0xc69b60;
  const hot = kind === 'kiln' || kind === 'forge';
  for (const side of [-1, 1]) {
    c.at([3.5 * side, 0, -1.03], (-side * Math.PI) / 2);
    // The bed of the sill sits on the stone plinth. Keep its outer edge
    // within 3.95 m even when seen edge-on down a narrow lane.
    c.block(hot ? 0x746358 : 0xa48262, 0, 1.18, 0.2, 1.59, 0.16, 0.47);
    c.block(hot ? 0x54433d : oak, 0, 2.86, 0.11, 1.62, 0.17, 0.32);
    for (const sign of [-1, 1]) {
      const x = sign * 0.68;
      c.shadedQuad(
        hot ? 0x715445 : oak,
        [x - 0.057, 1.26, 0.08],
        [x - 0.057, 2.79, 0.08],
        [x + 0.057, 2.79, 0.08],
        [x + 0.057, 1.26, 0.08],
        0.91,
        0.48,
      );
    }
    if (side < 0) {
      // A ventilated store on the opposite wall. Soot darkens the top
      // course at the hot trades, pale limewash beneath the other shutters.
      louvres(
        c,
        hot ? 0x72554a : 0x58736a,
        (u, v, d) => [u * 0.63, 2.015 + v * 0.755, 0.025 + d * 0.12],
        8,
      );
    } else {
      c.shadedQuad(
        0x493329,
        [-0.63, 1.26, 0.017],
        [-0.63, 2.8, 0.017],
        [0.63, 2.8, 0.017],
        [0.63, 1.26, 0.017],
        0.81,
        0.24,
      );
    }
  }
  // Work in the local plane of the east-facing frame. Positive depth is
  // outward, and the rail runs along the street-facing pitch of the roof.
  if (kind === 'forge') {
    const front: Point[] = [
      [-0.61, 2.05, 0.425],
      [-0.36, 2.81, 0.215],
      [0.36, 2.81, 0.215],
      [0.61, 2.05, 0.425],
    ];
    c.shadedQuad(0x544643, front[0], front[1], front[2], front[3], 0.43, 1.18);
    for (const s of [-1, 1]) {
      c.face(
        0x3d3738,
        [s * 0.61, 2.05, 0.03],
        [s * 0.61, 2.05, 0.425],
        [s * 0.36, 2.81, 0.215],
        [s * 0.36, 2.81, 0.03],
      );
      c.beam(0xaa764a, [s * 0.49, 2.05, 0.43], [s * 0.29, 2.81, 0.22], 0.041, 0.025);
    }
    c.block(iron, 0, 2.05, 0.23, 1.31, 0.09, 0.44);
    for (let i = -2; i <= 2; i++) c.block(iron, i * 0.23, 1.64, 0.17, 0.058, 0.78, 0.09);
  } else if (kind === 'kiln') {
    // Nested curved pantiles out of the kiln. The open ends face the lane.
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++) {
        const p = (i: number, d: number, lip = 0): Point => [
          (j - 1) * 0.408 + Math.cos((i * Math.PI) / 4) * 0.19,
          1.26 + k * 0.068 + Math.sin((i * Math.PI) / 4) * 0.17 + lip,
          d,
        ];
        for (let i = 0; i < 4; i++) {
          const colour = [0xcc5f3e, 0xe28b50, 0xa5472e][(j + k) % 3];
          c.shadedQuad(
            colour,
            p(i, 0.04, 0.068),
            p(i, 0.43, 0.068),
            p(i + 1, 0.43, 0.068),
            p(i + 1, 0.04, 0.068),
            0.49,
            1.12,
          );
          c.shadedQuad(
            colour,
            p(i, 0.43),
            p(i, 0.43, 0.068),
            p(i + 1, 0.43, 0.068),
            p(i + 1, 0.43),
            0.58,
            1.38,
          );
        }
      }
    for (const s of [-1, 1]) c.block(oak, s * 0.63, 1.47, 0.23, 0.048, 0.42, 0.37);
  } else if (kind === 'hoist') {
    // A pulley on its axle with both runs of line wound over the sheave.
    const point = (i: number, r: number, z: number): Point => [
      Math.cos((i * Math.PI) / 7) * r,
      2.21 + Math.sin((i * Math.PI) / 7) * r,
      z,
    ];
    for (let i = 0; i < 14; i++) {
      c.shadedQuad(
        0xaf7142,
        point(i, 0.09, 0.32),
        point(i, 0.42, 0.32),
        point(i + 1, 0.42, 0.32),
        point(i + 1, 0.09, 0.32),
        0.57,
        1.24,
      );
      c.face(
        iron,
        point(i, 0.42, 0.06),
        point(i + 1, 0.42, 0.06),
        point(i + 1, 0.42, 0.32),
        point(i, 0.42, 0.32),
      );
      if (i < 7)
        c.face(
          rope,
          point(i, 0.421, 0.14),
          point(i + 1, 0.421, 0.14),
          point(i + 1, 0.421, 0.223),
          point(i, 0.421, 0.223),
        );
    }
    c.block(iron, 0, 2.45, 0.315, 0.14, 0.79, 0.12);
    c.block(0xbd9057, 0, 2.21, 0.23, 0.19, 0.19, 0.44);
    for (const s of [-1, 1]) c.block(rope, s * 0.427, 1.735, 0.18, 0.064, 0.95, 0.082);
  } else if (kind === 'nets') {
    const knot = (i: number, j: number): Point => [
      i * 0.202,
      2.82 - j * 0.18 - (9 - i * i) * 0.023,
      0.14 + j * 0.036,
    ];
    for (let i = -3; i <= 3; i++) {
      const [x, y, z] = knot(i, 0);
      if (i % 2) c.block(0xe0ad58, x, y, z, 0.118, 0.144, 0.118);
      if (i < 3) {
        const lower = ([u, v, d]: Point): Point => [u, v - 0.035, d + 0.01];
        const a = knot(i, 6),
          b = knot(i + 1, 6);
        c.shadedQuad(0x80714a, lower(a), a, b, lower(b), 0.48, 1.12);
      }
      if (i % 3 === 0) c.block(iron, ...knot(i, 6), 0.088, 0.129, 0.084);
      for (let j = 0; j < 6; j++) {
        const a = knot(i, j),
          b = knot(i, j + 1);
        const shift = (p: Point): Point => [p[0] + 0.026, p[1] - 0.02, p[2]];
        c.face(0x5fa692, a, b, shift(b), shift(a));
        if (i < 3) {
          const d = knot(i + 1, j);
          c.face(0xa5b98b, a, d, shift(d), shift(a));
        }
      }
    }
  } else if (kind === 'cloth') {
    for (let i = 0; i < 3; i++) {
      const cloth = (j: number, y: number): Point => [
        (i - 1) * 0.41 + (j - 3) * 0.063,
        y,
        0.11 + (2.83 - y) * 0.08 + (j % 2) * 0.08,
      ];
      const hem = [1.67, 1.3, 1.55][i];
      for (let j = 0; j < 6; j++) {
        c.shadedQuad(
          [0x437e8a, 0xae503e, 0xebac58][i],
          cloth(j, 2.82),
          cloth(j, hem + 0.083),
          cloth(j + 1, hem + 0.083),
          cloth(j + 1, 2.82),
          0.42,
          1.24,
        );
        c.face(
          0xe7c17e,
          cloth(j, hem),
          cloth(j, hem + 0.083),
          cloth(j + 1, hem + 0.083),
          cloth(j + 1, hem),
        );
      }
    }
  } else if (kind === 'grain') {
    for (const i of [-1, 0, 1]) {
      const x = i * 0.402;
      c.lathe(
        0xce9141,
        x,
        0.23,
        [
          [1.26, 0.183],
          [1.72, 0.086],
          [2.1, 0.151],
        ],
        6,
      );
      c.lathe(
        0x9a472b,
        x,
        0.23,
        [
          [1.65, 0.111],
          [1.76, 0.108],
        ],
        6,
      );
      for (let j = -2; j <= 2; j++)
        c.face(
          j % 2 ? 0xffcc65 : 0xe6a53b,
          [x + j * 0.044, 2.06, 0.28],
          [x + j * 0.071 - 0.056, 2.26, 0.32],
          [x + j * 0.104, 2.47 + 0.126 * noise(i, j), 0.36],
          [x + j * 0.071 + 0.056, 2.26, 0.327],
        );
    }
  } else if (kind === 'vine') {
    for (let i = -1; i <= 1; i++) {
      const x = i * 0.4,
        y = 2.48 + 0.14 * i;
      c.block(0x786437, x, (2.8 + y) / 2, 0.19, 0.04, 2.8 - y, 0.044);
      for (const s of [-1, 1])
        c.shadedQuad(
          0x7f9c44,
          [x, y, 0.19],
          [x + s * 0.06, y + 0.13, 0.28],
          [x + s * 0.22, y + 0.12, 0.34],
          [x + s * 0.12, y - 0.01, 0.24],
          0.34,
          1.33,
        );
      for (let j = 0; j < 6; j++) {
        const u = x + [0.096, -0.096, 0, -0.07, 0.067, 0][j],
          v = y - j * 0.064,
          d = 0.18 + 0.095 * (j % 3 === 2 ? 1 : 0);
        const colour = j % 2 ? 0x734f70 : 0xa46c99;
        const rim: Point[] = [
          [u - 0.111, v, d],
          [u, v + 0.12, d],
          [u + 0.111, v, d],
          [u, v - 0.153, d],
        ];
        for (let k = 0; k < 4; k++) c.face(colour, rim[k], [u, v, d + 0.136], rim[(k + 1) % 4]);
      }
    }
  } else {
    // Stacked evaporation pans. A low crust of salt follows the top rim.
    for (let i = 0; i < 3; i++) {
      const y = 1.31 + i * 0.176;
      c.block(0x815440, 0, y, 0.228, 1.21, 0.112, 0.374);
      c.block(0xc59569, 0, y + 0.067, 0.218, 1.29, 0.064, 0.423);
    }
    for (const s of [-1, 1])
      c.lathe(
        0xfaf0db,
        s * 0.268,
        0.22,
        [
          [1.76, 0.31, 0.17],
          [1.91, 0.18, 0.13],
          [1.99, 0, 0, 0.064],
        ],
        7,
      );
  }
  c.at([0, 0, 0]);
}

// Stock sits on the two street-facing gallery sills. The door stays clear
// and the separate folding awning can still signal completed orders.
function shopStock(c: Carving, kind: (typeof trades)[number]) {
  const wood = 0x85502c,
    brass = 0xe6ae51,
    iron = 0x444454;
  const left = -2.28,
    right = 2.28;
  const sill = 1.095;
  if (kind === 'nets') {
    // Crossed oars and a hanging net with cork floats.
    for (const s of [-1, 1]) {
      const z = s < 0 ? 3.5 : 3.54;
      c.beam(0xeeb873, [left + s * 0.58, sill, z], [left - s * 0.42, 2.08, z], 0.071, 0.04);
      c.beam(0x49abac, [left - s * 0.33, 1.99, z], [left - s * 0.62, 2.27, z], 0.21, 0.044);
      for (let i = -2; i <= 2; i++)
        c.beam(
          0x77c9b8,
          [right + i * 0.21 - s * 0.3, 1.24, z],
          [right + i * 0.21 + s * 0.3, 2.25, z],
          0.036,
          0.035,
        );
    }
    c.block(wood, right, 2.25, 3.5, 1.55, 0.08, 0.07);
    for (let i = -2; i <= 2; i++) c.block(brass, right + i * 0.32, 2.24, 3.53, 0.14, 0.16, 0.065);
  } else if (kind === 'kiln') {
    // Stepped courses of fired bricks and earthenware cooling on the ledge.
    for (let row = 0; row < 4; row++)
      for (let j = 0; j < 4 - row; j++)
        c.block(
          (j + row) % 2 ? 0xd8542b : 0xf48b4e,
          left + (j - 1.5 + row / 2) * 0.39,
          sill + row * 0.205 + 0.1,
          3.49,
          0.375,
          0.194,
          0.15,
        );
    for (const s of [-1, 1]) {
      const x = right + s * 0.37,
        y = s < 0 ? 1.87 : 2.18;
      c.lathe(
        0xe0723f,
        x,
        3.48,
        [
          [sill, 0.2, 0.06],
          [1.45, 0.35, 0.085],
          [y - 0.14, 0.19, 0.06],
          [y, 0.23, 0.08],
        ],
        8,
      );
      c.block(0xffcb83, x, y - 0.035, 3.52, 0.46, 0.075, 0.09);
    }
  } else if (kind === 'forge') {
    // A horned anvil and two finished blades hanging point down.
    c.block(wood, left, 1.26, 3.5, 0.88, 0.33, 0.13);
    c.block(iron, left, 1.47, 3.49, 0.87, 0.12, 0.15);
    c.block(0x616572, left, 1.61, 3.49, 0.5, 0.23, 0.14);
    c.block(0x989cad, left - 0.11, 1.82, 3.49, 0.99, 0.22, 0.15);
    c.face(
      0xc2c9d1,
      [left + 0.38, 1.71, 3.55],
      [left + 0.79, 1.93, 3.55],
      [left + 0.38, 1.93, 3.55],
    );
    for (const x of [right - 0.35, right + 0.35]) {
      c.block(wood, x, 2.23, 3.51, 0.09, 0.35, 0.08);
      c.block(brass, x, 2.08, 3.51, 0.54, 0.08, 0.11);
      for (const side of [-1, 1])
        c.face(
          side < 0 ? 0xe6edeb : 0x859eaf,
          [x, 1.14, 3.56],
          [x + side * 0.1, 1.33, 3.49],
          [x + side * 0.1, 2.05, 3.49],
          [x, 2.05, 3.56],
        );
    }
  } else if (kind === 'hoist') {
    // Bound stacks of rough boards and a timber framer's broad axe.
    for (let i = 0; i < 5; i++)
      c.block(
        i % 2 ? 0xad6235 : 0xe7aa5f,
        left,
        1.18 + i * 0.18,
        3.47,
        1.58 - i * 0.044,
        0.17,
        0.11,
      );
    for (const x of [left - 0.45, left + 0.45]) c.block(0x593822, x, 1.54, 3.54, 0.088, 0.9, 0.055);
    c.beam(0xe9b36c, [right - 0.48, sill, 3.5], [right + 0.33, 2.3, 3.5], 0.11, 0.09);
    c.face(
      0xadb7bb,
      [right + 0.25, 2.25, 3.56],
      [right + 0.11, 2.07, 3.56],
      [right - 0.28, 2.14, 3.56],
      [right - 0.12, 2.52, 3.56],
    );
  } else if (kind === 'vine') {
    // Hooped wine cask and grape bunches under a vine.
    c.lathe(
      0xb76735,
      left,
      3.48,
      [
        [sill, 0.43, 0.067],
        [1.62, 0.54, 0.085],
        [2.15, 0.43, 0.067],
        [2.15, 0],
      ],
      8,
    );
    for (const y of [1.26, 1.99]) c.block(iron, left, y, 3.53, 0.98, 0.1, 0.074);
    c.block(brass, left, 1.48, 3.55, 0.15, 0.15, 0.039);
    c.block(wood, right, 2.18, 3.48, 1.52, 0.07, 0.1);
    for (const x of [right - 0.37, right + 0.37]) {
      c.beam(0x99bc50, [x - 0.29, 2.25, 3.51], [x + 0.19, 2.12, 3.51], 0.2, 0.1);
      for (let row = 0; row < 3; row++)
        for (let j = 0; j < 3 - row; j++) {
          const y = 2 - row * 0.184;
          c.lathe(
            j % 2 ? 0x81449c : 0xb46497,
            x + (j - 1 + row / 2) * 0.21,
            3.5,
            [
              [y - 0.115, 0],
              [y, 0.12, 0.068],
              [y + 0.115, 0],
            ],
            5,
          );
        }
    }
  } else if (kind === 'cloth') {
    // Dyed cloth folded over rods, with contrasting woven borders.
    const dyes = [0xb72b39, 0xd69532, 0x497ab5, 0x318177, 0x914783, 0xdb6333];
    for (const x of [left, right]) {
      c.block(wood, x, 2.29, 3.48, 1.58, 0.075, 0.08);
      for (let i = 0; i < 3; i++) {
        const u = x + (i - 1) * 0.49,
          hem = 1.16 + (i % 2) * 0.26;
        c.block(dyes[i + (x < 0 ? 0 : 3)], u, (hem + 2.33) / 2, 3.51, 0.45, 2.33 - hem, 0.07);
        for (const y of [hem + 0.06, hem + 0.17]) c.block(0xffdda0, u, y, 3.55, 0.45, 0.043, 0.03);
      }
    }
  } else if (kind === 'grain') {
    // Wheat tied at the waist, with open sacks of grain.
    for (let i = -3; i <= 3; i++) {
      const x = left + i * 0.2,
        y = 2.17 - Math.abs(i) * 0.075;
      c.beam(0xe1a234, [left - i * 0.14, sill, 3.49], [x, y, 3.49], 0.084, 0.09);
      c.beam(0xffdf74, [x, y - 0.06, 3.51], [x + i * 0.031, y + 0.23, 3.51], 0.14, 0.106);
    }
    c.block(0xa9482b, left, 1.51, 3.54, 0.56, 0.13, 0.052);
    for (const x of [right - 0.37, right + 0.37]) {
      c.lathe(
        0xe4be83,
        x,
        3.48,
        [
          [sill, 0.27, 0.065],
          [1.43, 0.36, 0.084],
          [1.79, 0.29, 0.07],
        ],
        8,
      );
      c.lathe(
        0xffca56,
        x,
        3.48,
        [
          [1.79, 0.29, 0.07],
          [1.94, 0],
        ],
        8,
      );
    }
  } else {
    // Salt heaped in a blue ceramic basin and a merchant's balance.
    c.lathe(
      0x488c9a,
      left,
      3.48,
      [
        [sill, 0.43, 0.06],
        [1.54, 0.77, 0.087],
      ],
      8,
    );
    c.lathe(
      0xfff8e3,
      left,
      3.48,
      [
        [1.54, 0.73, 0.083],
        [2.07, 0, 0, 0.13],
      ],
      7,
    );
    c.block(brass, right, 1.79, 3.49, 0.087, 1.39, 0.088);
    c.block(wood, right, 1.17, 3.49, 0.65, 0.15, 0.14);
    c.block(brass, right, 2.25, 3.51, 1.07, 0.079, 0.09);
    for (const x of [right - 0.5, right + 0.5]) {
      for (const s of [-1, 1]) c.beam(brass, [x, 2.25, 3.51], [x + s * 0.27, 1.59, 3.51], 0.036);
      c.lathe(
        0xf3ba63,
        x,
        3.5,
        [
          [1.45, 0.09, 0.04],
          [1.59, 0.28, 0.068],
        ],
        7,
      );
    }
  }
}
