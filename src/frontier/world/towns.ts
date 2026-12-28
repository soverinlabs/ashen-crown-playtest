import { district } from '../../sim/intake-road';
import { kitchenWindows, placeKitchen } from './kitchen';
import { clayRelief, freight, tileRolls } from './buildings';
import { loadingBay, yardGate } from './yard';
import { veraFlue, veraWindow } from './vera-buildings';
import { louvres, windowGarden } from './frontage';
import { masonry } from './masonry';
import { quarry } from './quarry';
import { handcart, lunchTable } from './handcart';
import { business } from '../../sim/market';
import { span as seasonSpan } from '../../sim/year';
import {
  Color,
  DoubleSide,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedMesh,
  MeshBasicNodeMaterial,
  MeshLambertNodeMaterial,
  Object3D,
} from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  mix,
  normalWorld,
  positionGeometry,
  positionLocal,
  positionWorld,
  smoothstep,
  uniform,
  vec2,
  vec3,
  vertexColor,
} from 'three/tsl';
import { keeps, mills, THAW } from '../../sim/year';
import type { FrontierContext } from '../types';
import { cartYard, closedFord, deck } from './land';
import { illumination } from './flare';
import { fittings, fixed, movable, standing, type Bound } from './sight';
import { belfry } from './belfry';
import { derelict, type Witness } from './witness';
import { homestead } from './craft';
import { driftwood, flood, lit, wetness } from './weather';
import { courts } from './courts';
import { stair } from './watch';
import { curb } from './well';
import { Carving, clock, dice, paint, type Point, tau, winter } from './paint';

const iron = 0x23212a;
const slate = 0x454949;
const timber = 0x493429;
const oak = 0x79533a;
const lime = 0xb5a48a;
const ashlar = 0x827d72;
const trim = 0xbfae93;
const brass = 0xb79054;
const torch = 0xff832b;

// Clay flashing follows the roof pitch and runs beneath the render.
function bakehouseFlue(c: Carving, seat: (u: number) => number) {
  const x = 2.6,
    z = 1.63,
    top = seat(x) + 1.48;
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const course = (w: number, d: number, y: number, pitched = false) =>
    corners.map(([i, k]): Point => [x + w * i, y + (pitched ? seat(x + w * i) : 0), z + d * k]);
  const join = (h: number, lower: Point[], upper: Point[], a: number, b: number) => {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      c.shadedQuad(h, lower[i], upper[i], upper[j], lower[j], a, b);
    }
  };
  const apron = course(0.784, 0.646, 0.142, true);
  join(0x5f4739, course(0.794, 0.66, -0.185, true), apron, 0.46, 0.97);
  join(0x805a44, apron, course(0.545, 0.38, 0.28, true), 0.87, 0.38);
  const collar = course(0.618, 0.466, 0.246, true);
  join(0x87755f, course(0.651, 0.49, -0.12, true), collar, 0.34, 0.47);
  const lip = course(0.546, 0.414, top - 0.47);
  join(0xbfa988, collar, lip, 0.49, 0.97);
  join(0xbfa988, lip, course(0.544, 0.41, top - 0.28), 0.97, 0.37);
  c.block(0x65412e, x, top - 0.245, z, 1.29, 0.175, 0.98);
  c.block(0xb9855e, x, top - 0.12, z, 1.455, 0.102, 1.045);
  c.block(0x8b684a, x, top + 0.015, z, 1.57, 0.193, 1.12);
  for (const side of [-1, 1]) {
    const pot = x + side * 0.363,
      rim = top + (side < 0 ? 0.913 : 0.789);
    c.lathe(
      side < 0 ? 0xb0623f : 0xa35638,
      pot,
      z,
      [
        [top + 0.094, 0.325],
        [top + 0.229, 0.3],
        [rim - 0.223, 0.22],
        [rim - 0.181, 0.294],
        [rim - 0.058, 0.302],
        [rim, 0.292],
        [rim, 0.207],
      ],
      10,
    );
    c.lathe(
      iron,
      pot,
      z,
      [
        [rim, 0.207],
        [rim - 0.454, 0.021],
      ],
      10,
    );
  }
}
// The baker's raised plank shutter shelters an actual opening. Keep the
// striped trade door independent, including its existing approach point.
function breadWindow(c: Carving, x: number, z: number, paint: number) {
  const back = z - 0.58;
  c.shadedQuad(
    0x573322,
    [x - 0.79, 1.15, back],
    [x - 0.79, 2.8, back],
    [x + 0.79, 2.8, back],
    [x + 0.79, 1.15, back],
    0.52,
    0.12,
    0.16,
    0.49,
  );
  c.block(timber, x, 2.83, z, 1.94, 0.18, 0.37);
  c.block(0x68422a, x, 1.16, z + 0.01, 1.84, 0.19, 1.14);
  c.block(0xa57446, x, 1.27, z + 0.05, 1.95, 0.067, 1.18);
  for (const hand of [-1, 1]) {
    const post = x + hand * 0.78;
    c.block(0x543727, post, 2, z - 0.18, 0.14, 1.54, 0.59);
    c.beam(timber, [post, 1.91, z + 0.07], [post, 2.52, z + 0.97], 0.097, 0.13);
    c.block(iron, post, 1.91, z + 0.11, 0.17, 0.21, 0.077);
    c.beam(oak, [post, 0.99, z], [post, 1.1, z + 0.43], 0.138, 0.13);
  }
  // Hinged at the head and bearing on the ends of both diagonal stays.
  for (let i = -3; i <= 3; i++) {
    const a = x + i * 0.278;
    c.beam(i % 2 ? 0x8d5d3e : 0x775138, [a, 2.86, z + 0.08], [a, 2.57, z + 1.01], 0.273, 0.116);
  }
  c.block(timber, x, 2.555, z + 1, 2.03, 0.165, 0.108);
  c.block(paint, x, 2.427, z + 1.05, 1.11, 0.353, 0.08);
  for (const hand of [-1, 1]) c.block(iron, x + hand * 0.47, 2.49, z + 1.104, 0.044, 0.278, 0.036);
  c.face(
    0xffdb92,
    [x - 0.364, 2.33, z + 1.098],
    [x - 0.376, 2.42, z + 1.098],
    [x - 0.27, 2.49, z + 1.098],
    [x, 2.526, z + 1.098],
    [x + 0.27, 2.49, z + 1.098],
    [x + 0.373, 2.42, z + 1.098],
    [x + 0.364, 2.33, z + 1.098],
  );
  for (const i of [-1, 0, 1])
    c.beam(
      0x9d5133,
      [x + i * 0.166 - 0.044, 2.42, z + 1.101],
      [x + i * 0.166 + 0.038, 2.509, z + 1.101],
      0.029,
      0.014,
    );
  // Low shelf and coarse earthenware read in shade between the jambs.
  c.block(oak, x, 1.865, z - 0.35, 1.47, 0.079, 0.44);
  for (let i = -1; i <= 1; i++) {
    const r = i === 1 ? 0.128 : 0.151;
    c.lathe(
      i ? 0x975034 : 0xbd8750,
      x + i * 0.422,
      z - 0.37,
      [
        [1.904, 0.084],
        [2.09, r],
        [2.25, r * 0.49],
        [2.284, r * 0.6],
        [2.294, r * 0.4],
      ],
      8,
    );
  }
  for (const [i, h, r, t] of [
    [-0.415, 0xcf833d, 0.214, 1.489],
    [0.055, 0xb37036, 0.193, 1.523],
    [0.468, 0xe19847, 0.189, 1.45],
  ]) {
    c.lathe(
      h,
      x + i,
      z + 0.28,
      [
        [1.303, 0.15, 0.17],
        [1.363, r, 0.21],
        [t - 0.036, r * 0.785, 0.157],
        [t, 0.074, 0.071],
        [t + 0.005, 0.008, 0.008],
      ],
      9,
      i,
    );
  }
}
// A single vine follows the red shop's post and lintel. Keep daylight
// round the flags, painted trade sign and blue shutter.
function kitchenLaneVine(c: Carving, front: number, tall: number) {
  const seed = dice(1347);
  const old = 0x46321e,
    bark = 0x554026;
  const greens = [0x43441f, 0x62602b, 0x373d18, 0x737134, 0x8a7841];
  const wood = (x: number, y: number, z: number): Point => [x, tall + y, front + z];
  const joint = wood(3.8, -0.3, 0.08);
  const knee = wood(3.93, -1.51, 0.13);
  c.beam(old, wood(3.85, -3.4, -0.04), knee, 0.095);
  c.beam(old, knee, joint, 0.075);
  // Nodes in metres along the trellis. The upper branch climbs the gable.
  const fork = wood(2.78, -0.09, 0.11);
  const runs = [
    [
      joint,
      fork,
      wood(1.72, -0.27, 0.05),
      wood(0.29, -0.15, 0.03),
      wood(-1.64, -0.26, 0.08),
      wood(-2.61, -0.12, 0.12),
      wood(-3.86, -0.32, 0.06),
    ],
    [fork, wood(2.03, 0.28, 0.02), wood(1.78, 0.83, -0.04), wood(1.45, 1.12, -0.07)],
  ];
  // Tie the weight to the beam and the gable, clear of the shutters.
  for (const [x, y, z] of [fork, runs[0][3], runs[0][5], runs[1][3]])
    c.beam(old, [x, y, front - 0.16], [x, y, z + 0.01], 0.032);
  for (const run of runs)
    for (let i = 1; i < run.length; i++) {
      const [x, y, z] = run[i - 1],
        [u, v, w] = run[i];
      c.beam(bark, run[i - 1], run[i], 0.047);
      const count = Math.ceil(Math.hypot(x - u, y - v) * 4);
      for (let j = 0; j < count; j++) {
        const t = (j + seed()) / count;
        const a = x + t * (u - x),
          b = y + t * (v - y),
          d = z + t * (w - z);
        if (a < -0.7 && a > -1.58) continue;
        const free = a > 2.81 || a < -3.42;
        const fall = Math.min(
          b - 3.39 + (free ? 1.58 : a > 0.12 ? 0.38 : 0),
          0.27 + seed() ** 2 * (free ? 1.82 : 1.22),
        );
        const sweep = (seed() - 0.5) * 0.38;
        const reach = 0.12 + seed() * 0.23;
        const shoot = (p: number): Point => [a + sweep * p, b - fall * p, d + reach * p];
        const tip = shoot(1);
        c.face(bark, [a - 0.014, b, d], [a + 0.014, b, d], tip, [tip[0] - 0.016, tip[1], tip[2]]);
        const leaves = 8 + Math.round(fall * 8);
        for (let n = 0; n < leaves; n++) {
          const p = n / leaves;
          const [l, m, h] = shoot(p);
          const r = (0.058 + 0.069 * seed()) * (1.08 - p * 0.4);
          const angle = (n % 2 ? -1 : 1) * ((n < 2 ? 1.34 : 0.27) + 1.08 * seed());
          const dx = r * Math.sin(angle),
            dy = -r * Math.cos(angle);
          const fold = r * (0.2 + seed());
          const hue = greens[Math.floor(seed() * greens.length)];
          c.shadedQuad(
            hue,
            [l, m, h],
            [l + dx + dy, m + dy - dx, h + fold * 0.45],
            [l + 2.36 * dx, m + 2.36 * dy, h + 1.8 * fold],
            [l + dx - dy, m + dy + dx, h + fold],
            0.42 + 0.35 * p,
            1.06 + 0.26 * p,
          );
        }
      }
    }
}

// The two shops beside Helena were built on repaired stone plinths. Keep
// the stepped courses inside the old sill and front tread, and use a local
// seed so repairs do not move the rest of the settlement.
function kitchenLaneStone(c: Carving, across: number, end: number, door: number, alley: number) {
  const age = dice(527 + alley);
  const stone = [0xb39b7d, 0x9d866f, 0xa89a85, 0xc1ad8d, 0x938576, 0xac9075];
  function block(
    side: boolean,
    l: number,
    r: number,
    b: number,
    t: number,
    d: number,
    depth: number,
  ) {
    const point = (u: number, v: number, h: number): Point =>
      side ? [alley * (across + h), v, u] : [u, v, end + h];
    const hue = stone[Math.floor(age() * stone.length)];
    const base = b < 0 ? 0.63 : b > 0.8 ? 0.94 : 0.84;
    const face: Point[] = [];
    const rest: Point[] = [];
    for (const [i, j] of [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ]) {
      const u = i > 0 ? l : r,
        v = j > 0 ? b : t;
      face.push(
        point(
          u + i * (0.017 + age() * 0.03),
          v + j * (0.011 + age() * 0.021),
          d + depth + age() * 0.007,
        ),
      );
      rest.push(point(u + i * 0.004, v + j * 0.003, d));
    }
    if (side && alley > 0) {
      [face[0], face[1], face[2], face[3]] = [face[1], face[0], face[3], face[2]];
      [rest[0], rest[1], rest[2], rest[3]] = [rest[1], rest[0], rest[3], rest[2]];
    }
    c.shadedQuad(
      hue,
      face[0],
      face[1],
      face[2],
      face[3],
      base * 0.69,
      base * 0.78,
      base,
      base * 1.12,
    );
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const lip = base * (i === 2 ? 1.28 : i === 0 ? 0.45 : 0.85);
      c.shadedQuad(hue, rest[i], rest[j], face[j], face[i], lip * 0.58, lip * 0.62, lip, lip);
    }
  }
  const stops = alley > 0 ? [-0.09, 0.24, 0.62, 0.88] : [-0.09, 0.32, 0.58, 0.88];
  function courses(side: boolean, start: number, stop: number) {
    for (let row = 0; row < 3; row++) {
      let u = start;
      while (u < stop) {
        const next = u + (u === start && row === 1 ? 0.39 : 0.58 + age() * 0.47);
        const v = next > stop - 0.41 ? stop : next;
        block(
          side,
          u,
          v,
          stops[row],
          stops[row + 1],
          side ? 0.136 : 0.205,
          side ? 0.048 + age() * 0.016 : 0.067 + age() * 0.027,
        );
        u = v;
      }
    }
  }
  courses(true, -end - 0.209, end + 0.19);
  courses(false, -across - 0.147, door - 0.93);
  courses(false, door + 0.93, across + 0.147);
  for (const sign of [-1, 1]) {
    const u = door + sign * 0.78;
    for (let j = 0; j < 6; j++) {
      const rise = 0.25 + j * 0.365;
      const half = 0.128 + age() * 0.021;
      block(false, u - half, u + half, rise, rise + 0.365, 0.203, 0.095 + age() * 0.014);
    }
  }
  // Return the plinth around the bread shop's shuttered wall.
  // Quoins alternate their long face on the lane and the street.
  if (alley < 0) return;
  const beds = [1.045, 1.396, 1.86, 2.18, 2.542, 2.905, 3.205, 3.596, 3.903];
  c.block(0x77614d, across - 0.15, 2.47, end + 0.067, 0.586, 2.87, 0.165);
  for (const sign of [-1, 1]) {
    c.block(0x736354, across + 0.058, 2.47, sign * (end - 0.228), 0.151, 2.87, 0.732);
    for (let i = 0; i < beds.length - 1; i++) {
      const outside = end + 0.138;
      const inside = end - (i % 2 === 0 ? 0.57 : 0.36) - age() * 0.066;
      block(
        true,
        sign === 1 ? inside : -outside,
        sign === 1 ? outside : -inside,
        beds[i],
        beds[i + 1],
        0.128,
        0.054 + 0.02 * age(),
      );
      if (sign === 1) {
        const reach = i % 2 === 0 ? 0.45 : 0.89;
        block(
          false,
          across - reach - age() * 0.11,
          across + 0.162,
          beds[i],
          beds[i + 1],
          -0.004,
          0.24 + age() * 0.037,
        );
      }
    }
    const z = sign * end * 0.53;
    for (let j = -1; j <= 1; j++) {
      const m = z + j * 0.86;
      block(
        true,
        m - 0.43,
        m + 0.43,
        2.916,
        j === 0 ? 3.343 : 3.203,
        -0.004,
        0.121 + age() * 0.025,
      );
    }
  }
  c.block(0x64574a, across + 0.058, 2.12, 0, 0.151, 2.16, 1.18);
  for (let i = 0; i < 6; i++) {
    const w = i === 5 ? 0.683 : 0.445 + 0.147 * age();
    block(true, -w, w, beds[i], beds[i + 1], 0.128, 0.049 + 0.025 * age());
  }
}

// West face seen across Helena's counter. Keep relief inside the existing mullion depth.
function kitchenLaneWindow(c: Carving, x: number, z: number) {
  c.block(0x493825, x + 0.092, 2.77, z, 0.21, 0.15, 2.46);
  c.block(0x906744, x + 0.116, 2.876, z, 0.213, 0.07, 2.56);
  c.block(0x5e4737, x + 0.063, 1.185, z, 0.144, 0.235, 2.36);
  for (const side of [-1, 1]) {
    c.block(side > 0 ? trim : 0xa6947d, x + 0.111, 1.249, z + side * 0.615, 0.267, 0.144, 1.22);
    c.block(0x9d856b, x + 0.09, 1.111, z + side * 0.95, 0.199, 0.133, 0.206);
    c.block(0x836344, x + 0.078, 2.014, z + side * 1.155, 0.17, 1.37, 0.09);
    for (const y of [1.49, 2.5]) c.block(iron, x + 0.229, y, z + side * 0.99, 0.033, 0.058, 0.217);
  }
  c.block(0x30231b, x + 0.03, 2.01, z, 0.12, 1.37, 1.19);
  // Hand-gathered linen behind the glazing bars. Each side hangs to a different tie.
  if (z < 0) return;
  for (const side of [-1, 1]) {
    const tie = 1.78 + 0.09 * side;
    const fold = (i: number, y: number, width: number): Point => [
      x + 0.099 + 0.019 * (i % 2),
      y,
      z + side * (0.57 - (width * (side > 0 ? i : 8 - i)) / 8),
    ];
    for (let i = 0; i < 8; i++) {
      const shade = i % 2 ? 0xbca37e : 0xd7bd95;
      c.shadedQuad(
        shade,
        fold(i, 2.7, 0.51),
        fold(i, tie, 0.14),
        fold(i + 1, tie, 0.14),
        fold(i + 1, 2.7, 0.51),
        0.44,
        0.91,
      );
      c.shadedQuad(
        shade,
        fold(i, tie, 0.14),
        fold(i, 1.36, 0.32),
        fold(i + 1, 1.36, 0.32),
        fold(i + 1, tie, 0.14),
        0.87,
        0.52,
      );
    }
  }

  c.block(0x975538, x + 0.185, 1.4, z - 0.304, 0.104, 0.16, 0.47);
  c.block(0xb46542, x + 0.185, 1.496, z - 0.304, 0.121, 0.056, 0.5);
  c.block(0x422920, x + 0.19, 1.526, z - 0.304, 0.086, 0.009, 0.45);
  const herbs = new Carving();
  herbs.at([x + 0.188, 1.53, z - 0.304], -Math.PI / 2, 0.36);
  windowGarden(herbs, 0, 0, 0, 4, 327);
  c.stamp(herbs);
}

