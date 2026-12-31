import { sabrathaState } from './sabrathaState.js';
import * as T from 'three';

// The survey, street and reflection passes all consume the same metre-scale
// shell. The stone base, projecting upper screens and open terraces follow
// the vertical division of the Old Town of Ghadamès (UNESCO 362).
export const terraceStone = [0xc29d79, 0xdac2a4, 0xba855c, 0xdfb891, 0xb98970];
const lime = [0xf7e5be, 0xeec08d, 0xffedcf, 0xe7c6a0, 0xd59a74];
const dye = [0x205e65, 0x993f32, 0x385578, 0xaf672d, 0x406c5c];
const cream = 0xf8dfb0,
  cedar = 0x664434,
  brass = 0xb68843,
  dark = 0x302321;
const dome = new T.SphereGeometry(0.5, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2);

// Coarse lined backs retain the silhouette when the distant mesh drops
// the small triangles of the rippled front. Tuck the tip inside its folds.
const lining = new T.ShapeGeometry(
  new T.Shape([
    new T.Vector2(-0.49, 0),
    new T.Vector2(-0.49, -0.74),
    new T.Vector2(0, -0.96),
    new T.Vector2(0.49, -0.74),
    new T.Vector2(0.49, 0),
  ]),
);

const ochre = [0xd7a376, 0xc88961, 0xe3c29f];
export function sabrathaWall(kind, id) {
  return kind === 'warehouse' ? ochre[id] : lime[id];
}

export function sabrathaStyle(p) {
  const h = Math.imul(Math.round(p.x * 31), 73856093) ^ Math.imul(Math.round(p.z * 31), 19349663);
  return p.kind === 'hall' ? 0 : (h >>> 0) % (p.kind === 'warehouse' ? 3 : 5);
}

// Radial voussoirs follow the aperture, with a shallow fanlight in the reveal.
function arch(k, x, y, z, r, stone, accent) {
  const opening = new T.Shape();
  opening.absarc(0, 0, r, 0, Math.PI, false);
  opening.closePath();
  k.extrusion(opening, 'wood', dark, x, y, z, 0.07);
  const pieces = 13,
    depth = 0.22;
  for (let i = 0; i < pieces; i++) {
    const a = (Math.PI * i) / pieces + 0.003,
      b = (Math.PI * (i + 1)) / pieces - 0.003;
    const outer = r + (i === 6 ? 0.32 : 0.22);
    const wedge = new T.Shape();
    wedge.moveTo(r * Math.cos(a), r * Math.sin(a));
    for (const [rad, angle] of [
      [outer, a],
      [outer, b],
      [r, b],
    ])
      wedge.lineTo(rad * Math.cos(angle), rad * Math.sin(angle));
    wedge.closePath();
    k.extrusion(
      wedge,
      'stone',
      i % 2 ? accent : stone,
      x,
      y,
      z - 0.05,
      depth + (i === 6 ? 0.06 : 0),
    );
    if (i % 2 === 1) k.span(x, y, x + Math.cos(b) * r, y + Math.sin(b) * r, z + 0.09, 0.039, brass);
  }
}

// A slack textile roof is lashed to two projecting beams. Keep a static
// upper surface for cast shadows and animate only the hanging embroidered hem.
function canopy(k, x, y, z, w, depth, tint) {
  const cloth = new T.PlaneGeometry(w, 1, 8, 5);
  const p = cloth.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      t = 0.5 - p.getY(i);
    cloth.attributes.uv.setX(i, 4 + cloth.attributes.uv.getX(i));
    p.setXYZ(i, u, -0.36 * t - 0.13 * Math.sin(t * Math.PI) + 0.027 * Math.cos(u * 11), depth * t);
  }
  cloth.computeVertexNormals();
  k.draw(cloth, 'cloth', tint, x, y, z, 1, 1, 1);
  // The merged street material is single-sided. Face the lining down
  // so a distant awning seen from the street still covers its rafters.
  const indices = cloth.index.array;
  for (let i = 0; i < indices.length; i += 3) {
    const first = indices[i];
    indices[i] = indices[i + 1];
    indices[i + 1] = first;
  }
  cloth.computeVertexNormals();
  k.draw(cloth, 'wood', cedar, x, y - 0.035, z, 1, 1, 1);
  cloth.dispose();
  for (const s of [-1, 1])
    k.box(
      'wood',
      cedar,
      x + s * (w / 2 - 0.08),
      y - 0.23,
      z + depth * 0.5,
      0.105,
      0.105,
      depth + 0.18,
      Math.atan2(0.36, depth),
    );
  k.beam(x, y - 0.43, z + depth, w + 0.16, 0.12, 0.12, 0, cedar);
  k.linen(x, y - 0.34, z + depth + 0.03, w, 0.37, tint, true);
}

