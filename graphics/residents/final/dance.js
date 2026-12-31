// Mesh2Motion (CC0) dance gestures. See danceExtract.cjs for source checks.
// Preserve the recorded upper body. Rebuild the steps from each rig's hip,
// shin and shoe measurements so that contacts hold across all body sizes.
import { Vector3, Quaternion, Matrix4 } from 'three';
import data from './danceTracks.json';

const V = (...a) => new Vector3(...a),
  Q = () => new Quaternion();
const X = V(1),
  Y = V(0, 1);
const { cos, sin, PI, sqrt, max, min } = Math;
const rot = (axis, r) => Q().setFromAxisAngle(axis, r);
const names = [
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'LeftShoulder',
  'RightShoulder',
];
const clips = Object.values(data).map((frames) => {
  const samples = frames.map((row) => {
    const a = row.map((n) => n * 0.0001),
      f = [V().fromArray(a)];
    for (let j = 3; j < 35; j += 4) f.push(Q().fromArray(a, j).normalize());
    for (let j = 35; j < 53; j += 3) f.push(V().fromArray(a, j).normalize());
    return f;
  });
  // Remove small differences between the first and last captured frame.
  for (const [i, s] of samples.entries()) {
    const x = i / 96;
    for (const [j, v] of s.entries()) {
      const a = samples[0][j],
        b = samples[96][j];
      if (v.isQuaternion) v.premultiply(Q().slerp(a.clone().multiply(b.clone().invert()), x));
      else v.addScaledVector(a.clone().sub(b), x);
    }
  }
  return samples;
});
function sample(clip, u) {
  const f = 96 * (u - Math.floor(u)),
    i = f | 0;
  return clip[i].map((v, j) =>
    v.isQuaternion ? v.clone().slerp(clip[i + 1][j], f - i) : v.clone().lerp(clip[i + 1][j], f - i),
  );
}
export function dance({ root, actor, travel, person, motion, clothPose }) {
  const { id, phase, height, style, base } = person;
  const kind = id % 3,
    clip = clips[kind],
    scale = height / 1.72;
  const B = {},
    R = {},
    inv = new Matrix4(),
    tmp = new Matrix4(),
    m = new Matrix4();
  const local = (b) => tmp.multiplyMatrices(inv, b.matrixWorld);
  const point = (b) => V().setFromMatrixPosition(local(b));
  const orientation = (b) => Q().setFromRotationMatrix(m.extractRotation(local(b)));
  const refresh = () => {
    root.updateWorldMatrix(true, true);
    inv.copy(actor.matrixWorld).invert();
  };
  const reset = () => {
    travel.position.set(0, 0, 0);
    travel.quaternion.identity();
    refresh();
  };
  reset();
  actor.traverse((b) => {
    if (!b.isBone) return;
    const k = b.name.replace(/^mixamorig:?/i, '');
    B[k] = b;
    R[k] = orientation(b);
  });
  // Add lateral clearance near the hem during knee bends. The cloth solver
  // resets these vertices from the original garment on every pose.
  const flares = [];
  actor.traverse((o) => {
    if (
      !o.isSkinnedMesh ||
      !/winter_coat|male_boho|medieval_dress|Apron|WrapTasset|WrapBraid|WrapKey/.test(o.name)
    )
      return;
    const p = o.geometry.attributes.position;
    const transform = local(o);
    const waist = base % 2 ? 1.066 : 0.906;
    const pt = V();
    for (let i = 0; i < p.count; i++) {
      const { x, y, z } = pt.fromBufferAttribute(p, i).applyMatrix4(transform);
      if (y >= waist || (y >= 0.76 && Math.abs(x) >= 0.24)) continue;
      const falloff = min(1, (waist - y) / (base % 2 ? 0.22 : 0.42));
      flares.push({ p, i, x: x * falloff, z: z * falloff });
    }
  });
  reset();
  motion.pose(0, 'idle');
  const pelvis = point(B.Hips);
  const legs = ['Left', 'Right'].map((k, i) => {
    const [hip, knee, foot, arm, elbow, hand, tip] = [
      'UpLeg',
      'Leg',
      'Foot',
      'Arm',
      'ForeArm',
      'Hand',
      'HandMiddle1',
    ].map((x) => B[k + x]);
    return {
      i,
      s: 1 - i * 2,
      hip,
      knee,
      foot,
      arm,
      elbow,
      hand,
      tip,
      sole: point(foot),
      q: orientation(foot),
      thigh: point(knee).distanceTo(point(hip)),
      shin: point(foot).distanceTo(point(knee)),
    };
  });
  function orient(b, q) {
    b.quaternion.copy(orientation(b.parent)).invert().multiply(q).normalize();
    b.updateMatrixWorld(true);
  }
  function aim(b, child, dir) {
    const axis = point(child).sub(point(b)).normalize();
    orient(b, Q().setFromUnitVectors(axis, dir.normalize()).multiply(orientation(b)));
  }
  function pose(t) {
    reset();
    motion.pose(t, 'idle');
    const beat = (t * [5, 2, 3][kind]) / 6 + phase;
    const u = beat - Math.floor(beat);
    const f = sample(clip, u);
    const mirror = style.weight < 0;
    if (mirror) {
      for (const v of f) {
        if (v.isQuaternion) {
          v.y = -v.y;
          v.z = -v.z;
        } else v.x = -v.x;
      }
      for (const [l, r] of [
        [7, 8],
        [9, 12],
        [10, 13],
        [11, 14],
      ])
        [f[l], f[r]] = [f[r], f[l]];
    }
    const a = 2 * PI * u;
    const twist = 0.07 * sin(PI * t + phase * 6);
    const yaw = rot(Y, twist);
    const hips = pelvis.clone();
    hips.x = f[0].x * scale * (kind === 1 ? 0.61 : 1.08) * style.sway;
    // Shift onto the supporting leg as the other foot leaves the floor.
    if (kind === 2)
      hips.x += (mirror ? 1 : -1) * 0.085 * scale * Math.sign(sin(a)) * sin(2 * a) ** 2;
    hips.z += scale * (f[0].z + [0.08, 0.05, 0.06][kind] - 0.035);
    hips.y -=
      scale *
      (0.029 + ([0.916, 0.936, 0.878][kind] - f[0].y) * style.bob * (kind === 1 ? 0.39 : 1));
    for (const [i, k] of names.entries()) {
      const q = Q().slerp(f[i + 1], i === 0 ? 0.26 : i === 5 ? 0.84 : 0.94);
      if (i === 5) q.premultiply(rot(Y, 0.11 * sin(t * PI + phase * 4)));
      orient(B[k], q.premultiply(yaw).multiply(R[k]));
    }
    for (const L of legs) {
      const { s, i, sole, hip, thigh, shin } = L;
      const pos = (L.target = sole.clone());
      const lead = mirror ? -s : s;
      const w = (u + (mirror ? 1 - i : i) * 0.5) % 1;
      // Alternating step out, step back. A slower pair of heel and toe
      // accents accompany the swaying and overhead gestures.
      let lift = 0,
        spread = 0.138,
        depth = 0,
        pitch = 0;
      if (kind === 2) {
        const step = min(1, w * 4),
          back = min(1, max(0, (w - 0.25) * 4));
        const span = (cos(PI * back) - cos(PI * step)) * 0.5;
        spread = 0.095 + 0.134 * span;
        lift = 0.076 * sin(4 * PI * w) ** 2 * +(w < 0.5);
        pitch = lift * 2.1;
        depth = 0.067 * span;
      } else {
        const accent = kind === 1 ? max(0, lead * sin(a - 1.32)) : max(0, lead * cos(a - 0.5));
        lift = accent ** 3 * (kind === 1 ? 0.089 : 0.049);
        spread += kind === 1 ? 0.021 : 0.002;
        depth = lift * (kind === 1 ? -1.08 : 0.84);
        pitch = lift * (kind === 1 ? 3.05 : 1.95);
      }
      pos.x = s * spread * scale;
      pos.z += scale * depth;
      pos.y += scale * lift;
      L.pitch = pitch;
      const off = point(hip).sub(point(B.Hips));
      const dx = pos.x - hips.x - off.x,
        dz = pos.z - hips.z - off.z;
      const limit = pos.y + sqrt(max(0, (thigh + shin - 0.004) ** 2 - dx * dx - dz * dz)) - off.y;
      hips.y = min(hips.y, limit) - max(0, 0.024 - Math.abs(hips.y - limit)) ** 2 / 0.096;
    }
    B.Hips.position.copy(hips).applyMatrix4(local(B.Hips.parent).invert());
    B.Hips.updateMatrixWorld(true);
    for (const {
      i,
      s,
      hip,
      knee,
      foot,
      target,
      q,
      pitch,
      thigh,
      shin,
      arm,
      elbow,
      hand,
      tip,
    } of legs) {
      const d = target.clone().sub(point(hip)),
        l = d.length();
      d.normalize();
      const pole = V(0.135 * s + twist, 0, 1);
      pole.addScaledVector(d, -pole.dot(d)).normalize();
      const proj = (thigh * thigh - shin * shin + l * l) / (2 * l);
      aim(
        hip,
        knee,
        d.multiplyScalar(proj).addScaledVector(pole, sqrt(max(0, thigh * thigh - proj * proj))),
      );
      aim(knee, foot, target.clone().sub(point(knee)));
      orient(foot, rot(X, pitch).multiply(q));
      const [upper, fore, palm] = f.slice(9 + 3 * i, 12 + 3 * i);
      upper.x += s * (0.111 + 0.064 * style.arm);
      fore.x += s * 0.052;
      upper.applyQuaternion(yaw);
      fore.applyQuaternion(yaw);
      palm.applyQuaternion(yaw).lerp(fore, 0.46);
      aim(arm, elbow, upper);
      aim(elbow, hand, fore);
      aim(hand, tip, palm);
    }
    clothPose(t, twist + f[1].y);
    const flare = (base % 2 ? 0.1 : 0.045) + min(0.32, 1.35 * (pelvis.y - hips.y));
    for (const { p, i, x, z } of flares) {
      p.setX(i, p.getX(i) + x * flare);
      p.setZ(i, p.getZ(i) + z * flare * (base % 2 ? 1.29 : 0.64));
    }
  }
  return pose;
}
