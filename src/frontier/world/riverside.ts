import { districtX as dx, districtZ as dz, intakeRoad, intakeEnd } from '../../sim/intake-road';
import { DoubleSide, MeshLambertNodeMaterial } from 'three/webgpu';
import {
  Fn,
  bool,
  cameraPosition,
  positionLocal,
  positionWorld,
  screenCoordinate,
  smoothstep,
  vec2,
  uniform,
  vec3,
} from 'three/tsl';
import type { FrontierContext } from '../types';
import { Carving, dice, paint, type Point } from './paint';
import { routeStructures, routeSurfaces } from './routeCraft';
import { fixed, standing } from './sight';

// Garden plots extend 1.6 m either side of their centres. Keep road frontages
// and the existing market homes. There is a public street between each lot.
export function prisonPlot(x: number, z: number) {
  return (
    (Math.abs(x - (dx - 214)) < 4.45 && z < 2 && z > dz - 6) ||
    (x > dx - 236 && x < dx - 195 && z > dz - 71 && z < dz + 22)
  );
}

// The patrol circuit returns to the same street beside the records house.
// Coordinates are local to Riverside like the ranges below. Each branch
// ends at a locked door or an existing crossing.
const beats = [
  [
    [-230, -3],
    [-229, -14],
    [-225, -24],
    [-225, -34],
    [-229.5, -45],
    [-230, -58],
    [-229, -68],
    [-226, -71],
    // Round the fieldstone beyond the drying racks.
    [-220, -71],
    [-216, -74],
    [-213, -74],
    [-212, -68],
    [-211.6, -54],
    [-212, -45],
    [-214, -40],
    [-217, -34],
    [-218, -24],
  ],
  [
    [-225, -24],
    [-218, -24],
    [-212, -25],
    [-208.5, -25.6],
    [-208.5, -28.1],
  ],
  [
    [-229, -43.6],
    [-220.8, -43.5],
    [-214, -40],
  ],
  [
    [-220.8, -43.5],
    [-220.8, -46],
  ],
];
function onBeat(u: number, v: number) {
  if (u < -232 || u > -206 || v < -76 || v > -1) return false;
  for (const route of beats)
    for (let i = 1; i < route.length; i++) {
      const [x, z] = route[i - 1],
        a = route[i][0] - x,
        b = route[i][1] - z;
      const t = Math.max(0, Math.min(1, ((u - x) * a + (v - z) * b) / (a * a + b * b)));
      if ((u - x - a * t) ** 2 + (v - z - b * t) ** 2 < 1.8) return true;
    }
  return false;
}

// Include the blade lean at the edges of the service and receiving courts.
// Keep grass in the gaps between the two gates and along the outer verges.
export function prisonPaving(x: number, z: number) {
  const u = x - dx,
    v = z - dz;
  return (
    onBeat(u, v) ||
    // Protect the market tangent and the inside of the four-metre turn.
    (x >= -211 && u <= -218 && Math.abs(z) <= 3) ||
    (u > -218 && u < -211 && z >= -4 && z <= 3 && Math.hypot(u + 218, z + 4) <= 7) ||
    (u >= -215.1 && u <= -214 && v >= -68 && v <= -49.9) ||
    (u >= -237 && u <= -219 && v >= -5.5 && v <= 4.1) ||
    (Math.abs(u + 214) < 2.8 && v >= -18 && z <= 2.4) ||
    (Math.abs(u + 202.5) < 2.8 && v >= -18 && v < 0) ||
    (Math.abs(u + 220.8) < 4.8 && v >= -62.7 && v <= -50.6) ||
    (u >= -235 && u <= -197 && Math.abs(v) < 2.75) ||
    (u >= -235 && u <= -214 && Math.abs(v - 16.4) < 2.75) ||
    (Math.abs(u + 221.1) < 2.75 && v > 0 && v < 16.4)
  );
}

export const receivingPosts = [
  [dx - 217.25, dz - 7.15, 0.91],
  [dx - 205.75, dz - 14.5, 1.24],
] as const;

const iron = 0x2b2e32,
  black = 0x18191d,
  bronze = 0xb78b4c;
const granite = 0x726d66,
  coping = 0xb8a489,
  timber = 0x553928;
const stone = [0x918673, 0x877f72, 0x9e8f79, 0x857b6d, 0x978b7a, 0x83796f];
const slates = [0x39465a, 0x445162, 0x3d4a5d, 0x414e61];
const halfTurn = Math.PI,
  quarterTurn = halfTurn / 2;