function screen(k, x, y, z, w, h, tint, deep) {
  const out = deep ? 0.45 : 0.1;
  k.box('wood', dark, x, y, z + out / 2, w, h, out + 0.04);
  for (const s of [-1, 1]) {
    k.box('wood', tint, x + (s * w) / 2, y, z + out + 0.04, 0.11, h, 0.14);
    k.box('wood', cedar, x, y + (s * h) / 2, z + out / 2, w + 0.33, 0.13, out + 0.36);
    if (deep)
      k.box('wood', cedar, x + s * w * 0.35, y - h / 2 - 0.22, z + 0.18, 0.095, 0.68, 0.13, -0.78);
  }
  if (deep) {
    for (let i = -4; i <= 4; i++)
      k.box('wood', i % 2 ? cedar : tint, x + (i * w) / 10, y, z + out + 0.056, 0.044, h, 0.06);
    for (let i = -3; i <= 3; i++)
      k.box('wood', i % 2 ? 0xbe905d : cedar, x, y + (i * h) / 8, z + out + 0.108, w, 0.043, 0.05);
    k.linen(x, y - h / 2 + 0.11, z + out + 0.21, w * 0.69, 0.63, tint, true);
  } else {
    for (let i = -1; i <= 1; i++)
      k.box('wood', tint, x + (i * w) / 4, y, z + out + 0.055, 0.067, h, 0.075);
    k.box('wood', cedar, x, y, z + out + 0.088, w, 0.078, 0.06);
  }
}

// On a corner plot the side is often the primary sightline. Keep recesses,
// drying racks and blue tilework within the street planner's 30 cm setback.
function returnWall(k, width, id, face, color, shed, shop, inn, hall) {
  const { box, beam } = k;
  const index = (id + face) % 3;
  const accent = dye[(id + face + 1) % 5];
  box('stone', accent, 0, 0.92, 0.03, width - 0.03, 0.118, 0.08);
  box('stone', cream, 0, 1.02, 0.032, width - 0.03, 0.065, 0.09);
  if (hall || inn) {
    box('stone', cream, 0, 3.72, 0.04, width, 0.23, 0.14);
    for (let i = 1; i < width / 0.38; i++)
      box('plaster', color, i * 0.38 - width / 2, 3.72, 0.126, 0.14, 0.14, 0.032, 0, 0, 0.785);
  }
  if (shed) {
    // Removable slatted shutters let air through the storage bays.
    for (const side of [-1, 1]) {
      const x = side * width * 0.24;
      box('wood', dark, x, 1.95, 0.021, 1.91, 1.41, 0.06);
      for (let i = -3; i <= 3; i++)
        box('wood', cedar, x, 1.95 + 0.19 * i, 0.11, 1.89, 0.14, 0.12, 0.27);
      for (const sign of [-1, 1]) box('stone', cream, x + sign, 1.95, 0.07, 0.135, 1.56, 0.17);
    }
    return;
  }
  if (index !== 0 || hall) {
    const x = hall ? 0 : (face === 1 ? -0.21 : 0.21) * width;
    const r = hall ? 1.22 : 0.68;
    box('wood', dark, x, 1.71, 0.019, 2 * r, 1.32, 0.085);
    arch(k, x, 2.37, 0.036, r, cream, 0xc18d67);
    for (const s of [-1, 1]) box('stone', cream, x + s * (r + 0.11), 1.71, 0.085, 0.22, 1.32, 0.21);
    box('stone', cream, x, 1.08, 0.106, 2 * r + 0.52, 0.12, 0.35);
    for (let i = -3; i <= 3; i++)
      box('wood', color, x + (i * r) / 4, 1.72, 0.108, 0.056, 1.29, 0.089);
    box('wood', cedar, x, 1.69, 0.155, r * 2, 0.066, 0.064);
  }
  if (shop || inn || hall || index === 0) {
    const x = hall ? width * 0.31 : index === 0 ? 0 : (face === 1 ? 0.21 : -0.21) * width;
    const wide = hall ? width * 0.25 : index === 0 ? width * 0.7 : width * 0.38;
    beam(x, 3.22, 0.19, wide, 0.1, 0.1, 0, cedar);
    for (const side of [-1, 1])
      box('wood', cedar, x + side * (wide / 2 - 0.15), 3.22, 0.09, 0.11, 0.14, 0.28);
    const n = index === 0 && !hall ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const at = x + wide * ((i + 0.5) / n - 0.5),
        w = wide / n - 0.13,
        h = 2.03 + 0.11 * (i % 2),
        tint = i % 2 ? accent : color;
      k.draw(lining, 'plaster', tint, at, 3.15, 0.078, w, h, 1);
      k.linen(at, 3.21, 0.17, w, h, tint, true);
    }
  }
}

