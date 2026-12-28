import { districtX, districtZ, intakeRoad } from '../../sim/intake-road';
import { Carving, dice, type Point } from './paint';
import { fixed } from './sight';

type Height = (x: number, z: number) => number;
const oak = 0x6e482f;
const tar = 0x432e23;
const strap = 0x353134;
const brass = 0xbb9252;
const flax = 0xc6a671;
const lime = 0xc2ae8e;
const ashlar = [0x938777, 0xa39783, 0xa79178, 0x948775, 0xac9f88];

// The inside and outside are both seen on foot. Close the vault between the
// two faces and vary the projection of the voussoirs, including the keystone.
function entrance(c: Carving, ground: Height) {
  const x = districtX - 214,
    z = districtZ - 9.1;
  const y = Math.max(ground(x - 2.6, z), ground(x + 2.6, z));
  c.section([x, y + 6.05, z, 2.78]);
  c.at([x, y, z]);
  const count = 17;
  const arc = (i: number, r: number, depth: number): Point => {
    const a = ((2 * i) / count - 1) * 0.636;
    return [r * Math.sin(a), r * Math.cos(a), depth];
  };
  for (let i = 0; i < count; i++) {
    const key = i === 8;
    const face = key ? 1.12 : 1.012 + (i % 3) * 0.012;
    const inner = key ? 4.45 : 4.5;
    const outer = key ? 5.15 : 4.96;
    c.shadedQuad(
      0x74675a,
      arc(i, inner, -face),
      arc(i + 1, inner, -face),
      arc(i + 1, inner, face),
      arc(i, inner, face),
      0.76,
      0.76,
      0.9,
      0.9,
    );
    for (const side of [-1, 1]) {
      const a = arc(i, 4.5, 0.91 * side),
        b = arc(i + 1, 4.5, 0.91 * side);
      c.shadedQuad(0x82776a, a, b, [b[0], 5.25, b[2]], [a[0], 5.25, a[2]], 0.38, 0.38, 1, 1);
      const u = arc(i + 0.023, inner, side * face),
        v = arc(i + 0.977, inner, side * face);
      const l = arc(i + 0.023, outer, side * face),
        r = arc(i + 0.977, outer, side * face);
      c.shadedQuad(key ? 0xe0c293 : ashlar[i % 5], u, v, r, l, 0.74, 0.74, 1.1, 1.1);
      c.face(0x6a5b49, l, r, arc(i + 0.977, outer, side * 0.9), arc(i + 0.023, outer, side * 0.9));
      for (const t of [i + 0.023, i + 0.977]) {
        c.face(
          0x635243,
          arc(t, inner, side * face),
          arc(t, outer, side * face),
          arc(t, outer, side * 0.9),
          arc(t, inner, side * 0.9),
        );
      }
    }
  }
  c.block(0x776955, 0, 5.24, 0, 5.49, 0.17, 2.13);
  c.block(lime, 0, 5.38, 0, 5.56, 0.14, 2.27);
  for (const s of [-1, 1]) {
    c.block(0x8b8070, 0, 5.68, s * 0.94, 5.5, 0.48, 0.29);
    c.block(lime, 0, 5.97, s * 0.94, 5.59, 0.12, 0.39);
    for (let i = -4; i <= 4; i++) {
      c.block(ashlar[(i + 5) % 5], i * 0.61, 5.67, s * 1.086, 0.595, 0.43, 0.056);
      c.block(0x685d51, i * 0.61, 5.108, s * 1.012, 0.14, 0.18, 0.193);
    }
    // Bolt the winch to the court side, between the open leaves.
    c.block(tar, s * 1.8, 4.64, -1.12, 0.19, 0.95, 0.196);
    c.block(strap, s * 1.8, 4.68, -1.26, 0.31, 0.39, 0.22);
    c.block(brass, s * 1.8, 4.72, -1.38, 0.1, 0.11, 0.09);
    c.beam(strap, [s * 1.8, 4.4, -1.2], [s * 1.42, 4.72, -1.29], 0.07);
    for (let i = 0; i < 8; i++) {
      c.block(i % 2 ? 0xad8756 : 0x80633f, s * (1.02 + 0.043 * i), 4.74, -1.265, 0.041, 0.34, 0.33);
    }
    c.beam(0xa68352, [s * 1.17, 4.61, -1.39], [s * 1.17, 4.4, -0.62], 0.037);
    c.block(strap, 0, 5.68, s * 1.13, 0.48, 0.4, 0.065);
    c.beam(brass, [s * 0.13, 5.57, s * 1.185], [-s * 0.13, 5.79, s * 1.185], 0.052);
    c.beam(brass, [-s * 0.13, 5.57, s * 1.185], [s * 0.13, 5.79, s * 1.185], 0.052);
  }
  c.block(oak, 0, 4.74, -1.26, 4.12, 0.27, 0.26);
  // Raised portcullis. Keep even the teeth well above the loaded carriage.
  for (let i = -11; i <= 11; i++) {
    const u = i * 0.211;
    const v = Math.sqrt(4.5 ** 2 - u ** 2) - 0.41;
    c.block(strap, u, v + 0.29, 0, 0.064, 0.58, 0.083);
    c.lathe(
      0x27272a,
      u,
      0,
      [
        [v - 0.104, 0.003],
        [v + 0.035, 0.073],
      ],
      4,
    );
  }
  c.block(strap, 0, 4.23, 0, 4.94, 0.103, 0.128);
  // Continue the gate stones into the tower plinths on both approaches.
  for (const s of [-1, 1]) {
    const tx = x + s * 3.66,
      ty = ground(tx, z);
    c.section([tx, ty + 9.56, z, Math.hypot(1.02, 1.02)]);
    c.at([tx, ty, z]);
    for (const f of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        c.block(ashlar[i + 1], (i - 1) * 0.749, 0.259, f * 1.109, 0.733, 0.568, 0.105);
      }
      for (let i = 0; i < 6; i++) {
        c.block(
          ashlar[i % 5],
          -s * 0.91,
          0.94 + i * 0.456,
          f * 1.105,
          0.39 + (i % 2) * 0.13,
          0.439,
          0.157,
        );
      }
      c.block(lime, -s * 0.906, 3.531, f * 1.079, 0.61, 0.16, 0.265);
    }
  }
}

