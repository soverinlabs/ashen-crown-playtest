import * as T from 'three';
import { town } from './town.js';
import { weather, streetReflection } from './facade.js';

const paint = [
  0x6d8a88, 0x9a5c49, 0x607c7b, 0x645846, 0x386674, 0x7e5143, 0x8c7343, 0x5f7150, 0x506473,
  0x7c463e,
];
const lime = [
  0xe8dec1, 0xdcb793, 0xe7d9b9, 0xd8c0a1, 0xd7ceba, 0xe4bd9c, 0xeddac0, 0xe3c891, 0xd8d2bb,
  0xd7ae91,
];
const ids = {
  home: [0, 3, 6, 9, 1, 4],
  store: [0, 1, 3, 6, 7, 9],
  warehouse: [2, 5, 8],
  inn: [1, 4, 7],
};
function variant({ x, z, kind }) {
  // Keep the west market trader and the door on opposite sides of the shop.
  if (x === 20 && z === -37 && kind === 'store') return 6;
  const choices = ids[kind];
  if (!choices) return kind === 'hall' && z > 0 ? 'customs' : kind;
  const hash = Math.imul(Math.round(x * 31), 73856093) ^ Math.imul(Math.round(z * 31), 19349663);
  if (kind === 'home' && x < -15 && z < 54) return 10 + ((hash >>> 0) % 3);
  return choices[(hash >>> 0) % choices.length];
}
export function doorOffset(p) {
  const id = variant(p);
  if (typeof id !== 'number') return 0;
  const bays = p.kind === 'warehouse' ? 4 : 3;
  return (id % 2 ? 1 : -1) * p.w * (0.5 - 0.5 / bays);
}