// Raised, pierced roof edges in the Ghadamès survey (UNESCO 221253, p. 15).
// The gaps between the wedges are real openings through the limework.
const crest = new T.Shape();
crest.moveTo(-0.54, 0);
crest.lineTo(-0.11, 0.78);
crest.lineTo(0.11, 0.78);
crest.lineTo(0.54, 0);
crest.closePath();

function roofScreen(k, x, y, z, tint) {
  for (let i = -1; i <= 1; i++) {
    k.extrusion(crest, 'plaster', cream, x + i * 1.04, y, z - 0.13, 0.26);
  }
  k.box('plaster', tint, x, y + 0.8, z, 2.43, 0.15, 0.29);
}

// The paired barrel-vaulted chambers of the southern Tunisian granaries
// (UNESCO Courier, February 1975, p. 11). Keep each chamber inside the
// existing warehouse footprint, with an open loading terrace in front.
const vault = new T.Shape();
vault.moveTo(-1.32, 0);
vault.lineTo(-1.32, 1.42);
for (let i = 1; i <= 8; i++) {
  const a = (i * Math.PI) / 8;
  vault.lineTo(-1.32 * Math.cos(a), 1.42 + 1.08 * Math.sin(a));
}
vault.lineTo(1.32, 0);
vault.closePath();

function granary(k, x, h, z, tint, color) {
  for (const side of [-1, 1]) {
    const u = x + side * 1.33;
    k.extrusion(vault, 'plaster', side > 0 ? cream : tint, u, h, z, 4.86);
    k.box('wood', dark, u, h + 0.94, z + 4.88, 1.19, 1.78, 0.11);
    k.box('wood', color, u, h + 0.82, z + 4.96, 1.01, 1.54, 0.08);
    k.box('wood', cedar, u, h + 1.86, z + 4.95, 1.6, 0.14, 0.32);
  }
}

