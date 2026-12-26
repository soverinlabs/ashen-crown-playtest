import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mix, positionGeometry, positionLocal, smoothstep, uv, vec3 } from 'three/tsl';
import {
  DoubleSide,
  Vector3,
  Uint16BufferAttribute,
  MeshBasicNodeMaterial,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
} from 'three/webgpu';
import type { Solids } from '../ride/solids';
import type { FrontierContext } from '../types';
import { clock, dice, type Carving, type Point } from './paint';

// Each loaf in the Blender counter batch has a crust and three scores.
// Keep the heel centred on its original spot. The covered back row rose
// higher, while the flatter rounds by the oven have a more toasted crust.
function finishStock(mesh: Mesh) {
  const position = mesh.geometry.getAttribute('position');
  const normal = mesh.geometry.getAttribute('normal');
  const color = mesh.geometry.getAttribute('color');
  const crust = 280;
  const stride = crust + 3 * 24;
  if (position.count !== 9 * stride) return;
  for (let base = 0; base < position.count; base += stride) {
    const cx = position.getX(base),
      cz = position.getZ(base);
    const heel = position.getY(base);
    const height = position.getY(base + crust - 1) - heel;
    const rear = cz < 3.2;
    const width = rear ? 0.77 : 1;
    const rise = (rear ? 1.08 : 0.81) + 0.13 * Math.sin(12 * cx);
    for (let i = base; i < base + stride; i++) {
      const x = position.getX(i) - cx;
      const z = position.getZ(i) - cz;
      const h = (position.getY(i) - heel) / height;
      const crown = i - base >= crust;
      const dome = Math.max(0, (h - 0.055) / 0.945);
      const end = crown ? 2.4 * x * x + 1.2 * Math.max(0, z * z - 0.001) : 0;
      position.setXYZ(i, cx + x * width, heel + rise * (height * dome - end), cz + z);
      if (!crown) {
        const nx = x / (0.13 * width) ** 2;
        const ny = ((h - 0.5) * 4) / (height * rise);
        const nz = z / 0.16 ** 2;
        const length = Math.hypot(nx, ny, nz);
        normal.setXYZ(i, nx / length, ny / length, nz / length);
      }
      const toast = (0.46 + 0.52 * h) * (rear ? 1 : 0.8 + 0.18 * Math.cos(11 * cx));
      color.setXYZ(
        i,
        color.getX(i) * toast,
        color.getY(i) * toast ** 1.4,
        color.getZ(i) * toast ** 1.5,
      );
    }
  }
}

