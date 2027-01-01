import { fitRoof, roofUse } from './regionalRoofs.js';
import { cottages, dx, dz, end } from './corridor.js';
import * as T from 'three';
import { sabrathaHouse, sabrathaStyle } from './sabrathaHouse.js';
import { town } from './town.js';
import { weather, streetReflection, distantMasonry } from './facade.js';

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
function variant({ x, z, kind, cottage, frontage }) {
  if (cottage) {
    const id = cottages[cottage].id;
    return frontage === 'garden' || frontage === 'shade' ? (id === 11 ? 10 : 11) : id;
  }
  if (z >= end) {
    x -= dx;
    z -= dz;
  }
  // Keep the west market trader and the door on opposite sides of the shop.
  if (x === 20 && z === -37 && kind === 'store') return 6;
  const choices = ids[kind];
  if (!choices) return kind === 'hall' && z > 0 ? 'customs' : kind;
  const hash = Math.imul(Math.round(x * 31), 73856093) ^ Math.imul(Math.round(z * 31), 19349663);
  if (kind === 'home' && x < -15 && z < end && (z < 54 || z > 90)) return 10 + ((hash >>> 0) % 3);
  return choices[(hash >>> 0) % choices.length];
}
export function doorOffset(p) {
  if (p.village === 'sabratha') return 0;
  const id = variant(p);
  if (typeof id !== 'number') return 0;
  const bays = p.kind === 'warehouse' ? 4 : 3;
  return (id % 2 ? 1 : -1) * p.w * (0.5 - 0.5 / bays);
}