// Tally rail and pairs of wrist irons on the wall between the unload doors
// and the folded gate. The middle pair has gone out with the convoy.
function custodyRail(c: Carving, ground: Height) {
  const x = districtX - 217.97,
    z = districtZ - 12.26,
    y = ground(x, z);
  c.section([x, y + 3.8, z, 1.76]);
  c.at([x, y, z], -Math.PI / 2);
  c.block(tar, 0, 1.85, 0, 2.56, 0.34, 0.126);
  c.block(oak, 0, 2.04, 0.048, 2.69, 0.092, 0.26);
  for (let i = -2; i <= 2; i++) {
    const u = i * 0.481;
    c.block(strap, u, 1.85, 0.091, 0.099, 0.28, 0.064);
    c.block(brass, u, 1.916, 0.135, 0.049, 0.048, 0.032);
    c.block(strap, u, 1.8, 0.17, 0.054, 0.053, 0.174);
    if (!i) continue;
    for (const s of [-1, 1]) {
      const a = u + s * 0.105,
        b = 1.31 + 0.048 * ((i * s + 2) % 3);
      c.beam(strap, [u, 1.808, 0.188], [a, b + 0.084, 0.15], 0.026);
      const point = (t: number, r: number): Point => [
        a + r * Math.sin((t * Math.PI) / 5),
        b + r * Math.cos((t * Math.PI) / 5),
        0.15,
      ];
      for (let j = 0; j < 10; j++) {
        c.shadedQuad(
          0x49454a,
          point(j, 0.106),
          point(j + 1, 0.106),
          point(j + 1, 0.068),
          point(j, 0.068),
          0.6,
          0.66,
          1.6,
          1.54,
        );
      }
      c.block(brass, a, b + 0.081, 0.15, 0.051, 0.05, 0.06);
    }
  }
}