// Extend the quay's joinery to the working yards and lanes behind each house.
// The western smallholdings are one storey with a loft. Keep door and sill
// dimensions identical to the market kit regardless of overall roof height.
function farmhouse(k, id, w, d) {
  const { place, box, dressed, entry, beam, span, windowBay, flowerbox, draw, pole, chimney } = k;
  const rise = [2.71, 3.05, 2.31][id - 10],
    h = 3.19,
    pitch = Math.atan2(rise, w / 2);
  const tint = paint[id - 10],
    wall = lime[id - 10],
    roof = [0x6f604a, 0x6b5540, 0x654e3b][id - 10];
  place(0, 0, 0);
  box('stone', 0xb3a186, 0, 0.49, 0, w + 0.09, 0.98, d + 0.09);
  box(id === 12 ? 'stone' : 'plaster', wall, 0, (h + 0.98) / 2, 0, w, h - 0.98, d);
  const front = new T.Shape();
  front.moveTo(-w / 2, 0);
  front.lineTo(0, rise);
  front.lineTo(w / 2, 0);
  front.closePath();
  k.extrusion(front, 'plaster', wall, 0, h, -d / 2, d);
  chimney(id === 11 ? 1.67 : -1.67, h + rise * 0.58, -1.58);
  for (const s of [-1, 1]) {
    const run = w / 2 + 0.5;
    box(
      'roof',
      roof,
      (s * run) / 2,
      h + rise + 0.08 - run * 0.5 * Math.tan(pitch),
      0,
      run / Math.cos(pitch),
      0.19,
      d + 1.08,
      0,
      0,
      -s * pitch,
    );
    for (let j = 0; j < 16; j++) {
      const x = (run * (j + 0.5)) / 16;
      box(
        'roof',
        roof,
        s * x,
        h + rise + 0.205 - x * Math.tan(pitch),
        0,
        run / 16 / Math.cos(pitch) + 0.07,
        0.062,
        d + 1.1,
        0,
        0,
        -s * (pitch - 0.105),
      );
    }
  }
  beam(0, h + rise + 0.24, 0, 0.28, 0.21, d + 1.2);
  for (let i = 0; i < 4; i++) {
    const end = i % 2 === 0,
      width = end ? w : d;
    place([0, w / 2, 0, -w / 2][i], [d / 2, 0, -d / 2, 0][i], (i * Math.PI) / 2);
    beam(0, h, 0.07, width + 0.18, 0.18, 0.2);
    for (let j = 0; j < 4; j++) {
      const x = width * (j / 3 - 0.5);
      beam(x, h / 2, 0.045, 0.155, h, 0.16);
      dressed('stone', 0xaea28d, x, 0.28, 0.07, 0.28, 0.56, 0.29);
      if (j === 3) continue;
      const u = (width * (j - 1)) / 3;
      if (i === 0 && j === (id % 2 ? 2 : 0)) {
        entry(u, 1.44, 0.052, tint);
        k.lantern(u - Math.sign(u) * 0.99, 2.18, 0.27, 0.205);
      } else if ((i === 3 && j === 1) || (i === 2 && j === 2)) {
        span(x + 0.06, 1.04, x + width / 3 - 0.06, 3.11, 0.073, 0.13);
        for (let row = 0; row < 4; row++)
          for (let v = 0; v < 9 - row; v++)
            draw(
              pole,
              'wood',
              0x97704d,
              u + (v - 4 + row / 2) * 0.209,
              0.11 + 0.18 * row,
              0.3,
              0.206,
              0.47,
              0.2,
              Math.PI / 2,
            );
      } else {
        windowBay(u, 1.79, 0.043, 1.07, 1.28, tint, j !== 1);
        if (j === 1 && end) flowerbox(u, 1.058, 0.24, 1.25);
      }
    }
    if (end) {
      for (const s of [-1, 1]) {
        span(
          0,
          h + rise + 0.07,
          s * (width / 2 + 0.5),
          h - 0.5 * Math.tan(pitch) + 0.07,
          0.53,
          0.21,
        );
        span(s * 0.7, h + rise * 0.58, s * width * 0.39, h + 0.08, 0.08, 0.14);
      }
      windowBay(0, h + 0.9, 0.03, 0.74, 0.87, tint, true);
    } else {
      k.ivy(i === 1 ? -2.98 : 2.97, h, 0.18, 2.6, 0.48);
      for (let a = -3; a <= 3; a++) beam(a, h - 0.25, 0.28, 0.16, 0.16, 0.64);
    }
  }
}
function dwelling(k, id, w, d) {
  if (id >= 10) return farmhouse(k, id, w, d);
  const { place, box, beam, span, windowBay, ivy, flowerbox, dressed } = k;
  const levels = [0, 3, 6].includes(id) ? 1 : 2,
    h = 3.05 + levels * 2.55,
    peak = 3.25 + 0.31 * (id % 5);
  const tint = paint[id];
  k.house(w, d, levels, peak, id, tint, lime[id]);
  place(0, -d / 2, Math.PI);
  box('stone', 0xd3c6af, 0, 1.525, -0.045, w, 3.05, 0.12);
  box('plaster', lime[id], 0, (3.05 + h) / 2, -0.045, w, h - 3.05, 0.12);
  for (let j = 0; j <= levels; j++) beam(0, 3.05 + j * 2.55, 0.072, w + 0.18, 0.21, 0.18);
  for (const s of [-1, 1]) {
    span(0, h + peak + 0.09, s * (w / 2 + 0.29), h - 0.2, 0.42, 0.19);
    span(0, h + 0.18, s * w * 0.26, h + peak * 0.43, 0.09, 0.14);
  }
  beam(0, h + peak * 0.48, 0.08, 0.17, peak, 0.17);
  const n = d === 9 ? 4 : 3;
  for (let i = 0; i <= n; i++) {
    const x = w * (i / n - 0.5);
    beam(x, h * 0.5, 0.05, 0.16, h, 0.2);
    if (i === n) continue;
    const cx = x + w / (2 * n);
    for (let j = 0; j < levels; j++)
      windowBay(cx, 4.34 + j * 2.55, 0.032, 1.03, 1.23, tint, j === 0);
    if (i === 0) flowerbox(cx, 3.58, 0.22, 1.31);
    if (i === n - 1) k.entry(cx, 1.27, 0.015, tint);
    else windowBay(cx, 1.67, 0.02, 0.93, 1.12, tint, true);
  }
  for (const s of [-1, 1]) {
    place((s * w) / 2, 0, (s * Math.PI) / 2);
    for (const x of [-d * 0.32, d * 0.32]) {
      windowBay(x, 1.69, 0, 1.01, 1.2, tint, true);
      dressed('stone', 0xc3b7a1, x, 0.99, 0.08, 1.34, 0.16, 0.29);
      if (levels === 2) windowBay(x, 6.84, 0.021, 0.94, 1.19, tint, false);
    }
    if (d === 9) {
      box('wood', 0x372720, 0, 1.43, 0.018, 3, 2.86, 0.1);
      for (let i = 0; i < 16; i++) beam((i - 7.5) * 0.177, 1.4, 0.09, 0.17, 2.74, 0.08, 0, tint);
      for (const j of [-1, 1]) {
        span(0.11 * j, 0.33, j * 1.33, 2.48, 0.17, 0.12);
        for (const y of [0.36, 2.42]) box('iron', 0x514137, 0.76 * j, y, 0.21, 1.35, 0.108, 0.05);
      }
      beam(0, 2.88, 0.14, 3.32, 0.19, 0.27);
    } else {
      span(-1.6, 3.17, -0.015, 5.42, 0.08, 0.12);
      span(1.6, 3.17, 0.015, 5.42, 0.08, 0.12);
      if (s === 1) ivy(-d * 0.44, h - 0.1, 0.19, h - 0.65, 0.4);
    }
  }
}

