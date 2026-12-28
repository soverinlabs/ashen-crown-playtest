import { Carving, dice, noise, type Point } from './paint';

// A dark backing and five tilted blades cost the same twelve triangles as
// a closed block. Distinct depths keep the blade edges visible in profile.
export function louvres(
  c: Carving,
  paint: number,
  point: (u: number, v: number, d: number) => Point,
  blades = 5,
) {
  c.face(0x35261c, point(-1, -1, 0), point(-1, 1, 0), point(1, 1, 0), point(1, -1, 0));
  for (let i = 0; i < blades; i++) {
    const y = -0.96 + (1.92 * i) / blades;
    const top = y + 1.77 / blades;
    c.shadedQuad(
      paint,
      point(-0.94, top, 0.14),
      point(-0.94, y, 1),
      point(0.94, y, 1),
      point(0.94, top, 0.14),
      0.52,
      1.28,
    );
  }
}

// A fan of broad leaves rooted in the trough, with the outer leaves trailing over the rim.
export function windowGarden(
  c: Carving,
  x: number,
  y: number,
  z: number,
  plants: number,
  seed: number,
) {
  const scatter = dice(seed);
  const bloom = [0xffdb83, 0xff8068, 0xffe5ba][seed % 3];
  for (let i = 0; i < plants; i++) {
    const root = x + (i - (plants - 1) / 2) * 0.29;
    const height = 0.18 + scatter() * 0.19;
    for (const side of [-1, 1]) {
      const tip = root + side * (0.095 + scatter() * 0.115);
      const mid = (root + tip) * 0.5;
      const h = y + height * (0.74 + scatter() * 0.36);
      c.shadedQuad(
        side < 0 ? 0x71943f : 0x90a541,
        [root, y - 0.04, z],
        [mid - 0.1, h - 0.1, z - 0.06],
        [tip, h, z - 0.1],
        [mid + 0.1, h - 0.16, z + 0.03],
        0.33,
        1.21,
      );
      const drop = scatter() * 0.34;
      c.shadedQuad(
        side < 0 ? 0x48622d : 0x708b36,
        [root, y + 0.11, z],
        [mid - 0.08, y + 0.074, z + 0.14],
        [tip, y - drop, z + 0.17],
        [mid + 0.08, y + 0.015, z + 0.14],
        0.68,
        1.1,
      );
    }
    if (i % 2 === 0) {
      const h = y + height * 0.73;
      c.shadedQuad(
        bloom,
        [root, h - 0.08, z + 0.05],
        [root - 0.096, h, z + 0.09],
        [root, h + 0.096, z + 0.03],
        [root + 0.09, h, z + 0.08],
        0.54,
        1.36,
      );
    }
  }
}

export const upperFloors = [7.35, 9.05, 7.05];

// Reuse the surveyed footprint. Leave farmhouses, monuments and isolated cottages alone.
export function townhouse(style: number, u: number, v: number, span: number) {
  return style < 3 && span !== 1 && noise(u * 3.71, v * 4.93) < (span === 0 ? 0.68 : 0.46);
}

// Flare into the springing above and the footing below. The profiles fit the
// original square stones. Darken the join at the shaft on both courses.
function pierBlock(c: Carving, stone: number, x: number, upper: boolean) {
  const y = upper ? 1.94 : 0.2;
  const section = (dy: number, breadth: number, depth: number): Point[] => [
    [x - breadth, y + dy, 3.185],
    [x + breadth, y + dy, 3.185],
    [x + breadth, y + dy, 3.38 + depth],
    [x - breadth, y + dy, 3.38 + depth],
  ];
  const base = section(upper ? -0.125 : 0.125, 0.17, 0.18);
  const edge = section(upper ? 0.125 : -0.125, 0.235, 0.195);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    c.shadedQuad(
      stone,
      base[i],
      edge[i],
      edge[j],
      base[j],
      upper ? 0.46 : 1.08,
      upper ? 0.91 : 0.64,
    );
  }
  c.face(stone, ...base);
  c.face(stone, ...edge);
}

