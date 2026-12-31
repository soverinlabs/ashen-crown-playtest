import * as T from 'three';

const V = (...xyz) => new T.Vector3(...xyz);
const Q = () => new T.Quaternion();
const ease = T.MathUtils.smoothstep;
function basis(x, y) {
  x.normalize();
  const z = V().crossVectors(x, y).normalize();
  return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, V().crossVectors(z, x), z));
}

// Same two-link solve as residents/work.js. Work in the actor's space so a
// broad or narrow rig can reach the shared world point with its actual palm.
function arm(m, right) {
  const bones = {};
  const prefix = right ? 'Right' : 'Left';
  const s = right ? -1 : 1;
  m.actor.traverse((o) => {
    if (o.isBone) bones[o.name.replace(/^mixamorig:?/i, '')] = o;
  });
  const [upper, elbow, wrist, middle, index] = [
    'Arm',
    'ForeArm',
    'Hand',
    'HandMiddle1',
    'HandIndex1',
  ].map((part) => bones[prefix + part]);
  const inv = new T.Matrix4(),
    tmp = new T.Matrix4();
  const pos = (b) => V().setFromMatrixPosition(b.matrixWorld).applyMatrix4(inv);
  const rot = (b) =>
    Q().setFromRotationMatrix(
      new T.Matrix4().extractRotation(tmp.multiplyMatrices(inv, b.matrixWorld)),
    );
  function orient(b, q, w = 1) {
    b.quaternion.slerp(rot(b.parent).invert().multiply(q), w);
    b.updateMatrixWorld(true);
  }
  function aim(b, child, target, weight) {
    const p = pos(b);
    orient(
      b,
      Q()
        .setFromUnitVectors(pos(child).sub(p).normalize(), target.clone().sub(p).normalize())
        .multiply(rot(b)),
      weight,
    );
  }
  return (point, weight, lean, curl) => {
    m.actor.updateWorldMatrix(true, true);
    inv.copy(m.actor.matrixWorld).invert();
    if (weight > 0) {
      // Carry the shoulder forward with the chest before extending the arm.
      const reach = lean * weight;
      for (const [bone, pitch, turn] of [
        [bones.Spine, 0.84, 0.26],
        [bones.Spine1, 0.12, 0.2],
        [bones.Spine2, 0.04, 0.16],
        [bones.Head, -0.84, -0.56],
        [bones[prefix + 'Shoulder'], 0, 0.7],
      ]) {
        orient(
          bone,
          Q()
            .setFromEuler(new T.Euler(pitch * reach, -s * turn * reach, 0))
            .multiply(rot(bone)),
        );
      }
      const start = pos(upper);
      const a = start.distanceTo(pos(elbow)),
        b = pos(elbow).distanceTo(pos(wrist));
      const palm = pos(wrist).distanceTo(pos(middle));
      const target = point.clone().applyMatrix4(inv);
      const along = V(-s * 0.18, 0.15, 1).normalize();
      const goal = target.addScaledVector(along, -palm);
      const dir = goal.clone().sub(start);
      const length = T.MathUtils.clamp(dir.length(), Math.abs(a - b) + 0.002, a + b - 0.002);
      dir.normalize();
      const pole = V(s * 0.63, -1, -0.65);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      const d = (length * length + a * a - b * b) / (2 * length);
      const joint = start
        .clone()
        .addScaledVector(dir, d)
        .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - d * d)));
      aim(upper, elbow, joint, weight);
      aim(elbow, wrist, goal, weight);
      const hand = basis(pos(middle).sub(pos(wrist)), pos(index).sub(pos(middle)));
      const up = basis(along, V(s, 0, 0));
      orient(wrist, up.clone().multiply(hand.invert()).multiply(rot(wrist)), weight);
      const axis = V(0, -s, 0).applyQuaternion(up);
      for (const finger of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) {
        for (let i = 1; i <= 3; i++) {
          const bone = bones[prefix + 'Hand' + finger + i];
          if (!bone) continue;
          const angle = finger === 'Thumb' ? -0.12 : [0, 0.28, 0.56, 0.34][i];
          orient(
            bone,
            Q()
              .setFromAxisAngle(axis, angle * curl * weight)
              .multiply(rot(bone)),
          );
        }
      }
    }
    return middle.getWorldPosition(V());
  };
}

