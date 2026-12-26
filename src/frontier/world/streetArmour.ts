import { Color, Float32BufferAttribute, Mesh, type Group } from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sculpt } from '../army/sculpt';

// Attach the raised fittings to the existing rigid body. They share the parent's
// material, animation and shadow draw, including when the visor turns.
function fit(mesh: Mesh, work: Sculpt) {
  const parts = work.finish();
  const pigment = parts.getAttribute('pigment');
  const dye = new Float32BufferAttribute(new Float32Array(3 * pigment.count), 3);
  for (let i = 0; i < pigment.count; i++)
    dye.setXYZ(i, pigment.getX(i), pigment.getY(i), pigment.getZ(i));
  parts.setAttribute('color', dye);
  const original = mesh.geometry;
  mesh.geometry = mergeGeometries([original, parts]);
  original.dispose();
  parts.dispose();
}

// Keep the baked edge highlights and occlusion. Only cold plate colours change,
// leaving the exposed hands, straps, insignia and the painted cloth untouched.
function burnish(mesh: Mesh, alloy: Color) {
  const c = mesh.geometry.getAttribute('color');
  const p = mesh.geometry.getAttribute('position');
  for (let i = 0; i < c.count; i++) {
    if (c.getZ(i) <= c.getY(i) || c.getY(i) <= c.getX(i)) continue;
    const patina = Math.sin(p.getY(i) * 47 + p.getZ(i) * 23 + p.getX(i) * 64);
    const value = (0.092 + 0.85 * c.getZ(i)) * (1 + 0.17 * patina);
    c.setXYZ(i, alloy.r * value, alloy.g * value, alloy.b * value);
  }
}