export function sabrathaHouse(k, id, w, d, kind) {
  const hall = kind === 'hall',
    shed = kind === 'warehouse',
    shop = kind === 'store',
    inn = kind === 'inn';
  const shuttered =
    shop && (sabrathaState === 'crisis' ? id !== 0 : sabrathaState === 'recovery' && id === 3);
  const color = dye[id],
    wall = sabrathaWall(kind, id);
  const h = hall
    ? 10.4
    : shed
      ? 4.7 + id * 0.56
      : inn
        ? 8.8 + id * 0.23
        : shop
          ? [6.55, 4.8, 7.24, 6.62, 5.1][id]
          : [6.1, 7.27, 6.5, 5.9, 8.7][id];
  const { place, box, draw, pole } = k;
  place(0, 0, 0);
  box('plaster', wall, 0, h / 2, 0, w, h, d);
  box('stone', 0xc39570, 0, 0.31, 0, w + 0.18, 0.82, d + 0.18);
  box('stone', cream, 0, 0.75, 0, w + 0.21, 0.122, d + 0.21);
  box('plaster', cream, 0, h - 0.13, 0, w + 0.29, 0.27, d + 0.29);
  box('stone', terraceStone[id], 0, h + 0.025, 0, w - 0.2, 0.066, d - 0.2);
  for (const s of [-1, 1]) {
    // Low parapets with thick plaster caps and raised corner piers.
    box('plaster', wall, 0, h + 0.38, s * (d / 2 - 0.14), w, 0.76, 0.29);
    box('plaster', wall, s * (w / 2 - 0.14), h + 0.38, 0, 0.29, 0.76, d - 0.58);
    box('stone', cream, 0, h + 0.81, s * (d / 2 - 0.14), w + 0.08, 0.127, 0.39);
    box('stone', cream, s * (w / 2 - 0.14), h + 0.81, 0, 0.39, 0.127, d - 0.54);
    for (const side of [-1, 1]) {
      box('plaster', cream, s * (w / 2 - 0.19), h + 0.54, side * (d / 2 - 0.19), 0.48, 1.1, 0.48);
      box('stone', 0xd0ab87, s * (w / 2 - 0.19), h + 1.14, side * (d / 2 - 0.19), 0.55, 0.13, 0.55);
    }
  }
  if (hall) {
    // The customs hall stands above the other roofs. Its flanking stair
    // towers are entirely within the surveyed footprint.
    draw(pole, 'plaster', cream, 0, h + 1, 0, 7.1, 2, 7.1);
    draw(pole, 'stone', brass, 0, h + 2, 0, 7.33, 0.2, 7.33);
    draw(dome, 'plaster', 0x51a09c, 0, h + 2.08, 0, 7.14, 7.7, 7.14);
    draw(pole, 'iron', brass, 0, h + 6.32, 0, 0.13, 1.38, 0.13);
    draw(k.spire, 'iron', brass, 0, h + 6.43, 0, 0.61, 0.85, 0.61);
    for (const side of [-1, 1]) {
      const u = side * 5;
      box('plaster', wall, u, h + 2, -3, 2.96, 4.1, 3);
      box('stone', cream, u, h + 4, -3, 3.28, 0.24, 3.32);
      draw(dome, 'plaster', cream, u, h + 4.1, -3, 2.93, 2.7, 2.93);
      screen(k, u, h + 2.52, -1.5, 1.46, 1.4, color, false);
    }
  } else {
    const u = (id % 2 ? 1 : -1) * (w / 2 - 1.72);
    box('plaster', wall, u, h + 0.99, -d / 2 + 1.81, 2.31, 2, 2.44);
    box('stone', cream, u, h + 2, -d / 2 + 1.81, 2.57, 0.18, 2.74);
    box('wood', cedar, u, h + 0.9, -d / 2 + 3.06, 1.11, 1.8, 0.08);
    if (shed) {
      granary(k, -Math.sign(u) * 1.57, h, -d / 2 + 0.61, wall, color);
    } else if (inn || shop || id === 2) {
      const cx = -u * 0.74;
      const width = inn ? 3.84 : id % 2 ? 3.31 : 2.87;
      // Seat the post heads inside both crossbeams, below the sloping fabric.
      for (const s of [-1, 1]) {
        const x = cx + s * (width / 2 - 0.085);
        for (const [z, top] of [
          [-0.31, 2.43],
          [1.97, 2.07],
        ]) {
          box('wood', cedar, x, h + (top + 0.04) / 2, z, 0.14, top - 0.04, 0.14);
        }
      }
      canopy(k, cx, h + 2.53, -0.31, width, 2.28, color);
      box('wood', cedar, cx, h + 2.47, -0.31, width + 0.13, 0.15, 0.14);
      box('wood', color, cx, h + 0.09, 0.85, width - 0.52, 0.052, 1.93);
    }
    if (!shed && (inn || id === 4 || id === 1)) {
      roofScreen(k, u * 0.88, h + 0.85, d / 2 - 0.14, color);
    }
    // Woven rugs drying in the sun. Leave room between the mats and
    // the stair door and keep the border on its own plane at every zoom.
    if (!shed && !shop && !inn && id !== 2) {
      const x = -u * 0.8;
      for (let i = 0; i < 2; i++) {
        const cx = x + (i - 0.5) * 1.63;
        const z = (id % 2 ? -0.68 : 0.38) + 0.36 * i;
        box('wood', dye[(id + i + 1) % 5], cx, h + 0.09, z, 1.46, 0.056, 3.54);
        for (const s of [-1, 1]) box('wood', cream, cx, h + 0.132, z + s * 1.44, 1.46, 0.033, 0.17);
      }
    }
  }

  for (let face = 0; face < 4; face++) {
    const width = face % 2 ? d : w;
    place([0, w / 2, 0, -w / 2][face], [d / 2, 0, -d / 2, 0][face], (face * Math.PI) / 2);
    if (face === 0) {
      const door = hall ? 2.38 : shed ? 2.67 : 1.54;
      k.entry(0, door, 0, color);
      if (!shed) {
        const r = door / 2 + 0.13;
        arch(k, 0, 2.659, 0.085, r, cream, hall ? color : 0xc18d67);
        for (const s of [-1, 1]) box('stone', cream, s * (r + 0.11), 1.33, 0.11, 0.22, 2.66, 0.31);
      }
      if (shuttered || (shed && sabrathaState === 'crisis')) {
        box('wood', cedar, 0, 1.53, 0.25, door + 0.34, 0.19, 0.14);
        box('wood', 0x873226, 0, 1.43, 0.34, 0.26, 0.45, 0.05);
        box('stone', brass, 0, 1.5, 0.38, 0.14, 0.14, 0.04, 0, 0, Math.PI / 4);
      }
      if ((shop && !shuttered) || inn || hall) {
        canopy(k, 0, hall ? 5.12 : 4.25, 0.01, w - 0.42, inn ? 1.66 : 1.38, color);
      }
      for (const s of [-1, 1]) {
        const x = s * width * 0.326;
        screen(k, x, 1.88, 0, shed ? 1.65 : 1.39, shed ? 0.7 : 1.38, color, false);
        if (shuttered) {
          for (let j = -2; j <= 2; j++)
            box('wood', cedar, x + j * 0.31, 1.88, 0.25, 0.3, 1.55, 0.09);
          for (const y of [1.4, 2.35]) box('wood', 0x483630, x, y, 0.32, 1.58, 0.1, 0.06);
        } else if (shop) {
          k.dressed('wood', cedar, x, 1.08, 0.21, 1.78, 0.14, 0.62);
          for (let j = -2; j <= 2; j++) {
            draw(
              pole,
              'plaster',
              j % 2 ? 0xc98156 : 0xb67c43,
              x + j * 0.255,
              1.32,
              0.29,
              0.195,
              0.36,
              0.195,
            );
            draw(pole, 'plaster', cream, x + j * 0.255, 1.53, 0.29, 0.12, 0.09, 0.12);
          }
        }
      }
      const lx = door * 0.5 + 0.646;
      k.beam(lx, 2.53, 0.24, 0.082, 0.1, 0.57, 0, cedar);
      k.lantern(lx, 2.25, 0.44, 0.22);
      if (hall || inn) {
        for (const x of [-1, 1]) {
          const at = x * width * 0.47;
          box('stone', cream, at, 2.03, 0.14, 0.34, 4.06, 0.33);
          box('stone', color, at, 2.04, 0.31, 0.137, 3.89, 0.04);
          for (let i = 0; i < 8; i++)
            box('stone', brass, at, 0.54 + i * 0.4, 0.34, 0.136, 0.136, 0.035, 0, 0, 0.785);
        }
      }
    } else returnWall(k, width, id, face, color, shed, shop, inn, hall);
    if (shed || h < 5.8) {
      if (face && shed)
        for (let i = -1; i <= 1; i++)
          screen(k, i * width * 0.29, 3.28, 0, 0.91, 0.66, color, false);
    } else {
      const count = hall ? 5 : face === 0 ? 3 : 2;
      for (let j = 0; j < count; j++) {
        const x = width * ((j + 0.5) / count - 0.5);
        screen(
          k,
          x,
          hall ? 6.56 : face === 0 ? (shop || inn ? 5.34 : 4.94) : inn ? 4.83 : 4.4,
          0,
          hall ? 1.65 : 1.15 + 0.11 * ((id + face) % 4),
          hall ? 1.96 : 1.51,
          color,
          face === 0 && (inn || hall || j === (id % 2) * 2),
        );
        if (hall) arch(k, x, 7.61, 0.024, 0.84, cream, color);
        if ((inn || (!shop && h > 8)) && face !== 0) screen(k, x, 7.11, 0, 1, 0.83, color, false);
      }
    }
    if ((hall || inn) && face === 0) {
      for (const s of [-1, 1])
        k.linen(s * width * 0.443, h - 0.29, 0.19, 0.55, hall ? 4.85 : 3.24, color, true);
    }
    for (let j = 0; j < Math.floor(width); j++)
      box('wood', cedar, j + 0.5 - Math.floor(width) / 2, h - 0.45, 0.097, 0.16, 0.16, 0.29);
  }
}