// Lancets with separate stone reveals, lead bars, coloured panes and a sloped sill.
function lancet(k, x, y, width, height) {
  const r = width * 0.5;
  const profile = new T.Shape();
  profile.moveTo(-r, 0);
  profile.lineTo(-r, height);
  profile.lineTo(0, height + r * 1.47);
  profile.lineTo(r, height);
  profile.lineTo(r, 0);
  profile.closePath();
  k.extrusion(profile, 'pane', 0x344a56, x, y, 0.01, 0.058);
  for (const s of [-1, 1]) {
    k.dressed('stone', 0xe2d3b7, x + s * (r + 0.082), y + height * 0.5, 0.108, 0.18, height, 0.237);
    k.dressed(
      'stone',
      0xe2d3b7,
      x + s * (r * 0.5 + 0.043),
      y + height + 0.75 * r,
      0.108,
      0.19,
      1.8 * r + 0.19,
      0.237,
      s * 0.595,
    );
    k.box(
      'pane',
      s === 1 ? 0x82493b : 0x476579,
      x + s * r * 0.48,
      y + height * 0.5,
      0.075,
      0.81 * r,
      height - 0.12,
      0.022,
    );
  }
  for (let j = 0.38; j < height - 0.15; j += 0.58) {
    for (const s of [-1, 1]) {
      k.box('iron', 0x8d784f, x + s * r * 0.5, y + j, 0.112, 0.163, 0.163, 0.027, 0, 0, 0.785);
      k.box('pane', 0xb68d56, x + s * r * 0.5, y + j, 0.13, 0.106, 0.106, 0.018, 0, 0, 0.785);
    }
  }
  for (let a = 0.5; a < height; a += 0.58)
    k.box('iron', 0x463c33, x, y + a, 0.096, width, 0.044, 0.038);
  k.dressed('stone', 0xc8bfab, x, y - 0.08, 0.14, width + 0.56, 0.19, 0.39);
  k.box('iron', 0xd9bf8c, x, y + 0.5 * height, 0.118, 0.077, height + 0.16, 0.07);
}