function standards(ctx: FrontierContext, posts: Carving, witness: Witness) {
  const villages = witness.villages;
  const silk = new Carving();
  const edge = (index: number, drop: number): Point => {
    const along = index / 16;
    const split = drop === 0.5 ? along ** 3 * 1.09 : 0;
    return [along * 4.5 - split, -drop * (2.2 + along * 0.43) - along * 0.59, 0];
  };
  for (let strip = 0; strip < 16; strip++) {
    for (const top of [0, 0.5]) {
      silk.face(
        0xffffff,
        edge(strip, top),
        edge(strip + 1, top),
        edge(strip + 1, top + 0.5),
        edge(strip, top + 0.5),
      );
    }
  }
  const weave = new MeshLambertNodeMaterial({ side: DoubleSide });
  const along = positionGeometry.x.div(4.5);
  const cross = positionGeometry.y
    .negate()
    .sub(along.mul(0.59))
    .div(along.mul(0.43).add(2.2))
    .sub(0.5)
    .abs();
  const selvedge = smoothstep(0.009, 0.026, cross.sub(0.437).abs()).oneMinus();
  const fold = along.add(cross.mul(0.42));
  const braid = smoothstep(0.017, 0.033, fold.sub(0.39).abs()).oneMinus();
  const thread = paint.sample(positionGeometry.xy.mul(0.6)).g;
  Object.assign(weave, {
    emissiveNode: vec3(0.58, 0.45, 0.26).mul(selvedge.max(braid), thread.mul(0.39).add(0.22)),
  });
  const ripple = positionGeometry.x.mul(2.4).sub(clock.mul(3.6)).add(positionGeometry.y.mul(0.52));
  weave.positionNode = positionLocal
    .add(vec3(0, ripple.cos().mul(0.036), ripple.sin().mul(0.134)).mul(positionGeometry.x))
    .mul(standing);
  const flags = new InstancedMesh(silk.mesh(weave).geometry, weave, villages.length);
  const bounds = new InstancedBufferAttribute(new Float32Array(villages.length * 4), 4);
  flags.geometry.setAttribute('roof', bounds);
  const pole = new Object3D();
  const tint = new Color();
  flags.setColorAt(0, tint);
  const sites = villages.map((site) => {
    const base = ctx.toWorld(site);
    base.x += Math.sign(base.x) * 2.6;
    base.y = ctx.terrain.heightAt(base.x, base.z);
    if (site.id === 'fenacre') {
      const frame = belfry(ctx, site, witness);
      return { site, ...frame, lift: 0, owner: site.owner, changed: 0 };
    }
    const bound: Bound = [base.x, base.y + 11, base.z, 1];
    posts.section(bound);
    posts.at(base.toArray());
    posts.lathe(
      timber,
      0,
      0,
      [
        [-0.28, 0.17],
        [10.4, 0.087],
      ],
      7,
    );
    posts.lathe(
      brass,
      0,
      0,
      [
        [10.4, 0.22],
        [11.12, 0],
      ],
      6,
    );
    return { site, base, bound, rise: 8, lift: 0, owner: site.owner, changed: 0 };
  });
  flags.frustumCulled = false;
  ctx.scene.add(flags);
  let dirty = true;
  ctx.sim.onTick(() => {
    for (const state of sites) {
      if (state.owner === state.site.owner) continue;
      dirty = true;
      state.owner = state.site.owner;
      state.lift = witness.continuous ? 0 : 1;
      state.changed = witness.info.tick;
    }
  });
  ctx.frame((dt) => {
    if (!dirty) return;
    dirty = false;
    let count = 0;
    for (const state of sites) {
      const owner = state.site.owner;
      if (owner === 'neutral') {
        state.lift = 0;
        continue;
      }
      state.lift =
        ctx.sim.year.tick - state.changed > 2
          ? 1
          : Math.min(1, state.lift + dt * (state.rise > 8 ? 0.83 : 0.52));
      if (state.lift < 1) dirty = true;
      pole.position.copy(state.base);
      pole.position.y += 2.2 + state.lift * state.rise;
      pole.rotation.y = state.rise > 8 ? -1.28 : 0;
      pole.scale.setScalar(Math.min(1, state.lift * 3));
      pole.updateMatrix();
      flags.setMatrixAt(count, pole.matrix);
      bounds.setXYZW(count, ...state.bound);
      flags.setColorAt(count++, tint.setHex(owner === 'player' ? 0x1a4a88 : 0x961d21));
    }
    flags.count = count;
    if (count)
      bounds.needsUpdate =
        flags.instanceMatrix.needsUpdate =
        flags.instanceColor!.needsUpdate =
          true;
  });
}

function bridges(
  ctx: FrontierContext,
  witness: Witness,
  material: MeshLambertNodeMaterial,
  lamps: MeshBasicNodeMaterial,
  lights: Point[],
) {
  const joint = positionWorld.z.abs().sub(70).abs();
  const wear = paint.sample(positionWorld.xz.mul(vec2(0.09, 0.43))).g;
  const wheel = smoothstep(
    0.081,
    0.41,
    joint.sub(1.14).add(wear.sub(0.5).mul(0.29)).abs(),
  ).oneMinus();
  const high = smoothstep(36, 226, cameraPosition.y);
  const road = smoothstep(2.91, 3.32, joint)
    .oneMinus()
    .mul(smoothstep(0.78, 0.98, normalWorld.y));
  material.colorNode = material
    .colorNode!.mul(road.mul(high.mul(1.64).add(0.42)).add(1))
    .mul(road.mul(wheel, high.oneMinus(), -0.55).add(1));
  const nearest = positionWorld.x.abs().lessThan(11.5).select(7, 16);
  const column = nearest.mul(positionWorld.x.sign());
  const axis = positionWorld.x.sub(column);
  const lateral = joint.sub(3.38);
  const level = positionWorld.y.sub(nearest.pow2().mul(-0.005).add(5.43));
  const alive = lit(column, positionWorld.z);
  const wind = clock.mul(5.3).add(column).sin().mul(0.06).add(clock.mul(9.2).sin().mul(0.034));
  const warm = vec3(1, 0.38, 0.087).mul(alive, wind.add(1));
  const weather = wetness(positionWorld.z);
  material.colorNode = material.colorNode.mul(weather.mul(-0.58).add(1));
  const metal = vec3(axis, level, lateral)
    .length()
    .mul(-2.4)
    .exp()
    .mul(normalWorld.y.mul(level.sign()).negate().max(0).add(0.093), wear.add(0.3), 1.29);
  const pool = vec2(axis, lateral.mul(0.79))
    .length()
    .mul(-0.98)
    .exp()
    .mul(normalWorld.y.max(0), wear.pow2().add(0.26), 0.79, smoothstep(0.53, 1.73, level.negate()));
  Object.assign(material, {
    emissiveNode: vec3(0.41, 0.31, 0.19)
      .mul(road, high)
      .add(warm.mul(pool.add(metal))),
  });
  lamps.transparent = true;
  lamps.depthWrite = false;
  lamps.forceSinglePass = true;
  lamps.vertexColors = false;
  const wick = vertexColor().r.greaterThan(0.75);
  const pane = smoothstep(
    0.04,
    0.51,
    normalWorld.dot(cameraPosition.sub(positionWorld).normalize()).abs(),
  );
  const shade = smoothstep(-0.29, -0.02, level).mul(smoothstep(0.06, 0.32, level).oneMinus(), pane);
  const tip = smoothstep(
    -0.22,
    0.23,
    positionGeometry.y.sub(positionGeometry.x.abs().lessThan(11.5).select(5.185, 4.15)),
  );
  lamps.positionNode = positionGeometry.add(
    vec3(wind.sub(0.086), wind.mul(0.72), 0).mul(tip, wick.select(1, 0)),
  );
  lamps.colorNode = wick.select(
    mix(vec3(10, 4.1, 0.94), vec3(2.3, 0.32, 0.018), smoothstep(-0.18, 0.09, level)).mul(alive),
    vec3(0.016, 0.022, 0.028).add(warm.mul(shade, axis.mul(-0.66).add(0.69))),
  );
  lamps.opacityNode = wick.select(alive, shade.mul(-0.34).add(0.55));
  for (const north of [-70, 70]) {
    const banks = new Carving(),
      keystone = new Carving(),
      rubble = new Carving(),
      logs = new Carving(),
      patch = new Carving();
    const windows = new Carving();
    for (const part of [banks, keystone, rubble, logs, patch, windows]) part.at([0, 0, north]);
    for (let index = -19; index < 19; index++) {
      const span = Math.abs(index + 0.5) < 6 ? keystone : banks;
      const level = deck(index);
      const next = deck(index + 1);
      span.face(
        0xcbb994,
        [index, level, 3.3],
        [index + 1, next, 3.3],
        [index + 1, next, -3.3],
        [index, level, -3.3],
      );
      const arch = (east: number) => {
        const offset = Math.abs(east);
        return offset < 7 ? 1.57 - offset ** 2 * 0.05 : 1.02 - (offset - 11) ** 2 * 0.119;
      };
      for (const side of [-1, 1]) {
        const edge = side * 3.3;
        span.face(
          ashlar,
          [index, level, edge],
          [index, arch(index), edge],
          [index + 1, arch(index + 1), edge],
          [index + 1, next, edge],
        );
        if (north === -70 && ctx.terrain.island && ctx.sim.year.household) {
          // Keep the projecting arch stones on the same breakaway span as the wall.
          const offset = Math.abs(index + 0.5);
          const key = offset === 0.5 || Math.abs(offset - 11) === 0.5;
          const face = edge + side * 0.13;
          const stone = key ? trim : [0xad9877, 0x998773, 0xb29e86][Math.abs(index) % 3];
          span.beam(
            0x484239,
            [index, arch(index), edge],
            [index + 1, arch(index + 1), edge],
            0.44,
            0.26,
          );
          span.beam(
            stone,
            [index + 0.028, arch(index) + 0.07, face],
            [index + 0.972, arch(index + 1) + 0.07, face],
            key ? 0.73 : 0.49,
            key ? 0.45 : 0.32,
          );
          span.beam(trim, [index, level - 0.15, face], [index + 1, next - 0.15, face], 0.15, 0.53);
        } else {
          span.beam(
            trim,
            [index, arch(index), edge],
            [index + 1, arch(index + 1), edge],
            0.38,
            0.34,
          );
        }
        span.block(ashlar, index + 0.5, level + 0.35, edge, 1.01, 0.79, 0.46);
        span.block(trim, index + 0.5, level + 0.79, edge, 1.01, 0.16, 0.58);
      }
      span.face(
        0x494644,
        [index, arch(index), -3.3],
        [index + 1, arch(index + 1), -3.3],
        [index + 1, arch(index + 1), 3.3],
        [index, arch(index), 3.3],
      );
    }
    const span = banks;
    for (const east of [-16, -7, 7, 16]) {
      for (const along of [-3.38, 3.38]) {
        const top = deck(east) + 1.27;
        span.lathe(
          ashlar,
          east,
          along,
          [
            [-1.7, 1.55],
            [0.3, 1.19],
            [top - 1.1, 0.68],
            [top, 0.64],
            [top + 0.14, 0.78],
            [top + 0.19, 0],
          ],
          8,
        );
        span.lathe(
          iron,
          east,
          along,
          [
            [top, 0.19],
            [top + 1.3, 0.13],
            [top + 1.4, 0.36],
          ],
          6,
        );
        windows.lathe(
          0x5c4938,
          east,
          along,
          [
            [top + 1.4, 0.24],
            [top + 2.02, 0.29],
          ],
          6,
        );
        windows.lathe(
          0xffbb4a,
          east,
          along,
          [
            [top + 1.48, 0.021],
            [top + 1.57, 0.073],
            [top + 1.66, 0.055, 0.053, -0.019],
            [top + 1.81, 0, 0, -0.079],
          ],
          7,
        );
        span.lathe(
          0x5d4231,
          east,
          along,
          [
            [top + 1.39, 0.18],
            [top + 1.48, 0.09],
          ],
          7,
        );
        lights.push(span.point([east, top + 1.7, along]));
        for (let stile = 0; stile < 6; stile++) {
          const angle = (stile * tau) / 6;
          span.block(
            iron,
            east + Math.cos(angle) * 0.27,
            top + 1.72,
            along + Math.sin(angle) * 0.27,
            0.047,
            0.69,
            0.05,
            angle,
          );
        }
        for (const [height, radius] of [
          [0.29, 0.22],
          [1.36, 0.34],
          [1.51, 0.28],
          [2, 0.34],
        ])
          span.lathe(
            0x91663d,
            east,
            along,
            [
              [top + height, radius],
              [top + height + 0.048, radius + 0.021],
            ],
            6,
          );
        span.lathe(
          iron,
          east,
          along,
          [
            [top + 2.02, 0.42],
            [top + 2.08, 0.41],
            [top + 2.15, 0.24],
            [top + 2.29, 0.14],
            [top + 2.38, 0.07],
            [top + 2.6, 0],
          ],
          6,
        );
      }
    }
    const random = dice(391);
    for (const sign of [-1, 1]) {
      for (let row = -4; row <= 4; row++) {
        const along = row * 0.72;
        const east = sign * (6 + random() * 0.44);
        rubble.block(0x46413e, east, 0.42, along, 1.32, 3.46, 0.92, random() * 0.35);
        rubble.block(
          0x574c45,
          east - sign * 0.44,
          1.83,
          along,
          0.62 + random() * 1.12,
          0.42,
          0.73,
          random() * 0.37,
        );
        rubble.beam(
          0x322927,
          [east, 1.69, along],
          [east - sign * random() * 2.9, random() * 1.58, along],
          0.19,
        );
      }
      for (let snag = 0; snag < 16; snag++) {
        const east = sign * (6.7 + random() * 3.4 - 1.7),
          along = -4.4 - random() * 2.5;
        logs.block(
          snag % 2 ? 0x594531 : 0x86705a,
          east,
          random() * 0.59,
          along,
          1.27 + random() * 3.6,
          0.17,
          0.24,
          random() * 1.6 - 0.8,
        );
      }
      for (let plank = 0; plank < 11; plank++) {
        const east = sign * (plank + 0.5) * 0.56;
        patch.block(plank % 2 ? oak : 0x986f47, east, deck(east) + 0.04, 0, 0.53, 0.14, 6.36);
      }
    }
    const bridge = span.mesh(material),
      deckStone = keystone.mesh(material),
      stumps = rubble.mesh(material),
      raft = logs.mesh(material),
      boards = patch.mesh(material);
    for (const z of [north - 3.3, north + 3.3])
      ctx.terrain.solids?.add('stone', -19, z, 0.25, 0.95, 19, z);
    for (const row of [bridge, deckStone, stumps, raft, boards]) {
      row.castShadow = row.receiveShadow = true;
      ctx.scene.add(row);
    }
    ctx.scene.add(windows.mesh(lamps));
    stumps.visible = raft.visible = boards.visible = false;
    let deadline = 0,
      mended = -Infinity;
    witness.changed(({ tick }) => {
      const broken = closedFord.value * north > 0;
      deckStone.visible = !broken;
      stumps.visible = broken;
      if (!broken && deadline > tick) mended = tick;
      deadline = broken ? witness.info.bridge!.opens : 0;
      boards.visible = !broken && tick - mended < 45;
      stumps.position.y = deadline > 3 * seasonSpan(ctx.sim.year) ? -0.55 : 0;
      stumps.updateMatrix();
    });
    ctx.frame(() => {
      const count = Math.floor(driftwood.value * 32);
      raft.visible = count > 0;
      if (!raft.visible) return;
      raft.position.y = flood.value * 0.72 + 0.057 * Math.sin(clock.value * 2.7);
      raft.geometry.setDrawRange(0, count * 36);
      raft.updateMatrix();
    });
  }
}

