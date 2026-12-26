import { DoubleSide, Group, MathUtils, Mesh, type Material } from 'three/webgpu';
import type { FrontierContext } from '../types';
import { vessel } from './ferries';
import { Carving, dice, type Point } from './paint';

const deck = 1.31,
  length = 5.35;
const oak = 0x70472f,
  tar = 0x392923,
  iron = 0x383334,
  hemp = 0xc69c63;
const center = -86.95;

// A short apron meets the high west bank. The gangplank climbs over the
// gunwale, then steps down onto the deck just aft of the mast.
export function stageHeight(x: number, _z: number) {
  if (x < -14.8) return deck + (-14.8 - x) * 0.39;
  if (x <= -4) return deck;
  return deck + 0.36 * Math.min(1, (x + 4) / 0.9) - 0.49 * MathUtils.smoothstep(x, -2.92, -1.6);
}

// The shallow ford is south of the berth. Cast off into the deep northern
// channel, with passengers following exactly the same heave and drift.
export function deckPoint(sailing: number, time: number, side = 0, along = 0) {
  const z = 0.95 + along;
  return {
    x: -1.6 + 3.4 * MathUtils.smoothstep(sailing, 0, 0.68) + side,
    y: 1.16 + 0.85 * (z / length) ** 4 + 0.038 * Math.sin(time * 1.7),
    z: center - 22 * sailing ** 1.5 + z,
  };
}

// The transverse landing ties the bearers together at the gangway. Bake the
// wear into the plank faces so it remains fixed as the tactical camera moves.
function planking(c: Carving) {
  const rand = dice(414);
  const boards = [0x79543c, 0x92694a, 0x876447, 0x866049, 0x78553e];
  function plank(x: number, z: number, span: number, width: number, across = false, rim = false) {
    const color = rim ? 0x59402f : boards[Math.floor(rand() * boards.length)];
    const point = (u: number, v: number, lift = 0): Point => {
      const a = x + (across ? -v : u);
      const b = z + (across ? u : v);
      return [a, stageHeight(a, b) + lift, b];
    };
    const w = width / 2 - 0.012;
    const end = span - 0.012;
    const shade = rim ? 0.7 : 1;
    // Dark end grain at the joins, worn pale along the middle of each plank.
    const strip = (a: number, b: number, lo: number, hi: number) =>
      c.shadedQuad(
        color,
        point(a, w),
        point(b, w),
        point(b, -w),
        point(a, -w),
        shade * lo,
        shade * hi,
      );
    strip(0.012, span * 0.18, 0.57, 1);
    strip(span * 0.18, span * 0.81, 1, 1.12);
    strip(span * 0.81, end, 1.12, 0.63);
    for (const u of [0.104, span - 0.104]) {
      const r = rim ? 0.046 : 0.029;
      c.face(
        iron,
        point(u - r, r, 0.003),
        point(u + r, r, 0.003),
        point(u + r, -r, 0.003),
        point(u - r, -r, 0.003),
      );
    }
    for (const side of [-1, 1]) {
      const u = 0.16 + rand() * (span - 0.32);
      const v = side * w * (0.44 + rand() * 0.28);
      c.face(
        side < 0 ? 0x553c2d : 0xad8259,
        point(u - rand() * (u - 0.1), v, 0.002),
        point(u, v + 0.018, 0.002),
        point(u + rand() * (end - u), v - 0.008, 0.002),
      );
    }
  }
  // Recess the dark bedding under the seams, including on the sloping apron.
  c.block(tar, -9.4, deck - 0.088, -86.5, 10.8, 0.17, 15);
  const apron = 0.085 * Math.hypot(1, 0.39) + 0.003;
  c.beam(tar, [-17, stageHeight(-17, 0) - apron, -86.5], [-14.8, deck - apron, -86.5], 0.17, 15);
  for (let i = 0; i < 50; i++) {
    const z = -93.85 + 0.3 * i;
    plank(-17, z, 2.2, 0.3, false, i === 0 || i === 49);
    if (i >= 21 && i < 32) continue;
    const cut = i % 2 ? -11.2 : -8.6;
    const rim = i === 0 || i === 49 || i === 20 || i === 32;
    plank(-14.44, z, cut + 14.44, 0.3, false, rim);
    plank(cut, z, -4.36 - cut, 0.3, false, rim);
  }
  for (let i = 0; i < 32; i++) plank(-14.44 + (i + 0.5) * 0.315, -87.7, 3.3, 0.315, true);
  for (const x of [-14.62, -4.18])
    for (let i = 0; i < 5; i++) plank(x, -94 + i * 3, 3, 0.36, true, true);
}

