// Stay in the reserved end of the counter. Keep the centre free for handoffs.
// Local x points towards the customer, even on the opposite side of the road.
export function tradeProps(village, i, w, kit) {
  const { board, bar, V, ellipse, pot, band, contact, cask, sack } = kit;
  const z = w / 2 + 0.26;
  const oak = 0x9e6843,
    bronze = 0xc89148,
    rope = 0xc7a370;
  const rod = (x, y, a, b, r, c) => bar(V(x, y, z), V(a, b, z), r, c, 10);
  const plank = (x, y, length) => board(x, y - 0.025, z, length, 0.05, 0.43, oak);
  const foot = (x) => contact(x, 0, z, 0.33, 0.28, 0.82);

  function jar(x, y, h, glaze) {
    const shape = [
      [0.16, 0],
      [0.25, 0.24],
      [0.29, 0.59],
      [0.23, 0.75],
      [0.11, 0.85],
      [0.11, 0.94],
      [0.14, 0.96],
      [0.14, 1],
      [0.09, 1],
      [0.09, 0.86],
      [0, 0.84],
    ];
    pot(
      x,
      y,
      z,
      shape.map(([r, t]) => [r * h, t * h]),
      glaze,
    );
    for (const t of [0.52, 0.58])
      band(x, y + h * t, z, h * (0.25 + (0.04 * (t - 0.24)) / 0.35), 0.008, bronze);
    for (const s of [-1, 1]) {
      const a = x + s * h * 0.32;
      rod(x + s * h * 0.1, y + 0.92 * h, a, y + 0.87 * h, 0.015, glaze);
      rod(a, y + 0.87 * h, x + s * h * 0.26, y + 0.63 * h, 0.015, glaze);
    }
    if (!y) foot(x);
  }

  function frame(x1, x2, h) {
    for (const x of [x1, x2]) {
      board(x, h / 2, z, 0.08, h, 0.08, oak);
      board(x, 0.04, z, 0.13, 0.08, 0.48);
      foot(x);
    }
    board((x1 + x2) / 2, h, z, x2 - x1 + 0.15, 0.09, 0.11);
  }

  if (village === 'riverside-church') {
    // A covered water station. Separate the drinking cups from the wash bowl.
    frame(0.16, 1.84, 1.44);
    plank(1, 0.74, 1.68);
    jar(0.49, 0.74, 0.62, 0x547b78);
    pot(
      1.48,
      0.74,
      z,
      [
        [0.12, 0],
        [0.194, 0.138],
        [0.18, 0.15],
        [0.11, 0.03],
        [0, 0.03],
      ],
      0x9f5332,
    );
    ellipse(1.48, 0.81, z, 0.13, 0.009, 0.13, 0x527177);
    for (const x of [0.86, 1.08]) {
      pot(
        x,
        0.74,
        z,
        [
          [0.054, 0],
          [0.078, 0.12],
          [0.066, 0.12],
          [0.05, 0.02],
          [0, 0.02],
        ],
        0xe1ba84,
      );
      band(x, 0.84, z, 0.074, 0.006, 0x426864);
    }
    for (const x of [0.58, 1.28]) jar(x, 0, 0.58, 0xb7653b);
  } else if (village === 'epidaurus' && !i) {
    // Ventilated trays hold sorted fruit below the arbour.
    frame(0.16, 1.84, 1.32);
    for (const y of [0.25, 0.67, 1.09]) {
      plank(1, y, 1.68);
      for (const side of [-1, 1]) {
        board(1, y + 0.041, z + side * 0.195, 1.65, 0.082, 0.03, oak);
        board(1 + side * 0.787, y + 0.055, z, 0.031, 0.11, 0.36, oak);
        for (let k = 0; k < 10; k++) {
          const x = 0.33 + k * 0.149;
          const colour = y < 0.4 ? 0x91a23a : y > 1 ? 0xb23523 : 0xd69431;
          ellipse(x, y + 0.065, z + side * 0.082, 0.067, 0.065, 0.069, colour);
        }
      }
    }
  } else if (village === 'olive' || village === 'epidaurus') {
    if (!i) {
      // The screw compresses woven mats between two heavy beams.
      frame(0.2, 1, 1.64);
      plank(0.6, 0.51, 0.8);
      for (let j = 0; j < 8; j++) band(0.6, 0.537 + j * 0.046, z, 0.19, 0.025, j % 2 ? rope : oak);
      plank(0.6, 0.92, 0.64);
      rod(0.6, 0.92, 0.6, 1.84, 0.055, oak);
      for (let j = 0; j < 11; j++) band(0.6, 1 + j * 0.052, z, 0.056, 0.009, bronze);
      rod(0.12, 1.78, 1.25, 1.78, 0.025, oak);
      jar(1.4, 0, 0.76, 0xa45131);
      jar(1.82, 0, 0.47, 0x688050);
    } else {
      [0.55, 0.76, 0.65, 0.48].forEach((h, j) =>
        jar(0.32 + 0.47 * j, 0, h, j % 2 ? 0xc27345 : 0x627140),
      );
    }
  } else if (village === 'grain') {
    if (!i) {
      // Both pans hang from their own three-point sling.
      board(0.72, 0.07, z, 0.33, 0.14, 0.41);
      rod(0.72, 0.14, 0.72, 1.56, 0.044, oak);
      rod(0.23, 1.49, 1.21, 1.49, 0.027, bronze);
      for (const x of [0.23, 1.21]) {
        for (let k = 0; k < 3; k++) {
          const a = (k * 2 * Math.PI) / 3;
          bar(
            V(x, 1.49, z),
            V(x + 0.158 * Math.cos(a), 0.93, z + 0.158 * Math.sin(a)),
            0.006,
            rope,
          );
        }
        pot(
          x,
          0.84,
          z,
          [
            [0, 0],
            [0.08, 0.014],
            [0.16, 0.09],
            [0.17, 0.1],
          ],
          bronze,
        );
        band(x, 0.935, z, 0.164, 0.009, bronze);
      }
      ellipse(0.23, 0.92, z, 0.137, 0.058, 0.137, 0xd5a954);
      rod(1.21, 0.85, 1.21, 0.99, 0.063, 0x554333);
    } else {
      for (let k = 0; k < 3; k++)
        sack(0.29 + k * 0.46, z, 0.82 + k * 0.11, 0.18, k === 1 ? rope : 0xaf8e53);
    }
    sack(1.73, z, 0.66, 0.19, 0xdcc498);
  } else if (village === 'potters') {
    const glazes = [0x346968, 0xbb673b, 0x674536, 0x537e81, 0xe1b26f];
    const tiers = i ? 2 : 3;
    frame(0.19, 1.84, 0.52 * tiers + 0.15);
    for (let k = 0; k < tiers; k++) {
      const y = 0.15 + k * 0.52;
      plank(1.015, y, 1.57);
      for (let j = 0; j < 5; j++)
        jar(0.41 + 0.3 * j, y, 0.32 + 0.044 * ((j + k) % 3), glazes[(k + j + i) % 5]);
    }
  } else if (village === 'tarentum') {
    for (let j = 0; j < 3; j++) cask(0.33 + j * 0.52, z, 0.69 - 0.06 * ((i + j) % 3));
    if (i) jar(1.82, 0, 0.49, 0x7d4233);
    else sack(1.8, z, 0.71, 0.14, rope);
  } else if (village === 'sabratha' || village === 'crossing' || village === 'cloth-market') {
    // Dyed rolls stand in a slatted bin. Inner rings expose the winding.
    plank(1.03, 0.05, 1.8);
    for (const s of [-1, 1]) {
      board(1.03, 0.27, z + s * 0.21, 1.79, 0.1, 0.04, oak);
      board(1.03, 0.11, z + s * 0.21, 1.79, 0.1, 0.04);
      board(1.03 + s * 0.86, 0.19, z, 0.06, 0.32, 0.41);
    }
    const dyes =
      village === 'cloth-market'
        ? [0x842746, 0xdea746, 0x454574, 0x478875, 0x9f426d]
        : [0x385f75, 0xa14236, 0xc69045, 0x37685f, 0xc7a370];
    for (let j = 0; j < 5; j++) {
      const x = 0.36 + 0.334 * j,
        h = 0.95 + ((i + j * 3) % 5) * 0.14;
      const dye = dyes[(j + i * 2) % 5];
      pot(
        x,
        0.05,
        z,
        [
          [0.15, 0],
          [0.15, h],
          [0.05, h],
          [0.05, 0],
        ],
        dye,
        18,
      );
      for (const r of [0.064, 0.102, 0.14]) band(x, h + 0.05, z, r, 0.005, rope);
      for (const y of [0.46, h - 0.09, h - 0.045]) band(x, y, z, 0.151, 0.009, rope);
    }
  } else if (village === 'inlet') {
    if (!i) {
      frame(0.16, 1.46, 1.75);
      // Lace a net between the uprights with cork floats on its top line.
      const knot = (u, v) => V(0.16 + u * 1.3, 1.75 - v * 1.3 - 0.17 * Math.sin(Math.PI * u), z);
      for (let j = 0; j <= 7; j++) {
        for (let k = 0; k <= 7; k++) {
          const p = knot(j / 7, k / 7);
          if (j) bar(p, knot((j - 1) / 7, k / 7), 0.009, rope, 5);
          if (k) bar(p, knot(j / 7, (k - 1) / 7), 0.009, rope, 5);
          if (!k) ellipse(p.x, p.y, z, 0.046, 0.069, 0.046, j % 2 ? 0xc26e3b : rope);
        }
      }
    } else {
      for (let j = 0; j < 2; j++) {
        const x = 0.38 + 0.62 * j;
        cask(x, z, 0.68);
        for (let k = 0; k < 5 + j * 3; k++) band(x, 0.699 + k * 0.037, z, 0.17, 0.019, rope);
      }
    }
    for (let j = 0; j < 8; j++) band(1.79, 0.02 + j * 0.038, z, 0.18, 0.02, rope);
    foot(1.79);
  } else throw Error('Missing market equipment for ' + village);
}