// The existing two banner stanchions are the footings. Keep their fronts
// and the working bay clear. The tackle is secured up at the east end.
function freightLintel(c: Carving, ground: Height, x: number, z: number) {
  const y = ground(x, z);
  c.section([x, y + 5.06, z, 3.04]);
  c.at([x, y, z]);
  for (const s of [-1, 1]) {
    const u = s * 2.75;
    c.block(oak, u, 3.22, 0.118, 0.26, 2.95, 0.24);
    c.beam(tar, [u, 3.27, 0.117], [s * 1.59, 4.289, 0.117], 0.211, 0.19);
    c.beam(oak, [u, 4.38, 0.117], [0, 4.92, 0.117], 0.119, 0.21);
    for (const v of [2.13, 3.38, 4.08, 4.53]) {
      c.block(strap, u, v, 0.118, 0.298, 0.099, 0.266);
      for (const t of [-1, 1]) c.block(brass, u, v, 0.118 + t * 0.141, 0.043, 0.042, 0.03);
    }
    c.block(strap, s * 1.47, 4.38, 0.117, 0.131, 0.389, 0.356);
    for (const t of [-1, 1]) {
      c.block(brass, s * 1.47, 4.38, 0.117 + t * 0.18, 0.05, 0.057, 0.036);
      c.beam(0x30908a, [0, 4.79, 0.117 + t * 0.192], [s * 0.29, 4.38, 0.117 + t * 0.192], 0.09);
      c.beam(0x30908a, [0, 3.97, 0.117 + t * 0.192], [s * 0.29, 4.38, 0.117 + t * 0.192], 0.09);
    }
  }
  c.block(oak, 0, 4.38, 0.117, 6.16, 0.34, 0.32);
  c.block(tar, 0, 4.895, 0.117, 0.54, 0.14, 0.35);
  c.block(tar, 0, 4.382, 0.117, 0.42, 0.97, 0.279);
  for (let i = 0; i < 5; i++)
    c.block(i % 2 ? flax : 0xac8346, 0.97 + 0.042 * i, 4.38, 0.117, 0.041, 0.404, 0.386);
  for (const s of [-1, 1]) {
    c.beam(flax, [1.053 + s * 0.078, 4.24, 0.111], [1.053 + s * 0.078, 3.83, 0.111], 0.034);
    c.block(tar, 1.053, 3.89, 0.11 + s * 0.091, 0.275, 0.28, 0.054);
    c.block(brass, 1.053, 3.89, 0.11 + s * 0.125, 0.069, 0.07, 0.04);
  }
  c.beam(flax, [1.083, 3.85, 0.16], [2.78, 3.12, 0.27], 0.033);
  c.block(strap, 2.75, 3.08, 0.286, 0.2, 0.17, 0.095);
  for (let i = 0; i < 4; i++)
    c.block(i % 2 ? flax : 0xaa8858, 2.75, 3.04 + i * 0.038, 0.169, 0.34, 0.035, 0.36);
}

