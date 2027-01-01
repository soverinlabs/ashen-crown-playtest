import { shelter, shelters } from './marketRoofs.js';
import { tradeProps } from './tradeProps.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Local x runs out from the wall. Vendor space runs from x=.27 to 1.22.
export function market(scene, materials, cargo, locations) {
  const { sin, cos, PI } = Math,
    tau = PI * 2;
  let seed = 77413;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const V = (...a) => new T.Vector3(...a),
    color = (c) => new T.Color(c);
  const displays = [],
    wood = [],
    items = [],
    wind = [],
    fabric = [],
    shade = [];
  const timber = materials.wood.clone();
  timber.vertexColors = true;
  const goods = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.74,
    side: T.DoubleSide,
  });
  const texels = new Uint8Array(128 * 128 * 4);
  for (let i = 0; i < 128 * 128; i++) {
    const u = i % 128,
      v = i >> 7;
    const k =
      122 + (u % 2) * 33 + (v % 2) * 28 + 39 * rand() + 12 * sin(0.2454 * u) + 8 * cos(v * 0.3436);
    texels.set([k, k, k, 255], 4 * i);
  }
  const weave = new T.DataTexture(texels, 128, 128);
  weave.magFilter = T.LinearFilter;
  weave.anisotropy = 4;
  weave.generateMipmaps = true;
  weave.minFilter = T.LinearMipmapLinearFilter;
  weave.wrapS = weave.wrapT = T.RepeatWrapping;
  weave.needsUpdate = true;
  const cloth = new T.MeshStandardMaterial({
    map: weave,
    bumpMap: weave,
    bumpScale: 0.0008,
    vertexColors: true,
    roughness: 0.94,
    side: T.DoubleSide,
  });
  let origin = 0,
    side = 1,
    center = 0;
  function place(g, x, y, z, c, bucket = items) {
    if (side < 0) g.rotateY(PI);
    g.translate(origin + side * (x - 4.93), y, center + side * z);
    const p = g.attributes.position,
      a = [],
      tint = color(c).multiplyScalar(0.84 + 0.24 * rand());
    for (let i = 0; i < p.count; i++) {
      let k = 0.65 + 0.35 * Math.min(1, p.getY(i) * 2.5) + 0.035 * rand();
      a.push(tint.r * k, tint.g * k, tint.b * k);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(a, 3));
    bucket.push(g);
  }
  function board(x, y, z, w, h, d, c = 0xc1956b) {
    const g = new T.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    for (let i = 0; i < 24; i++) {
      const j = i >> 3;
      uv.setXY(i, uv.getX(i) * (j ? w : d) + x * 0.3, uv.getY(i) * (j === 1 ? d : h) + y * 0.44);
    }
    place(g, x, y, z, c, wood);
  }
  function bar(a, b, r, c = 0x805131, n = 7) {
    const q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    const m = a.clone().lerp(b, 0.5);
    place(new T.CylinderGeometry(r, r, a.distanceTo(b), n).applyQuaternion(q), m.x, m.y, m.z, c);
  }
  function ellipse(x, y, z, w, h, d, c, tilt = 0) {
    const g = new T.SphereGeometry(1, w > 0.036 ? 12 : 7, w > 0.036 ? 8 : 4)
      .scale(w, h, d)
      .rotateZ(tilt);
    place(g, x, y, z, c);
  }
  function pot(x, y, z, points, c, n = 15) {
    const g = new T.LatheGeometry(
      points.map(([r, h]) => new T.Vector2(r, h)),
      n,
    );
    place(g, x, y, z, c);
  }
  function band(x, y, z, r, t, c) {
    place(new T.TorusGeometry(r, t, 4, 16).rotateX(PI / 2), x, y, z, c);
  }
  function contact(x, y, z, r, d, opacity) {
    const g = new T.PlaneGeometry(r * 2, d * 2, 8, 8).rotateX(-PI / 2);
    const p = g.attributes.position,
      colors = [];
    for (let i = 0; i < p.count; i++) {
      const a = Math.max(0, 1 - Math.pow(Math.hypot(p.getX(i) / r, p.getZ(i) / d), 2));
      colors.push(0.024, 0.012, 0.007, opacity * a * a);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
    g.translate(origin + side * (x - 4.93), y + 0.004, center + side * z);
    shade.push(g);
  }
  function cask(x, z, h) {
    contact(x, 0, z, h * 0.47, h * 0.47, 0.8);
    cargo.barrel(origin + side * (x - 4.93), center + side * z, h);
  }
  function herbs(x, z) {
    contact(x, 0, z, 0.42, 0.42, 0.8);
    pot(
      x,
      0,
      z,
      [
        [0.15, 0],
        [0.226, 0.15],
        [0.222, 0.27],
        [0.17, 0.33],
        [0.185, 0.38],
        [0.15, 0.38],
        [0.15, 0.3],
        [0, 0.3],
      ],
      0x9e5237,
    );
    band(x, 0.31, z, 0.19, 0.009, 0xc48357);
    for (let i = 0; i < 19; i++) {
      const a = (tau * i) / 19,
        r = 0.13 + rand() * 0.2,
        h = 0.48 + rand() * 0.39;
      const stem = V(x, 0.32, z),
        tip = V(x + r * sin(a), h, z + r * cos(a));
      bar(stem, tip, 0.004, 0x56632b, 4);
      for (let j = 1; j <= 4; j++) {
        const p = stem.clone().lerp(tip, j / 4);
        place(
          new T.SphereGeometry(1, 5, 3)
            .scale(0.033, 0.077, 0.009)
            .rotateX(j % 2 ? 0.88 : -0.86)
            .rotateY(a),
          p.x,
          p.y,
          p.z,
          [0x566d2b, 0x718339, 0x38542a][i % 3],
        );
      }
      if (i % 4 === 0) ellipse(tip.x, h, tip.z, 0.026, 0.046, 0.026, 0xb87599);
    }
  }
  function table(w) {
    contact(1.6, 0, 0, 0.93, w * 0.77, 0.7);
    for (const z of [-0.35, 0.35]) contact(1.65, 0, w * z, 0.74, 0.98, 0.62);
    for (const j of [-1, 1]) {
      for (const x of [1.32, 1.95]) board(x, 0.4, j * (w / 2 - 0.09), 0.088, 0.8, 0.095);
      board(1.63, 0.75, j * (w / 2 - 0.09), 0.83, 0.13, 0.1);
      board(1.63 + j * 0.32, 0.62, 0, 0.048, 0.14, w - 0.08);
    }
    // The centre is the resident's actual workbench, scaled to their arms.
    // Stock stays on the two fixed wings, out of reach of moving props.
    const wing = w / 2 - 0.51;
    for (const sign of [-1, 1]) {
      const z = sign * (0.51 + wing / 2);
      for (let i = 0; i < 5; i++) board(1.32 + i * 0.16, 0.846, z, 0.155, 0.068, wing);
      board(1.63, 0.75, sign * 0.56, 0.83, 0.13, 0.1);
      board(1.63, 0.365, sign * 0.56, 0.093, 0.73, 0.096);
    }
    board(1.97, 0.804, 0, 0.113, 0.152, 1.02);
    // Frame a recess for the narrower bench and its legs. The bench depth
    // differs for the bread paddle, so keep the rear rail below the stocks.
    for (const sign of [-1, 1]) board(1.58, 0.75, 0.474 * sign, 0.667, 0.115, 0.072, 0x86512b);
    board(1.85, 0.74, 0, 0.127, 0.111, 0.876, 0x86512b);
  }
  function drape(x, y, z, w, h, base, border, along = false) {
    const n = 60,
      m = 19,
      g = new T.PlaneGeometry(1, 1, n, m),
      p = g.attributes.position,
      a = [];
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          v = j / m,
          k = j * (n + 1) + i;
        const fold =
          0.031 * sin(u * 41 + v * 1.31) +
          0.017 * sin(u * 84 - v * 1.4) +
          0.012 * cos(16 * u + v * 4);
        const drop =
          h * v * (1 + 0.049 * sin(7 * u + z) + 0.024 * sin(34 * u)) + sin(PI * u) * 0.047;
        const px = x + (along ? w * (u - 0.5) : 0.055 * v + fold * (v + 0.14));
        const pz = z + (along ? fold * v : w * (u - 0.5));
        p.setXYZ(
          k,
          origin + side * (px - 4.93),
          y - drop - (along ? 0.36 * sin(PI * u) + 0.72 * u : 0),
          center + side * pz,
        );
        g.attributes.uv.setXY(k, u * w * 1.3, v * h * 1.3);
        const gold = Math.abs((i % 6) - 3) + Math.abs(j - 14) === 2;
        const trim = i === 2 || i === 58 || j === 18 || j === 10 || j === 16 || j === 2;
        const rgb = color(gold ? 0xe7b465 : trim ? border : j === 19 || j === 12 ? 0x392523 : base);
        rgb.multiplyScalar((0.8 + fold * 4 + 0.13 * rand()) * (0.6 + 0.46 * v));
        a.push(rgb.r, rgb.g, rgb.b);
      }
    g.setAttribute('color', new T.Float32BufferAttribute(a, 3));
    g.computeVertexNormals();
    fabric.push(g);
  }
  function sack(x, z, h, r, c) {
    const shape = [
      [0.7, 0],
      [1, 0.08],
      [1.02, 0.36],
      [0.93, 0.65],
      [0.68, 0.78],
      [0.22, 0.86],
      [0.45, 1],
      [0, 0.96],
    ];
    const g = new T.LatheGeometry(
      shape.map(([R, Y]) => new T.Vector2(R * r, Y * h)),
      24,
    );
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = i % shape.length,
        v = (tau * Math.floor(i / shape.length)) / 24;
      const k = 1 + (0.052 + 0.026 * u) * sin(v * 7 + u * 0.32) + 0.046 * cos(4 * v + u);
      p.setXYZ(
        i,
        k * p.getX(i) + 0.04 * sin(u * 0.4),
        p.getY(i) * (1 + 0.027 * sin(4 * v)),
        p.getZ(i) * k,
      );
    }
    g.computeVertexNormals();
    place(g, x, 0, z, c, fabric);
    band(x + 0.031, 0.86 * h, z, r * 0.258, 0.012, 0x653d23);
    contact(x, 0, z, r * 1.7, r * 1.7, 0.81);
  }
  function bundle(z, top, garlic) {
    const end = top - 0.52 - rand() * 0.29;
    bar(V(2.01, top, z), V(2.01, end, z), 0.01, 0x806239, 5);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4,
        off = 0.068 + 0.042 * rand(),
        x = 2.01 + off * cos(a),
        Z = z + off * sin(a);
      const leaf = new T.SphereGeometry(1, 5, 3)
        .scale(0.039, 0.192, 0.018)
        .rotateZ(0.36 + 0.35 * rand())
        .rotateY(a);
      place(leaf, x, end + 0.09 + 0.13 * rand(), Z, [0x3e5025, 0x657337, 0x9b9346][i % 3]);
      if (garlic)
        ellipse(
          2.01 + 0.042 * cos(a),
          end + 0.024 * i - 0.13,
          z + 0.044 * sin(a),
          0.049,
          0.053,
          0.05,
          [0xeac590, 0xd6c092, 0xc89673][i % 3],
        );
    }
    band(2.01, end + 0.26, z, 0.064, 0.012, 0x825d39);
  }
  function canopy(w, h, c, alt, style, produce = true) {
    for (const sign of [-1, 1]) {
      drape(1.095, h + 0.046, (sign * (w + 0.14)) / 2, 2.03, 0.31, c, alt, true);
      const z = sign * (w * 0.5 - 0.32);
      if (!produce) continue;
      bundle(z, h - 0.72, style !== 2);
      if (style !== 0) bundle(z - sign * 0.28, h - 0.72, false);
    }
    const low = h - 0.72;
    for (const z of [-w / 2, w / 2]) {
      board(0.09, h / 2, z, 0.08, h, 0.08);
      board(2.01, (low + 0.16) / 2, z, 0.075, low + 0.16, 0.075);
      bar(V(0.09, h, z), V(2.01, low, z), 0.027);
      bar(V(2.01, low - 0.57, z), V(1.5, low + 0.18, z), 0.038);
      for (let j = 0; j < 5; j++) band(2.01, low - 0.05 + j * 0.018, z, 0.055, 0.009, 0xaf9163);
    }
    bar(V(2.01, low, -w / 2 - 0.11), V(2.01, low, w / 2 + 0.11), 0.038);
    const n = 108,
      m = 28,
      arr = [],
      uv = [],
      colors = [],
      idx = [],
      sway = [];
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          v = Math.min(1, j / 16),
          f = Math.max(0, (j - 16) / 12);
        const fold = sin(u * tau * 9 + 0.6 * v),
          scallop = Math.abs(sin(PI * u * (style === 1 ? 6 : 9)));
        const x = 0.08 + 2.03 * v + f * (0.02 + 0.048 * fold);
        const y =
          h +
          0.046 -
          0.72 * v -
          0.36 * sin(PI * v) -
          sin(u * PI) * (0.16 - 0.145 * v) +
          (0.038 * fold + 0.019 * sin(15 * PI * u - v)) * sin(PI * v) -
          f * (0.26 + 0.116 * scallop);
        const z = (w + 0.14) * (u - 0.5);
        arr.push(origin + side * (x - 4.93), y, center + side * z);
        uv.push(x * 1.4 + f * 0.5, z * 1.4);
        sway.push(f, u);
        const stripe =
          style === 0 ? Math.floor(i / 12) % 2 : style === 1 ? i % 18 < 2 : i < 6 || i > 102;
        const motif =
          j === 26 ||
          j === 18 ||
          i === 1 ||
          i === 107 ||
          Math.abs((i % 6) - 3) + Math.abs(j - 22) === 3;
        const co = color(
          motif ? 0xffd093 : j === 28 || j === 17 ? 0x592d24 : stripe ? alt : c,
        ).multiplyScalar(0.91 + 0.21 * fold - 0.18 * f + 0.06 * rand());
        colors.push(co.r, co.g, co.b);
        const k = j * (n + 1) + i;
        if (i && j) idx.push(k - n - 2, k - 1, k, k - n - 2, k, k - n - 1);
      }
    const g = new T.BufferGeometry();
    for (const [key, buf, size] of [
      ['position', arr, 3],
      ['color', colors, 3],
      ['uv', uv, 2],
    ])
      g.setAttribute(key, new T.Float32BufferAttribute(buf, size));
    g.setIndex(idx);
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, cloth);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    const p = g.attributes.position,
      phase = center * 2.15;
    g.computeBoundingSphere();
    let still = true;
    wind.push((t, eye) => {
      const strength = eye
        ? 1 - T.MathUtils.smoothstep(g.boundingSphere.center.distanceTo(eye), 38, 55)
        : 1;
      if (!strength && still) return;
      still = !strength;
      for (let k = 17 * (n + 1); k < p.count; k++) {
        const v = sway[2 * k],
          u = sway[2 * k + 1];
        p.setX(
          k,
          arr[3 * k] +
            strength * v * (0.027 * sin(2.25 * t + phase + 9 * u) + 0.011 * sin(4 * t - u * 32)),
        );
      }
      p.needsUpdate = true;
    });
  }
  function hamper(x, y, z, kind) {
    contact(x, y, z, 0.36, 0.35, 0.87);
    const r = 0.243;
    pot(
      x,
      y,
      z,
      [
        [0.17, 0],
        [r, 0.155],
        [0.225, 0.155],
        [0.18, 0.06],
        [0, 0.06],
      ],
      0x88633a,
    );
    for (let i = 0; i < 6; i++)
      band(x, y + 0.026 * i + 0.018, z, 0.18 + i * 0.0117, 0.012, [0xb98549, 0x9d713d][i % 2]);
    for (let i = 0; i < 15; i++) {
      const a = (i * tau) / 15;
      bar(
        V(x + 0.17 * cos(a), y, z + 0.17 * sin(a)),
        V(x + r * cos(a), y + 0.164, z + r * sin(a)),
        0.006,
        0xc39b62,
        4,
      );
    }
    const palette = [
      [0x993629, 0xb64224, 0xdb6532],
      [0x81903a, 0x9baf42, 0x879334],
      [0xe79824, 0xeca034, 0xf0b039],
      [0x523146, 0x6c3652, 0x663449],
    ][kind];
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < [12, 6, 1][j]; i++) {
        const a = (i * tau) / [12, 6, 1][j] + 0.3 * j,
          R = 0.173 - 0.086 * j;
        const X = x + R * cos(a),
          Y = y + 0.158 + j * 0.052 + 0.013 * rand(),
          Z = z + R * sin(a);
        const rFruit = 0.044 + 0.003 * sin(a * 3 + j + x);
        ellipse(
          X,
          Y,
          Z,
          rFruit,
          rFruit * (kind === 3 ? 1.22 : 1.03 + 0.1 * cos(i + x)),
          0.045,
          palette[i % 3],
          0.23 * sin(i * 3 + x),
        );
        if (j) bar(V(X, Y + 0.037, Z), V(X + 0.007, Y + 0.064, Z), 0.003, 0x573f23, 4);
      }
  }
  function baker() {
    for (let i = 0; i < 4; i++)
      for (const sign of [-1, 1]) {
        const x = 1.34 + 0.19 * i,
          z = sign * (0.86 + 0.27 * rand());
        const h = 0.065 + 0.02 * rand(),
          d = 0.215 + 0.043 * rand();
        contact(x, 0.88, z, 0.152, d * 1.4, 0.85);
        // Carve the scores across the crust. Colour comes from the same cuts,
        // keeping the pale flour attached even under a low grazing view.
        const loaf = new T.SphereGeometry(1, 42, 24),
          p = loaf.attributes.position;
        const flour = [];
        for (let k = 0; k < p.count; k++) {
          const u = p.getX(k),
            v = p.getY(k),
            w = p.getZ(k);
          const cut =
            Math.max(0, 1 - Math.abs(sin((w + 0.16 * u) * PI * 2.5)) * 2) *
            Math.max(0, v - 0.5) *
            2;
          p.setXYZ(k, u * 0.088, h * Math.max(0, 0.76 + v - 0.17 * cut), w * d);
          flour.push(cut);
        }
        loaf.computeVertexNormals();
        place(loaf, x, 0.881, z, [0xac5922, 0xc07736, 0xa3521d][i % 3]);
        const c = loaf.attributes.color;
        for (let k = 0; k < p.count; k++) {
          const light = 0.53 + 0.32 * rand() + (0.46 * (p.getY(k) - 0.88)) / h;
          c.setXYZ(
            k,
            c.getX(k) * light + 0.46 * flour[k],
            c.getY(k) * light + 0.31 * flour[k],
            c.getZ(k) * light + 0.13 * flour[k],
          );
        }
      }
  }
  function grain() {
    for (const sign of [-1, 1])
      for (let i = 0; i < 2; i++) {
        const x = 1.62 + 0.076 * sign,
          z = sign * (0.82 + 0.568 * i),
          h = 0.182 + 0.076 * rand();
        const grain = [0xa95a2e, 0xd79541, 0xa18c50, 0xe0bb73][sign + 1 + i];
        contact(x, 0.88, z, 0.359, 0.359, 0.84);
        pot(
          x,
          0.88,
          z,
          [
            [0.169, 0],
            [0.23, h * 0.72],
            [0.203, h],
            [0.197, h],
            [0.187, h * 0.86],
            [0, h * 0.86],
          ],
          0x9f7341,
          24,
        );
        for (let bandIndex = 0; bandIndex < 3; bandIndex++)
          band(x, 0.88 + h - 0.012 * bandIndex, z, 0.205 + 0.004 * bandIndex, 0.008, 0xc69b62);
        ellipse(x, 0.88 + h - 0.014, z, 0.203, 0.079, 0.203, grain);
        for (let j = 0; j < 64; j++) {
          const a = j * 2.4,
            r = 0.188 * Math.sqrt(j / 64);
          ellipse(
            x + r * cos(a),
            0.88 + h - 0.015 + 0.079 * Math.sqrt(1 - (r / 0.203) ** 2),
            z + r * sin(a),
            0.014,
            0.009,
            0.011,
            grain,
          );
        }
      }
  }
  function clay() {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++) {
        const x = 1.42 + 0.38 * j,
          z = (i < 2 ? -1 : 1) * (0.737 + 0.395 * (i % 2)),
          r = 0.12 + 0.043 * rand(),
          h = 0.26 + 0.16 * rand();
        const c = [0x994b2b, 0x396365, 0xd4a462, 0x5e4634][(i + j) % 4];
        contact(x, 0.88, z, 0.235, 0.222, 0.85);
        if (side < 0 && j) {
          // Low serving bowls leave the clerk's hands and cash box visible.
          for (let k = 0; k <= i % 3; k++) {
            const y = 0.88 + k * 0.061;
            pot(
              x,
              y,
              z,
              [
                [0.49 * r, 0],
                [0.62 * r, 0.025],
                [r, 0.095],
                [1.06 * r, 0.127],
                [0.98 * r, 0.127],
                [0.9 * r, 0.095],
                [0.46 * r, 0.022],
                [0, 0.022],
              ],
              k % 2 ? 0xb76e32 : c,
              24,
            );
            band(x, y + 0.114, z, 1.04 * r, 0.005, 0xdeae63);
          }
          continue;
        }
        pot(
          x,
          0.88,
          z,
          [
            [0.61 * r, 0],
            [0.84 * r, 0.14 * h],
            [r, 0.32 * h],
            [0.94 * r, 0.57 * h],
            [0.61 * r, 0.74 * h],
            [0.46 * r, 0.8 * h],
            [0.48 * r, h],
            [0.38 * r, h],
            [0.36 * r, 0.73 * h],
            [0, 0.66 * h],
          ],
          c,
          24,
        );
        band(x, 0.88 + 0.56 * h, z, 0.95 * r, 0.006, 0xcea46b);
        band(x, 0.88 + 0.51 * h, z, 0.96 * r, 0.003, 0xdcb879);
        band(x, 0.88 + h, z, 0.451 * r, 0.009, c);
        // The ends are inside the jug wall at the shoulder and the lip.
        const curve = new T.CubicBezierCurve3(
          V(0.95 * r, 0.43 * h, 0),
          V(1.57 * r, 0.53 * h, 0),
          V(1.42 * r, 0.87 * h, 0),
          V(0.45 * r, 0.88 * h, 0),
        );
        place(new T.TubeGeometry(curve, 14, 0.012, 6), x, 0.88, z, c);
      }
  }
  let index = 0;
  const counters = [
    [1, 5.2, 3.8, 3.15, 0x9a3520, 0xd4b88f, 0, 0],
    [1, -1.65, 3.3, 3.43, 0x35595a, 0xd9bd89, 1, 1],
    [1, -7.2, 3.1, 0, 0, 0, 0, 2],
    [1, -12.45, 3.65, 3.1, 0xb07c35, 0x93432a, 2, 3],
    [-1, -17.8, 4.04, 3.29, 0x853e3b, 0xcc9963, 1, 2],
  ];
  if (locations) {
    const palettes = [
      [0x425e51, 0xd8b574],
      [0x90442c, 0xe1c293],
      [0x374e69, 0xc2965b],
      [0xb78243, 0x783424],
      [0x5b3843, 0xbf9262],
    ];
    for (const { width, stock } of locations.slice(counters.length)) {
      const j = counters.length - 5;
      const product = { 30: 0, 31: 1, 28: 2, 32: 2, 34: 3 }[stock];
      counters.push([
        1,
        0,
        width,
        3.15 + 0.085 * (j % 4),
        ...palettes[j % palettes.length],
        (j + 2) % 3,
        product,
      ]);
    }
    if (locations.length !== counters.length) throw new Error('Missing market counter or seller');
  }
  for (const [s, z, w, h, col, alt, style, stock] of counters) {
    const site = locations?.[index++];
    side = site?.side ?? s;
    center = site?.z ?? z;
    origin = site ? site.x + side * 4.12 : 0;
    const village = site?.village;
    const roof = shelters[site?.town] ? site.town : village;
    const wing = side === 1 ? 0 : 1;
    if (village) {
      shelter(roof, wing, w, { board, place, wood, fabric, canopy, bar, V, band });
    } else if (site && !h) canopy(w, 3.15, 0x485e70, 0xd4b88f, 1);
    else if (h) canopy(w, h, col, alt, style);
    table(w - 0.23);
    const front = 2.046;
    if (village) {
      const [, , dye, edging] = shelters[roof];
      // Leave the work surface and animated centre bench at the original height.
      if (village === 'grain' || village === 'tarentum') {
        const boards = Math.ceil(w / 0.22),
          step = (w - 0.23) / boards;
        for (let k = 0; k < boards; k++)
          board(
            2.006,
            0.402,
            (k - (boards - 1) / 2) * step,
            0.04,
            0.675,
            step - 0.006,
            village === 'grain' ? 0xc59a60 : 0x875336,
          );
        for (const y of [0.134, 0.693]) {
          board(2.044, y, 0, 0.04, 0.09, w - 0.22, 0x755134);
          for (const z of [-1, 0, 1])
            ellipse(2.067, y, z * (w / 2 - 0.24), 0.009, 0.018, 0.018, 0x514942);
        }
        if (village === 'tarentum') drape(2.087, 0.88, 0, 0.87, 0.68, dye, edging);
      } else if (village === 'sabratha' || village === 'crossing' || village === 'cloth-market') {
        for (const j of [-1, 0, 1])
          drape(
            front,
            0.88,
            j * w * 0.265,
            w * 0.24,
            0.65 - j * 0.09,
            j === 0 ? edging : dye,
            j === 0 ? dye : edging,
          );
      } else if (village === 'potters') {
        for (const j of [-1, 1]) {
          const width = w / 2 - 0.81;
          const mid = j * (0.58 + width / 2);
          board(1.64, 0.228, mid, 0.66, 0.06, width + 0.09);
          for (const end of [-1, 1])
            board(1.64, 0.1, mid + end * (width / 2 - 0.07), 0.62, 0.2, 0.075);
          for (let k = 0; k < 3; k++) {
            const z = mid + ((k - 1) * width) / 3;
            pot(
              1.8,
              0.258,
              z,
              [
                [0.054, 0],
                [0.105, 0.124],
                [0.11, 0.15],
                [0.092, 0.15],
                [0.083, 0.13],
                [0, 0.03],
              ],
              [0x598387, 0xb76e43, 0xcea272][k],
            );
          }
        }
      } else drape(front, 0.88, wing ? -0.22 : 0.22, w * 0.59, 0.69, dye, edging);
    } else if (stock === 1) {
      drape(front, 0.88, 0.37, 2.01, 0.74, 0x41676b, 0xe8b478);
      sack(1.79, -1.06, 0.48, 0.218, 0xb89e69);
      sack(1.39, -0.94, 0.5, 0.19, 0xe0c790);
    } else if (stock === 2) {
      for (let i = 0; i < 5; i++)
        board(1.986, 0.13 + i * 0.139, 0, 0.05, 0.13, w - 0.23, i % 2 ? 0x8e6745 : 0xb89168);
      drape(front, 0.88, -0.12, w * 0.45, 0.62, h ? 0xb07439 : 0x8d3827, 0xe1b76f);
    } else {
      drape(front, 0.88, -0.68, 1.74, 0.71, col, alt);
      for (let j = 0; j < 3; j++)
        sack(1.67, 0.59 + j * 0.43, 0.42 + 0.08 * rand(), 0.197, [0xb19763, 0xc19959, 0x967853][j]);
    }
    if (stock === 1) baker();
    else if (stock === 2) clay();
    else if (stock === 3) grain();
    else
      for (const i of [-2, -1, 1, 2])
        hamper(1.67, 0.88, Math.sign(i) * (0.815 + 0.56 * (Math.abs(i) - 1)), (i + 4 + stock) % 4);
    if (village) {
      tradeProps(village, wing, w, {
        board,
        bar,
        V,
        ellipse,
        pot,
        band,
        contact,
        cask,
        sack,
      });
      flush();
    } else if (site) {
      // Keep side displays inside the reserved strip, clear of the counter approach.
      const edge = w / 2 + 0.26;
      cask(0.44, edge, 0.72);
      if (stock === 0) {
        cask(1.06, edge, 0.78);
        hamper(1.06, 0.78, edge, site.id % 4);
        herbs(1.7, edge);
      } else if (stock === 2) {
        herbs(1.06, edge);
        if (site.id % 2) herbs(1.68, edge);
      } else {
        sack(1.04, edge, 0.67, 0.208, 0xc59e66);
        if (stock === 3) sack(1.61, edge, 0.81, 0.231, 0xb38b52);
        else herbs(1.67, edge);
      }
      // Cull detailed displays independently across the two markets.
      flush();
    }
  }
  if (!locations) {
    side = 1;
    center = 0;
    sack(1.32, 7.49, 0.83, 0.265, 0xbc986b);
    sack(1.86, 1.67, 0.67, 0.239, 0xd4b582);
    sack(1.82, 1.08, 0.9, 0.248, 0xac8959);
    sack(1.23, 1.05, 0.56, 0.21, 0x9b6c39);
    sack(1.98, -4.88, 0.73, 0.23, 0xaa8551);
    sack(1.41, -4.99, 0.83, 0.279, 0xd1ab78);
    sack(0.8, -5.04, 0.64, 0.21, 0xcbb185);
    hamper(1.66, 0.91, -4.15, 1);
    hamper(0.97, 0.86, -4.26, 2);
    sack(1.82, -10.12, 0.76, 0.26, 0xd8aa66);
    sack(1.79, -14.64, 0.69, 0.234, 0xc5ab77);
    cask(0.57, 7.56, 0.91);
    herbs(1.88, 7.55);
    herbs(1.68, 2.38);
    cask(0.62, 2.44, 0.84);
    cask(0.9, 1.71, 0.72);
    cask(1.66, -4.15, 0.91);
    cask(0.97, -4.26, 0.86);
    herbs(1.79, -9.39);
    herbs(1.14, -9.64);
    side = -1;
    cask(1.72, 20.39, 0.92);
    cask(0.84, 20.59, 0.78);
    herbs(1.43, 21.42);
  }
  // Render the same fixtures the pedestrian layout reserves. The centre
  // of each footprint is local (1,0), with the goods facing the aisle.
  for (const site of locations ?? []) {
    if (site.shade) {
      side = site.shade.side;
      center = site.shade.z;
      origin = site.shade.x + side * 3.93;
      shelter(shelters[site.town] ? site.town : (site.shade.roof ?? site.town), 1, 2.4, {
        board,
        place,
        wood,
        fabric,
        canopy,
        bar,
        V,
        band,
      });
      contact(1, 0, 0, 1.3, 1.45, 0.55);
      if (site.town === 'sabratha') {
        board(0.09, 2.12, 0, 0.08, 0.08, 2.4, 0x67402e);
        drape(0.09, 2.12, 0, 1.98, 1.22, 0x84452f, 0xedad56);
      }
    }
    if (!site.gear) continue;
    for (const fixture of site.gear) {
      side = fixture.side;
      center = fixture.z;
      origin = fixture.x + side * 3.93;
      const { kind } = fixture;
      const oak = 0x825038;
      contact(1, 0, 0, 1.4, 0.83, 0.78);
      // Fixed supports and the main cargo stay in the timber or cloth batches
      // overhead. Small fittings remain visible above nearby stalls in the tactical view.
      const loads = fixture.loads ?? 3;
      if (kind === 'timber') {
        for (const x of [0.36, 1.64]) {
          for (const d of [-1, 1]) {
            place(
              new T.BoxGeometry(0.11, 0.69, 0.105).rotateX(-d * 0.43),
              x,
              0.33,
              d * 0.24,
              oak,
              wood,
            );
          }
          board(x, 0.69, 0, 0.14, 0.1, 1.02, 0x68412e);
          board(x, 0.304, 0, 0.108, 0.09, 0.58, oak);
        }
        board(1, 0.4, 0, 1.42, 0.105, 0.16, oak);
        for (let j = 0; j < loads; j++) {
          const y = 0.79 + j * 0.1;
          for (const d of [-1, 0, 1])
            board(
              1 + d * 0.026,
              y,
              d * 0.297,
              2.03 - j * 0.096,
              0.1,
              0.287,
              [0xc1956b, 0xb98549, 0xe1b36f][(j + d + 1) % 3],
            );
        }
        for (const x of [0.56, 1.44]) {
          const top = 0.74 + loads * 0.1;
          bar(V(x, top, -0.45), V(x, top, 0.45), 0.018, 0x653d23);
          for (const z of [-0.45, 0.45]) bar(V(x, 0.74, z), V(x, top, z), 0.018, 0x653d23);
          bar(V(x, 0.74, -0.45), V(x, 0.74, 0.45), 0.018, 0x653d23);
        }
      } else if (kind === 'harvest') {
        for (let j = 1; j < loads; j++)
          sack(
            j === 1 ? 0.34 : 1.64,
            -0.11,
            j === 1 ? 1.02 : 0.8,
            0.28,
            j === 1 ? 0xd5b680 : 0xb48252,
          );
        const rim = 0.49;
        place(
          new T.CylinderGeometry(0.309, 0.23, rim, 12, 1, true),
          1,
          rim / 2,
          0.17,
          0x9d713d,
          fabric,
        );
        for (const y of [0.06, 0.4, rim]) band(1, y, 0.17, 0.23 + y * 0.16, 0.016, 0xe1b36f);
        place(
          new T.SphereGeometry(1, 12, 5).scale(0.304, 0.107, 0.304),
          1,
          0.465,
          0.17,
          0xedad56,
          fabric,
        );
        for (let j = 0; j < 14; j++) {
          const a = j * 2.4,
            r = Math.sqrt(j) * 0.071;
          ellipse(
            1 + r * cos(a),
            0.572 - r * r * 0.77,
            0.17 + r * sin(a),
            0.013,
            0.009,
            0.018,
            0xe8d5ac,
          );
        }
      } else if (kind === 'catch') {
        for (const x of [0.18, 1.82])
          for (const z of [-0.34, 0.34]) board(x, 0.33, z, 0.12, 0.66, 0.11, oak);
        board(1, 0.7, 0, 2.06, 0.08, 0.97, 0x42696e);
        for (const z of [-0.46, 0.46]) board(1, 0.78, z, 2.06, 0.16, 0.055, oak);
        for (const x of [0.005, 0.67, 1.33, 1.995]) board(x, 0.79, 0, 0.056, 0.13, 0.86, oak);
        for (let j = 0; j < loads; j++)
          for (const d of [-1, 1]) {
            const x = [1, 0.34, 1.66][j] + 0.133 * d;
            // Alternate head and tail directions inside each tray.
            const fish = new T.SphereGeometry(1, 8, 5).scale(0.093, 0.073, 0.29);
            place(fish, x, 0.811, d * 0.061, [0xb3c5bf, 0x76a6ae, 0xbda694][j], fabric);
            place(
              new T.CylinderGeometry(0.017, 0.099, 0.18, 4).scale(1, 1, 0.26).rotateX((d * PI) / 2),
              x,
              0.809,
              -d * 0.294,
              0x365e64,
              fabric,
            );
            ellipse(x, 0.876, d * 0.06, 0.036, 0.016, 0.209, 0x42696e);
            ellipse(x + 0.043, 0.846, d * 0.265, 0.014, 0.01, 0.014, 0x392523);
          }
      } else if (kind === 'tack') {
        for (const x of [0.11, 1.89]) {
          board(x, 0.47, 0, 0.105, 0.94, 0.13, oak);
          board(x, 0.065, 0, 0.19, 0.13, 0.94, oak);
        }
        board(1, 0.97, 0, 2.04, 0.12, 0.18, oak);
        for (let j = 0; j < loads; j++) {
          const x = [1, 0.34, 1.66][j];
          const leather = [0x653d23, 0x84452f, 0x572e20][j];
          const pad = [0x42696e, 0x842746, 0xce8e32][j];
          place(new T.BoxGeometry(0.57, 0.084, 0.44), x, 1.061, 0, pad, fabric);
          place(
            new T.SphereGeometry(1, 10, 6).scale(0.25, 0.087, 0.2),
            x,
            1.136,
            0,
            leather,
            fabric,
          );
          for (const d of [-1, 1]) {
            place(
              new T.BoxGeometry(0.57, 0.46, 0.046).rotateX(-d * 0.23),
              x,
              0.862,
              d * 0.247,
              pad,
              fabric,
            );
            place(
              new T.SphereGeometry(1, 8, 5).scale(0.195, 0.202, 0.055).rotateX(-d * 0.23),
              x,
              0.959,
              d * 0.26,
              leather,
              fabric,
            );
            bar(V(x, 1.1, d * 0.261), V(x, 0.614, d * 0.336), 0.021, 0x392523);
            place(
              new T.TorusGeometry(0.078, 0.015, 4, 10).scale(1, 1.26, 1),
              x,
              0.522,
              d * 0.336,
              0xd9a054,
            );
          }
        }
      } else if (kind === 'water') {
        // Glazed shoulders, unglazed feet, painted neck rings and paired handles.
        for (let j = 0; j < fixture.loads; j++) {
          const x = [1, 0.36, 1.64][j],
            z = [0.16, -0.12, -0.22][j];
          const clay = [0xa24e31, 0xc88755, 0x954835][j];
          pot(
            x,
            0,
            z,
            [
              [0.14, 0],
              [0.19, 0.08],
              [0.24, 0.38],
              [0.21, 0.53],
              [0.11, 0.62],
              [0.1, 0.75],
              [0.12, 0.77],
              [0.12, 0.8],
              [0.086, 0.8],
              [0.086, 0.69],
              [0, 0.64],
            ],
            clay,
          );
          band(x, 0.565, z, 0.174, 0.018, 0x274e5f);
          band(x, 0.594, z, 0.14, 0.011, 0xe5bd7b);
          for (const d of [-1, 1])
            place(
              new T.TorusGeometry(0.099, 0.021, 5, 14).scale(1, 1.24, 1),
              x + d * 0.184,
              0.62,
              z,
              clay,
            );
          contact(x, 0, z, 0.26, 0.26, 0.92);
        }
      } else if (kind === 'fodder') {
        for (const x of [0.08, 1.92]) board(x, 1.15, -0.4, 0.112, 1.3, 0.112, oak);
        board(1, 1.8, -0.4, 2.14, 0.1, 0.105, oak);
        for (let j = 0; j < fixture.loads; j++) {
          const x = [1, 0.49, 1.51][j];
          const h = [0.39, 0.31, 0.34][j];
          place(
            new T.TorusGeometry(0.12, 0.024, 6, 22).scale(1, h / 0.12, 1),
            x,
            1.8 - h,
            -0.312,
            0x572e20,
          );
          board(x, 1.8, -0.32, 0.065, 0.065, 0.2, 0xb3854d);
          board(x + 0.12, 1.78 - h, -0.31, 0.086, 0.065, 0.055, 0xd9a054);
        }
        for (const z of [-0.4, 0.4]) {
          board(1, 0.07, z, 2.04, 0.14, 0.105, oak);
          for (const x of [0.08, 1.92]) board(x, 0.27, z, 0.116, 0.53, 0.116, oak);
          board(1, 0.42, z, 2.04, 0.084, 0.06, oak);
        }
        for (let j = 0; j < fixture.loads; j++)
          sack([1, 0.41, 1.59][j], 0, 0.91 - j * 0.105, 0.267, [0xe1b36f, 0xb48252, 0xd5b680][j]);
      } else if (kind === 'dyer') {
        for (const z of [-0.96, 0.96]) {
          board(1, 1.06, z, 0.1, 2.12, 0.1, oak);
          board(1, 0.054, z, 1.06, 0.108, 0.17, oak);
          for (const d of [-1, 1]) bar(V(1, 0.64, z), V(1 + d * 0.41, 0.1, z), 0.042);
        }
        bar(V(1, 2.03, -1.056), V(1, 2.03, 1.056), 0.04, oak);
        for (const j of [-1, 0, 1])
          drape(
            1.03,
            2.046,
            j * 0.59,
            0.56,
            1.42 + j * 0.12,
            [0x842746, 0x365e84, 0xce8e32][j + 1],
            0xebca84,
          );
      } else if (kind === 'wool') {
        for (const j of [-1, 0, 1])
          sack(0.89 + j * 0.56, 0, 0.77 + j * 0.1, 0.25, [0xe8d5ac, 0xb89069, 0xdbba91][j + 1]);
      } else if (kind === 'rest') {
        for (const x of [0.26, 1.74]) {
          board(x, 0.21, 0, 0.12, 0.42, 0.49, oak);
          board(x, 0.5, -0.23, 0.09, 1, 0.08, oak);
        }
        for (const h of [0.72, 0.9]) board(1, h, -0.19, 2, 0.149, 0.045);
        for (const z of [-0.12, 0.12]) board(1, 0.46, z, 2, 0.08, 0.222);
        drape(1.96, 0.502, 0, 0.42, 0.31, 0x42696e, 0xe2cc9e);
      } else if (kind === 'herbs') {
        herbs(0.29, 0.13);
        herbs(0.94, -0.18);
        cask(1.66, 0.11, 0.83);
      } else if (kind === 'press') {
        tradeProps('olive', 0, 0, { board, bar, V, ellipse, pot, band, contact, cask, sack });
        cask(1.43, -0.28, 0.71);
      } else if (kind === 'fruit') {
        for (const j of [-1, 0, 1]) {
          const x = 1 + j * 0.63;
          const h = 0.68 + j * 0.09;
          cask(x, 0, h);
          hamper(x, h, 0, j + 1);
        }
      }
    }
    flush();
  }
  if (!locations) flush();
  function flush() {
    for (const [parts, mat] of [
      [wood, timber],
      [items, goods],
      [fabric, cloth],
      [
        shade,
        new T.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true }),
      ],
    ]) {
      if (!parts.length) continue;
      const mesh = new T.Mesh(mergeGeometries(parts), mat);
      mesh.name = 'Market stall';
      if (locations && parts === items) {
        mesh.geometry.computeBoundingSphere();
        displays.push(mesh);
      }
      mesh.castShadow = mesh.receiveShadow = parts !== shade;
      scene.add(mesh);
      for (const p of parts) p.dispose();
      parts.length = 0;
    }
  }
  return (t, eye) => {
    for (const mesh of displays) {
      const center = mesh.geometry.boundingSphere.center;
      const range = mesh.visible ? 38 : 35;
      mesh.visible =
        !eye ||
        (eye.x - center.x) ** 2 + (eye.z - center.z) ** 2 + ((eye.y - center.y) * 0.55) ** 2 <
          range ** 2;
    }
    for (const flap of wind) flap(t, eye);
  };
}
