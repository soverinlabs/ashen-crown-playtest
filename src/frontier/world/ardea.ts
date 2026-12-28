import { watchFork } from '../../sim/route-operation';
import { fruitLot, business } from '../../sim/market';
import type { FrontierContext } from '../types';
import type { lots } from './island';
import exits from './exits.json';
import { Carving, dice } from './paint';
import { prisonPlot } from './riverside';

// Keep front doors and pedestrian routes on the same side of every bend.
export const streets = [
  exits[1].slice(2, 7),
  exits[0].slice(2, 5),
  [
    [-270, -22],
    [-233, -23],
    [-201, -25],
  ],
  [
    [-269, 21],
    [-221, 21],
    [-199, 16],
  ],
  [
    [-210, -4],
    [-162, -16],
    [-105, -29],
  ],
  [
    [-270, -44],
    [-241, -45],
    [-214, -40],
  ],
  [
    [-296, 68],
    [-278, 71],
    [-262, 80],
    [-251, 96],
    [-261, 112],
    [-283, 118],
    [-312, 106],
    [-329, 101],
  ],
  [
    [-201, -25],
    [-189, -34],
    [-168, -38],
    [-149, -51],
    [-137, -70],
    [-158, -89],
    [-186, -82],
    [-207, -65],
    [-214, -40],
  ],
  // The north road opens into a residential loop behind the shops.
  [
    [-284, -77],
    [-240, -78],
    [-239, -121],
    [-216, -121],
    [-215, -92],
    [-240, -78],
  ],
  [
    [-240, -78],
    [-240, -57],
  ],
];
function blocks() {
  return streets.flatMap((street, id) =>
    street.slice(1).map(([u, v], i) => {
      const [x, z] = street[i],
        length = Math.hypot(u - x, v - z);
      return { id, x, z, length, dx: (u - x) / length, dz: (v - z) / length };
    }),
  );
}

const lanes = blocks();
export function sideStreet(x: number, z: number) {
  if (x < -340 || x > -118 || z < -130 || z > 128) return 24;
  let distance = 24;
  for (const l of lanes) {
    if (l.id < 2 || l.id === 4) continue;
    const a = x - l.x,
      b = z - l.z;
    const t = Math.max(0, Math.min(l.length, l.dx * a + l.dz * b));
    distance = Math.min(distance, Math.hypot(a - l.dx * t, b - l.dz * t));
  }
  return distance;
}

export function cityWalks() {
  const walks = [
    { x: -261, z: -3.1, yaw: Math.PI / 2, radius: 3.4 },
    { x: -263, z: 3.6, yaw: Math.PI / 2, radius: 4.1 },
    // The rider leaves the hitch diagonally for Rook. Turn back along the
    // stalls before that crossing instead of meeting the shopper in its neck.
    { x: -241.7, z: 3.3, yaw: Math.PI / 2, radius: 1.9 },
    { x: -244, z: -2.6, yaw: Math.PI / 2, radius: 6 },
  ];
  for (const { id, x, z, length, dx, dz } of lanes) {
    const n = Math.ceil(length / 24);
    for (let i = 0; i < n; i++)
      for (const side of [-1, 1]) {
        let t = ((i + 0.5) * length) / n;
        let radius = (length / n) * 0.46;
        // Leave the guard posts and cart apron clear on both sides. Shorten
        // the walk itself so the walkers turn normally at their new endpoint.
        if (id === 4) {
          const fork = (watchFork.x - x) * dx + (watchFork.z - z) * dz;
          const retreat = Math.max(0, radius + 5 - Math.abs(fork - t)) / 2;
          t += Math.sign(t - fork) * retreat;
          radius -= retreat;
          // At the striped post, the east road diverges from the wheel tracks.
          // Start at the verge where the walk clears the mounted rider.
          if (i === 0 && x < watchFork.x) {
            const verge = (-5.5 - z + side * dx) / dz;
            const shift = Math.max(0, verge - (t - radius)) / 2;
            t += shift;
            radius -= shift;
          }
        }
        walks.push({
          x: x + t * dx + side * dz,
          z: z + t * dz - side * dx,
          yaw: Math.atan2(dx, dz),
          radius,
        });
      }
  }
  return walks;
}