// A shaded gallery with stone voussoirs and recessed wooden doors.
export function gallery(
  c: Carving,
  style: number,
  h: number,
  paint?: [number, number][],
  shop = 0,
) {
  const stone = [0xe5bd89, 0xb8a694, 0xf3d6a2][style],
    wood = 0x4c3020;
  const dye = [0x3c7267, 0x8f402c, 0x416577][style];
  for (const side of [-1, 1]) {
    c.at([0, 0, 0], side === 1 ? 0 : Math.PI);
    c.block(wood, 0, 1.59, 3.21, 6.94, 3.18, 0.22);
    for (const x of [-2.28, 0, 2.28]) {
      // Only the front of the inset is visible through the arch. Spend the
      // hidden faces on the stone returns that frame it from an oblique view.
      c.shadedQuad(
        0x31241e,
        [x - 0.89, 0, 3.33],
        [x - 0.89, 2.85, 3.33],
        [x + 0.89, 2.85, 3.33],
        [x + 0.89, 0, 3.33],
        1,
        0.45,
      );
      if (x === 0) {
        timberDoor(c, 1, 3.34, 0.75, 2.24);
      } else {
        // Spend the hidden faces of the solid panel on six independent
        // boards. Let the shadowed backing show between the worn edges.
        const start = c.indexCount;
        for (let i = 0; i < 6; i++) {
          const u = x - 0.892 + i * 0.297;
          const z = 3.438 - ((i + (x > 0 ? 1 : 0)) % 3) * 0.009;
          c.shadedQuad(
            paint ? 0xac9e89 : dye,
            [u, 0, z],
            [u + 0.003, 1.02, z],
            [u + 0.283, 1.02, z + 0.006],
            [u + 0.287, 0, z + 0.006],
            0.58,
            0.89,
            1.21,
            0.76,
          );
        }
        paint?.push([start, c.indexCount]);
        c.block(stone, x, 1.04, 3.44, 1.85, 0.11, 0.18);
        for (const i of [-1, 1]) c.block(wood, x + i * 0.32, 1.74, 3.41, 0.08, 1.34, 0.13);
      }
      // The crown projects past the cornice. Taper the face back into
      // the timber and darken the inner curve beneath the upper storey.
      for (let k = 0; k < 9; k++) {
        const a = (k * Math.PI) / 9,
          b = ((k + 1) * Math.PI) / 9;
        const key = k === 4;
        const p = (angle: number, r: number, depth = key ? 3.575 : 3.53): Point => [
          x + Math.cos(angle) * r,
          1.97 + Math.sin(angle) * r,
          depth,
        ];
        const tint = key ? 0xffdfac : k % 2 ? stone : 0xcc996b;
        const inner = key ? 0.83 : 0.88,
          outer = key ? 1.18 : 1.13;
        c.shadedQuad(tint, p(a, inner), p(a, outer), p(b, outer), p(b, inner), 0.76, 1.08);
        c.shadedQuad(
          tint,
          p(a, 0.88, 3.31),
          p(a, inner),
          p(b, inner),
          p(b, 0.88, 3.31),
          0.24,
          0.66,
        );
        c.shadedQuad(tint, p(a, 1.13, 3.31), p(a, outer), p(b, outer), p(b, 1.13, 3.31), 0.5, 0.94);
        if (key)
          for (const t of [a, b])
            c.face(stone, p(t, 0.88, 3.31), p(t, inner), p(t, outer), p(t, 1.13, 3.31));
      }
    }
    for (const x of [-3.42, -1.14, 1.14, 3.42]) {
      c.block(stone, x, 1, 3.39, 0.31, 2.12, 0.33);
      pierBlock(c, stone, x, false);
      pierBlock(c, stone, x, true);
    }
    c.block(stone, 0, 3.18, 3.24, 7.48, 0.22, 0.59);
    const floor = h - 1.35;
    c.block(wood, 0, floor - 0.72, 3.24, 6.88, 0.19, 0.56);
    for (const x of [-2.15, 0, 2.15]) {
      c.block(0x281f1c, x, floor + 0.06, 3.1, 1.22, 1.6, 0.14);
      c.block(0xdab67e, x, floor + 0.12, 3.19, 0.09, 1.46, 0.09);
      // Slatted shutters hinged at different angles, with timber rails across the boards.
      for (const sign of [-1, 1]) {
        const inner = x + 0.62 * sign;
        const depth = x * sign < 0 ? 0.18 : 0.05;
        const point = (u: number, v: number, lift = 0): [number, number, number] => [
          inner + sign * u * 0.35,
          floor + v,
          3.18 + depth * u + lift,
        ];
        const start = c.indexCount;
        for (let i = 0; i < 3; i++) {
          const a = i / 3,
            b = a + 0.31;
          c.shadedQuad(
            paint ? 0xc5b7a1 : dye,
            point(a, -0.63),
            point(a, 0.83),
            point(b, 0.83),
            point(b, -0.63),
            i === 1 ? 0.58 : 0.83,
            1.1,
          );
        }
        paint?.push([start, c.indexCount]);
        c.face(
          wood,
          point(1, -0.63),
          point(1, 0.83),
          point(1, 0.83, -0.065),
          point(1, -0.63, -0.065),
        );
        for (const rail of [-0.25, 0.54])
          c.face(
            0x5b422c,
            point(0, rail, 0.015),
            point(1, rail, 0.015),
            point(1, rail + 0.075, 0.015),
            point(0, rail + 0.075, 0.015),
          );
      }
      const planter = shop === 0 || (shop === 1 ? x === 0 : x !== 0);
      if (planter) {
        c.block(wood, x, floor - 0.59, 3.39, 1.54, 0.32, 0.25);
        windowGarden(c, x, floor - 0.43, 3.39, 5, 731 + side * 7 + style * 41 + Math.round(x * 20));
      } else if (shop === 1) {
        // Half-drawn linen at the two outer windows.
        for (const sign of [-1, 1]) {
          const edge = x + 0.6 * sign;
          for (let i = 0; i < 4; i++) {
            const pleat = (j: number, top: boolean): [number, number, number] => [
              edge - sign * j * (top ? 0.12 : 0.064),
              floor + (top ? 0.84 : -0.58),
              3.26 + (j % 2) * 0.06,
            ];
            c.shadedQuad(
              0xf3d4a2,
              pleat(i, true),
              pleat(i, false),
              pleat(i + 1, false),
              pleat(i + 1, true),
              0.69,
              1.12,
            );
          }
        }
      } else {
        // A woven runner folded over the middle sill.
        const cloth = (i: number, t: number): [number, number, number] => [
          (i - 4) * 0.225,
          floor - 0.58 - t - (i % 2) * 0.035,
          3.54 + (i % 2) * 0.028,
        ];
        for (let i = 0; i < 8; i++) {
          const stripe = i === 1 || i === 6;
          c.face(
            stripe ? 0xecbd6c : 0x934026,
            [(i - 4) * 0.225, floor - 0.56, 3.24],
            cloth(i, 0),
            cloth(i + 1, 0),
            [(i - 3) * 0.225, floor - 0.56, 3.24],
          );
          c.shadedQuad(
            stripe ? 0xecbd6c : 0x934026,
            cloth(i, 0),
            cloth(i, 1.32),
            cloth(i + 1, 1.32),
            cloth(i + 1, 0),
            0.82,
            1.16,
          );
          c.face(0xf0c27a, cloth(i, 1.32), cloth(i, 1.43), cloth(i + 1, 1.43), cloth(i + 1, 1.32));
        }
      }
    }
    for (const z of [-2.04, 0, 2.04]) {
      c.block(stone, 3.56, 1.63, z, 0.21, 3.31, 0.35);
      c.block(wood, 3.57, h - 0.97, z, 0.19, 1.94, 0.19);
    }
    if (style === 1) {
      // Projecting storey with diagonal bracing under a slate ridge.
      c.block(wood, 0, 6.91, 3.15, 7.35, 0.25, 0.42);
      for (const x of [-3.33, -1.05, 1.05, 3.33])
        c.beam(wood, [x, 6.95, 3.21], [x * 0.72, 8.86, 3.21], 0.16);
    }
  }
  c.at([0, 0, 0]);
  if (style !== 0) return;
  // Offset lookout above the ridge. The full cap fits the camera envelope.
  const x = -1.94;
  c.block(0xe0ae74, x, h + 1.83, 0, 2.25, 3.64, 2.57);
  for (const sign of [-1, 1]) {
    for (const d of [-0.46, 0.46]) {
      c.block(wood, x + d, h + 2.83, 1.3 * sign, 0.54, 1.08, 0.09);
      c.block(wood, x + 1.14 * sign, h + 2.83, d, 0.09, 1.08, 0.54);
    }
    c.face(
      0xc55832,
      [x - 1.51, h + 3.68, 1.59 * sign],
      [x + 1.51, h + 3.68, 1.59 * sign],
      [x, h + 5.41, 0],
    );
    c.face(
      0xa34529,
      [x + 1.51 * sign, h + 3.68, -1.59],
      [x + 1.51 * sign, h + 3.68, 1.59],
      [x, h + 5.41, 0],
    );
    for (const end of [-1, 1])
      c.beam(0xee9559, [x + 1.51 * sign, h + 3.68, 1.59 * end], [x, h + 5.41, 0], 0.1);
  }
  c.block(wood, x, h + 3.61, 0, 3.04, 0.16, 3.19);
  c.block(0xffbf59, x, h + 5.54, 0, 0.16, 0.42, 0.16);
}