// Support a reed shade on the actual end posts. The rows descend into
// the valley. Derive the fall of each rafter from its two bearing points.
function vineyard(c: Carving, ground: Height) {
  const random = dice(27191);
  const post = (row: number, end: number): Point => {
    const x = -204 + row * 3.3,
      z = 9 - row * 0.75;
    const slope = (ground(x, z + 3) - ground(x, z - 3)) / 6;
    return [x, ground(x, z) + end * slope, z + end];
  };
  for (let row = 0; row < 4; row++) {
    const [x, y, z] = post(row, 0);
    c.section(fixed);
    c.at([x, y, z]);
    for (const end of [-3, 0, 3]) {
      const h = post(row, end)[1] - y;
      for (const v of [1.43, 1.71]) c.block(0xbc9657, 0, h + v, end, 0.162, 0.064, 0.157);
      if (end) c.beam(oak, [0, h + 0.92, end], [0, h + 1.56, end * 0.72], 0.091);
    }
    for (const s of [-1, 1]) {
      let t = -3.16;
      while (t < 3.14) {
        const b = Math.min(3.19, t + 0.37 + random() * 0.42);
        const u = s * (0.286 + random() * 0.037);
        const h = ground(x + u, z + (t + b) / 2) - y;
        c.block(
          ashlar[Math.floor(random() * ashlar.length)],
          u,
          h + 0.014,
          (t + b) / 2,
          0.133,
          0.244 + random() * 0.061,
          b - t - 0.014,
        );
        const earth = (a: number, n: number): Point => [
          n,
          ground(x + n, z + a) - y + (n ? 0.106 : 0.19),
          a,
        ];
        c.shadedQuad(
          0x785137,
          earth(t, 0),
          earth(b, 0),
          earth(b, u),
          earth(t, u),
          0.95,
          1.25,
          0.71,
          0.72,
        );
        t = b;
      }
    }
  }
  // Two adjoining rows already have full-height timber posts. Build the
  // shelter over their rear half only. Leave every aisle open to riders.
  const bearing = (a: number, b: number): Point => {
    const [x0, y0, z0] = post(1, b * 3),
      [x1, y1, z1] = post(2, b * 3);
    return [x0 + (x1 - x0) * a, y0 + (y1 - y0) * a + 4.09 - b * 0.37, z0 + (z1 - z0) * a];
  };
  const [cx, cy, cz] = bearing(0.5, 0.5);
  c.section([cx, cy + 1, cz, 2.28]);
  c.at([0, 0, 0]);
  for (const s of [0, 1]) {
    for (const b of [0, 1]) {
      const [x, y, z] = bearing(s, b);
      c.block(oak, x, y - 1.25, z, 0.15, 2.89, 0.15);
      c.block(flax, x, y - 0.3, z, 0.18, 0.08, 0.18);
      c.beam(oak, [x, y - 0.63, z], bearing(s ? 0.82 : 0.18, b), 0.106);
    }
    c.beam(tar, bearing(0, s), bearing(1, s), 0.149);
    c.beam(oak, bearing(s, 0), bearing(s, 1), 0.165);
  }
  for (let i = 0; i < 27; i++) {
    const a = (i - 1) / 25;
    const p = (u: number, b: number): Point => {
      const [x, y, z] = bearing(u, b);
      return [x, y + 0.108 - 0.18 * Math.sin(Math.PI * b), z];
    };
    const end = 1.03 + random() * 0.08;
    for (let j = 0; j < 5; j++) {
      const b = j / 5 - 0.062,
        t = j === 4 ? end : b + 0.2;
      c.shadedQuad(
        i % 7 === 0 ? 0x765331 : i % 3 ? 0xb88a48 : 0xb4975b,
        p(a, b),
        p(a + 0.038, b),
        p(a + 0.038, t),
        p(a, t),
        0.72,
        1.09,
        1.05,
        0.88,
      );
    }
  }
}

export function routeStructures(c: Carving, ground: Height) {
  entrance(c, ground);
  custodyRail(c, ground);
  freightLintel(c, ground, -221.1, 5.5);
  freightLintel(c, ground, districtX - 221.1, districtZ + 5.5);
  vineyard(c, ground);
}