function piling(c: Carving) {
  const ends = [-94.06, -78.94];
  const rows = [ends[0], -90.35, -87.7, -84.3, -81.4, ends[1]];
  const columns = [-14.8, -11.2, -8.6, -4.2];
  function bollard(x: number, z: number) {
    c.block(oak, x, (deck - 2.5) / 2, z, 0.32, deck + 3.5, 0.32);
    c.block(tar, x, deck + 0.075, z, 0.42, 0.15, 0.42);
    c.lathe(
      iron,
      x,
      z,
      [
        [deck + 0.42, 0.21],
        [deck + 0.55, 0.235],
        [deck + 0.57, 0.19],
      ],
      10,
    );
    c.lathe(
      0x97714f,
      x,
      z,
      [
        [deck + 0.57, 0.19],
        [deck + 0.59, 0.01],
      ],
      10,
    );
    for (let i = 0; i < 4; i++) c.block(hemp, x, deck + 0.21 + i * 0.05, z, 0.365, 0.044, 0.365);
  }
  function rope(x: number, z: number, dx: number, dz: number) {
    const knot = (t: number): Point => [x + dx * t, deck + 0.39 - 0.92 * t * (1 - t), z + dz * t];
    for (let j = 0; j < 8; j++) c.beam(hemp, knot(j / 8), knot((j + 1) / 8), 0.052);
  }
  for (const x of columns) {
    c.block(tar, x, deck - 0.35, -86.5, 0.34, 0.38, 15.12);
    for (const [j, z] of rows.entries()) {
      if (x !== -4.2 && !ends.includes(z)) {
        c.block(oak, x, (deck - 3.21) / 2, z, 0.29, deck + 2.79, 0.29);
        continue;
      }
      bollard(x, z);
      if (x !== -4.2) continue;
      c.beam(tar, [x, -0.85, z], [-6, 0.99, z], 0.16);
      // Sacrificial rubbing strakes on the water side, outside the ramp.
      c.block(0x594032, -3.98, 0.5, z, 0.15, 1.57, 0.26);
      c.block(iron, -3.97, 1.03, z, 0.17, 0.13, 0.28);
      if (j && z !== -84.3) rope(x + 0.13, rows[j - 1], 0, z - rows[j - 1]);
    }
  }
  for (const z of rows) c.block(oak, -9.4, deck - 0.37, z, 10.8, 0.39, 0.3);
  // Outboard caps and raking braces expose the frame at both ends. Keep all
  // raised work beyond the edge so the prison lane and signal stay clear.
  for (const z of ends) {
    c.block(0x4a3226, -9.5, deck - 0.2, z, 11, 0.36, 0.29);
    for (const [j, x] of columns.entries()) {
      if (!j) continue;
      const a = columns[j - 1];
      c.beam(oak, [a, -0.32, z], [x, deck - 0.28, z], 0.2);
      rope(a, z, x - a, 0);
    }
  }
}

