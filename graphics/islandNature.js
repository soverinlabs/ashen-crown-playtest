import { aridity, irrigated, courtyard, wharfClearance, datePalm, palmKind } from './desert.js';
import { crownGeometry } from './grove.js';
import { eastField } from './eastFields.js';
import * as T from 'three';
import { localStyle } from './localStyle.js';

const { floor, sin, cos, min, max } = Math;
export function islandNature(layout, clear) {
  const cache = new Map();
  function tile(i, j) {
    const key = i * 1000 + j;
    if (cache.has(key)) return cache.get(key);
    if (cache.size >= 1350) cache.delete(cache.keys().next().value);
    const items = [];
    cache.set(key, items);
    let seed = Math.imul(i, 374761393) ^ Math.imul(j, 668265263);
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let u = 0; u < 8; u++)
      for (let v = 0; v < 8; v++) {
        const a = 48 * i + 6 * u + 3,
          b = 48 * j + 6 * v + 3;
        // Align fruit trees without changing tile ownership or the number of instances.
        const spread = eastField(a, b) === 'orchard' || irrigated(a, b) > 0.57 ? 0.65 : 4;
        const x = a + (rand() - 0.5) * spread,
          z = b + (rand() - 0.5) * spread;
        if (!layout.outer(x, z) || wharfClearance(x, z)) continue;
        const y = layout.height(x, z);
        if (y < -0.77) continue;
        const gap = clear(x, z);
        if (gap < 0.8) continue;
        const woods = layout.woodland(x, z);
        const patch =
          sin(x * 0.091 - z * 0.062) + cos(x * 0.073 + z * 0.11) + 0.61 * sin(x * 0.27 + z * 0.31);
        const scree = Math.min(1, y / 92);
        let kind, h;
        const field = y >= 0 && woods < 0.44 ? eastField(x, z) : undefined;
        const heat = aridity(x, z);
        if (!field && heat > 0 && y >= 0 && rand() < heat) {
          const watered = irrigated(x, z),
            yard = courtyard(x, z);
          if (
            gap > 3.1 - 0.55 * yard &&
            y < 10 &&
            heat > 0.58 &&
            rand() < watered * 0.51 + 0.24 * yard + 0.009 * (1 + max(0, patch))
          ) {
            kind = palmKind;
            h = min(gap * 3.1, 8 + 6.8 * rand() + watered);
          } else if (rand() < 0.095 + scree * 0.6) {
            kind = 5;
            h = min(gap - 0.25, 0.34 + rand() ** 2 * (1.35 + scree * 2));
          } else if (rand() < 0.085 + 0.39 * watered + 0.08 * patch) {
            kind = 4;
            h = min(gap, 0.39 + rand() * (0.53 + watered * 0.53));
          } else continue;
        } else if (field === 'orchard' && gap > 2.6 && rand() < 0.94) {
          kind = 2;
          h = 5.4 + 1.6 * rand() + 0.3 * patch;
        } else if (field === 'hedge' || field === 'garden') {
          if (gap > 2.7 && rand() < (field === 'hedge' ? 0.4 : 0.31)) {
            kind = field === 'garden' ? 2 : 0;
            h = 5.4 + 2.8 * rand();
          } else {
            kind = 4;
            h = min(gap, 0.7 + 0.76 * rand());
          }
        } else if (field) {
          // Keep cart paths, dye beds and grain plots open between shelter belts.
          continue;
        } else if (y < -0.1 || rand() < 0.044 + scree * 0.48) {
          kind = y < -0.1 ? 6 : 5;
          h = min(gap - 0.25, 0.38 + rand() ** 2 * (kind === 6 ? 3 : 1.1 + scree * 3));
        } else if (
          gap > 1.9 &&
          rand() < 0.083 + 0.94 * woods + 0.13 * patch + (gap < 5 ? 0.12 : 0)
        ) {
          kind =
            y > 25 || patch > 1.5
              ? 1
              : rand() < 0.55
                ? localStyle(x, z).tree
                : rand() < 0.55
                  ? 3
                  : 0;
          h = min(gap * 4, 8 + 6 * rand() + woods * 3);
        } else if (rand() < 0.45 + woods * 0.3 + (gap < 4.9 && patch > 0 ? 0.31 : 0)) {
          kind = 4;
          h = min(gap, 0.52 + 0.82 * rand() + (gap < 4.9 ? 0.29 * max(0, patch) : 0));
        } else continue;
        items.push({ x, y, z, h, kind, angle: rand() * Math.PI * 2, shade: 0.75 + rand() * 0.42 });
      }
    return items;
  }
  layout.forestBlocked = (x, z, y = -Infinity) => {
    if (!layout.outer(x, z)) return false;
    for (let i = floor((x - 3) / 48); i <= floor((x + 3) / 48); i++)
      for (let j = floor((z - 3) / 48); j <= floor((z + 3) / 48); j++)
        for (const item of tile(i, j)) {
          if (item.kind === 4 || y > item.y + item.h) continue;
          const radius =
            0.28 + item.h * (item.kind < 4 ? 0.036 : item.kind === palmKind ? 0.026 : 0.53);
          if ((item.x - x) ** 2 + (item.z - z) ** 2 < radius ** 2) return true;
        }
    return false;
  };
  return tile;
}

// Bounded instance buffers share the western crown shader and its 37 m branch transition.
export function canopy(scene, sources, tile, time) {
  const geometry = crownGeometry(true);
  const groups = sources.map(({ material }) => {
    const mesh = new T.InstancedMesh(geometry, material, 16384);
    mesh.frustumCulled = false;
    mesh.name = 'Island canopies';
    mesh.visible = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  });
  const palms = datePalm(time);
  scene.add(palms);
  const all = [...groups, palms];
  const scale = new T.Vector3(),
    matrix = new T.Matrix4(),
    color = new T.Color();
  let last;
  return (p) => {
    const a = floor(p.x / 48),
      b = floor(p.z / 48);
    const key = p.y > 580 ? null : a * 1000 + b;
    if (last === key) return;
    last = key;
    for (const m of all) m.count = 0;
    if (key !== null)
      for (let i = a - 9; i <= a + 9; i++)
        for (let j = b - 9; j <= b + 9; j++) {
          if ((i - a) ** 2 + (j - b) ** 2 > 80) continue;
          for (const { x, y, z, h, angle, kind, shade } of tile(i, j)) {
            if (kind === palmKind) {
              matrix.makeRotationY(angle).scale(scale.setScalar(h)).setPosition(x, y, z);
              palms.setMatrixAt(palms.count, matrix);
              palms.setColorAt(palms.count++, color.setRGB(shade, shade, shade));
              continue;
            }
            // Keep hedges visible from the tactical camera using the existing
            // broadleaf batch. Only include cells within the scrub fade radius.
            if (kind > 4 || (kind === 4 && (Math.abs(i - a) > 4 || Math.abs(j - b) > 4))) continue;
            const m = groups[kind === 4 ? 0 : kind],
              w = h * (kind === 4 ? 1.46 : kind === 2 ? 1.08 : 0.75);
            matrix
              .makeRotationY(angle)
              .scale(scale.set(w, h * 0.97, w))
              .setPosition(x, y - 0.15, z);
            m.setMatrixAt(m.count, matrix);
            m.setColorAt(m.count++, color.setRGB(shade, shade, shade));
          }
        }
    if (palms.count) palms.computeBoundingSphere();
    for (const m of all) {
      m.visible = m.count > 0;
      if (m.visible)
        for (const attr of [m.instanceMatrix, m.instanceColor]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, m.count * attr.itemSize);
          attr.needsUpdate = true;
        }
    }
  };
}