// Share a recessed plank face across cottages and terraces. The jambs and
// lintel are built separately by each architectural style.
export function timberDoor(c: Carving, side: number, depth: number, half: number, height: number) {
  function panel(color: number, x: number, y: number, w: number, h: number, offset: number) {
    const z = side * (depth + offset);
    c.face(color, [x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z]);
  }
  panel(0x281b16, -half, 0, half * 2, height, 0);
  const width = (half * 2) / 7;
  for (let i = 0; i < 7; i++) {
    const x = -half + i * width + 0.01;
    const z = side * (depth + 0.017 + (i % 3) * 0.005);
    c.shadedQuad(
      [0x855938, 0x734731, 0x95603c][i % 3],
      [x, 0, z],
      [x + 0.002, height, z],
      [x + width - 0.02, height, z + side * 0.009],
      [x + width - 0.02, 0, z + side * 0.009],
      0.58,
      0.8,
      0.97,
      0.89,
    );
  }
  for (const y of [0.44, 1.91]) panel(0x302820, -half + 0.04, y, half * 2 - 0.08, 0.095, 0.05);
  panel(0xb78a41, side * 0.42 - 0.06, 1.07, 0.12, 0.18, 0.065);
}

// A segmental arch over the timber lintel. Each wedge returns into the
// plaster so its underside is visible from the doorstep.
export function cottageTrim(c: Carving, style: number, hip: boolean, side: number) {
  c.at([0, 0, 0], side === 1 ? 0 : Math.PI);
  const random = dice(500 + style * 19 + side + (hip ? 37 : 0));
  const stone = [0xcfad84, 0xb6926d, 0xe1bf95, 0xc59a70];
  const arc = (i: number, r: number, z: number): Point => {
    const a = (i * Math.PI) / 9;
    return [r * Math.cos(a), 2.63 + (0.62 + (r - 0.72)) * Math.sin(a), z];
  };
  for (let i = 0; i < 9; i++) {
    const key = i === 4;
    const front = key ? 3.26 : 3.215;
    const color = key ? 0xefcc99 : stone[Math.floor(random() * 4)];
    const a = arc(i, 0.72, front),
      b = arc(i + 1, 0.72, front);
    c.face(0x312521, [0, 2.63, 3.04], arc(i, 0.72, 3.04), arc(i + 1, 0.72, 3.04));
    c.shadedQuad(color, a, arc(i, 0.94, front), arc(i + 1, 0.94, front), b, 0.7, 1.16);
    c.shadedQuad(color, arc(i, 0.72, 2.99), a, b, arc(i + 1, 0.72, 2.99), 0.38, 0.82);
    c.shadedQuad(
      color,
      arc(i, 0.94, 2.99),
      arc(i, 0.94, front),
      arc(i + 1, 0.94, front),
      arc(i + 1, 0.94, 2.99),
      0.54,
      0.98,
    );
    if (key)
      for (const j of [i, i + 1])
        c.face(
          color,
          arc(j, 0.72, 3.215),
          arc(j, 0.72, front),
          arc(j, 0.94, front),
          arc(j, 0.94, 3.215),
        );
    if (i === 2 || i === 4 || i === 6) {
      const [x, y, z] = arc(i + 0.5, 0.72, 3.065);
      c.face(0xc79655, [-0.035, 2.63, z], [x - 0.033, y, z], [x + 0.033, y, z], [0.035, 2.63, z]);
    }
  }
  for (const x of [-2.14, 2.14]) {
    c.shadedQuad(
      0xaf8861,
      [x - 0.97, 3.08, 3],
      [x - 0.97, 3.08, 3.23],
      [x + 0.97, 3.08, 3.23],
      [x + 0.97, 3.08, 3],
      0.53,
      0.96,
    );
    c.shadedQuad(
      0xd2ab81,
      [x - 0.97, 3.08, 3.23],
      [x - 0.91, 3.22, 3.13],
      [x + 0.91, 3.22, 3.13],
      [x + 0.97, 3.08, 3.23],
      0.74,
      1.14,
    );
    for (let i = 0; i < 5; i++) {
      const h = 1.21 + Math.floor(i / 3) * 0.24;
      const u = x - 0.95 + (i % 3) * 0.57 + (i >= 3 ? 0.22 : 0);
      const w = 0.25 + random() * 0.29;
      c.shadedQuad(
        stone[Math.floor(random() * 4)],
        [u, h, 3.016],
        [u + 0.04, h + 0.2, 3.016],
        [u + w, h + 0.18 * random() + 0.07, 3.016],
        [u + w + 0.04, h, 3.016],
        0.65,
        0.98,
      );
    }
  }
  // A trailing stem anchored to one corner of the eaves.
  const sign = random() > 0.5 ? 1 : -1;
  const root = sign * 3.15;
  const vine = (t: number): Point => [
    root + sign * 0.14 * Math.sin(t * 7),
    3.72 - 2.37 * t,
    t === 0 ? 3.08 : 3.24 + 0.045 * Math.cos(9 * t),
  ];
  for (let i = 0; i < 4; i++) {
    const p = vine(i / 4),
      q = vine((i + 1) / 4);
    c.face(0x513b24, p, q, [q[0] + 0.036, q[1], q[2]], [p[0] + 0.036, p[1], p[2]]);
  }
  for (let i = 0; i < 24; i++) {
    const part = Math.floor(i / 6),
      t = i / 6 - part;
    const p = vine(part / 4),
      q = vine((part + 1) / 4);
    const [x, y, z] = p.map((v, k) => v + (q[k] - v) * t);
    const u = (i % 2 ? 1 : -1) * (0.1 + random() * 0.19);
    c.shadedQuad(
      i % 3 ? 0x637033 : 0x989742,
      [x, y, z],
      [x + u * 0.65 - 0.082, y - 0.12, z + 0.075],
      [x + u, y - 0.26, z + 0.12],
      [x + u * 0.65 + 0.082, y - 0.12, z + 0.075],
      0.45,
      1.12,
    );
  }
  c.at([0, 0, 0]);
}
