import * as T from 'three';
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
function dwelling(k, id, w, d, kind) {
  if (id >= 10) return farmhouse(k, id, w, d);
  const { place, box, beam, span, windowBay, ivy, flowerbox, dressed } = k;
  // Alternate low eaves, merchant houses and tall granaries within the shared kit.
  const levels =
      kind === 'warehouse' || (id === 1 && kind !== 'inn') ? 3 : [0, 3, 6].includes(id) ? 1 : 2,
    h = 3.05 + levels * 2.55,
    peak = [3.25, 4.8, 4.12, 4.95, 4.49, 5, 3.56, 3.9, 5.65, 5.28][id];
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

// Leave the full doorway and lane free. The cabinet, bench or casks sit
// within the wall collision margin. Cloth and brackets start above head height.
function shopfront(k, id, w, d, kind) {
  const { place, box, beam, draw, span, pole, lantern } = k;
  const side = id % 2 ? -1 : 1;
  const bay = w / (d === 9 ? 4 : 3);
  const inn = kind === 'inn',
    shop = kind === 'store',
    depot = kind === 'warehouse';
  const x = (side * bay) / 2,
    dye = paint[id % 10];
  place(0, d / 2, 0);
  if (id >= 10) return;
  if (shop || inn) {
    const width = bay * 1.79,
      strips = 9;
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
  function barrel(a, r, h) {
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
    const jar =
      !fruit &&
      !textile &&
      new T.LatheGeometry(
        [
          [0, 0],
          [0.082, 0],
          [0.116, 0.11],
          [0.104, 0.17],
          [0.049, 0.214],
          [0.054, 0.262],
          [0.038, 0.267],
          [0.034, 0.227],
          [0, 0.223],
        ].map((p) => new T.Vector2(...p)),
        9,
      );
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
          draw(
            jar,
            'pane',
            hues[(id + j + (i % 2)) % 6],
            c + (i - 1.5) * 0.269,
            0.831,
            0.32,
            1,
            0.78 + 0.24 * ((j + i + id) % 3),
            1,
          );
    }
  } else if (inn || depot) {
    barrel(side * (w / 2 - 0.47), 0.248, 0.81);
    barrel(side * (w / 2 - 1.001), 0.234, 0.67);
    if (depot) barrel(side * (w / 2 - 1.53), 0.25, 0.83);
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
  for (const s of [-1, 1]) {
    place((s * w) / 2, 0, (s * Math.PI) / 2);
    // Stone plinth and vertical joinery on the former blind end walls.
    for (const u of [-1, 1]) {
      beam(u * (d / 2 - 0.18), 1.51, 0.099, 0.159, 3.02, 0.15);
      beam(u * 1.223, 1.52, 0.053, 0.148, 3.04, 0.134);
    }
    if (depot) continue;
    if ((id + s) % 3 === 0) k.flowerbox(0, 1.008, 0.22, 1.86);
    else {
      span(-1.16, 0.5, 1.16, 2.86, 0.07, 0.119);
      span(1.16, 0.5, -1.16, 2.86, 0.081, 0.118);
    }
    if (inn && s === side) lantern(-1.221, 2.08, 0.243, 0.184);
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
function distant(meshes, materials, material) {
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
    const threshold = surface === 0 ? 0.005 : surface === 3 ? 0.022 : 0.009;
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
    const key = variant(p),
      domestic = typeof key === 'number';
    const w = domestic ? (p.kind === 'warehouse' ? 10 : 7.8) : p.w,
      d = domestic ? (p.kind === 'warehouse' ? 9 : 7) : p.d;
    const style = p.kind + ':' + key;
    let template = templates.get(style);
    if (!template) {
      if (domestic) {
        dwelling(k, key, w, d, p.kind);
        shopfront(k, key, w, d, p.kind);
      } else landmark(k, key);
      k.finish(String(key));
      const near = new T.Group();
      near.add(...k.root.children.slice());
      const far = distant(near.children, k.surfaces, distantSurface);
      template = { near, far };
      templates.set(style, template);
    }
    const building = new T.Group(),
      near = template.near.clone(),
      far = template.far.clone();
    if (p.kind === 'store' && key === 6 && Math.cos(p.yaw) < 0) {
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
    rows.push({ p, near, far, building, limit: domestic ? 26 : 42 });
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
