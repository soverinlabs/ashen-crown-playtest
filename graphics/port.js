import { wharf, coasterRig } from './wharf.js';
import { grove } from './grove.js';
import * as T from 'three';

export function batchKit(scene, materials) {
  const P = (...p) => new T.Vector3(...p),
    Y = P(0, 1, 0),
    { sin, cos, PI, abs } = Math;
  const flat = new T.MeshStandardMaterial({ roughness: 0.84 }),
    wood = materials.wood.clone(),
    stone = materials.stone.clone();
  for (const m of [wood, stone, flat]) {
    m.vertexColors = true;
    m.side = T.DoubleSide;
  }
  let batches = new Map();
  function quad(m, tint, a, b, c, d, u = 1, v = 1) {
    if (!batches.has(m)) batches.set(m, { p: [], i: [], uv: [], rgb: [] });
    const { p, i, uv, rgb } = batches.get(m),
      k = p.length / 3,
      col = new T.Color(tint);
    for (const q of [a, b, c, d]) {
      p.push(...q);
      rgb.push(col.r, col.g, col.b);
    }
    i.push(k, k + 1, k + 2);
    if (d !== c && d !== a) i.push(k, k + 2, k + 3);
    if (m === wood) {
      const q = 0.39 * sin(a[0] * 17 + a[2] * 31 + a[1] * 7),
        r = 0.33 * cos(a[0] * 52 + a[2] * 17 + a[1] * 11);
      if (u > v) uv.push(q, r, q + u * 0.64, r, q + u * 0.64, r + v * 0.86, q, r + v * 0.86);
      else uv.push(q, r, q, r + u * 0.86, q + v * 0.64, r + u * 0.86, q + v * 0.64, r);
    } else uv.push(0, 0, u * 0.48, 0, u * 0.48, v * 0.48, 0, v * 0.48);
  }
  // Cloth panels need separate dye colours but a continuous surface normal.
  function clothPanel(tint, ...corners) {
    quad(flat, tint, ...corners);
    const batch = batches.get(flat);
    const seams = (batch.seams ??= new Map());
    corners.forEach((point, i) => {
      const key = point.join(',');
      if (!seams.has(key)) seams.set(key, []);
      seams.get(key).push(batch.p.length / 3 - 4 + i);
    });
  }
  function finish(name, shadow = true) {
    const group = new T.Group();
    group.name = name;
    scene.add(group);
    for (const [mat, { p, i, uv, rgb, seams }] of batches) {
      const g = new T.BufferGeometry();
      for (const [key, arr, size] of [
        ['position', p, 3],
        ['uv', uv, 2],
        ['color', rgb, 3],
      ])
        g.setAttribute(key, new T.Float32BufferAttribute(arr, size));
      g.setIndex(i);
      g.computeVertexNormals();
      if (seams) {
        const normal = g.attributes.normal,
          sum = P(),
          n = P();
        for (const ids of seams.values()) {
          sum.set(0, 0, 0);
          for (const id of ids) sum.add(n.fromBufferAttribute(normal, id));
          sum.normalize();
          for (const id of ids) normal.setXYZ(id, sum.x, sum.y, sum.z);
        }
      }
      g.computeBoundingSphere();
      const mesh = new T.Mesh(g, mat);
      mesh.castShadow = mesh.receiveShadow = shadow;
      group.add(mesh);
    }
    batches.clear();
    return group;
  }
  function bar(a, b, r, col, m = flat, n = 6, end = r) {
    const axis = P(...b).sub(P(...a)),
      l = axis.length();
    axis.normalize();
    const x = P()
        .crossVectors(axis, abs(axis.y) < 0.98 ? Y : P(1, 0, 0))
        .normalize(),
      y = P().crossVectors(axis, x);
    const pt = (p, t, r) =>
      P(...p)
        .addScaledVector(x, cos(t) * r)
        .addScaledVector(y, sin(t) * r)
        .toArray();
    for (let j = 0; j < n; j++) {
      const t = (j * 2 * PI) / n,
        u = ((j + 1) * 2 * PI) / n;
      quad(m, col, pt(a, t, r), pt(a, u, r), pt(b, u, end), pt(b, t, end), (2 * PI * r) / n, l);
    }
    if (r >= 0.07)
      for (let j = 1; j < n - 1; j++) {
        const t = (j * 2 * PI) / n,
          u = ((j + 1) * 2 * PI) / n,
          A = pt(a, 0, r),
          B = pt(b, 0, end);
        quad(m, col, B, pt(b, t, end), pt(b, u, end), B);
        quad(m, col, A, pt(a, u, r), pt(a, t, r), A);
      }
  }
  function box(x, y, z, w, h, d, col = 0xc99e79, m = wood) {
    const X = x + w / 2,
      H = y + h / 2,
      Z = z + d / 2;
    x -= w / 2;
    y -= h / 2;
    z -= d / 2;
    quad(m, col, [x, y, z], [x, y, Z], [x, H, Z], [x, H, z], d, h);
    quad(m, col, [X, y, z], [X, H, z], [X, H, Z], [X, y, Z], h, d);
    quad(m, col, [x, y, z], [X, y, z], [X, y, Z], [x, y, Z], w, d);
    quad(m, col, [x, H, z], [x, H, Z], [X, H, Z], [X, H, z], d, w);
    quad(m, col, [x, y, z], [x, H, z], [X, H, z], [X, y, z], h, w);
    quad(m, col, [x, y, Z], [X, y, Z], [X, H, Z], [x, H, Z], w, h);
  }
  return { flat, wood, stone, bar, quad, clothPanel, box, finish };
}