// Support the object from below. The giver keeps it until both palms meet.
export function itemPose(player, other, model, item, buying, horse) {
  const self = arm(player, true);
  const partner = horse ? null : arm(other, false);
  const size = { 'an apple': 0.125, 'a loaf': 0.34, 'a cup': 0.185, 'a jug': 0.32, oats: 0.225 }[
    item
  ];
  const lift = size * (item === 'a jug' ? 0.46 : item === 'a loaf' ? 0.21 : 0.32) + 0.021;
  const grain = horse && model?.getObjectByName('grain');
  if (model) {
    model.visible = false;
    model.name = 'Held ' + item;
    model.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
    player.root.parent.add(model);
  }
  return (t, muzzle) => {
    const p = player.root.position,
      q = other.root.position;
    const forward = (muzzle ?? q).clone().sub(p).setY(0).normalize();
    const right = V(-forward.z, 0, forward.x);
    const toward = ease(t, 0.12, 0.94);
    const release = ease(t, 1.18, 2.05);
    const extend = toward - release;
    const hand = (root, direction) =>
      root
        .clone()
        .addScaledVector(right, 0.21)
        .addScaledVector(forward, direction * 0.29)
        .setY(root.y + 0.96);
    // The potter's stock rises above the counter. Keep the cup and the
    // receiving hand above the neighbouring pitchers for the whole reach.
    const pottery = buying && item === 'a cup';
    const ready = hand(p, 1);
    let palm;
    if (horse) {
      const target = muzzle.clone().addScaledVector(forward, -0.055);
      target.y += item ? -lift : 0.14 + 0.042 * Math.sin(12 * t);
      palm = self(
        ready.lerp(target, extend),
        ease(t, 0, 0.48) - ease(t, 1.66, 2.16),
        0.26 * extend,
        item ? 0.43 : 0.08,
      );
    } else {
      const near = hand(q, -1);
      if (pottery) {
        ready.y += 0.22;
        near.y += 0.35;
      }
      const shared = p
        .clone()
        .lerp(q, 0.5)
        .addScaledVector(right, 0.16)
        .setY(p.y + (pottery ? 1.3 : 1.19));
      const source = ease(t, 0, 0.47) - ease(t, 1.2, 1.88);
      const receive = ease(t, 0.36, 0.81) - ease(t, 2.08, 2.58);
      const side = item === 'an apple' || pottery ? 0.033 : 0.056;
      const lean = T.MathUtils.clamp((p.distanceTo(q) - 1.02) * 1.12, 0.06, 0.74) * extend;
      const a = self(
        ready.lerp(shared.clone().addScaledVector(forward, -side), extend),
        buying ? receive : source,
        lean,
        0.54,
      );
      const b = partner(
        near.lerp(shared.clone().addScaledVector(forward, side), extend),
        buying ? source : receive,
        lean,
        0.54,
      );
      const transfer = ease(t, 0.91, 1.17);
      palm = a.lerp(b, buying ? 1 - transfer : transfer);
    }
    if (!model) return;
    if (grain) {
      grain.position.y = 0.2 - 0.33 * ease(t, 0.97, 1.24);
      grain.visible = t < 1.24;
    }
    model.position.copy(palm);
    model.position.y += lift;
    model.rotation.set(0, Math.atan2(forward.x, forward.z), 0);
    model.scale.setScalar(
      size * (ease(t, 0.12, 0.35) - (horse && !grain ? ease(t, 1.03, 1.24) : ease(t, 1.98, 2.23))),
    );
    model.visible = model.scale.x > 0.001;
  };
}