function landmark(k, kind) {
  const { box, place, dressed, beam, draw, pole, linen } = k;
  if (kind === 'gate') {
    place(0, 1.2, 0);
    k.arch();
    for (const s of [-1, 1]) k.tower(s * 5.09, -1.23, 11.53, 4.53, 5.6);
    return;
  }
  const church = kind === 'church',
    customs = kind === 'customs';
  const h = church ? 11 : customs ? 6.25 : 8.54,
    rise = church ? 6.7 : customs ? 3.5 : 4.4;
  const stone = customs ? 0xb8a28a : 0xd5c9b5,
    heraldry = customs ? 0x396164 : church ? 0x355775 : 0x8e3c2c;
  place(0, 0, 0);
  box('stone', stone, 0, h / 2, 0, 14, h, 12);
  const gable = new T.Shape();
  gable.moveTo(-7, 0);
  gable.lineTo(0, rise);
  gable.lineTo(7, 0);
  gable.closePath();
  k.extrusion(gable, church ? 'stone' : 'plaster', stone, 0, h, -6, 12);
  const pitch = Math.atan2(rise, 7);
  for (const s of [-1, 1]) {
    box(
      'roof',
      customs ? 0x975e45 : 0x5e6770,
      s * 3.7,
      h + rise / 2 - 0.2 * Math.tan(pitch) + 0.11,
      0,
      7.4 / Math.cos(pitch),
      0.22,
      13.01,
      0,
      0,
      -s * pitch,
    );
    for (let j = 0; j < 20; j++) {
      const a = (j + 0.5) * 0.37;
      box(
        'roof',
        customs ? 0x975e45 : 0x5e6770,
        s * a,
        h + rise - a * Math.tan(pitch) + 0.25,
        0,
        0.37 / Math.cos(pitch) + 0.045,
        0.065,
        13.04,
        0,
        0,
        -s * (pitch - 0.088),
      );
    }
  }
  beam(0, h + rise + 0.27, 0, 0.43, 0.28, 13.27);
  for (let i = 0; i < 4; i++) {
    const end = i % 2 === 0,
      w = end ? 14 : 12;
    place([0, 7, 0, -7][i], [6, 0, -6, 0][i], (i * Math.PI) / 2);
    for (const [y, thick] of [
      [0.27, 0.54],
      [3.08, 0.17],
      [h - 0.36, 0.22],
      [h, 0.31],
    ])
      dressed('stone', 0xc3b49e, 0, y, 0.045, w + 0.28, thick, 0.31);
    for (let a = 0; a <= 4; a++) {
      const x = ((a - 2) * (w - 0.65)) / 4;
      const base = i === 0 && a === 2 ? 3.12 : 0;
      dressed('stone', 0xc6b399, x, (h + base) / 2, 0.162, 0.52, h - base, 0.35);
      for (const y of [0.38, 2.97, h - 0.55])
        if (y > base) dressed('stone', 0xdbcdb6, x, y, 0.206, 0.66, 0.26, 0.45);
      if (a < 4) {
        const cx = x + (w - 0.65) / 8;
        // The outer windows give way to the two projecting council towers.
        if (!church && Math.abs(cx) > 3.5 && ((customs && i === 2) || (!customs && i === 0)))
          continue;
        lancet(k, cx, 3.66, customs ? 1.12 : 1.46, h - 5.02);
        if (i !== 0 || Math.abs(cx) > 2.2) k.windowBay(cx, 1.71, 0.037, 1.16, 1.44, heraldry, true);
      }
    }
    if (i === 0) {
      k.entry(0, 1.85, 0.082, heraldry);
      if (church) {
        // The brass door plate repeats the rose window above the entrance.
        draw(pole, 'iron', 0xce9a4e, 0, 1.55, 0.225, 0.648, 0.036, 0.648, Math.PI / 2);
        draw(pole, 'iron', 0x303a48, 0, 1.55, 0.244, 0.561, 0.014, 0.561, Math.PI / 2);
        for (let j = 0; j < 6; j++)
          box('iron', 0xe5b871, 0, 1.55, 0.257, 0.025, 0.564, 0.018, 0, 0, (j * Math.PI) / 6);
        draw(pole, 'iron', 0xdeb274, 0, 1.55, 0.265, 0.179, 0.043, 0.179, Math.PI / 2);
      }
      dressed('stone', 0xe4ccac, 0, 2.77, 0.246, 3.43, 0.24, 0.445);
      dressed('stone', 0xc4af90, 0, 2.937, 0.276, 3.68, 0.096, 0.508);
      for (const s of [-1, 1]) {
        for (let j = 0; j < 8; j++)
          dressed(
            'stone',
            j % 2 ? 0xccc1aa : 0xbba685,
            s * 1.25,
            0.161 + j * 0.331,
            0.141,
            0.354,
            0.328,
            0.34,
          );
        dressed('stone', 0xdacdb1, s * 1.25, 0.24, 0.163, 0.504, 0.48, 0.437);
        dressed('stone', 0xdacdb1, s * 1.25, 2.51, 0.163, 0.51, 0.25, 0.437);
        dressed('stone', 0xb9a281, s * 1.25, 2.366, 0.163, 0.426, 0.064, 0.39);
      }
      k.ivy(-3.66, 3.1, 0.26, 2.71, 0.37);

      for (const s of [-1, 1]) {
        k.lantern(s * 1.25, 2.04, 0.413, 0.21);
        linen(s * 3.32, h - 0.47, 0.49, 0.97, h - 3.67, heraldry, true);
      }
    }
    if (end) {
      for (const s of [-1, 1]) k.span(0, h + rise + 0.13, s * 7.31, h - 0.06, 0.49, 0.23);
      if (church) {
        for (const [r, t, z] of [
          [1.91, 0xe3d7b9, 0.1],
          [1.68, 0x394656, 0.18],
          [0.56, 0x995e37, 0.24],
        ])
          draw(pole, 'stone', t, 0, h + 2.42, z, r * 2, 0.15, r * 2, Math.PI / 2);
        for (let j = 0; j < 12; j++)
          beam(0, h + 2.42, 0.33, 0.088, 3.37, 0.072, (j * Math.PI) / 6, 0xcbbb97);
      } else {
        for (const s of [-1, 1]) {
          k.span(s * 4.99, h + 0.15, 0, h + rise * 0.77, 0.09, 0.2);
          k.windowBay(s * 1.2, h + 1.13, 0.038, 0.95, 1.24, heraldry, false);
        }
      }
    }
    if (i === 1 || i === 3) k.ivy(-5.56, h, 0.43, h - 0.48, 0.75);
  }
  place(0, 0, 0);
  if (church) {
    const spire = new T.ConeGeometry(0.5, 1, 8);
    box('stone', 0xd0c2ad, 0, 16, -2.12, 4.91, 9, 4.91);
    for (const y of [17.66, 20.54]) box('stone', 0xe0d3bc, 0, y, -2.12, 5.39, 0.34, 5.39);
    draw(spire, 'roof', 0x4c5b66, 0, 25.4, -2.12, 7.67, 9.6, 7.67, 0, Math.PI / 8);
    draw(pole, 'iron', 0xe1b269, 0, 30.64, -2.12, 0.17, 2.37, 0.17);
    box('iron', 0xe1b269, 0, 30.98, -2.12, 1.29, 0.14, 0.18);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      place(2.455 * Math.sin(a), -2.12 + 2.455 * Math.cos(a), a);
      for (const x of [-1.37, 0, 1.37]) lancet(k, x, 18.06, 0.73, 1.58);
    }
  } else if (customs) {
    k.tower(-4.94, -3.74, 12.8, 4.13, 0);
    k.tower(4.94, -3.74, 12.8, 4.13, 0);
  } else for (const s of [-1, 1]) k.tower(s * 5.38, 4.46, 13.47, 3.38, 5.4);
}

