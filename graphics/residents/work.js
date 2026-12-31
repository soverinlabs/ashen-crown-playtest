import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Arabian Horse, Grab3D, CC0. Reuse the existing local campaign asset.
let mare;
export function horseModel() {
  mare ??= new GLTFLoader().loadAsync('/ride/mare.glb');
  return mare;
}
async function stable(station, job, id) {
  const { scene, animations } = await horseModel();
  const horse = clone(scene);
  horse.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    m.material = m.material.clone();
    m.material.metalness = 0;
    m.material.roughness = 0.92;
    m.material.normalScale?.setScalar(0.36);
    m.material.color.setHex(0xe4ceae);
    m.material.roughnessMap = null;
  });
  horse.position.z = job === 14 ? 0.8 : 2.23;
  horse.rotation.y = job === 14 ? Math.PI / 2 : 0;
  station.add(horse);
  const head = horse.getObjectByName('head'),
    lines = [];
  if (job === 13) {
    part(head, 'bit', ({ rod, ring }) => {
      rod(-0.112, 0, 0, 0.112, 0, 0, 0.009, brass);
      for (const side of [-1, 1]) {
        ring(0.103 * side, 0, 0, 0.023, 0.006, brass, 0, Math.PI / 2);
        rod(0.103 * side, 0, 0, 0.139 * side, 0.183, -0.184, 0.013, walnut);
        rod(0.139 * side, 0.183, -0.184, 0, 0.217, -0.188, 0.013, walnut);
      }
    });
    for (const side of [-1, 1]) {
      const line = part(station, 'lead', ({ rod }) => rod(0, 0, 0, 0, 1, 0, 0.012, walnut));
      line.position.set(0.27 * side, 1.463, 2.76);
      lines.push([side, line]);
    }
  }
  const mixer = new T.AnimationMixer(horse);
  const idle = mixer.clipAction(animations.find((a) => a.name === 'idle')).play();
  const walk = mixer.clipAction(animations.find((a) => a.name === 'walk')).play();
  return (t, drive, speed) => {
    walk.weight = T.MathUtils.smoothstep(Math.abs(speed), 0, 0.59);
    idle.weight = 1 - walk.weight;
    idle.time = (t + id * 0.31) % idle.getClip().duration;
    walk.time = ((((drive / 1.48) % 1) + 1) % 1) * walk.getClip().duration;
    mixer.update(0);
    if (lines.length) {
      head.updateWorldMatrix(true, false);
      const inv = station.matrixWorld.clone().invert();
      for (const [side, line] of lines) {
        const v = V(0.103 * side, 0, 0)
          .applyMatrix4(head.matrixWorld)
          .applyMatrix4(inv)
          .sub(line.position);
        line.scale.y = v.length();
        line.quaternion.setFromUnitVectors(Y, v.normalize());
      }
    }
  };
}
import { routine } from './workActions.js';
import { V, part, brass, walnut } from './workGeometry.js';
const Q = () => new T.Quaternion(),
  X = V(1, 0, 0),
  Y = V(0, 1, 0);
const add = (a, b) => a.clone().add(b),
  sub = (a, b) => a.clone().sub(b);