// Walkable repairs only. Follow the terrain at each corner of each course,
// keeping the work surfaces level with the existing ground contact bias.
export function routeSurfaces(c: Carving, ground: Height) {
  c.section(fixed);
  c.at([0, 0, 0]);
  const random = dice(9189);
  const p = (x: number, z: number, h = 0.031): Point => [x, ground(x, z) + h, z];
  const slab = (
    color: number,
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    shade = 1,
  ) => {
    c.shadedQuad(
      color,
      p(x, z, h),
      p(x + w, z, h),
      p(x + w, z + d, h),
      p(x, z + d, h),
      0.79 * shade,
      shade,
      1.04 * shade,
      0.9 * shade,
    );
  };
  // Repairs sit inside the two turning wheel tracks. Stagger the ends
  // and sink worn corners into the gravel instead of paving a straight bar.
  const repairs = dice(3917);
  for (let i = 0; i < 15; i++) {
    const travel = districtX - 218.24 + i * 0.46;
    for (let j = -3; j <= 3; j++) {
      const edge = Math.abs(j) === 3 || i < 2 || i > 12;
      if (repairs() < (edge ? 0.55 : 0.1)) continue;
      const offset = j * 0.43;
      const corner = (u: number, v: number): Point => {
        const a = intakeRoad(travel + u);
        const d = offset + v;
        return p(
          a.x + Math.cos(a.yaw) * d,
          a.z - Math.sin(a.yaw) * d,
          0.023 + repairs() * 0.007 - (edge ? repairs() * 0.011 : 0),
        );
      };
      const tint = (edge ? 0.61 : 0.75) + repairs() * 0.18;
      c.shadedQuad(
        ashlar[Math.floor(repairs() * ashlar.length)],
        corner(0, -0.202),
        corner(0.438, -0.202),
        corner(0.438, 0.202),
        corner(0, 0.202),
        0.9 * tint,
        tint,
        1.04 * tint,
        0.83 * tint,
      );
    }
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 33; i++) {
      const d = districtX - 219.3 + 0.21 * i;
      const width = 0.103 + 0.11 * random();
      const groove = (u: number, v: number): Point => {
        const a = intakeRoad(d + u);
        return p(
          a.x + Math.cos(a.yaw) * (s * 0.65 + v),
          a.z - Math.sin(a.yaw) * (s * 0.65 + v),
          0.034,
        );
      };
      const tint = 0.61 + random() * 0.31;
      if (random() < 0.11) continue;
      for (const f of [-1, 1])
        c.shadedQuad(
          0x947958,
          groove(0, 0),
          groove(0.2, 0),
          groove(0.203, f * width),
          groove(0.012, f * width),
          tint,
          tint,
          1.37,
          1.28,
        );
    }
  }

  // Raised drain grilles at the fixed oven and the street register. The
  // clerk and any temporarily parked stock leave no permanent shadow.
  for (const [x, z, n] of [
    [-260.9, 4.31, 10],
    [-225.48, -3.72, 11],
    [districtX - 225.48, districtZ - 3.72, 11],
    [-235.6, -3.69, 9],
  ]) {
    for (let i = 0; i < n; i++) {
      const a = x + 0.465 * i;
      slab(0x4a3e34, a, z, 0.45, 0.34, 0.028);
      for (let j = 0; j < 5; j++) slab(0x716862, a + j * 0.09, z, 0.042, 0.338, 0.037);
      for (const side of [-1, 1]) slab(0x9f9079, a, z + 0.122 + side * 0.231, 0.451, 0.095, 0.042);
    }
  }
  for (const [x, z, n] of [
    [-260.97, 4.79, 11],
    [-225.88, -4.37, 12],
    [districtX - 225.88, districtZ - 4.37, 12],
    [-235.7, -4.34, 9],
  ]) {
    for (let i = 0; i < n; i++)
      slab(ashlar[i % 5], x + 0.48 * i, z, 0.466, 0.49, 0.032, 0.69 + 0.33 * random());
  }
  // Sweep flour and burnt crust against the oven lip, wood curls into the
  // sawmill drain. Avoid a uniform confetti pattern on the through road.
  for (const [x, z, w, d, light, dark] of [
    [-258.33, 4.83, 1.93, 0.33, 0xe6d3a8, 0x37261a],
    [-222.41, 10.57, 0.34, 3.61, 0xc4985f, 0x895233],
    [-219.91, 8.72, 0.29, 2.9, 0xb68d5e, 0x645134],
  ]) {
    for (let j = 0; j < 58; j++) {
      const u = x + (random() - 0.5) * w,
        v = z + (random() - 0.5) * d;
      const r = 0.014 + random() * 0.069;
      c.shadedQuad(
        j % 3 ? light : dark,
        p(u - r, v, 0.044),
        p(u, v - r * 0.38, 0.05),
        p(u + r, v - 0.034, 0.058),
        p(u, v + r * 0.37, 0.043),
        0.65,
        1.36,
        1.21,
        0.74,
      );
    }
  }

  // Reclaimed timber bears the load on the soft section between the
  // existing two gutters. Cut every board at the wear lines.
  for (const [dx, dz] of [
    [0, 0],
    [districtX, districtZ],
  ]) {
    const cuts = [-1.41, -0.89, -0.68, -0.51, 0, 0.51, 0.68, 0.89, 1.41];
    const tint = [0.84, 1.07, 0.59, 0.94, 1.05, 0.97, 0.58, 1.09, 0.75];
    for (let i = 0; i < 29; i++) {
      const z = dz + 5.84 + i * 0.226;
      const grain = [0x94704b, 0x917253, 0x987e60, 0x866243, 0xa88863][Math.floor(random() * 5)];
      for (let j = 0; j < cuts.length - 1; j++) {
        const a = dx - 221.1 + cuts[j],
          b = dx - 221.1 + cuts[j + 1];
        c.shadedQuad(
          grain,
          p(a, z),
          p(b, z),
          p(b, z + 0.209),
          p(a, z + 0.209),
          tint[j],
          tint[j + 1],
          tint[j + 1] * 1.14,
          tint[j] * 1.13,
        );
      }
      for (const s of [-1, 1]) {
        slab(strap, dx - 221.12 + s * 1.284, z + 0.075, 0.049, 0.046, 0.039);
        const x = dx - 221.1 + random() * 1.79 - 0.894;
        slab(0x63472f, x, z + 0.025 + random() * 0.159, 0.11 + random() * 0.25, 0.012, 0.037);
      }
    }
    // Rear loading edge, behind the three hands-on stations.
    for (let row = 0; row < 3; row++) {
      for (let j = 0; j < 15; j++) {
        const x = dx - 232.62 + j * 0.584 + (row % 2) * 0.221;
        const z = dz + 16.71 + row * 0.369;
        slab(ashlar[(j + 2 * row) % 5], x, z, 0.565, 0.351, 0.027, 0.86 + random() * 0.29);
      }
    }
  }

  // Reused sill stones bridge the records threshold and freight turn.
  // At the blind end of the street the last course breaks into the verge.
  const repair = dice(93314);
  for (const [x, z, cols, rows] of [
    [-227.8, -5.08, 13, 5],
    [-235.4, 1.55, 19, 6],
    [-236.8, -2.25, 5, 9],
  ]) {
    for (let i = 0; i < rows; i++) {
      const first = x < -236 ? Math.floor(repair() * 3) : 0;
      for (let k = first; k < cols; k++) {
        const u = districtX + x + k * 0.58 + (i % 2) * 0.21;
        const v = districtZ + z + i * 0.414;
        const hue = ashlar[Math.floor(repair() * ashlar.length)];
        const cap = k === first || k === cols - 1;
        // Keep the doorway course and the centre of the blind lane level.
        const spine = x < -236 && k === Math.floor(cols / 2);
        const worn = !spine && (cap || (i === 0 && x < -230) || i === rows - 1);
        if (worn && repair() < (cap ? 0.38 : 0.15)) continue;
        const tint = (worn ? 0.58 : 0.72) + repair() * 0.25;
        if (!worn) {
          slab(hue, u, v, 0.565, 0.399, 0.027, tint);
          continue;
        }
        // Broken end stones settle into the dirt around the register.
        const corner = (a: number, b: number) =>
          p(u + a, v + b, 0.028 - repair() * (cap ? 0.049 : 0.024));
        c.shadedQuad(
          hue,
          corner(0, 0),
          corner(0.565, 0),
          corner(0.565, 0.399),
          corner(0, 0.399),
          tint * 0.74,
          tint,
          tint * 0.91,
          tint * 0.83,
        );
      }
    }
  }
}
