// All offsets are in meters on the bind pose. Eye centers anchor all facial layers.
// Keep textures, skin weights, UVs and blink deltas shared by all residents of a base.
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const mul = (material, r, g, b) => {
  material.color.r *= r;
  material.color.g *= g;
  material.color.b *= b;
};
const palette = [
  [1.02, 0.94, 0.85],
  [0.43, 0.52, 0.62],
  [1.7, 1.42, 1.37],
  [0.64, 0.52, 0.41],
  [1.47, 0.87, 0.56],
  [0.64, 0.68, 0.7],
  [1.23, 1.31, 1.35],
];
export function personalize(actor, id, base) {
  if (!Number.isInteger(id) || id < 0 || !Number.isInteger(base) || base < 0 || base >= 12)
    throw Error('Invalid resident');
  if (actor.userData.faceId === id) return;
  if (actor.userData.faceId !== undefined) throw Error('Personalize a fresh resident rig');
  const eyes = actor.getObjectByName('Eyes');
  if (!eyes) throw Error('Missing resident eyes');
  const geo = eyes.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const box = geo.boundingBox;
  const level = (box.max.y + box.min.y) / 2,
    depth = (box.min.z + box.max.z) / 2;
  let s = Math.imul(140653 + id, 2654435761);
  const signed = () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 2147483648 - 1;
  const jaw = 0.16 * signed(),
    chin = 0.008 * signed(),
    cheek = 0.091 * signed(),
    bridge = 0.006 * signed();
  const width = 0.04 * signed(),
    brow = 0.0035 * signed(),
    tilt = 0.0026 * signed(),
    part = 0.005 * signed();
  const skin = 1 + 0.141 * signed(),
    warm = 0.041 * signed(),
    hair = palette[(Math.floor(id / 12) + base * 3) % palette.length];
  const eyesTone = 0.25 * signed();
  actor.traverse((m) => {
    if (!m.isMesh || !/^(Body|Brows|Lashes|Eyes|Hair|Hairline)$/.test(m.name)) return;
    const body = m.name === 'Body',
      locks = m.name.startsWith('Hair'),
      brows = m.name === 'Brows';
    m.material = m.material.clone();
    if (body) mul(m.material, skin + warm, skin, skin - warm);
    if (locks) mul(m.material, ...hair);
    if (brows) mul(m.material, ...hair.map((n) => Math.sqrt(n)));
    if (m === eyes) mul(m.material, 1 + eyesTone, 1, 1 - eyesTone * 0.65);
    const src = m.geometry;
    const g = new src.constructor();
    g.index = src.index;
    g.morphAttributes = src.morphAttributes;
    g.morphTargetsRelative = src.morphTargetsRelative;
    g.groups = src.groups;
    for (const [key, a] of Object.entries(src.attributes))
      g.setAttribute(key, key === 'position' ? a.clone() : a);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i),
        v = y - level,
        u = z - depth;
      if (v < -0.155 || Math.abs(x) > 0.14) continue;
      const neck = smooth((v + 0.155) / 0.063);
      const face = smooth((u + 0.08) / 0.076) * neck;
      const jawWeight = face * smooth((-v - 0.027) / 0.053);
      const nose =
        face * smooth((0.025 - Math.abs(x)) / 0.019) * smooth((0.042 - Math.abs(v + 0.027)) / 0.03);
      const cheeks =
        face * smooth((0.031 - Math.abs(v + 0.03)) / 0.025) * smooth((Math.abs(x) - 0.016) / 0.025);
      const crest = smooth((v - 0.019) / 0.08);
      const browLift = brows ? brow + (tilt * (Math.abs(x) - 0.034)) / 0.027 : 0;
      pos.setXYZ(
        i,
        x * (1 + width * neck + jaw * jawWeight + cheek * cheeks) + part * crest,
        y + chin * jawWeight + browLift,
        z + bridge * nose,
      );
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
    m.geometry = g;
  });
  actor.userData.faceId = id;
}
