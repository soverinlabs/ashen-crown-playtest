import * as T from 'three';
import { hewnProfile, weather, streetReflection } from './facade.js';

// Dimensions in metres. Build in frontage space (+Z toward road), bake colours,
// grain direction and contact shade into one indexed batch per surface per block.
export function town(scene, materials) {
  let seed = 19175;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const root = new T.Group();
  root.name = 'Port · quay street';
  scene.add(root);
  const mats = {
    ...materials,
    iron: new T.MeshStandardMaterial({ roughness: 0.48, metalness: 0.53 }),
    pane: new T.MeshStandardMaterial({ roughness: 0.22, metalness: 0.12, envMapIntensity: 1.1 }),
    fire: new T.MeshStandardMaterial({ emissive: 0xffa141, emissiveIntensity: 1.6 }),
  };
  const surfaces = {};
  for (const k of ['wood', 'roof', 'plaster', 'stone', 'pane', 'iron', 'fire']) {
    surfaces[k] = mats[k].clone();
    surfaces[k].vertexColors = true;
  }
  const hew = hewnProfile();
  const cube = new T.BoxGeometry(),
    pole = new T.CylinderGeometry(0.5, 0.5, 1, 12),
    spire = new T.ConeGeometry(0.5, 1, 12);
  const timber = 0x917966,
    dark = 0x43362f,
    recess = 0x241f1d;
  const m = new T.Matrix4(),
    orient = new T.Matrix4(),
    normal = new T.Matrix3(),
    rot = new T.Euler(),
    v = new T.Vector3(),
    shade = new T.Color();
  let batches = {};
  function place(x, z, yaw) {
    orient.makeRotationY(yaw).setPosition(x, 0, z);
  }
  function draw(g, key, tint, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const { pos, nor, uv, col, idx } = (batches[key] ??= {
      pos: [],
      nor: [],
      uv: [],
      col: [],
      idx: [],
    });
    const start = pos.length / 3,
      a = g.attributes;
    m.makeRotationFromEuler(rot.set(rx, ry, rz))
      .scale(v.set(w, h, d))
      .setPosition(x, y, z)
      .premultiply(orient);
    normal.getNormalMatrix(m);
    const tile = { wood: 1.5, plaster: 2.7, stone: 2.6, roof: 2.15 }[key] || 1;
    // Reserve negative U for glass. Pottery shares this batch.
    const u = rand() - (g === glass ? 4 : 0),
      q = rand();
    shade.set(tint).multiplyScalar(0.85 + rand() * 0.22);
    for (let j = 0; j < a.position.count; j++) {
      v.fromBufferAttribute(a.position, j).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      const ao = 0.61 + 0.39 * Math.min(1, Math.max(0, v.y / 0.55));
      col.push(shade.r * ao, shade.g * ao, shade.b * ao);
      v.fromBufferAttribute(a.normal, j);
      let us = Math.abs(v.x) > 0.9 ? d : w,
        vs = Math.abs(v.y) > 0.9 ? d : h;
      if (g === pole || g === spire) us *= Math.PI;
      if (g.type === 'LatheGeometry') us *= Math.PI * 2;
      if (key === 'wood' && vs > us)
        uv.push(q + (a.uv.getY(j) * vs) / tile, u + (a.uv.getX(j) * us) / tile);
      else uv.push(u + (a.uv.getX(j) * us) / tile, q + (a.uv.getY(j) * vs) / tile);
      v.applyNormalMatrix(normal);
      nor.push(v.x, v.y, v.z);
    }
    if (g.index) for (const i of g.index.array) idx.push(start + i);
    else for (let i = 0; i < a.position.count; i++) idx.push(start + i);
  }
  function finish(name) {
    for (const [k, b] of Object.entries(batches)) {
      const geo = new T.BufferGeometry();
      for (const [name, a, n] of [
        ['position', b.pos, 3],
        ['normal', b.nor, 3],
        ['color', b.col, 3],
        ['uv', b.uv, 2],
      ])
        geo.setAttribute(name, new T.Float32BufferAttribute(a, n));
      geo.setIndex(b.idx);
      const obj = new T.Mesh(geo, surfaces[k]);
      obj.name = name + ' · ' + k;
      obj.castShadow = k !== 'pane' && k !== 'fire' && k !== 'pool';
      obj.receiveShadow = true;
      root.add(obj);
    }
    batches = {};
  }
  const box = (...a) => draw(cube, ...a);
  function dressed(key, tint, x, y, z, w, h, d, roll = 0) {
    draw(hew(w, h, d), key, tint, x, y, z, 1, 1, 1, 0, 0, roll);
  }
  function beam(x, y, z, w, h, d, roll = 0, t = timber) {
    if (Math.max(w, h) > 0.8 && Math.min(w, h, d) > 0.095 && z >= -0.4)
      dressed('wood', t, x, y, z, w, h, d, roll);
    else box('wood', t, x, y, z, w, h, d, 0, 0, roll);
  }
  function span(x, y, X, Y, z, size, t = timber) {
    beam(
      (x + X) / 2,
      (y + Y) / 2,
      z,
      Math.hypot(X - x, Y - y),
      size,
      size,
      Math.atan2(Y - y, X - x),
      t,
    );
  }
  function extrusion(path, mat, tint, x, y, z, depth) {
    const geom = new T.ExtrudeGeometry(path, { depth, bevelEnabled: false, curveSegments: 16 });
    draw(geom, mat, tint, x, y, z, 1, 1, 1);
    geom.dispose();
  }
  const leaf = new T.BufferGeometry(),
    bud = new T.IcosahedronGeometry(0.5);
  leaf.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        0, -0.56, 0, 0.39, -0.13, 0, 0.45, 0.26, 0, 0.23, 0.43, 0, 0, 0.27, 0, -0.23, 0.43, 0,
        -0.45, 0.26, 0, -0.39, -0.13, 0, 0, 0, 0.19,
      ],
      3,
    ),
  );
  leaf.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      [0.5, 0, 1, 0.32, 1, 0.65, 0.7, 1, 0.5, 0.84, 0.3, 1, 0, 0.65, 0, 0.32, 0.5, 0.5],
      2,
    ),
  );
  leaf.setIndex(Array.from({ length: 8 }, (_, i) => [i, (i + 1) % 8, 8]).flat());
  leaf.computeVertexNormals();
  function lantern(x, y, z, r) {
    const D = 0x332620;
    draw(pole, 'fire', 0xfb9440, x, y, z, r, r * 1.3, r);
    for (let i = 0; i < 6; i++)
      draw(
        pole,
        'iron',
        D,
        x + Math.cos((i * Math.PI) / 3) * r * 0.51,
        y,
        z + Math.sin((i * Math.PI) / 3) * r * 0.51,
        0.021,
        r * 1.42,
        0.021,
      );
    for (const t of [-0.69, 0.69, 0])
      draw(pole, 'iron', D, x, y + t * r, z, r * 1.19, 0.038, r * 1.19);
    draw(spire, 'iron', D, x, y + 0.98 * r, z, r * 1.59, r * 0.56, r * 1.59);
    draw(spire, 'iron', D, x, y - 0.96 * r, z, r * 1.29, r * 0.54, r * 1.29, Math.PI);
  }
  const greens = [0x435420, 0x547029, 0x293d18, 0x818933, 0x738331];
  function ivy(x, y, z, length, width = 0.55) {
    for (let k = 0; k < 7; k++) {
      const u = (k - 3) / 3,
        h = length * (0.75 + rand() * 0.25 - 0.56 * u * u);
      for (let i = 0; i < h * 11; i++) {
        const a = u * width + 0.086 * Math.sin(i * 0.43 + k) + rand() * 0.14,
          l = 0.15 + rand() * 0.14;
        draw(
          leaf,
          'plaster',
          greens[Math.floor(rand() * 5)],
          x + a,
          y - 0.09 * i + rand() * 0.07,
          z + rand() * 0.098,
          l,
          l * 1.24,
          0.068,
          -0.43,
          rand() - 0.5,
          rand() * 1.7 - 0.85,
        );
      }
    }
  }
  function flowerbox(x, y, z, width) {
    beam(x, y, z, width, 0.19, 0.315, 0, 0x94604c);
    beam(x, y + 0.1, z, width + 0.027, 0.045, 0.36, 0, 0x704235);
    for (const s of [-1, 1])
      box('iron', 0x3f4037, x + s * width * 0.37, y - 0.06, z, 0.046, 0.33, 0.37);
    const tint = [0xd94c37, 0xffc149, 0xc47e94, 0xffedb5][Math.floor(rand() * 4)];
    for (let i = 0; i < width * 21; i++) {
      const X = x + (rand() - 0.5) * width,
        Y = y + 0.18 + rand() * 0.17,
        Z = z + rand() * 0.15;
      draw(
        leaf,
        'plaster',
        greens[i % 5],
        X,
        Y,
        Z,
        0.19,
        0.32,
        0.19,
        rand(),
        rand(),
        rand() * 2 - 1,
      );
      if (i % 2 === 0) draw(bud, 'plaster', tint, X, Y + 0.099, Z + 0.084, 0.12, 0.11, 0.11);
    }
    ivy(x + 0.19, y + 0.17, z + 0.2, 0.53, 0.29);
  }
  function linen(x, y, z, w, h, tint, heraldic = false) {
    const g = new T.PlaneGeometry(1, 1, 18, 6),
      a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const u = a.getX(i),
        v = 0.5 - a.getY(i);
      a.setXYZ(
        i,
        u * w,
        y -
          h * v -
          0.064 * Math.cos(u * 4.7) +
          (heraldic ? Math.abs(u) * v * v * Math.min(0.91, h * 0.58) : 0),
        (0.052 + v * 0.018) * Math.cos(24 * u) + 0.11 * v * v + 0.017 * Math.sin(33 * u + v * 2),
      );
    }
    g.computeVertexNormals();
    draw(g, 'plaster', tint, x, 0, z, 1, 1, 1);
    g.dispose();
  }
  function laundry(w, y, z) {
    const height = (u) => y - 0.47 * (1 - 4 * u * u);
    for (const s of [-1, 1]) beam((s * w) / 2, y, z * 0.5, 0.086, 0.098, z + 0.15);
    for (let i = -6; i < 6; i++)
      span(
        (w * i) / 12,
        height(i / 12),
        (w * (i + 1)) / 12,
        height((i + 1) / 12),
        z,
        0.026,
        0xccac82,
      );
    const dyes = [0xc8cbba, 0x8c5540, 0xe3d8be, 0xacb7b0, 0x456979, 0xdfca98];
    for (let i = 0; i < 6; i++) {
      const u = (i - 2.5) / 6,
        W = w * (0.082 + rand() * 0.063);
      linen(u * w, height(u) + 0.074, z, W, 0.6 + rand() * 0.79, dyes[i]);
      for (const s of [-1, 1])
        beam(u * w + s * W * 0.32, height(u) + 0.04, z + 0.04, 0.049, 0.152, 0.052);
    }
  }
  function balcony(width, y, z) {
    beam(0, y, z + 0.5, width, 0.19, 1.14);
    for (const s of [-1, 1]) {
      beam((s * width) / 2, y + 0.52, z + 0.51, 0.09, 0.1, 1.04);
      beam((s * width) / 2, y + 0.92, z + 0.51, 0.11, 0.11, 1.04);
    }
    for (let i = -3; i <= 3; i++) {
      const x = (width * i) / 6;
      beam(x, y + 0.45, z + 1, 0.106, 1.01, 0.11);
      box('wood', dark, x, y - 0.38, z + 0.44, 0.11, 0.12, 1.11, -0.74);
      if (i === 3) break;
      span(x, y + 0.16, x + width / 6, y + 0.89, z + 1, 0.059);
      span(x, y + 0.89, x + width / 6, y + 0.16, z + 1, 0.059);
    }
    beam(0, y + 0.97, z + 1, width + 0.24, 0.12, 0.16);
    flowerbox(width * 0.29, y + 0.58, z + 1.18, 1.26);
  }
  const glass = new T.PlaneGeometry();
  function windowBay(x, y, z, w, h, paint, shutters, punched = false) {
    // The dormers and watch room have applied lights. On the street the wall
    // stops at the reveals and the sash sits behind the plaster.
    const depth = punched ? z - 0.123 : z + 0.087;
    const open = punched && rand() < 0.32;
    const warm = rand() < 0.24;
    if (punched) {
      // Deep jambs and worn mouldings. The interior is visible through an open leaf.
      for (const s of [-1, 1]) {
        beam(x + s * w * 0.5, y, z - 0.063, 0.078, h + 0.13, 0.27);
        beam(x, y + s * h * 0.5, z - 0.054, w + 0.1, 0.076, 0.24);
      }
      if (open) {
        box('wood', dark, x, y - 0.18, z - 0.411, w, 0.063, 0.41);
        for (let i = 0; i < 4; i++) {
          const height = 0.17 + 0.22 * rand();
          draw(
            pole,
            'pane',
            i % 2 ? 0xc99260 : 0x849a85,
            x + w * (i - 1.5) * 0.21,
            y - 0.15 + height / 2,
            z - 0.383,
            0.112,
            height,
            0.112,
          );
        }
      }
    } else box('wood', recess, x, y, z, w + 0.13, h + 0.16, 0.11);
    for (const s of [-1, 1]) {
      beam(x + (s * w) / 2, y, z + 0.09, 0.075, h + 0.1, 0.12);
      beam(x, y + (s * h) / 2, z + 0.1, w + 0.23, 0.09, 0.18);
      if (shutters) {
        // Hinges are against the frame. Uneven opening angles keep the open leaves attached.
        const angle = 0.045 + 0.26 * rand();
        const stride = 0.151 * w;
        const pivot = x + s * w * 0.544;
        for (let j = 0; j < 3; j++) {
          const reach = (j + 0.5) * stride;
          box(
            'wood',
            paint,
            pivot + s * reach * Math.cos(angle),
            y,
            z + 0.095 + reach * Math.sin(angle),
            stride - 0.006,
            h - 0.03,
            0.061,
            0,
            -s * angle,
          );
        }
        const a = pivot + s * 1.5 * stride * Math.cos(angle),
          front = z + 0.14 + 1.5 * stride * Math.sin(angle);
        for (const side of [-1, 1])
          box(
            'iron',
            0x443830,
            a,
            y + side * h * 0.32,
            front,
            w * 0.45,
            0.048,
            0.033,
            0,
            -s * angle,
          );
      }
      if (open && s === 1) continue;
      const cx = x + s * w * 0.25;
      // Glass laid in separate, slightly tilted small panes catches broken reflections.
      const cols = w > 1.24 ? 2 : 1;
      const rows = h > 2 ? 6 : 4;
      for (let j = 0; j < rows; j++) {
        const cy = y + ((j + 0.5) / rows - 0.5) * h;
        for (let i = 0; i < cols; i++) {
          const cxp = cx + ((i + 0.5) / cols - 0.5) * w * 0.5;
          draw(
            glass,
            'pane',
            warm ? 0x846036 : 0x354040,
            cxp,
            cy,
            depth,
            (w * 0.5) / cols - 0.009,
            h / rows - 0.009,
            1,
            (rand() - 0.5) * 0.048,
            (rand() - 0.5) * 0.035,
          );
        }
        if (j) beam(cx, cy - (h / rows) * 0.5, depth + 0.012, w * 0.5, 0.022, 0.034, 0, dark);
      }
      if (cols === 2) beam(cx, y, depth + 0.017, 0.023, h, 0.037, 0, dark);
    }
    beam(x, y, depth + 0.02, 0.055, h, 0.071, 0, dark);
    dressed('stone', 0xcdbfa8, x, y - h / 2 - 0.08, z + 0.083, w + 0.29, 0.115, 0.41);
  }
  const pull = new T.TorusGeometry(0.07, 0.011, 5, 16);
  function entry(x, w, z, paint) {
    box('wood', recess, x, 1.26, z, w + 0.31, 2.52, 0.16);
    for (let j = 0; j < 9; j++)
      beam(x + ((j - 4) * w) / 9, 1.24, z + 0.097, w / 9 - 0.01, 2.16, 0.06, 0, paint);
    for (const s of [-1, 1]) {
      beam(x + s * (w / 2 + 0.09), 1.27, z + 0.13, 0.17, 2.55, 0.27);
      box('iron', 0x524e46, x - w * 0.15, 1.21 + s * 0.75, z + 0.15, w * 0.7, 0.073, 0.044);
      for (let i = 0; i < 3; i++)
        draw(
          pole,
          'iron',
          0x9c8968,
          x - w * 0.4 + i * 0.21,
          1.21 + s * 0.75,
          z + 0.176,
          0.039,
          0.019,
          0.039,
          Math.PI / 2,
        );
    }
    dressed('iron', 0xbf9758, x + w * 0.32, 1.09, z + 0.16, 0.108, 0.22, 0.068);
    draw(pole, 'iron', 0xad8651, x + w * 0.32, 1.149, z + 0.202, 0.049, 0.075, 0.049, Math.PI / 2);
    draw(pull, 'iron', 0xcda064, x + w * 0.32, 1.079, z + 0.228, 1, 1, 1);
    beam(x, 2.49, z + 0.14, w + 0.72, 0.23, 0.34);
    dressed('stone', 0xb9b1a1, x, 0.08, z + 0.25, w + 0.55, 0.16, 0.62);
    dressed('stone', 0xa69b85, x, 0.035, z + 0.65, w + 0.68, 0.07, 0.27);
  }
  function sign(x, y, paint, variant) {
    beam(x, y, 0.75, 0.13, 0.14, 1.65);
    box('wood', timber, x, y + 0.26, 0.59, 0.1, 0.11, 1.17, 0.5);
    for (const s of [-1, 1]) {
      box('iron', 0x3d3833, x, y - 0.21, 0.95 + s * 0.33, 0.04, 0.38, 0.04);
      beam(x, y - 0.7 + s * 0.35, 0.95, 0.14, 0.06, 0.98);
    }
    beam(x, y - 0.7, 0.95, 0.095, 0.68, 0.92, 0, paint);
    for (const s of [-1, 1]) {
      const xx = x + s * 0.053;
      if (variant === 0) {
        for (let i = -1; i < 2; i++)
          box('wood', 0xf8db8a, xx, y - 0.7, 0.95 + i * 0.14, 0.03, 0.46, 0.064, i * 0.29);
      } else {
        draw(pole, 'iron', 0xe9b655, xx, y - 0.69, 0.95, 0.38, 0.022, 0.38, 0, 0, Math.PI / 2);
        draw(
          pole,
          'wood',
          paint,
          xx + s * 0.016,
          y - 0.67,
          0.95,
          0.23,
          0.022,
          0.23,
          0,
          0,
          Math.PI / 2,
        );
      }
    }
  }
  function chimney(x, y, z) {
    box('stone', 0xbca592, x, y, z, 0.83, 3.5, 0.82);
    for (const h of [1.46, 1.73]) box('stone', 0xa18e7a, x, y + h, z, 0.99, 0.12, 0.98);
    for (const t of [-0.21, 0.21])
      draw(pole, 'stone', 0x7c6352, x + t, y + 1.99, z, 0.32, 0.47, 0.32);
  }
  function house(side, center, width, levels, peak, id, paint, wall, setback) {
    place(side * (5 + setback), center, (-side * Math.PI) / 2);
    // Lock the original footprint and cantilever independently of detail choices.
    const [d, off] = [
      [7.734, 0.319],
      [7.85, 0.376],
      [7.591, 0.346],
      [7.912, 0.294],
      [7.394, 0.385],
      [8.192, 0.295],
      [7.318, 0.244],
      [8.102, 0.357],
      [7.686, 0.352],
      [6.829, 0.234],
    ][id];
    const w = width,
      b = 3.05,
      h = b + levels * 2.55;
    // Leave enough room for deep timber reveals and a short interior shelf.
    // Stop the backing behind the openings and cut the front skin separately.
    const backingDepth = d - 0.66;
    box('wood', recess, 0, h / 2, -d + backingDepth / 2, w - 0.17, h, backingDepth);
    for (const s of [-1, 1]) {
      box('stone', 0xd3c6af, s * (w / 2 - 0.052), b / 2, -(d + 0.15) / 2, 0.105, b, d - 0.15);
      box(
        'plaster',
        wall,
        s * (w / 2 - 0.052),
        (b + h) / 2,
        (off - d - 0.15) / 2,
        0.105,
        h - b,
        d + off - 0.15,
      );
    }
    function skin(y0, y1) {
      const shape = new T.Shape();
      shape.moveTo(-w / 2, y0);
      shape.lineTo(-w / 2, y1);
      shape.lineTo(w / 2, y1);
      shape.lineTo(w / 2, y0);
      shape.closePath();
      return shape;
    }
    function cut(shape, x, y, width, height) {
      const hole = new T.Path(),
        a = width / 2,
        c = height / 2;
      hole.moveTo(x - a, y - c);
      hole.lineTo(x + a, y - c);
      hole.lineTo(x + a, y + c);
      hole.lineTo(x - a, y + c);
      hole.closePath();
      shape.holes.push(hole);
    }
    const lower = skin(0, b),
      upper = skin(b, h);
    box('stone', 0x928173, 0, 0.23, -d / 2, w + 0.2, 0.46, d + 0.21);
    box('wood', dark, 0, b - 0.039, (off - 0.66) / 2, w, 0.077, off + 0.66);
    const n = Math.floor(w / 2.15),
      step = w / n;
    const door = -w / 2 + step * (id % 2 === 0 ? 0.5 : n - 0.5);
    entry(door, Math.min(1.56, step * 0.6), 0, paint);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + step * (i + 0.5);
      if (Math.abs(x - door) > 0.1) {
        cut(lower, x, 1.62, step * 0.62, 1.61);
        windowBay(x, 1.62, 0, step * 0.62, 1.61, paint, false, true);
      }
      for (let f = 0; f < levels; f++) {
        const y = b + f * 2.55;
        cut(upper, x, y + 1.32, step * 0.397, 1.4);
        windowBay(x, y + 1.32, off, step * 0.397, 1.4, paint, (id + f) % 3 !== 2, true);
        if ((id + f) % 3 === 2)
          for (const s of [-1, 1])
            span(
              x + s * (step * 0.5 - 0.08),
              y + 0.13,
              x + s * step * 0.23,
              y + 1.65,
              off + 0.058,
              0.12,
            );
        else
          for (const s of [-1, 1])
            span(x + s * (step * 0.5 - 0.09), y + 0.11, x + s * 0.21, y + 0.58, off + 0.061, 0.094);
      }
    }
    extrusion(lower, 'stone', 0xd3c6af, 0, 0, -0.235, 0.235);
    extrusion(upper, 'plaster', wall, 0, 0, off - 0.235, 0.235);
    // The ground courses are bedded independently of the timber uprights.
    for (let i = 0; i < 2; i++) {
      const count = Math.round(w / 0.755);
      for (let j = 0; j < count + i; j++) {
        const left = Math.max(-w / 2, -w / 2 + ((j - i * 0.5) * w) / count);
        const right = Math.min(w / 2, -w / 2 + ((j + 1 - i * 0.5) * w) / count);
        if (Math.abs((left + right) / 2 - door) < step * 0.3 + (right - left) / 2) continue;
        dressed(
          'stone',
          0xc6b9a0,
          (left + right) / 2,
          0.121 + i * 0.23,
          0.072,
          right - left - 0.016,
          0.219,
          0.117 + 0.03 * rand(),
        );
      }
    }
    for (let i = 0; i <= n; i++) {
      const x = -w / 2 + step * i;
      beam(x, 1.61, 0.069, 0.195, 2.9, 0.18);
      beam(x, (b + h) / 2, off + 0.047, 0.158, h - b, 0.16);
      box('wood', timber, x, b - 0.4, 0.28, 0.148, 0.135, 0.81, -0.78);
      beam(x, b - 0.13, 0.26, 0.19, 0.23, 0.97);
    }
    for (let i = 0; i <= levels; i++) {
      const y = b + i * 2.55;
      beam(0, y, off + 0.067, w + 0.29, 0.21, 0.215);
      for (const s of [-1, 1]) beam((s * w) / 2, y, (-d + off) / 2, 0.14, 0.2, d + off);
    }
    for (const s of [-1, 1]) {
      for (let j = 0; j < 5; j++)
        beam((s * w) / 2, (b + h) / 2, off - (j * (d + off)) / 4, 0.16, h - b, 0.155);
      for (let j = 0; j < 4; j++) {
        const z = off - ((j + 0.5) * (d + off)) / 4;
        box('wood', dark, s * (w / 2 + 0.05), b + 1.33, z, 0.16, 1.43, 0.92);
        for (const m of [-1, 1])
          beam(s * (w / 2 + 0.12), b + 1.33, z + m * 0.205, 0.08, 1.29, 0.398, 0, paint);
      }
    }
    if (id === 1 || id === 7 || id === 4) balcony(w * 0.64, h - 2.49, off);
    if (id === 3 || id === 5) laundry(w * 0.85, h + 0.13, off + 1.07);
    if (id === 0 || id === 2 || id === 6 || id === 8)
      for (let i = 0; i < n; i++)
        if ((i + id) % 2 === 0)
          flowerbox(-w / 2 + step * (i + 0.5), b + 0.36, off + 0.34, step * 0.56);
    if (id !== 5 && id !== 0)
      ivy((id % 2 === 0 ? 1 : -1) * (w * 0.5 - 0.27), h, off + 0.21, levels * 2.46, 0.42);
    const pitch = Math.atan2(peak, w / 2),
      length = (w / 2 + 0.29) / Math.cos(pitch);
    const shape = new T.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(0, peak);
    shape.lineTo(w / 2, 0);
    shape.closePath();
    extrusion(shape, 'plaster', wall, 0, h, -d, d + off);
    const roofTint = [0x76675a, 0x72716b, 0x865341, 0x556673][id % 4];
    for (const s of [-1, 1]) {
      box(
        'roof',
        roofTint,
        s * (w / 4 + 0.145),
        h + peak / 2 - 0.145 * Math.tan(pitch) + 0.1,
        (off - d) / 2,
        length,
        0.17,
        d + off + 0.85,
        0,
        0,
        -s * pitch,
      );
      // Overlapping courses catch grazing light without per-tile draw calls.
      const rows = Math.round(length / 0.31),
        L = length / rows;
      for (let row = 0; row < rows; row++) {
        const u = (row + 0.5) * L,
          cx = s * (u * Math.cos(pitch) + 0.091 * Math.sin(pitch));
        const cy = h + peak + 0.12 - u * Math.sin(pitch) + 0.093 * Math.cos(pitch);
        const tint = row % 4 === 1 ? 0x745f4f : roofTint;
        box(
          'roof',
          tint,
          cx,
          cy,
          (off - d) * 0.5,
          L + 0.055,
          0.052,
          d + off + 0.85 + rand() * 0.04,
          0,
          0,
          -s * (pitch - 0.086),
        );
      }
      draw(
        pole,
        'iron',
        0x544437,
        s * (w / 2 + 0.32),
        h - 0.31 * Math.tan(pitch) + 0.075,
        (off - d) * 0.5,
        0.17,
        d + off + 0.87,
        0.16,
        Math.PI / 2,
      );
      draw(
        pole,
        'iron',
        0x61493e,
        s * (w / 2 + 0.074),
        h * 0.49,
        off + 0.135,
        0.094,
        h - 0.1,
        0.094,
      );
      for (let j = 0; j < h - 1; j += 1.48)
        draw(
          pole,
          'iron',
          0x99745b,
          s * (w / 2 + 0.075),
          j + 0.59,
          off + 0.135,
          0.125,
          0.068,
          0.125,
        );
      span(
        0,
        h + peak + 0.11,
        s * (w / 2 + 0.32),
        h - 0.32 * Math.tan(pitch) + 0.11,
        off + 0.44,
        0.17,
      );
      span(s * w * 0.43, h + 0.09, 0, h + peak * 0.72, off + 0.04, 0.13);
      for (let j = 0; j < n * 2; j++)
        beam(
          (s * (j + 0.4) * w) / (n * 4),
          h + peak * (1 - (j + 0.4) / (n * 2)) - 0.06,
          off + 0.18,
          0.087,
          0.12,
          0.49,
        );
    }
    beam(0, h + peak * 0.48, off + 0.02, 0.17, peak, 0.16);
    beam(0, h + peak + 0.17, (off - d) / 2, 0.29, 0.23, d + off + 0.97);
    windowBay(0, h + 0.98, off + 0.082, 0.92, 1.18, paint, true);
    chimney(w * (id % 2 ? 0.25 : -0.25), h + peak * 0.64, -d * 0.64);
    if (id % 3 !== 2) sign(door + Math.sign(-door) * 1.19, 3.39, paint, id % 2);
    if (id % 3 === 2) {
      const x = -door * 0.65;
      beam(x, 4.37, off + 0.32, 0.19, 3.16, 0.19);
      beam(x, 5.39, off + 1, 0.18, 0.21, 2.11);
      box('wood', timber, x, 4.88, off + 0.95, 0.11, 0.14, 1.44, -0.69);
      draw(pole, 'iron', 0x584938, x, 5.18, off + 1.78, 0.34, 0.11, 0.34, 0, 0, Math.PI / 2);
      draw(pole, 'wood', 0xcba565, x, 3.76, off + 1.91, 0.031, 2.87, 0.031);
    }
    const lx = door + Math.sign(-door) * 1.18;
    beam(lx, 2.32, 0.27, 0.09, 0.09, 0.65);
    lantern(lx, 2.06, 0.52, 0.224);
    if (id === 6) {
      // The return wall faces the landing, so give it a double cargo door.
      place(5 + setback + d / 2, center + w / 2, 0);
      // Break the long slate roof with two projecting dormers.
      for (const s of [-1, 1]) {
        const x = s * d * 0.226;
        box('plaster', wall, x, h + 1.23, -0.92, 1.47, 1.61, 2.21);
        windowBay(x, h + 1.31, 0.19, 0.96, 1.04, paint, false);
        const triangle = new T.Shape();
        triangle.moveTo(-0.72, 0);
        triangle.lineTo(0, 0.84);
        triangle.lineTo(0.72, 0);
        triangle.closePath();
        extrusion(triangle, 'plaster', wall, x, h + 2, 0.18, 0.11);
        for (const j of [-1, 1]) {
          box('roof', 0x684d3e, x + j * 0.46, h + 2.42, -1.31, 1.42, 0.13, 3.55, 0, 0, -j * 0.832);
          span(x, h + 2.95, x + j * 0.94, h + 1.87, 0.493, 0.13);
          beam(x + j * 0.72, h + 1.23, 0.267, 0.13, 1.71, 0.13);
        }
        beam(x, h + 2, 0.26, 1.78, 0.1, 0.13);
      }
      ivy(-d * 0.43, h, 0.27, 3.73, 0.53);
      for (let j = 0; j < 4; j++) {
        const x = -d / 2 - off + ((j + 0.5) * (d + off)) / 4;
        windowBay(x, b + 1.33, 0.17, 1, 1.34, paint, j % 2 === 1);
        if (j % 2 === 0) flowerbox(x, b + 0.36, 0.5, 1.28);
      }
      box('wood', recess, 0, 1.33, 0.063, 2.94, 2.7, 0.17);
      for (const s of [-1, 1]) {
        windowBay(s * 2.51, 1.69, 0.04, 1.13, 1.22, paint, false);
        beam(s * 1.42, 1.42, 0.17, 0.21, 2.81, 0.28);
        for (let j = 0; j < 6; j++)
          beam(s * (0.126 + j * 0.212), 1.31, 0.15, 0.203, 2.52, 0.083, 0, paint);
        for (const h of [0.34, 2.28]) beam(s * 0.68, h, 0.22, 1.28, 0.17, 0.092);
        span(s * 1.19, 0.43, s * 0.14, 2.2, 0.22, 0.119);
        box('iron', 0xae9879, s * 0.142, 1.24, 0.32, 0.09, 0.23, 0.14);
        for (let i = 0; i < 7; i++)
          box(
            'stone',
            0xe8dcc8,
            s * (d / 2 - 0.2),
            0.205 + 0.41 * i,
            0.06,
            0.39 + (i % 2) * 0.21,
            0.386,
            0.23,
          );
      }
      beam(0, 2.73, 0.21, 3.37, 0.227, 0.33);
      box('stone', 0xb6aa9b, 0, 0.05, 0.26, 3.09, 0.111, 0.57);
      for (let i = 0; i < 9; i++) {
        const x = -d / 2 + (d * i) / 8;
        beam(x, 2.91, 0.25, 0.13, 0.17, 0.67);
        box('wood', timber, x, 2.67, 0.21, 0.1, 0.089, 0.63, -0.83);
      }
    }
  }
  house(-1, 12, 7.9, 1, 3.6, 0, 0x6d8a88, 0xe8dec1, 0.15);
  house(-1, 3.7, 8.45, 2, 3.67, 1, 0x9a5c49, 0xdcb793, 0.4);
  house(-1, -4.56, 7.15, 1, 3.4, 2, 0x607c7b, 0xe7d9b9, 0.16);
  house(-1, 20.81, 9.22, 2, 4.18, 9, 0x685243, 0xd8b676, 0.33);
  finish('Dockside');
  house(-1, -12.3, 8.15, 2, 4.4, 3, 0x937e52, 0xe3dcbd, 0.23);
  house(-1, -21.64, 8.55, 1, 3.7, 4, 0x557270, 0xbaad97, 0.5);
  house(-1, -30.75, 9.4, 2, 4.81, 5, 0x8b4b40, 0xe4cba5, 0.14);
  finish('West market');
  house(1, -15.45, 8.8, 1, 4.42, 6, 0x647675, 0xcbbd98, 0.22);
  house(1, -23.7, 7.42, 2, 3.68, 7, 0x926547, 0xecd4b1, 0.39);
  house(1, -31.69, 8.23, 1, 4.15, 8, 0x546a6a, 0xddd2be, 0.13);
  finish('East market');
  weather(surfaces, streetReflection(root.children));
  place(0, -35, 0);
  const gate = new T.Shape();
  gate.moveTo(-8, 0);
  gate.lineTo(-8, 8);
  gate.lineTo(8, 8);
  gate.lineTo(8, 0);
  gate.lineTo(2.55, 0);
  gate.lineTo(2.55, 3);
  gate.absarc(0, 3, 2.55, 0, Math.PI, false);
  gate.lineTo(-2.55, 0);
  gate.closePath();
  extrusion(gate, 'stone', 0xc3b8aa, 0, 0, -2.4, 2.4);
  // Cut each stone radially. The inner courses return through the full
  // depth of the opening, so the vault holds up when turning back.
  for (let i = 0; i < 23; i++) {
    const a = (i * Math.PI) / 23 + 0.005,
      b = ((i + 1) * Math.PI) / 23 - 0.005;
    const wedge = new T.Shape();
    const key = i === 11;
    const inner = key ? 2.34 : 2.46 + rand() * 0.032;
    const outer = key ? 3.27 : 3.09 + rand() * 0.035;
    wedge.moveTo(inner * Math.cos(a), inner * Math.sin(a));
    wedge.lineTo(outer * Math.cos(a), outer * Math.sin(a));
    wedge.lineTo(outer * Math.cos(b), outer * Math.sin(b));
    wedge.lineTo(inner * Math.cos(b), inner * Math.sin(b));
    wedge.closePath();
    const geom = new T.ExtrudeGeometry(wedge, {
      depth: 1,
      bevelSegments: 1,
      bevelSize: 0.01,
      bevelThickness: 0.012,
    });
    for (const [front, back] of [
      [0.184 + rand() * 0.064, -0.39],
      [-0.434, -1.147],
      [-1.19, -1.986],
      [-2.03, -2.59],
    ]) {
      const lip = key && front > 0 ? 0.078 : 0;
      draw(geom, 'stone', key ? 0xf3ebd8 : 0xd8cdb8, 0, 3, back, 1, 1, front - back + lip);
    }
    geom.dispose();
  }
  for (let i = -7; i <= 7; i++) box('stone', 0xd4d0bf, i, 8.42, -0.39, 0.57, 0.89, 0.76);
  box('stone', 0xb4aa9a, 0, 7.84, -0.1, 16, 0.34, 0.72);
  // Timber watch room over the arch and a raised portcullis.
  box('plaster', 0xc3ac8c, 0, 9.1, -1.06, 5.87, 2.62, 2.94);
  for (let j = -2; j <= 2; j++) {
    const x = j * 1.16;
    windowBay(x, 9.19, 0.446, 0.73, 1.34, 0x6d4f37, false);
    beam(x - 0.58, 9.12, 0.55, 0.14, 2.44, 0.21);
  }
  for (const y of [8.1, 10.33]) beam(0, y, 0.58, 6.22, 0.22, 0.31);
  for (const s of [-1, 1]) {
    box('roof', 0x65493f, 0, 11.11, -1 + s * 1.04, 6.45, 0.26, 2.8, s * 0.738);
    beam(0, 10.16, -1 + s * 2.06, 6.57, 0.17, 0.21);
  }
  beam(0, 12.05, -1, 6.56, 0.22, 0.31);
  for (let i = -7; i <= 7; i++) {
    const x = i * 0.32,
      base = 2.62 + Math.sqrt(6.5 - x * x);
    box('iron', 0x4b4034, x, base + 0.44, -0.35, 0.101, 0.9, 0.12);
    draw(spire, 'iron', 0x665b50, x, base - 0.12, -0.35, 0.17, 0.31, 0.17, Math.PI);
  }
  box('iron', 0x624e37, 0, 5.29, -0.38, 4.5, 0.12, 0.14);
  for (let i = -5; i <= 5; i++) {
    box('stone', 0xaca18b, i * 0.54, 7.59, 0.37, 0.34, 0.59, 0.59);
    box('stone', 0xbeb5a0, i * 0.54, 7.32, 0.202, 0.28, 0.27, 0.42);
  }
  draw(pole, 'stone', 0xe5dbb4, 0, 6.58, 0.19, 1.21, 0.4, 1.21, Math.PI * 0.5);
  draw(pole, 'iron', 0x806430, 0, 6.58, 0.408, 0.96, 0.084, 0.96, Math.PI * 0.5);
  for (let i = 0; i < 8; i++)
    box('iron', 0xdfb963, 0, 6.58, 0.463, 0.072, 0.86, 0.05, 0, 0, i * 0.3927);
  for (const s of [-1, 1]) {
    const x = 3.67 * s;
    for (let j = 0; j < 7; j++) {
      const y = 0.211 + j * 0.425;
      for (const z of [-2.24, -1.55, -0.855, -0.16]) {
        dressed('stone', 0xd9cab5, s * 2.786, y, z, 0.635 + rand() * 0.024, 0.406, 0.671);
      }
      for (let i = 0; i < 3; i++) {
        const width = 0.78 + 0.063 * (j % 2);
        dressed(
          'stone',
          0xcbbfa8,
          s * (3.12 + width * (i + 0.5)),
          y,
          0.013,
          width - 0.016,
          0.405,
          0.081 + 0.048 * rand(),
        );
      }
    }
    for (const z of [0.06, -2.46]) {
      dressed('stone', 0xaa9c86, s * 2.83, 0.204, z, 0.91, 0.4, 0.64);
      dressed('stone', 0xc9bcab, s * 2.83, 0.431, z, 0.82, 0.068, 0.52);
      dressed('stone', 0xdecdb6, s * 2.83, 2.964, z, 0.856, 0.177, 0.554);
    }
    beam(x, 7.36, 0.93, 1.61, 0.102, 0.11);
    for (const side of [-1, 1]) beam(x + 0.5 * side, 7.36, 0.46, 0.11, 0.12, 1.04);
    linen(x, 7.39, 0.99, 1.24, 4.25, 0x992625, true);
    draw(pole, 'iron', 0xa2713c, x, 5.56, 1.076, 0.66, 0.062, 0.66, Math.PI / 2);
    for (let i = 0; i < 8; i++)
      box('iron', 0xf7ca6e, x, 5.56, 1.115, 0.046, 0.754, 0.017, 0, 0, i * 0.3927);
    for (let j = -1; j <= 1; j++) beam(x, 6.88 + j * 0.12, 1.1, 1.22, 0.038, 0.055, 0, 0xf0be64);
    lantern(x, 2.14, 0.84, 0.39);
    beam(x, 2.59, 0.48, 0.13, 0.13, 1.07);
    ivy(x + s * 0.95, 8, 0.83, 4.36, 0.47);
  }
  function tower(x, z, h, w, top) {
    draw(pole, 'stone', 0xd3c6af, x, h / 2, z, w, h, w);
    for (const y of [h - 0.86, h - 0.44, h])
      draw(
        pole,
        'stone',
        0xc2bba9,
        x,
        y,
        z,
        w + 0.33 + 0.2 * (y - h),
        0.26,
        w + 0.33 + 0.2 * (y - h),
      );
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      box(
        'stone',
        0xe0d7c5,
        x + Math.sin(a) * w * 0.45,
        h + 0.43,
        z + Math.cos(a) * w * 0.45,
        w * 0.135,
        0.93,
        0.84,
        0,
        a,
      );
      box(
        'wood',
        recess,
        x + Math.sin(a) * w * 0.49,
        h - 2.5,
        z + Math.cos(a) * w * 0.49,
        0.23,
        1.38,
        0.18,
        0,
        a,
      );
    }
    if (top) {
      draw(spire, 'roof', 0x8d969a, x, h + top / 2 + 0.58, z, w + 0.61, top, w + 0.61);
      draw(pole, 'iron', dark, x, h + top + 1, z, 0.12, 2.3, 0.12);
      box('wood', 0xad3831, x + 0.66, h + top + 1.64, z, 1.36, 0.64, 0.09);
    }
  }
  for (const s of [-1, 1]) tower(s * 4.96, -1.61, 11.53, 4.53, 5.6);
  box('stone', 0xcbbfb3, -6, 6, -29, 44, 12, 13);
  for (let j = -27; j < 16; j += 1.6) box('stone', 0xb7aa9d, j, 12.54, -23, 0.84, 1.2, 1.05);
  tower(-6, -26, 27, 9, 11);
  tower(-15, -24, 21, 6, 8);
  tower(7, -24, 20, 7, 0);
  tower(-26, -19, 16, 6, 7);
  tower(15, -19, 17, 6, 8);
  finish('Gate');
  const lathe = (profile, segments = 24) =>
    new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      segments,
    );
  const band = new T.CylinderGeometry(0.5, 0.5, 1, 48, 1, true);
  const vessel = lathe(
    [
      [0.068, 0],
      [0.095, 0.09],
      [0.092, 0.132],
      [0.057, 0.17],
      [0.036, 0.18],
      [0.036, 0.23],
      [0.045, 0.235],
      [0.045, 0.25],
      [0.027, 0.25],
      [0.027, 0.19],
      [0, 0.17],
    ],
    12,
  );
  const cask = lathe(
    [
      [0.27, 0],
      [0.287, 0.053],
      [0.326, 0.214],
      [0.35, 0.49],
      [0.326, 0.75],
      [0.28, 0.97],
      [0.25, 0.97],
      [0.248, 0.915],
    ],
    24,
  );
  // Through the arch, leave an open lane between the stores and fountain.
  box('wood', recess, 0, 2.42, -22.27, 4.03, 4.97, 0.63);
  for (const s of [-1, 1]) {
    box('stone', 0xd9cbaf, s * 2.28, 3.13, -22, 0.53, 6.26, 0.97);
    for (let i = 0; i < 9; i++)
      beam(s * (0.135 + i * 0.209), 2.37, -21.86, 0.19, 4.7, 0.26, 0, 0x675442);
    for (const y of [0.59, 2.63, 4.12])
      box('iron', 0x493624, s * 0.97, y, -21.67, 1.83, 0.17, 0.12);
    for (let j = 0; j < 4; j++)
      windowBay(s * (j * 2.17 + 3.81), 5, -22.42, 1.22, 2.65, 0x44352a, false);
    linen(s * 2.25, 8, -21.43, 1.28, 4.31, 0xb12d2a, true);
    const X = s * 3.73,
      Z = -14.25 + s * 1.38;
    const dye = s > 0 ? 0x315f62 : 0x9d4a2f;
    for (let j = -3; j <= 3; j++) {
      const tint = j % 2 ? 0xe1c797 : dye;
      box('plaster', tint, X + j * 0.59, 2.74, Z, 0.594, 0.05, 3.02, 0.405);
      linen(X + j * 0.59, 2.17, Z + 1.43, 0.59, 0.3, tint, true);
    }
    for (const j of [-1, 1]) {
      beam(X + j * 1.98, 1.09, Z + 1.29, 0.11, 2.23, 0.11);
      beam(X + j * 1.98, 1.63, Z - 1.29, 0.11, 3.26, 0.11);
      span(X + j * 1.98, 1.6, X + j * 1.44, 2.14, Z + 1.29, 0.09);
      box('wood', timber, X + j * 1.98, 2.66, Z, 0.12, 0.1, 3.01, 0.405);
      for (const h of [0.12, 1.62, 2.06])
        box('iron', dark, X + j * 1.98, h, Z + 1.29, 0.13, 0.06, 0.13);
    }
    beam(X, 2.14, Z + 1.34, 4.22, 0.11, 0.18);
    beam(X, 3.24, Z - 1.29, 4.22, 0.11, 0.13);
    lantern(X + s * 1.62, 1.7, Z + 1.29, 0.2);
    beam(X + s * 1.62, 1.97, Z + 1.29, 0.03, 0.18, 0.03);
    for (let j = 0; j < 4; j++) {
      const cx = X + j * 0.8 - 1.19,
        cz = Z + 0.68 + rand() * 0.18;
      const stack = j === (s > 0 ? 0 : 3) ? 2 : 1;
      for (let k = 0; k < stack; k++) {
        const y = k * 0.7;
        for (let n = -2; n <= 2; n++)
          beam(cx, y + 0.35 + n * 0.135, cz, 0.745, 0.131, 0.76, 0, 0xb38351);
        for (const a of [-1, 1]) {
          beam(cx + a * 0.331, y + 0.35, cz, 0.075, 0.681, 0.807);
          beam(cx, y + 0.35 + a * 0.292, cz + 0.39, 0.74, 0.088, 0.054);
          for (const b of [-1, 1])
            draw(
              pole,
              'iron',
              dark,
              cx + a * 0.32,
              y + 0.35 + b * 0.292,
              cz + 0.423,
              0.028,
              0.025,
              0.028,
              Math.PI / 2,
            );
        }
        span(cx - 0.29, y + 0.11, cx + 0.29, y + 0.59, cz + 0.39, 0.073);
      }
      const h = stack * 0.7;
      if (s < 0) {
        for (let a = -1; a <= 1; a++)
          for (let b = -1; b <= 1; b++) {
            const pottery = j % 2 ? 0xb66036 : 0x4c796b;
            const x = cx + a * 0.22,
              z = cz + b * 0.207;
            draw(vessel, 'pane', pottery, x, h, z, 1, 1 + rand() * 0.25, 1);
          }
      } else {
        for (const a of [-1, 1]) {
          beam(cx, h + 0.064, cz + a * 0.29, 0.68, 0.134, 0.042, 0, 0xc69969);
          beam(cx + 0.32 * a, h + 0.064, cz, 0.046, 0.134, 0.55, 0, 0xc69969);
        }
        for (let n = 0; n < 34; n++) {
          const a = n * 2.4,
            r = 0.041 * Math.sqrt(n);
          draw(
            bud,
            'plaster',
            [0xb62c1c, 0xffb733, 0x9da238, 0xe5ce81][j],
            cx + r * Math.cos(a),
            h + 0.22 - r * 0.51,
            cz + r * Math.sin(a),
            0.128,
            0.117,
            0.128,
          );
        }
      }
    }
    for (const [u, w] of [
      [1.96, -8.6],
      [2.73, -8.32],
      [2.62, -9.13],
    ]) {
      const x = s * u,
        z = w + s * 0.32;
      draw(cask, 'wood', 0xba9066, x, 0, z, 1, 1, 1);
      for (const h of [0.056, 0.219, 0.755, 0.924]) {
        const d = h < 0.1 || h > 0.9 ? 0.614 : 0.677;
        draw(band, 'iron', 0x554c42, x, h, z, d, 0.052, d);
      }
      for (let i = -2; i <= 2; i++)
        beam(x, 0.952, z + i * 0.099, Math.sqrt(0.24 - 0.038 * i * i), 0.031, 0.096, 0, 0xc49866);
    }
  }
  beam(0, 5.14, -21.84, 5.3, 0.69, 0.64);
  for (const s of [-1, 1]) {
    beam(s * 2.8, 2.96, -21.48, 0.11, 0.11, 0.78);
    lantern(s * 2.8, 2.56, -21.26, 0.38);
    draw(pole, 'iron', 0xb48844, s * 0.26, 1.55, -21.59, 0.17, 0.092, 0.17, Math.PI / 2);
    for (let i = 0; i < 3; i++)
      box('stone', 0xe9d9b2, s * 2.28, 5.58 + i * 0.27, -21.94, 0.75 + i * 0.14, 0.18, 1.21);
  }
  finish('Citadel');

  // Separate court batches let the camera cull the small fittings at the quay.
  place(-0.68, -46.69, 0);
  const limestone = 0xf2e0b8,
    bronze = 0xb0884d;
  const turn = (profile, key, tint) => draw(lathe(profile, 48), key, tint, 0, 0, 0, 1, 1, 1);
  turn(
    [
      [1.26, 0],
      [1.26, 0.1],
      [1.2, 0.15],
      [1.2, 0.19],
      [1.14, 0.21],
      [1.14, 0.49],
      [1.2, 0.515],
      [1.2, 0.56],
      [1.25, 0.58],
      [1.25, 0.66],
      [1.22, 0.69],
      [1.06, 0.69],
      [1.03, 0.65],
      [1.03, 0.4],
    ],
    'stone',
    limestone,
  );
  turn(
    [
      [0.38, 0.42],
      [0.38, 0.71],
      [0.34, 0.74],
      [0.31, 0.74],
      [0.31, 0.81],
      [0.22, 0.87],
      [0.187, 1.36],
      [0.29, 1.42],
      [0.29, 1.47],
      [0.42, 1.51],
      [0.54, 1.61],
      [0.55, 1.7],
      [0.61, 1.72],
      [0.61, 1.79],
      [0.56, 1.82],
      [0.46, 1.82],
      [0.46, 1.72],
      [0, 1.72],
    ],
    'stone',
    limestone,
  );
  turn(
    [
      [0.12, 1.7],
      [0.14, 1.83],
      [0.145, 1.86],
      [0.09, 1.91],
      [0.075, 2.04],
      [0.12, 2.1],
      [0, 2.12],
    ],
    'iron',
    bronze,
  );
  for (const [y, r] of [
    [0.192, 1.205],
    [0.536, 1.203],
    [0.787, 0.316],
    [1.46, 0.299],
    [1.754, 0.614],
  ])
    draw(band, 'iron', bronze, 0, y, 0, r * 2 + 0.006, 0.024, r * 2 + 0.006);
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8,
      s = Math.sin(a),
      c = Math.cos(a);
    box('stone', 0xd3b58d, s * 1.135, 0.355, c * 1.135, 0.088, 0.295, 0.048, 0, a);
    draw(bud, 'iron', bronze, s * 1.16, 0.35, c * 1.16, 0.086, 0.123, 0.086, 0, a);
    draw(pole, 'stone', limestone, s * 0.19, 1.121, c * 0.19, 0.069, 0.516, 0.069);
    draw(
      spire,
      'iron',
      0xe4b853,
      s * 0.17,
      2.163 + c * 0.17,
      0,
      0.064,
      i % 2 ? 0.168 : 0.26,
      0.049,
      0,
      0,
      -a,
    );
  }
  draw(new T.SphereGeometry(0.14, 24, 14), 'iron', 0xf8cc78, 0, 2.163, 0, 1, 1, 0.65);
  const clock = { value: 0 };
  root.userData.fountain = (t) => {
    clock.value = t;
  };
  const water = (surfaces.pool = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.082,
    metalness: 0.52,
    envMapIntensity: 2.7,
  }));
  water.onBeforeCompile = (shader) => {
    shader.uniforms.flow = clock;
    shader.vertexShader =
      'varying vec3 basin;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nbasin = position - vec3(-.68,0.,-46.69);',
      );
    shader.fragmentShader =
      'varying vec3 basin; uniform float flow;\n' +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
      #include <normal_fragment_maps>
      vec2 p=basin.xz;
      vec2 q=abs(p);
      float d=min(length(q-vec2(.649)),length(vec2(max(q.x,q.y)-.918,min(q.x,q.y))));
      float ring=sin(128.*d-13.*flow);
      float splash=1.-smoothstep(.012,.122,d);
      float wave=sin(31.*p.x+18.*p.y+2.*flow+ring)+sin(44.*p.y-2.*flow+sin(p.x*34.));
      float jet=sin(78.*basin.y+14.*flow+wave*2.);
      if(basin.y>.62 && basin.y<1.71){
        wave+=jet;
        diffuseColor.rgb*=.81+.39*jet;
      }else{
        diffuseColor.rgb*=.8+.2*smoothstep(.37,.52,length(p));
      }
      normal=normalize(normal+vec3(.064*wave,.05*ring,.072*(ring+jet)));
      diffuseColor.rgb+=vec3(.52,.62,.61)*splash*(.77+.22*ring);
    `,
      );
  };
  for (const [y, r] of [
    [0.59, 1.055],
    [1.78, 0.47],
  ])
    draw(new T.CircleGeometry(r, 64), 'pool', 0x29594e, 0, y, 0, 1, 1, 1, -Math.PI / 2);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4,
      s = Math.sin(angle),
      c = Math.cos(angle);
    draw(
      pole,
      'iron',
      bronze,
      0.596 * s,
      1.663,
      0.596 * c,
      0.107,
      0.174,
      0.107,
      Math.PI / 2,
      0,
      -angle,
    );
    draw(
      pole,
      'iron',
      dark,
      0.685 * s,
      1.663,
      0.685 * c,
      0.067,
      0.009,
      0.067,
      Math.PI / 2,
      0,
      -angle,
    );
    const stream = new T.QuadraticBezierCurve3(
      new T.Vector3(0.665 * s, 1.663, 0.665 * c),
      new T.Vector3(0.792 * s, 1.667, 0.792 * c),
      new T.Vector3(0.918 * s, 0.58, 0.918 * c),
    );
    draw(new T.TubeGeometry(stream, 24, 0.012, 7, false), 'pool', 0x98b6b7, 0, 0, 0, 1, 1, 1);
  }
  finish('Fountain');
  return root;
}