// Keep the large faces of the actual model for distant streets. Copy only
// surviving vertices into one indexed surface, shared by every use of this kit.
function distant(meshes, materials, material) {
  const positions = [],
    colors = [],
    normals = [],
    indices = [];
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  for (const mesh of meshes) {
    const { position: p, normal: n, color: t } = mesh.geometry.attributes;
    const idx = mesh.geometry.index.array,
      used = new Int32Array(p.count).fill(-1);
    const scale =
      mesh.material === materials.wood
        ? 0.55
        : mesh.material === materials.stone
          ? 0.7
          : mesh.material === materials.roof
            ? 0.66
            : 0.85;
    for (let j = 0; j < idx.length; j += 3) {
      a.fromBufferAttribute(p, idx[j]);
      b.fromBufferAttribute(p, idx[j + 1]).sub(a);
      c.fromBufferAttribute(p, idx[j + 2]).sub(a);
      if (b.cross(c).lengthSq() < 0.005) continue;
      for (let l = j; l < j + 3; l++) {
        const i = idx[l];
        if (used[i] < 0) {
          used[i] = positions.length / 3;
          positions.push(p.getX(i), p.getY(i), p.getZ(i));
          normals.push(n.getX(i), n.getY(i), n.getZ(i));
          colors.push(t.getX(i) * scale * 0.72, t.getY(i) * scale * 0.72, t.getZ(i) * scale * 0.72);
        }
        indices.push(used[i]);
      }
    }
  }
  const g = new T.BufferGeometry();
  for (const [key, data] of [
    ['position', positions],
    ['normal', normals],
    ['color', colors],
  ])
    g.setAttribute(key, new T.Float32BufferAttribute(data, 3));
  g.setIndex(indices);
  const m = new T.Mesh(g, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

export function blocks(scene, mats, cargo, plots) {
  const k = town(new T.Group(), mats, cargo, true);
  const templates = new Map(),
    rows = [];
  const distantSurface = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.91 });
  const group = new T.Group();
  group.name = 'Aulon and South Docks';
  scene.add(group);
  for (const p of plots) {
    const key = variant(p),
      domestic = typeof key === 'number';
    const w = domestic ? (p.kind === 'warehouse' ? 10 : 7.8) : p.w,
      d = domestic ? (p.kind === 'warehouse' ? 9 : 7) : p.d;
    let template = templates.get(key);
    if (!template) {
      if (domestic) dwelling(k, key, w, d);
      else landmark(k, key);
      k.finish(String(key));
      const near = new T.Group();
      near.add(...k.root.children.slice());
      const far = distant(near.children, k.surfaces, distantSurface);
      template = { near, far };
      templates.set(key, template);
    }
    const building = new T.Group(),
      near = template.near.clone(),
      far = template.far.clone();
    building.name = p.kind + ' ' + p.x + ',' + p.z;
    building.position.set(p.x, 0, p.z);
    building.rotation.y = p.yaw;
    building.scale.set(p.w / w, 1, p.d / d);
    building.add(near, far);
    group.add(building);
    near.visible = false;
    rows.push({ p, near, far, building, limit: domestic ? 30 : 48 });
  }
  weather(k.surfaces, streetReflection(Array.from(templates.values(), (t) => t.far)));
  return function update(cam, t = 0) {
    k.clock.value = t;
    const eye = cam.position || cam;
    for (const { p, near, far, building, limit } of rows) {
      const d2 = (eye.x - p.x) ** 2 + (eye.z - p.z) ** 2;
      building.visible = d2 < 210 ** 2;
      near.visible = d2 < (limit + (near.visible ? 3 : 0)) ** 2;
      far.visible = !near.visible;
    }
  };
}