function basis(x, y) {
  x = x.clone().normalize();
  const z = V().crossVectors(x, y).normalize();
  return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, V().crossVectors(z, x), z));
}
function solve(a, b, pole, l, r) {
  const d = sub(b, a),
    length = T.MathUtils.clamp(d.length(), Math.abs(l - r) + 0.002, l + r - 0.002);
  d.normalize();
  const along = (length * length + l * l - r * r) / (2 * length);
  const side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
  return a
    .clone()
    .addScaledVector(d, along)
    .addScaledVector(side, Math.sqrt(Math.max(0, l * l - along * along)));
}
// All choreography is relative to a worker with shoulder height 1.38m.
// This is evaluated after the base gait and before cloth follow-through.
export async function createWork(actor, id, base, job) {
  const station = new T.Group(),
    carry = new T.Group();
  station.name = 'Work station';
  carry.name = 'Travel equipment';
  actor.parent.parent.add(station);
  actor.add(carry);
  actor.updateWorldMatrix(true, true);
  const horse = job === 13 || job === 14 ? await stable(station, job, id) : null;
  const bones = {};
  actor.traverse((o) => {
    if (o.isBone) bones[o.name.replace(/^mixamorig:?/i, '')] = o;
  });
  const inv = new T.Matrix4(),
    tmp = new T.Matrix4();
  function refresh() {
    inv.copy(actor.matrixWorld).invert();
  }
  refresh();
  const point = (o) => V().setFromMatrixPosition(o.matrixWorld).applyMatrix4(inv);
  const orientation = (o) =>
    Q().setFromRotationMatrix(
      new T.Matrix4().extractRotation(tmp.multiplyMatrices(inv, o.matrixWorld)),
    );
  const scale = (point(bones.RightArm).y + point(bones.LeftArm).y) / 2.76;
  const actorScale = actor.scale.y * actor.parent.scale.y;
  station.scale.setScalar(scale * actorScale);
  carry.scale.setScalar(scale);
  const limbs = ['Left', 'Right'].map((side, i) => {
    const [arm, elbow, wrist, middle, index, hip, knee, foot] = [
      'Arm',
      'ForeArm',
      'Hand',
      'HandMiddle1',
      'HandIndex1',
      'UpLeg',
      'Leg',
      'Foot',
    ].map((k) => bones[side + k]);
    return {
      s: i ? -1 : 1,
      arm,
      elbow,
      wrist,
      middle,
      index,
      hip,
      knee,
      foot,
      upper: point(arm).distanceTo(point(elbow)),
      fore: point(elbow).distanceTo(point(wrist)),
      palm: point(middle).distanceTo(point(wrist)),
      thigh: point(hip).distanceTo(point(knee)),
      shin: point(knee).distanceTo(point(foot)),
      fingers: ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'].map((n) =>
        [1, 2, 3].map((j) => bones[side + 'Hand' + n + j]),
      ),
    };
  });
  function rotate(b, q, k = 1) {
    const parent = orientation(b.parent).invert();
    b.quaternion.slerp(parent.multiply(q), k);
    b.updateMatrixWorld(true);
  }
  function aim(b, child, to, k) {
    const start = point(b),
      a = sub(point(child), start).normalize(),
      d = sub(to, start).normalize();
    rotate(b, Q().setFromUnitVectors(a, d).multiply(orientation(b)), k);
  }
  function lower(amount, back, weight) {
    const soles = limbs.map((o) => [point(o.foot), orientation(o.foot)]);
    const pelvis = bones.Hips;
    const pos = point(pelvis).add(V(0, -amount * scale, -back * scale));
    pelvis.position.copy(
      pos
        .applyMatrix4(actor.matrixWorld)
        .applyMatrix4(inv.copy(pelvis.parent.matrixWorld).invert()),
    );
    refresh();
    pelvis.updateMatrixWorld(true);
    limbs.forEach(({ hip, knee, foot, thigh, shin, s }, i) => {
      const [end, q] = soles[i];
      if (job === 13) {
        const lift = T.MathUtils.smoothstep(weight, i ? 0.17 : 0.02, i ? 1 : 0.85);
        end.z += (0.249 * scale - end.z) * lift;
        end.y += (0.141 * lift + 0.046 * Math.sin(lift * Math.PI)) * scale;
      }
      const bend = solve(point(hip), end, V((job === 13 ? 0.05 : 0.21) * s, 0, 1), thigh, shin);
      aim(hip, knee, bend, 1);
      aim(knee, foot, end, 1);
      rotate(foot, q);
    });
  }
  function reach(limb, p, k) {
    if (!p || !k) return;
    const { s, arm, elbow, wrist, middle, index, upper, fore, palm, fingers } = limb;
    const target = V(...p.slice(0, 3)).multiplyScalar(scale);
    const along = V(-s * (p[0] * s < 0.1 ? 0.57 : 0.15), p[3] ?? -0.24, 1).normalize();
    const across = V(0, 1, p[4] ?? 0.08);
    const pole = V(0.71 * s, -0.82, -0.84);
    if (carry.rotation.y !== 0)
      for (const v of [target, along, across, pole]) v.applyQuaternion(carry.quaternion);
    const end = target.clone().addScaledVector(along, -palm);
    const joint = solve(point(arm), end, pole, upper, fore);
    aim(arm, elbow, joint, k);
    aim(elbow, wrist, end, k);
    const palmQ = basis(
      sub(point(middle), point(wrist)),
      sub(point(index), point(middle)),
    ).invert();
    rotate(wrist, basis(along, across).multiply(palmQ).multiply(orientation(wrist)), k);
    if (k < 0.01) return;
    const curl = (p[5] ?? 0.82) * k;
    const axis = V(0, -s, 0).applyQuaternion(carry.quaternion);
    if (job === 16)
      axis.applyAxisAngle(V(1, 0, 0).applyQuaternion(carry.quaternion), Math.atan(p[4]));
    for (const [i, chain] of fingers.entries())
      for (const [j, b] of chain.entries()) {
        if (!b) continue;
        const amount = i === 4 ? -0.17 : [0.81, 1.04, 0.61][j];
        rotate(
          b,
          Q()
            .setFromAxisAngle(axis, amount * curl)
            .multiply(orientation(b)),
        );
      }
  }
  const act = routine(station, carry, job, id);
  const tmpScale = V(),
    wheels = station.children.filter((o) => o.name === 'Work wheel');
  let settled = false;
  function work(t, weight, distance = 0, yaw = 0, drive = 0, speed = 0, check = 0) {
    if (horse) {
      const local = drive / station.getWorldScale(tmpScale).z;
      horse(t, local, speed);
      if (job === 13) for (const wheel of wheels) wheel.rotation.x = local / 0.269;
    }
    carry.rotation.y = yaw;
    station.visible = carry.visible = true;
    const w = T.MathUtils.clamp(weight, 0, 1);
    if (check > 0) {
      // A distant trader may have skipped the frames when they released the tool.
      if (!settled) {
        act(5, 0, 0);
        settled = true;
      }
      refresh();
      lower(0.049 * check, 0.035 * check, check);
      for (const b of [bones.Spine, bones.Spine1, bones.Spine2, bones.Head])
        rotate(
          b,
          Q()
            .setFromAxisAngle(X, (b === bones.Head ? 0.25 : 0.085) * check)
            .multiply(orientation(b)),
        );
      reach(limbs[1], [-0.14, 1.06, job === 9 || job === 19 ? 0.38 : 0.45, -0.62, 0, 0.28], check);
      return;
    }
    if (w === 0 && settled && carry.children.length === 0) return;
    settled = w === 0;
    refresh();
    const state = act(w === 0 && !carry.children.length ? 5 : t, w, distance);
    if (state.drop && w > 0) lower(state.drop * w, (state.back ?? state.drop * 0.26) * w, w);
    const lean = (state.lean ?? 0.1) * w,
      twist = (state.turn ?? 0) * w,
      look = (state.look ?? 0.37) * w;
    if (w > 0) {
      for (const b of [bones.Spine, bones.Spine1, bones.Spine2]) {
        rotate(
          b,
          Q()
            .setFromAxisAngle(Y, twist / 3)
            .multiply(Q().setFromAxisAngle(X, lean / 3))
            .multiply(orientation(b)),
        );
      }
      rotate(
        bones.Head,
        Q()
          .setFromAxisAngle(X, look - lean)
          .multiply(Q().setFromAxisAngle(Y, (state.scan ?? 0) * w))
          .multiply(orientation(bones.Head)),
      );
    }
    reach(limbs[0], state.l, state.lk ?? w);
    reach(limbs[1], state.r, state.rk ?? w);
    state.equip?.(limbs);
  }
  work.station = station;
  work.carry = carry;
  return work;
}
