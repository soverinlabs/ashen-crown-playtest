import * as T from 'three';

// Limit additions to a few shared kits per occupation. The other ridges
// remain clear, including every named cottage and the flat desert roofs.
const ports = new Set([
  'naupactos',
  'tarentum',
  'inlet',
  'shipyards',
  'ferry-port',
  'west-landing',
  'salt-warehouses',
  'salt-pans',
]);
const hearths = new Set(['orestis', 'potters', 'north-pass', 'beacon-hill', 'crossing']);
const farms = new Set([
  'epidaurus',
  'grain-market',
  'parish-farms',
  'cloth-market',
  'horse-market',
  'hill-church',
  'riverside-church',
  'sheep-market',
  'abbey-fields',
  'olive',
  'grain',
]);

export function roofUse({ kind, village, cottage }, id) {
  if (cottage || !village) return '';
  if (!(
    (kind === 'warehouse' && (id === 2 || id === 5)) ||
    (kind === 'home' && (id === 10 || id === 0)) ||
    (kind === 'store' && id === 3) ||
    (kind === 'inn' && id === 4)
  ))
    return '';
  if (ports.has(village)) return 'lantern';
  if (hearths.has(village)) return 'flues';
  if (farms.has(village)) return 'airing';
  return '';
}

const cap = new T.ConeGeometry(0.5, 1, 8);
const pot = new T.CylinderGeometry(0.5, 0.5, 1, 8);

// Ridge centred in canonical plot space. Embed the base through the steepest
// roof slope so the side elevations and the distant silhouette agree.
export function fitRoof({ place, box, draw }, use, y) {
  if (!use) return;
  place(0, 0, 0);
  if (use === 'flues') {
    box('stone', 0x92715b, 0, y + 0.18, 0, 0.92, 2.16, 1.61);
    box('stone', 0xc6ad8c, 0, y + 1.26, 0, 1.1, 0.21, 1.8);
    for (const s of [-1, 1]) {
      draw(pot, 'plaster', 0x935139, 0, y + 1.73, s * 0.39, 0.52, 0.77, 0.52);
      draw(pot, 'plaster', 0x663c2e, 0, y + 2.1, s * 0.39, 0.65, 0.14, 0.65);
      draw(pot, 'wood', 0x251e1b, 0, y + 2.17, s * 0.39, 0.43, 0.02, 0.43);
    }
    return;
  }
  if (use === 'lantern') {
    draw(pot, 'plaster', 0xdbc5a3, 0, y - 0.28, 0, 1.52, 1.96, 1.52);
    draw(pot, 'plaster', 0x332c28, 0, y + 1, 0, 1.24, 0.72, 1.24);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      box('wood', 0x92664a, Math.sin(a) * 0.64, y + 1, Math.cos(a) * 0.64, 0.12, 0.77, 0.12, 0, a);
    }
    draw(cap, 'roof', 0x497670, 0, y + 1.86, 0, 2.08, 1.1, 2.08);
    return;
  }
  box('wood', 0x463329, 0, y - 0.1, 0, 1.5, 2.4, 3.21);
  for (const s of [-1, 1]) {
    box('roof', 0x8a4835, s * 0.48, y + 1.25, 0, 1.17, 0.15, 3.65, 0, 0, -s * 0.34);
    for (const h of [0.52, 0.76, 1])
      box('wood', 0x986846, s * 0.79, y + h, 0, 0.15, 0.12, 3.2, 0, 0, -s * 0.35);
  }
  box('roof', 0x724332, 0, y + 1.46, 0, 0.18, 0.18, 3.67);
}