// Keep the central approach open. Some counters back directly onto a house.
export function vendorSpot(
  x: number,
  z: number,
  yaw: number,
  clear: (x: number, z: number) => boolean,
) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  for (const [width, depth] of [
    [2.23, 0.32],
    [0.65, -1.17],
    [2.1, 0.92],
    [1.57, 1.26],
    [1.3, 1.53],
  ]) {
    for (const offset of [-width, width]) {
      const u = x + c * offset + s * depth,
        v = z - s * offset + c * depth;
      if (clear(u, v)) return { x: u, z: v, yaw: yaw + Math.atan2(-offset, 1.55 - depth) };
    }
  }
}

export function quarter(ctx: FrontierContext) {
  const grid = ctx.terrain.solids!,
    field = ctx.terrain.island!,
    ground = ctx.terrain.heightAt;
  const homes: ReturnType<typeof lots> = [];
  const random = dice(134937);
  const reserved = (x: number, z: number) => ctx.sim.year.household && prisonPlot(x, z);
  function clear(x: number, z: number, y: number) {
    return (
      Math.abs(ground(x, z) - y) < 0.64 && grid.roofAt(x, z) < y + 0.6 && !grid.nearest(x, z, 1.13)
    );
  }
  function lot(u: number, v: number, yaw: number, style: number, size: number) {
    if (ctx.sim.year.household) {
      // The freight shed takes the inside corner of the north loop. Keep
      // the cottages on the occupied side of the road and their doors clear.
      if (u > -213 && u < -198 && v < -113 && v > -128) return;
      if (v < -33 && v > -107 && Math.abs(u + 190) < 6.8) {
        u = -190 + Math.sign(u + 190) * 6.8;
        if (v < -66 && v > -73) {
          v = -66;
          size = 0.8;
        }
      }
    }
    const y = ground(u, v);
    if (
      y < 1 ||
      field.street(u, v) < 7 ||
      sideStreet(u, v) < 5.3 ||
      homes.some((h) => Math.hypot(h.u - u, h.v - v) < 5.45 * (size + h.size))
    )
      return;
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const x = u + 2 * size * (i * Math.cos(yaw) + j * Math.sin(yaw)),
          z = v + 2 * size * (j * Math.cos(yaw) - i * Math.sin(yaw));
        if (!clear(x, z, y)) return;
      }
    homes.push({ u, v, y, yaw, style, size });
    return true;
  }
  lot(-256, -16, 0, 0, 0.72);
  for (const { id, x, z, length, dx, dz } of lanes) {
    if (id >= 8) continue;
    for (const side of [-1, 1]) {
      const n = Math.max(1, Math.round(length / 11));
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.4 + random() * 0.2) * length) / n;
        const depth = side * ((id === 4 ? 16 : id < 2 ? 10 : 7.6) + random() * 2);
        const u = x + t * dx - dz * depth,
          v = z + t * dz + dx * depth;
        if (Math.abs(v) < 19 || (u < -285 && Math.abs(v) < 43)) continue;
        const placed = lot(
          u,
          v,
          Math.atan2(side * dz, -side * dx) + (random() - 0.5) * 0.2,
          random() < 0.38 ? (id === 0 ? 1 : 2) : Math.floor(random() * 3),
          0.82 + random() * 0.21,
        );
        // A smaller cottage can fit between boulders where the full frontage cannot.
        if (!placed && (id < 2 || id >= 6) && Math.abs(v) > 48) {
          for (const setback of [0, 5, 10]) {
            const yaw = Math.atan2(side * dz, -side * dx);
            if (
              [-2, 2, 0].some((shift) =>
                lot(
                  u + shift * dx - dz * side * setback,
                  v + shift * dz + dx * side * setback,
                  yaw,
                  i % 3,
                  0.76,
                ),
              )
            )
              break;
          }
        }
      }
    }
  }

  const c = new Carving();
  const trees: { x: number; y: number; z: number; h: number }[] = [];
  const detail = dice(7283);
  function arbor() {
    for (const x of [-1.42, 1.42]) {
      c.block(0x61432b, x, 1.18, 0, 0.13, 2.64, 0.14);
      c.beam(0x704932, [x, 1.77, 0], [x * 0.6, 2.39, 0], 0.1);
    }
    for (const z of [-0.36, 0, 0.36]) c.block(0x694630, 0, 2.41, z, 3.5, 0.14, 0.11);
    for (let i = -3; i <= 3; i++) c.block(0x836043, i * 0.49, 2.48, 0, 0.13, 0.13, 1.23);
    for (let i = 0; i < 48; i++) {
      const x = detail() * 3.43 - 1.715,
        z = detail() - 0.5,
        y = 2.54 + detail() * 0.23;
      c.lathe(
        [0x69842c, 0x445d21, 0x8a9837][i % 3],
        x,
        z,
        [
          [y - 0.34, 0.08],
          [y - 0.1, 0.35],
          [y + 0.15, 0.05],
        ],
        6,
      );
      if (i % 3 === 0)
        c.lathe(
          0x804582,
          x,
          z,
          [
            [y - 0.72, 0.02],
            [y - 0.4, 0.14],
            [y - 0.25, 0.07],
          ],
          6,
        );
    }
  }
  function produce() {
    for (const s of [-1, 1]) {
      for (const end of [-1, 1]) c.block(0x5c3921, s * 1.31, 0.35, end * 0.44, 0.16, 0.93, 0.16);
      c.block(0x93653a, 0, 0.66, s * 0.5, 3, 0.19, 0.14);
    }
    c.block(0x673e26, 0, 0.8, 0, 3.16, 0.16, 1.21);
    for (let i = -1; i <= 1; i++) {
      c.lathe(
        0x9a6836,
        i,
        0,
        [
          [0.87, 0.34],
          [1.12, 0.47],
          [1.17, 0.48],
          [1.18, 0.37],
          [0.98, 0],
        ],
        10,
      );
    }
  }
  const fruit = new Carving();
  for (let i = -1; i <= 1; i++) {
    for (let j = 0; j < 13; j++) {
      const r = 0.091 * Math.sqrt(j);
      const y = 1.31 - 0.017 * j;
      fruit.lathe(
        [0xba3823, 0xf7ab29, 0x98ac3c][i + 1],
        i + r * Math.sin(j * 2.4),
        r * Math.cos(j * 2.4),
        [
          [y - 0.1, 0.05],
          [y, 0.13],
          [y + 0.1, 0.04],
        ],
        6,
      );
    }
  }

  const basket = fruit.mesh();
  function frontage(
    x: number,
    z: number,
    yaw: number,
    kind: 'fruit' | 'market' | 'pine' | 'vine' | 'flowers',
  ) {
    if (reserved(x, z) && fruitLot(x, z) === undefined) return;
    // This frontage faces the approach to the fork. Keep the flowers by the
    // end of the trellis instead of in the wheel ruts.
    if (kind === 'flowers' && Math.hypot(x - watchFork.x + 6.5, z - watchFork.z - 1.75) < 1) {
      x = watchFork.x - 4;
      z = watchFork.z + 9;
    }
    const y = ground(x, z),
      dx = Math.cos(yaw),
      dz = -Math.sin(yaw);
    for (const i of [-1, 0, 1]) {
      const a = x + i * dx,
        b = z + i * dz;
      if (
        sideStreet(a, b) < 2 ||
        !clear(a, b, y) ||
        homes.some((h) => Math.hypot(h.u - a, h.v - b) < 5.2 * h.size + 0.65)
      )
        return;
    }
    c.at([x, y, z], -yaw);
    const vines = kind === 'vine' || kind === 'market';
    if (vines) {
      arbor();
      grid.cover(x, z, 1.75, 0.69, y + 3, yaw);
    }
    if (kind === 'fruit' || kind === 'market') {
      produce();
      const id = fruitLot(x, z);
      if (id !== undefined) {
        (ctx.shops ??= []).push({
          x: x / 5,
          z: z / 5,
          kind: 'shop',
          counterYaw: yaw,
          name: business(id).name,
          id: 'trade-' + id,
        });
        const stock = basket.clone();
        stock.position.set(x, y, z);
        stock.rotation.y = yaw;
        ctx.scene.add(stock);
        ctx.frame(() => {
          stock.visible =
            !ctx.sim.year.household?.traded?.includes(id) ||
            (ctx.handling?.action === 'trade-' + id && ctx.time - ctx.handling.start < 0.46);
        });
      }
      grid.add('fence', x - dx, z - dz, 0.68, vines ? 2.9 : 1.35, x + dx, z + dz);
      return;
    }
    // Keep the planting footprint and random sequence shared with the shops.
    const pots = kind === 'flowers' && Math.cos(x * 0.31 + z * 0.73) > 0;
    if (pots) {
      for (let i = -1; i <= 1; i++) {
        c.lathe(
          i ? 0x9b5235 : 0xc17945,
          i,
          0,
          [
            [-0.22, 0.24],
            [0.08, 0.32],
            [0.29, 0.45],
            [0.32, 0.47],
            [0.39, 0.47],
            [0.39, 0.4],
          ],
          10,
        );
        c.lathe(
          0x432f21,
          i,
          0,
          [
            [0.37, 0.41],
            [0.38, 0.008],
          ],
          10,
        );
      }
    } else {
      c.block(0x523a29, 0, 0.14, 0, 3.1, 0.46, 1.24);
      for (const s of [-1, 1]) {
        for (const h of [0.12, 0.34]) c.block(0x92613c, 0, h, 0.63 * s, 3.2, 0.19, 0.09);
        for (const end of [-1, 1]) c.block(0x573621, 1.51 * end, 0.21, 0.65 * s, 0.14, 0.69, 0.14);
      }
    }
    const bloom = [0xb47eda, 0xffc448, 0xe75b40, 0xffebbf][Math.floor(random() * 4)];
    for (let i = 0; i < 51; i++) {
      const u = random(),
        v = random(),
        h = 0.57 + random() * 0.41;
      if (pots && i % 4 === 0) continue;
      const angle = u * 2 * Math.PI;
      const a = pots ? (i % 3) - 1 + Math.cos(angle) * 0.34 * Math.sqrt(v) : u * 2.94 - 1.47;
      const b = pots ? Math.sin(angle) * 0.34 * Math.sqrt(v) : v * 1.1 - 0.55;
      for (let j = 0; j < 4; j++) {
        const t = angle + j * (Math.PI / 2);
        const dx = Math.cos(t),
          dz = Math.sin(t);
        const r = j % 2 ? 0.21 : 0.28;
        c.face(
          [0x405d24, 0x81923b, 0x667834, 0x50632b][j],
          [a, 0.36, b],
          [a + 0.13 * dx - 0.09 * dz, h - 0.18, b + 0.13 * dz + 0.09 * dx],
          [a + r * dx, h - 0.08, b + r * dz],
          [a + 0.13 * dx + 0.09 * dz, h - 0.18, b + 0.13 * dz - 0.09 * dx],
        );
      }
      c.lathe(
        0x50632b,
        a,
        b,
        [
          [0.37, 0.012],
          [h - 0.102, 0.018],
        ],
        3,
      );
      c.lathe(
        i % 4 ? bloom : 0xfff3dc,
        a,
        b,
        [
          [h - 0.105, 0.018],
          [h, 0.112],
          [h + 0.018, 0.026],
        ],
        4,
        angle,
      );
    }
    if (kind === 'pine') {
      const h = 3.6 + random() * 2.8;
      c.lathe(
        0x604126,
        0,
        0,
        [
          [0, 0.16],
          [h, 0.08],
        ],
        7,
      );
      trees.push({ x, y, z, h });
      grid.add('trunk', x, z, 0.16, h);
    }
    grid.add('fence', x - dx, z - dz, 0.68, vines ? 2.9 : 0.87, x + dx, z + dz);
  }
  frontage(-263.4, -4.9, 0, 'market');
  frontage(-267.4, -4.9, 0, 'flowers');
  frontage(-280.4, -7.9, 0, 'pine');
  frontage(-281.1, -4.3, 0, 'flowers');
  frontage(-258.4, -9.85, 0, 'pine');
  frontage(-254.55, -10.1, 0, 'vine');
  frontage(-252.25, -10.3, Math.PI / 2, 'flowers');
  for (const x of [-269, -261, -253, -241, -230, -222]) {
    for (const sign of [-1, 1]) {
      // Leave rider clearance beside the former intake on the north frontage.
      const bed = x === -222 && sign < 0 ? -223.25 : x;
      frontage(bed, sign * 6.8, 0, random() < 0.26 ? 'pine' : 'flowers');
    }
  }
  for (const h of homes) {
    const t = 4.25 * h.size + 1.35;
    const offset = (random() < 0.5 ? -1 : 1) * 2.75 * h.size;
    frontage(
      h.u + offset * Math.cos(h.yaw) + t * Math.sin(h.yaw),
      h.v - offset * Math.sin(h.yaw) + t * Math.cos(h.yaw),
      h.yaw,
      random() < 0.44 ? 'pine' : 'flowers',
    );
  }
  for (const h of homes) {
    const dx = Math.sin(h.yaw),
      dz = Math.cos(h.yaw);
    // Follow the terrain up to the edge of the lane, even on sloping lots.
    for (let i = 0; i < 20; i++) {
      const t = 3 * h.size + 0.27 + i * 0.58;
      const x = h.u + t * dx,
        z = h.v + t * dz;
      if (
        Math.min(sideStreet(x, z), field.street(x, z)) < 2.45 ||
        grid.roofAt(x, z) > ground(x, z) + 0.6
      )
        break;
      for (const sign of [-1, 1]) {
        const a = x + sign * 0.4 * dz,
          b = z - sign * 0.4 * dx;
        c.at([a, ground(a, b), b], -h.yaw);
        c.block(
          [0xae9473, 0xbba383, 0x9a8266][Math.floor(detail() * 3)],
          0,
          -0.065,
          0,
          0.77,
          0.21,
          0.55,
          (detail() - 0.5) * 0.09,
        );
      }
    }
    const dist = 4.25 * h.size + 1.35;
    for (const side of [-1, 1]) {
      const offset = side * 2.95 * h.size;
      const x = h.u + offset * dz + dist * dx,
        z = h.v - offset * dx + dist * dz;
      if (field.street(x, z) > 3)
        frontage(
          x,
          z,
          h.yaw,
          h.style === 2
            ? detail() < 0.5
              ? 'market'
              : 'fruit'
            : detail() < 0.3
              ? 'vine'
              : detail() < 0.45
                ? 'pine'
                : 'flowers',
        );
    }
  }
  // Plant the backs of lots in staggered groups, leaving paths and doors clear.
  const garden = dice(6207);
  for (const h of homes) {
    if (Math.abs(h.v) < 19 || garden() < 0.2) continue;
    const dx = Math.sin(h.yaw),
      dz = Math.cos(h.yaw);
    for (const offset of [-3.7, 0, 3.7]) {
      const setback = 5.5 + garden() * 2;
      const x = h.u + offset * dz - setback * dx,
        z = h.v - offset * dx - setback * dz;
      const y = ground(x, z);
      if (
        y < 1 ||
        Math.abs(z) < 12 ||
        sideStreet(x, z) < 3.7 ||
        field.street(x, z) < 4.8 ||
        !clear(x, z, y) ||
        homes.some((b) => Math.hypot(x - b.u, z - b.v) < 5.5 * b.size) ||
        trees.some((b) => Math.hypot(x - b.x, z - b.z) < 3.3)
      )
        continue;
      const height = 5.8 + garden() * 6;
      if (reserved(x, z)) continue;
      trees.push({ x, y, z, h: height });
      c.at([x, y, z], 0);
      c.lathe(
        0x634331,
        0,
        0,
        [
          [-0.38, 0.32],
          [height * 0.66, 0.13],
        ],
        8,
      );
      grid.add('trunk', x, z, 0.27, height);
    }
  }
  // Break up long exposed verges with herb beds, leaving intersections open.
  for (const l of lanes) {
    if (l.id !== 7) continue;
    for (const side of [-1, 1]) {
      for (let t = 4 + garden() * 3; t < l.length - 3; t += 5 + garden() * 4) {
        const depth = side * (3.75 + garden() * 1.5);
        const x = l.x + t * l.dx - depth * l.dz,
          z = l.z + t * l.dz + depth * l.dx;
        if (
          field.street(x, z) < 4 ||
          homes.some((h) => {
            const a = x - h.u,
              b = z - h.v;
            return (
              Math.abs(a * Math.cos(h.yaw) - b * Math.sin(h.yaw)) < 2.4 && Math.hypot(a, b) < 15
            );
          })
        )
          continue;
        frontage(x, z, Math.atan2(side * l.dz, -side * l.dx), garden() < 0.4 ? 'pine' : 'flowers');
      }
    }
  }
  // Low fieldstone boundaries follow the slope on the inner bend.
  for (const [x, z, yaw, length] of [
    [-189, -43, 0.18, 7],
    [-185, -49, -0.2, 5],
    [-173, -45, 0.16, 7],
    [-154, -60, 0.54, 8],
    [-190, -72, -0.47, 9],
  ]) {
    for (let i = -Math.floor(length / 2); i <= length / 2; i++) {
      const a = x + i * Math.cos(yaw),
        b = z - i * Math.sin(yaw),
        y = ground(a, b);
      if (
        reserved(a, b) ||
        sideStreet(a, b) < 3.8 ||
        field.street(a, b) < 4 ||
        grid.nearest(a, b, 0.41) ||
        homes.some((h) => Math.hypot(h.u - a, h.v - b) < 5.6 * h.size)
      )
        continue;
      c.at([a, y, b], -yaw);
      const h = 0.52 + garden() * 0.11;
      c.block(0x806956, 0, h / 2 - 0.21, 0, 1, h + 0.4, 0.51);
      for (const s of [-1, 1]) {
        c.block(
          garden() < 0.45 ? 0xb79b73 : 0xd2b88d,
          s * 0.25,
          h,
          0,
          0.49,
          0.15,
          0.6,
          garden() * 0.06,
        );
        for (let j = 0; j < 5; j++) {
          const u = garden() - 0.5,
            v = s * (0.29 + garden() * 0.3),
            top = h + garden() * 0.36;
          c.lathe(
            [0x526429, 0x77883c, 0x364e1f][j % 3],
            u,
            v,
            [
              [-0.1, 0.15],
              [top * 0.65, 0.29],
              [top, 0.09],
            ],
            6,
          );
          if (j % 2)
            c.lathe(
              i % 2 ? 0xe9b33c : 0xc95b51,
              u,
              v,
              [
                [top - 0.1, 0.03],
                [top, 0.11],
                [top + 0.08, 0.04],
              ],
              5,
            );
        }
      }
      grid.add('stone', a, b, 0.54, h + 0.08);
    }
  }
  // Build behind established shops and gardens without shifting their seeded positions.
  const infill = dice(567);
  for (const { id, x, z, length, dx, dz } of lanes) {
    if (id < 8) continue;
    for (const side of [-1, 1]) {
      const yaw = Math.atan2(side * dz, -side * dx);
      for (let t = 4.3; t < length; t += 9.1) {
        const u = x + t * dx - dz * side * 6.7,
          v = z + t * dz + dx * side * 6.7;
        if (ctx.shops?.some((shop) => Math.hypot(shop.x * 5 - u, shop.z * 5 - v) < 7)) continue;
        const a = u + Math.sin(yaw) * 4.5,
          b = v + Math.cos(yaw) * 4.5;
        if (
          !grid.free(a, b, 0.95, 0) ||
          homes.some((h) => Math.hypot(h.u - a, h.v - b) < 5.4 * h.size + 1)
        )
          continue;
        if (lot(u, v, yaw, Math.floor(infill() * 3), 0.77 + infill() * 0.05))
          homes[homes.length - 1].porch = { x: a, y: ground(a, b), z: b };
      }
    }
  }
  // Paved forecourts join the door paths. Sample each corner on sloping ground.
  for (const h of homes) {
    const dx = Math.sin(h.yaw),
      dz = Math.cos(h.yaw);
    const corner = (a: number, b: number): [number, number, number] => {
      const x = h.u + dz * a + dx * b,
        z = h.v - dx * a + dz * b;
      return [x, ground(x, z) + 0.041, z];
    };
    c.at([0, 0, 0]);
    for (let side of [-1, 1])
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 5; j++) {
          const a = side * (0.83 + i * 0.68),
            b = 3.1 * h.size + j * 0.58;
          const [x, , z] = corner(a, b);
          if (Math.min(sideStreet(x, z), field.street(x, z)) < 2.95) continue;
          const l = Math.min(a, a + side * 0.65),
            r = l + 0.65;
          c.face(
            [0xa87d55, 0xc7a176, 0xb9926e, 0xd2b894][j === 4 ? 0 : 1 + Math.floor(garden() * 3)],
            corner(l, b),
            corner(l, b + 0.55),
            corner(r, b + 0.55),
            corner(r, b),
          );
        }
  }
  // Kitchen gardens and windbreaks fit the unused strips behind the market.
  // Run after lots and paths so the old shop addresses stay stable.
  const yard = dice(9312);
  for (let x0 = -284; x0 < -190; x0 += 6.4)
    for (const side of [-1, 1]) {
      for (let row = 0; row < 5; row++) {
        let x = x0 + yard() * 1.6,
          z = side * (6.8 + row * 4.7 + yard() * 1.4);
        // This plot would sit in the middle of the loading apron.
        if (ctx.sim.year.household && Math.abs(x + 221.1) < 3 && Math.abs(z - 16.4) < 2) {
          x = -217;
          z = 25;
        }
        const y = ground(x, z);
        if (
          y < 1 ||
          Math.min(sideStreet(x, z), field.street(x, z)) < 4.1 ||
          homes.some((h) => Math.hypot(h.u - x, h.v - z) < 5.6 * h.size) ||
          ctx.shops?.some((shop) => Math.hypot(shop.x * 5 - x, shop.z * 5 - z) < 3.2) ||
          !clear(x, z, y) ||
          !clear(x - 1, z, y) ||
          !clear(x + 1, z, y) ||
          (z < 0 && x > -231 && x < -215) ||
          (x < -251 && x > -261 && Math.abs(z) < 10)
        )
          continue;
        if (row > 1 && yard() < 0.65) {
          const h = 6 + yard() * 5;
          if (reserved(x, z)) continue;
          // Transplant after the lot and species rolls, so shop and garden
          // addresses stay stable. Both approaches need room behind the axle.
          if (ctx.sim.year.household && side > 0) {
            if (Math.abs(x + 239) < 2 && row === 2) {
              x = -241;
              z = 10;
            }
            if (Math.abs(x + 219) < 3 && (row === 2 || row === 4)) {
              x = row === 2 ? -213.8 : -212.8;
              z = row === 2 ? 23.6 : 31.5;
            }
          }
          const base = ground(x, z);
          c.at([x, base, z]);
          c.lathe(
            0x69452b,
            0,
            0,
            [
              [-0.42, 0.29],
              [h * 0.68, 0.12],
            ],
            7,
          );
          grid.add('trunk', x, z, 0.27, h);
          trees.push({ x, y: base, z, h });
        } else frontage(x, z, 0, yard() < 0.2 ? 'vine' : 'flowers');
      }
    }
  const mesh = c.mesh();
  mesh.castShadow = mesh.receiveShadow = true;
  ctx.scene.add(mesh);
  const east = homes.filter((h) => h.u > -195 && h.v < -30 && h.style !== 2);
  const belfry = east.filter((h) => !h.porch).sort((a, b) => b.y - a.y)[0];
  for (const h of east) {
    if (h === belfry) h.style = 3;
    else if (h.v < -60) h.style = h.style === 0 ? 7 : 8;
  }
  field.quarter = homes;
  return trees;
}