// Extend the quay's joinery to the working yards and lanes behind each house.
// The western smallholdings are one storey with a loft. Keep door and sill
// dimensions identical to the market kit regardless of overall roof height.
function farmhouse(k, id, w, d, type, frontage, use) {
  const { place, box, dressed, entry, beam, span, windowBay, flowerbox, draw, pole, chimney } = k;
  const style = cottages[type];
  const across = style?.across;
  const garden = frontage === 'garden',
    shade = frontage === 'shade';
  const rise = (style?.rise ?? [2.71, 3.05, 2.31][id - 10]) + (garden ? -0.32 : shade ? 0.46 : 0),
    h = type === 'press' ? 5.52 : type === 'saw' ? 3.85 : 3.19,
    width = across ? d : w,
    length = across ? w : d,
    pitch = Math.atan2(rise, width / 2);
  const tint = garden ? paint[5] : shade ? paint[4] : (style?.tint ?? paint[id - 10]),
    wall = garden ? lime[3] : shade ? lime[8] : (style?.wall ?? lime[id - 10]),
    roof = shade
      ? 0x524d48
      : garden
        ? 0x795037
        : (style?.roof ?? [0x6f604a, 0x6b5540, 0x654e3b][id - 10]);
  place(0, 0, 0);
  box('stone', 0xb3a186, 0, 0.49, 0, w + 0.09, 0.98, d + 0.09);
  box(
    type === 'cellar' || (!type && id === 12) ? 'stone' : 'plaster',
    wall,
    0,
    (h + 0.98) / 2,
    0,
    w,
    h - 0.98,
    d,
  );
  // Turn only the roof frame. Doors stay aligned with the ground and menu anchors.
  if (across) place(0, 0, Math.PI / 2);
  const front = new T.Shape();
  front.moveTo(-width / 2, 0);
  front.lineTo(0, rise);
  front.lineTo(width / 2, 0);
  front.closePath();
  k.extrusion(front, 'plaster', wall, 0, h, -length / 2, length);
  chimney(id === 11 ? 1.67 : -1.67, h + rise * 0.58, -1.58);
  for (const s of [-1, 1]) {
    const run = width / 2 + 0.5;
    box(
      'roof',
      roof,
      (s * run) / 2,
      h + rise + 0.08 - run * 0.5 * Math.tan(pitch),
      0,
      run / Math.cos(pitch),
      0.19,
      length + 1.08,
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
        length + 1.1,
        0,
        0,
        -s * (pitch - 0.105),
      );
    }
  }
  beam(0, h + rise + 0.24, 0, 0.28, 0.21, length + 1.2);
  fitRoof(k, use, h + rise);
  for (let i = 0; i < 4; i++) {
    const end = i % 2 === 0,
      gable = across ? !end : end,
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
        if ((j === 1 || (garden && i === 2)) && end) flowerbox(u, 1.058, 0.24, 1.25);
      }
    }
    if (type === 'press') {
      beam(0, 3.08, 0.1, width + 0.26, 0.22, 0.28);
      for (const j of [-1, 0, 1]) windowBay((j * width) / 3, 4.3, 0.04, 1, 1.34, tint, true);
      if (i === 0) {
        // Carved brackets carry a shallow gallery above the press doors.
        beam(0, 3, 0.55, w + 0.18, 0.18, 1.15);
        for (let j = -6; j <= 6; j++) {
          const x = (j * w) / 12;
          beam(x, 3.5, 1.05, 0.08, 0.92, 0.08);
          if (j % 2 === 0) beam(x, 2.83, 0.54, 0.16, 0.18, 1.13);
        }
        beam(0, 3.96, 1.05, w + 0.15, 0.12, 0.13);
        for (const x of [-1.8, 1.8]) flowerbox(x, 3.74, 1.19, 1.65);
      }
    }
    if (type === 'saw' || type === 'timber') {
      for (const side of [-1, 1]) {
        const a = (side * width) / 2;
        span(a, h - 1.04, a - side * 0.88, h - 0.04, 0.155, 0.14);
      }
    }
    if (gable) {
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
      if (type === 'loft' || type === 'saw') {
        // Vented drying lofts and shuttered timber loading hatches.
        box('wood', 0x36241d, 0, h + 0.95, 0.04, 1.56, 1.75, 0.12);
        for (let j = 0; j < 10; j++) {
          if (type === 'loft') beam(0, h + 0.18 + j * 0.17, 0.16, 1.44, 0.095, 0.16, 0, tint);
          else beam((j - 4.5) * 0.144, h + 0.95, 0.13, 0.136, 1.62, 0.12, 0, tint);
        }
        for (const s of [-1, 1]) beam(s * 0.8, h + 0.95, 0.16, 0.14, 1.9, 0.17);
        beam(0, h + 1.87, 0.16, 1.95, 0.17, 0.24);
        if (type === 'saw') {
          span(-0.67, h + 0.21, 0.67, h + 1.65, 0.22, 0.12);
          beam(0, h + 2.4, 0.62, 0.18, 0.21, 1.72);
          draw(pole, 'iron', 0x42382c, 0, h + 2.23, 1.29, 0.29, 0.12, 0.29, 0, 0, Math.PI / 2);
        }
      } else windowBay(0, h + 0.9, 0.03, 0.74, 0.87, tint, true);
    } else {
      if (!end || type === 'cellar')
        k.ivy(
          type ? (i === 0 || i === 1 ? -1 : 1) * (width / 2 - 0.23) : i === 1 ? -2.98 : 2.97,
          h,
          0.18,
          2.6,
          0.48,
        );
      for (let a = -3; a <= 3; a++) beam(a, h - 0.25, 0.28, 0.16, 0.16, 0.64);
    }
  }
}
function dwelling(k, id, w, d, kind, type, frontage, use) {
  if (id >= 10) return farmhouse(k, id, w, d, type, frontage, use);
  const { place, box, beam, span, windowBay, ivy, flowerbox, dressed } = k;
  // Alternate low eaves, merchant houses and tall granaries within the shared kit.
  const levels =
      kind === 'warehouse' || (id === 1 && kind !== 'inn') ? 3 : [0, 3, 6].includes(id) ? 1 : 2,
    h = 3.05 + levels * 2.55,
    peak = [3.25, 4.8, 4.12, 4.95, 4.49, 5, 3.56, 3.9, 5.65, 5.28][id];
  const tint = paint[id];
  k.house(w, d, levels, peak, id, tint, lime[id]);
  fitRoof(k, use, h + peak);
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
      for (let j = 1; j < levels; j++)
        windowBay(x, 4.29 + j * 2.55, 0.021, 0.94, 1.19, tint, false);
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

// The same creased profile as the sacks under the waterfront stalls.
// Bake once at unit scale, then fit each load to its own space along the wall.
const grainBag = new T.LatheGeometry(
  [
    [0.7, 0],
    [1, 0.08],
    [1.02, 0.36],
    [0.93, 0.65],
    [0.68, 0.78],
    [0.22, 0.86],
    [0.45, 1],
    [0, 0.96],
  ].map((p) => new T.Vector2(...p)),
  18,
);
const folds = grainBag.attributes.position;
for (let i = 0; i < folds.count; i++) {
  const u = i % 8,
    v = (Math.floor(i / 8) * Math.PI) / 9;
  const r = 1 + (0.052 + 0.026 * u) * Math.sin(v * 7 + u * 0.32) + 0.046 * Math.cos(4 * v + u);
  folds.setXYZ(
    i,
    folds.getX(i) * r + 0.15 * Math.sin(u * 0.4),
    folds.getY(i) * (1 + 0.027 * Math.sin(4 * v)),
    folds.getZ(i) * r,
  );
}
grainBag.computeVertexNormals();
const bulb = new T.SphereGeometry(0.5, 6, 4);
const jug = new T.LatheGeometry(
  [
    [0, 0],
    [0.077, 0],
    [0.121, 0.086],
    [0.128, 0.148],
    [0.108, 0.208],
    [0.052, 0.245],
    [0.048, 0.303],
    [0.067, 0.317],
    [0.067, 0.338],
    [0.046, 0.338],
    [0.035, 0.293],
    [0, 0.28],
  ].map((p) => new T.Vector2(...p)),
  12,
);
const glaze = [0x954e38, 0x49766c, 0xb28a4e, 0x784738];

// Leave the full doorway and lane free. The cabinet, bench or casks sit
// within the wall collision margin. Cloth and brackets start above head height.
function shopfront(k, id, w, d, kind, type, frontage) {
  const { place, box, beam, draw, span, pole, lantern } = k;
  const side = id % 2 ? -1 : 1;
  const bay = w / (d === 9 ? 4 : 3);
  const inn = kind === 'inn',
    shop = kind === 'store',
    depot = kind === 'warehouse';
  const x = (side * bay) / 2,
    dye = paint[id % 10];
  function sack(a, h, c) {
    draw(grainBag, 'plaster', c, a, 0.017, 0.331, 0.195, h, 0.174);
    draw(pole, 'wood', 0x644324, a + 0.026, 0.017 + 0.86 * h, 0.331, 0.109, 0.022, 0.106);
  }
  function pottery(a, y, z, h, tone) {
    draw(jug, 'pane', glaze[tone % 4], a, y, z, 1, h, 1);
    for (const b of [0.139, 0.161])
      draw(pole, 'plaster', 0xe0bd85, a, y + b * h, z, 0.258, 0.009 * h, 0.258);
    draw(pole, 'wood', 0x382720, a, y + 0.299 * h, z, 0.081, 0.006, 0.081);
  }
  function herbs(a, y, z, garlic) {
    draw(pole, 'wood', 0x875b35, a, y + 0.19, z, 0.015, 0.4, 0.015);
    for (let i = 0; i < 9; i++) {
      const t = i * 2.4,
        u = Math.cos(t),
        v = Math.sin(t);
      draw(
        bulb,
        'plaster',
        [0x4f602e, 0x697940, 0x968c48][i % 3],
        a + 0.084 * u,
        y + 0.135,
        z + 0.084 * v,
        0.068,
        0.334,
        0.037,
        0.47 * v,
        0,
        -0.47 * u,
      );
      if (garlic)
        draw(
          bulb,
          'plaster',
          i % 2 ? 0xeac590 : 0xd6c092,
          a + 0.047 * u,
          y + 0.023 * i - 0.125,
          z + 0.045 * v,
          0.09,
          0.108,
          0.091,
        );
    }
    draw(pole, 'wood', 0xaa8458, a, y + 0.035, z, 0.133, 0.038, 0.133);
  }
  place(0, d / 2, 0);
  if (id >= 10) {
    verge(w, -side * bay);
    if (frontage === 'shade') canopy(side * bay * 0.52, bay * 1.71, 9, cottages[type].tint);
    if (frontage === 'garden' || frontage === 'vines') {
      // A shallow wall trellis inside the same collision margin as the barrels.
      for (const s of [-1, 1]) {
        const edge = s * (w / 2 - 0.23);
        beam(edge, 1.46, 0.29, 0.092, 2.92, 0.095);
        k.ivy(edge, 2.87, 0.32, 2.6, 0.42);
      }
      for (let i = 0; i < 3; i++) beam(0, 2.64 + i * 0.13, 0.28, w, 0.058, 0.06);
      for (let i = -3; i <= 3; i++)
        k.ivy((i * w) / 8, 2.95, 0.31, 0.34 + 0.14 * Math.cos(i * 3), 0.5);
    }
    if (frontage === 'garden') {
      barrel(side * bay, 0.23, 0.78, 3);
      sack(side * (bay - 0.61), 0.65, 0xc49c63);
      return;
    }
    if (type === 'saw' || type === 'timber') {
      for (let j = 0; j < 8; j++)
        beam(
          side * bay,
          0.05 + j * 0.102,
          0.29,
          2.06 - 0.07 * (j % 3),
          0.095,
          0.46,
          0,
          j % 2 ? 0xb58458 : 0x8f643f,
        );
      return;
    }
    if (type === 'press' || type === 'cellar') {
      for (let j = 0; j < 3; j++)
        barrel(side * (bay + 0.46 - j * 0.56), 0.25, 0.96 - j * 0.07, j === 0 ? 1 : null);
      return;
    }
    if (type === 'fruit' || type === 'loft') {
      for (const x of [bay - 0.47, bay + 0.38]) {
        for (let i = 0; i < 4; i++)
          beam(side * x, 0.06 + i * 0.115, 0.3, 0.79, 0.093, 0.5, 0, 0xaa7950);
        for (let j = -2; j <= 2; j++)
          for (let l = -1; l <= 1; l++)
            draw(
              bulb,
              'plaster',
              (j + l) % 3 ? 0xb64424 : 0xd7a33b,
              side * x + j * 0.132,
              0.47 + 0.035 * Math.cos(j + l),
              0.3 + l * 0.135,
              0.14,
              0.14,
              0.14,
            );
      }
      herbs(side * bay, 2.61, 0.16, true);
      return;
    }
    barrel(side * bay, 0.239, 0.825);
    sack(side * (bay - 0.59), 0.69, 0xd2b986);
    if (id !== 11) sack(side * (bay - 1.05), 0.51, 0xa08557);
    herbs(side * bay, 2.61, 0.16, id === 10);
    return;
  }
  function canopy(x, width, strips, dye) {
    const y = 2.64;
    // Striped, curved canvas over the display. Its back is fastened just
    // beneath the projecting storey, with a scalloped edge on the outer rail.
    for (let i = 0; i < strips; i++) {
      const a = x + width * ((i + 0.5) / strips - 0.5);
      const tint = i % 2 ? (inn ? 0xc79b50 : 0xede0b6) : dye;
      const canvas = new T.PlaneGeometry(1, 1, 2, 5);
      const { position: p, uv } = canvas.attributes;
      for (let j = 0; j < p.count; j++) {
        const f = 1 - uv.getY(j);
        p.setXYZ(
          j,
          (p.getX(j) * width) / strips,
          y + 0.315 * (1 - f) - 0.057 * Math.sin(f * Math.PI),
          0.17 + f * 0.993,
        );
        uv.setX(j, uv.getX(j) + 4);
      }
      canvas.computeVertexNormals();
      draw(canvas, 'cloth', tint, a, 0, 0, 1, 1, 1);
      // Match the town kit's heraldic hem at the much smaller scale of a stripe.
      const hem = new T.PlaneGeometry(1, 1, 8, 2);
      const { position: hp, uv: ht } = hem.attributes;
      for (let j = 0; j < hp.count; j++) {
        const u = hp.getX(j),
          v = 1 - ht.getY(j);
        hp.setXYZ(
          j,
          (u * width) / strips,
          (-0.221 + 0.21 * u * u * v) * v,
          v * (0.041 + 0.016 * Math.cos(19 * u) + 0.009 * Math.sin(12 * u + v)),
        );
        ht.setX(j, ht.getX(j) + 4);
      }
      hem.computeVertexNormals();
      draw(hem, 'cloth', tint, a, y, 1.164, 1, 1, 1);
    }
    beam(x, y - 0.019, 1.126, width + 0.11, 0.058, 0.058);
    for (const s of [-1, 1]) {
      const a = x + s * width * 0.479;
      box('wood', 0x674531, a, 2.75, 0.645, 0.077, 0.081, 1.13, 0.307);
      box('iron', 0x4b3930, a, 2.464, 0.614, 0.054, 0.054, 1.14, -0.279);
      beam(a, 2.528, 0.135, 0.095, 0.64, 0.143);
    }
  }
  if (shop || inn) {
    canopy(x, bay * 1.79, 9, dye);
    for (const sign of [-1, 1]) {
      const a = x + sign * bay * 0.784;
      beam(a, 2.693, 0.507, 0.06, 0.067, 0.909);
      if (inn || id === 0 || id === 6) herbs(a, 2.311, 0.475, sign > 0 || !inn);
      else if (id === 1 || id === 7)
        k.linen(a, 2.692, 0.327, 0.399, 1.35, sign > 0 ? 0xb69348 : dye, true);
    }
  }

  // Set a broken course of pale flagstones beneath the overhang. Keep the
  // doorstep clear so that the worn threshold remains visible.
  function verge(width, door) {
    const n = Math.ceil(width / 0.73);
    for (let j = 0; j < n; j++) {
      const a = width * ((j + 0.5) / n - 0.5);
      if (Math.abs(a - door) < 1.16) continue;
      const wear = Math.sin(id * 23 + j * 17);
      const depth = 0.64 + wear * 0.061;
      k.dressed(
        'stone',
        wear < 0 ? 0xae9d84 : 0xc7bba2,
        a,
        -0.038 + wear * 0.005,
        0.1 + depth / 2,
        width / n - 0.016,
        0.116,
        depth,
      );
    }
  }
  verge(w, -side * (d === 9 ? 1.5 : 1) * bay);
  function barrel(a, r, h, jugTone = null) {
    if (jugTone !== null) pottery(a, h + 0.016, 0.298, 1, jugTone);
    const base = 0x895736;
    draw(pole, 'wood', base, a, h * 0.5, 0.298, r * 2, h, r * 2);
    for (const v of [0.1, 0.32, 0.76, 0.9])
      draw(pole, 'iron', 0x584f44, a, h * v, 0.298, r * 2 + 0.021, 0.039, r * 2 + 0.021);
    draw(pole, 'wood', 0xb9926e, a, h + 0.004, 0.298, r * 1.78, 0.018, r * 1.78);
    for (let j = -2; j <= 2; j++)
      beam(
        a + j * r * 0.29,
        h + 0.014,
        0.298,
        0.007,
        0.004,
        r * 1.73 * Math.sqrt(1 - (j * 0.29) ** 2),
      );
  }
  if (shop) {
    const l = bay * 1.53;
    // Patterned runners fold over the shop counter, leaving its ironwork exposed.
    const runner = x + ((id % 3) - 1) * l * 0.274;
    k.linen(runner, 0.764, 0.571, l * 0.248, 0.541, dye, true);
    box('wood', dye, runner, 0.765, 0.449, l * 0.248, 0.009, 0.244);
    box('wood', 0x533426, x, 0.326, 0.266, l, 0.65, 0.422);
    for (let i = 0; i < 17; i++)
      beam(
        x + ((i - 8) * l) / 17,
        0.338,
        0.486,
        l / 17 - 0.009,
        0.645,
        0.051,
        0,
        i % 3 ? 0xaa6844 : 0x965239,
      );
    for (const y of [0.064, 0.647]) beam(x, y, 0.498, l + 0.087, 0.103, 0.088);
    for (const sign of [-1, 1])
      for (const y of [0.18, 0.47])
        box('iron', 0x49382d, x + sign * l * 0.39, y, 0.523, 0.083, 0.33, 0.035);
    beam(x, 0.723, 0.292, l + 0.12, 0.08, 0.545);
    const hues = [0x9d3d29, 0xc99240, 0x36504a, 0x805c31, 0xc1ab79, 0x75423c];
    const fruit = id === 6 || id === 0;
    const textile = id === 1 || id === 7;
    const apple = fruit && new T.IcosahedronGeometry(0.5, 0);
    sack(side * (w / 2 - 0.278), 0.687, 0xcbaf76);
    if (fruit) sack(-side * 1.01, 0.629, 0xab905c);
    for (let j = 0; j < 3; j++) {
      const c = x + (j - 1) * l * 0.312;
      beam(c, 0.798, 0.301, l * 0.303, 0.068, 0.43, 0, 0x855431);
      if (fruit) {
        for (const side of [-1, 1]) {
          beam(c, 0.874, 0.301 + side * 0.198, l * 0.301, 0.092, 0.026, 0, 0xbd8350);
          beam(c + side * l * 0.142, 0.874, 0.301, 0.037, 0.092, 0.386, 0, 0xbd8350);
        }
        const palette = [0xb13922, 0xd69131, 0x849032, 0xa62f17, 0xe2a426, 0x769136];
        for (let r = 0; r < 3; r++)
          for (let i = 0; i < 8 - (r === 2); i++) {
            const pile = r === 2;
            const f = Math.sin(i * 13 + j * 8 + r * 37);
            draw(
              apple,
              'plaster',
              palette[j + ((i + r) % 2) * 3],
              c + (i - (pile ? 3 : 3.5)) * l * 0.034,
              pile ? 0.991 : 0.897,
              0.301 + (pile ? 0 : r ? -0.074 : 0.074) + f * 0.009,
              0.151,
              0.154 + f * 0.015,
              0.154,
              0,
              f,
            );
          }
      } else if (textile) {
        for (let i = 0; i < 3; i++) {
          const y = i === 2 ? 1.063 : 0.917,
            z = i === 2 ? 0.301 : 0.301 + (i ? -0.091 : 0.091);
          draw(
            pole,
            'plaster',
            hues[(id + j + i) % 6],
            c,
            y,
            z,
            0.176,
            l * 0.275,
            0.176,
            0,
            0,
            Math.PI / 2,
          );
          for (const side of [-1, 1])
            draw(
              pole,
              'wood',
              0xc89d64,
              c + side * l * 0.104,
              y,
              z,
              0.182,
              0.023,
              0.182,
              0,
              0,
              Math.PI / 2,
            );
        }
      } else
        for (let i = 0; i < 4; i++)
          pottery(
            c + (i - 1.5) * 0.269,
            0.831,
            0.32,
            0.78 + 0.24 * ((j + i + id) % 3),
            id + j + (i % 2),
          );
    }
  } else if (inn || depot) {
    barrel(side * (w / 2 - 0.47), 0.248, 0.81);
    barrel(side * (w / 2 - 1.001), 0.234, 0.67);
    if (depot) barrel(side * (w / 2 - 1.53), 0.25, 0.83);
    else {
      sack(side * (w / 2 - 1.512), 0.662, 0xbfa16b);
      pottery(side * (w / 2 - 0.47), 0.826, 0.298, 1.14, id);
    }
  }
  if (!shop && !depot) {
    const c = inn ? 0 : side * bay;
    for (const s of [-1, 1]) {
      beam(c + s * 0.746, 0.215, 0.328, 0.116, 0.43, 0.389);
      span(c + s * 0.752, 0.136, c + s * 0.467, 0.431, 0.426, 0.073);
      beam(c, 0.469, 0.307 + s * 0.107, 1.952, 0.092, 0.203, 0, 0x935b3e);
    }
    beam(c, 0.298, 0.281, 1.532, 0.076, 0.076);
  }
  if (kind === 'home') {
    if (id % 2 === 0) k.flowerbox(0, 0.682, 0.227, 1.71);
    else {
      beam(0, 0.756, 0.32, 1.352, 0.097, 0.38);
      for (const sign of [-1, 1]) beam(sign * 0.477, 0.617, 0.226, 0.11, 0.227, 0.261);
      pottery(-0.348, 0.805, 0.337, 1.146, id);
      pottery(-0.036, 0.805, 0.337, 0.781, id + 1);
      k.linen(0.356, 0.806, 0.506, 0.379, 0.624, 0xcdbb91, true);
    }
  }
  // Back courts also face through streets. Mark the service entrance with
  // a wall lamp and place stock against the opposite wall.
  place(0, -d / 2, Math.PI);
  verge(w, (d === 9 ? 1.5 : 1) * bay);
  beam(1.261, 2.31, 0.207, 0.082, 0.072, 0.42);
  lantern(1.261, 2.071, 0.361, 0.191);
  if (shop || inn) {
    barrel(-w / 2 + 0.54, 0.238, 0.777);
    barrel(-w / 2 + 1.089, 0.244, 0.652);
    k.flowerbox(0, 0.934, 0.199, 1.61);
    sack(-w / 2 + 1.598, 0.695, 0xc8ac79);
  } else if (depot) {
    for (let j = 0; j < 4; j++)
      sack(-w / 2 + 0.51 + j * 0.5, 0.65 + 0.09 * ((j + id) % 3), j % 2 ? 0xc8ac79 : 0x967747);
  } else if (id % 2) k.flowerbox(-bay, 0.94, 0.198, 1.34);
  else {
    barrel(-1.316, 0.233, 0.71);
    pottery(-1.316, 0.728, 0.298, 1.16, id);
  }
  for (const s of [-1, 1]) {
    place((s * w) / 2, 0, (s * Math.PI) / 2);
    verge(d, depot ? 0 : 10);
    // Stone plinth and vertical joinery on the former blind end walls.
    for (const u of [-1, 1]) {
      beam(u * (d / 2 - 0.18), 1.51, 0.099, 0.159, 3.02, 0.15);
      beam(u * 1.223, 1.52, 0.053, 0.148, 3.04, 0.134);
    }
    if (depot) {
      // Light the loading gate and store cargo to one side of the opening.
      beam(1.747, 2.498, 0.232, 0.088, 0.071, 0.462);
      lantern(1.747, 2.223, 0.411, 0.207);
      for (let j = 0; j < 3; j++) {
        const u = -1.971 - 0.685 * j;
        if ((id + j + s) % 2) {
          barrel(u, 0.248, 0.834);
          continue;
        }
        for (let n = 0; n < (j === 1 ? 2 : 1); n++) {
          const y = n * 0.518;
          box('wood', 0x936041, u, y + 0.261, 0.321, 0.612, 0.511, 0.457);
          for (const r of [-1, 1]) beam(u, y + 0.261 + r * 0.218, 0.563, 0.619, 0.079, 0.042);
          span(u - 0.261, y + 0.067, u + 0.261, y + 0.453, 0.573, 0.078);
        }
      }
      continue;
    }
    // Make the second street frontage legible from either end of a lane.
    // Where a merchant faces a crossing, the side bay is a display window.
    const display = (shop || inn) && (s === side || id % 3 === 0);
    if (display) {
      canopy(0, 2.957, 7, dye);
      k.windowBay(0, 1.586, 0.021, 1.92, 1.437, dye, false);
      beam(0, 0.809, 0.281, 2.22, 0.099, 0.552);
      for (const sign of [-1, 1])
        box('wood', 0x70432f, sign * 0.842, 0.527, 0.294, 0.094, 0.108, 0.622, -0.846);
      if (inn || id === 0 || id === 6) {
        sack(0.435, 0.561, 0xc8ac79);
        sack(-0.072, 0.693, 0xb19967);
        for (const sign of [-1, 1]) {
          beam(sign * 0.785, 2.711, 0.496, 0.056, 0.068, 0.981);
          herbs(sign * 0.785, 2.328, 0.451, sign > 0);
        }
      } else k.linen(0.427, 0.849, 0.545, 0.627, 0.681, dye, true);
      if (inn) {
        barrel(-1.725, 0.232, 0.757);
        k.flowerbox(0, 0.984, 0.327, 1.748);
      } else {
        // Tied rolls of dyed cloth or glazed pottery on the sill.
        const tones = [0xaa552f, 0x398989, 0xc89942, 0x833c41];
        if (id === 0 || id === 6) {
          const fruit = new T.IcosahedronGeometry(0.5, 0);
          for (let j = 0; j < 3; j++) {
            const u = (j - 1) * 0.699;
            beam(u, 0.914, 0.53, 0.681, 0.116, 0.044);
            for (let i = 0; i < 7; i++)
              draw(
                fruit,
                'plaster',
                [0xc95226, 0xe4b952, 0x82944b][j],
                u + ((i % 4) - (i < 4 ? 1.5 : 1)) * 0.158,
                i < 4 ? 0.936 : 1.064,
                i < 4 ? 0.418 : 0.369,
                0.164,
                0.17,
                0.159,
              );
          }
          fruit.dispose();
        } else if (id === 1 || id === 7) {
          for (let i = 0; i < 3; i++) {
            const y = 0.973 + i * 0.219;
            draw(
              pole,
              'plaster',
              tones[i],
              0,
              y,
              0.32,
              0.218,
              1.772 - i * 0.174,
              0.218,
              0,
              0,
              Math.PI / 2,
            );
            for (const r of [-1, 1])
              draw(
                pole,
                'wood',
                0xcba36a,
                r * 0.54,
                y,
                0.32,
                0.224,
                0.035,
                0.224,
                0,
                0,
                Math.PI / 2,
              );
          }
        } else {
          for (let j = 0; j < 6; j++)
            pottery((j - 2.5) * 0.325, 0.859, 0.352, 0.756 + 0.242 * ((j + id) % 4), j + id);
          beam(0, 1.478, 0.32, 2.05, 0.059, 0.313);
          for (const sign of [-1, 1]) beam(sign * 0.95, 1.17, 0.316, 0.067, 0.617, 0.082);
          for (let j = -2; j <= 2; j++)
            pottery(j * 0.335, 1.508, 0.351, 0.84 + 0.134 * Math.abs(j), id + j + 1);
        }
      }
      // A hanging roundel above head height, visible along the street.
      const post = -s * 1.715;
      beam(post, 2.876, 0.612, 0.081, 0.106, 1.246);
      for (const r of [-1, 1])
        box('iron', 0x392f25, post, 2.712, 0.797 + r * 0.169, 0.027, 0.317, 0.027);
      for (const [diameter, depth, tint] of [
        [0.671, 0.084, 0x523524],
        [0.599, 0.091, 0xe0b960],
        [0.543, 0.099, dye],
      ])
        draw(pole, 'wood', tint, post, 2.334, 0.797, diameter, depth, diameter, 0, 0, Math.PI / 2);
      for (let j = -1; j <= 1; j++)
        box('wood', 0xf6d287, post, 2.334, 0.797 + j * 0.109, 0.106, 0.325, 0.039, j * 0.419);
    } else if ((id + s) % 3 === 0) {
      k.windowBay(0, 1.759, 0.043, 1.146, 1.18, dye, true);
      k.flowerbox(0, 1.008, 0.22, 1.86);
    } else {
      span(-1.16, 0.5, 1.16, 2.86, 0.07, 0.119);
      span(1.16, 0.5, -1.16, 2.86, 0.081, 0.118);
      k.flowerbox(s * d * 0.32, 0.771, 0.235, 1.297);
    }
    if (display || s === side) {
      beam(1.223, 2.306, 0.212, 0.075, 0.065, 0.396);
      lantern(1.223, 2.077, 0.365, 0.184);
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
    for (const s of [-1, 1]) k.tower(s * 5.09, -1.23, 15.8, 4.53, 7.9);
    return;
  }
  const church = kind === 'church',
    customs = kind === 'customs';
  const h = church ? 13 : customs ? 9.25 : 10.54,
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
    box('stone', 0xd0c2ad, 0, 19, -2.12, 4.91, 13, 4.91);
    for (const y of [19.66, 25.54]) box('stone', 0xe0d3bc, 0, y, -2.12, 5.39, 0.34, 5.39);
    draw(spire, 'roof', 0x4c5b66, 0, 32.9, -2.12, 7.67, 14.6, 7.67, 0, Math.PI / 8);
    draw(pole, 'iron', 0xe1b269, 0, 40.64, -2.12, 0.17, 2.37, 0.17);
    box('iron', 0xe1b269, 0, 40.98, -2.12, 1.29, 0.14, 0.18);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      place(2.455 * Math.sin(a), -2.12 + 2.455 * Math.cos(a), a);
      for (const x of [-1.37, 0, 1.37]) lancet(k, x, 20.06, 0.73, 4.58);
    }
  } else if (customs) {
    k.tower(-4.94, -3.74, 16.6, 4.13, 0);
    // A copper-capped signal lantern distinguishes the harbour from the civic spires.
    k.tower(4.94, -3.74, 23, 4.13, 0);
    draw(pole, 'fire', 0xffcc73, 4.94, 24.4, -3.74, 2.32, 2.8, 2.32);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      beam(4.94 + 1.2 * Math.sin(a), 24.4, -3.74 + 1.2 * Math.cos(a), 0.15, 2.8, 0.15);
    }
    draw(pole, 'iron', 0x385653, 4.94, 25.8, -3.74, 3.48, 0.26, 3.48);
    draw(new T.ConeGeometry(0.5, 1, 12), 'roof', 0x46766c, 4.94, 26.9, -3.74, 3.48, 2.2, 3.48);
  } else for (const s of [-1, 1]) k.tower(s * 5.38, 4.46, 19.6, 3.38, 7.6);
}