// The exporter sews six canvas widths and rolls the roof tiles at 25 cm.
// Dye the existing fabric, keeping baked wear and shade.
function finishKitchen(mesh: Mesh) {
  if (mesh.isMesh && mesh.name === 'Bread') return finishStock(mesh);
  if (!mesh.isMesh || !['Awning', 'Lime', 'Oak'].includes(mesh.name)) return;
  const position = mesh.geometry.getAttribute('position');
  const normal = mesh.geometry.getAttribute('normal');
  const color = mesh.geometry.getAttribute('color');
  if (!color) return;
  for (let i = 0; i < color.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    // The little back wall receives daylight reflected from the apron.
    // Keep the smoke stain under each board and let the cooler street
    // colour break across the whitewash between the pots.
    if (
      mesh.name === 'Lime' &&
      Math.abs(z - 1.39) < 0.001 &&
      x > -0.11 &&
      x < 3.1 &&
      y > 1 &&
      y < 2.72
    ) {
      const centre = Math.max(0, 1 - ((x - 1.52) / 1.69) ** 2);
      const returnLight = (0.28 + 0.72 * centre) * (0.93 - 0.15 * y);
      color.setXYZ(
        i,
        color.getX(i) * (1 + 16 * returnLight),
        color.getY(i) * (1 + 22 * returnLight),
        color.getZ(i) * (1 + 30 * returnLight),
      );
      continue;
    }
    // Locate the lower stem in a narrow open joint between the three
    // paired stones at the base. Both jambs stop short of the vine.
    if (
      mesh.name === 'Lime' &&
      Math.abs(Math.abs(x + 3.69) - 0.053) < 0.001 &&
      y < 0.835 &&
      Math.abs(z) < 0.012
    ) {
      position.setZ(i, z > 0.005 ? 0.09 : -0.09);
      continue;
    }
    // Pottery is shaded twice by the original bake and the live awning.
    // Bake two local returns into the pots only. The oven lights the left
    // shoulder. The open street reflects in the glazed upper rim.
    if (x > 0.1 && x < 2.9 && y > 1.08 && y < 2.62 && z > 1.44 && z < 1.78) {
      const height = Math.max(0, Math.min(1, (y - 1.28) * 0.94));
      const nx = normal.getX(i),
        ny = normal.getY(i),
        nz = normal.getZ(i);
      const oven = Math.max(0, 0.81 * nz - 0.58 * nx) * (1 - 0.25 * x);
      const street = Math.max(0, 0.74 * nz + 0.53 * ny + 0.41 * nx);
      const bounce = 0.41 + 0.71 * Math.max(0, nz) + 0.72 * oven;
      const glint = 0.17 * street ** 5;
      const red = color.getX(i) * (1 + bounce * (1.9 + 0.78 * height)) + glint;
      const green = color.getY(i) * (1 + bounce * (2.02 + 0.18 * height)) + glint * 1.15;
      const blue = color.getZ(i) * (1 + bounce * (2.38 - 0.57 * height)) + glint * 1.28;
      const peak = Math.max(1, red, green, blue);
      color.setXYZ(i, red / peak, green / peak, blue / peak);
      continue;
    }
    if (mesh.name === 'Oak') {
      // Paving returns light into the recessed door. Keep the edges and
      // gaps dark and let the lower ends catch more of the warm bounce.
      if (Math.abs(x + 2.46) < 0.68 && Math.abs(z - 2.389) < 0.001 && normal.getZ(i) > 0.98) {
        const plank = Math.round((x + 2.46) / 0.124);
        const bounce = (2.8 - 0.48 * y) * (1 + 0.13 * Math.cos(plank * 4.8));
        color.setXYZ(
          i,
          color.getX(i) * bounce,
          color.getY(i) * (bounce + 0.24),
          color.getZ(i) * (bounce + 0.35),
        );
      }
      continue;
    }
    // The square inner lintel and rear firebrick poke through the curved plaster.
    // Recess their upper corners, leaving the arch and mouth untouched.
    if (mesh.name === 'Lime') {
      // The brass boss catches light where hands polish the rim.
      if (Math.abs(x + 2.96) < 0.06 && Math.abs(y - 1.29) < 0.075 && z > 2.46) {
        const polish = 0.6 + 2.2 * Math.max(0, normal.getY(i) * 0.7 + normal.getZ(i) * 0.7);
        color.setXYZ(
          i,
          color.getX(i) * polish,
          color.getY(i) * polish * 1.55,
          color.getZ(i) * polish * 1.9,
        );
        continue;
      }
      // Each pitch carries its own baked roll direction and trough shade.
      // Keep the overlapped course fixed. Only its free tails project
      // beyond the fascia. The outside arrises of adjacent tiles overlap
      // by 8 mm, so take the column from the lip it belongs to.
      if (Math.abs(z) > 2.965 && y > 5.97) {
        const column = (x + 3.87) * 4;
        const nearest = Math.round(column);
        const offset = column - nearest;
        const tile = nearest + (Math.abs(offset) > 0.47 ? Math.sign(offset) : 0);
        const tail = 0.032 * Math.sin(tile * 9.27) + 0.027 * Math.cos(tile * 3.93);
        position.setXYZ(i, x, y - tail * 0.4, z + Math.sign(z) * tail);
        const light = 0.92 + 0.12 * Math.cos(tile * 1.39);
        color.setXYZ(
          i,
          color.getX(i) * light,
          color.getY(i) * (light + 0.12),
          color.getZ(i) * (light + 0.19),
        );
        continue;
      }
      const side = Math.abs(x + 0.61);
      // Set the lime backing behind the firebrick collar. These are the
      // original jamb faces and the two concentric arcs above the spring.
      if (z > 3.6 && side < 0.501 && y >= 1.016 && y < 1.755) {
        const radius = Math.hypot(side, Math.max(0, y - 1.262));
        if (
          Math.abs(radius - 0.343) < 0.002 ||
          Math.abs(radius - 0.492) < 0.001 ||
          (y < 1.269 && Math.abs(side - 0.5) < 0.001)
        )
          position.setZ(i, z - 0.055);
      }
      // Static return from the coal bed on the inner firebrick. The outside
      // face of the arch points away from it and keeps its daylight colour.
      if (side < 0.55 && y > 1.01 && y < 1.81 && z > 2.79 && z < 3.74) {
        const dx = -0.61 - x,
          dy = 1.205 - y,
          dz = 3.435 - z;
        const facing = dx * normal.getX(i) + dy * normal.getY(i) + dz * normal.getZ(i);
        if (facing > 0) {
          const rr = 0.065 + dx * dx + dy * dy + dz * dz;
          const falloff = Math.max(0, Math.min(1, (y - 1.14) / 0.28));
          const glow =
            Math.min(0.62, (0.137 * facing) / (rr * Math.sqrt(rr))) *
            (1 - 0.85 * falloff * falloff * (3 - 2 * falloff));
          color.setXYZ(
            i,
            Math.min(1, color.getX(i) + glow),
            Math.min(1, color.getY(i) + glow * 0.19),
            Math.min(1, color.getZ(i) + glow * 0.027),
          );
        }
      }
      if (
        (Math.abs(side - 0.357) < 0.002 && Math.abs(y - 1.764) < 0.002 && z > 3 && z < 3.28) ||
        (Math.abs(side - 0.535) < 0.002 && Math.abs(y - 1.799) < 0.002 && z > 2.9 && z < 3.06)
      )
        position.setY(i, y - 0.085);
      // The two firebrick liners have separate upper edges. Tuck them
      // under the arch without narrowing the opening in front of the coals.
      if (
        side > 0.393 &&
        side < 0.559 &&
        Math.abs(y - 1.5515) < 0.001 &&
        Math.abs(z - 3.4415) < 0.001
      ) {
        position.setXYZ(i, -0.61 + Math.sign(x + 0.61) * Math.min(side, 0.453), 1.457, 3.29);
      }
      if (Math.abs(side - 0.538) < 0.002 && Math.abs(y - 1.481) < 0.002 && z > 3.16 && z < 3.36)
        position.setX(i, -0.61 + Math.sign(x + 0.61) * 0.437);
    }
    const r = color.getX(i),
      g = color.getY(i),
      b = color.getZ(i);
    if (mesh.name === 'Awning') {
      // The six stitched linen widths pull taut at the bar knots and
      // gather into offset ridges across the unsupported span.
      const panel = (x + 1.578) / 0.761;
      const reach = Math.max(0, Math.min(1, (z - 2.599) / 1.66));
      const load = Math.sin(Math.PI * reach);
      // Keep the seven bindings on top of the crossbar. The cloth is
      // pulled diagonally to each knot, with more slack at the fire end.
      const fold = 2 * Math.PI * panel + load * (1.23 * Math.sin(panel * 2.4) - 0.68);
      const gather = Math.cos(fold);
      const bound = reach ** 4;
      const bias = load * Math.sin((Math.PI * panel) / 6) * (0.064 * Math.sin(panel * 2.4) - 0.021);
      const sag = 0.029 + 0.04 * Math.cos(1.55 * panel + 0.28);
      const roll = 2.697 - 0.006 * Math.cos(2 * Math.PI * panel);
      position.setXYZ(
        i,
        x + bias,
        y + (roll - y) * bound + load * (0.047 * gather + 0.019 * Math.cos(fold * 2 + 1.5) - sag),
        z - 0.018 * bound,
      );
      // Narrow woven stripes frame wider, sun-bleached ochre panels.
      const warm = (0.89 + 0.39 * reach + 0.09 * gather) * (0.93 + 0.09 * Math.sin(x * 15 + z));
      const seam = Math.abs(panel - Math.round(panel)) < 0.06;
      const red = r * warm * (seam ? 0.76 : 1.42);
      const green = g * warm * (seam ? 0.48 : 1.13);
      const blue = b * warm * (seam ? 0.25 : 0.99);
      // Preserve the dye's hue when highlights exceed the normalized byte range.
      const peak = Math.max(1, red, green, blue);
      color.setXYZ(i, red / peak, green / peak, blue / peak);
    } else if (position.getZ(i) > 2.85 && position.getY(i) > 1.51 && position.getY(i) < 2.33) {
      // Soot traces the throat over the arch. It thins higher and farther
      // from the centre, leaving the cream shoulders in the morning sun.
      const u = (x + 0.61) / 0.39;
      const v = (position.getY(i) - 1.786) / 0.24;
      const w = (position.getZ(i) - 3.34) / 0.345;
      const soot = Math.exp(-u * u - v * v - w * w);
      color.setXYZ(i, r * (1 - 0.72 * soot), g * (1 - 0.76 * soot), b * (1 - 0.69 * soot));
    } else if (position.getY(i) < 0.88) {
      // Dark water marks at the base of the hand-laid stone and beneath the worktop lip.
      const y = position.getY(i);
      const shade =
        0.91 -
        0.39 * Math.max(0, 1 - y * 2.2) -
        (position.getZ(i) > 3.47 ? 0.2 * Math.max(0, (y - 0.66) / 0.22) : 0) +
        0.055 * Math.sin(5.7 * x + 11 * y + 2 * position.getZ(i));
      color.setXYZ(i, r * shade, g * shade, b * shade);
    }
  }
  if (mesh.name === 'Awning') {
    mesh.geometry.computeVertexNormals();
    // The export splits vertices at dye boundaries. Share the surface normal
    // across coincident cloth corners without welding away their UVs or dye.
    const folds = new Map<number, Vector3>();
    const knot = (i: number) =>
      Math.round(position.getX(i) * 1000) * 10000 + Math.round(position.getZ(i) * 1000);
    const face = new Vector3();
    for (let i = 0; i < position.count; i++) {
      const key = knot(i);
      const sum = folds.get(key) ?? new Vector3();
      folds.set(key, sum.add(face.fromBufferAttribute(normal, i)));
    }
    for (const sum of folds.values()) sum.normalize();
    for (let i = 0; i < position.count; i++) {
      const n = folds.get(knot(i))!;
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  }
}

// The clay dome carries a worn firebrick collar. Preserve the existing
// 686 mm opening and carry the wedges down onto two courses at each side.
function ovenMouth(batch: Carving) {
  const count = 13;
  const x = -0.61,
    spring = 1.262;
  const radial = (i: number, r: number, z: number): Point => [
    x + r * Math.cos((Math.PI * i) / count),
    spring + r * Math.sin((Math.PI * i) / count),
    z,
  ];
  const brick = (i: number) => [0xb2724a, 0xbf8058, 0x96533a, 0xb9724c, 0x995a41][i % 5];
  // The inner lip is baked dark under the soot plume. Broad worn arrises
  // expose cleaner clay at the edges where the peel rests.
  for (let i = 0; i < count; i++) {
    const key = i === 6;
    const r = key ? 0.557 : 0.512 + 0.009 * Math.sin(i * 5.34);
    const z = key ? 3.642 : 3.63 + 0.006 * Math.cos(i * 3.98);
    const a = (r: number, z: number, q = 0) => radial(i + q, r, z);
    const b = (r: number, z: number, q = 0) => radial(i + 1 - q, r, z);
    const stone = key ? 0xbc875b : brick(i);
    const smoke = 1 - 0.64 * Math.sin(((i + 0.5) * Math.PI) / count);
    batch.shadedQuad(
      0x654734,
      a(0.343, 3.597),
      a(r, 3.597),
      b(r, 3.597),
      b(0.343, 3.597),
      0.41,
      0.66,
      0.68,
      0.43,
    );
    batch.shadedQuad(
      stone,
      a(0.357, z, 0.055),
      a(r - 0.012, z, 0.055),
      b(r - 0.012, z, 0.055),
      b(0.357, z, 0.055),
      0.4 * smoke,
      0.97,
      0.8,
      0.45 * smoke,
    );
    batch.shadedQuad(
      stone,
      a(0.343, z - 0.014),
      a(0.357, z, 0.055),
      b(0.357, z, 0.055),
      b(0.343, z - 0.014),
      0.24 * smoke,
      0.67 * smoke,
      0.65 * smoke,
      0.24 * smoke,
    );
    batch.shadedQuad(
      stone,
      a(r - 0.012, z, 0.055),
      a(r, z - 0.017),
      b(r, z - 0.017),
      b(r - 0.012, z, 0.055),
      0.89,
      0.73,
      0.58,
      0.81,
    );
    batch.shadedQuad(
      stone,
      a(r, z - 0.017),
      a(r, 3.522),
      b(r, 3.522),
      b(r, z - 0.017),
      0.64,
      0.25,
      0.25,
      0.65,
    );
    batch.shadedQuad(
      0xa34d22,
      a(0.343, 3.571),
      a(0.343, z - 0.014),
      b(0.343, z - 0.014),
      b(0.343, 3.571),
      0.76 * smoke,
      0.38 * smoke,
      0.38 * smoke,
      0.76 * smoke,
    );
    for (const p of [a, b]) {
      const A = p(0.343, z - 0.014),
        B = p(r, z - 0.017),
        C = p(r - 0.012, z, 0.055),
        D = p(0.357, z, 0.055);
      if (p === a) batch.shadedQuad(stone, A, B, C, D, 0.28, 0.39, 0.64, 0.37 * smoke);
      else batch.shadedQuad(stone, D, C, B, A, 0.37 * smoke, 0.64, 0.39, 0.28);
    }
  }
  for (const sign of [-1, 1]) {
    const center = x + 0.4235 * sign;
    for (let j = 0; j < 2; j++) {
      const y = 1.073 + j * 0.125;
      batch.block(j ? 0x9f6242 : 0x74422c, center, y, 3.55, 0.161, 0.126, 0.154);
      batch.block(j ? 0xb37b4d : 0x865136, center, y + 0.056, 3.627, 0.151, 0.012, 0.009);
    }
  }
}

// The serving door has a screened fanlight above the seized notice.
// Keep its surround above the top strap so the officer can still strike across wood.
function kitchenDoor(batch: Carving) {
  const x = -2.46;
  const sill = 2.298;
  const point = (i: number, r: number, d: number): Point => [
    x + r * 0.596 * Math.cos((i * Math.PI) / 14),
    sill + r * 0.283 * Math.sin((i * Math.PI) / 14),
    d,
  ];
  for (let i = 0; i < 14; i++) {
    const a = (r: number, d: number) => point(i, r, d);
    const b = (r: number, d: number) => point(i + 1, r, d);
    // Deep shadows behind the fan. Each ray sits in front of the backing.
    batch.face(0x1e160e, [x, sill, 2.392], a(0.85, 2.392), b(0.85, 2.392));
    batch.face(0x896340, [x, sill, 2.421], a(0.2, 2.421), b(0.2, 2.421));
    batch.shadedQuad(
      i % 3 ? 0x845233 : 0x784529,
      a(1, 2.436),
      b(1, 2.436),
      b(0.85, 2.436),
      a(0.85, 2.436),
      0.82,
      0.67,
      0.39,
      0.55,
    );
    batch.shadedQuad(
      0xad7850,
      a(1, 2.389),
      b(1, 2.389),
      b(1, 2.436),
      a(1, 2.436),
      0.28,
      0.29,
      0.82,
      0.96,
    );
    batch.shadedQuad(
      0x68412a,
      a(0.85, 2.436),
      b(0.85, 2.436),
      b(0.85, 2.389),
      a(0.85, 2.389),
      0.66,
      0.59,
      0.19,
      0.19,
    );
    if (i % 2) batch.beam(0x735639, a(0.18, 2.409), a(0.86, 2.409), 0.021, 0.022);
  }
  batch.block(0x61361e, x, sill - 0.022, 2.409, 1.194, 0.061, 0.045);
  batch.block(0x805137, x, sill, 2.437, 1.204, 0.019, 0.018);
  // Vertical boards frame the leaf without crossing the latch plate.
  for (const side of [-1, 1]) {
    batch.block(0x533723, x + side * 0.602, 1.3, 2.407, 0.101, 1.634, 0.038);
    batch.block(0x79533b, x + side * 0.635, 1.3, 2.432, 0.016, 1.634, 0.017);
    // Hold the top corners above the brush as it crosses between marks.
    batch.beam(
      0x543321,
      [x + side * 0.559, 1.995, 2.408],
      [x + side * 0.341, 2.106, 2.408],
      0.048,
      0.033,
    );
    for (const h of [0.42, 2.18]) {
      for (const t of [0.17, 0.46]) {
        batch.block(0x5c462d, x + side * t, h, 2.493, 0.053, 0.049, 0.007);
        batch.block(0x906944, x + side * t, h, 2.501, 0.026, 0.029, 0.012);
      }
    }
  }
}

// The kitchen keeps a second docket. Show the same struck entry on both slips,
// leaving the identities for the player to establish with the other record.
function kitchenCopies(batch: Carving) {
  // Fixed to the oven-side jamb below the pan. The step and worktop stay clear.
  const x = -1.617;
  batch.block(0x583723, x, 1.5, 2.706, 0.355, 0.564, 0.064);
  for (const side of [-1, 1]) {
    batch.block(0x966444, x + side * 0.167, 1.5, 2.741, 0.022, 0.556, 0.013);
    const u = x + side * 0.07;
    const v = 2.75 + side * 0.004;
    const y = 1.494 + side * 0.023;
    const crease = 1.382 - y;
    const paper = side < 0 ? 0xd8ba81 : 0xffe0a0;
    // A pinned top, a crease where the leather grips, then the free lower edge.
    const at = (dx: number, dy: number, dz = 0): Point => [
      u + dx + dy * side * 0.056,
      y + dy,
      v + dz,
    ];
    batch.shadedQuad(
      paper,
      at(-0.083, 0.22),
      at(-0.083, crease),
      at(0.083, crease),
      at(0.083, 0.22),
      1.08,
      0.73,
    );
    batch.shadedQuad(
      paper,
      at(-0.083, crease),
      at(-0.079, -0.185, 0.008),
      at(0.083, -0.202, 0.022),
      at(0.083, crease),
      0.65,
      1.12,
    );
    for (let i = 0; i < 6; i++) {
      const h = 0.153 - 0.04 * i;
      batch.face(
        i === 0 ? 0x892119 : 0x5a4330,
        at(-0.057, h, 0.002),
        at(0.022 + (i % 3) * 0.011, h, 0.002),
        at(0.022 + (i % 3) * 0.011, h + 0.008, 0.002),
        at(-0.057, h + 0.007, 0.002),
      );
    }
    batch.face(
      0xbb2419,
      at(-0.064, 0.02, 0.004),
      at(0.061, 0.067, 0.004),
      at(0.061, 0.08, 0.004),
      at(-0.064, 0.037, 0.004),
    );
    batch.block(0xc39952, u, y + 0.192, v - 0.009, 0.018, 0.019, 0.035);
  }
  batch.block(0x6d3022, x, 1.404, 2.766, 0.364, 0.047, 0.019);
  for (const side of [-1, 1]) {
    batch.block(0x7d472a, x + side * 0.174, 1.404, 2.747, 0.024, 0.047, 0.049);
    batch.block(0xbd9156, x + side * 0.158, 1.404, 2.777, 0.014, 0.014, 0.009);
    batch.beam(
      0x9d2b1b,
      [x, 1.406, 2.779],
      [x + side * 0.041, 1.254 + side * 0.022, 2.808],
      0.022,
      0.005,
    );
  }
  // Embossed red sealing wax on the tied ends.
  const rim = Array.from({ length: 14 }, (_, i): Point => {
    const a = (2 * Math.PI * i) / 14;
    return [x + Math.cos(a) * 0.047, 1.4 + Math.sin(a) * 0.043, 2.789];
  });
  batch.face(0xc7321e, ...rim);
  for (const [i, p] of rim.entries()) {
    const q = rim[(i + 1) % rim.length];
    batch.face(0x84201a, p, [p[0], p[1], 2.774], [q[0], q[1], 2.774], q);
  }
  for (const side of [-1, 1])
    batch.block(0x731816, x + side * 0.014, 1.4, 2.791, 0.008, 0.045, 0.004);
  batch.block(0x731816, x, 1.4, 2.791, 0.03, 0.007, 0.004);
}

// The lane gable has a single grapevine trained over two arms. The lower
// trunk stays within the masonry footprint until above rider height.
function kitchenTrellis(batch: Carving) {
  const trunk: Point[] = [
    [-3.69, 0, 0.027],
    [-3.69, 0.92, -0.026],
    [-3.693, 2.11, -0.26],
    [-3.695, 3.36, -0.17],
    [-3.84, 4.22, -0.27],
    [-3.79, 5.53, -0.13],
    [-4.1, 5.86, -0.08],
    [-4.32, 5.97, 0],
  ];
  for (let i = 1; i < trunk.length; i++)
    batch.beam(0x5c4328, trunk[i - 1], trunk[i], 0.082 - 0.005 * i);
  for (const z of [-2.09, -0.14, 1.91]) {
    batch.block(0x805235, -4.03, 5.83, z, 0.95, 0.109, 0.133);
    batch.beam(0x543625, [-3.66, 5.17, z], [-4.32, 5.81, z], 0.103);
  }
  batch.block(0x825533, -4.32, 5.91, 0, 0.13, 0.102, 4.68);
  for (const side of [-1, 1]) {
    batch.block(0x604627, -4.32, 5.98, side * 1.12, 0.074, 0.068, 2.26);
  }
}

// The old vine in the west pot follows the outside of the oak brace.
// Keep all its hanging growth above the stone return and away from the door.
function kitchenArbor(batch: Carving) {
  const cane: Point[] = [
    [3.54, 0.49, 3.07],
    [3.61, 1.16, 3.02],
    [3.27, 1.68, 2.81],
    [3.02, 2.11, 2.71],
    [3.055, 2.21, 2.89],
    [2.86, 2.46, 3.41],
    [2.77, 2.61, 3.77],
    [2.64, 2.734, 4.16],
    [2.55, 2.742, 4.21],
    [2.24, 2.722, 4.22],
    [1.64, 2.736, 4.16],
    [1.15, 2.724, 4.18],
  ];
  const grow = dice(1328);
  const green = [0x414827, 0x626227, 0x777533, 0x909644, 0x686f29];
  function shoot(a: Point, b: Point, dir: number, radius: number, sag: number) {
    batch.beam(0x655430, a, b, 0.014);
    for (let j = 0; j <= 6; j++) {
      const u = j / 6;
      const p: Point = [
        a[0] + (b[0] - a[0]) * u,
        a[1] + (b[1] - a[1]) * u,
        a[2] + (b[2] - a[2]) * u,
      ];
      const r = radius * (0.74 + grow() * 0.5) * (1.04 - 0.27 * u);
      const side = j % 2 ? 1 : -1;
      const angle = dir + side * (0.45 + grow() * 0.89);
      const s = Math.sin(angle) * r,
        c = Math.cos(angle) * r;
      const tilt = sag * (0.71 + grow() * 0.57) * r;
      const leaf = green[Math.floor(grow() * green.length)];
      const fold: Point = [p[0] + c * 0.63, p[1] - tilt * 0.22, p[2] + s * 0.63];
      const tip: Point = [p[0] + c * 1.42, p[1] - tilt, p[2] + s * 1.42];
      for (const edge of [-1, 1]) {
        const lip: Point = [
          fold[0] + s * 0.58 * edge,
          fold[1] - r * 0.34,
          fold[2] - c * 0.58 * edge,
        ];
        batch.shadedQuad(leaf, p, lip, tip, fold, 0.46, 0.81, 1.32, 1.09);
      }
    }
  }
  for (let i = 1; i < cane.length; i++) {
    const a = cane[i - 1],
      b = cane[i];
    batch.beam(0x624428, a, b, 0.069 - 0.005 * i);
    if (i < 4) continue;
    // Below the sail, let the side shoots hang into the sheltered corner.
    // Along the front, lift shoots above the sail to keep the lane clear.
    // Turn inward round the brace before the canopy edge.
    const along = i < 7,
      outward = i === 4;
    for (const t of [0.26, 0.78]) {
      const x = a[0] + (b[0] - a[0]) * t,
        y = a[1] + (b[1] - a[1]) * t,
        z = a[2] + (b[2] - a[2]) * t;
      const drop = (along ? 0.5 : -0.34) * (0.3 + 0.7 * grow()) * (i === 11 ? 0.46 : 1);
      const sway = grow() * 0.36 - 0.18;
      const dx = along ? (outward ? 1 : -1) * (0.17 + grow() * 0.18) : sway,
        dz = along ? (i === 6 ? -0.18 : sway) : grow() * 0.12 - 0.09;
      shoot(
        [x, y, z],
        [x + dx, y - drop, z + dz],
        along ? (outward ? 0 : Math.PI) : Math.PI / 2,
        0.165,
        along ? 0.9 : 0.28,
      );
    }
  }
  // The lower cane grows from the trunk between the shutters and turns
  // under the sill. Keep its trailing ends above the mounted lane.
  const fork: Point = [-4.06, 3.77, -0.19];
  const spur: Point = [-4.13, 3.65, 0.47];
  batch.beam(0x584026, [-3.84, 4.22, -0.27], fork, 0.039);
  batch.beam(0x604927, fork, spur, 0.033);
  shoot(fork, [-4.23, 3.5, -0.58], Math.PI, 0.15, 1.24);
  shoot(fork, [-4.11, 3.02, 0.03], Math.PI, 0.138, 0.94);
  shoot(spur, [-4.17, 3.7, 0.93], Math.PI, 0.156, 0.74);
  shoot(spur, [-4.29, 3.27, 0.69], Math.PI, 0.15, 1.16);
}

// Match the Blender shell's side sills. Keep the hanging herbs above head
// height and inside the roof cover. All fittings use the existing town batch.
export function kitchenWindows(batch: Carving) {
  // Iron pintles on the front plate carry KitchenFlagHoist's arms.
  // With the kitchen facing -Z their pins land at z 4.96 in the street.
  for (const x of [0.01, 0.99]) {
    batch.block(0x643f29, x, 5.227, 3.46, 0.164, 0.119, 0.31);
    batch.block(0x453a30, x, 5.392, 3.548, 0.106, 0.3, 0.105);
    batch.block(0x473e36, x, 5.535, 3.54, 0.132, 0.043, 0.173);
    batch.block(0xae7946, x, 5.57, 3.54, 0.05, 0.12, 0.05);
  }
  kitchenDoor(batch);
  ovenMouth(batch);
  kitchenCopies(batch);
  kitchenTrellis(batch);
  kitchenArbor(batch);
  const seed = dice(2249);
  for (const side of [-1, 1]) {
    for (const z of [1.05, -1.33]) {
      for (const y of [1.83, 4.71]) {
        batch.block(0x684734, side * 3.76, y + 0.79, z, 0.21, 0.11, 1.34);
        for (let i = -2; i <= 2; i++) {
          const height = i === 0 ? 0.29 : 0.19 + seed() * 0.05;
          batch.block(
            i === 0 ? 0xc99e70 : 0xad8967,
            side * 3.74,
            y + 0.84 + height / 2,
            z + i * 0.27,
            0.19,
            height,
            0.262,
          );
        }
        batch.block(0x543928, side * 3.82, y, z, 0.06, 1.43, 0.045);
        // Tilt the slats out at the lower lip, leaving the existing straps exposed.
        for (const half of [-1, 1]) {
          const center = z + half * 0.25;
          // A recessed pair of shutters hangs from the outer edge of each jamb.
          const hinge = z + half * 0.497;
          batch.block(0x533928, side * 3.818, y, hinge, 0.095, 1.34, 0.074);
          for (const h of [y - 0.51, y + 0.51]) {
            batch.block(0x413931, side * 3.875, h, hinge, 0.052, 0.15, 0.057);
            batch.block(0xad895a, side * 3.865, h, center, 0.026, 0.032, 0.032);
          }
          for (let i = -4; i <= 4; i++) {
            const h = y + i * 0.101;
            batch.shadedQuad(
              i % 3 === 0 ? 0x53706a : 0x425c58,
              [side * 3.814, h + 0.042, center + side * 0.21],
              [side * 3.847, h - 0.04, center + side * 0.21],
              [side * 3.847, h - 0.04, center - side * 0.21],
              [side * 3.814, h + 0.042, center - side * 0.21],
              0.48,
              1.13,
            );
          }
        }
      }
      const trellis = side === -1;
      if (trellis) {
        batch.block(0xb49065, -3.85, 4.06, z, 0.34, 0.2, 1.29);
        batch.block(0xd2a675, -3.85, 4.16, z, 0.37, 0.065, 1.33);
      } else {
        batch.block(0x80462c, side * 3.89, 4.06, z, 0.26, 0.2, 1.29);
        batch.block(0xb4643d, side * 3.89, 4.16, z, 0.29, 0.065, 1.33);
      }
      for (let i = 0; i < 16; i++) {
        // Keep the shutters exposed. The old wood forks down the pier,
        // with two shorter bunches where the top rail returns at the ends.
        const root = i < 9 ? i * 0.056 : 1.66 + (i - 9) * 0.088;
        const center = trellis ? Math.sign(z) * root : z + (i - 7.5) * 0.08;
        const reach = i < 9 ? 2.06 - root * 2.79 : z < 0 ? 0.65 : 1.36;
        const drop = trellis ? reach * (0.49 + 0.62 * seed()) : 0.22 + 1.08 * seed() ** 2;
        const drift = (seed() - 0.5) * 0.31 - (trellis && i < 9 ? 0.16 : 0);
        const top = trellis ? 5.97 + seed() * 0.035 : 4.24 + seed() * 0.14;
        const x = trellis ? -4.29 - seed() * 0.06 : side * (4.021 + seed() * 0.017);
        const bow = trellis ? Math.sin(i * 3.15 + center) * 0.11 : 0;
        if (!trellis) batch.beam(0x545824, [side * 3.91, 4.17, center], [x, top, center], 0.018);
        batch.beam(0x515025, [x, top, center], [x + bow, top - drop, center + drift], 0.013);
        for (let j = 0; j <= 6; j++) {
          const h = top - (drop * j) / 6;
          const a = center + (drift * j) / 6;
          const w = (0.065 + seed() * 0.073) * side;
          const flower = j < 2 && seed() < 0.26;
          const hue = flower ? 0xe88156 : seed() < 0.5 ? 0x748339 : 0x4f642d;
          if (trellis) {
            const r = -w * (1.47 - 0.064 * j);
            const lean = Math.sin(center * 9 + j * 5);
            const dx = (i + j) % 2 ? -0.8 : 0.8;
            const p: Point = [x + (bow * j) / 6, h, a];
            const fold: Point = [p[0] - 0.91 * r, h - 0.51 * r, a + dx * r];
            const tip: Point = [
              p[0] - (1.16 + lean * 0.41) * r,
              h - (1.75 - 0.71 * lean) * r,
              a + dx * 1.42 * r,
            ];
            const tint = j < 2 ? (flower ? 0x9c9741 : hue) : lean > 0 ? 0x55672a : 0x374323;
            for (const edge of [-1, 1]) {
              const lip: Point = [
                fold[0] + 0.48 * r,
                fold[1] - edge * dx * r * 0.51,
                fold[2] + edge * r * 0.97,
              ];
              batch.shadedQuad(tint, p, lip, tip, fold, 0.39, 0.79, 1.19, 1.06);
            }
            continue;
          }
          batch.shadedQuad(
            hue,
            [x, h - 0.14, a],
            [x + side * 0.011, h - 0.033, a - w * 0.65],
            [x - side * 0.044, h + 0.054, a + w * 0.33],
            [x, h - 0.07, a + w],
            0.58,
            1.32,
          );
        }
      }
    }
  }
  // Lead the mature grapevine along the rail opposite the hanging banner.
  // Short shoots frame the oven without extending below the balcony beams.
  const leaves = [0x657032, 0x798035, 0x4c5623, 0x394522, 0x888141];
  for (let i = 0; i < 26; i++) {
    const x = 0.15 + i * 0.095;
    const drop = 0.12 + 0.66 * seed() ** 2;
    const bend = (seed() - 0.5) * 0.23;
    const z = 3.52 + seed() * 0.045;
    batch.beam(0x584228, [x, 4.22, 3.49], [x + bend, 4.22 - drop, z], 0.018);
    const count = Math.ceil(12 * drop) + 3;
    for (let j = 0; j < count; j++) {
      const t = j / (count - 1);
      const a = x + bend * t;
      const b = 4.22 - drop * t;
      const c = 3.49 + (z - 3.49) * t;
      const r = 0.046 + seed() * 0.042;
      const lean = (j % 2 ? 1 : -1) * r;
      batch.shadedQuad(
        leaves[Math.floor(seed() * leaves.length)],
        [a, b, c],
        [a + lean - r, b - r, c + r],
        [a + lean * 1.35, b - 2.2 * r, c + r * 1.18],
        [a + lean + r, b - r * 0.62, c + r * 0.5],
        0.54,
        1.23,
      );
    }
  }
  // New shoots sprout from the old vine and catch against the corner.
  // Fold each leaf along its midrib. Leave the tread and doorway clear.
  for (let shoot = 0; shoot < 8; shoot++) {
    const height = 0.48 + 1.03 * seed();
    const spread = 0.12 + 0.29 * seed();
    let from: Point = [-3.44, 0.49, 2.775];
    for (let joint = 1; joint <= 6; joint++) {
      const t = joint / 6;
      const x = -3.44 - spread * t * (1.28 - t * 0.28);
      const y = 0.49 + height * t;
      const z = 2.73 - t * (0.12 + 0.05 * Math.sin(t * 3 + shoot));
      const to: Point = [x, y, z];
      batch.beam(0x665227, from, to, 0.019 - 0.011 * t);
      from = to;
      const size = (0.047 + 0.03 * seed()) * (1.14 - 0.28 * t);
      const dir = joint % 2 ? 1 : -1;
      const base: Point = [x + dir * size, y - size * 0.44, z + 0.91 * size];
      const tip: Point = [x + dir * 1.3 * size, y - size * 1.77, z + 1.56 * size];
      const color = leaves[Math.floor(seed() * leaves.length)];
      for (const edge of [-1, 1]) {
        batch.shadedQuad(
          color,
          to,
          [base[0] + size * edge, y - 0.67 * size, z + size * 0.43],
          tip,
          base,
          0.56,
          0.95 + 0.35 * t,
        );
      }
    }
  }
}

export async function loadKitchen() {
  try {
    const loader = new GLTFLoader();
    const [{ scene }, trim] = await Promise.all([
      loader.loadAsync('/ardea/kitchen.glb'),
      loader.loadAsync('/ardea/kitchen-relief.glb').catch((error) => {
        console.warn('Using the original kitchen threshold', error);
      }),
    ]);
    scene.traverse((child) => finishKitchen(child as Mesh));
    // Keep the original stock independently removable. Share the two
    // existing plaster maps, including their UV scale and normal response.
    const lime = scene.getObjectByName('Lime') as Mesh;
    const relief = trim?.scene.getObjectByName('HelenaRelief') as Mesh | undefined;
    if (lime && relief) {
      relief.material = lime.material;
      scene.add(relief);
    }
    return scene;
  } catch (error) {
    console.warn('Using the original market house', error);
    return undefined;
  }
}

// The detailed shell faces the road (-Z). Keep the collision cost independent of tile count.
export function kitchenSolids(grid: Solids, y: number, lowerStep = false) {
  for (const z of [6.06, 10.94]) grid.add('stone', -262.64, z, 0.09, 7.5, -255.36, z);
  for (const x of [-262.64, -255.36]) grid.add('stone', x, 6.06, 0.09, 7.5, x, 10.94);
  grid.cover(-259, 8.5, 4.05, 2.93, y + 7.56);
  // Projecting balcony beams and the wider cloth canopy sit at different heights.
  grid.cover(-259.02, 5.42, 2.87, 0.59, y + 5.66);
  grid.cover(-259.7, 5.1, 2.29, 0.89, y + 3.1);
  // The worktop runs x=-261.94 to -257.50. Short end caps keep its square
  // stone corners solid without rounding out into the doorway or the barrel.
  grid.add('stone', -261.37, 5.43, 0.57, 1.12, -258.07, 5.43);
  for (const x of [-261.79, -257.65]) grid.add('stone', x, 5.01, 0.15, 1.12, x, 5.85);
  grid.add('stone', -262.54, 5.43, 0.39, 0.72);
  if (lowerStep) grid.tread([-257.26, y + 0.105, 5.205], [-255.77, y + 0.105, 5.205], 0.21);
  grid.tread([-257.39, y + 0.2, 5.68], [-255.69, y + 0.2, 5.68], 0.74);
}

export function placeKitchen(ctx: FrontierContext, building: Group, yard: number) {
  building.name = 'HelenaKitchen';
  building.position.set(-259, yard, 8.5);
  building.rotation.y = Math.PI;
  building.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = mesh.receiveShadow = true;
    const material = mesh.material as MeshStandardMaterial;
    if (mesh.name === 'Embers') {
      // Keep the coal bed still. Only deform the tips above it in kitchen-local space.
      const fire = new MeshBasicNodeMaterial({
        side: DoubleSide,
        transparent: true,
        depthWrite: false,
      });
      const { x, y, z } = positionGeometry;
      const lift = y.sub(1.14).max(0);
      const phase = clock.mul(9).add(x.mul(10), z.mul(9)).sub(y.mul(2));
      fire.positionNode = positionGeometry.add(
        vec3(
          phase.sin().mul(0.17),
          phase.add(clock.mul(3)).sin().mul(0.29).sub(0.19),
          phase.cos().mul(0.06),
        ).mul(lift),
      );
      // Blender exported twenty coal pieces and 22 flame ribbons. Map each
      // four-quad ribbon from its fixed base to its tip. Coals keep uv.y = 0.
      const geometry = mesh.geometry;
      const count = geometry.getAttribute('position').count;
      const mask = new Uint16BufferAttribute(count * 2, 2, true);
      for (let i = 480; i < count; i++) {
        const j = i % 16;
        const row = Math.floor(j / 4) + (j % 4 >= 2 ? 1 : 0);
        const left = j % 4 === 0 || j % 4 === 3;
        mask.setXY(i, row === 4 ? 0.5 : left ? 0 : 1, (row + 1) / 5);
      }
      geometry.setAttribute('uv', mask);
      const strip = uv();
      const fuel = strip.y.equal(0);
      const ripple = positionLocal.x.mul(67).add(clock.mul(7)).add(positionLocal.y.mul(18)).sin();
      const height = strip.y.mul(1.25).sub(0.25).add(ripple.mul(0.175));
      const edge = strip.x.sub(0.5).abs().mul(2);
      const tongue = smoothstep(0.15, 1, edge)
        .oneMinus()
        .mul(smoothstep(0.12, 0.94, height).oneMinus());
      const heat = smoothstep(1.09, 1.15, y).add(ripple.mul(0.21));
      const coal = mix(vec3(0.08, 0.008, 0.001), vec3(1.35, 0.105, 0.003), heat.clamp());
      const flame = mix(
        vec3(4, 1.26, 0.12),
        vec3(1.7, 0.085, 0.004),
        smoothstep(0.08, 0.72, height),
      );
      fire.colorNode = fuel.select(coal, flame);
      fire.opacityNode = fuel.select(0.78, tongue.mul(0.74));
      mesh.material = fire;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    }
    if (material.map) material.map.anisotropy = 4;
  });
  if (ctx.terrain.solids)
    kitchenSolids(ctx.terrain.solids, yard, !!building.getObjectByName('HelenaRelief'));
  ctx.scene.add(building);
}
