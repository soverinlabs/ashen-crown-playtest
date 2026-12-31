import { Matrix4, Quaternion, Vector3, MathUtils } from 'three';
import { dance } from './residents/final/dance.js';

const v = (...xyz) => new Vector3(...xyz);
const q = () => new Quaternion();
const X = v(1, 0, 0),
  Y = v(0, 1, 0);
const rotate = (axis, angle) => q().setFromAxisAngle(axis, angle);

function basis(along, across) {
  along.normalize();
  const z = v().crossVectors(along, across).normalize();
  return q().setFromRotationMatrix(new Matrix4().makeBasis(along, v().crossVectors(z, along), z));
}

// Apply after the locomotion solve. The traveller owns heading and translation.
// Work in actor space so that the resident width scale cannot distort the IK.
export function createActions(m) {
  const bones = {},
    pose = [];
  m.actor.traverse((b) => {
    if (!b.isBone) return;
    bones[b.name.replace(/^mixamorig:?/i, '')] = b;
    pose.push({ b, prior: q() });
  });
  const dancePose = dance(m);
  const inv = new Matrix4(),
    tmp = new Matrix4(),
    rotation = new Matrix4();
  function refresh() {
    m.root.updateWorldMatrix(true, true);
    inv.copy(m.actor.matrixWorld).invert();
  }
  const local = (b) => tmp.multiplyMatrices(inv, b.matrixWorld);
  const at = (b) => v().setFromMatrixPosition(local(b));
  const rot = (b) => q().setFromRotationMatrix(rotation.extractRotation(local(b)));
  function orient(b, target) {
    b.quaternion.copy(rot(b.parent)).invert().multiply(target).normalize();
    b.updateMatrixWorld(true);
  }
  function turn(b, axis, angle) {
    orient(b, rotate(axis, angle).multiply(rot(b)));
  }
  function aim(b, child, target) {
    const p = at(b);
    orient(
      b,
      q()
        .setFromUnitVectors(at(child).sub(p).normalize(), target.clone().sub(p).normalize())
        .multiply(rot(b)),
    );
  }
  // The same two-link solve as the paired fight and lift, using this rig's lengths.
  function reach(a, b, c, target, pole) {
    const p = at(a),
      mid = at(b),
      dir = target.clone().sub(p);
    const upper = mid.distanceTo(p),
      lower = mid.distanceTo(at(c));
    const d = MathUtils.clamp(dir.length(), Math.abs(upper - lower) + 0.002, upper + lower - 0.002);
    dir.normalize();
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const u = (d * d + upper * upper - lower * lower) / (2 * d);
    aim(
      a,
      b,
      p
        .addScaledVector(dir, u)
        .addScaledVector(pole, Math.sqrt(Math.max(0, upper * upper - u * u))),
    );
    aim(b, c, target);
  }
  refresh();
  const { Hips, Spine, Spine1, Spine2, Neck, Head } = bones;
  const hipsBefore = v(),
    neutral = at(Hips);
  const scale = m.person.height / 1.72;
  const limbs = ['Left', 'Right'].map((side, i) => {
    const [hip, knee, foot, arm, elbow, wrist, middle, index] = [
      'UpLeg',
      'Leg',
      'Foot',
      'Arm',
      'ForeArm',
      'Hand',
      'HandMiddle1',
      'HandIndex1',
    ].map((k) => bones[side + k]);
    const fingers = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'].map((f) =>
      [1, 2, 3].map((n) => bones[side + 'Hand' + f + n]),
    );
    const palm = at(middle).distanceTo(at(wrist));
    const length = at(arm).distanceTo(at(elbow)) + at(elbow).distanceTo(at(wrist)) + palm;
    return {
      s: i ? -1 : 1,
      hip,
      knee,
      foot,
      arm,
      elbow,
      wrist,
      middle,
      index,
      fingers,
      palm,
      length,
      anchor: at(foot),
      sole: rot(foot),
    };
  });

  function fist(l, hit, load, breath) {
    const { arm, elbow, wrist, middle, index, s, fingers, palm, length } = l;
    const shoulder = at(arm);
    const contact = shoulder
      .clone()
      .addScaledVector(
        v(-s * 0.053, 0.119 - 0.047 * load + 0.009 * breath, 0.244 - 0.067 * load),
        scale,
      );
    const line = v(-0.1 * s, 0.8, 0.63),
      across = v(0, 0.63, -0.78);
    if (s < 0) {
      contact.lerp(shoulder.clone().addScaledVector(v(-0.115 * s, 0.074, 0.974), length), hit);
      line.lerp(v(-0.1 * s, 0.055, 1), hit);
      across.lerp(Y, hit);
    }
    const target = contact.addScaledVector(line.normalize(), -palm);
    reach(arm, elbow, wrist, target, v(s * (0.48 + 0.16 * hit), -0.95, -0.62));
    const current = basis(at(middle).sub(at(wrist)), at(index).sub(at(middle)));
    const desired = basis(line, across);
    orient(wrist, desired.clone().multiply(current.invert()).multiply(rot(wrist)));
    const axis = v(0, -s, 0).applyQuaternion(desired);
    for (const [i, joints] of fingers.entries()) {
      for (const [j, b] of joints.entries()) {
        if (b) turn(b, axis, i === 4 ? -0.15 : [0.79, 0.96, 0.61][j]);
      }
    }
  }
  return (name, t, weight = 1) => {
    const w = MathUtils.clamp(weight, 0, 1);
    if (!w || !name) return;
    const dancing = name === 'dance',
      sit = name === 'sit',
      toss = name === 'toss',
      low = name === 'crouch' || sit,
      strike = name === 'punch';
    if (!dancing && !low && !strike && !toss && name !== 'block') return;
    if (w < 1) {
      for (const { b, prior } of pose) prior.copy(b.quaternion);
      hipsBefore.copy(Hips.position);
    }
    if (dancing) dancePose(t);
    else {
      refresh();
      const step = (a, b) => MathUtils.smoothstep(t, a, b);
      const load = strike ? step(0, 0.19) - step(0.19, 0.33) : 0;
      const hit = strike ? step(0.19, 0.36) - step(0.39, 0.685) : 0;
      const breath = Math.sin(t * 3.65);
      const bend = sit ? 0.205 : low ? 0.327 : 0.067 + 0.035 * load + 0.016 * hit;
      const lean = sit ? 0.105 : low ? 0.454 : 0.081 + 0.115 * hit;
      const yaw = low ? 0 : -0.119 - 0.18 * load + 0.654 * hit;
      const pelvis = neutral
        .clone()
        .addScaledVector(
          v(
            0.033 * (hit - load),
            -bend + 0.005 * breath,
            sit ? -0.482 : low ? -0.155 : 0.054 * hit - 0.045 * load,
          ),
          scale,
        );
      // Capture the undropped foot positions, then anchor both soles even during fades.
      for (const l of limbs) {
        l.goal = at(l.foot);
        l.orientation = rot(l.foot);
      }
      const position = at(Hips).lerp(pelvis, w);
      Hips.position.copy(position.applyMatrix4(local(Hips.parent).invert()));
      Hips.updateMatrixWorld(true);
      for (const b of [Spine, Spine1, Spine2]) {
        turn(b, X, lean / 3);
        turn(b, Y, yaw / 3);
      }
      turn(Neck, Y, -yaw * 0.47);
      turn(Head, Y, -yaw * 0.45);
      turn(Head, X, -lean * 0.78 + 0.046);
      for (const l of limbs) {
        if (toss) {
          const swing = step(0.21, 0.49) - step(0.58, 0.94);
          const target = at(l.arm).addScaledVector(
            l.s < 0
              ? v(-0.06, -0.49 + 0.54 * swing, -0.16 + 0.76 * swing)
              : v(0.12, -0.49, 0.16 - 0.25 * swing),
            scale,
          );
          reach(l.arm, l.elbow, l.wrist, target, v(0.52 * l.s, -0.86, -0.56));
          aim(l.wrist, l.middle, target.clone().add(v(0, -0.54 + swing, 1)));
        } else if (low) {
          const target = at(l.arm).addScaledVector(
            v(0.105 * l.s, sit ? -0.42 : -0.3, 0.324),
            scale,
          );
          reach(l.arm, l.elbow, l.wrist, target, v(0.49 * l.s, -0.83, -0.63));
          aim(l.wrist, l.middle, target.clone().add(v(0, -0.3, 1)));
        } else fist(l, hit, load, breath);
      }
    }
    if (w < 1) {
      for (const { b, prior } of pose) b.quaternion.slerp(prior, 1 - w);
      if (dancing) Hips.position.lerp(hipsBefore, 1 - w);
      refresh();
    }
    if (!dancing) {
      for (const l of limbs) {
        reach(l.hip, l.knee, l.foot, l.goal.lerp(l.anchor, w), v(l.s * (low ? 0.36 : 0.18), 0, 1));
        orient(l.foot, l.orientation.slerp(l.sole, w));
      }
      m.clothPose(t, 0, 0, low ? w : 0, sit ? w : 0);
    }
    m.root.updateMatrixWorld(true);
  };
}