export function streetArmour(
  torso: Mesh,
  limbs: Mesh[],
  head: Group | undefined,
  captain: boolean,
  keys: boolean,
  escort: boolean,
  skin: number,
) {
  const alloy = new Color(captain ? 0xffde98 : keys ? 0xeac69a : escort ? 0xb8a286 : 0xd6cbb5);
  const rim = captain || keys ? 0xd3a156 : 0xaa824f;
  const wool = captain ? 0x862e1a : escort ? 0x702e21 : 0x52271d;
  burnish(torso, alloy);
  for (const arm of limbs.slice(0, 2)) burnish(arm, alloy);
  const chest = new Sculpt();
  // The weight of the loop pulls its folds diagonally across the chest.
  // Compress those folds beneath the pin on the wearer's right.
  const sections = [
    [1.386, 0.206, 0.197, 0.32],
    [1.39, 0.232, 0.219, 0.62],
    [1.399, 0.237, 0.227, 1.18],
    [1.414, 0.231, 0.221, 0.85],
    [1.431, 0.218, 0.205, 0.46],
    [1.435, 0.233, 0.223, 1.12],
    [1.452, 0.226, 0.202, 0.93],
    [1.465, 0.205, 0.177, 0.52],
    [1.47, 0.218, 0.187, 1.05],
    [1.493, 0.198, 0.168, 0.83],
    [1.504, 0.178, 0.15, 0.5],
    [1.512, 0.175, 0.151, 0.98],
    [1.517, 0.115, 0.107, 0.74],
  ];
  const sides = 24;
  for (const [row, [y, width, depth, shade]] of sections.entries()) {
    for (let i = 0; i < sides; i++) {
      const a = (i * 2 * Math.PI) / sides;
      const pin = Math.max(0, Math.cos(a + 0.67)) ** 5;
      const gather = Math.sin(5 * a + 0.41 * row) * 0.55 + Math.sin(3 * a - 0.32 * row) * 0.45;
      const sag =
        (0.041 * Math.cos(a) - 0.005 * Math.sin(2 * a)) *
        (1 - pin) *
        (1 - row / (sections.length - 1));
      const h = y + pin * (1.44 - y) * 0.42 - sag + 0.009 * gather;
      // Leave room for the cuirass strap under the opposite shoulder.
      const strap =
        Math.max(0, Math.cos(a - 0.81)) ** 9 * Math.max(0, 1 - Math.abs(h - 1.44) / 0.08);
      const volume = 1 + 0.035 * gather - 0.065 * pin + 0.129 * strap;
      const n = chest.point(
        [Math.sin(a) * width * volume, h, Math.cos(a) * depth * volume],
        wool,
        shade * (1 + 0.13 * gather),
      );
      const next = i === sides - 1 ? n - i : n + 1;
      if (row) chest.quad(n - sides, next - sides, next, n);
    }
  }
  // Closed, domed boss with an inset enamel centre and a brass lip.
  const bands = [
    [0.042, 0.143],
    [0.044, 0.183],
    [0.037, 0.189],
    [0.031, 0.187],
    [0.025, 0.191],
    [0.014, 0.196],
    [0, 0.198],
  ];
  for (const [row, [radius, z]] of bands.entries()) {
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7,
        x = radius * Math.cos(a);
      const n = chest.point(
        [-0.136 + x, 1.435 + radius * Math.sin(a), z + 0.5 * x],
        row === 3 ? 0x4e3524 : row === 4 ? 0x224844 : rim,
        row === 2 || row === 5 ? 1.34 : 0.83,
      );
      const next = i === 13 ? n - 13 : n + 1;
      if (row) chest.quad(n - 14, next - 14, next, n);
    }
  }
  // Staggered overlapping bronze scales follow the curved front of the cuirass.
  for (let row = 0; row < 5; row++) {
    const y = 1.399 - row * 0.066;
    const width = [0.216, 0.215, 0.198, 0.181, 0.163][row];
    const depth = [0.186, 0.197, 0.178, 0.155, 0.134][row];
    for (let j = -4; j <= 4; j++) {
      const a = (j + (row % 2) * 0.5) * 0.293;
      const tone = Math.sin(j * 7.5 + row * 3 + skin);
      const plate = tone > 0.5 ? rim : tone < -0.7 ? 0x72563a : 0x906e47;
      function corner(offset: number, drop: number, shade: number) {
        return chest.point(
          [
            Math.sin(a + offset) * (width + 0.007 - drop * 0.1),
            y - drop,
            Math.cos(a + offset) * (depth + 0.016 - drop * 0.09),
          ],
          plate,
          shade,
        );
      }
      const l = corner(-0.14, 0, 0.46);
      const r = corner(0.14, 0, 0.63);
      const tip = corner(0, 0.078, 1.15);
      chest.quad(tip, corner(0.146, 0.057, 0.9), r, l);
      chest.quad(tip, l, corner(-0.146, 0.057, 1.05), tip);
    }
  }
  fit(torso, chest);

  // Only a fitted helmet lives directly on the neck pivot. Never touch the
  // nested portrait, whose morph targets and skin material are shared.
  const helmet = head?.children.find(
    (m): m is Mesh => m instanceof Mesh && !!m.geometry.getAttribute('pigment'),
  );
  if (!helmet) return;
  burnish(helmet, alloy);
  const crown = new Sculpt();
  // A rolled neck guard breaks up the smooth round cap from behind.
  crown.loft(rim, 18, [
    [1.615, 0.126, 0.072, -0.123],
    [1.637, 0.16, 0.084, -0.127],
    [1.676, 0.144, 0.078, -0.087],
  ]);
  const high = captain || keys;
  const base = 1.824;
  for (let i = -6; i <= 6; i++) {
    const a = i * 0.16;
    const z = -0.016 + Math.sin(a) * 0.149;
    const y = base - (1 - Math.cos(a)) * 0.151;
    const lift = captain ? 0.212 : keys ? 0.14 : escort ? 0.077 : 0.017;
    const tuft = lift * (1 + 0.08 * Math.cos(5 * i + skin));
    crown.rod(rim, [0, y - 0.024, z], [0, y + 0.021, z], 0.024, 0.019, 5);
    if (high || escort)
      crown.rod(
        i % 3 ? wool : 0x42231a,
        [0, y + 0.012, z],
        [0, y + Math.cos(a) * tuft, z + Math.sin(a) * tuft - 0.033],
        0.018,
        0.027,
        6,
      );
  }
  fit(helmet, crown);
}
