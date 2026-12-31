// Use the harbour's existing material batches, scanned goods, timber and rigging.
export function wharf({
  box,
  bar,
  rope,
  pole,
  crate,
  coil,
  wood,
  flat,
  stone,
  oak,
  hemp,
  iron,
  tar,
  rand,
}) {
  const { sin, cos, PI } = Math;
  const z = 17.95;
  // Pairs of king piles carry the transverse caps, then longitudinal stringers.
  for (let j = 0; j <= 6; j++) {
    const x = 5.35 + j * 2.44,
      d = j < 4 ? 2.19 : 3.38;
    for (const k of [-1, 1]) {
      pole(x, z + k * d, 0.6 + rand() * 0.21);
      if (j > 0 && j !== 4) {
        bar([x, -0.39, z + k * d], [x - 2.44, -1.47, z + k * d], 0.111, 0x907259, wood, 4);
        const drape = (t) => [x - t * 2.44, 0.395 - 0.145 * sin(t * PI), z + k * d];
        for (let i = 0; i < 9; i++) rope(drape(i / 9), drape((i + 1) / 9), 0.027, hemp);
      }
    }
    box(x, -0.42, z, 0.23, 0.24, d * 2 + 0.05, 0xb58860);
  }
  for (const d of [-1.84, -0.92, 0, 0.92, 1.84]) box(12.5, -0.21, z + d, 14.96, 0.2, 0.21);
  for (const d of [-3.04, 3.04]) box(17.08, -0.21, z + d, 5.82, 0.2, 0.21);
  for (let i = 0; i < 62; i++) {
    const x = 5.14 + i * 0.242,
      wide = i >= 38;
    const d = wide ? 3.23 : 2.04;
    const tint = [0xd3c9ae, 0xc6ad8a, 0xd7bfa4, 0xac9886, 0xcdb59b][Math.floor(rand() * 5)];
    const extension = i >= 25 && !wide ? 0.51 : 0;
    box(
      x,
      -0.061,
      z + extension * 0.5,
      0.236,
      0.12 + rand() * 0.002,
      2 * d + rand() * 0.026 + extension,
      tint,
    );
    // End splits and scuffs follow the boards. Keep the middle lane clear.
    for (let j = 0; j < 5; j++) {
      const a = x + rand() * 0.17 - 0.085,
        k = rand() > 0.5 ? 1 : -1;
      const b = z + k * (d - 0.018 - rand() ** 2 * 1.44);
      bar(
        [a, 0.001, b],
        [a + rand() * 0.012, 0.001, b - k * (0.02 + rand() ** 3 * 0.76)],
        0.003 + rand() * 0.004,
        j % 2 ? 0x604937 : 0xa48871,
        flat,
        3,
      );
    }
    for (const k of [-1, 1]) {
      for (const dx of [-0.065, 0.065])
        bar(
          [x + dx, -0.004, z + k * (d - 0.196)],
          [x + dx, 0.002, z + k * (d - 0.196)],
          0.014,
          iron,
          flat,
          5,
        );
    }
  }
  // The old stone curb stops either side of the crossing.
  box(4.8, -0.061, z, 0.43, 0.124, 3.22, 0xdebda0, stone);

  // A treadwheel drives the hoist at the south edge of the pier.
  const x = 13.14,
    y = 1.37,
    e = 20.18;
  box(13.24, -0.195, 20.22, 3.98, 0.19, 0.22);
  box(x, 0.059, e, 2.7, 0.124, 0.41, 0x886148);
  box(x, 2.47, e, 0.42, 4.94, 0.41, 0x9b6d49);
  for (const h of [0.14, 1.37, 3.35, 4.14, 4.67]) box(x, h, e, 0.441, 0.14, 0.431, iron, flat);
  for (const k of [-1, 1]) {
    bar([x + k * 1.18, 0.05, e], [x, 1.97, e], 0.149, oak, wood, 4);
    bar([x + k * 0.14, 4.25, e], [x + k * 0.14, 5.37, e + 3.87], 0.142, 0xb78653, wood, 4);
  }
  bar([x, 1.93, e], [x, 5.09, e + 3.22], 0.196, oak, wood, 4);
  bar([x, y, e - 1], [x, y, e + 0.36], 0.174, 0xba9167, wood, 14);
  const wheel = (a, d, r = 1.18) => [x + cos(a) * r, y + sin(a) * r, e - d];
  for (const d of [0.34, 0.85]) {
    for (let i = 0; i < 32; i++) {
      const a = (i * PI) / 16;
      bar(wheel(a, d), wheel(a + PI / 16, d), 0.096, oak, wood, 5);
      bar(wheel(a, d, 1.256), wheel(a + PI / 16, d, 1.256), 0.023, iron);
      if (i % 4 === 0) bar(wheel(a, d, 0.09), wheel(a, d), 0.066, 0xc3946c, wood, 4);
      if (d === 0.34) bar(wheel(a, d), wheel(a, 0.85), 0.075, 0xb5895a, wood, 4);
    }
    bar([x, y, e - d - 0.073], [x, y, e - d + 0.073], 0.229, iron, flat, 12);
  }
  const end = e + 3.63;
  bar([x - 0.31, 5.34, end], [x + 0.31, 5.34, end], 0.163, iron, flat, 14);
  rope([x, y, e - 0.25], [x, 4.76, e - 0.27], 0.028, hemp);
  rope([x, 4.76, e - 0.27], [x, 5.53, end], 0.028, hemp);
  for (const d of [-0.13, 0.13]) rope([x, 5.36, end + d], [x, 1.72, end], 0.023, hemp);
  bar([x - 0.07, 1.74, end], [x + 0.07, 1.74, end], 0.151, 0xaa7748, wood, 12);
  const hook = (t) => [x, 1.48 + cos(t) * 0.116, end + sin(t) * 0.116];
  for (let i = 0; i < 11; i++) bar(hook(i * 0.47), hook((i + 1) * 0.47), 0.032, iron);
  // Timber bundles and consignments stay outside the porter's route.
  for (let layer = 0; layer < 4; layer++)
    for (let i = 0; i < 6; i++) {
      const d = 16.11 + i * 0.112;
      box(
        8.07 + rand() * 0.07,
        0.059 + layer * 0.114,
        d,
        3.01 + rand() * 0.23,
        0.112,
        0.11,
        rand() < 0.44 ? 0xbd915e : 0xddb880,
      );
    }
  for (const X of [6.98, 9.07])
    for (const dx of [0, 0.034, 0.068]) {
      const a = X + dx;
      rope([a, 0.464, 16.041], [a, 0.464, 16.746], 0.018, hemp);
      for (const d of [16.041, 16.746]) rope([a, 0.464, d], [a, 0.003, d], 0.018, hemp);
    }
  for (const [x, z, w] of [
    [6.36, 19.53, 0.81],
    [7, 19.56, 0.93],
    [7.76, 19.57, 0.85],
    [15.4, 15.58, 1.12],
    [16.21, 15.55, 1.04],
    [15.72, 20.31, 1.12],
  ])
    crate(x, z, w);
  crate(15.4, 15.58, 0.91, 1.12 * 0.52);
  crate(7, 19.56, 0.73, 0.93 * 0.52);
  coil(10.95, 16.32);
  // Stone breakwater and pilot's beacon mark the deep channel.
  const bx = 10.6,
    bz = 38.7;
  for (const [h, r, c] of [
    [-1.38, 1.79, 0x6c7154],
    [-0.48, 1.63, 0xb9b3a8],
    [0.32, 1.56, 0xe9dcc0],
  ]) {
    box(1.5, h, bz, 18.2, 0.91, r * 2, c, stone);
    bar([bx, h - 0.47, bz], [bx, h + 0.47, bz], r + 1.31, c, stone, 16);
    box(-6, h, 36.35, 3.24, 0.91, 4.9, c, stone);
  }
  for (let i = -5; i <= 8; i++) box(i, 0.87, bz - 1.19, 0.969, 0.22, 0.53, 0xd5b783, stone);
  bar([bx, 0.7, bz], [bx, 7.39, bz], 1.95, 0xceba93, stone, 12, 1.38);
  for (const h of [1.21, 4.5, 7.29])
    bar([bx, h - 0.14, bz], [bx, h + 0.14, bz], 2.12 - h * 0.08, 0x826647, stone, 12);
  for (let i = 0; i < 12; i++) {
    const a = (i * PI) / 6,
      u = bx + cos(a) * 1.32,
      v = bz + sin(a) * 1.32;
    bar([u, 7.4, v], [u, 9.14, v], 0.087, tar, wood);
    if (i % 3 === 0) {
      const w = bx + cos(a) * 1.67,
        d = bz + sin(a) * 1.67;
      box(w, 4.02, d, 0.39, 0.78, 0.39, tar, flat);
    }
  }
  // Railing stanchions and two bands of hoop iron under the beacon.
  bar([bx, 7.31, bz], [bx, 7.49, bz], 1.92, 0xb79967, stone, 16);
  for (let j = 0; j < 16; j++) {
    const rail = (i, h, r = 1.806) => [bx + r * cos((i * PI) / 8), h, bz + r * sin((i * PI) / 8)];
    bar(rail(j, 7.44), rail(j, 8.37), 0.047, iron);
    for (const h of [7.93, 8.37]) bar(rail(j, h), rail(j + 1, h), 0.046, iron);
    bar(rail(j, 7.39), rail(j, 6.58, 1.38), 0.087, 0x5c4836, wood, 4);
  }
  bar([bx, 7.41, bz], [bx, 7.93, bz], 1.45, 0xd5bf9d, stone, 12);
  bar([bx, 9.08, bz], [bx, 10.97, bz], 1.83, 0x604235, wood, 12, 0.012);
  bar([bx, 10.87, bz], [bx, 11.48, bz], 0.072, iron);
  bar([bx, 8, bz], [bx, 8.76, bz], 0.52, 0xffba53, flat, 9, 0.15);
}
export function coasterRig(
  { box, bar, quad, clothPanel, rope, wood, flat, oak, tar, hemp, brass },
  point,
  canvas,
) {
  const { sin, PI } = Math;
  const mast = -1.1;
  bar([0, 0.61, mast], [0, 8.32, mast], 0.154, oak, wood, 10, 0.058);
  for (const k of [-1, 1]) {
    rope(point(0.07, 1, k), [0, 7.87, mast], 0.021, hemp);
    for (const u of [0.46, 0.52, 0.58]) rope(point(u, 1, k), [0, 7.7, mast], 0.022, tar);
    for (let i = 0; i < 12; i++) {
      const a = point(i / 12, 1, k, 0.019),
        b = point((i + 1) / 12, 1, k, 0.019);
      bar(a, b, 0.068, 0x4c756d, flat, 5);
    }
  }
  // Hatch coaming overlaps the curved deck all along the keel.
  box(0, 1.33, 1.98, 1.39, 0.49, 2.58, 0x5e422c);
  for (let i = 0; i < 14; i++)
    box(0, 1.625, 0.746 + i * 0.186, 1.47, 0.11, 0.176, i % 3 ? 0xbe9b76 : 0xae8056);
  for (const x of [-0.53, 0.53]) {
    box(x, 1.689, 1.957, 0.093, 0.031, 2.607, tar, flat);
    for (let i = 0; i < 7; i++)
      bar([x, 1.703, 0.8 + i * 0.38], [x, 1.721, 0.8 + i * 0.38], 0.021, brass);
  }
  // Rope-wrapped partners at the foot of the mast.
  bar([0, 1.01, mast], [0, 1.36, mast], 0.325, 0x966b4c, wood, 12);
  for (let i = 0; i < 8; i++)
    bar(
      [0, 1.36 + i * 0.05, mast],
      [0, 1.406 + i * 0.05, mast],
      0.183,
      i % 2 ? 0x92714c : 0xbfa16c,
      flat,
      12,
    );
  // Low transverse seat under the forestay and curved hull ribs.
  box(0, 1.57, -2.91, 2.46, 0.112, 0.39, 0xa78053);
  for (let i = 3; i <= 19; i++)
    for (const k of [-1, 1]) {
      const t = i / 22;
      bar(point(t, 0.804, k, -0.052), point(t, 0.996, k, -0.075), 0.064, 0xad8152, wood, 4);
    }
  bar([0.1, 5.68, -2.74], [0.1, 7.75, 3.62], 0.079, oak, wood, 8);
  const furled = canvas === 0xd8b78b;
  const sail = (u, v) => [
    0.12 + 0.51 * sin(u * PI) * sin(v * PI),
    5.68 + 2.07 * u - v * (furled ? 0.31 + 0.098 * sin(u * 18) : 3.31 + u * 1.72),
    -2.74 + 6.36 * u + v * (furled ? 0 : 0.81),
  ];
  for (let i = 0; i < 18; i++) {
    const a = i / 18,
      b = (i + 1) / 18;
    for (let j = 0; j < 7; j++) {
      const v = j / 7,
        w = (j + 1) / 7;
      clothPanel(j === 6 ? 0x875438 : canvas, sail(a, v), sail(b, v), sail(b, w), sail(a, w));
    }
    if (furled && i % 2 === 0) rope([0, sail(a, 0)[1], sail(a, 0)[2]], sail(a, 1), 0.019, hemp);
  }
  rope(sail(1, 1), point(0.96, 1, 1));
  rope(sail(0, 1), point(0.09, 1, -1));
  rope(sail(0.78, 0), [0, 8.21, mast]);
  rope(sail(0.16, 0), [0, 8.21, mast]);
  for (let i = 0; i < 5; i++)
    bar([0, 7.78 + i * 0.092, mast], [0, 7.84 + i * 0.092, mast], 0.086, brass);
}