// Keep the large faces of the actual model for distant streets. Copy only
// surviving vertices into one indexed surface, shared by every use of this kit.
function distant(meshes, materials, material, aerial = false) {
  const positions = [],
    texcoords = [],
    colors = [],
    normals = [],
    indices = [];
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  for (const mesh of meshes) {
    const { position: p, normal: n, color: t, uv } = mesh.geometry.attributes;
    const idx = mesh.geometry.index.array,
      used = new Int32Array(p.count).fill(-1);
    const surface = [materials.wood, materials.stone, materials.plaster, materials.roof].indexOf(
      mesh.material,
    );
    // Keep thin uprights and jambs, but strip small edge bevels and hidden laths.
    // Simplify timber and stone further for aerial views. Keep the same roof,
    // plaster and canopy faces as the distant street model.
    let threshold = surface === 0 ? 0.005 : surface === 3 ? 0.022 : 0.009;
    if (aerial && surface === 0) threshold = 1;
    if (aerial && surface === 1) threshold = 0.25;
    for (let j = 0; j < idx.length; j += 3) {
      a.fromBufferAttribute(p, idx[j]);
      b.fromBufferAttribute(p, idx[j + 1]).sub(a);
      c.fromBufferAttribute(p, idx[j + 2]).sub(a);
      if (b.cross(c).lengthSq() < threshold) continue;
      for (let l = j; l < j + 3; l++) {
        const i = idx[l];
        if (used[i] < 0) {
          used[i] = positions.length / 3;
          positions.push(p.getX(i), p.getY(i), p.getZ(i));
          normals.push(n.getX(i), n.getY(i), n.getZ(i));
          colors.push(t.getX(i), t.getY(i), t.getZ(i));
          texcoords.push(uv.getX(i), uv.getY(i), surface);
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
    ['finishUV', texcoords],
  ])
    g.setAttribute(key, new T.Float32BufferAttribute(data, 3));
  g.setIndex(indices);
  const m = new T.Mesh(g, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// The opposing rows share the same mesh kit. Redye the outward awnings
// and produce on the second row without changing the baked shadow casters.
function marketRow(mesh, depth) {
  const g = mesh.geometry;
  const { position, color } = g.attributes;
  const shade = color.clone();
  for (let i = 0; i < position.count; i++) {
    const z = position.getZ(i) - depth / 2,
      y = position.getY(i);
    if (g.attributes.finishUV?.getZ(i) >= 0 || color.getX(i) > 0.72) continue;
    const fabric = y > 2.38 && y < 2.97 && z > 0.16;
    const produce = y > 0.81 && y < 1.08 && z > 0.12;
    if (fabric || produce) shade.setXYZ(i, color.getZ(i), color.getX(i), color.getY(i));
  }
  const copy = new T.BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) copy.setAttribute(name, attr);
  copy.setAttribute('color', shade);
  copy.setIndex(g.index);
  mesh.geometry = copy;
}

export function blocks(scene, mats, cargo, plots) {
  const k = town(new T.Group(), mats, cargo, true);
  const templates = new Map(),
    rows = [];
  const distantSurface = distantMasonry(k.surfaces);
  const group = new T.Group();
  group.name = 'Aulon and South Docks';
  scene.add(group);
  for (const p of plots) {
    const desert = p.village === 'sabratha';
    const key = desert ? sabrathaStyle(p) : variant(p),
      domestic = typeof key === 'number' && p.kind !== 'hall';
    const w = p.cottage ? p.w : domestic ? (p.kind === 'warehouse' ? 10 : 7.8) : p.w,
      d = p.cottage ? p.d : domestic ? (p.kind === 'warehouse' ? 9 : 7) : p.d;
    const use = roofUse(p, key);
    const style = desert
      ? 'sabratha:' + p.kind + ':' + key
      : p.cottage
        ? p.cottage + ':' + (p.frontage ?? '')
        : p.kind + ':' + key + use;
    let template = templates.get(style);
    if (!template) {
      if (desert) sabrathaHouse(k, key, w, d, p.kind);
      else if (domestic) {
        dwelling(k, key, w, d, p.kind, p.cottage, p.frontage, use);
        shopfront(k, key, w, d, p.kind, p.cottage, p.frontage);
      } else landmark(k, key);
      k.finish(String(key));
      const near = new T.Group();
      near.add(...k.root.children.slice());
      const far = distant(near.children, k.surfaces, distantSurface);
      const aerial = distant(near.children, k.surfaces, distantSurface, true);
      template = { near, far, aerial, batches: new Map() };
      templates.set(style, template);
    }
    const building = new T.Group(),
      near = template.near.clone(),
      far = template.far.clone();
    const dyed = p.kind === 'store' && key === 6 && Math.cos(p.yaw) < 0;
    if (dyed) {
      for (const part of near.children)
        if (part.material === k.surfaces.cloth || part.material === k.surfaces.plaster)
          marketRow(part, d);
      // Fruit is below the distant mesh area threshold, so only the canopy remains.
      marketRow(far, d);
    }
    building.name = p.kind + ' ' + p.x + ',' + p.z;
    building.position.set(p.x, 0, p.z);
    building.rotation.y = p.yaw;
    building.scale.set(p.w / w, 1, p.d / d);
    building.add(near, far);
    group.add(building);
    near.visible = false;
    let batch = template.batches.get(dyed);
    if (!batch) {
      const mesh = template.aerial.clone();
      if (dyed) marketRow(mesh, d);
      batch = { geometry: mesh.geometry, members: [] };
      template.batches.set(dyed, batch);
    }
    building.updateMatrix();
    const row = {
      p,
      near,
      far,
      building,
      batch,
      limit: domestic ? (p.kind === 'store' ? 30 : 26) : 42,
      aerial: false,
    };
    batch.members.push(row);
    rows.push(row);
  }
  weather(k.surfaces, streetReflection(Array.from(templates.values(), (t) => t.far)));
  // Keep the survey group unchanged. Each elevated batch uses the exact street
  // transforms and a conservative bound for every possible subset of its plots.
  const batches = [];
  for (const { batches: variants } of templates.values()) {
    for (const batch of variants.values()) {
      const { geometry, members } = batch;
      const mesh = new T.InstancedMesh(geometry, distantSurface, members.length);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      members.forEach(({ building }, i) => mesh.setMatrixAt(i, building.matrix));
      mesh.computeBoundingSphere();
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.visible = false;
      scene.add(mesh);
      batch.mesh = mesh;
      batches.push(batch);
    }
  }
  return function update(cam, t = 0) {
    k.clock.value = t;
    const eye = cam.position || cam;
    const altitude = Math.max(0, (eye.y ?? 0) - 10);
    // The zoom camera thins exponential fog. Keep the original street radius
    // at minimum, then cull only beyond 99.8% haze in the forward direction.
    const horizon = Math.max(210, 2.5 / (scene.fog?.density ?? 0));
    for (const row of rows) {
      const { p, near, far, building, limit } = row;
      const planar = (eye.x - p.x) ** 2 + (eye.z - p.z) ** 2;
      const d2 = planar + altitude ** 2;
      const visible = planar < horizon ** 2;
      const aerial = visible && d2 > (row.aerial ? 195 : 210) ** 2;
      if (aerial !== row.aerial) {
        row.aerial = aerial;
        row.batch.dirty = true;
      }
      building.visible = visible && !aerial;
      near.visible = d2 < (limit + (near.visible ? 3 : 0)) ** 2;
      far.visible = !near.visible;
    }
    for (const batch of batches) {
      if (!batch.dirty) continue;
      const { mesh } = batch;
      mesh.count = 0;
      for (const { aerial, building } of batch.members)
        if (aerial) mesh.setMatrixAt(mesh.count++, building.matrix);
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      batch.dirty = false;
    }
  };
}
