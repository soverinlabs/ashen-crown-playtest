import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { jobs } from './people.mjs';

const Y = new T.Vector3(0, 1, 0);
const brass = 0xc79653,
  stitched = 0x704028,
  steel = 0x4c6170;
// One mesh per moving part, even for multi-layered helmets and shoulder plates.
function lathe(parts, profile, color, depth = 1, sweep = 0, wobble = 0, segments = 32) {
  const g = new T.LatheGeometry(
    profile.map(([x, y]) => new T.Vector2(x, y)),
    segments,
    sweep,
    Math.PI * 2 - sweep * 2,
  );
  const p = g.attributes.position,
    colors = new Float32Array(p.count * 3),
    c = new T.Color(color);
  for (let i = 0; i < p.count; i++) {
    const a = i % profile.length,
      j = Math.floor(i / profile.length);
    const u = j / segments,
      theta = u * Math.PI * 2;
    const r = 1 + wobble * (Math.sin(8 * theta) + 0.5 * Math.cos(5 * theta));
    p.setXYZ(
      i,
      r * p.getX(i),
      p.getY(i) + wobble * profile[a][0] * Math.cos(3 * theta),
      r * depth * p.getZ(i),
    );
    c.toArray(colors, i * 3);
    const shade = (profile[a][2] ?? 1) * (1 + 0.05 * Math.sin(11 * theta));
    for (let k = 0; k < 3; k++) colors[i * 3 + k] *= shade;
    g.attributes.uv.setXY(i, u, 0.4 + 1.2 * p.getY(i));
  }
  g.setAttribute('color', new T.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  parts.push(g);
  return g;
}
function wear(parts, name, bone, material, pos, rot, size, actor) {
  const g = mergeGeometries(parts);
  const obj = new T.Mesh(g, material);
  obj.name = name;
  g.applyMatrix4(
    new T.Matrix4()
      .compose(pos, rot, size)
      .premultiply(actor.matrixWorld)
      .premultiply(bone.matrixWorld.clone().invert()),
  );
  bone.add(obj);
}
// A continuous crown with biased folds and woven bands. Shared ring edges
// keep the stripes attached on a head turn and avoid coplanar trim layers.
function headcloth(parts, kind, dye, trim, job) {
  const tall = kind === 'crest';
  const cloth = tall ? '#' + dye : job === 11 ? 0xf3dfb4 : 0xe2bf89;
  const edge = tall ? '#' + trim : job === 11 ? '#' + dye : '#' + trim;
  const profile = [
    [0.088, 0.037, 0.55],
    [0.104, 0.034],
    [0.11, 0.04],
    [0.118, 0.056],
    [0.116, 0.061, 0.72],
    [0.119, 0.065],
    [0.12, 0.072],
    [0.118, 0.078, 0.7],
    [0.113, 0.084, 0.57],
    [0.118, 0.091],
    [0.108, 0.107],
    [0.102, 0.11, 0.61],
    [0.099, 0.116],
    [0.082, tall ? 0.157 : 0.131],
    [0.056, tall ? 0.176 : 0.14],
    [0, tall ? 0.172 : 0.138],
  ];
  const g = lathe(parts, profile, cloth, 1.18, 0, 0.013);
  const { position: p, color, uv } = g.attributes;
  const accent = new T.Color(edge);
  for (let i = 0; i < p.count; i++) {
    const k = i % profile.length,
      a = uv.getX(i) * 2 * Math.PI;
    // Wind the binding diagonally, keeping the brow and crown clear.
    const shift = Math.sin(a + 0.5) * Math.sin((k * Math.PI) / 7.5);
    p.setY(i, p.getY(i) + 0.009 * shift);
    if (k >= 12) p.setX(i, p.getX(i) + (k - 12) * (tall ? -0.012 : 0.004));
    if (k === 5 || k === 6 || k === 7) {
      const light = k === 7 ? 0.64 : 1;
      color.setXYZ(i, accent.r * light, accent.g * light, accent.b * light);
    }
  }
  g.computeVertexNormals();
}

export function finery(actor, id, base, job, dye, trim, regional) {
  const military = [1, 15, 16].includes(job),
    cut = id % 3;
  const local =
    regional &&
    { 3: 'fold', 8: 'cap', 11: 'fold', 14: 'straw', 19: cut === 1 ? 'crest' : null }[job];
  const kind = local || (military ? 'helm' : jobs[job][1]);
  const covered =
    local ||
    cut === ([4, 7, 9, 12, 14, 17, 19, 20, 23].includes(job) ? 1 : 0) ||
    (military && cut === 1) ||
    (job === 0 && cut === 2);
  const bones = {};
  let weave, boots;
  actor.updateWorldMatrix(true, true);
  actor.traverse((o) => {
    if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] = o;
    if (o.isMesh && /linen$/.test(o.material.name)) weave = o.material;
    if (o.isMesh && /boots/.test(o.name)) boots = o;
  });
  const loc = (b) =>
    b.getWorldPosition(new T.Vector3()).applyMatrix4(actor.matrixWorld.clone().invert());
  const polished = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    metalness: 0.72,
    roughness: 0.39,
  });
  const wool = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.84,
    map: weave?.map ?? null,
    color: weave ? 0xffffff : 0xd0c6b8,
  });
  const eyes = actor.getObjectByName('Eyes').geometry;
  if (!eyes.boundingBox) eyes.computeBoundingBox();
  const pos = eyes.boundingBox.getCenter(new T.Vector3());
  const body = actor.getObjectByName('Body').geometry;
  if (!body.boundingBox) body.computeBoundingBox();
  const height = body.boundingBox.max.y,
    scale = (height - pos.y) / 0.109;
  if (covered) {
    const parts = [],
      d = 1.18,
      scarf = [11, 12, 20].includes(job) ? 0xe7d9bf : '#' + trim;
    pos.z -= 0.085 * scale;
    const hair = actor.getObjectByName('Hair');
    if (hair) {
      const attr = hair.geometry.attributes.position;
      // Tuck only the crown under the hat. Keep side locks and long hair.
      const source = hair.geometry,
        g = new T.BufferGeometry();
      g.index = source.index;
      g.morphAttributes = source.morphAttributes;
      g.morphTargetsRelative = source.morphTargetsRelative;
      for (const [key, a] of Object.entries(source.attributes))
        g.setAttribute(key, key === 'position' ? a.clone() : a);
      for (let i = 0; i < attr.count; i++) {
        const h = (attr.getY(i) - pos.y) / scale;
        const t = T.MathUtils.smoothstep(h, 0.024, 0.079);
        const z = attr.getZ(i) - pos.z;
        g.attributes.position.setXYZ(
          i,
          attr.getX(i) * (1 - 0.28 * t),
          attr.getY(i) - 0.038 * t,
          pos.z + z * (1 - 0.29 * t),
        );
      }
      g.computeBoundingBox();
      g.computeBoundingSphere();
      hair.geometry = g;
    }
    if (kind === 'helm') pos.y += 0.014 * scale;
    if (kind === 'fold' || kind === 'crest') {
      headcloth(parts, kind, dye, trim, job);
    } else if (kind === 'straw') {
      const straw = cut ? 0xc28f49 : 0xf6cb7d;
      lathe(
        parts,
        [
          [0.202, 0.038, 0.68],
          [0.206, 0.044],
          [0.202, 0.05],
          [0.142, 0.057],
          [0.098, 0.066, 0.7],
          [0.093, 0.115],
          [0.081, 0.137],
          [0.064, 0.144],
          [0, 0.141],
        ],
        straw,
        1.09,
        0,
        0.014,
        48,
      );
      lathe(
        parts,
        [
          [0.101, 0.065],
          [0.1, 0.07, 0.6],
          [0.096, 0.091],
          [0.096, 0.094, 0.55],
        ],
        '#' + dye,
        1.1,
      );
      for (let i = 0; i < 7; i++)
        lathe(
          parts,
          [
            [0.116 + i * 0.012, 0.065 - i * 0.0017],
            [0.119 + i * 0.012, 0.065 - i * 0.0017],
          ],
          0xb17a3c,
          1.09,
          0,
          0.014,
          48,
        );
    } else if (kind === 'helm') {
      lathe(
        parts,
        [
          [0.124, 0.019],
          [0.123, 0.028],
          [0.1, 0.047, 0.6],
          [0.095, 0.091],
          [0.086, 0.112],
          [0.057, 0.132],
          [0.022, 0.141],
          [0, 0.141],
        ],
        steel,
        d,
      );
      lathe(
        parts,
        [
          [0.127, 0.019],
          [0.127, 0.026],
          [0.124, 0.028],
        ],
        brass,
        d,
      );
      lathe(
        parts,
        [
          [0.102, 0.046],
          [0.099, 0.061],
          [0.098, 0.063],
        ],
        job === 1 ? brass : stitched,
        d,
      );
      lathe(
        parts,
        [
          [0.023, 0.138],
          [0.019, 0.147],
          [0, 0.15],
        ],
        brass,
        d,
      );
      lathe(
        parts,
        [
          [0.098, -0.069],
          [0.104, -0.036],
          [0.104, 0.047],
        ],
        0x4a3c37,
        d,
        0.98,
      );
    } else if (kind === 'hood') {
      const hood = '#' + dye;
      lathe(
        parts,
        [
          [0.166, -0.188],
          [0.141, -0.132, 0.6],
          [0.12, -0.093],
          [0.115, -0.039],
          [0.12, 0.05],
        ],
        hood,
        1.26,
        0.76,
        0.042,
      );
      lathe(
        parts,
        [
          [0.12, 0.046],
          [0.105, 0.099],
          [0.084, 0.13],
          [0.033, 0.148],
          [0, 0.155],
        ],
        hood,
        1.26,
        0,
        0.018,
      );
      lathe(
        parts,
        [
          [0.119, 0.042],
          [0.125, 0.046],
          [0.126, 0.054],
          [0.119, 0.064],
        ],
        scarf,
        1.27,
        0,
        0.01,
      );
    } else if (kind === 'wrap') {
      lathe(
        parts,
        [
          [0.096, 0.024],
          [0.101, 0.041],
          [0.098, 0.064, 0.72],
          [0.093, 0.098],
          [0.076, 0.119],
          [0.046, 0.133],
          [0, 0.136],
        ],
        scarf,
        d,
        0,
        0.022,
      );
      lathe(
        parts,
        [
          [0.1, 0.026],
          [0.103, 0.034],
          [0.103, 0.043, 0.63],
          [0.105, 0.048],
          [0.099, 0.071],
        ],
        scarf,
        d,
        0,
        0.009,
      ).rotateX(0.063);
    } else {
      lathe(
        parts,
        [
          [0.096, 0.029],
          [0.101, 0.053],
          [0.129, 0.076],
          [0.12, 0.104],
          [0.074, 0.127],
          [0, 0.129],
        ],
        '#' + dye,
        d,
        0,
        0.025,
      ).rotateZ(0.083);
      lathe(
        parts,
        [
          [0.1, 0.023],
          [0.102, 0.031],
          [0.102, 0.054],
          [0.099, 0.056],
        ],
        scarf,
        d,
      );
      lathe(
        parts,
        [
          [0.102, 0.029],
          [0.103, 0.033],
        ],
        brass,
        d,
      );
    }
    const box = new T.Box3();
    for (const panel of parts) {
      panel.computeBoundingBox();
      box.union(panel.boundingBox);
    }
    actor.userData.hat = {
      kind,
      radius: scale * Math.max(box.max.x, -box.min.x),
      height: scale * (box.max.y + (kind === 'helm' ? 0.014 : 0)),
      color: new T.Color().fromBufferAttribute(parts[0].attributes.color, 2),
    };
    wear(
      parts,
      'Headwear',
      bones.Head,
      kind === 'helm' ? polished : wool,
      pos,
      new T.Quaternion(),
      new T.Vector3().setScalar(scale),
      actor,
    );
  }
  for (const side of ['Left', 'Right']) {
    if (military) {
      const arm = bones[side + 'Arm'],
        center = loc(arm),
        axis = center
          .clone()
          .sub(loc(bones[side + 'ForeArm']))
          .normalize();
      const parts = [];
      for (let i = 0; i < 3; i++) {
        const t = -0.045 * i,
          r = 0.108 + i * 0.001;
        lathe(
          parts,
          [
            [r, t - 0.032, 0.59],
            [r, t - 0.025],
            [r - 0.009, t + 0.019],
            [r - 0.028, t + 0.054],
            [0.043, t + 0.08],
            [0, t + 0.085],
          ],
          steel,
          1.04,
        );
        lathe(
          parts,
          [
            [r + 0.002, t - 0.031],
            [r + 0.003, t - 0.022],
            [r, t - 0.019],
          ],
          job === 1 ? brass : 0xa7acb3,
          1.04,
        );
      }
      wear(
        parts,
        'Shoulder guard',
        arm,
        polished,
        center.addScaledVector(axis, -0.037),
        new T.Quaternion().setFromUnitVectors(Y, axis),
        new T.Vector3().setScalar(height / 1.76),
        actor,
      );
    }
    if (!boots || (cut === 2 && !military)) continue;
    const p = boots.geometry.attributes.position,
      bone = bones[side + 'Leg'],
      axis = loc(bone)
        .sub(loc(bones[side + 'Foot']))
        .normalize();
    const level = height * (base % 2 ? 0.165 : 0.151);
    const box = new T.Box3(),
      v = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if ((side === 'Left') === v.x > 0 && Math.abs(v.y - level) < 0.028) box.expandByPoint(v);
    }
    if (box.isEmpty()) continue;
    const center = box.getCenter(new T.Vector3()),
      size = box.getSize(new T.Vector3());
    const parts = [],
      r = size.x * 0.52,
      d = size.z / size.x;
    lathe(
      parts,
      [
        [r - 0.005, -0.021],
        [r + 0.003, -0.019],
        [r + 0.005, 0.016],
        [r + 0.003, 0.019],
        [r - 0.004, 0.02],
      ],
      military ? steel : stitched,
      d,
      0,
      0,
      16,
    );
    lathe(
      parts,
      [
        [r + 0.006, 0.009],
        [r + 0.006, 0.013],
      ],
      military ? brass : 0xb18b61,
      d,
      0,
      0,
      16,
    );
    wear(
      parts,
      'Boot strap',
      bone,
      military ? polished : wool,
      center,
      new T.Quaternion().setFromUnitVectors(Y, axis),
      new T.Vector3(1, 1, 1),
      actor,
    );
  }
}