// Local coordinates of each boat are relative to its waterline. Positive Z is aft.
export function port(
  scene,
  materials,
  cargo,
  wave = (x, z, t) => 0.045 * Math.sin(x + t) + 0.034 * Math.cos(z * 0.8 - t * 0.9),
  region,
) {
  const P = (...p) => new T.Vector3(...p),
    Y = P(0, 1, 0),
    { sin, cos, PI, abs } = Math;
  let seed = 31217;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const { flat, wood, stone, bar, quad, clothPanel, box, finish } = batchKit(scene, materials);
  const iron = 0x393637,
    tar = 0x302322,
    hemp = 0x816040,
    brass = 0xd2a15c,
    oak = 0xc99e79;
  const rope = (a, b, r = 0.013, col = tar) => bar(a, b, r, col, flat, 4);
  const pole = (x, z, h = 0.63) => {
    bar([x, -2, z], [x, h, z], 0.139, 0xa8896b, wood, 10);
    for (const k of [-0.83, h - 0.095])
      bar([x, k - 0.048, z], [x, k + 0.048, z], 0.146, iron, flat, 10);
    for (let j = 0; j < 4; j++)
      bar([x, h - 0.34 + j * 0.042, z], [x, h - 0.3 + j * 0.042, z], 0.154, hemp, flat, 12);
  };
  const { barrel: cask, crate, bucket } = cargo;
  if (!region) {
    for (const [y, h, col] of [
      [-0.45, 0.9, 0xdfd6bd],
      [-1.02, 0.24, 0x897f6b],
      [-1.68, 1.08, 0x62634b],
    ]) {
      box(4.78, y - 0.01, 5, 0.48, h, 32, col, stone);
      box(10.2, y, -11.22, 10.4, h, 0.49, col, stone);
    }
    for (let j = 0; j < 38; j++) {
      const x = j < 29 ? 4.82 : 5.56 + (j - 29) * 1.115,
        z = j < 29 ? -10.45 + j * 1.115 : -11.12;
      const curb = rand(),
        tint = rand();
      if (j < 29 && Math.abs(z - 17.95) < 1.6) continue;
      box(
        x,
        0.025 + curb * 0.014,
        z,
        j < 29 ? 0.52 : 1.1,
        0.16,
        j < 29 ? 1.1 : 0.52,
        tint > 0.5 ? 0xece7da : 0xd1c2aa,
        stone,
      );
    }
    for (const z of [5.8, -5.2]) {
      for (const x of [5.44, 7.82, 10.22]) {
        for (const dz of [-1.22, 1.22]) pole(x, z + dz, 0.52 + 0.2 * rand());
        box(x, -0.33, z, 0.25, 0.22, 2.7);
      }
      for (const dz of [-0.91, 0, 0.91]) box(7.81, -0.213, z + dz, 5.62, 0.21, 0.19);
      for (let j = 0; j < 24; j++) {
        const x = 5.13 + j * 0.231;
        box(
          x,
          -0.062 + rand() * 0.01,
          z,
          0.221,
          0.13,
          2.13 + rand() * 0.05,
          rand() > 0.45 ? 0xdbc4a5 : 0xb09784,
        );
        for (const dz of [-0.91, 0.91]) bar([x, 0.005, z + dz], [x, 0.014, z + dz], 0.016, iron);
      }
    }
    for (let j = 0; j < 6; j++)
      box(5.24 + 0.402 * j, -0.09 - j * 0.19, 0.42, 0.42, 0.21, 2.14, 0xad9f85, stone);
    for (const z of [-9, -2, 2, 9, 14]) pole(5.17, z, 0.48);
    // Dockside staves, iron hoops, braced crates and coiled hawsers.
    bucket(6.04, 6.24);
    bucket(3.24, -7.13);
    for (const [x, z, h] of [
      [4.19, 6.2, 1.04],
      [3.58, 6.37, 0.86],
      [4.01, 6.91, 0.81],
      [6.03, -5.74, 0.98],
      [6.66, -5.8, 0.94],
      [7.38, -5.76, 0.89],
      [4.03, -7.29, 0.92],
      [4.25, -6.6, 1.06],
      [7.13, 5.19, 0.86],
    ])
      cask(x, z, h);
    for (const data of [
      [4.1, 8.18, 0.92],
      [4.1, 8.18, 0.66, 0.92 * 0.52],
      [3.13, 8.17, 0.88],
      [4.07, 4.17, 0.71],
      [6.21, 5.18, 0.78],
      [4.15, -2.13, 0.97],
      [4.1, -2, 0.68, 0.97 * 0.52],
      [4.04, -2.95, 0.92],
      [3.16, -2.24, 0.84],
      [4.21, -8.15, 1.02],
      [8.71, -5.25, 0.99],
      [9.61, -5.14, 0.62],
    ])
      crate(...data);
  }
  function coil(x, z) {
    const pos = (t) => [
      x + (0.34 - t * 0.0044) * cos(t),
      0.034 + 0.004 * sin(t * 1.3),
      z + (0.34 - t * 0.0044) * sin(t),
    ];
    for (let i = 0; i < 144; i++) rope(pos(i * 0.31), pos((i + 1) * 0.31), 0.018, 0xb58d57);
  }
  if (!region) {
    coil(6.22, 6.28);
    coil(4.13, 1.79);
    coil(4.03, -5.76);
    // Loading crane with banded post, diagonal compression brace, drum and double purchase.
    const x = 7.82,
      z = 6.7;
    box(x, 1.96, z, 0.34, 3.92, 0.34);
    for (const y of [0.18, 1.29, 3.18, 3.76]) {
      for (const k of [-1, 1])
        bar([x - 0.175, y, z + 0.091 * k], [x - 0.209, y, z + 0.091 * k], 0.034, iron);
    }
    for (let j = 0; j < 9; j++) {
      const p = z - 0.61 + 0.039 * j;
      bar([x, 1.18, p], [x, 1.18, p + 0.033], 0.176, j % 2 ? 0xbc9663 : 0x987655, flat, 16);
    }
    for (const h of [0.16, 1.27, 3.16, 3.76]) box(x, h, z, 0.36, 0.135, 0.36, iron, flat);
    bar([x, 3.46, z], [10.35, 4.07, z], 0.169, oak, wood, 4);
    bar([x, 1.22, z], [9.93, 3.93, z], 0.125, oak, wood, 4);
    for (const k of [-1, 1]) bar([x, 0.06, z + k * 0.88], [x, 1.29, z], 0.115, oak, wood, 4);
    bar([x, 1.18, z - 0.63], [x, 1.18, z + 0.63], 0.153, hemp, flat, 12);
    for (const h of [z - 0.63, z - 0.26, z + 0.63])
      bar([x, 1.18, h - 0.05], [x, 1.18, h + 0.05], 0.295, oak, wood, 14);
    bar([x, 1.18, z - 0.71], [x + 0.31, 1.44, z - 0.71], 0.035, iron);
    bar([x + 0.31, 1.44, z - 0.71], [x + 0.31, 1.44, z - 0.94], 0.036, iron);
    for (const X of [x, 10.12]) bar([X, 4.02, z - 0.1], [X, 4.02, z + 0.1], 0.17, iron, flat, 12);
    rope([x - 0.16, 1.18, z - 0.31], [x - 0.16, 4.11, z], 0.028, hemp);
    rope([x - 0.16, 4.11, z], [10.12, 4.17, z], 0.028, hemp);
    for (const X of [10.02, 10.22]) rope([X, 4.1, z], [10.12, 2.1, z], 0.025, hemp);
    bar([10.12, 1.85, z], [10.12, 2.18, z], 0.112, oak, wood);
    for (const dx of [-0.39, 0.39])
      for (const dz of [-0.39, 0.39])
        rope([10.12, 1.9, z], [10.12 + dx, 0.84, z + dz], 0.023, hemp);
    box(10.12, 0.425, z, 0.8, 0.85, 0.8);
    for (const dx of [-0.39, 0.39]) box(10.12 + dx, 0.425, z, 0.062, 0.87, 0.83, 0x966c47);
    finish('Masonry, berths and hoist');
    // Goods awaiting shipment sit beyond the porter's turn at z=12.89.
    const savedSeed = seed;
    for (const [y, h, col] of [
      [-0.45, 0.9, 0xdfd6bd],
      [-1.02, 0.24, 0x897f6b],
      [-1.68, 1.08, 0x62634b],
    ]) {
      box(4.78, y, 27.5, 0.48, h, 13, col, stone);
      box(-10, y, 33.84, 30, h, 0.42, col, stone);
    }
    for (let i = 0; i < 12; i++)
      box(4.82, 0.03, 21.55 + i * 1.08, 0.52, 0.16, 1.07, 0xd5c5ae, stone);
    for (const z of [22.4, 26.2, 30.8]) pole(5.17, z, 0.57);
    for (const [x, z, w] of [
      [-2.94, 14.7, 1.11],
      [-4.08, 14.68, 1.03],
      [-3.69, 15.71, 1.1],
      [2.92, 15.53, 1.17],
      [4.05, 15.52, 0.99],
      [4, 14.53, 0.99],
    ]) {
      crate(x, z, w);
      if (x < 0 || x === 2.92) crate(x, z, w * 0.87, w * 0.52);
    }
    for (const [x, z, h] of [
      [-2.76, 13.78, 0.98],
      [-3.57, 13.81, 0.93],
      [-2.64, 15.77, 1.04],
      [3.86, 13.56, 0.88],
      [2.78, 14.42, 1.05],
    ])
      cask(x, z, h);
    coil(2.79, 13.61);
    coil(-3.54, 12.89);
    seed = savedSeed;
    finish('Quay stores');
  }
  const tools = {
    clothPanel,
    box,
    bar,
    quad,
    pole,
    rope,
    coil,
    crate,
    wood,
    flat,
    stone,
    oak,
    hemp,
    iron,
    tar,
    brass,
    rand,
  };
  if (!region) {
    const savedSeed = seed;
    wharf(tools);
    finish('Freight pier');
    seed = savedSeed;
  }
  const boats = [];
  function vessel(x, z, L, W, angle, big, canvas, moored = false, outfit) {
    let addCanvas;
    const N = canvas ? 22 : big ? 32 : 18,
      rows = canvas ? 10 : big ? 16 : 6;
    const width = (t) =>
      W *
      (0.008 + 0.992 * Math.pow(Math.sin(PI * Math.min(0.5, t) * 0.999), 0.69)) *
      (1 - 0.37 * Math.pow(t, 6));
    const rim = (t) =>
      big
        ? (canvas ? 1.49 : 1.84) + 0.72 * (2 * t - 1) ** 4 + 0.29 * t
        : 0.42 + 0.23 * (2 * t - 1) ** 4;
    const point = (t, v, k, extra = 0) => [
      k * (width(t) * (0.29 + 0.71 * Math.sin(v * 1.83)) + extra),
      rim(t) * v - (big ? 1.19 : 0.46) * (1 - v),
      L * (t - 0.5) * (1 - (1 - v) ** 3 * 0.23),
    ];
    for (const k of [-1, 1])
      for (let j = 0; j < N; j++) {
        const t = j / N,
          u = (j + 1) / N;
        for (let i = 0; i < rows; i++) {
          const v = i / rows,
            w = (i + 1) / rows;
          const col =
            i < rows * 0.39
              ? 0x604134
              : big && i >= rows - 3
                ? 0x674434
                : rand() > 0.48
                  ? 0xc69566
                  : 0xb58159;
          quad(
            wood,
            col,
            point(t, v, k),
            point(u, v, k),
            point(u, w, k),
            point(t, w, k),
            L / N,
            (rim(t) + 1) / rows,
          );
          // Thin caulking follows the actual plank edges, including the
          // curved stems. Leave submerged planks out of the extra pass.
          if (v > (big ? 0.42 : 0.5)) {
            const gap = big ? 0.005 : 0.012;
            quad(
              flat,
              tar,
              point(t, v, k, 0.004),
              point(u, v, k, 0.004),
              point(u, v + gap, k, 0.004),
              point(t, v + gap, k, 0.004),
            );
          }
          if (j === 0 && k === 1)
            quad(
              wood,
              col,
              point(t, v, -1),
              point(t, v, 1),
              point(t, w, 1),
              point(t, w, -1),
              0.04,
              0.19,
            );
          if (j === N - 1 && k === 1)
            quad(
              wood,
              col,
              point(u, v, 1),
              point(u, v, -1),
              point(u, w, -1),
              point(u, w, 1),
              W * 1.3,
              0.19,
            );
        }
        if (k === 1) {
          const v = big ? 0.83 : 0.45;
          quad(
            wood,
            0xb88b60,
            point(t, v, -1),
            point(t, v, 1),
            point(u, v, 1),
            point(u, v, -1),
            width(t) * 2,
            L / N,
          );
        }
        for (const v of big ? [0.58, 0.63, 0.815, 0.94, 1] : [0.93, 1]) {
          const stripe = v === 0.94 || v === 0.63;
          bar(
            point(t, v, k, 0.012),
            point(u, v, k, 0.012),
            big ? (stripe ? 0.034 : 0.071) : 0.035,
            stripe ? brass : tar,
            flat,
            5,
          );
        }
        if (moored && k === -1 && Math.abs(((t + u - 1) * L) / 2) < 0.96) continue;
        if (big && t > 0.08 && u < 0.94) {
          const a = point(t, 1, k),
            b = point(u, 1, k);
          if (j % 2 === 0) bar(a, [a[0], a[1] + 0.36, a[2]], 0.044, oak, wood, 5);
          bar([a[0], a[1] + 0.36, a[2]], [b[0], b[1] + 0.36, b[2]], 0.044, oak, wood, 5);
        }
      }
    if (big) {
      // Rope-wrapped fenders hang from the rail and move with the hull.
      for (const k of [-1, 1])
        for (const i of [0.33, 0.71]) {
          const [x, y, z] = point(i, 1, k, 0.15);
          const end = y - 0.91;
          rope([x - k * 0.15, y + 0.36, z], [x, y - 0.15, z], 0.028, hemp);
          bar([x, end, z], [x, y - 0.15, z], 0.115, hemp, flat, 8, 0.115);
          for (let j = 0; j < 9; j++) {
            const h = end + j * 0.085;
            bar(
              [x, h, z],
              [x, h + 0.061, z],
              j % 4 === 0 ? 0.129 : 0.12,
              j % 4 === 0 ? tar : 0xb69872,
              flat,
              8,
            );
          }
        }
    } else {
      // Internal ribs and paired thole pins sit on the same hull curve.
      for (const k of [-1, 1]) {
        for (let j = 2; j < N; j += 2) {
          const t = j / N;
          for (const h of [0.45, 0.7])
            bar(point(t, h, k, -0.025), point(t, h + 0.25, k, -0.025), 0.037, 0x946749, wood, 5);
        }
        for (const t of [0.44, 0.61]) {
          const [x, y, z] = point(t, 1, k);
          box(x, y + 0.025, z, 0.115, 0.041, 0.22, 0xa77752);
          for (const dz of [-0.064, 0.064])
            bar([x, y + 0.032, z + dz], [x, y + 0.155, z + dz], 0.022, brass, flat, 6);
        }
      }
      // The coiled painter sits on a triangular bow platform.
      const tip = point(0, 0.88, 1),
        left = point(0.15, 0.88, -1),
        right = point(0.15, 0.88, 1);
      quad(wood, oak, left, right, tip, tip, 1, 1);
      const bow = (t) => {
        const r = 0.157 - 0.0034 * t;
        const f = 0.097 + (r * sin(t)) / L;
        return [r * cos(t), tip[1] + ((left[1] - tip[1]) * f) / 0.15 + 0.018, L * (f - 0.5)];
      };
      for (let j = 0; j < 68; j++) rope(bow(j * 0.37), bow((j + 1) * 0.37), 0.014, 0xd7b17b);
      for (let j = 1; j < 5; j++) box(0, 0.28, (j / 6 - 0.5) * L, width(j / 6) * 1.86, 0.07, 0.28);
      for (const k of [-1, 1]) {
        const x = k * W * 0.42;
        const y = 0.28 + 0.07 / 2 + 0.028;
        bar([x, y, -0.33 * L], [x, y, 1.3], 0.028, oak, wood);
        box(x, y, 1.51, 0.138, 0.045, 0.59);
        for (const dz of [-0.52, -0.46, -0.4])
          bar([x, y, dz], [x, y, dz + 0.047], 0.039, hemp, flat, 6);
      }
    }
    if (canvas) {
      coasterRig(tools, point, canvas);
    } else if (big) {
      const crimson = 0x903c25,
        green = 0x234c48;
      // Raised stern cabin and gallery.
      box(0, 2.4, 6.32, 3.48, 1.31, 2.63, 0x765141);
      for (const y of [2.06, 2.85, 3.13]) box(0, y, 6.32, 3.67, 0.096, 2.77, brass, flat);
      box(0, 3.03, 6.32, 3.63, 0.17, 2.77, green, flat);
      for (let i = -3; i <= 3; i++) {
        box(i * 0.441, 2.55, 7.656, 0.36, 0.48, 0.05, 0x392920, flat);
        box(i * 0.441, 2.55, 7.69, 0.028, 0.48, 0.028, brass, flat);
      }
      for (const k of [-1, 1]) {
        for (let i = 0; i < 5; i++)
          box(k * 1.755, 2.55, 5.39 + i * 0.46, 0.032, 0.42, 0.338, 0x392920, flat);
        for (let i = 0; i < 6; i++)
          box(k * 1.776, 2.53, 5.15 + i * 0.46, 0.065, 0.7, 0.063, brass, flat);
        for (const j of [6, 10, 14, 18, 22, 26]) {
          const fore = point((j - 0.47) / N, 0.72, k, 0.036);
          const aft = point((j + 0.47) / N, 0.72, k, 0.036);
          const corner = (q, h, d = 0) => [q[0] + k * d, q[1] + h, q[2]];
          quad(
            flat,
            tar,
            corner(fore, -0.125),
            corner(aft, -0.125),
            corner(aft, 0.125),
            corner(fore, 0.125),
          );
          for (const q of [fore, aft])
            bar(corner(q, -0.13), corner(q, 0.13), 0.023, brass, flat, 4);
          for (const h of [-0.13, 0.13])
            bar(corner(fore, h), corner(aft, h), 0.023, brass, flat, 4);
          // Propped shutters with two iron hinges.
          quad(
            wood,
            0x9d5134,
            corner(fore, 0.13),
            corner(aft, 0.13),
            corner(aft, 0.075, 0.185),
            corner(fore, 0.075, 0.185),
          );
          for (const q of [fore, aft])
            bar(corner(q, 0.13), corner(q, 0.075, 0.185), 0.017, iron, flat, 4);
        }
      }
      bar([0, 1.58, -5.73], [0, 4.08, -10.94], 0.153, oak, wood, 10, 0.073);
      for (const k of [-1, 1]) rope(point(0.21, 1, k), [0, 4.08, -10.94], 0.028);
      // Cropped flax canvas with hems and separate hanging clews.
      function yard(z, y, w, drop, reef) {
        bar([-w, y, z], [w, y, z], 0.103, oak, wood, 8, 0.09);
        const sail = (t, f) => {
          const q = t * 2 - 1,
            fold = 0.055 * sin(t * 57) + 0.026 * sin(t * 174),
            bend = sin(f * PI);
          return [
            w * q * (0.961 - 0.1 * f),
            y - 0.06 - drop * f - (0.43 - 0.24 * q * q) * f - 0.17 * sin(t * PI * 8) ** 2 * f,
            z - 0.12 + fold - 0.37 * bend * (1 - q * q),
          ];
        };
        // Sample the 27.7 fine folds at least five times each. Keep 48 dye bands.
        const nx = 144,
          ny = reef ? 2 : 8;
        for (let i = 0; i < nx; i++) {
          const t = i / nx,
            band = Math.floor(i / 3),
            u = (i + 1) / nx;
          for (let j = 0; j < ny; j++) {
            const v = j / ny,
              d = (j + 1) / ny;
            const color =
              band % 6 === 0
                ? 0xb9aa8a
                : band < 2 || band > 45 || (j === ny - 1 && ny > 2)
                  ? 0x88432c
                  : 0xd9c5a1;
            clothPanel(color, sail(t, v), sail(u, v), sail(u, d), sail(t, d));
          }
          if (i % 3 === 0) rope(sail(t, 1), sail((i + 3) / nx, 1), 0.018, hemp);
          if (reef && i % 18 === 0 && i > 0)
            rope([w * (2 * t - 1) * 0.96, y + 0.08, z - 0.11], sail(t, 1), 0.022, tar);
        }
        for (const k of [-1, 1]) {
          rope([k * w, y, z], [0, y + 1.67, z], 0.019);
          rope([k * w, y, z], [k * 1.74, 2.48, z + 3.2], 0.019);
          rope(sail((k + 1) / 2, 1), [k * 1.74, 2.48, z + 1.87], 0.016);
        }
      }
      // Batch the purchased lower sail separately, with the same stitched cloth and rigging.
      if (outfit) addCanvas = () => yard(1.46, 7.35, 3.52, 2.7, false);
      for (const [Z, H, span] of [
        [-3.29, 11.94, 3.57],
        [1.56, 14.28, 4.14],
      ]) {
        bar([0, 1.36, Z], [0, H, Z], 0.225, oak, wood, 12, 0.065);
        const top = H * 0.664;
        bar([0, top - 0.15, Z], [0, top, Z], 0.37, tar, flat, 12, 0.68);
        for (const k of [-1, 1]) {
          for (let j = 0; j < 5; j++) {
            const z = Z - 0.63 + j * 0.4;
            const a = [k * 2.04, 2.11, z];
            rope(a, [k * 0.36, top, Z], 0.027);
            bar([k * 2.04, 2.06, z], [k * 2.04, 2.27, z], 0.074, tar);
          }
          for (let i = 1; i <= 22; i++) {
            const t = i / 23,
              x = k * (2.04 - t * 1.68),
              y = 2.11 + (top - 2.11) * t;
            rope([x, y, Z - 0.63 * (1 - t)], [x, y, Z + 0.97 * (1 - t)], 0.012);
          }
          rope([k * 2.12, 2.33, Z + 1.99], [0, H - 0.62, Z], 0.024);
        }
        for (const h of [top - 0.5, top + 0.47, H - 0.46])
          bar([0, h, Z], [0, h + 0.13, Z], h < H - 0.5 ? 0.162 : 0.102, iron);
        yard(Z - 0.08, top - 0.88, span, 0.31, true);
        yard(Z - 0.08, H - 2.6, span * 0.74, Z > 0 ? 1.8 : 0.38, Z < 0);
        for (let i = 0; i < 12; i++) {
          const f = (t, r) => [
            sin(t * 8) * 0.16,
            H - 0.12 - 0.26 * t - 0.59 * r * (1 - t),
            Z + t * 2.65,
          ];
          quad(
            flat,
            Z > 0 ? crimson : green,
            f(i / 12, 0),
            f(i / 12, 1),
            f((i + 1) / 12, 1),
            f((i + 1) / 12, 0),
          );
        }
      }
      rope([0, 4.08, -10.94], [0, 11.66, -3.29], 0.034);
      rope([0, 11.66, -3.29], [0, 14.04, 1.56], 0.025);
      rope([0, 7.9, -3.29], [0, 13.74, 1.56], 0.026);
      rope([0, 14.04, 1.56], [0, 3.03, 7.32], 0.03);
      for (const z of [-1.2, 3.8, 4.53]) {
        box(-0.77, 1.93, z, 0.64, 0.65, 0.62);
        box(0.57, 1.93, z, 0.66, 0.65, 0.62);
      }
    }
    const boat = finish(canvas ? 'Lugger' : big ? 'Coastal merchant' : 'Tender');
    // Seal the opening after the floorboards draw, before the sea (order 90).
    // Each mask shares its boat's heave, pitch, roll and exact rim vertices.
    if (!big) {
      const lid = [];
      for (let j = 0; j < N; j++) {
        const a = j / N,
          b = (j + 1) / N;
        lid.push(
          ...point(a, 1, -1),
          ...point(a, 1, 1),
          ...point(b, 1, 1),
          ...point(a, 1, -1),
          ...point(b, 1, 1),
          ...point(b, 1, -1),
        );
      }
      const seal = new T.Mesh(
        new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(lid, 3)),
        new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide }),
      );
      seal.renderOrder = 80;
      seal.name = 'Dry bilge';
      boat.add(seal);
    }
    if (addCanvas) {
      addCanvas();
      const canvas = finish('Deep pier lower sail');
      boat.add(canvas);
      canvas.visible = false;
      outfit.fitSail = () => {
        canvas.visible = true;
      };
    }
    boat.position.set(x, -1.2, z);
    boat.rotation.order = 'YXZ';
    boat.rotation.y = angle;
    if (!moored) boats.push({ boat, x, z, L, W, angle });
    return boat;
  }
  if (region) {
    // Only the long, narrow boards at walking height in ground.js receive wear.
    // Keep the vessel and cargo random sequence independent of deck detail.
    let wearSeed = 573;
    const wear = () => (wearSeed = (Math.imul(wearSeed, 1664525) + 1013904223) >>> 0) / 4294967296;
    function quayBox(x, y, z, w, h, d, col, m = wood) {
      if (m !== wood || w !== 0.241 || y + h / 2 !== 0 || d < 2)
        return box(x, y, z, w, h, d, col, m);

      const timber = new T.Color(col).lerp(new T.Color(0xd3c9ae), 0.08 + wear() ** 2 * 0.51);
      box(x, y, z, w, h, d, timber, m);
      // Tapered end splits and pale scrapes share the existing iron/rope batch.
      for (let j = 0; j < 7; j++) {
        const end = wear() < 0.5 ? -1 : 1,
          split = j < 2,
          length = 0.065 + wear() ** 2 * 0.69,
          start = z + end * (d / 2 - (split ? 0 : wear() * (d - length))),
          across = x + (wear() - 0.5) * (w - 0.045),
          width = end * (0.003 + wear() * 0.006),
          a = [across - width, 0.002, start],
          b = [across + width, 0.002, start],
          tip = [across + (wear() - 0.5) * 0.03, 0.002, start - end * length];
        quad(flat, split ? 0x503b2d : wear() < 0.55 ? 0x775c45 : 0xcbb394, a, b, tip, tip);
      }
    }
    region({ ...tools, box: quayBox, finish, vessel, cask, bucket });
    return moveBoats;
  }
  const merchant = vessel(13.31, 1.23, 15.3, 2.28, 0, true);
  vessel(7.72, 10.64, 4.95, 0.98, 0.18, false);
  vessel(7.73, -8.64, 4.21, 0.77, -1.27, false);
  const terrainSeed = seed;
  const coaster = vessel(22.1, 17.95, 10.4, 1.6, 0, true, 0xd8b78b);
  const outbound = vessel(27, 49, 10.4, 1.6, 3.24, true, 0x9d462c);
  outbound.scale.setScalar(0.79);
  seed = terrainSeed;
  const roof = (materials.roof || stone).clone();
  roof.vertexColors = true;
  roof.side = T.DoubleSide;
  const forest = grove({ quad, bar, box, finish, flat, wood, stone, roof });
  // The uplands have separate ridges to keep depth in the low fog.
  for (let band = 0; band < 3; band++) {
    const height = (z, t) =>
      Math.pow(Math.max(0, Math.sin(t * PI)), 1.21) *
      (6 +
        4.5 * band +
        2.7 * sin(z * 0.18 + band) +
        2.2 * cos(z * 0.067 + band) +
        1.36 * sin(z * 0.63 + t * 11) +
        0.59 * cos(z * 1.11 + t * 19));
    const terrain = (z, t) => [
      48 + band * 16 + 9 * cos(z * 0.07 + band) + 2.8 * sin(z * 0.22) + t * 29,
      -2.1 + height(z, t),
      z,
    ];
    if (band === 0) forest.bank(terrain, -10, 150, 0.68, forest.ridge);
    for (let j = -42; j < 65; j++) {
      const z = j * 1.42,
        u = z + 1.42;
      for (let i = 0; i < 11; i++) {
        const t = i / 11,
          f = (i + 1) / 11;
        quad(
          forest.rock,
          i < 2 ? 0x786d62 : band === 0 ? 0x55593b : 0x414f45,
          terrain(z, t),
          terrain(u, t),
          terrain(u, f),
          terrain(z, f),
          1.42,
          2.65,
        );
      }
      for (let j = 0; j < (band === 0 ? 5 : 2); j++) {
        const [x, y, d] = terrain(z + rand() * 1.42, 0.21 + rand() * 0.48),
          h = 2.91 + rand() * 5.22;
        forest.ridge(x, y, d, h);
      }
    }
  }
  forest.fortress(forest.ridge);
  // The quay has sheltered shallows on either side of the berths.
  for (const [x, z, r] of [
    [5.14, 15.4, 0.65],
    [5.35, 16, 0.46],
    [5.1, 16.5, 0.77],
    [5.37, 17.8, 0.48],
    [5.25, 20.6, 1.23],
    [5.79, 20.7, 0.62],
    [5.11, 21.5, 0.7],
    [5.12, 26, 0.87],
    [5.55, 26.4, 0.44],
    [5.46, -3.13, 0.52],
    [5.12, -3.35, 0.45],
  ])
    forest.rubble([x, -1.28, z], r, PI * 0.5 + sin(z) * 0.33);
  finish('Coastal uplands', false);
  // Each warping line stretches from the moving gunwale to a fixed post.
  const lineGeometry = new T.CylinderGeometry(0.026, 0.026, 1, 7);
  const ties = [-1, 1].map((k) => {
    const line = new T.Mesh(lineGeometry, new T.MeshStandardMaterial({ color: hemp }));
    scene.add(line);
    const t = k < 0 ? 0.154 : 0.882;
    return {
      ship: merchant,
      line,
      pier: P(10.22, 0.29, k < 0 ? -3.98 : 7.02),
      gunwale: P(
        -2.28 *
          (0.008 + 0.992 * Math.pow(sin(PI * Math.min(0.5, t) * 0.999), 0.69)) *
          (1 - 0.37 * t ** 6) *
          0.977,
        1.84 + 0.72 * (2 * t - 1) ** 4 + 0.29 * t,
        15.3 * (t - 0.5),
      ),
    };
  });
  for (const k of [-1, 1]) {
    const line = new T.Mesh(lineGeometry, ties[0].line.material);
    scene.add(line);
    const t = 0.5 + k * 0.285;
    ties.push({
      ship: coaster,
      line,
      pier: P(19.99, 0.34, 17.95 + k * 3.38),
      gunwale: P(
        -1.6 *
          (0.008 + 0.992 * Math.pow(sin(PI * Math.min(0.5, t) * 0.999), 0.69)) *
          (1 - 0.37 * t ** 6) *
          0.967,
        1.49 + 0.72 * (2 * t - 1) ** 4 + 0.29 * t,
        10.4 * (t - 0.5),
      ),
    });
  }
  const a = P(),
    b = P();
  function update(t) {
    forest.update(t);
    moveBoats(t);
    tiesUpdate();
  }
  function moveBoats(t) {
    for (const { boat, x, z, L, W, angle } of boats) {
      const fx = sin(angle) * L * 0.36,
        fz = cos(angle) * L * 0.36,
        sx = cos(angle) * W,
        sz = -sin(angle) * W;
      const bow = wave(x - fx, z - fz, t),
        aft = wave(x + fx, z + fz, t),
        left = wave(x - sx, z - sz, t),
        right = wave(x + sx, z + sz, t);
      boat.position.y = -1.2 + (bow + aft + left + right + 2 * wave(x, z, t)) / 6;
      boat.rotation.x = Math.atan2(bow - aft, 0.72 * L);
      boat.rotation.z = Math.atan2(right - left, 2 * W);
    }
  }
  function tiesUpdate() {
    merchant.updateMatrixWorld();
    coaster.updateMatrixWorld();
    for (const { ship, line, pier, gunwale } of ties) {
      a.copy(gunwale).applyMatrix4(ship.matrixWorld);
      line.position.lerpVectors(pier, a, 0.5);
      b.subVectors(a, pier);
      line.scale.y = b.length();
      line.quaternion.setFromUnitVectors(Y, b.normalize());
    }
  }
  update(0);
  return update;
}