function quay() {
  const c = new Carving();
  const rand = dice(414);
  const boards = [0x815338, 0x976c48, 0xa17550, 0x886142, 0x895735];
  const timber = () => boards[Math.floor(rand() * boards.length)];
  planking(c);
  piling(c);
  // Keep the prisoners’ lane and the line of sight to the signal clear.
  // The winch and stock occupy the outer corners, outside the routes.
  c.at([-5.45, deck, -92.8]);
  c.lathe(iron, 0, 0, [
    [0, 0.52],
    [0.14, 0.52],
    [0.23, 0.36],
    [0.31, 0.36],
  ]);
  c.lathe(oak, 0, 0, [
    [0.27, 0.24],
    [3.26, 0.18],
    [3.43, 0.11],
  ]);
  for (const h of [0.44, 1.97, 2.23, 3.06])
    c.lathe(iron, 0, 0, [
      [h, 0.245],
      [h + 0.084, 0.245],
    ]);
  c.beam(tar, [-0.32, 2.09, 0], [2.74, 2.41, 0], 0.19);
  c.beam(oak, [0, 0.73, 0], [1.73, 2.25, 0], 0.15);
  c.beam(hemp, [0, 3.3, 0], [2.57, 2.47, 0], 0.047);
  c.beam(hemp, [2.57, 2.36, 0], [2.57, 0.8, 0], 0.038);
  for (const x of [-0.25, 0.25]) c.block(iron, x, 1.09, 0.32, 0.075, 0.21, 0.53);
  c.beam(oak, [-0.41, 1.09, 0.5], [0.4, 1.09, 0.5], 0.16);
  for (let j = -4; j <= 4; j++) c.block(hemp, j * 0.044, 1.09, 0.5, 0.039, 0.22, 0.22);
  for (const x of [0, 2.57]) c.block(iron, x, x ? 2.41 : 3.27, 0, 0.26, 0.24, 0.26);
  for (let i = 0; i < 10; i++) {
    const at = (j: number): Point => [
      2.67 - 0.1 * Math.cos(j * 0.46),
      0.8 - 0.1 * Math.sin(j * 0.46),
      0,
    ];
    c.beam(iron, at(i), at(i + 1), 0.037);
  }
  for (const [x, z, y] of [
    [-6.5, -93.2, 0],
    [-7.48, -93.12, 0],
    [-6.97, -93.1, 0.78],
    [-5.3, -80, 0],
    [-6.36, -80.08, 0],
    [-5.4, -80, 0.78],
  ]) {
    c.at([x, deck + y, z], (rand() - 0.5) * 0.19);
    for (let j = -2; j <= 2; j++) {
      c.block(timber(), 0, 0.38, j * 0.16, 0.91, 0.72, 0.154);
    }
    for (const end of [-1, 1]) {
      c.block(iron, 0.32 * end, 0.39, 0, 0.047, 0.78, 0.825);
      c.beam(oak, [-0.43, 0.076, end * 0.435], [0.43, 0.69, end * 0.435], 0.071, 0.048);
      c.block(0x933a27, 0, 0.4, end * 0.461, 0.115, 0.13, 0.026);
    }
  }
  for (const [x, z] of [
    [-9.1, -80],
    [-8.3, -80.15],
    [-13.2, -93.28],
    [-13.95, -93.1],
    [-13.48, -92.57],
  ]) {
    c.at([x, deck, z]);
    c.lathe(timber(), 0, 0, [
      [0, 0.266],
      [0.36, 0.335],
      [0.75, 0.26],
      [0.75, 0.001],
    ]);
    for (const [h, r] of [
      [0.06, 0.29],
      [0.33, 0.343],
      [0.639, 0.293],
    ]) {
      c.lathe(iron, 0, 0, [
        [h, r],
        [h + 0.041, r],
      ]);
    }
    c.lathe(iron, 0.14, 0, [
      [0.744, 0.038],
      [0.762, 0.038],
      [0.765, 0],
    ]);
  }
  return c;
}

export function harborStage(ctx: FrontierContext) {
  const root = new Group();
  root.name = 'HarborBerth';
  const berth = quay();
  const bridge = new Carving();
  for (let i = 0; i < 12; i++) {
    const x = -4 + i * 0.2;
    bridge.beam(
      i % 2 ? 0xa07c52 : 0xa77a42,
      [x, stageHeight(x, -86) - 0.06, -86],
      [x + 0.196, stageHeight(x + 0.196, -86) - 0.06, -86],
      0.12,
      1.22,
    );
  }
  const gangway = bridge.mesh(),
    platform = berth.mesh();
  // Carving beams expose their underside. The tactical camera also needs the walking surface.
  platform.material.side = gangway.material.side = DoubleSide;
  gangway.name = 'BoardingRamp';
  const { boat, sail } = vessel(length, 0x1b837f, undefined, true);
  boat.name = 'PassageShip';
  boat.rotation.y = Math.PI;
  gangway.castShadow = gangway.receiveShadow = platform.castShadow = platform.receiveShadow = true;
  root.add(platform, gangway, boat);
  ctx.scene.add(root);
  function update(time: number, sailing = 0) {
    const pos = deckPoint(sailing, time, 0, -0.95);
    boat.position.set(pos.x, pos.y - 1.16, pos.z);
    sail.scale.z = 0.58 + 0.34 * sailing + 0.13 * Math.sin(time * 2.8);
    gangway.position.x = -2.48 * MathUtils.smoothstep(sailing, 0, 0.11);
    gangway.visible = sailing < 0.11;
  }
  update(0);
  return {
    root,
    update,
    dispose() {
      root.removeFromParent();
      const materials = new Set<Material>();
      root.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        node.geometry.dispose();
        materials.add(node.material);
      });
      for (const mat of materials) mat.dispose();
    },
  };
}
