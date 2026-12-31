import { sabrathaState } from './sabrathaState.js';

export const wharf = { x: 2216, z: -554, name: 'Sabratha freight pier' };
const deck = 1.34;
export function pierHeight(x, z) {
  if (Math.abs(x - wharf.x) <= 3 && z <= wharf.z && z >= wharf.z - 64) return deck;
}

export function sabrathaPort(
  { pole, bar, box, rope, wood, iron, hemp, flat, clothPanel, finish, crate, cask, vessel },
  layout,
) {
  const { x, z } = wharf;
  const loads = { prosperous: 3, crisis: 1, recovery: 2 }[sabrathaState];
  const block = (x, z, w, d) => layout.obstacles.push({ x, z, w, d, yaw: 0 });
  for (let i = 0; i < 256; i++) {
    const b = z - 0.125 - i * 0.25;
    box(
      x,
      deck - 0.09,
      b,
      6,
      0.18,
      0.246,
      [0xa78260, 0xc19d79, 0xb69776, 0xb49072, 0xc6a687][(i * i + 3 * i + Math.floor(i / 7)) % 5],
    );
    if (i % 16) continue;
    for (const side of [-1, 1]) {
      const a = x + side * 2.77;
      pole(a, b, deck + 0.58);
      bar([a, -1.72, b], [a, deck - 0.2, b - 3.75], 0.09, 0x85684c, wood);
      box(a, deck - 0.32, b - 1.875, 0.32, 0.29, 4);
      rope([a, deck + 0.37, b], [a, deck + 0.28, b - 2], 0.029, hemp);
      rope([a, deck + 0.28, b - 2], [a, deck + 0.37, b - 4], 0.029, hemp);
    }
  }
  for (const s of [-1, 1]) {
    pole(x + s * 2.77, z - 64, deck + 0.58);
    block(x + s * 2.83, z - 32, 0.33, 64);
  }
  // Striped canvas shades the weigh station. Clear the middle for two porters.
  for (const a of [x - 2.55, x + 2.55])
    for (const b of [-562, -568]) {
      bar([a, deck, b], [a, deck + 3.65, b], 0.084, 0x896141, wood);
      block(a, b, 0.18, 0.18);
    }
  for (let i = 0; i < 12; i++) {
    const edge = (u, v) => [
      x + u * 2.55,
      deck + 3.64 - 0.55 * Math.sin((Math.PI * v) / 12),
      -562 - v * 0.5,
    ];
    clothPanel(
      i % 3 === 0 ? 0x923f29 : 0xe9cc94,
      edge(-1, i),
      edge(1, i),
      edge(1, i + 1),
      edge(-1, i + 1),
    );
  }
  for (let i = 0; i < loads; i++) {
    for (const s of [-1, 1]) {
      const a = x + s * 2.04,
        b = -569 - 16 * i + (s < 0 ? -3 : 0);
      block(a, b - 1.35, 0.88, 3.72);
      for (let j = 0; j < 3; j++) {
        crate(a, b - j, 0.91, deck);
        if (j === 1) crate(a, b - j, 0.78, deck + 0.473);
      }
      cask(a, b - 2.95, 1.06, deck);
    }
  }
  for (const [a, b, side] of [
    [x - 2.3, -595, -1],
    [x + 2.3, -610, 1],
  ]) {
    block(a, b, 0.56, 0.6);
    const tip = a + side * 2.5;
    bar([a, deck, b], [a, 6.1, b], 0.163, 0x98673f, wood, 10);
    bar([a - side * 0.58, 5.4, b], [tip, 6.1, b], 0.113, 0xcea480, wood);
    bar([a, 3.7, b], [tip - side * 0.38, 6, b], 0.082, 0xa58059, wood);
    for (const h of [1.5, 2.48, 3.77, 5.58]) box(a, h, b, 0.35, 0.09, 0.35, iron, flat);
    bar([a, 2.48, b - 0.43], [a, 2.48, b + 0.43], 0.19, hemp, flat, 12);
    rope([a, 2.48, b + 0.23], [a, 6.1, b + 0.18], 0.03);
    rope([a, 6.1, b + 0.18], [tip, 6.1, b], 0.03);
    rope([tip, 6.1, b], [tip, 3.62, b], 0.03);
    bar([tip, 3.51, b], [tip, 3.75, b], 0.11, iron, flat);
    if (loads > 1) {
      for (const i of [-0.4, 0.4])
        for (const j of [-0.4, 0.4]) rope([tip, 3.62, b], [tip + i, 2.52, b + j], 0.022, hemp);
      box(tip, 2.52, b, 0.88, 0.08, 0.88);
      crate(tip, b, 0.78, 2.56);
    }
  }
  // Raised sorting platforms sit level above the sloping beach.
  for (const [a, b, dye] of [
    [2209, -546, 0x3b736b],
    [2223, -535, 0xa94829],
    [2211, -508, 0xb77842],
  ]) {
    const floor =
      Math.max(...[-2, 2].flatMap((u) => [-3, 3].map((v) => layout.height(a + u, b + v)))) + 0.1;
    block(a, b, 4.4, 6.4);
    for (let j = -9; j <= 9; j++) box(a, floor - 0.1, b + j * 0.33, 4.4, 0.2, 0.323, 0xb99369);
    for (const s of [-1, 1]) {
      const e = a + 2 * s;
      for (const k of [-3, 0, 3]) {
        bar([e, floor - 1, b + k], [e, floor + 2.65, b + k], 0.085, 0x98673f, wood);
        if (k) rope([e, floor + 2.6, b + k], [a, floor + 3.5, b - k], 0.016, hemp);
      }
      for (let j = 0; j < 12; j++) {
        const pt = (u, v) => [
          a + s * u * 2.22,
          floor + 3.52 - u - 0.15 * Math.sin((Math.PI * v) / 6) ** 2,
          b - 3.14 + v * 0.524,
        ];
        clothPanel(j % 4 === 1 ? 0xefd299 : dye, pt(0, j), pt(1, j), pt(1, j + 1), pt(0, j + 1));
      }
      for (let j = 0; j < loads; j++) {
        const u = a + s * 1.26,
          v = b - 1.9 + j * 1.2;
        if (j === 1) cask(u, v, 1.26, floor);
        else {
          crate(u, v, 1.12, floor);
          crate(u, v, 0.92, floor + 0.582);
        }
      }
    }
    bar([a, floor + 3.5, b - 3.23], [a, floor + 3.5, b + 3.23], 0.084, 0x895431, wood);
    for (const v of [-3, 3])
      bar([a, floor - 0.7, b + v], [a, floor + 3.5, b + v], 0.1, 0x835b41, wood);
  }
  const pier = finish('Sabratha freight pier');
  const boards = pier.children.find((mesh) => mesh.material === wood);
  boards.material = wood.clone();
  boards.material.roughnessMap = null;
  boards.material.roughness = 0.93;
  vessel(2209.9, -598, 15.3, 2.28, 0, true, null, true);
  vessel(2224, -607, 15.3, 2.28, 0, true, null, true);
  vessel(2210, -586, 4.9, 0.96, 0.24, false);
  if (loads > 1) vessel(2208, -633, 10.4, 1.6, 1.8, true, 0xbb613d);
  if (loads > 2) vessel(2239, -627, 10.4, 1.6, -0.8, true, 0xdfbd85);
}