import { privateHome } from './island';
import { fishStall, farmStop, riverStop } from './dealer';
export function towns(
  ctx: FrontierContext,
  witness: Witness,
  kitchen?: import('three/webgpu').Group,
) {
  const walls = new Carving();
  const terraces = new Carving();
  const roofs = new Carving();
  const rolls: number[] = [];
  const windows = new Carving();
  const cloth = new Carving();
  const timberwork = new Carving();
  const coals = new Carving();
  const tongues: number[] = [];
  const drifts = new Carving();
  const drift = dice(831);
  const random = dice(37182);
  const flues: Point[] = [];
  const hearths = new Map<Point, number>();
  const lights: Point[] = [];
  const doors: Point[] = [];
  const shelter = {
    door: uniform(0),
    shutter: uniform(0),
    hand: uniform(0),
    yaw: 0,
    threshold: [0, 0, 0] as Point,
  };
  let current = fixed;
  const section = (roof: Bound = fixed) => {
    current = roof;
    for (const batch of [walls, terraces, roofs, windows, cloth, timberwork, coals])
      batch.section(roof);
  };
  const fitting = (point: Point) => {
    fittings.set(point, current);
    return point;
  };
  const lamp = (point: Point) => lights.push(fitting(point));
  const place = (point: Point, yaw = 0) => {
    section();
    for (const batch of [walls, terraces, roofs, windows, cloth, timberwork, coals])
      batch.at(point, yaw);
  };
  function brazier(east: number, height: number, north: number, scale: number) {
    const spark = dice(Math.floor(389 * east + north));
    for (let tongue = 0; tongue < 11; tongue++) {
      const phase = spark() * tau;
      const radius = spark() * 0.42 * scale;
      const high = (1.1 + spark() * 0.92) * scale - radius * 1.16;
      const rings = Array.from({ length: 7 }, (_, row) => {
        const lift = row / 6;
        const span = (1 - lift) * (0.21 + 0.12 * Math.sin(lift * 5)) * scale;
        return Array.from({ length: 4 }, (_, corner): Point => {
          tongues.push(lift, phase, scale);
          const angle = (corner * tau) / 4 + phase;
          return [
            east + radius * Math.cos(phase) + span * Math.cos(angle),
            height + lift * high,
            north + radius * Math.sin(phase) + span * Math.sin(angle),
          ];
        });
      });
      coals.mantle(0xffffff, rings);
    }
  }

  let yardWork: ReturnType<typeof homestead> | undefined;
  let vacancy: ((hidden: boolean) => void)[] = [];
  function house(
    origin: Point,
    yaw: number,
    width: number,
    length: number,
    tall: number,
    roof: number,
    smoke = false,
    refuge = false,
    primary = false,
    lotId?: number,
    depot = false,
  ) {
    const across = width / 2;
    const end = length / 2;
    for (const east of [-across, 0, across])
      for (const north of [-end, 0, end]) {
        const ground = ctx.terrain.heightAt(
          origin[0] + east * Math.cos(yaw) - north * Math.sin(yaw),
          origin[2] + east * Math.sin(yaw) + north * Math.cos(yaw),
        );
        origin[1] = Math.max(origin[1], ground - 0.08);
      }
    place(origin, yaw);
    // The kitchen street uses shallow clay roofs. Keep the same seeded draw per house.
    const terrace = !!kitchen && Math.abs(origin[0] + 259) <= 13 && Math.abs(origin[2]) <= 12;
    const laneRoof = terrace && lotId === 1;
    // Seat the street verge on the gable instead of projecting the ridge
    // nearly a metre over the footpath. Keep the rear overhang intact.
    const vergeInset = laneRoof ? 0.59 : 0;
    const hipRun = laneRoof ? 1.15 : 0;
    const ridgeInset = laneRoof ? 0.72 + hipRun : 0;
    const bakeryLane = terrace && (lotId === 1 || lotId === 2);
    const ridge = tall + width * (terrace ? 0.33 + random() * 0.08 : 0.56 + random() * 0.22);
    const eaveReach = across + 0.69;
    const deckHeight = (ratio: number) =>
      ridge + 0.22 - ratio * (ridge - tall + 0.64) - Math.sin(ratio * Math.PI) * 0.29;
    // Keep courses seated at the ridge, sixth-row brace and eave.
    const course = (row: number) =>
      row / 12 + (laneRoof && row % 6 !== 0 ? 0.008 * Math.sin(row * 2.2) : 0);
    // Half hip over the upper three courses facing the market. The eaves
    // continue unbroken and the return lands on a clipped gable and tie.
    const knee = course(3);
    const retreat = (r: number) => hipRun * Math.max(0, 1 - r / knee);
    let braceX = across * 0.58;
    let braceY = tall + (ridge - tall) * 0.43;
    if (terrace) {
      // Seat the upper corner of the 18 cm brace beneath the sixth clay course.
      // Carving.beam takes a centreline, so offset back along its normal.
      const x = eaveReach / 2;
      const y = deckHeight(0.5) - tall - 0.002;
      const angle = Math.atan2(y, x) - Math.asin(0.09 / Math.hypot(x, y));
      braceX = x + 0.09 * Math.sin(angle);
      braceY = tall + y - 0.09 * Math.cos(angle);
    }
    // The numbered road shops continue to the eastern vineyards. Carry the
    // craft detail to each village's principal house, retaining local roof
    // pitch and palette. Keep the refuge's moving shutter clear.
    const road = lotId !== undefined && lotId < 100;
    const opening =
      terrace ||
      (!!kitchen && origin[0] >= -236 && origin[0] <= -216 && origin[2] >= 9 && origin[2] <= 11);
    const dressed = opening || (!!ctx.sim.year.household && (road || (primary && !refuge)));
    const weather = dice(412 + Math.round(origin[0] * 29 + origin[2]));
    const paintwork = [0x48645d, 0x627166, 0x495b68, 0x764637][Math.floor(weather() * 4)];
    const limewash = opening
      ? [0xbfae94, 0xccb594, 0xb4a48a, 0xcdbfa8]
      : [lime, 0x9c8c76, 0x88705b, 0xc1ae89];
    const plaster = limewash[Math.floor(random() * 4)];
    const market = !!ctx.sim.year.household && origin[0] <= -107 && Math.abs(origin[2]) < 48;
    const loftWindow = market || dressed;
    // Keep the settlement seed independent of facade and tile variation.
    const finish = dice(7329 + Math.round(origin[0] * 31 + origin[2] * 7));
    const tiles = terrace
      ? [0x814932, 0x77452e, 0x874f32, 0x915638, 0xa46842]
      : roof === slate
        ? [0x45546a, 0x556175, 0x50516a, 0x59586a]
        : [0xb0643c, 0x955139, 0xbe7148, 0xa35b36, 0xc57c4f];
    const door = -across * 0.45;
    const recess = (
      batch: Carving,
      hue: number,
      level: number,
      span: number,
      height: number,
      depth: number,
    ) => {
      if (!refuge) return batch.block(hue, 0, level, 0, span, height, depth);
      batch.block(hue, 0, level, 1.34, span, height, depth - 2.68);
      for (const sign of [-1, 1]) {
        const edge = door + sign * 0.71;
        batch.block(
          hue,
          (edge + (sign * span) / 2) / 2,
          level,
          -depth / 2 + 1.34,
          span / 2 - sign * edge,
          height,
          2.68,
        );
      }
    };
    section([origin[0], origin[1] + ridge + 1.5, origin[2], Math.hypot(across, end)]);
    vacancy.push(movable(current));
    yardWork?.cottage(origin, yaw, across, end, tall, current, primary);
    drifts.section(current);
    if (bakeryLane) {
      // Leave seven centimetres inside the original plinth for the battered side stone.
      const alley = lotId === 1 ? 1 : -1;
      walls.block(ashlar, -alley * 0.035, -2.18, 0, width + 0.35, 6.16, length + 0.42);
      kitchenLaneStone(timberwork, across, end, door, alley);
    } else recess(walls, ashlar, -2.18, width + 0.42, 6.16, length + 0.42);
    recess(walls, iron, 0.91, width - 0.5, 0.06, length - 0.5);
    drifts.at(origin, yaw);
    for (let mound = 0; mound < 7; mound++) {
      const side = Math.cos(yaw) > 0 ? -1 : 1;
      const high = 0.29 + drift() * 0.66;
      drifts.lathe(
        0xd6dfe2,
        side * across,
        (drift() - 0.5) * length,
        [
          [-0.32, 2.16, 2.4],
          [0.04, 1.72, 2.27],
          [high * 0.61, 1.06, 1.69],
          [high, 0.29, 0.91],
          [high, 0],
        ],
        8,
      );
    }
    const bakehouse = laneRoof && market && !!ctx.sim.year.household && !smoke;
    if (bakehouse) {
      const centre = across * 0.43;
      for (const side of [-1, 1]) {
        const jamb = centre + side * 0.79;
        timberwork.block(
          plaster,
          (jamb + side * across) / 2,
          tall / 2 + 0.3,
          0,
          across - jamb * side,
          tall - 0.6,
          length,
        );
      }
      timberwork.block(plaster, centre, 1.98, -0.31, 1.58, 1.6, length - 0.62);
      timberwork.block(plaster, centre, 0.89, 0, 1.58, 0.58, length);
      timberwork.block(plaster, centre, (tall + 2.78) / 2, 0, 1.58, tall - 2.78, length);
    } else recess(timberwork, plaster, tall / 2 + 0.3, width, tall - 0.6, length);
    for (const side of [-1, 1]) {
      const edge = end * side;
      const halfHip = laneRoof && side === 1;
      const apex = halfHip ? deckHeight(knee) - 0.06 : ridge;
      if (halfHip) {
        const run = eaveReach * knee;
        timberwork.face(
          plaster,
          [-across, tall, edge],
          [across, tall, edge],
          [run, apex, edge],
          [-run, apex, edge],
        );
        timberwork.block(timber, 0, apex - 0.085, edge, 2 * run, 0.17, 0.25);
      } else
        timberwork.face(plaster, [-across, tall, edge], [across, tall, edge], [0, ridge, edge]);
      for (const level of [0.94, tall - 0.19]) {
        timberwork.block(timber, 0, level, edge, width + 0.23, 0.21, 0.27);
        timberwork.block(timber, side * across, level, 0, 0.24, 0.21, length);
      }
      for (const column of [-1, 0, 1]) {
        timberwork.block(timber, across * column, tall * 0.5, edge, 0.24, tall, 0.27);
        timberwork.block(timber, across * side, tall * 0.5, end * column, 0.24, tall, 0.24);
      }
      const loading = (lotId === 6 || depot) && side === -1;
      const front = edge + side * 0.15;
      const threshold = walls.point([door, 0.22, front + side * 0.61]);
      // On the river face, only build a flight if it can land before the bank drops away.
      const flight = [];
      for (let step = 1; step <= 12; step++) {
        const reach = front + side * (0.86 + step * 0.37);
        const level = 0.23 - step * 0.18;
        const [x, y, z] = walls.point([door, level, reach]);
        const gap = y - ctx.terrain.heightAt(x, z);
        if (gap < -0.04) break;
        flight.push({ step, reach, level, gap });
      }
      const balcony = flight.length === 12 && flight[11].gap > 0.23;
      if (!balcony) doors.push(threshold);
      if (!balcony && lotId === undefined && !refuge && !depot && ctx.terrain.island) {
        const [x, , z] = walls.point([door, 0, front + side * 1.08]);
        ctx.terrain.island.valleyDoors.push({
          id: 'valley-' + origin[0] + '-' + origin[2],
          ...privateHome,
          x,
          z,
          yaw: (side < 0 ? Math.PI : 0) - yaw,
        });
      }
      const shop =
        !balcony && lotId !== undefined && ctx.sim.year.household ? business(lotId) : null;
      const serving = bakehouse && side === 1;
      if (shop) {
        // The south sawmill shares its front steps with adjacent masonry.
        // Serve from the open edge of the striped awning on that side.
        const counter = lotId === 132 && side === -1 ? door + 1.32 : door;
        const [x, , z] = walls.point([counter, 0, front + side * 1.45]);
        (ctx.shops ??= []).push({
          x: x / 5,
          z: z / 5,
          kind: 'shop',
          name: shop.name,
          id: 'trade-' + lotId,
        });
        // Keep the hem over the two low shop brackets throughout a gust.
        // Along this street the cloth moves up to 23 cm across the rail.
        const braced = terrace && (lotId === 0 || lotId === 1);
        const seam = braced ? front - side * 0.42 : front;
        const lip = front + side * (braced ? 1.61 : 1.32);
        const bend = braced ? 2.95 : 2.82;
        const head = braced ? 2.84 : 2.72;
        const support = braced ? front + side * 1.03 : lip;
        for (let i = -3; i <= 3; i++) {
          const hue = i % 2 ? shop.color : 0xd1b780;
          const a = door + i * 0.36 - 0.18,
            b = a + 0.36;
          // Tension at the wall and rail, slack under the weight of the canvas.
          // The cloth material is double sided. Reuse the back face for the bend.
          const fold = front + side * 0.58;
          cloth.shadedQuad(
            hue,
            [a, 3.16, seam],
            [a, bend, fold],
            [b, bend, fold],
            [b, 3.16, seam],
            0.54,
            0.94,
          );
          cloth.shadedQuad(
            hue,
            [a, bend, fold],
            [a, head, support],
            [b, head, support],
            [b, bend, fold],
            0.94,
            1.17,
          );
          if (braced)
            cloth.shadedQuad(
              hue,
              [a, head, support],
              [a, head, lip],
              [b, head, lip],
              [b, head, support],
              1.17,
              1.17,
            );
          const mid = (a + b) / 2;
          cloth.face(
            hue,
            [a, head, lip],
            [a, 2.55, lip],
            [mid, 2.48, lip],
            [b, 2.55, lip],
            [b, head, lip],
          );
        }
        for (const sign of [-1, 1])
          timberwork.beam(
            timber,
            [door + sign * 1.17, 1.98, front],
            [door + sign * (braced ? 1.01 : 1.17), braced ? 2.832 : 2.7, front + side * 1.32],
            0.085,
          );
        if (serving) breadWindow(timberwork, across * 0.43, edge, shop.color);
        else if (!loading) {
          // Raise the painted trade sign clear of the flower box and shutter bars.
          const mark = across * 0.43,
            high = 2.22,
            face = front + side * 0.55;
          timberwork.block(timber, mark, high, front + side * 0.31, 1.4, 1.06, 0.32);
          timberwork.block(shop.color, mark, high, front + side * 0.49, 1.27, 0.94, 0.06);
          const relief = (x: number, y: number, w: number, h: number) =>
            timberwork.block(0xffdc91, mark + x, high + y, face, w, h, 0.07);
          const stroke = (x: number, y: number, u: number, v: number) =>
            timberwork.beam(0xffdc91, [mark + x, high + y, face], [mark + u, high + v, face], 0.09);
          if (shop.count < 0) {
            if (shop.item === 'timber') {
              relief(0, -0.21, 0.65, 0.16);
              for (const s of [-1, 1]) stroke(s * 0.28, -0.24, s * 0.5, -0.05);
              relief(0, 0.13, 0.09, 0.48);
              stroke(0, 0.34, 0.32, 0.07);
            } else if (shop.item === 'stone') {
              stroke(-0.36, -0.32, 0.2, 0.24);
              stroke(-0.15, 0.34, 0.2, 0.24);
              stroke(0.2, 0.24, 0.42, -0.06);
            } else {
              relief(0, -0.16, 0.63, 0.29);
              relief(0, 0.02, 0.9, 0.07);
              for (const i of [-1, 0, 1]) stroke(i * 0.19, 0.13, i * 0.19 + 0.06, 0.34);
            }
          } else if (shop.item === 'food') {
            relief(0, -0.1, 0.93, 0.31);
            for (const i of [-1, 0, 1]) stroke(i * 0.26 - 0.08, 0.04, i * 0.26 + 0.08, 0.24);
          } else if (shop.item === 'stone') {
            relief(0, 0.14, 0.46, 0.23);
            for (const i of [-1, 1]) relief(i * 0.26, -0.14, 0.46, 0.23);
          } else {
            for (const i of [-1, 0, 1]) relief(i * 0.11, i * 0.22, 0.8, 0.15);
          }
        }
      }
      const active = refuge && side === -1;
      for (let row = bakeryLane && side === 1 ? 2 : 0; row < 4; row++)
        for (let block = 0; block < 5; block++) {
          const stone = (block + row) % 3 ? 0x756e63 : 0x91836d;
          const center = ((block - 2 + (row % 2) * 0.22) * width) / 5;
          if ((row === 0 || active) && Math.abs(center - door) < 1.39) continue;
          walls.block(
            stone,
            center,
            0.63 - row * 0.49,
            front,
            width * 0.198,
            0.46,
            0.26 + 0.08 * Math.sin(block * 27 + row),
          );
        }
      if (balcony) {
        const lip = front + side * 0.97;
        for (const sign of [-1, 1]) {
          const x = door + sign * 0.85;
          timberwork.beam(oak, [x, -0.96, front], [x, 0.04, lip], 0.14);
          timberwork.block(timber, x, 1.28, front + side * 0.5, 0.13, 0.15, 0.98);
        }
        for (let i = -3; i <= 3; i++)
          timberwork.block(oak, door + i * 0.28, 0.74, lip, 0.09, 1.08, 0.09);
        timberwork.block(timber, door, 1.28, lip, 1.95, 0.15, 0.18);
      } else {
        if (flight.length)
          terraces.block(ashlar, door, -2.62, front + side * 0.54, 1.79, 5.25, 0.98);
        ctx.terrain.solids?.tread(
          walls.point([door - 0.9, 0.24, front + side * 0.54]),
          walls.point([door + 0.9, 0.24, front + side * 0.54]),
          0.99,
        );
        for (const { step, reach, level } of flight) {
          const half = 0.91 + step * 0.0215;
          const left = walls.point([door - half, level, reach]);
          const right = walls.point([door + half, level, reach]);
          ctx.terrain.solids?.tread(left, right, 0.43);
          // Bury each stone into the bank. Its riser is support, not a wall across the stairs.
          let depth = 0.62;
          for (const offset of [-half, 0, half])
            for (const edge of [-0.215, 0.215]) {
              const [x, y, z] = walls.point([door + offset, level, reach + edge]);
              depth = Math.max(depth, y - ctx.terrain.heightAt(x, z) + 0.09);
            }
          terraces.block(
            step % 2 ? ashlar : 0x726554,
            door,
            level - depth / 2,
            reach,
            half * 2,
            depth,
            0.43,
          );
        }
      }
      timberwork.block(timber, 0, (tall + apex) / 2, edge, 0.24, apex - tall, 0.28);
      for (const sign of [-1, 1]) {
        timberwork.beam(timber, [0, tall, front], [sign * braceX, braceY, front], 0.18);
        timberwork.beam(
          timber,
          [sign * across, tall - 0.26, front],
          [sign * across * 0.65, tall - 1.19, front],
          0.16,
        );
        const along = sign * end * 0.53;
        const kitchenLane = kitchen && lotId === 1 && side === 1;
        if (market && road && lotId !== 1 && !smoke) veraWindow(timberwork, side, across, along);
        if (kitchenLane) kitchenLaneWindow(timberwork, across, along);
        else timberwork.block(timber, side * (across + 0.05), 2.01, along, 0.19, 1.37, 1.19);
        for (const leaf of [-1, 1]) {
          const center = along + leaf * 0.86;
          const inset = kitchenLane ? (leaf === sign ? 0.094 : 0.057) : 0;
          louvres(
            timberwork,
            dressed ? paintwork : smoke ? 0x607365 : oak,
            (u, v, d) => [
              side * (across + 0.135 + 0.098 * d - 0.5 * inset * (1 - leaf * u)),
              2.01 + v * 0.68,
              center + u * 0.24,
            ],
            opening ? 11 : dressed ? 9 : 7,
          );
          if (dressed) {
            for (const edge of [-0.22, 0.22])
              timberwork.block(
                paintwork,
                side * (across + 0.2 - inset * (0.5 - (leaf * edge) / 0.48)),
                2.01,
                center + edge,
                0.08,
                1.36,
                0.06,
              );
          }
        }
        if (smoke && sign === side) {
          windows.block(0xed883b, side * (across + 0.16), 2.01, along, 0.06, 1.08, 0.87);
          lamp(walls.point([side * (across + 0.45), 2.01, along]));
        }
        timberwork.block(
          timber,
          side * (across + 0.21),
          2.01,
          along,
          0.08,
          kitchenLane ? 1.39 : 1.24,
          0.09,
        );
        timberwork.block(timber, side * (across + 0.21), 2.13, along, 0.08, 0.09, 1.12);
      }
      if (!active) timberwork.block(iron, door, 1.19, front, 1.58, 2.51, 0.21);
      const leaf = active ? new Carving() : timberwork;
      if (active) {
        shelter.threshold = threshold;
        shelter.yaw = yaw;
        leaf.section(current);
        leaf.at(origin, yaw);
        timberwork.block(plaster, door, (tall + 2.29) / 2, front + 0.37, 1.47, tall - 2.29, 0.47);
        timberwork.block(0x211b18, door, 1.37, front + 2.46, 1.43, 2.47, 0.16);
        timberwork.block(0x533b2b, door, 0.1, front + 1.15, 1.46, 0.28, 2.57);
        timberwork.block(timber, door, 2.29, front, 1.69, 0.16, 0.31);
        for (const sign of [-1, 1]) {
          timberwork.block(0x392921, door + sign * 0.67, 1.27, front + 1.21, 0.11, 2.18, 2.52);
          timberwork.block(0x523b2c, door + sign * 0.69, 1.16, front - 0.04, 0.17, 2.42, 0.25);
          timberwork.block(0x392517, door + sign * 0.46, 0.42, front + 1.25, 0.09, 0.42, 0.21);
        }
        timberwork.block(0x38241a, door + 0.1, 0.66, front + 1.25, 1.14, 0.11, 0.29);
        timberwork.block(0x251c19, door, 1.39, front + 2.14, 1.39, 0.23, 0.42);
        for (let coal = 0; coal < 11; coal++) {
          const center = door + 0.098 * (coal - 5);
          windows.lathe(
            coal % 3 ? 0xd25918 : 0xff9631,
            center,
            front + 1.96,
            [
              [0.29, 0.1],
              [0.47, 0.077],
              [0.76 + Math.sin(coal * 2.7) * 0.24, 0, 0, 0.061],
            ],
            5,
          );
        }
        for (let board = -2; board <= 2; board++)
          timberwork.block(
            board % 2 ? 0x52331e : 0x38231b,
            door + board * 0.26,
            0.242,
            front + 1.14,
            0.251,
            0.02,
            2.45,
          );
        const arm = new Carving();
        arm.section(current);
        arm.at(origin, yaw);
        arm.beam(
          0x586054,
          [door + 0.6, 1.55, front + 0.28],
          [door + 0.39, 1.14, front + 0.14],
          0.18,
          0.18,
        );
        arm.beam(
          0x536158,
          [door + 0.39, 1.14, front + 0.14],
          [door + 0.14, 1.19, front - 0.21],
          0.142,
          0.15,
        );
        arm.beam(
          0xc39b63,
          [door + 0.2, 1.18, front - 0.13],
          [door + 0.161, 1.185, front - 0.19],
          0.155,
          0.165,
        );
        arm.lathe(
          0xbd8158,
          door + 0.11,
          front - 0.24,
          [
            [1.13, 0.035],
            [1.16, 0.067, 0.082],
            [1.215, 0.045, 0.064],
          ],
          7,
        );
        for (let finger = 0; finger < 4; finger++) {
          const depth = front - 0.298 + finger * 0.03;
          arm.beam(
            0xce8e62,
            [door + 0.09, 1.16, depth],
            [door + 0.012 + Math.abs(finger - 1) * 0.011, 1.135 - finger * 0.008, depth - 0.032],
            0.027,
            0.022,
          );
        }
        arm.beam(
          0xd59b6b,
          [door + 0.113, 1.198, front - 0.25],
          [door + 0.051, 1.216, front - 0.338],
          0.042,
        );
        const sleeve = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
        sleeve.positionNode = positionLocal
          .add(vec3(-Math.sin(yaw), 0, Math.cos(yaw)).mul(shelter.hand.oneMinus().mul(1.12)))
          .mul(standing);
        Object.assign(sleeve, { emissiveNode: vec3(0.12, 0.032, 0.006).mul(shelter.hand) });
        ctx.scene.add(arm.mesh(sleeve));
        leaf.block(timber, door, 1.25, front - 0.146, 1.24, 1.94, 0.025);
      }
      for (let board = -2; board <= 2; board++)
        leaf.block(
          board % 2 ? oak : timber,
          -across * 0.45 + board * 0.245,
          active ? 1.25 : 1.07,
          front + side * 0.12,
          0.236,
          active ? 1.94 : 2.23,
          0.11,
        );
      // Keep all the ironwork on the leaf, including the refuge's swinging door.
      const metal = shop?.item === 'food' ? brass : 0x948879;
      for (const level of [0.42, 1.87]) {
        leaf.block(iron, door, level, front + side * 0.19, 1.21, 0.092, 0.1);
        for (const offset of [-0.49, 0.49]) {
          const x = door + offset;
          const z = front + side * 0.239;
          const tip: Point = [x, level, z + side * 0.029];
          for (const sign of [-1, 1]) {
            const edge: Point = [x + sign * 0.043, level, z];
            leaf.face(metal, edge, [x, level + sign * side * 0.041, z], tip);
            leaf.face(metal, edge, tip, [x, level - sign * side * 0.041, z]);
          }
        }
      }
      const latch = door + 0.39;
      leaf.block(iron, latch, 1.19, front + side * 0.19, 0.15, 0.32, 0.044);
      if (shop?.item === 'timber') {
        // Timber stores use a heavy bolt. Food stalls have brass pulls, other doors iron.
        leaf.block(metal, latch - 0.052, 1.19, front + side * 0.24, 0.49, 0.055, 0.065);
        for (const offset of [-0.18, 0.12])
          leaf.block(iron, latch + offset, 1.19, front + side * 0.226, 0.05, 0.14, 0.12);
        leaf.block(metal, latch, 1.19, front + side * 0.29, 0.056, 0.062, 0.115);
      } else {
        for (const height of [1.08, 1.3])
          leaf.block(metal, latch, height, front + side * 0.25, 0.075, 0.056, 0.125);
        leaf.lathe(
          metal,
          latch,
          front + side * 0.29,
          [
            [1.08, 0.036],
            [1.19, 0.023],
            [1.3, 0.036],
          ],
          7,
        );
      }
      const pane = across * 0.43;
      if (active) {
        const swing = (
          wood: Carving,
          across: number,
          depth: number,
          angle: ReturnType<typeof uniform<'float'>>,
        ) => {
          const hinge = vec3(...walls.point([across, 0, depth]));
          const relative = positionLocal.sub(hinge);
          const surface = new MeshLambertNodeMaterial({ vertexColors: true, side: DoubleSide });
          surface.positionNode = hinge
            .add(
              vec3(
                relative.x.mul(angle.cos()).sub(relative.z.mul(angle.sin())),
                relative.y,
                relative.z.mul(angle.cos()).add(relative.x.mul(angle.sin())),
              ),
            )
            .mul(standing);
          const mesh = wood.mesh(surface);
          mesh.receiveShadow = true;
          ctx.scene.add(mesh);
        };
        swing(leaf, door - 0.61, front - 0.12, shelter.door);
        const shutter = new Carving();
        shutter.section(current);
        shutter.at(origin, yaw);
        for (let board = 0; board < 5; board++)
          shutter.block(
            board % 2 ? oak : timber,
            pane + 0.44 - board * 0.22,
            2.02,
            front - 0.31,
            0.215,
            1.35,
            0.12,
          );
        for (const height of [1.54, 2.46])
          shutter.block(iron, pane, height, front - 0.38, 1.12, 0.1, 0.09);
        swing(shutter, pane + 0.57, front - 0.32, shelter.shutter);
      }
      timberwork.block(timber, -across * 0.45, 2.58, front + side * 0.37, 2.15, 0.2, 1.16);
      timberwork.block(iron, -across * 0.45, 2.73, front + side * 0.37, 2.26, 0.15, 1.29);
      if (active) {
        for (let plank = -2; plank <= 2; plank++)
          timberwork.block(
            plank % 2 ? 0x63452f : 0x795b40,
            door + plank * 0.36,
            0.124 + Math.abs(plank) * 0.006,
            front - 0.53,
            0.354,
            0.226,
            0.93,
          );
      } else timberwork.block(oak, door, 0.13, front + side * 0.53, 1.81, 0.23, 0.93);
      if (loading) {
        loadingBay(timberwork, cloth, pane, front, tall + (ridge - tall) * 0.36);
        continue;
      }
      if (!serving) {
        for (const leaf of [-1, 1]) {
          if (active && leaf === 1) continue;
          const ajar = leaf === side && (smoke || side < 0);
          const turn = ajar ? -leaf * side * 1.95 : 0;
          const hinge = pane + leaf * (0.61 + 0.27 * Math.cos(turn));
          const offset = front + side * (ajar ? 0.43 : 0);
          timberwork.block(oak, hinge, 2.02, offset, 0.54, 1.47, 0.18, turn);
          for (const level of [1.55, 2.48])
            timberwork.block(timber, hinge, level, offset + side * 0.1, 0.54, 0.094, 0.12, turn);
        }
        // Market houses already have a loft window, so leave the opening clear.
        if (!loftWindow) {
          timberwork.block(timber, 0, tall + 1.3, front + side * 0.23, 1.22, 1.52, 0.22);
          for (let louvre = 0; louvre < 6; louvre++)
            timberwork.block(
              oak,
              0,
              tall + 0.76 + louvre * 0.21,
              front + side * 0.37,
              1.04,
              0.13,
              0.12,
            );
        }
        timberwork.block(timber, pane, 2.02, front, 1.27, 1.53, 0.18);
        if (side === (smoke ? 1 : -1)) {
          windows.block(smoke ? torch : 0xbb6322, pane, 2.02, front + side * 0.11, 0.93, 1.14, 0.1);
          if (!active && (balcony || lotId === undefined || !ctx.sim.year.household))
            lamp(walls.point([pane, 2.02, front + side * 0.49]));
        }
        timberwork.block(timber, pane, 2.02, front + side * 0.19, 0.083, 1.3, 0.09);
        timberwork.block(timber, pane, 2.12, front + side * 0.19, 1.02, 0.092, 0.09);
        timberwork.block(oak, pane, 1.33, front + side * 0.17, 1.5, 0.15, 0.44);
      }
      if (loftWindow) {
        if (serving) {
          // Consume the displaced sill planter's palette and positions, so
          // every tile retains its established colour.
          for (let i = 0; i < 1 + 27 * 3; i++) finish();
        } else {
          const sill = front + side * 0.47;
          timberwork.block(0x743923, pane, 1.21, sill, 1.67, 0.29, 0.44);
          for (const y of [1.08, 1.33]) timberwork.block(0xb87242, pane, y, sill, 1.76, 0.06, 0.48);
          const petals = [0xfbd9a6, 0xbe4363, 0xff9c25, 0xac74d6][Math.floor(finish() * 4)];
          if (!opening) {
            // Root each garden in the sill, facing away from the wall.
            timberwork.at(walls.point([pane, 1.34, sill]), yaw + (side < 0 ? Math.PI : 0));
            windowGarden(timberwork, 0, 0, 0, 5, 2183 + (lotId ?? 0) * 19 + side);
            timberwork.at(origin, yaw);
          } else
            for (let i = 0; i < 27; i++) {
              const x = pane + (finish() - 0.5) * 1.52,
                z = sill + side * (finish() - 0.28) * 0.48;
              const y = 1.34 + finish() * 0.17;
              timberwork.lathe(
                i % 2 ? 0x607629 : 0x92a32f,
                x,
                z,
                [
                  [1.26, 0.035],
                  [y - 0.04, 0.143],
                  [y + 0.08, 0.02],
                ],
                5,
              );
              if (i % 3)
                timberwork.lathe(
                  i % 4 ? petals : 0xffefc2,
                  x,
                  z,
                  [
                    [y, 0.02],
                    [y + 0.1, 0.088],
                    [y + 0.13, 0],
                  ],
                  5,
                );
            }
        }
        if (dressed && side === 1) {
          // These street houses share the kitchen's sun-bleached limestone,
          // painted shutters and climbing vines. Keep all detail above the footing.
          const age = dice(519 + Math.round(origin[0]));
          const stonework = [0x90806a, 0xb29a7c, 0x9f8b76, 0xb7a58f];
          for (const sign of [-1, 1]) {
            const x = sign * across;
            const courses = Math.floor((tall - 1.1) / (opening ? 0.34 : 0.45));
            const rise = (tall - 1.1) / courses;
            for (let n = 0; n < courses; n++) {
              const span = n % 2 ? 0.35 : 0.52;
              const hue = stonework[Math.floor(age() * stonework.length)];
              const depth = 0.34 + age() * 0.1;
              if (laneRoof && sign === 1) continue;
              timberwork.block(
                hue,
                x - sign * (span / 2 - 0.17),
                1.06 + (n + 0.5) * rise,
                front - 0.07 - (n % 2) * 0.08,
                span,
                rise - 0.018,
                depth,
              );
            }
            const rafters = opening ? 10 : 6;
            for (let n = 0; n <= rafters; n++)
              timberwork.block(
                0x704a34,
                x + sign * 0.3,
                tall - 0.52,
                end * ((2 * n) / rafters - 1),
                0.74,
                0.15,
                0.14,
              );
          }
          const greens = [0x343f1a, 0x555b26, 0x444b1e, 0x75732f, 0x858043];
          if (laneRoof) kitchenLaneVine(timberwork, front, tall);
          const clusters = laneRoof ? 0 : opening ? 34 : road ? 15 : 9;
          const leaves = opening ? 14 : 8;
          for (let i = 0; i < clusters; i++) {
            const u = i / (clusters - 1);
            const x = (u - 0.5) * width;
            const fall = 0.18 + (0.58 + 1.54 * Math.abs(2 * u - 1)) * age();
            const start = tall + 0.12;
            const depth = front + 0.21 + age() * 0.14;
            const bend = (age() - 0.5) * 0.43;
            const vine = (t: number): Point => [
              x + bend * t + 0.07 * Math.sin(6 * t + i),
              start - fall * t,
              depth + 0.07 * Math.sin(5 * t),
            ];
            if (opening && fall > 0.7) {
              timberwork.beam(0x483922, vine(0), vine(0.5), 0.024);
              timberwork.beam(0x483922, vine(0.5), vine(1), 0.018);
            } else if (fall > 0.7) {
              for (const t of [0, 0.5]) {
                const [a, b, c] = vine(t),
                  [d, e, f] = vine(t + 0.5);
                timberwork.face(
                  0x483922,
                  [a - 0.013, b, c],
                  [a + 0.013, b, c],
                  [d + 0.01, e, f],
                  [d - 0.01, e, f],
                );
              }
            }
            for (let j = 0; j < leaves; j++) {
              const [a, b, c] = vine(j / leaves);
              const r = 0.048 + age() * 0.052;
              const tilt = (j % 2 ? -1 : 1) * r * (0.7 + age());
              const green = greens[Math.floor(age() * greens.length)];
              timberwork.shadedQuad(
                green,
                [a, b, c],
                [a + tilt + r, b - r, c + r],
                [a + tilt * 1.5, b - r * 2.5, c + r * 1.7],
                [a + tilt - r, b - r, c + r * 0.52],
                0.55,
                1.18,
              );
            }
          }
        }
        const loft = tall + (ridge - tall) * 0.36;
        timberwork.block(timber, 0, loft, front, 1.34, 1.52, 0.24);
        timberwork.block(0x241d24, 0, loft, front + side * 0.14, 1.04, 1.24, 0.09);
        timberwork.block(oak, 0, loft - 0.76, front + side * 0.15, 1.65, 0.15, 0.56);
        const shutter = dressed ? paintwork : smoke ? 0x397064 : 0x734633;
        for (const hand of [-1, 1]) {
          timberwork.block(shutter, hand * 0.89, loft, front + side * 0.15, 0.48, 1.3, 0.12);
          for (const y of [-0.4, 0.4])
            timberwork.block(timber, hand * 0.89, loft + y, front + side * 0.24, 0.5, 0.07, 0.08);
        }
        timberwork.block(oak, 0, loft, front + side * 0.21, 0.08, 1.32, 0.07);
        timberwork.block(oak, 0, loft, front + side * 0.21, 1.16, 0.08, 0.07);
        // Two opposite gables mark the Watch line without narrowing the wagon road.
        if (side === 1 && (lotId === 3 || lotId === 4)) {
          const y = tall + (ridge - tall) * 0.2;
          for (const hand of [-1, 1]) {
            const x = hand * across * 0.61;
            const z = front + 0.72;
            const hem = y - 3.23;
            timberwork.block(timber, x, y, front + 0.36, 0.17, 0.18, 0.97);
            timberwork.block(brass, x, y, z, 1.38, 0.09, 0.1);
            const point = (u: number, v: number): Point => [x + u, y - v, z + v * 0.055];
            for (const s of [-1, 1]) {
              const edge = s * 0.54;
              cloth.shadedQuad(
                0xa53226,
                point(edge, 0),
                point(edge, 0.88),
                point(0, 0.38),
                point(0, 0),
                0.68,
                1.16,
              );
              cloth.face(
                0xecba62,
                point(edge, 0.88),
                point(edge, 1.12),
                point(0, 0.62),
                point(0, 0.38),
              );
              cloth.shadedQuad(
                0xa53226,
                point(edge, 1.12),
                point(edge, hem),
                point(0, hem - 0.38),
                point(0, 0.62),
                0.87,
                1.16,
              );
              cloth.face(
                0xecba62,
                point(edge, 0),
                point(s * 0.6, 0),
                point(s * 0.6, hem),
                point(edge, hem),
              );
            }
          }
        }
        if (side === 1 && (lotId === 6 || depot)) {
          // Sawmill lifting arm over the loading loft.
          const y = ridge - 0.62;
          timberwork.block(oak, 0, y, front + 0.61, 0.26, 0.32, 2.62);
          timberwork.beam(timber, [0, y - 1.43, front], [0, y, front + 1.38], 0.21);
          timberwork.block(iron, 0, y, front + 1.62, 0.32, 0.38, 0.21);
          const fall = y - loft;
          timberwork.block(trim, 0, y - fall / 2, front + 1.62, 0.06, fall, 0.06);
          for (const x of [-0.63, 0.63])
            timberwork.beam(trim, [0, loft, front + 1.62], [x, loft - 0.62, front + 1.62], 0.074);
          for (let i = 0; i < 3; i++)
            timberwork.block(
              i === 1 ? oak : 0xc68c50,
              0,
              loft - 0.63 - i * 0.16,
              front + 1.62,
              2.52,
              0.15,
              0.49,
            );
          for (const x of [-0.63, 0.63])
            timberwork.block(iron, x, loft - 0.79, front + 1.62, 0.09, 0.5, 0.53);
        }
      }
      if (dressed) {
        // The side facing the player after the turn has no shop sign or front step.
        // Keep the sill and exposed rubble above the collision cross section.
        const x = side * (across + 0.1);
        for (const hand of [-1, 1]) {
          timberwork.block(0x9b805e, x, 1.27, hand * end * 0.53, 0.46, 0.13, 1.48);
          for (let row = 0; row < 3; row++) {
            const z = hand * (end - 0.21);
            const span = 0.36 + weather() * 0.33;
            if (laneRoof && side === 1) continue;
            timberwork.block(
              row % 2 ? 0xa48a6d : 0xb7a186,
              x,
              1.22 + row * 0.31,
              z + hand * (0.35 - span / 2),
              0.19,
              0.287,
              span,
            );
          }
        }
      }
      const eave = side * eaveReach;
      const pitch = (ratio: number, edge: number): Point => [
        eave * ratio,
        deckHeight(ratio),
        edge * (end + 0.64) - 0.5 * (edge + 1) * (vergeInset + retreat(ratio)),
      ];
      for (let row = 0; row < 12; row++) {
        const high = course(row);
        const low = course(row + 1);
        if (loftWindow) {
          const count = Math.ceil((length + 1.28) / (terrace ? 0.28 : market ? 0.56 : 0.78));
          for (let i = 0; i <= count; i++) {
            const left = Math.max(-1, -1 + (2 * (i - (terrace ? 0 : row % 2) * 0.5)) / count);
            const right = Math.min(1, left + (!terrace && i === 0 && row % 2 ? 1 : 2) / count);
            if (left >= right) continue;
            const tile = tiles[Math.floor(finish() * tiles.length)];
            const a = pitch(low, left),
              b = pitch(low, right);
            a[1] += 0.045;
            b[1] += 0.045;
            if (terrace) {
              const center = (left + right) / 2;
              const top = pitch(high, center),
                bottom = pitch(low, center);
              top[1] += 0.05;
              bottom[1] += 0.095;
              if (laneRoof) {
                // Match the two ends of each roll down the fall of the roof.
                // Keep both channel edges seated on the existing deck.
                const roll = Math.sin(i * 79 + row * 37);
                const lean = 0.031 * Math.sin(i * 2.71 + side);
                top[2] += lean;
                bottom[2] += lean;
                top[1] += 0.014 + 0.011 * roll;
                bottom[1] += 0.016 + 0.015 * roll;
                // Streaks collect down adjacent channels below the ridge.
                const stain = 0.83 + 0.17 * Math.sin(i * 0.91 + side + high);
                const heel = (0.32 + 0.09 * roll) * stain;
                const crown = (1.19 + 0.09 * roll) * stain;
                roofs.shadedQuad(tile, pitch(high, left), top, bottom, a, 0.11, heel, crown, 0.34);
                roofs.shadedQuad(tile, top, pitch(high, right), b, bottom, heel, 0.13, 0.39, crown);
              } else {
                roofs.face(tile, pitch(high, left), top, bottom, a);
                roofs.face(tile, top, pitch(high, right), b, bottom);
              }
              roofs.face(tile, a, bottom, b);
            } else {
              if (roof !== slate) rolls.push(roofs.indexCount);
              // Bake the shadow from the course above into its actual overlap.
              const cover = row === 0 ? 0.43 : 0.62;
              roofs.shadedQuad(tile, pitch(high, right), b, a, pitch(high, left), cover, 1.14);
            }
            roofs.face(terrace ? 0x613222 : roof, a, b, pitch(low, right), pitch(low, left));
          }
        } else roofs.face(roof, pitch(high, -1), pitch(high, 1), pitch(low, 1), pitch(low, -1));
        const lip = (edge: number): Point => {
          const point = pitch(low, edge);
          point[1] -= 0.069;
          return point;
        };
        roofs.face(iron, pitch(low, -1), pitch(low, 1), lip(1), lip(-1));
      }
      for (const sign of [-1, 1]) {
        const bend = laneRoof && sign === 1 ? knee : 0;
        if (bend) timberwork.beam(timber, pitch(0, sign), pitch(bend, sign), 0.2);
        timberwork.beam(timber, pitch(bend, sign), pitch(0.64, sign), 0.29);
        timberwork.beam(timber, pitch(0.64, sign), pitch(1, sign), 0.29);
      }
      timberwork.block(
        timber,
        eave,
        tall - 0.43,
        -vergeInset / 2,
        0.24,
        0.27,
        length + 1.47 - vergeInset,
      );
    }
    // Both Watch gables carry the red and gold directly above their standards.
    // Keep the cart and its witnesses clear of even the centre of the cord.
    const watchGable = !!kitchen && (lotId === 3 || lotId === 4);
    if ((terrace && lotId === 0) || watchGable) {
      const knee = watchGable ? 0.4 : 0.64;
      const run = eaveReach * knee;
      const top = deckHeight(knee);
      const tie = end + 1.01;
      for (const hand of [-1, 1])
        timberwork.block(oak, hand * run, top, end + 0.93, 0.09, 0.15, 0.74);
      const line = (u: number): Point => [
        run * (2 * u - 1),
        top - 0.34 * Math.sin(u * Math.PI),
        tie,
      ];
      // Leave cord past each peg so gusts cannot open a gap at either end.
      for (const hand of [-1, 1])
        cloth.beam(timber, [hand * run, top, tie], [hand * (run + 0.24), top, tie], 0.028);
      for (let i = 0; i < 13; i++) {
        const a = line(i / 13);
        const b = line((i + 1) / 13);
        cloth.beam(timber, a, b, 0.028);
        if (i % 2 === 0) continue;
        const [x, y, z] = line((i + 0.5) / 13);
        const hue = watchGable
          ? [0xa53226, 0xecba62][(i >> 1) % 2]
          : [0xb04a2a, 0xe7be72, 0x376167, 0x973327][(i >> 1) % 4];
        cloth.face(hue, a, b, [x, y - 0.37, z + 0.075]);
      }
    }
    timberwork.block(
      timber,
      0,
      ridge + 0.26,
      -ridgeInset / 2,
      0.35,
      0.32,
      length + 1.77 - ridgeInset,
    );
    if (laneRoof) {
      // The same three heights return across the hip. Each row widens
      // toward the tie, leaving the diagonal cuts under clay caps.
      const fall = (r: number, u: number, lift = 0): Point => [
        eaveReach * r * u,
        deckHeight(r) + lift,
        end + 0.64 - vergeInset - retreat(r),
      ];
      for (let row = 0; row < 3; row++) {
        const top = course(row);
        const toe = course(row + 1);
        const rolls = 3 * (row + 1);
        for (let i = 0; i < rolls; i++) {
          const a = (2 * i) / rolls - 1;
          const b = (2 * (i + 1)) / rolls - 1;
          const mid = (a + b) / 2;
          const heel = fall(top, mid, 0.052);
          const lip = fall(toe, mid, 0.098);
          const tile = tiles[(i * 5 + row) % tiles.length];
          const l = fall(toe, a, 0.044);
          const r = fall(toe, b, 0.044);
          roofs.shadedQuad(tile, fall(top, a), heel, lip, l, 0.19, 0.42, 1.12, 0.47);
          roofs.shadedQuad(tile, heel, fall(top, b), r, lip, 0.42, 0.19, 0.47, 1.12);
          roofs.face(tile, l, lip, r);
          roofs.face(0x613222, l, r, fall(toe, b), fall(toe, a));
        }
        for (const sign of [-1, 1]) {
          const cover = (ratio: number, lift: number): Point[] => {
            const [x, y, z] = fall(ratio, sign, lift);
            return [
              [x - sign * 0.125, y, z + 0.125],
              [x, y + 0.145, z],
              [x + sign * 0.125, y, z - 0.125],
            ];
          };
          const heel = cover(top, 0.026);
          const lip = cover(toe, 0.059);
          const clay = tiles[(row * 3) % tiles.length];
          for (let i = 0; i < 2; i++)
            roofs.shadedQuad(clay, heel[i], lip[i], lip[i + 1], heel[i + 1], 0.31, 1.0);
          roofs.face(0x613222, ...lip);
        }
      }
      // Lapped ridge covers sit on the existing square timber. Close the
      // exposed ends so both directions show clay at the gable.
      const span = length + 1.81 - ridgeInset;
      const count = Math.ceil(span / 0.61);
      // A shared joint seats both pieces without a gap, even where the
      // clay has slumped. Keep the original gable ends and crown height.
      const cap = (joint: number, lip: number): Point[] => {
        const end = joint === 0 || joint === count;
        const z =
          span * (joint / count - 0.5) - ridgeInset / 2 + (end ? 0 : 0.053 * Math.sin(joint * 4.2));
        const shoulder = 0.205 + 0.015 * Math.sin(joint * 2.7);
        const height = ridge + 0.45 + lip - 0.013 * Math.abs(Math.sin(joint * 1.3));
        return [
          [-0.25, ridge + 0.26, z],
          [-shoulder, height, z],
          [0, height + 0.06, z],
          [shoulder, height, z],
          [0.25, ridge + 0.26, z],
        ];
      };
      for (let i = 0; i < count; i++) {
        const heel = cap(i, 0);
        const mouth = cap(i + 1, 0.034);
        const hue = tiles[(i * 3) % tiles.length];
        for (let j = 0; j < heel.length - 1; j++) {
          const a = j === 0 ? 0.42 : 1;
          const b = j === 3 ? 0.42 : 1;
          roofs.shadedQuad(
            hue,
            heel[j],
            mouth[j],
            mouth[j + 1],
            heel[j + 1],
            0.29 * a,
            a,
            b,
            0.29 * b,
          );
        }
        if (i === 0) roofs.face(0x68321f, ...heel);
        roofs.face(0x68321f, ...mouth.reverse());
      }
    }
    const chimney = ridge + 1.49;
    // Vent the east yard house on the far pitch. Keep the striped gate
    // and its foot traffic clear when looking back along the lane.
    const flueX = lotId === 7 ? -1 : 1;
    if (bakehouse) bakehouseFlue(walls, (u) => deckHeight(u / eaveReach));
    else {
      walls.block(ashlar, flueX, chimney - 1.82, -end * 0.46, 0.83, 3.64, 0.89);
      if (market && lotId === 1) {
        walls.block(trim, 1, chimney, -end * 0.46, 1.65, 0.27, 1.06);
        for (const x of [0.61, 1.39]) {
          walls.lathe(
            0xb55931,
            x,
            -end * 0.46,
            [
              [chimney + 0.1, 0.35],
              [chimney + 0.68, 0.24],
              [chimney + 0.75, 0.33],
              [chimney + 0.92, 0.32],
              [chimney + 0.92, 0.22],
            ],
            10,
          );
          walls.lathe(
            iron,
            x,
            -end * 0.46,
            [
              [chimney + 0.92, 0.22],
              [chimney + 0.53, 0],
            ],
            10,
          );
        }
      } else if (market && road) {
        veraFlue(walls, trim, flueX, chimney, -end * 0.46);
      } else {
        walls.block(trim, flueX, chimney, -end * 0.46, 1.02, 0.27, 1.06);
        walls.block(iron, flueX, chimney + 0.14, -end * 0.46, 0.71, 0.17, 0.73);
      }
    }
    for (const side of [-1, 1]) {
      for (const level of [0.3, 0.71, 1.12]) {
        timberwork.lathe(
          level === 0.71 ? timber : oak,
          side * (across + 0.62),
          -end + 0.39,
          [
            [level - 0.22, 0.41],
            [level, 0.48],
            [level + 0.13, 0.44],
            [level + 0.18, 0],
          ],
          9,
        );
      }
    }
    if (smoke) flues.push(fitting(walls.point([flueX, chimney + 0.19, -end * 0.46])));
  }

  function tower(
    east: number,
    north: number,
    radius: number,
    height: number,
    stone = ashlar,
    coping = trim,
  ) {
    const sides = radius > 5 ? 16 : 12;
    const top = radius + 0.68;
    section([...walls.point([east, height + 2, north]), top]);
    walls.lathe(
      stone,
      east,
      north,
      [
        [-3, radius + 1.28],
        [2, radius + 0.86],
        [3.5, radius],
        [3.5, radius - 0.75],
      ],
      sides,
    );
    walls.lathe(
      coping,
      east,
      north,
      [
        [3.28, radius],
        [3.5, radius + 0.23],
        [3.76, radius + 0.23],
        [3.88, radius],
        [3.88, radius - 0.75],
      ],
      sides,
    );
    stair(walls, timberwork, windows, east, north, radius + 0.13, 3.88, true);
    walls.lathe(
      stone,
      east,
      north,
      [
        [3.5, radius],
        [height - 2.5, radius],
        [height - 1.6, top],
        [height, top],
        [height, top - 0.88],
      ],
      sides,
    );
    stair(walls, timberwork, windows, east, north, top, height, false);
    for (const level of [height - 2.6, height - 0.18]) {
      const lip = level === height - 0.18 ? top : radius;
      walls.lathe(
        coping,
        east,
        north,
        [
          [level - 0.22, lip],
          [level, lip + 0.23],
          [level + 0.26, lip + 0.23],
          [level + 0.38, lip],
        ],
        sides,
      );
    }
    for (let index = 0; index < sides; index++) {
      const angle = (tau * (index + 0.5)) / sides;
      const offset = (reach: number) =>
        [east + Math.cos(angle) * reach, north + Math.sin(angle) * reach] as const;
      const [rim, edge] = offset(top - 0.51);
      walls.block(stone, rim, height + 0.67, edge, 1.09, 1.56, (top * 3.25) / sides, angle);
      walls.block(coping, rim, height + 1.48, edge, 1.23, 0.19, (top * 3.25) / sides + 0.16, angle);
      const [buttress, flank] = offset(radius * Math.cos(Math.PI / sides));
      walls.block(stone, buttress, height - 2.31, flank, 1.07, 1.87, 0.58, angle);
      if (index % 2) {
        const scale = radius > 6 ? 1.52 : 1;
        const [foot, toe] = offset(radius + 0.38);
        walls.block(
          stone,
          foot,
          height * 0.39,
          toe,
          scale * 1.36,
          height * 0.81,
          scale * 1.1,
          angle,
        );
        for (const level of [height * 0.29, height * 0.59, height * 0.79]) {
          walls.block(coping, foot, level, toe, scale * 1.58, 0.39, scale * 1.33, angle);
        }
        walls.lathe(
          stone,
          foot,
          toe,
          [
            [height * 0.79, scale * 0.83],
            [height - 2, scale * 0.28],
          ],
          6,
          angle,
        );
        continue;
      }
      for (let level = height - 5.7; level > 3.8; level -= 6.4) {
        const high = radius > 6 && level > height * 0.65;
        const tall = high ? 4 : 2.3;
        timberwork.block(iron, buttress, level, flank, 0.31, tall, high ? 1.35 : 0.73, angle);
        if (random() > (high ? 0.74 : 0.8) && stone !== basalt) {
          windows.block(
            stone === basalt ? 0xff490e : torch,
            buttress,
            level,
            flank,
            0.37,
            tall * 0.56,
            high ? 0.79 : 0.29,
            angle,
          );
          if (high) {
            timberwork.block(iron, buttress, level, flank, 0.41, tall, 0.13, angle);
            lamp(
              walls.point([
                buttress + Math.cos(angle) * 0.55,
                level,
                flank + Math.sin(angle) * 0.55,
              ]),
            );
          }
        }
        walls.block(
          coping,
          buttress,
          level - tall / 2,
          flank,
          0.61,
          0.24,
          high ? 1.98 : 1.22,
          angle,
        );
        walls.block(
          stone,
          buttress,
          level + tall / 2,
          flank,
          0.61,
          0.29,
          high ? 1.98 : 1.22,
          angle,
        );
      }
    }
  }

  const basalt = 0x393b43;
  for (const side of ['player', 'enemy'] as const) {
    const origin = ctx.toWorld(keeps[side]).toArray();
    const yaw = side === 'player' ? -Math.PI / 2 : Math.PI / 2;
    const dusk = side === 'enemy';
    origin[0] += dusk ? 37 : -37;
    const dye = dusk ? 0xad1421 : 0x15477e;
    const stone = dusk ? basalt : 0xb2ada1;
    const coping = dusk ? 0x74564a : 0xd1c3aa;
    const crest = dusk ? 0x211b1d : 0xeee3c4;
    // Repeat the granary's wheat device at the keep, low enough for riders to read.
    const grainShield = (x: number, y: number, z: number, size: number) => {
      const point = (u: number, v: number, d: number): Point => [x + size * u, y + size * v, z + d];
      for (const s of [-1, 1]) {
        const rim = [
          [0, 0.67],
          [0.49, 0.55],
          [0.46, -0.19],
          [0.29, -0.47],
          [0, -0.69],
        ];
        for (let i = 1; i < rim.length; i++) {
          const [a, b] = rim[i - 1],
            [c, d] = rim[i];
          const start = point(s * a, b, 0),
            end = point(s * c, d, 0);
          timberwork.face(dye, start, end, point(0, 0, 0.095));
          timberwork.beam(brass, start, end, 0.055 * size);
        }
        for (let i = 0; i < 3; i++) {
          const h = i * 0.17 - 0.19;
          timberwork.face(
            brass,
            point(0, h, 0.114),
            point(s * 0.2, h + 0.1, 0.105),
            point(s * 0.24, h + 0.26, 0.085),
            point(s * 0.045, h + 0.16, 0.114),
          );
        }
      }
      timberwork.beam(brass, point(0, -0.41, 0.096), point(0, 0.4, 0.125), size * 0.053);
    };
    place(origin, yaw);
    walls.block(0x5b5651, 0, -0.21, -20, 62, 0.57, 36);
    for (const flank of [-1, 1]) {
      walls.block(stone, flank * 20, 0.18, -5, 20, 2.42, 4.8);
      walls.block(coping, flank * 20, 1.39, -5, 20, 0.23, 5.2);
      walls.block(stone, flank * 31, 0.18, -21, 4.8, 2.42, 25);
      walls.block(coping, flank * 31, 1.39, -21, 5.2, 0.23, 25);
    }
    const hanging = (east: number, top: number, north: number, width: number, drop: number) => {
      walls.block(iron, east, top, north, width * 2.5, 0.19, 0.19);
      for (let loop = -3; loop <= 3; loop++) {
        const anchor = (step: number): Point => [
          east + loop * width * 0.31,
          top - 0.14 + Math.cos((step * tau) / 12) * 0.28,
          north + Math.sin((step * tau) / 12) * 0.19,
        ];
        for (let step = 0; step < 12; step++)
          walls.beam(iron, anchor(step), anchor(step + 1), 0.084);
        walls.block(brass, east + loop * width * 0.31, top - 0.4, north + 0.18, 0.16, 0.19, 0.09);
      }
      const point = (across: number, down: number, lift = 0): Point => [
        east + across * width,
        top - 0.29 - drop * down - 0.23 * (1 - across ** 2) * Math.sin(down * Math.PI),
        north + Math.cos(across * 19 + down * 1.4) * (0.08 + down * 0.082) + lift + down * 0.26,
      ];
      for (let strip = -32; strip < 32; strip++) {
        const start = strip / 32;
        const end = start + 1 / 32;
        const length = (along: number) =>
          1 -
          (dusk ? 1 - Math.abs(along) : Math.abs(along)) * 0.18 -
          Math.abs(Math.sin(along * 37)) ** 14 * 0.11;
        const band = Math.abs(strip + 0.5);
        for (let row = 0; row < 12; row++) {
          const edge = (along: number, level: number) =>
            point(along, level / 12 - (1 - length(along)) * (level / 12) ** 3);
          const hue =
            band === 30.5 || band === 26.5 ? brass : band > 26.5 && band < 30.5 ? crest : dye;
          cloth.face(
            hue,
            edge(start, row),
            edge(end, row),
            edge(end, row + 1),
            edge(start, row + 1),
          );
        }
        if (strip % 2 === 0)
          cloth.beam(brass, point(start, 0.69, 0.04), point(end, 0.69, 0.04), 0.037);
        if (strip % 3 === 0)
          cloth.beam(
            crest,
            point(start, length(start) - 0.01),
            point(start + 0.014, length(start) + 0.024),
            0.034,
          );
      }
      const seal = (step: number, radius: number, lift: number) => {
        const angle = (step * tau) / 24;
        return point(
          Math.sin(angle) * radius,
          0.39 - (Math.cos(angle) * radius * width) / drop,
          lift,
        );
      };
      for (let step = 0; step < 24; step++) {
        cloth.face(
          brass,
          seal(step, 0.46, 0.21),
          seal(step + 1, 0.46, 0.21),
          seal(step + 1, 0.51, 0.21),
          seal(step, 0.51, 0.21),
        );
        if (dusk) {
          cloth.face(
            crest,
            point(0, 0.39, 0.23),
            seal(step, 0.435, 0.23),
            seal(step + 1, 0.435, 0.23),
          );
        } else if (step % 2 === 0) {
          cloth.face(
            crest,
            seal(step - 0.6, 0.51, 0.25),
            seal(step, step % 6 ? 0.64 : 0.82, 0.25),
            seal(step + 0.6, 0.51, 0.25),
          );
        }
      }
      for (const sign of [-1, 1]) {
        cloth.face(
          dusk ? brass : crest,
          point(0, dusk ? 0.37 : 0.22, 0.28),
          point(sign * 0.36, dusk ? 0.32 : 0.39, 0.28),
          point(0, 0.55, 0.28),
          point(sign * 0.12, 0.41, 0.28),
        );
      }
    };
    const hall = (east: number, north: number, width: number, depth: number, top: number) => {
      section([...walls.point([east, top + 2, north]), Math.hypot(width, depth) * 0.5]);
      walls.block(stone, east, top / 2 - 2, north, width, top + 4, depth);
      for (const level of [top * 0.42, top - 3, top]) {
        walls.block(coping, east, level, north, width + 1.3, 0.52, depth + 1.3);
        walls.block(stone, east, level - 0.54, north, width + 0.72, 0.61, depth + 0.72);
      }
      for (let face = 0; face < 4; face++) {
        const angle = (face * tau) / 4;
        const extent = face % 2 ? width : depth;
        const length = face % 2 ? depth : width;
        const count = Math.round(length / 5.3);
        const part = (
          batch: Carving,
          hue: number,
          along: number,
          height: number,
          offset: number,
          wide: number,
          tall: number,
          thick: number,
        ) => {
          const reach = extent / 2 + offset;
          batch.block(
            hue,
            east + along * Math.cos(angle) - reach * Math.sin(angle),
            height,
            north + along * Math.sin(angle) + reach * Math.cos(angle),
            wide,
            tall,
            thick,
            angle,
          );
        };
        for (let bay = 0; bay < count; bay++) {
          const start = length * (bay / count - 0.5);
          const mid = start + length / (2 * count);
          for (let step = 0; step < 3; step++) {
            const height = (top - 2) * (1 - step * 0.31);
            part(
              walls,
              stone,
              start,
              height / 2 - 1,
              0.24 + step * 0.73,
              1.52 + step * 0.4,
              height + 2,
              1.61,
            );
            part(walls, coping, start, height, 0.24 + step * 0.73, 1.81 + step * 0.4, 0.47, 1.82);
          }
          part(walls, stone, start, top + 0.86, 0, 2.08, 2.2, 1.91);
          part(walls, coping, start, top + 2, 0, 2.27, 0.28, 2.12);
          part(walls, stone, mid, top + 0.41, 0, 1.21, 1.2, 1.12);
          for (let level = top - 7; level > 3; level -= 7.4) {
            part(timberwork, iron, mid, level, 0, 1.64, 5, 0.28);
            const open = random();
            if (open > (level > 25 ? 0.87 : 0.72)) {
              part(windows, dusk ? 0xe95417 : 0xff953d, mid, level - 0.43, 0.17, 1.17, 2.69, 0.08);
              part(timberwork, oak, mid, level + 0.23, 0.26, 1.42, 0.21, 0.21);
              part(timberwork, oak, mid + 0.23, level, 0.28, 0.13, 3.89, 0.2);
            }
            for (const sign of [-1, 1]) {
              part(walls, stone, mid + sign * 0.99, level, 0.3, 0.49, 4.95, 1.13);
              part(
                timberwork,
                oak,
                mid + sign * (open > 0.72 ? 0.69 : 0.37),
                level,
                0.36,
                open > 0.72 ? 0.22 : 0.69,
                4.46,
                0.21,
              );
            }
            part(walls, coping, mid, level + 2.35, 0.24, 2.36, 0.55, 1.04);
            part(walls, coping, mid, level - 2.57, 0.12, 2.14, 0.32, 0.69);
          }
        }
      }
    };
    hall(-6, -31, 34, 19, 28);
    hall(-8, -32, 18, 15, dusk ? 38 : 43);
    for (const sign of [-1, 1]) {
      section([...walls.point([sign * 27, 12, -12]), 18]);
      walls.block(stone, sign * 21.8, 4, -5, 20, 13, 5);
      walls.block(stone, sign * 32, 3.7, -21, 5, 13, 32);
      walls.block(coping, sign * 21.8, 10.4, -5, 20, 0.49, 5.36);
      for (let index = 0; index < 9; index++) {
        walls.block(stone, sign * (12 + index * 2.4), 11.18, -3.4, 1.41, 1.39, 1);
        walls.block(stone, sign * 33.5, 10.7, -7 - index * 3.7, 1.7, 1.47, 1.86);
        if (index % 2) {
          walls.block(stone, sign * 34.7, 3.5, -7 - index * 3.7, 2.4, 11, 2.14);
          walls.block(coping, sign * 34.7, 9, -7 - index * 3.7, 2.6, 0.45, 2.39);
          walls.block(stone, sign * (12 + index * 2.4), 3.5, -2.2, 2, 11, 2.8);
        }
      }
      tower(sign * 11, -5, 6.7, 21, stone, coping);
      tower(sign * 30, -7, 6, 15, stone, coping);
      tower(sign * 30, -34, 6.9, sign === 1 ? 16 : 26, stone, coping);
      const high = dusk ? 49 : sign > 0 ? 32 : 37;
      hall(-6 + sign * 13, -28, 8, 12, high);
      if (dusk) {
        for (const flank of [-1, 1]) {
          walls.lathe(
            stone,
            -6 + sign * 13 + flank * 3,
            -28,
            [
              [high, 2.46, 6],
              [high + 4, 2.3, 5.5],
              [high + (sign === flank ? 11 : 6), 0.56, 4, sign * 1.5],
              [high + (sign === flank ? 11 : 6), 0, 0, sign * 1.5],
            ],
            4,
            Math.PI / 4,
          );
        }
      }
    }
    section([...walls.point([0, 14, -36]), 29]);
    walls.block(stone, 0, 5, -36, 58, 15, 4.6);
    walls.block(coping, 0, 12.46, -36, 58, 0.42, 4.95);
    for (let index = -10; index <= 10; index++) {
      walls.block(stone, index * 2.72, 13.29, -37.72, 1.52, 1.65, 1.07);
      if (index % 3 === 0) walls.block(stone, index * 2.72, 5.3, -38.39, 1.97, 13.1, 1.37);
    }
    section([...walls.point([0, 18, -6]), 9]);
    walls.block(stone, 0, 12.7, -6, 15, 9.6, 12);
    walls.block(coping, 0, 17.6, -6, 15.6, 0.51, 12.5);
    for (const sign of [-1, 1]) {
      walls.block(stone, sign * 5.7, 3.4, -6, 3.2, 10, 12);
      walls.block(coping, sign * 4.36, 2.5, 0.32, 1, 5.6, 1.23);
      grainShield(sign * 4.36, 2.27, 0.965, 0.92);
      const post = sign * 4.6;
      timberwork.block(iron, post, 3.62, 0.91, 0.29, 0.26, 1.85);
      timberwork.lathe(
        iron,
        post,
        1.72,
        [
          [3.47, 0.17],
          [3.92, 0.62],
          [4.08, 0.62],
          [4.16, 0.48],
        ],
        9,
      );
      timberwork.lathe(
        iron,
        post,
        1.72,
        [
          [5.14, 0.48],
          [5.27, 0.65],
          [5.72, 0.24],
          [5.92, 0],
        ],
        9,
      );
      for (let bar = 0; bar < 9; bar++) {
        const angle = (bar * tau) / 9;
        timberwork.block(
          iron,
          post + Math.cos(angle) * 0.52,
          4.61,
          1.72 + Math.sin(angle) * 0.52,
          0.086,
          1.29,
          0.086,
        );
      }
      brazier(post, 4, 1.72, 0.61);
      lamp(walls.point([post, 4.52, 1.92]));
    }
    for (let step = 0; step < 4; step++) {
      const edge = (x: number) => walls.point([x, 0.425 - step * 0.11, 0.8 + step * 0.94]);
      ctx.terrain.solids?.tread(edge(-4.15), edge(4.15), 1.01);
      walls.block(
        step % 2 ? stone : coping,
        0,
        0.21 - step * 0.11,
        0.8 + step * 0.94,
        8.3,
        0.43,
        1.01,
      );
    }
    for (let bar = -7; bar <= 7; bar++) {
      timberwork.block(iron, bar * 0.54, 7.43, -1.2, 0.14, 3.7 + bar ** 2 * 0.072, 0.23);
      timberwork.block(oak, bar * 0.56, 4, -10, 0.54, 8, 0.34);
      for (const level of [1.3, 3.6, 5.7, 6.6])
        timberwork.block(brass, bar * 0.56, level, -9.54, 0.14, 0.14, 0.12);
    }
    for (const level of [1.3, 3.6, 5.7, 6.6])
      timberwork.block(iron, 0, level, -9.71, 8.3, 0.34, 0.26);
    timberwork.block(iron, 0, 6.65, -1.2, 8.3, 0.24, 0.33);
    for (let step = 0; step < 15; step++) {
      const curve = (index: number): Point => [
        Math.cos((index * Math.PI) / 15) * 4.4,
        5.3 + Math.sin((index * Math.PI) / 15) * 2.69,
        0.19,
      ];
      walls.beam(step % 2 ? stone : coping, curve(step), curve(step + 1), 1.1, 1.09);
      const start = curve(step);
      const end = curve(step + 1);
      walls.face(stone, start, end, [end[0], 8.4, 0.19], [start[0], 8.4, 0.19]);
      walls.face(iron, start, end, [end[0], end[1], -10], [start[0], start[1], -10]);
    }
    hanging(0, 17.3, 0.81, 3.05, 7.7);
    if (!dusk && ctx.sim.year.household) {
      // Inspection grille on the closed leaves, above the existing iron strap.
      timberwork.block(iron, 0, 2.42, -9.79, 1.35, 0.91, 0.16);
      for (const h of [1.94, 2.9]) timberwork.block(oak, 0, h, -9.69, 1.6, 0.14, 0.28);
      for (let i = -3; i <= 3; i++)
        timberwork.block(ashlar, i * 0.19, 2.42, -9.655, 0.058, 0.89, 0.06);

      // Keep both racks beyond the stair cheeks. The low rail crosses the collision slice.
      for (const x of [6.4, -6.4]) {
        for (const sign of [-1, 1]) {
          const end = x + sign * 1.36;
          timberwork.block(timber, end, 0.72, 3, 0.19, 1.67, 0.22);
          timberwork.block(oak, end, 0.095, 3, 0.31, 0.21, 0.92);
          timberwork.beam(oak, [end, 0.65, 3], [end - sign * 0.53, 1.31, 3], 0.106);
          timberwork.block(iron, end, 1.46, 3, 0.207, 0.11, 0.246);
        }
        for (const h of [0.82, 1.32]) timberwork.block(oak, x, h, 3, 2.72, 0.17, 0.22);
      }
      for (let i = -2; i <= 2; i++) {
        const x = 6.4 + i * 0.45;
        const h = 2.72 + 0.13 * Math.cos(i * 2);
        timberwork.lathe(
          oak,
          x,
          2.87,
          [
            [0, 0.037],
            [h, 0.037],
          ],
          6,
        );
        timberwork.lathe(
          0x8e9193,
          x,
          2.87,
          [
            [h - 0.15, 0.045],
            [h, 0.055],
            [h + 0.12, 0.115, 0.04],
            [h + 0.47, 0],
          ],
          6,
        );
        timberwork.block(brass, x, 1.32, 2.84, 0.1, 0.071, 0.094);
      }
      for (const offset of [-0.86, 0, 0.86]) grainShield(6.4 + offset, 1, 3.105, 0.77);

      // Wool saddle cloths folded over the hitch rail, leather seats and hanging stirrups.
      for (const sign of [-1, 1]) {
        const x = -6.4 + sign * 0.63;
        const cloth = sign > 0 ? dye : 0x993e32;
        for (const side of [-1, 1]) {
          const edge = (u: number, v: number): Point => [
            x + u,
            1.45 - v,
            3 + side * (0.17 + v * 0.17),
          ];
          timberwork.face(cloth, edge(-0.5, 0), edge(0.5, 0), edge(0.47, 0.86), edge(-0.47, 0.92));
          timberwork.beam(crest, edge(-0.48, 0.83), edge(0.48, 0.77), 0.045);
          timberwork.beam(timber, edge(0, 0), edge(sign * 0.08, 0.69), 0.065);
        }
        timberwork.block(cloth, x, 1.44, 3, 1, 0.06, 0.35);
        timberwork.lathe(
          0x543021,
          x,
          3,
          [
            [1.43, 0.48, 0.27],
            [1.53, 0.46, 0.31],
            [1.58, 0.35, 0.22],
            [1.59, 0],
          ],
          10,
        );
        timberwork.beam(oak, [x + sign * 0.37, 1.5, 2.72], [x + sign * 0.37, 1.66, 3.28], 0.13);
        const buckle = x + sign * 0.08;
        for (const d of [-1, 1])
          timberwork.beam(brass, [buckle, 0.78, 3.32], [buckle + d * 0.12, 0.59, 3.37], 0.032);
        timberwork.block(brass, buckle, 0.59, 3.37, 0.26, 0.04, 0.064);
      }
    }
    section();
    for (const sign of [-1, 1]) {
      for (let post = 0; post < 6; post++) {
        const along = 8 + post * 6;
        const across = sign * (48 - post * 0.35);
        walls.block(stone, across, 0.46, along, 1.7, 4.8, 1.9);
        walls.block(coping, across, 2.88, along, 2.02, 0.36, 2.17);
        if (post < 5) {
          walls.block(stone, across, -0.28, along + 3, 1.39, 3.8, 6.1);
          walls.block(coping, across, 1.65, along + 3, 1.56, 0.23, 6.1);
          for (const gap of [1.79, 4.21])
            walls.block(stone, across, 2.06, along + gap, 1.26, 0.61, 1.32);
        }
        if (post === 1 || post === 4) {
          walls.lathe(
            iron,
            across,
            along,
            [
              [3, 0.38],
              [3.45, 0.74],
              [3.62, 0.74],
            ],
            8,
          );
          for (let bar = 0; bar < 11; bar++) {
            const angle = (bar * tau) / 11;
            timberwork.block(
              0x161317,
              across + Math.cos(angle) * 0.64,
              3.87,
              along + Math.sin(angle) * 0.64,
              0.098,
              0.83,
              0.095,
              angle,
            );
          }
          timberwork.lathe(
            iron,
            across,
            along,
            [
              [4.09, 0.69],
              [4.21, 0.69],
              [4.21, 0.59],
            ],
            11,
          );
          brazier(across, 3.54, along, 0.92);
          lights.push(walls.point([across, 3.83, along]));
        }
      }
    }
    const mill = ctx.toWorld(mills[side]).toArray();
    const facing = yaw * 0.72 + Math.PI;
    place(mill, facing);
    section([...walls.point([0, 20, 0]), 6]);
    walls.lathe(
      lime,
      0,
      0,
      [
        [-1, 4.6],
        [1, 4.4],
        [6.72, 3.6564],
      ],
      12,
    );
    walls.lathe(
      0xd9bd8e,
      0,
      0,
      [
        [6.72, 3.6564],
        [11, 3.1],
        [13, 3.5],
      ],
      12,
    );
    // Stone courses, a painted band and shaded vents break up the blank drum
    // when the blades are edge-on from the road. Keep its footing clear.
    walls.lathe(
      ashlar,
      0,
      0,
      [
        [1.06, 4.41],
        [1.57, 4.35],
        [1.64, 4.32],
      ],
      12,
    );
    timberwork.lathe(
      dye,
      0,
      0,
      [
        [11.31, 3.2],
        [12.35, 3.41],
      ],
      12,
    );
    timberwork.lathe(
      timber,
      0,
      0,
      [
        [12.31, 3.4],
        [12.8, 4.1],
      ],
      12,
    );
    for (const bay of [0, 1, 4, 5, 6, 7, 10, 11]) {
      const angle = ((bay + 0.5) * tau) / 12;
      const port = (reach: number, level: number, offset = 0): Point => [
        Math.cos(angle) * reach - Math.sin(angle) * offset,
        level,
        Math.sin(angle) * reach + Math.cos(angle) * offset,
      ];
      const yaw = angle + Math.PI / 2;
      if (bay % 3 === 1) {
        timberwork.block(iron, ...port(3.95, 3.51), 0.84, 1.43, 0.34, yaw);
        timberwork.block(trim, ...port(4.06, 2.79), 1.18, 0.19, 0.42, yaw);
        for (const u of [-0.17, 0.17])
          timberwork.block(oak, ...port(4.13, 3.48, u), 0.08, 1.31, 0.09, yaw);
      }
      timberwork.block(timber, ...port(3.22, 9.53), 1.28, 1.94, 0.37, yaw);
      timberwork.block(iron, ...port(3.42, 9.53), 1, 1.61, 0.08, yaw);
      timberwork.block(oak, ...port(3.36, 8.56), 1.59, 0.17, 0.57, yaw);
      for (const u of [-0.27, 0.27]) {
        timberwork.block(0x507268, ...port(3.49, 9.53, u), 0.44, 1.57, 0.1, yaw);
        for (const level of [9, 10])
          timberwork.block(0x352820, ...port(3.56, level, u), 0.46, 0.1, 0.08, yaw);
      }
    }
    roofs.lathe(
      slate,
      0,
      0,
      [
        [12.8, 4.2],
        [14.2, 3.6],
        [17, 0.28],
      ],
      12,
    );
    // The tower is centred on the hillside. Sample the actual doorway and
    // each sack independently, keeping the lintel against the masonry.
    const millGrade = (x: number, z: number) => {
      const [u, y, v] = walls.point([x, 0, z]);
      return ctx.terrain.heightAt(u, v) - y;
    };
    const sill = Math.max(millGrade(-1.17, 4.68), millGrade(1.17, 4.68)) + 0.12;
    timberwork.block(timber, 0, 1.53, 4.13, 1.97, 3.36, 0.72);
    for (let i = -3; i <= 3; i++)
      timberwork.block(i % 2 ? oak : 0x69452e, i * 0.26, 1.55, 4.51, 0.247, 2.95, 0.08);
    for (const sign of [-1, 1]) {
      timberwork.block(timber, sign * 1.045, 1.55, 4.28, 0.24, 3.17, 0.72);
      timberwork.block(trim, sign * 1.045, sill + 0.01, 4.31, 0.31, 0.83, 0.79);
    }
    for (const h of [sill + 0.44, 2.56]) {
      timberwork.block(iron, -0.52, h, 4.59, 0.97, 0.109, 0.104);
      for (const x of [-0.85, -0.54, -0.18])
        timberwork.block(brass, x, h, 4.647, 0.044, 0.044, 0.028);
    }
    timberwork.block(iron, 0.64, sill + 1.04, 4.58, 0.19, 0.36, 0.09);
    timberwork.block(brass, 0.64, sill + 1.04, 4.68, 0.07, 0.21, 0.14);
    timberwork.block(oak, 0, 3.18, 4.28, 2.77, 0.31, 0.88);
    walls.block(trim, 0, sill - 0.24, 4.68, 2.34, 0.48, 0.55);
    ctx.terrain.solids?.tread(
      walls.point([-1.17, sill, 4.68]),
      walls.point([1.17, sill, 4.68]),
      0.55,
    );
    if (!dusk && ctx.sim.year.household)
      for (const [x, z, h] of [
        [1.59, 4.57, 1.14],
        [2.27, 4.25, 0.94],
      ]) {
        const base = millGrade(x, z);
        timberwork.lathe(
          0xceb285,
          x,
          z,
          [
            [base - 0.08, 0.28],
            [base + 0.23, 0.37, 0.33],
            [base + h * 0.65, 0.34, 0.31, -0.045],
            [base + h - 0.1, 0.083, 0.095, 0.05],
            [base + h, 0.148, 0.108, 0.071],
            [base + h + 0.022, 0],
          ],
          9,
        );
        timberwork.lathe(
          timber,
          x + 0.05,
          z,
          [
            [base + h - 0.131, 0.13],
            [base + h - 0.07, 0.115],
          ],
          9,
        );
      }
    timberwork.block(timber, 0, 4.35, 3.88, 0.27, 1.39, 0.74);
    grainShield(0, 4.35, 4.32, 1.53);
    for (let course = 1; course < 6; course++) {
      const t = course / 6;
      timberwork.lathe(
        0x313440,
        0,
        0,
        [
          [14.2 + 2.8 * t - 0.06, 3.72 - t * 3.32],
          [14.2 + 2.8 * t, 3.63 - t * 3.32],
        ],
        12,
      );
    }
    timberwork.lathe(
      brass,
      0,
      0,
      [
        [16.88, 0.45],
        [17.28, 0.22],
        [18.2, 0],
      ],
      12,
    );
    for (let bay = 0; bay < 24; bay++) {
      const angle = (tau * bay) / 24;
      const radial = (reach: number, level: number): Point => [
        Math.cos(angle) * reach,
        level,
        Math.sin(angle) * reach,
      ];
      timberwork.block(bay % 3 ? oak : timber, ...radial(4.31, 6.79), 1.96, 0.25, 1.38, angle);
      if (bay % 2) {
        timberwork.block(timber, ...radial(5.12, 7.33), 0.17, 1.38, 0.19, angle);
        timberwork.beam(timber, radial(3.61, 4.42), radial(5.14, 6.77), 0.24);
      }
      if (bay < 17 || bay > 19)
        for (const height of [7.26, 7.94])
          timberwork.block(oak, ...radial(5.14, height), 0.14, 0.14, 1.46, angle);
    }
    timberwork.block(iron, 0, 8.74, -3.43, 2.32, 3.91, 0.44);
    for (const side of [-1, 1]) {
      timberwork.block(timber, side * 1.26, 8.84, -3.6, 0.31, 4.12, 0.36);
      timberwork.block(oak, side * 1.76, 8.76, -3.47, 1.02, 3.68, 0.16, side * 0.31);
      for (const level of [7.56, 9.97])
        timberwork.block(iron, side * 1.76, level, -3.61, 1.12, 0.16, 0.16, side * 0.31);
    }
    timberwork.block(oak, 0, 10.87, -3.45, 3.86, 0.39, 0.71);
    timberwork.block(timber, 0, 11.63, -4.98, 0.46, 0.48, 4.88);
    timberwork.beam(oak, [0, 10.59, -3.42], [0, 11.58, -6.59], 0.31);
    timberwork.block(iron, 0, 9.58, -6.94, 0.092, 4.34, 0.092);
    timberwork.lathe(
      0xc2a371,
      0,
      -6.94,
      [
        [5.52, 0.24],
        [5.66, 0.61],
        [6.59, 0.64, 0.51, -0.12],
        [7.21, 0.15],
        [7.41, 0.28],
        [7.48, 0],
      ],
      9,
    );
    for (const level of [5.96, 6.83])
      timberwork.lathe(
        timber,
        0,
        -6.94,
        [
          [level, 0.69],
          [level + 0.12, 0.69],
        ],
        9,
      );
    timberwork.block(timber, 0, 12.41, 4.37, 0.67, 0.67, 4.48);
    const sails = new Carving();
    sails.section(current);
    for (let arm = 0; arm < 4; arm++) {
      const point = (reach: number, edge: number): Point => [
        reach * Math.cos((arm * tau) / 4) - edge * Math.sin((arm * tau) / 4),
        reach * Math.sin((arm * tau) / 4) + edge * Math.cos((arm * tau) / 4),
        0,
      ];
      sails.beam(timber, point(0, 0), point(9.3, 0), 0.29);
      sails.beam(oak, point(2, 1.23), point(9.1, 2.03), 0.085);
      for (let rib = 2; rib <= 9; rib++) {
        sails.beam(oak, point(rib, -0.1), point(rib, 1.04 + rib * 0.114), 0.1);
        if (rib === 9 || rib < 3 + (arm % 2) || (arm === 2 && rib === 8)) continue;
        const sheet = (row: number, col: number): Point => {
          const length = rib + row;
          const edge = (1.01 + length * 0.11) * col * (arm === 3 ? 0.71 : 0.96);
          const corner = point(length, 0.055 + edge);
          corner[2] = 0.065 + Math.sin(col * Math.PI) * (0.27 + 0.06 * Math.sin(length * 3));
          return corner;
        };
        for (let panel = 0; panel < 4; panel++) {
          const dye =
            (arm * 5 + rib + panel * 3) % 13 === 0 ? 0xa28661 : rib % 2 ? 0xe3d4ac : 0xc8b792;
          sails.face(
            dye,
            sheet(0, panel / 4),
            sheet(1, panel / 4),
            sheet(1, (panel + 1) / 4),
            sheet(0, (panel + 1) / 4),
          );
        }
      }
    }
    const linen = new MeshLambertNodeMaterial({ side: DoubleSide, vertexColors: true });
    const fill = clock.mul(1.17).sub(0.88).sin().mul(0.5).add(0.5).pow(4);
    linen.positionNode = positionLocal
      .add(vec3(0, 0, positionGeometry.z.max(0).mul(fill, 1.38)))
      .mul(standing);
    linen.colorNode = vec3(paint.sample(positionGeometry.xy.mul(0.52)).g.mul(0.47).add(0.81));
    const rotor = sails.mesh(linen);
    rotor.position.set(...walls.point([0, 12.41, 6.37]));
    rotor.rotation.y = -facing;
    rotor.castShadow = true;
    ctx.frame((_, time) => {
      rotor.rotation.z = time * 0.21 - Math.cos(time * 1.17 - 0.88) * 0.061;
      rotor.updateMatrix();
    });
    ctx.scene.add(rotor);
  }

  const porch = courts(ctx, walls, terraces, timberwork, roofs, windows, place, section, brazier);
  // Keep delivery counters behind the workers and off the player's approach.
  const farm = ctx.toWorld(farmStop(witness.villages.find((v) => v.id === 'fenacre')!));
  for (const postal of [true, false]) {
    const x = postal ? -264 : farm.x + 1;
    const z = postal ? -7 : farm.z - 2.4;
    const span = postal ? 1.42 : 2.45;
    const dye = postal ? 0x793625 : 0x456046;
    place([x, ctx.terrain.heightAt(x, z), z]);
    for (const side of [-1, 1]) {
      const post = side * span;
      timberwork.block(timber, post, 1.32, 0, 0.16, 3.15, 0.16);
      timberwork.beam(oak, [post, 2, 0], [post * 0.6, 2.81, 0], 0.12);
      timberwork.block(brass, post, 2.28, 0, 0.19, 0.08, 0.19);
      for (const end of [-1, 1]) {
        timberwork.beam(oak, [post, 2.85, 0], [post, 2.41, end], 0.1);
        if (side === 1) timberwork.block(timber, 0, 2.41, end, 2 * span + 0.4, 0.09, 0.09);
      }
    }
    timberwork.block(oak, 0, 2.84, 0, 2 * span + 0.45, 0.11, 0.12);
    timberwork.block(timber, 0, 0.4, 0, span * 2, 0.97, 0.83);
    timberwork.block(oak, 0, 0.91, 0, span * 2 + 0.25, 0.11, 1.06);
    for (let i = -4; i <= 4; i++) {
      const w = (span + 0.27) / 9,
        u = i * 2 * w;
      const color = Math.abs(i) === 3 ? trim : dye;
      for (const side of [-1, 1])
        timberwork.face(
          color,
          [u - w * side, 2.93, 0],
          [u - w * side, 2.4, 1.14 * side],
          [u + w * side, 2.4, 1.14 * side],
          [u + w * side, 2.93, 0],
        );
      timberwork.block(color, u, 2.29, 1.14, w * 2, 0.23, 0.04);
      timberwork.block(brass, u, 2.18, 1.14, w * 2, 0.035, 0.045);
    }
    if (postal) {
      for (let i = -1; i <= 1; i++) {
        const h = i === 0 ? 0.16 : 0.34;
        timberwork.block(trim, i * 0.72, 0.97 + h / 2, 0, 0.54, h, 0.39);
        timberwork.block(timber, i * 0.72, 0.97 + h / 2, 0, 0.05, h + 0.01, 0.41);
        timberwork.block(dye, i * 0.72, 0.99 + h, 0, 0.12, 0.04, 0.1);
      }
      timberwork.block(trim, 0, 2.23, 1.18, 0.72, 0.46, 0.05);
      for (const side of [-1, 1])
        timberwork.beam(dye, [side * 0.34, 2.42, 1.22], [0, 2.17, 1.22], 0.045);
    } else {
      for (let i = -2; i <= 2; i++) {
        const u = i * 0.89;
        timberwork.lathe(
          oak,
          u,
          0,
          [
            [0.96, 0.29],
            [1.33, 0.42],
            [1.37, 0.42],
            [1.37, 0.36],
          ],
          12,
        );
        for (const h of [1.1, 1.31])
          timberwork.lathe(
            trim,
            u,
            0,
            [
              [h, 0.36 + (h - 1.1) * 0.35],
              [h + 0.03, 0.37 + (h - 1.1) * 0.35],
            ],
            12,
          );
        for (let j = 0; j <= 6; j++) {
          const a = (j * tau) / 6,
            r = j ? 0.225 : 0;
          timberwork.lathe(
            [0xaa4926, 0xd69a38, 0x869143][(i + 2) % 3],
            u + Math.sin(a) * r,
            Math.cos(a) * r,
            [
              [1.27, 0.09],
              [1.38, 0.126],
              [j ? 1.48 : 1.55, 0.035],
            ],
            7,
          );
        }
      }
    }
  }

  // The jetty reaches the sloping bank above the spring flood line.
  const landing = ctx.toWorld(riverStop(ctx.sim.year.seats.find((s) => s.id === 'glasscourt')!));
  place([landing.x - 6, 1.35, landing.z - 6]);
  for (let plank = -10; plank <= 10; plank++)
    terraces.block(plank % 3 ? oak : timber, plank * 0.36, -0.1, 0, 0.35, 0.2, 2.86);
  ctx.terrain.solids?.tread(terraces.point([-3.78, 0, 0]), terraces.point([3.78, 0, 0]), 2.86);
  for (const side of [-1, 1]) {
    const z = side * 1.35;
    terraces.block(timber, 0, -0.34, z, 7.66, 0.3, 0.22);
    for (let i = -1; i <= 1; i++) {
      const x = i * 3.41;
      timberwork.lathe(
        timber,
        x,
        z,
        [
          [-6, 0.22],
          [0.68, 0.19],
          [0.71, 0],
        ],
        10,
      );
      ctx.terrain.solids?.add('stone', landing.x - 6 + x, landing.z - 6 + z, 0.2, 0.72);
      for (let n = 0; n < 3; n++)
        timberwork.lathe(
          trim,
          x,
          z,
          [
            [0.36 + n * 0.06, 0.22],
            [0.41 + n * 0.06, 0.22],
          ],
          10,
        );
    }
  }
  timberwork.block(timber, 0, 2, -1.35, 0.25, 4, 0.25);
  timberwork.block(oak, -1.65, 3.78, -1.35, 4.36, 0.2, 0.19);
  timberwork.beam(oak, [0, 2.2, -1.35], [-2, 3.75, -1.35], 0.17);
  timberwork.block(trim, -3.32, 2.87, -1.35, 0.044, 1.8, 0.044);
  freight(timberwork, -3.32, 1.11, -1.35);
  // Shelter the bank end only. All four posts continue existing mooring piles.
  for (const s of [-1, 1]) {
    const z = s * 1.35;
    timberwork.block(oak, 1.705, 3.14, z, 4.11, 0.16, 0.15);
    for (const x of [0, 3.41]) {
      if (x || s > 0) timberwork.block(timber, x, 1.82, z, 0.2, 2.79, 0.2);
      timberwork.beam(oak, [x, 2.66, z], [x ? x - 0.64 : 0.64, 3.15, z], 0.13);
      timberwork.beam(timber, [x, 3.14, z], [x, 4.05, 0], 0.17);
      timberwork.block(brass, x, 2.64, z, 0.24, 0.11, 0.24);
    }
    for (let i = 0; i < 9; i++) {
      const x = -0.32 + 0.45 * i;
      const color = i % 3 === 1 ? 0xe7c48a : 0x2b7776;
      const point = (dx: number, t: number): Point => [
        x + dx * 0.45,
        4.15 - 1.02 * t - 0.16 * Math.sin(Math.PI * t),
        s * 1.61 * t,
      ];
      for (const t of [0, 0.5])
        cloth.shadedQuad(
          color,
          point(0, t),
          point(0, t + 0.5),
          point(1, t + 0.5),
          point(1, t),
          1.16 - t * 0.48,
          0.92 - t * 0.48,
        );
      cloth.face(color, point(0, 1), point(1, 1), [x + 0.225, 2.82, s * 1.61]);
    }
  }
  timberwork.block(timber, 1.705, 4.04, 0, 4.36, 0.17, 0.18);
  const fenPlots = [
    [10, 23, -0.28],
    [-4, 29, -0.84],
    [8, 35, 1.14],
    [-9, -34, 0.39],
    [6, -42, -0.49],
  ];
  for (const [index, village] of witness.villages.entries()) {
    yardWork = homestead(ctx, village, witness);
    let burned = false;
    vacancy = [];
    const cottages = vacancy;
    const firstFlue = flues.length;
    const center = ctx.toWorld(village);
    const angle = village.id === 'fenacre' ? -0.2 : index * 2.4;
    const count = 4 + (index % 3);
    for (let lot = 0; lot < count; lot++) {
      const direction = angle + (lot * tau) / count + random() * 0.18;
      const radius = 9.5 + random() * 3.9;
      const plot = village.id === 'fenacre' ? fenPlots[lot] : undefined;
      // Set Hazelwick's principal cottage back on the west shoulder. Keep
      // the same flue, trade ID and alignment with the village square.
      const setback = village.id === 'hazelwick' && lot === 0 && ctx.sim.year.household ? 5.9 : 0;
      const east = center.x + (plot?.[0] ?? Math.cos(direction) * radius) - setback;
      const north = center.z + (plot?.[1] ?? Math.sin(direction) * radius);
      const base = ctx.terrain.heightAt(east, north);
      const roof = [0x664538, slate, 0x725541, 0x50443f][Math.floor(random() * 4)];
      const rotation =
        (plot?.[2] ?? direction + (lot % 2 === 0 ? Math.PI / 2 : 0)) + random() * 0.23;
      house(
        [east, base, north],
        rotation,
        5.8 + random() * 1.73,
        7.9 + random() * 2.6,
        3.2 + (lot === 0 ? 2.4 : random()),
        roof,
        lot % 2 === 0 || (village.id === 'fenacre' && lot === 1),
        village.id === 'fenacre' && lot === 1,
        lot === (village.id === 'fenacre' ? 1 : 0),
        100 + index * 10 + lot,
      );
    }
    yardWork.mount();
    for (let flue = firstFlue; flue < flues.length; flue++) hearths.set(flues[flue], index);
    ctx.sim.onTick(() => {
      if (burned === derelict(village)) return;
      burned = !burned;
      for (const hide of cottages) hide(burned);
    });
    place(center.toArray(), angle);
    curb(walls, timberwork);
    if (village.id === 'fenacre') {
      const [start, , along] = shelter.threshold;
      for (let step = 0; step < 38; step++) {
        const side = step % 2 ? 1 : -1;
        const ratio = (step - side * 0.15 + 0.08 * Math.sin(step * 4.1)) / 38;
        const east = start + (center.x - start) * ratio + Math.sin(ratio * 6) * 1.63 + side * 0.19;
        const north = along + (center.z + 1.35 - along) * ratio;
        drifts.at(
          [east, ctx.terrain.heightAt(east, north) + 0.018, north],
          side * 0.16 + 0.38 + 0.37 * Math.cos(ratio * 6),
        );
        drifts.lathe(
          0x788288,
          0,
          0,
          [
            [-0.048, 0.13, 0.26],
            [0.016, 0.102, 0.21],
            [0.019, 0],
          ],
          7,
        );
      }
    }
    const cart = cartYard(center, angle);
    const yard: Point = [cart.x, ctx.terrain.heightAt(cart.x, cart.z), cart.z];
    place(yard, cart.yaw);
    section([yard[0], yard[1] + 2.5, yard[2], 2.5]);
    vacancy.push(movable(current));
    drifts.at(yard, cart.yaw);
    drifts.section(current);
    drifts.lathe(
      0x646057,
      0,
      0,
      [
        [1.23, 2.04, 1.42],
        [1.78, 1.88, 1.23],
        [2.16, 1.31, 0.61],
        [2.24, 0],
      ],
      4,
      Math.PI / 4,
    );
    for (const across of [-0.81, 0.81]) {
      drifts.block(timber, across, 2.26, 0, 0.07, 0.08, 0.79);
      for (const side of [-1, 1])
        drifts.beam(timber, [across, 2.27, side * 0.36], [across, 1.29, side * 1.09], 0.089);
    }
    for (const side of [-1, 1]) {
      const edge = side * 0.93;
      for (let spoke = 0; spoke < 12; spoke++) {
        const wheel = (index: number): Point => [
          0.67 * Math.cos((index * tau) / 12),
          0.67 + 0.67 * Math.sin((index * tau) / 12),
          edge,
        ];
        timberwork.beam(iron, wheel(spoke), wheel(spoke + 1), 0.106, 0.147);
        timberwork.beam(oak, [0, 0.67, edge], wheel(spoke), 0.067);
      }
      timberwork.block(timber, -0.9, 0.71, side * 0.57, 4.95, 0.17, 0.17);
      for (let slat = 0; slat < 3; slat++)
        timberwork.block(oak, 0, 0.92 + slat * 0.25, side * 0.77, 2.51, 0.19, 0.13);
      for (const corner of [-1, 1])
        timberwork.block(timber, corner * 1.18, 1.14, side * 0.77, 0.17, 1.11, 0.17);
    }
    timberwork.block(timber, 0, 0.67, 0, 0.22, 0.22, 2.16);
    timberwork.block(timber, 0, 0.81, 0, 2.55, 0.17, 1.55);
    for (let load = 0; load < 3; load++) {
      timberwork.lathe(
        village.kind === 'farm' ? [0xa58958, 0x847353, 0xc2ac80][load] : 0x776551,
        load * 0.78 - 0.78,
        0,
        [
          [0.86, 0.31, 0.53],
          [1.23, 0.46, 0.61],
          [1.47 + load * 0.08, 0.34, 0.52, 0, load * 0.09],
          [1.58 + load * 0.1, 0.09, 0.12, 0.11, load * 0.14],
          [1.67 + load * 0.1, 0.14, 0.16, 0.14, load * 0.14],
          [1.7 + load * 0.1, 0, 0, 0.14, load * 0.14],
        ],
        7,
      );
    }
  }
  if (ctx.sim.year.breakfast) {
    // Ardea market sits outside the village burn groups.
    yardWork = undefined;
    vacancy = [];
    const yard = ctx.terrain.heightAt(-262, 0);
    house([-265, yard, -12], 0.08, 7, 8, 4.6, slate, true);
    if (kitchen) {
      // Consume the same ridge and plaster draws as the original house.
      random();
      random();
      placeKitchen(ctx, kitchen, yard);
      place([-259, yard, 8.5], Math.PI);
      kitchenWindows(timberwork);
      doors.push([-256.54, yard + 0.2, 5.25]);
      flues.push(fitting([-261.03, yard + 7.57, 9.46]));
    } else house([-259, yard, 10], Math.PI, 8, 8, 3.7, 0x784832, true);
    house([-246, yard, -12], -0.12, 7, 9, 3.8, 0x55403a, false, false, false, 0);
    if (ctx.sim.year.household) {
      quarry(ctx);
      handcart(ctx);
      lunchTable(ctx);
      place([0, yard, 0]);
      // The western approach still spans the street, beyond the mounted lane.
      {
        const [ax, az, bx, bz] = [-268, -8.3, -271, 7.7];
        const cord = (u: number): Point => [
          ax + (bx - ax) * u,
          4.6 - 1.16 * Math.sin(u * Math.PI),
          az + (bz - az) * u,
        ];
        for (let i = 0; i < 19; i++) {
          const a = cord(i / 19),
            b = cord((i + 1) / 19);
          timberwork.beam(timber, a, b, 0.028);
          if (i % 3 === 0) continue;
          const [x, y, z] = cord((i + 0.5) / 19);
          const hue = [0xb04a2a, 0xe7be72, 0x376167, 0x973327][i % 4];
          const tip: Point = [x + 0.17, y - 0.55, z];
          cloth.face(hue, a, b, tip);
          cloth.face(hue, b, a, tip);
        }
      }
      for (const [x, z, spread = 0.42] of [
        [-262.4, -7.28],
        [-255, -6.92],
        [-250, 6.22],
        // Keep the bakery landing open between the lunch table and the striped awning.
        [-243.78, 6.22, 0],
        [-267.2, 6.6],
      ]) {
        place([x, ctx.terrain.heightAt(x, z), z]);
        for (const side of spread ? [-1, 1] : [-1]) {
          const mid = side * spread;
          timberwork.lathe(
            0x875034,
            mid,
            0,
            [
              [0, 0.29],
              [0.32, 0.385],
              [0.58, 0.36],
              [0.62, 0.31],
              [0.58, 0.28],
            ],
            12,
          );
          for (const high of [0.15, 0.49])
            timberwork.lathe(
              0x423028,
              mid,
              0,
              [
                [high, 0.382],
                [high + 0.05, 0.382],
              ],
              12,
            );
          for (let i = 0; i < 10; i++) {
            const a = (i * tau) / 10,
              high = i < 7 ? 0.62 : 0.75,
              r = i < 7 ? 0.225 : 0.09;
            timberwork.lathe(
              side === 1 ? 0xd58130 : 0x9e4030,
              mid + r * Math.sin(a),
              r * Math.cos(a),
              [
                [high - 0.1, 0.05],
                [high, 0.116],
                [high + 0.09, 0.07],
                [high + 0.1, 0],
              ],
              7,
            );
          }
        }
        ctx.terrain.solids?.add('stone', x - spread, z, 0.39, 0.82, x + spread, z);
      }
      let address = 1;
      // Keep the road and both shoulders open for carts and mounted turns.
      for (const [x, z, yaw, w, d, h, shade] of [
        [-247, 11, 3.12, 8, 8, 4.2, 0x77422e],
        [-270, 11, 3.22, 7, 7, 3.7, slate],
        [-236, 11, 3.18, 6, 7, 4.4, 0x754432],
        [-234, -15, 0.19, 8, 8, 5.3, slate],
        [-223, -16, 0.08, 7, 9, 3.9, 0x7d4430],
        [-228.65, 10, 3.28, 8.5, 7, 4.2, 0x55403a],
        [-214.5, 9, 3.04, 6, 7, 3.6, slate],
        [-201, -18, 0.26, 9, 7, 4, 0x744532],
        [-181, -26, 0.18, 6, 6, 3.2, slate],
        [-143, 0, 3.4, 10, 8, 3.7, 0x854529],
        [-107, -44, 0.43, 7, 8, 4.6, slate],
        [174, 26, 3.1, 8, 7, 5.6, 0x97482c],
        [185, 25, 3.22, 9, 8, 4.1, 0xa15333],
        [195, -7, -0.16, 10, 8, 5.1, 0x88442c],
      ])
        house(
          [x, ctx.terrain.heightAt(x, z), z],
          yaw,
          w,
          d,
          h,
          shade,
          false,
          false,
          false,
          address++,
        );

      // The service lane between the sawmill and bakehouse leads around the
      // inspection road to the rear loading doors.
      place([-221.1, ctx.terrain.heightAt(-221.1, 5.5), 5.5]);
      section();
      yardGate(walls, timberwork, cloth);

      // The prison receives timber at a separate winch and weigh gate. Its
      // working face backs onto the lots, leaving the turn clear for a team.
      const gate = district(-221.1, 5.5);
      place([gate.x, ctx.terrain.heightAt(gate.x, gate.z), gate.z]);
      section();
      yardGate(walls, timberwork, cloth);
      const mill = district(-228.65, 10);
      house(
        [mill.x, ctx.terrain.heightAt(mill.x, mill.z), mill.z],
        Math.PI,
        8.5,
        7,
        4.2,
        slate,
        false,
        false,
        true,
        undefined,
        true,
      );

      // Short vineyard rows follow the slope. Gaps let riders cross between plots.
      const vine = dice(2719), shoots = dice(8241);
      for (const [x, z] of [
        [-204, 9],
        [-169, -34],
        [-127, -9],
        [144, 32],
      ]) {
        for (let row = 0; row < 4; row++) {
          const u = x + row * 3.3,
            v = z - row * 0.75;
          const ground = ctx.terrain.heightAt(u, v);
          place([u, ground, v]);
          const soil = (s: number) => ctx.terrain.heightAt(u, v + s) - ground;
          const slope = (soil(3) - soil(-3)) / 6;
          const rail = (s: number) => 1.56 + s * slope;
          for (const end of [-3, 0, 3])
            timberwork.block(timber, 0, 0.75 + end * slope, end, 0.13, 2.15, 0.13);
          // Cross sections in XY keep the rail solid even where the run is dead level.
          timberwork.mantle(
            timber,
            [-3, 3].map((s): Point[] => {
              const h = rail(s);
              return [
                [-0.05, h - 0.05, s],
                [-0.05, h + 0.05, s],
                [0.05, h + 0.05, s],
                [0.05, h - 0.05, s],
              ];
            }),
          );

          // Train each stem in two bends. Only the posts meet the rider collision plane.
          for (let i = 0; i < 5; i++) {
            const s = i * 1.16 - 2.32 + (vine() - 0.5) * 0.33;
            const root = soil(s),
              h = rail(s);
            const side = (i + row) % 2 ? 1 : -1;
            const joint: Point = [side * 0.14, root + 0.65, s + vine() * 0.32 - 0.16];
            cloth.beam(0x604128, [0, root - 0.22, s], joint, 0.088);
            cloth.beam(0x50311c, joint, [0, h, s], 0.066);
            const fruit = side * (0.31 + vine() * 0.09);
            const y = h - 0.37 - vine() * 0.31;
            cloth.face(
              0x70532e,
              [0, h, s - 0.016],
              [fruit, y, s - 0.016],
              [fruit, y, s + 0.016],
              [0, h, s + 0.016],
            );
            cloth.lathe(
              i % 2 ? 0x583550 : 0x432943,
              fruit,
              s,
              [
                [y - 0.25, 0.027, 0.033, side * 0.04],
                [y - 0.06, 0.115, 0.15],
                [y + 0.04, 0.058, 0.083],
              ],
              4,
              vine() * tau,
            );
          }

          // Overlap folded, lobed sprays across the rail. Stagger the two faces
          // so neither the canopy nor its shadow repeats a sawtooth silhouette.
          for (const side of [-1, 1]) {
            for (let i = 0; i < 14; i++) {
              const s = (i - 6.5) * 0.435 + (vine() - 0.5) * 0.24;
              const h = rail(s);
              const width = 0.16 + vine() * 0.18;
              const reach = side * (0.21 + vine() * 0.21);
              const lift = h + 0.04 + vine() * 0.33;
              const drop = h - 0.09 - vine() * 0.47;
              const lean = (vine() - 0.5) * 0.33;
              const hue = [0x6e7d31, 0x88923f, 0x59722e, 0x9c9d45, 0x64752a][
                Math.floor(vine() * 5)
              ];
              const left: Point = [reach * 0.75, lift - 0.14, s - width];
              const right: Point = [reach * 0.84, lift - 0.18, s + width];
              const ridge: Point = [reach, lift, s + lean];
              cloth.face(hue, [0, h, s], [0, h, s - width], left, ridge, right, [0, h, s + width]);
              const tip: Point = [reach * 1.09, drop, s + lean];
              cloth.shadedQuad(
                hue,
                left,
                [reach * 1.15, drop + 0.18, s - width * 0.84],
                tip,
                ridge,
                1,
                0.43,
              );
              cloth.shadedQuad(
                hue,
                ridge,
                tip,
                [reach, drop + 0.25, s + width * 0.79],
                right,
                1.17,
                0.51,
              );
              // New leaves fan from the folded canopy. Cooler undersides
              // and gaps between tips keep the fruit visible from the road.
              for (let k = 0; k < 4; k++) {
                const t = shoots();
                const a = s + lean + (shoots() - 0.5) * width;
                const y = lift + (drop - lift) * t;
                const w = 0.062 + shoots() * 0.094;
                const x = reach * (1 + t * 0.09);
                const out = x + side * w;
                const mid = y + (shoots() - t) * w;
                cloth.shadedQuad(
                  shoots() < 0.5 ? 0x90a843 : hue,
                  [x, y, a],
                  [out, mid, a - w],
                  [out + side * w * 0.66, mid - w, a + w * (shoots() - 0.5)],
                  [out, mid - w * 0.32, a + w],
                  0.52, 1.08, 0.71, 1.26,
                );
              }
            }
          }
        }
      }
      const box = new Carving(),
        awning = new Carving();
      // Leave the doorstep clear for Marcus and the guard taking his far arm.
      // Set the chest against the bakery's return wall, latch toward the alley.
      const chestX = kitchen ? -254.82 : -255.84;
      const chestZ = kitchen ? 6.92 : 5.19;
      box.at([chestX, ctx.terrain.heightAt(chestX, chestZ), chestZ], kitchen ? Math.PI / 2 : 0);
      // The side handles fold flat on the end boards, inside the rim.
      box.block(0x281b13, 0, 0.3, 0, 0.974, 0.62, 0.511);
      for (const [i, hue] of [0x513827, 0x75503a, 0x64442e, 0x795535].entries()) {
        const level = 0.085 + i * 0.14;
        box.plank(hue, 0, level, -0.274, 0.966, 0.133, 0.042);
        box.block(hue, 0, level, 0.274, 0.966, 0.133, 0.042);
        for (const s of [-1, 1]) box.block(hue, s * 0.5, level, 0, 0.04, 0.13, 0.59);
      }
      box.block(iron, 0, 0.056, 0, 1.08, 0.07, 0.61);
      box.block(0x38281b, 0, 0.606, 0, 1.04, 0.05, 0.572);
      for (let i = -2; i <= 2; i++)
        box.plank(i % 2 ? 0x845d3c : 0x926c49, 0, 0.65, i * 0.126, 1.09, 0.05, 0.124);
      for (const s of [-1, 1]) {
        const x = s * 0.399;
        box.block(iron, x, 0.33, 0, 0.078, 0.49, 0.616);
        box.block(iron, x, 0.63, 0, 0.086, 0.12, 0.666);
        box.block(0x68452b, 0, 0.605, s * 0.302, 1.1, 0.048, 0.036);
        const end = s * 0.537;
        box.block(iron, s * 0.522, 0.34, 0, 0.014, 0.115, 0.28);
        box.block(iron, end, 0.218, 0, 0.025, 0.029, 0.16);
        for (const side of [-1, 1]) {
          const z = side * 0.1;
          box.block(0x564939, s * 0.534, 0.34, z, 0.03, 0.044, 0.046);
          box.beam(iron, [end, 0.34, z], [end, 0.22, z * 0.72], 0.024);
        }
        for (const y of [0.139, 0.5, 0.63])
          box.block(0x937856, x, y, y > 0.6 ? -0.336 : -0.312, 0.026, 0.026, 0.014);
      }
      box.block(iron, 0, 0.51, -0.308, 0.185, 0.145, 0.032);
      box.block(0x524639, 0, 0.586, -0.334, 0.056, 0.149, 0.024);
      box.block(iron, 0, 0.505, -0.341, 0.113, 0.098, 0.042);
      box.block(0x977853, 0, 0.525, -0.352, 0.14, 0.022, 0.038);
      box.block(0x121414, 0, 0.488, -0.366, 0.018, 0.034, 0.01);
      if (!kitchen) ctx.terrain.solids?.add('stone', -262.9, 6.11, 0.16, 4, -255.1, 6.11);
      const [ax, , az] = box.point([-0.3, 0, 0]);
      const [bx, , bz] = box.point([0.3, 0, 0]);
      ctx.terrain.solids?.add('stone', ax, az, 0.35, 0.7, bx, bz);
      awning.at([kitchen ? -256.26 : -257.2, yard, 5.85]);
      for (let i = -4; i <= 4; i++) {
        const hue = i % 2 ? 0xb79960 : 0x476973;
        const l = i * 0.34 - 0.17,
          r = l + 0.34;
        awning.face(hue, [l, 2.94, 0.24], [r, 2.94, 0.24], [r, 2.52, -1.56], [l, 2.52, -1.56]);
        awning.face(hue, [l, 2.91, 0.24], [l, 2.49, -1.56], [r, 2.49, -1.56], [r, 2.91, 0.24]);
        awning.block(hue, i * 0.34, 2.37, -1.56, 0.34, 0.25, 0.065);
      }
      for (const x of [-1.43, 1.43]) awning.beam(timber, [x, 1.78, 0], [x, 2.44, -1.48], 0.11);
      const material = new MeshLambertNodeMaterial({ vertexColors: true });
      const canopy = awning.mesh(material);
      const chest = box.mesh(material);
      chest.castShadow = chest.receiveShadow = true;
      ctx.scene.add(chest, canopy);
      ctx.frame(() => {
        canopy.visible = !!ctx.sim.year.household?.awning;
      });
    }
    place([-261, yard, 4]);
    brazier(0, 0.75, 0, 0.31);
    // Forge a flared bowl above a broad foot. The coals sit below the
    // rolled lip and support the existing fire at 0.75 m.
    timberwork.lathe(0x423631, 0, 0, [
      [-0.1, 0.37],
      [0.055, 0.37],
      [0.085, 0.31],
      [0.26, 0.19],
      [0.33, 0.19],
      [0.4, 0.32],
      [0.62, 0.437],
      [0.77, 0.464],
    ]);
    timberwork.lathe(0x775342, 0, 0, [
      [0.737, 0.449],
      [0.763, 0.482],
      [0.802, 0.482],
      [0.81, 0.43],
    ]);
    timberwork.lathe(0x914128, 0, 0, [
      [0.81, 0.43],
      [0.708, 0.39],
    ]);
    timberwork.lathe(0x501d10, 0, 0, [
      [0.708, 0.39],
      [0.72, 0],
    ]);
    for (let i = 0; i < 12; i++) {
      const angle = (i * tau) / 12;
      const sin = Math.sin(angle),
        cos = Math.cos(angle);
      timberwork.beam(
        iron,
        [0.266 * cos, 0.36, 0.266 * sin],
        [0.465 * cos, 0.773, 0.465 * sin],
        0.047,
      );
    }
    for (let i = -1; i <= 1; i++) {
      const z = i * 0.157;
      timberwork.block(
        i === 0 ? 0x311b15 : 0x48291d,
        0,
        0.742,
        z,
        i === 0 ? 0.66 : 0.528,
        0.088,
        0.134,
        0.038 * i,
      );
      timberwork.block(0xb23e17, 0.04, 0.762, z - 0.061, 0.33, 0.047, 0.035, 0.038 * i);
    }
    ctx.terrain.solids?.add('stone', -261, 4, 0.5, 1);
  }
  const stone = masonry();
  const snow = new MeshLambertNodeMaterial({ vertexColors: true });
  snow.positionNode = positionLocal.mul(standing);
  const banks = drifts.mesh(snow);
  banks.receiveShadow = true;
  banks.visible = false;
  ctx.sim.onTick(() => {
    banks.visible = winter.value > 0.65;
  });
  ctx.scene.add(banks);
  standards(ctx, timberwork, witness);
  const wood = new MeshLambertNodeMaterial({ side: DoubleSide, vertexColors: true });
  const flame = new MeshBasicNodeMaterial({ side: DoubleSide });
  const fire = coals.mesh(flame);
  fire.geometry.setAttribute('tongue', new Float32BufferAttribute(tongues, 3));
  const tongue = attribute<'vec3'>('tongue', 'vec3');
  const beat = clock.mul(8.6).add(tongue.y, positionLocal.z.mul(0.79), tongue.x.mul(-4.7));
  const gust = clock.mul(2.8).add(positionLocal.z).sin().mul(0.25).add(0.62);
  flame.positionNode = positionLocal
    .add(
      vec3(
        beat.sin().mul(0.19).sub(gust.mul(tongue.x)),
        beat.mul(0.67).sin().mul(0.23),
        beat.cos().mul(0.17).add(gust.mul(tongue.x, 0.61)),
      ).mul(tongue.z, tongue.x),
    )
    .mul(standing);
  // Let individual tips fade as they curl away from the hot core.
  const flameHeight = tongue.x.add(beat.sin().mul(0.09));
  flame.colorNode = mix(
    vec3(5, 1.95, 0.25),
    vec3(1.4, 0.095, 0.003),
    smoothstep(0.06, 0.7, flameHeight),
  );
  flame.transparent = true;
  flame.depthWrite = false;
  flame.opacityNode = smoothstep(0.22, 0.97, flameHeight).oneMinus().mul(0.78);
  ctx.scene.add(fire);
  const hearth = vec3(
    positionWorld.x.abs().sub(285.28),
    positionWorld.y.sub(18.62),
    positionWorld.z.abs().sub(4.6),
  );
  const heat = hearth
    .length()
    .mul(-0.67)
    .exp()
    .mul(clock.mul(6.7).add(positionWorld.z.sign()).sin().mul(0.13).add(1.18));
  const rake = clock.mul(4.1).add(hearth.y.mul(1.72), hearth.z.mul(2.3)).sin().mul(0.25).add(0.86);
  const doorway = positionWorld.sub(vec3(...shelter.threshold));
  const across = doorway.x.mul(Math.cos(shelter.yaw)).add(doorway.z.mul(Math.sin(shelter.yaw)));
  const depth = doorway.z.mul(Math.cos(shelter.yaw)).sub(doorway.x.mul(Math.sin(shelter.yaw)));
  const open = smoothstep(0.17, 1.48, shelter.door.abs());
  const slit = smoothstep(0.49, 0.68, across.abs())
    .oneMinus()
    .mul(smoothstep(0.04, 0.096, doorway.y.abs()).oneMinus(), depth.sub(0.42).abs().mul(-10).exp());
  const wipe = smoothstep(0.48, 0.65, across.sub(open.oneMinus().mul(1.34)).abs());
  const welcome = doorway
    .length()
    .mul(-1.56)
    .exp()
    .mul(open, wipe.oneMinus())
    .add(slit.mul(1.4, open.oneMinus()));
  const hearthGlow = doorway
    .sub(vec3(-Math.sin(shelter.yaw) * 2.46, 0.45, Math.cos(shelter.yaw) * 2.46))
    .length()
    .mul(-1.93)
    .exp();
  const spill = vec3(0.52, 0.126, 0.019)
    .mul(
      rake,
      heat.add(
        hearth
          .mul(vec3(0.26, 0.52, 0.72))
          .length()
          .negate()
          .exp()
          .mul(0.31),
      ),
    )
    .add(vec3(1.3, 0.38, 0.046).mul(welcome.add(hearthGlow.mul(2.7))))
    .add(
      vec3(9.3, 1.79, 0.19).mul(
        positionWorld
          .distance(vec3(...porch))
          .mul(-0.71)
          .exp(),
        rake,
      ),
    );
  const char = smoothstep(0.5, 1.52, hearth.y).mul(
    smoothstep(2, 5, hearth.y).oneMinus(),
    hearth.xz.length().mul(-0.53).exp(),
  );
  stone.colorNode = stone.colorNode!.mul(char.mul(-1.52).add(1));
  const slick = paint.sample(positionWorld.xz.mul(vec2(0.73, 0.24))).g;
  const steps = normalWorld.y.max(0).mul(smoothstep(2, 5, hearth.y.negate()), slick.pow2(), 4);
  const axis = positionWorld.x.abs();
  const edge = normalWorld
    .dot(vec3(-0.34, 0.37, -0.86))
    .max(0)
    .pow(5);
  const wetStone = smoothstep(277, 287, positionWorld.x).mul(
    smoothstep(39, 46, positionWorld.z.abs()).oneMinus(),
    smoothstep(2, 9, hearth.z.abs()),
    smoothstep(11, 36, positionWorld.y).mul(0.7).add(0.42),
  );
  const rimLight = vec3(0.32, 0.174, 0.105).mul(
    wetStone,
    edge.mul(2.8).add(normalWorld.y.max(0).mul(0.52), 0.065),
    stone.colorNode,
    slick.mul(0.64).add(0.63),
    vertexColor().r.mul(4).add(0.49),
  );
  const fore = positionWorld.z.abs().lessThan(20);
  const shaft = vec3(
    fore.select(axis.sub(293), axis.sub(295).abs().min(axis.sub(322).abs())),
    positionWorld.y.sub(15.86),
    positionWorld.z.abs().sub(fore.select(11, 30)),
  );
  const firelight = vec3(0.98, 0.34, 0.073).mul(
    shaft.length().mul(-0.64).exp(),
    clock.mul(4.8).sin().mul(0.11).add(1),
  );
  const waterline = positionWorld.xz.sub(vec2(-35, -45)).length();
  const polished = smoothstep(0.79, 0.96, waterline).mul(
    smoothstep(1.15, 1.32, waterline).oneMinus(),
    normalWorld.y.max(0),
    slick.mul(0.42).add(0.17),
  );
  Object.assign(stone, {
    emissiveNode: spill
      .mul(stone.colorNode, steps.add(0.76), vertexColor().r.mul(1.53).add(0.23))
      .add(firelight, rimLight, vec3(0.51, 0.56, 0.61).mul(polished)),
  });
  Object.assign(wood, {
    emissiveNode: spill.mul(vertexColor().r.mul(2.2).add(0.06)).add(firelight),
  });
  const boards = positionWorld.xz.add(positionWorld.y.mul(vec2(0.034, 0.58)));
  wood.colorNode = vec3(
    paint
      .sample(boards.mul(0.21))
      .r.mul(0.84)
      .add(0.56)
      .mul(paint.sample(positionWorld.xz.add(positionWorld.y).mul(0.86)).g.mul(0.58).add(0.7)),
  );
  const shingles = new MeshLambertNodeMaterial({ side: DoubleSide });
  const grain = paint.sample(positionWorld.xz.mul(0.59)).g;
  const course = positionWorld.y.mul(3.52).add(grain.mul(0.16));
  const shingle = positionWorld.x
    .mul(normalWorld.z.abs())
    .sub(positionWorld.z.mul(normalWorld.x.abs()))
    .mul(3)
    .add(course.floor().mul(0.5), grain.mul(0.17));
  const tileLight = paint.sample(vec2(shingle.floor(), course.floor()).mul(0.129)).r;
  // Fade sub-pixel mortar before the island zoom. The broad weathering stays.
  const detail = smoothstep(27, 65, cameraPosition.distance(positionWorld)).oneMinus();
  const seam = mix(
    0.95,
    smoothstep(0, 0.14, course.fract().min(shingle.fract())).mul(0.31).add(0.69),
    detail,
  );
  Object.assign(shingles, {
    emissiveNode: illumination().mul(
      seam,
      grain.pow2(),
      normalWorld.y.abs(),
      normalWorld.x.mul(-0.82).add(1.31),
    ),
  });
  const cap = smoothstep(0.48, 0.94, normalWorld.y.abs().add(grain.mul(0.38))).mul(winter);
  shingles.colorNode = mix(vertexColor().rgb, vec3(0.49, 0.54, 0.6), cap).mul(
    wetness(positionWorld.z).mul(-0.81).add(1),
    mix(1, tileLight.mul(0.64).add(0.74), detail),
    grain.mul(0.51).add(0.76),
    seam,
    clayRelief(),
  );
  const lamps = new MeshBasicNodeMaterial({ side: DoubleSide, vertexColors: true });
  const passing = smoothstep(
    0.035,
    0.13,
    clock.mul(0.48).add(positionWorld.z.mul(0.081)).sin().sub(0.31).abs(),
  );
  const watch = positionWorld.x.abs().greaterThan(290).and(positionWorld.y.greaterThan(23));
  const inside = doorway.sub(vec3(-0.24, 0.57, 0)).length();
  const recess = smoothstep(0.38, 1.67, inside).oneMinus();
  lamps.colorNode = vec3(clock.mul(5).add(positionWorld.x).sin().mul(0.61).add(5.4)).mul(
    watch.select(passing.mul(0.52).add(0.05), 1),
    smoothstep(1.4, 2.28, doorway.xz.length()).max(recess.pow2().mul(1.58).add(0.027)),
  );
  bridges(ctx, witness, masonry(), lamps.clone(), lights);
  const wool = new MeshLambertNodeMaterial({ side: DoubleSide, vertexColors: true });
  const faded = paint.sample(positionWorld.zy.mul(vec2(0.47, 0.076))).g;
  wool.colorNode = vec3(faded.mul(0.88).add(0.5).mul(grain.mul(0.49).add(0.72)));
  const hem = smoothstep(0, 7, positionLocal.y.sub(31).negate());
  for (const surface of [stone, wood, shingles, lamps]) {
    surface.positionNode = positionLocal.mul(standing);
  }
  wool.positionNode = positionLocal
    .add(
      vec3(
        clock.mul(2.7).add(positionLocal.y).sin().mul(0.17, hem),
        0,
        positionLocal.x.mul(2.3).add(clock.mul(3.3)).sin().mul(0.21, hem),
      ),
    )
    .mul(standing);
  // Terrace faces sit above the sloping bank. Only their top surfaces support actors.
  const stepsMesh = terraces.mesh(stone);
  ctx.terrain.solids?.roof(stepsMesh);
  stepsMesh.castShadow = stepsMesh.receiveShadow = true;
  ctx.scene.add(stepsMesh);
  const pitched = roofs.mesh(shingles);
  tileRolls(pitched.geometry, rolls);
  for (const batch of [walls.mesh(stone), pitched, timberwork.mesh(wood), cloth.mesh(wool)]) {
    if (batch.material === stone || batch.material === wood) ctx.terrain.solids?.walls(batch);
    else if (batch.material === shingles) ctx.terrain.solids?.roof(batch);
    batch.castShadow = batch.receiveShadow = true;
    ctx.scene.add(batch);
  }
  // Keep the freestanding stall outside the castle roof cutaway and wall colliders.
  if (ctx.sim.year.breakfast) {
    const stall = new Carving();
    fishStall(ctx, stall);
    const timber = new MeshLambertNodeMaterial({ side: DoubleSide, vertexColors: true });
    timber.colorNode = wood.colorNode;
    const shop = stall.mesh(timber);
    ctx.terrain.solids?.walls(shop);
    shop.castShadow = shop.receiveShadow = true;
    ctx.scene.add(shop);
  }
  ctx.scene.add(windows.mesh(lamps));
  return { flues, hearths, lights, doors, shelter, stone };
}
