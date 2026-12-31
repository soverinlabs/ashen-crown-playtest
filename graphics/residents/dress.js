import { caravanDyes } from '../sabrathaLife.js';
import { Color } from 'three';
import { finery } from './finery.js';
// Job order follows Motion/residents.mjs. Each entry has three fitted layer combinations.
// Dyes multiply a neutral fabric weave, leaving buckles and piping intact.
const looks = [
  ['a7864e', 'c98947', 'Lap Bib Pouch', 'Lap BandL', 'Vest Lap'],
  ['4a668a', 'a02622', 'Plate Mantle', 'Plate BandL Pouch', 'Plate Jewel'],
  ['664775', 'dfba66', 'Stole Mantle', 'Stole Jewel', 'Stole Mantle Pouch'],
  ['796044', 'b68152', 'BandL BandR Pouch', 'BandR Lap', 'Vest Pouch'],
  ['4b7e8c', '9c533e', 'BandR', 'Vest Pouch', 'BandL BandR'],
  ['254266', 'a88553', 'Mantle Jewel', 'Vest Jewel', 'Mantle BandL Pouch'],
  ['466c70', '637862', 'Lap Bib', 'Lap Pouch', 'Bib Pouch'],
  ['915338', '995032', 'BandR Lap', 'Bib Lap Pouch', 'Bib Lap'],
  ['6e7048', '544632', 'BandL Pouch', 'Vest Pouch', 'Pouch BandR'],
  ['57394b', '995031', 'Vest Jewel Pouch', 'BandR Jewel Pouch', 'Vest Pouch Mantle'],
  ['a64432', 'd3a356', 'Lap Pouch', 'Lap Bib', 'Lap Vest Pouch'],
  ['c5ab83', 'ddcaa3', 'Lap Bib', 'Lap BandL', 'Bib Lap Pouch'],
  ['ab6843', 'f3d9ac', 'Lap Bib', 'Lap Pouch', 'Lap Bib Pouch'],
  ['725338', '73522f', 'Mantle Pouch', 'BandL BandR', 'BandR Pouch'],
  ['617543', '99704c', 'Vest Lap', 'BandR Lap', 'Lap Bib'],
  ['32616e', '456857', 'Plate BandL', 'Plate BandR Pouch', 'Plate Mantle'],
  ['783830', '763826', 'Plate', 'Plate BandR', 'Plate BandL BandR'],
  ['557540', '904d24', 'BandL Pouch', 'BandR Mantle Pouch', 'BandR Pouch'],
  ['39485e', '844c44', 'Vest', 'Vest Jewel', 'Mantle Jewel'],
  ['733733', '99763e', 'BandL Pouch Jewel', 'Vest Pouch', 'BandR Pouch'],
  ['56807a', 'eaddbc', 'Lap Bib', 'Stole Lap', 'Lap Bib Pouch'],
  ['95552f', 'a97748', 'Lap Bib Pouch', 'BandR Lap Pouch', 'Lap Bib'],
  ['493e37', '5b3523', 'Lap Bib Pouch', 'Bib Lap', 'Bib Lap Pouch'],
  ['764564', 'b79258', 'Vest Lap', 'Vest BandR', 'Vest Lap Pouch'],
  ['74714c', 'ab885d', 'Mantle Pouch', 'Mantle', 'Mantle BandL'],
];
// Some short-sleeve vertices were assigned entirely to the pelvis.
// On a turn this drags the inside of both sleeves through the back.
// Change only those misplaced weights, preserving the elbow blends.
function fitSleeves(mesh) {
  const { bones } = mesh.skeleton;
  const bone = (name) => bones.findIndex((b) => b.name.endsWith(name));
  const hips = bone('Hips'),
    right = bone('RightArm'),
    left = bone('LeftArm');
  if (Math.min(hips, right, left) < 0) return;
  const { position: p, skinIndex: j, skinWeight: w } = mesh.geometry.attributes;
  const indices = j.clone();
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) <= 1.18 || Math.abs(p.getX(i)) < 0.18) continue;
    if (j.getX(i) === hips && w.getX(i) > 0.99) indices.setX(i, p.getX(i) < 0 ? right : left);
  }
  mesh.geometry = mesh.geometry.clone();
  mesh.geometry.setAttribute('skinIndex', indices);
}
export function dress(actor, id, base, job, style) {
  const regional = style?.name === 'sabratha';
  const [dye, trim] = (regional && caravanDyes[job]) || looks[job];
  const options = looks[job].slice(2);
  actor.userData.dye = '#' + dye;
  const cut = id % 3,
    active = new Set(options[cut].split(' '));
  // Distinguish the clerk at the scales from the collector with a sleeveless overcoat.
  if (regional && job === 19 && cut === 0) {
    active.delete('BandL');
    active.add('Vest');
  }
  if (regional && job === 14) active.add('Pouch');
  const remove = [];
  actor.traverse((m) => {
    if (!m.isMesh) return;
    if (base % 2 && m.name === 'male_boho') fitSleeves(m);
    const key = m.name.match(
      /^(?:Wrap|Apron)(Vest|Lap|Mantle|Pouch|Band[LR]|Jewel|Plate|Bib|Stole)/,
    )?.[1];
    if (key && !active.has(key)) {
      remove.push(m);
      return;
    }
    // Let the apron clear the raised coat placket and the mantle clear the back plate.
    if (key === 'Lap' || (key === 'Mantle' && active.has('Plate'))) {
      const g = (m.geometry = m.geometry.clone()),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i),
          x = p.getX(i);
        const amount =
          key === 'Lap'
            ? 0.009 * Math.exp((-x * x) / 0.008)
            : z < -0.04
              ? -0.019
              : z > 0.1
                ? base % 2
                  ? 0.032
                  : 0.009
                : 0;
        p.setZ(i, z + amount);
      }
      g.computeBoundingSphere();
      g.computeBoundingBox();
    }
    const tex = m.material.name;
    const fabric = /coat$|tunic$/.test(tex),
      inset = /linen$/.test(tex);
    if (!fabric && !inset && !/boots|pants|hide|steel/.test(tex)) return;
    const mat = (m.material = m.material.clone());
    if (fabric || inset) {
      mat.color.set('#' + (fabric ? dye : trim));
      const v = (((id + 37) * 73) % 103) / 103;
      mat.color.offsetHSL(0.052 * (v - 0.5), 0.055 * (cut - 1), 0.096 * (v - 0.5));
      if (style) mat.color.lerp(new Color(style.trim), inset ? (regional ? 0.1 : 0.38) : 0.09);
      if (fabric) actor.userData.dye = mat.color.getHex();
      mat.color.multiplyScalar(inset ? 1.29 : 1.62);
      mat.side = 2;
      mat.roughness = job === 6 ? 0.54 : 0.85;
    } else if (/steel/.test(tex)) mat.color.multiplyScalar([1.02, 0.76, 1.22][cut]);
    else mat.color.multiplyScalar([0.74, 1.29, 1.02][(cut + base) % 3]);
  });
  // Don't traverse unselected skinned meshes during pose or cloth updates.
  for (const m of remove) m.removeFromParent();
  finery(actor, id, base, job, dye, trim, regional);
}