// All measurements are world metres. Each range has its own level plinth
// and roof, down to the cell yard below the crest of the north road.
export function riversidePrison(ctx: FrontierContext) {
  const { heightAt: ground, solids } = ctx.terrain;
  const random = dice(26671);
  const pick = (palette: number[]) => palette[Math.floor(random() * palette.length)];
  const material = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
  const uv = positionWorld.xz.add(positionWorld.y.mul(0.47));
  const fleck = paint.sample(uv.mul(0.73)).g;
  const wash = paint.sample(uv.mul(0.095)).r;
  // Drained lime and iron stain vertically under the gallery. World-space
  // coordinates keep the weathering continuous over separate wall courses.
  const near = smoothstep(12, 48, cameraPosition.distance(positionWorld)).oneMinus();
  const runoff = paint.sample(vec2(positionWorld.x.add(positionWorld.z).mul(0.34), positionWorld.y.mul(0.063))).r;
  const pores = paint.sample(uv.mul(2.76)).g;
  const wet = smoothstep(0.54, 0.92, runoff.mul(0.73).add(wash.mul(0.36)));
  material.colorNode = vec3(fleck.mul(0.69).add(wash.mul(0.45), 0.39))
    .mul(pores.sub(0.5).mul(0.52, near).add(1))
    .mul(vec3(1).sub(vec3(0.32, 0.27, 0.19).mul(wet, near)));
  material.positionNode = positionLocal.mul(standing);
  // Keep the gallery and gate intact outside the narrow sightline to the traveller.
  // A shared screen-space edge keeps overlapping roof courses from filling the opening.
  const traveller = uniform(ctx.commander.position).add(vec3(0, 1.15, 0));
  const view = cameraPosition.sub(traveller);
  const offset = positionWorld.sub(traveller);
  const t = offset.dot(view).div(view.dot(view).max(0.01));
  const width = offset.sub(view.mul(t)).length();
  const grain = screenCoordinate.x.mul(0.754878).add(screenCoordinate.y.mul(0.56984)).fract();
  material.maskNode = Fn((builder) => {
    if ('isShadowPassMaterial' in builder.material && builder.material.isShadowPassMaterial)
      return bool(true);
    return t
      .lessThanEqual(0)
      .or(t.greaterThanEqual(1))
      .or(offset.y.lessThan(1.45))
      .or(view.y.lessThan(4))
      .or(width.greaterThan(grain.mul(0.92).add(0.97)));
  })();

  let c = new Carving();
  function finish(name: string, shadows = true) {
    const mesh = c.mesh(material);
    mesh.name = name;
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    ctx.scene.add(mesh);
    c = new Carving();
  }

  function foundation(x: number, z: number, w: number, d: number, top: number) {
    const h = top - ground(x, z);
    c.section([x, top, z, Math.hypot(w, d) / 2]);
    // The four outside faces are continuous. Crossing an internal block seam
    // must never open a narrow path through a locked holding room.
    for (const s of [-1, 1]) {
      const a = x + s * (w / 2 - 0.09),
        b = z + s * (d / 2 - 0.09);
      solids?.add('stone', a, z - d / 2, 0.11, h, a, z + d / 2);
      solids?.add('stone', x - w / 2, b, 0.11, h, x + w / 2, b);
    }
    solids?.cover(x, z, w / 2 + 0.2, d / 2 + 0.2, top);
  }

  // Use one backed course per face, then stagger joints in low relief. Darken
  // the first metre from grade and the underside of the weathering course.
  function masonry(width: number, height: number, low = -1.2) {
    const n = Math.ceil((height - low) / 0.38);
    for (let row = 0; row < n; row++) {
      const y = low + ((height - low) * row) / n;
      const end = y + (height - low) / n - 0.019;
      let a = -width / 2;
      const base = 0.5 + 0.5 * Math.min(1, Math.max(0, y + 0.27));
      while (a < width / 2) {
        let b = a + (a === -width / 2 && row % 2 ? 0.41 : 0.73 + random() * 0.48);
        if (b + 0.26 > width / 2) b = width / 2;
        const z = 0.01 + random() * 0.011;
        c.shadedQuad(
          pick(stone),
          [a, y, z],
          [b - 0.013, y, z],
          [b - 0.013, end, z],
          [a, end, z],
          base * 0.89,
          base * 0.89,
          base * (row + 1 === n ? 0.57 : 1.02),
          base * (row + 1 === n ? 0.57 : 1.02),
        );
        a = b;
      }
    }
  }

  function grille(u: number, y: number, lit: boolean) {
    // The reveals conceal the back and edges of the recess. Use the same
    // face for the warm interior, with a falloff below the stone lintel.
    c.shadedQuad(
      lit ? 0x995323 : black,
      [u - 0.385, y - 0.585, 0.064],
      [u + 0.385, y - 0.585, 0.064],
      [u + 0.385, y + 0.585, 0.064],
      [u - 0.385, y + 0.585, 0.064],
      1,
      0.86,
      0.27,
      0.33,
    );
    for (const side of [-1, 1]) {
      // The jamb ends sit inside the lintel and sill. Its back is
      // embedded in the wall. Keep the three visible faces only.
      const left = u + side * 0.41 - 0.07,
        right = left + 0.14;
      const jamb = (a: number, b: number, d: number, e: number) =>
        c.face(granite, [a, y - 0.605, b], [d, y - 0.605, e], [d, y + 0.605, e], [a, y + 0.605, b]);
      jamb(left, -0.014, left, 0.156);
      jamb(left, 0.156, right, 0.156);
      jamb(right, 0.156, right, -0.014);
      c.block(side < 0 ? coping : 0x988770, u, y + side * 0.64, 0.073, 1.03, 0.15, 0.26);
    }
    // Two outer facets catch grazing light. The rear facets are buried
    // in the aperture and the ends seat inside the sill and lintel.
    for (let i = -1; i <= 1; i++) {
      const x = u + i * 0.18;
      for (const side of [-1, 1]) {
        const a = x + side * 0.027;
        c.face(
          0x484542,
          [a, y - 0.57, 0.065],
          [x, y - 0.57, 0.139],
          [x, y + 0.57, 0.139],
          [a, y + 0.57, 0.065],
        );
      }
    }
    c.block(iron, u, y - 0.11, 0.14, 0.72, 0.053, 0.05);
  }

  // Locked double leaf under an arch of individually cut voussoirs.
  function lock(x: number, z: number, yaw = 0) {
    c.at([x, ground(x, z), z], yaw);
    c.block(black, 0, 1.01, 0.048, 2.18, 2.52, 0.08);
    const arc = (i: number, radius: number, depth: number): Point => {
      const a = (i * halfTurn) / 13;
      return [radius * Math.cos(a), 2.24 + radius * Math.sin(a), depth];
    };
    for (let i = 0; i < 13; i++) {
      const face = i === 6 ? 0.38 : 0.29;
      const a = arc(i, 1.04, face),
        b = arc(i + 1, 1.04, face);
      c.face(black, [0, 2.2, 0.09], arc(i, 1.09, 0.09), arc(i + 1, 1.09, 0.09));
      c.face(i === 6 ? 0xd8ba8a : pick(stone), a, arc(i, 1.46, face), arc(i + 1, 1.46, face), b);
      c.face(0x4d443a, a, b, arc(i + 1, 1.04, 0), arc(i, 1.04, 0));
      c.face(
        granite,
        arc(i, 1.46, face),
        arc(i, 1.46, 0),
        arc(i + 1, 1.46, 0),
        arc(i + 1, 1.46, face),
      );
    }
    for (let i = -5; i <= 5; i++)
      c.block(iron, i * 0.18, 2.48, 0.143, 0.062, 0.52 + Math.sqrt(1 - (i * 0.18) ** 2), 0.07);
    for (const s of [-1, 1]) {
      for (let j = 0; j < 7; j++) {
        c.block(pick(stone), s * 1.25, j * 0.35 - 0.04, 0.12, 0.42, 0.34, 0.34);
        c.block(j % 2 ? timber : 0x4a3023, s * (j + 0.55) * 0.145, 1, 0.109, 0.14, 2.46, 0.087);
      }
      c.block(coping, s * 1.25, 2.21, 0.16, 0.54, 0.16, 0.43);
      for (const y of [0.27, 0.91, 1.99]) {
        c.block(iron, s * 0.52, y, 0.18, 1.02, 0.115, 0.073);
        for (const j of [0.16, 0.84]) c.block(0x897960, s * j, y, 0.22, 0.049, 0.05, 0.027);
      }
      c.block(black, s * 0.5, 1.53, 0.16, 0.62, 0.49, 0.054);
      for (let i = -1; i <= 1; i++)
        c.block(0x6a6252, s * 0.5 + i * 0.16, 1.53, 0.193, 0.041, 0.52, 0.044);
    }
    c.block(0x494746, 0, 0.95, 0.26, 1.27, 0.09, 0.092);
    c.block(bronze, 0, 0.87, 0.32, 0.177, 0.21, 0.09);
    c.block(black, 0, 0.88, 0.37, 0.04, 0.07, 0.017);
  }

  function roof(w: number, d: number, y: number, rise: number) {
    const a = w / 2 + 0.3,
      b = d / 2 + 0.3,
      ridge = Math.max(0, a - b);
    const edge = (s: number, t: number, f: number): Point => [
      s * (a + (ridge - a) * f),
      y + rise * f,
      t * b * (1 - f),
    ];
    const tiers = Math.ceil(rise / 0.18);
    for (const s of [-1, 1]) {
      c.block(timber, 0, y - 0.05, s * b, a * 2, 0.13, 0.14);
      c.block(timber, s * a, y - 0.05, 0, 0.14, 0.13, b * 2);
      for (let row = 0; row < tiers; row++) {
        const lo = row / tiers,
          hi = (row + 1) / tiers;
        c.shadedQuad(
          pick(slates),
          edge(-1, s, lo),
          edge(1, s, lo),
          edge(1, s, hi),
          edge(-1, s, hi),
          1.24,
          1.24,
          0.78,
          0.78,
        );
        c.shadedQuad(
          pick(slates),
          edge(s, -1, lo),
          edge(s, 1, lo),
          edge(s, 1, hi),
          edge(s, -1, hi),
          1.18,
          1.18,
          0.74,
          0.74,
        );
      }
      for (const t of [-1, 1]) c.beam(0x666568, edge(s, t, 0), edge(s, t, 1), 0.095, 0.13);
    }
    c.block(0x5a5c62, 0, y + rise, 0, ridge * 2 + 0.16, 0.15, 0.19);
  }

  function range(x0: number, x1: number, z0: number, z1: number, stories: number, door: number) {
    const x = (x0 + x1) / 2,
      z = (z0 + z1) / 2,
      w = x1 - x0,
      d = z1 - z0;
    const y = ground(x, z),
      h = 1.08 + stories * 2.7,
      rise = 1.3 + d * 0.16;
    foundation(x, z, w, d, y + h + rise);
    c.at([x, y, z]);
    c.block(0x5c5349, 0, h / 2 - 0.77, 0, w, h + 1.54, d);
    c.block(0x504538, 0, h - 0.04, 0, w + 0.46, 0.22, d + 0.46);
    c.block(coping, 0, h - 0.22, 0, w + 0.24, 0.16, d + 0.24);
    c.block(granite, 0, 0.4, 0, w + 0.16, 0.21, d + 0.16);
    c.block(0x68594a, 0, 3.68, 0, w + 0.16, 0.19, d + 0.16);
    roof(w, d, h + 0.11, rise);
    for (const s of [-1, 1]) {
      c.block(granite, s * (w / 2 - 0.35), h + 0.55, 0, 0.61, 2.95, 0.85);
      c.block(coping, s * (w / 2 - 0.35), h + 2.04, 0, 0.78, 0.19, 1.03);
      for (const t of [-1, 1])
        c.block(iron, s * (w / 2 - 0.35), h + 2.32, t * 0.2, 0.19, 0.44, 0.21);
    }
    for (const [u, v, length, yaw] of [
      [x, z1, w, 0],
      [x, z0, w, halfTurn],
      [x1, z, d, -quarterTurn],
      [x0, z, d, quarterTurn],
    ]) {
      c.at([u, y, v], yaw);
      masonry(length, h);
      // Wash poles fold out above the ground-floor bars. Keep the lowest
      // sheet above a mounted rider and clip the rack with its own range.
      if (
        (z0 === dz - 68 && (yaw === halfTurn || yaw === -quarterTurn)) ||
        (z0 === dz - 36.12 && yaw === quarterTurn) ||
        (z0 === dz - 21.15 && yaw === halfTurn && stories === 3)
      ) {
        const rack = Math.min(length - 1.1, 6.7);
        const shift = z0 === dz - 21.15 ? 1.3 : 0; // clear the covered bridge
        for (const side of [-1, 1]) {
          const r = shift + (side * rack) / 2;
          c.block(timber, r, 5.09, 0.61, 0.106, 0.12, 1.34);
          c.beam(timber, [r, 4.17, 0.05], [r, 5.07, 1.15], 0.085);
          c.block(iron, r, 5.1, 1.13, 0.129, 0.154, 0.12);
        }
        c.block(0x705234, shift, 5.07, 1.13, rack, 0.041, 0.042);
        const n = Math.floor(rack / 1.2);
        for (let i = 0; i < n; i++) {
          const start = shift + rack * ((i + 0.05) / n - 0.5);
          const linen = [0xbba785, 0x687778, 0xd3c3a4, 0x987153, 0xb2ae98][i];
          const drop = 1.36 + (i % 3) * 0.165;
          const fold = (k: number, h: number): Point => [
            start + (rack * 0.84 * k) / (5 * n),
            5.09 - h * drop,
            1.13 + h * (0.09 + 0.069 * Math.cos(3 * k + i)),
          ];
          for (let k = 0; k < 5; k++) {
            const light = k % 2 ? 0.68 : 1.17;
            c.shadedQuad(
              linen,
              fold(k, 0),
              fold(k + 1, 0),
              fold(k + 1, 0.85),
              fold(k, 0.85),
              0.71,
              0.9,
              light,
              0.8,
            );
            c.face(0x66342a, fold(k, 0.85), fold(k + 1, 0.85), fold(k + 1, 0.91), fold(k, 0.91));
            c.face(linen, fold(k, 0.91), fold(k + 1, 0.91), fold(k + 1, 1), fold(k, 1));
          }
        }
      }
      // Rainwater leader and straps on the weather face. The shoe feeds
      // the stone channel alongside the patrol route.
      if (yaw === halfTurn || (z0 <= dz - 46 && yaw === -quarterTurn)) {
        const edge = length / 2 - 0.28;
        c.block(iron, edge, h / 2 - 0.16, 0.193, 0.138, h + 0.19, 0.14);
        c.block(iron, 0, h - 0.31, 0.17, length, 0.18, 0.23);
        for (const height of [0.67, 3.68, h - 0.49])
          c.block(0x77604c, edge, height, 0.165, 0.211, 0.095, 0.244);
      }
      const bays = Math.max(1, Math.floor(length / 1.69));
      for (let i = 0; i < bays; i++) {
        const offset = length * ((i + 0.5) / bays - 0.5);
        for (let j = 0; j < stories; j++) {
          if (!yaw && Math.abs(x + offset - door) < 1.93 && !j) continue;
          grille(offset, 2.14 + j * 2.65, (i + 3 * j + stories) % 5 === 1);
        }
      }
      for (const s of [-1, 1]) {
        for (let j = 0; j < h / 0.47 - 1; j++)
          c.block(
            j % 3 ? 0x9c907d : coping,
            s * (length / 2 - 0.17),
            0.24 + j * 0.47,
            0.041,
            0.38 + (j % 2) * 0.16,
            0.45,
            0.16,
          );
      }
    }
    lock(door, z1);
    solids?.add('stone', door - 1.44, z1 + 0.12, 0.16, 3.8, door + 1.44, z1 + 0.12);
  }

  // The forked red cloth and paired keys repeat on both courts, including
  // their street-facing returns. The east side is legible before the turn.
  function colours(y: number) {
    c.block(timber, 0, y + 1.19, 0.29, 1.35, 0.068, 0.08);
    for (const s of [-1, 1]) c.block(bronze, s * 0.68, y + 1.19, 0.29, 0.087, 0.111, 0.11);
    for (let i = 0; i < 10; i++) {
      const p = (n: number, top: boolean): Point => {
        const u = n / 10 - 0.5;
        return [u, y + (top ? 1.18 : -0.6 - Math.abs(u)), 0.31 + 0.032 * Math.sin(n * 1.35)];
      };
      c.shadedQuad(
        i === 0 || i === 9 ? 0xe5b866 : 0x992d27,
        p(i, false),
        p(i + 1, false),
        p(i + 1, true),
        p(i, true),
        0.64,
        0.69,
        1,
        1,
      );
    }
    for (const s of [-1, 1]) {
      c.beam(0xe5b866, [s * 0.22, y + 0.43, 0.36], [-s * 0.28, y - 0.36, 0.36], 0.055, 0.026);
      c.block(0xe5b866, -s * 0.21, y - 0.3, 0.36, 0.14, 0.055, 0.031);
      for (let i = 0; i < 8; i++) {
        const point = (a: number): Point => [
          s * 0.219 + 0.11 * Math.cos((a * halfTurn) / 4),
          y + 0.54 + 0.11 * Math.sin((a * halfTurn) / 4),
          0.36,
        ];
        c.beam(0xe5b866, point(i), point(i + 1), 0.047, 0.03);
      }
    }
  }

  function lantern(x: number, y: number) {
    c.block(iron, x, y + 0.33, 0.22, 0.079, 0.11, 0.54);
    c.lathe(
      0xffba64,
      x,
      0.41,
      [
        [y - 0.2, 0.1],
        [y + 0.11, 0.14],
        [y + 0.165, 0.12],
      ],
      8,
    );
    c.lathe(
      iron,
      x,
      0.41,
      [
        [y + 0.154, 0.19],
        [y + 0.29, 0.047],
        [y + 0.37, 0.035],
      ],
      8,
    );
    for (const s of [-1, 1]) {
      c.block(iron, x, y + s * 0.18 - 0.02, 0.41, 0.31, 0.058, 0.31);
      c.block(iron, x + s * 0.111, y - 0.02, 0.53, 0.024, 0.38, 0.023);
    }
  }

  function watchtower(
    x: number,
    z: number,
    size: number,
    height: number,
    roofed: boolean,
    archFace = -1,
  ) {
    const y = ground(x, z),
      r = size / 2;
    foundation(x, z, size, size, y + height + (roofed ? 3.97 : 1.2));
    c.at([x, y, z]);
    c.block(0x554e48, 0, height / 2 - 0.62, 0, size, height + 1.24, size);
    c.block(0x776e62, 0, 0.29, 0, size + 0.18, 0.65, size + 0.18);
    c.block(coping, 0, 0.64, 0, size + 0.24, 0.12, size + 0.24);
    c.block(0x77695a, 0, height - 0.16, 0, size + 0.25, 0.21, size + 0.25);
    c.block(coping, 0, height + 0.02, 0, size + 0.53, 0.19, size + 0.53);
    for (let side = 0; side < 4; side++) {
      const a = side * quarterTurn;
      c.at([x - r * Math.sin(a), y, z + r * Math.cos(a)], a);
      masonry(size, height, -0.61);
      for (const s of [-1, 1]) {
        c.block(0x897a66, s * (r - 0.17), height / 2, 0, 0.32, height, 0.17);
        c.block(granite, s * r * 0.63, height - 0.29, 0.12, 0.18, 0.46, 0.19);
      }
      if (roofed) {
        c.block(granite, 0, height + 0.41, 0.12, size + 0.22, 0.66, 0.22);
        c.block(coping, 0, height + 0.76, 0.12, size + 0.36, 0.13, 0.29);
        c.block(timber, r + 0.1, height + 1.22, 0.1, 0.17, 2.25, 0.17);
        for (const s of [-1, 1])
          c.beam(
            timber,
            [s * (r + 0.1), height + 1.71, 0.1],
            [s * (r - 0.52), height + 2.25, 0.1],
            0.14,
            0.17,
          );
      } else {
        c.block(granite, 0, height + 0.31, 0.087, size + 0.19, 0.44, 0.25);
        for (const u of [-0.83, 0, 0.83]) {
          c.block(granite, u, height + 0.8, 0.09, 0.48, 0.58, 0.28);
          c.block(coping, u, height + 1.1, 0.09, 0.54, 0.11, 0.37);
        }
      }
      // Keep the vault bearing clear of banners, windows and their projecting sills.
      if (side !== archFace) {
        if (side === 0 || side === 1) colours(height - 1.8);
        else grille(0, height - 1.56, false);
      }
      if (!side) lantern(0, 2.41);
      else if (height > 5.2) c.block(black, 0, 1.91, 0.04, 0.16, 0.77, 0.061);
    }
    if (roofed) {
      c.at([x, y, z]);
      roof(size + 0.44, size + 0.44, height + 2.31, 1.51);
      c.lathe(
        bronze,
        0,
        0,
        [
          [height + 3.72, 0.118],
          [height + 4.18, 0.025],
        ],
        8,
      );
    }
  }

  function wall(x0: number, z0: number, x1: number, z1: number, height: number) {
    const length = Math.hypot(x1 - x0, z1 - z0),
      a = Math.atan2(z1 - z0, x1 - x0);
    const count = Math.ceil(length / 4.2);
    const dx = (x1 - x0) / count,
      dz = (z1 - z0) / count,
      w = length / count;
    solids?.add('stone', x0, z0, 0.34, height + 0.64, x1, z1);
    for (let i = 0; i < count; i++) {
      const x = x0 + (i + 0.5) * dx,
        z = z0 + (i + 0.5) * dz,
        y = ground(x, z);
      c.section([x, y + height + 0.61, z, w / 2]);
      c.at([x, y, z], a);
      c.block(0x605950, 0, height / 2 - 0.49, 0, w, height + 0.98, 0.56);
      c.block(coping, 0, height, 0, w + 0.021, 0.16, 0.77);
      c.block(granite, w / 2, height / 2 - 0.21, 0, 0.44, height + 0.6, 0.82);
      c.block(coping, w / 2, height + 0.16, 0, 0.56, 0.14, 0.91);
      for (let j = 0; j < Math.floor(w / 0.27); j++) {
        const u = -w / 2 + 0.15 + j * 0.27;
        c.block(iron, u, height + 0.29, 0, 0.045, 0.55, 0.05);
        c.lathe(
          iron,
          u,
          0,
          [
            [height + 0.45, 0.073],
            [height + 0.67, 0.004],
          ],
          4,
        );
      }
      c.block(iron, 0, height + 0.38, 0, w, 0.061, 0.067);
      for (const s of [-1, 1]) {
        c.at(
          [x - 0.28 * s * Math.sin(a), y, z + 0.28 * s * Math.cos(a)],
          a + (s < 0 ? halfTurn : 0),
        );
        masonry(w, height, -0.8);
      }
      solids?.cover(x, z, w / 2, 0.39, y + height + 0.6, -a);
    }
  }

  // The leaves fold back against the reveals. Below the hinges, the full
  // entrance width is usable in both directions without a scripted open.
  function leaf(x: number, z: number, s: number) {
    const yaw = -quarterTurn;
    const y = ground(x, z);
    c.section([x, y + 3.54, z - 1.23, 1.31]);
    c.at([x, y, z], yaw);
    c.block(timber, 1.25, 0.56, 0, 2.5, 0.91, 0.11);
    for (let i = 0; i < 15; i++) {
      const u = (i * 2.5) / 14,
        h = 3.03 + 0.13 * u;
      c.block(iron, u, h / 2, 0, i === 0 || i === 14 ? 0.127 : 0.057, h, 0.12);
      c.lathe(
        iron,
        u,
        0,
        [
          [h - 0.08, 0.086],
          [h + 0.2, 0.008],
        ],
        4,
      );
      for (const v of [0.32, 0.92, 2.67]) c.block(bronze, u, v, -s * 0.1, 0.058, 0.063, 0.043);
    }
    for (const v of [0.32, 0.92, 2.67]) c.block(iron, 1.25, v, 0, 2.59, 0.12, 0.18);
    c.beam(iron, [0, 0.97, 0], [2.5, 2.65, 0], 0.082, 0.13);
    solids?.add('stone', x, z, 0.11, 3.52, x, z - 2.5);
  }

  // Enclosed high-level passages keep civilian traffic on the same streets.
  function gallery(x0: number, z0: number, x1: number, z1: number) {
    const x = (x0 + x1) / 2,
      z = (z0 + z1) / 2;
    const a = Math.atan2(z1 - z0, x1 - x0),
      length = Math.hypot(x1 - x0, z1 - z0);
    const y = Math.max(ground(x0, z0), ground(x1, z1)) + 4.9;
    c.section([x, y + 3.19, z, length / 2]);
    c.at([x, y, z], a);
    c.block(0x574335, 0, 0, 0, length, 0.38, 2.08);
    c.block(granite, 0, 0.58, 0, length, 0.79, 1.89);
    c.block(timber, 0, 2.21, 0, length, 0.22, 2.07);
    roof(length, 1.97, 2.3, 0.82);
    const n = Math.ceil(length / 1.8);
    for (let i = 0; i < n; i++) {
      const u = -length / 2 + (i * length) / n;
      c.block(timber, u, -0.13, 0, 0.22, 0.37, 2.41);
      for (const s of [-1, 1]) {
        c.block(timber, u, 1.49, s * 0.94, 0.17, 1.64, 0.17);
        c.beam(timber, [u, 0.88, s * 0.94], [u + length / n, 2.16, s * 0.94], 0.097, 0.12);
        for (let j = 1; j < 8; j++)
          c.block(iron, u + (j * length) / n / 8, 1.56, s * 0.84, 0.042, 1.25, 0.058);
      }
    }
    solids?.cover(x, z, length / 2, 1.22, y + 3.19, -a);
  }

  // Flagstones follow the terrain at every corner. Darkened wheel lines continue through the threshold.
  function court(x: number, z: number, width: number, length: number) {
    c.at([0, 0, 0]);
    const n = Math.ceil(length / 0.43);
    for (let i = 0; i < n; i++) {
      let u = -width / 2;
      const a = z - (i * length) / n,
        b = a - length / n;
      while (u < width / 2) {
        let v = u + 0.43 + random() * 0.36;
        if (v > width / 2 - 0.17) v = width / 2;
        const p = (dx: number, dz: number): Point => [x + dx, ground(x + dx, dz) + 0.032, dz];
        const colour = pick([0x977d60, 0x8f775d, 0x967f68, 0xa89071, 0x8d7a69]);
        const track = (t: number) => (Math.abs(Math.abs(t) - 0.65) < 0.29 ? 0.71 : 1.04);
        c.shadedQuad(
          colour,
          p(u, a),
          p(v - 0.014, a),
          p(v - 0.014, b + 0.014),
          p(u, b + 0.014),
          track(u),
          track(v),
          track(v),
          track(u),
        );
        u = v;
      }
    }
    for (const s of [-1, 1]) {
      for (let j = 0; j < n; j++) {
        const u = x + s * (width / 2 + 0.094),
          v = z - ((j + 0.5) * length) / n;
        c.block(pick(stone), u, ground(u, v) - 0.047, v, 0.176, 0.21, length / n - 0.02);
      }
    }
  }
  // The approach climbs past the sawyers. Pale compressed gravel gives
  // way to hard setts at the gates. A dark shoulder holds the runoff and
  // the two worn troughs match the 1.30 m track of both carriages.
  function road(
    x: number,
    z: number,
    length: number,
    direction: 'north' | 'east' | 'intake' = 'north',
  ) {
    c.at([0, 0, 0]);
    const n = Math.ceil(length / 1.1);
    const cuts = [-2.68, -1.78, -0.91, -0.65, -0.47, 0, 0.47, 0.65, 0.91, 1.78, 2.68];
    const shade = [0.28, 0.82, 1.08, 0.49, 0.94, 1.07, 0.94, 0.53, 1.08, 0.84, 0.28];
    const wear = dice(Math.floor(1713 * x + 137 * z));
    // Lay all ten strips on the same sweep as the wagon. Shared points
    // leave no break between the market, the stone turn and the causeway.
    function course(i: number) {
      const t = (i * length) / n;
      const a =
        direction === 'intake'
          ? intakeRoad(x + t)
          : direction === 'east'
            ? { x: x + t, z, yaw: Math.PI / 2 }
            : { x, z: z - t, yaw: Math.PI };
      const sin = Math.sin(a.yaw),
        cos = Math.cos(a.yaw);
      const point = (d: number, offset: number, h: number): Point => {
        const u = a.x - cos * d + sin * offset,
          v = a.z + sin * d + cos * offset;
        return [u, ground(u, v) + h, v];
      };
      const surface = direction === 'north' ? 0.026 : direction === 'east' ? 0.023 : 0.018;
      const variation = 0.93 + wear() * 0.14;
      const row = cuts.map((cut, j) => {
        const edge = Math.abs(cut) > 2,
          verge = Math.abs(cut) > 1;
        const tangle = (wear() - 0.5) * (edge ? 1.02 : verge ? 0.57 : 0.062);
        // Tuck the outermost vertices below grade. Different shoulders
        // disappear into the grass at different points along the route.
        const h = edge ? -0.018 - wear() * 0.05 : surface;
        const vertex = point(cut + tangle, verge ? (wear() - 0.5) * 0.62 : 0, h);
        const tint = variation * shade[j] * (0.85 + wear() * 0.3);
        return { vertex, tint };
      });
      if (direction === 'intake' && i > 0 && i < n) {
        const d = (wear() < 0.5 ? -1 : 1) * (1.18 + wear() * 0.49),
          r = 0.026 + wear() * 0.08;
        c.shadedQuad(
          wear() < 0.5 ? 0x694831 : 0xd1ad7e,
          point(d - r, 0, 0.031),
          point(d, -r * 0.8, 0.031),
          point(d + r, r * 0.21, 0.031),
          point(d, r * 0.6, 0.031),
          0.75,
          1.17,
          1,
          0.79,
        );
      }
      return row;
    }
    let prev = course(0);
    for (let i = 1; i <= n; i++) {
      const next = course(i);
      for (let j = 0; j < cuts.length - 1; j++) {
        const a = prev[j],
          b = prev[j + 1],
          d = next[j],
          e = next[j + 1];
        c.shadedQuad(
          0x9f845f,
          a.vertex,
          b.vertex,
          e.vertex,
          d.vertex,
          a.tint,
          b.tint,
          e.tint,
          d.tint,
        );
      }
      prev = next;
    }
  }
  // Facing the public weigh lane, the clerk can reach the return slot
  // without going through the secure gate. Leave the whole pavement clear.
  function records(x: number, z: number) {
    const y = ground(x, z);
    foundation(x, z, 5.8, 4.8, y + 5.78);
    c.at([x, y, z]);
    c.block(0x5c5349, 0, 1.4, 0, 5.8, 5.1, 4.8);
    roof(5.8, 4.8, 3.98, 1.7);
    for (const [u, v, length, yaw] of [
      [x, z + 2.4, 5.8, 0],
      [x, z - 2.4, 5.8, halfTurn],
      [x + 2.9, z, 4.8, -quarterTurn],
      [x - 2.9, z, 4.8, quarterTurn],
    ]) {
      c.at([u, y, v], yaw);
      masonry(length, 3.94);
      if (yaw) grille(0, 1.95, false);
    }
    lock(x - 1.21, z + 2.4);
    c.at([x + 1.35, y, z + 2.4]);
    grille(0, 1.81, true);
    c.block(timber, 0, 1.01, 0.38, 2.14, 0.11, 0.72);
    c.block(0x433526, 0, 2.87, 0.46, 2.33, 0.14, 0.94);
    for (const s of [-1, 1]) {
      c.beam(timber, [s * 0.86, 0.42, 0.06], [s * 0.86, 0.98, 0.61], 0.093);
      c.beam(timber, [s * 0.92, 2.1, 0.06], [s * 0.92, 2.86, 0.85], 0.11);
    }
    for (let i = 0; i < 3; i++) {
      c.block(i === 1 ? 0x544437 : 0x76291b, -0.61, 1.11 + i * 0.104, 0.43, 0.46, 0.099, 0.32);
      c.block(0xd3b789, -0.61, 1.11 + i * 0.104, 0.45, 0.44, 0.076, 0.303);
    }
    c.block(bronze, 0.72, 1.16, 0.42, 0.12, 0.2, 0.12);
    c.block(iron, 0.72, 1.09, 0.42, 0.19, 0.05, 0.19);
    solids?.add('stone', x - 2.5, z + 2.66, 0.2, 2.5, x + 2.5, z + 2.66);
    solids?.add('stone', x + 0.28, z + 3, 0.14, 1.08, x + 2.42, z + 3);
  }
  // Beyond the last houses, orders pass over the road between two booths.
  // Match the crossed keys above receiving so it reads in both directions.
  function toll(x: number, z: number) {
    const top = Math.max(ground(x - 4, z), ground(x + 4, z)) + 4.2;
    c.section([x, top + 1.95, z, 4.8]);
    c.at([x, top, z]);
    c.block(timber, 0, 0, 0, 9.3, 0.36, 1.72);
    roof(9.4, 1.7, 1.28, 0.74);
    for (const side of [-1, 1]) {
      const u = x + side * 4;
      const y = ground(u, z);
      const h = top - y;
      foundation(u, z, 1.48, 2.44, top);
      c.at([u, y, z]);
      c.block(granite, 0, h / 2 - 0.36, 0, 1.48, h + 0.72, 2.44);
      c.block(coping, 0, h - 0.18, 0, 1.74, 0.33, 2.74);
      c.block(0x635847, 0, 0.18, 0, 1.65, 0.82, 2.59);
      for (const f of [-1, 1]) {
        c.at([u, y, z + f * 1.22], f > 0 ? 0 : halfTurn);
        masonry(1.46, h - 0.35, 0);
        grille(0, 1.91, side === f);
      }
      c.section([x, top + 1.95, z, 4.8]);
      c.at([x, top, z]);
      c.block(timber, 0, 1.22, side * 0.79, 9.35, 0.22, 0.17);
      c.block(0x774d38, 0, 0.46, side * 0.79, 9.21, 0.59, 0.15);
      for (let i = -3; i <= 3; i++) {
        c.block(timber, i * 1.46, 0.68, side * 0.79, 0.16, 1.31, 0.17);
        if (i < 3)
          c.beam(timber, [i * 1.46, 0.38, side * 0.84], [(i + 1) * 1.46, 1.19, side * 0.84], 0.09);
      }
      c.beam(0x654631, [side * 3.34, -1.08, 0], [side * 2.19, -0.12, 0], 0.21, 0.28);
      // Hang below the slate overhang, outboard of the mounted lane.
      c.at([u, top, z + side * 1.22], side > 0 ? 0 : halfTurn);
      for (const s of [-1, 1]) c.block(timber, s * 0.52, 1.03, -0.03, 0.1, 0.1, 0.74);
      colours(-0.16);
    }
    solids?.cover(x, z, 5, 1.33, top + 2.1);
  }
  // Compacted cinders along the walls, lighter crushed stone on the two
  // handcart crossings. Sink the irregular outer lips back through grade.
  function patrol() {
    const wear = dice(8170);
    c.at([0, 0, 0]);
    // Flush gutter stones alongside the east exercise wall, with
    // paired iron drain covers where water leaves the ranges.
    for (let i = 0; i < 30; i++) {
      const x = dx - 214.52,
        z = dz - 67.9 + i * 0.595;
      const pt = (a: number, b: number, h: number): Point => [
        x + a,
        ground(x + a, z + b) + h,
        z + b,
      ];
      c.shadedQuad(
        granite,
        pt(-0.42, 0, 0.024),
        pt(0, 0, 0.014),
        pt(0, 0.58, 0.014),
        pt(-0.42, 0.58, 0.024),
        1,
        0.38,
      );
      c.shadedQuad(
        0x92887c,
        pt(0, 0, 0.014),
        pt(0.3, 0, 0.027),
        pt(0.3, 0.58, 0.027),
        pt(0, 0.58, 0.014),
        0.46,
        1,
      );
      if (i === 1 || i === 27)
        for (let k = 0; k < 6; k++) {
          const t = k * 0.096;
          c.face(
            iron,
            pt(-0.33, t, 0.036),
            pt(0.25, t, 0.036),
            pt(0.25, t + 0.058, 0.036),
            pt(-0.33, t + 0.058, 0.036),
          );
        }
    }
    for (const [lane, route] of beats.entries()) {
      let prev: Point[] | undefined;
      for (let i = 1; i < route.length; i++) {
        const [x, z] = route[i - 1],
          a = route[i][0] - x,
          b = route[i][1] - z;
        const len = Math.hypot(a, b),
          count = Math.ceil(len / 1.17);
        for (let j = prev ? 1 : 0; j <= count; j++) {
          const t = j / count;
          // Bisect a bend so the inside of a tight turn does not fold back.
          let east = a / len,
            south = b / len;
          if (j === count && i + 1 < route.length) {
            const ex = route[i + 1][0] - route[i][0],
              sz = route[i + 1][1] - route[i][1];
            const next = Math.hypot(ex, sz);
            east += ex / next;
            south += sz / next;
            const scale = Math.hypot(east, south);
            east /= scale;
            south /= scale;
          }
          const scatter = wear() * 0.22 - 0.11;
          const row = [-1.47, -0.83, -0.32, 0.42, 0.85, 1.47].map((d, k): Point => {
            const rim = k === 0 || k === 5;
            const offset =
              d * (lane ? 1.12 : 0.92) + scatter + (rim ? 0.55 : 0.16) * (wear() - 0.5);
            const u = dx + x + a * t + south * offset,
              v = dz + z + b * t - east * offset;
            return [u, ground(u, v) + (rim ? -0.018 : 0.021 + lane * 0.005), v];
          });
          const tones = [0.46, 0.78, 1.15, 1.08, 0.7, 0.41];
          if (prev)
            for (let k = 0; k < 5; k++) {
              const l = tones[k] * (0.91 + wear() * 0.18),
                r = tones[k + 1] * (0.91 + wear() * 0.18);
              c.shadedQuad(
                lane ? 0xa58e70 : 0x917859,
                prev[k],
                row[k],
                row[k + 1],
                prev[k + 1],
                l,
                l,
                r,
                r,
              );
            }
          prev = row;
        }
      }
    }
  }
  c.section(fixed);
  patrol();
  const market = -211;
  road(market, 0, intakeEnd - 9.64 - market, 'intake');
  road(dx - 235, dz + 16.4, 18.7, 'east');
  road(dx - 221.1, dz + 14.05, 13.43);
  // Carry the lower course all the way under the causeway, including
  // the irregular margins where the two wheel tracks cross.
  road(dx - 235, dz, 38, 'east');
  road(dx - 202.5, dz - 1.1, 6.3);
  court(dx - 214, dz - 3.36, 4.7, 13.82);
  court(dx - 202.5, dz - 7.4, 4.51, 10.52);
  court(dx - 220.8, dz - 51.1, 8.54, 11.08);
  routeSurfaces(c, ground);
  finish('Riverside · sett courts', false);

  for (const s of [-1, 1]) {
    watchtower(dx - 214 + s * 3.66, dz - 9.1, 2.04, 5.59, true, s > 0 ? 1 : 3);
    leaf(dx - 214 + s * 2.62, dz - 8.05, s);
    watchtower(dx - 202.5 + s * 3.63, dz - 12.6, 2.2, 4.77, false);
    leaf(dx - 202.5 + s * 2.51, dz - 11.52, s);
  }
  wall(dx - 218.28, dz - 9.64, dx - 218.28, dz - 18.02, 3.8);
  wall(dx - 209.83, dz - 9.34, dx - 207.54, dz - 10.3, 3.25);
  wall(dx - 207.54, dz - 10.3, dx - 206.12, dz - 11.84, 3.25);
  wall(dx - 207.54, dz - 10.3, dx - 207.54, dz - 18.3, 3.68);
  wall(dx - 197.94, dz - 12.64, dx - 197.94, dz - 18.44, 3.38);
  wall(dx - 199.12, dz - 12.61, dx - 197.94, dz - 12.61, 3.38);
  toll(dx - 214, dz + 33);
  records(dx - 224.35, dz - 7.3);
  routeStructures(c, ground);
  finish('Riverside · guarded entrances');

  range(dx - 218.5, dx - 207.54, dz - 21.15, dz - 17.25, 3, dx - 214);
  range(dx - 207.54, dx - 197.56, dz - 21.15, dz - 18, 2, dx - 202.5);
  gallery(dx - 209.24, dz - 20.85, dx - 209.24, dz - 28.31);
  finish('Riverside · remand and receiving');

  range(dx - 212, dx - 205, dz - 36.12, dz - 28.1, 3, dx - 208.5);
  gallery(dx - 210.2, dz - 35.3, dx - 217.72, dz - 46.88);
  range(dx - 227, dx - 215, dz - 51.17, dz - 46, 3, dx - 220.8);
  range(dx - 227, dx - 215, dz - 68, dz - 62, 2, dx - 220.8);
  wall(dx - 226.72, dz - 50.62, dx - 226.72, dz - 62.5, 4.26);
  wall(dx - 215.28, dz - 50.62, dx - 215.28, dz - 62.5, 4.26);
  watchtower(dx - 225.91, dz - 60.86, 2.24, 5.42, false);
  watchtower(dx - 216.11, dz - 52.32, 2.24, 6.23, true);
  finish('Riverside · transfer gallery and northern cell ranges');
}
