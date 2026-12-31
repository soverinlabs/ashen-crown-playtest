import sprint from './veyra.json';
import { Vector3, Quaternion, Matrix4 } from 'three';
import { makeCargo } from './cargo.js?r=5';

const V = (...a) => new Vector3(...a),
  Q = () => new Quaternion();
const X = V(1),
  Y = V(0, 1),
  Z = V(0, 0, 1);
const rot = (axis, angle) => Q().setFromAxisAngle(axis, angle);
const delta = (a, b) => a.clone().sub(b);
const { sin, PI, sqrt, min, max } = Math;
const clamp = (x) => max(0, min(x, 1));
function smooth(a, b, x) {
  const f = clamp((x - a) / (b - a));
  return f * f * (3 - 2 * f);
}
function basis(dir, up) {
  const x = dir.clone().normalize(),
    z = V().crossVectors(x, up).normalize();
  return Q().setFromRotationMatrix(new Matrix4().makeBasis(x, V().crossVectors(z, x), z));
}
function bend(start, end, pole, l, r) {
  const dir = delta(end, start),
    d = max(0.001, min(l + r - 0.00001, dir.length()));
  dir.normalize();
  const axis = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const proj = (l * l - r * r + d * d) / (2 * d);
  return start
    .clone()
    .addScaledVector(dir, proj)
    .addScaledVector(axis, sqrt(max(0, l * l - proj * proj)));
}
let tracks;
async function readClips() {
  const data = await (await fetch(new URL('./tracks.json', import.meta.url))).json();
  for (const k in data)
    data[k] = data[k].map((f) => {
      const a = f.map((x) => x * 0.0001);
      const pose = [V().fromArray(a)];
      for (let j = 3; j < 35; j += 4) pose.push(Q().fromArray(a, j).normalize());
      for (let j = 35; j < 53; j += 3) pose.push(V().fromArray(a, j));
      return pose;
    });
  return data;
}
function mix(a, b, w) {
  for (let i = 0; i < a.length; i++) a[i].isQuaternion ? a[i].slerp(b[i], w) : a[i].lerp(b[i], w);
  return a;
}
function sample(frames, t) {
  const n = clamp(t) * 48,
    i = min(47, n | 0);
  return mix(
    frames[i].map((v) => v.clone()),
    frames[i + 1],
    n - i,
  );
}
const profiles = {
  Iria: { clip: 'walk', cycles: 4, stride: 1.2, period: 1.076, spread: 0.087, blink: 0.13 },
  Dock: { clip: 'walk-carry', cycles: 4, stride: 0.9, period: 1.23, spread: 0.122, blink: 0.64 },
  Market: {
    clip: 'walk-relaxed',
    cycles: 4,
    stride: 0.8,
    period: 1.26,
    spread: 0.095,
    blink: 1.17,
  },
  Elena: {
    clip: 'walk',
    cycles: 4,
    stride: 1.02,
    period: 1.16,
    spread: 0.083,
    blink: 1.71,
    style: {
      pace: -0.08,
      lift: 0.071,
      bob: 0.64,
      weight: -0.019,
      lean: -0.022,
      chin: -0.068,
      sway: 0.75,
      breath: 1.65,
      glance: 0.13,
      arm: 0.18,
      swing: 0.56,
      bend: [0.2, 0.08],
    },
  },
  Darian: {
    clip: 'walk',
    cycles: 4,
    stride: 1.16,
    period: 1.01,
    spread: 0.096,
    blink: 2.15,
    style: {
      pace: 0.18,
      lift: 0.092,
      bob: 0.95,
      weight: 0.033,
      lean: 0.075,
      chin: 0.037,
      sway: 1.15,
      breath: 2.14,
      glance: -0.39,
      arm: 0.21,
      swing: 0.87,
      bend: [0.07, 0.59],
    },
  },
  Cassian: {
    clip: 'walk',
    cycles: 4,
    stride: 1.28,
    period: 1.11,
    spread: 0.122,
    blink: 0.4,
    style: {
      pace: 0,
      lift: 0.105,
      bob: 0.84,
      weight: 0,
      lean: 0.015,
      chin: -0.045,
      sway: 0.68,
      breath: 1.52,
      glance: 0.23,
      arm: 0.27,
      swing: 0.98,
      bend: [0.05, 0.05],
    },
  },
  Mara: {
    clip: 'walk-relaxed',
    cycles: 4,
    stride: 0.84,
    period: 1.32,
    spread: 0.09,
    blink: 2.68,
    style: {
      pace: -0.15,
      lift: 0.068,
      bob: 0.7,
      weight: 0.021,
      lean: 0.053,
      chin: 0.095,
      sway: 1.06,
      breath: 1.38,
      glance: 0.26,
      arm: 0.21,
      swing: 0.48,
      bend: [0.48, 0.35],
    },
  },
};
// Sole lengths relative to each ankle (metres), support width per leg,
// forward arm arc, preferred lead, and cadence offset in cycles.
const gaits = {
  Elena: { toe: 0.193, heel: 0.048, width: 0.057, arc: 0.24, lead: -1, skew: 0.008 },
  Darian: { toe: 0.221, heel: 0.072, width: 0.072, arc: 0.31, lead: 1, skew: 0.015 },
  Cassian: { toe: 0.239, heel: 0.074, width: 0.084, arc: 0.36, lead: -1, skew: 0.006 },
  Mara: { toe: 0.187, heel: 0.046, width: 0.066, arc: 0.2, lead: 1, skew: 0.013 },
  Iria: { toe: 0.197, heel: 0.046, width: 0.058, arc: 0.32, lead: -1, skew: 0.011 },
};
const spine = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'];
export async function createMotion(actor, name = 'Iria', resident) {
  const library = await (tracks ??= readClips());
  const template = profiles[name] || profiles.Iria;
  const cfg = resident ? { ...template, ...resident } : template;
  const { cycles, stride, period, spread } = cfg;
  actor.updateWorldMatrix(true, true);
  const inv = actor.matrixWorld.clone().invert();
  const P = {},
    R = {},
    current = {},
    D = {},
    bones = {},
    face = [];
  let bottom = 0;
  actor.traverse((o) => {
    if (o.isBone) {
      const id = o.name.replace(/^mixamorig:?/i, '');
      bones[id] = o;
      const m = inv.clone().multiply(o.matrixWorld);
      m.decompose((P[id] = V()), (R[id] = Q()), V());
      current[id] = V();
      D[id] = Q();
    }
    if (o.isMesh) {
      const attr = o.geometry.attributes.position;
      const m = inv.clone().multiply(o.matrixWorld),
        p = V();
      for (let i = 0; i < attr.count; i++)
        bottom = min(bottom, p.fromBufferAttribute(attr, i).applyMatrix4(m).y);
      const i = o.morphTargetDictionary?.Blink;
      if (i !== undefined) face.push([o.morphTargetInfluences, i]);
    }
  });
  if (!bones.Hips) throw Error('MPFB Mixamo skeleton missing');
  const root = bones.Hips.parent,
    rootInv = inv.clone().multiply(root.matrixWorld).invert();
  const { crate, stands } = makeCargo(actor);
  const sides = ['Left', 'Right'].map((side, i) => {
    const arm = side + 'Arm',
      elbow = side + 'ForeArm',
      hand = side + 'Hand',
      hip = side + 'UpLeg',
      knee = side + 'Leg',
      foot = side + 'Foot';
    const middle = hand + 'Middle1',
      index = hand + 'Index1';
    const s = 1 - 2 * i;
    return {
      i,
      s,
      side,
      arm,
      elbow,
      hand,
      hip,
      knee,
      foot,
      upper: P[elbow].distanceTo(P[arm]),
      fore: P[hand].distanceTo(P[elbow]),
      thigh: P[knee].distanceTo(P[hip]),
      shin: P[foot].distanceTo(P[knee]),
      palm: basis(delta(P[middle], P[hand]), delta(P[index], P[middle])).invert(),
      armAxis: delta(P[elbow], P[arm]).normalize(),
      foreAxis: delta(P[hand], P[elbow]).normalize(),
      thighAxis: delta(P[knee], P[hip]).normalize(),
      shinAxis: delta(P[foot], P[knee]).normalize(),
    };
  });
  function set(id, parent, orientation) {
    D[id].copy(orientation);
    const q = bones[id].quaternion;
    if (parent) {
      current[id].subVectors(P[id], P[parent]).applyQuaternion(D[parent]).add(current[parent]);
      q.copy(R[parent]).invert().multiply(Q().copy(D[parent]).invert());
    } else q.setFromRotationMatrix(new Matrix4().extractRotation(rootInv));
    q.multiply(orientation).multiply(R[id]).normalize();
  }
  function aim(id, parent, axis, desired) {
    const base = D[parent];
    const change = Q().setFromUnitVectors(axis.clone().applyQuaternion(base), desired.normalize());
    set(id, parent, change.multiply(base));
  }
  function timing(t, mode, controlled) {
    const demo = mode === 'demo',
      loop = mode === 'walk' || mode === 'carry';
    const load = mode === 'carry' || (demo && name === 'Dock');
    const end = cycles + 0.5;
    const progress = clamp(load ? (t - 1.96) / 4.08 : (t - 1.3) / 5);
    const pace = name === 'Iria' ? 0.12 : name === 'Market' ? -0.18 : (cfg.style?.pace ?? 0);
    let phase = demo ? progress * end + pace * sin(progress * PI) ** 2 : loop ? t / period : 0;
    const gait = !load && (resident?.gait ?? gaits[name]);
    if (!controlled && gait && (demo || loop)) {
      // Change when each foot lands without resetting the clock on cycle boundaries.
      const ramp = demo ? smooth(0, 0.6, progress * end) * smooth(0, 0.6, (1 - progress) * end) : 1;
      phase += ramp * gait.skew * (gait.lead * sin(PI * phase) ** 2 + 0.63 * sin(2.36 * phase));
    }
    const travel = loop
      ? phase
      : phase < 0.5
        ? phase * phase
        : phase > cycles
          ? cycles - (end - phase) ** 2
          : phase - 0.25;
    const distance = stride * travel;
    return { demo, loop, load, end, phase, travel, distance, gait };
  }
  function pose(t, mode = 'idle', floor, route) {
    const controlled = route?.rest !== undefined;
    const run = controlled ? route.pace : 0;
    const { demo, loop, load, end, phase, travel, distance, gait } = timing(
      route?.gait ?? t,
      mode,
      controlled,
    );
    const stepLength = route?.stride ?? stride;
    const walking = demo
      ? smooth(0, 0.53, phase) * smooth(end, end - 0.53, phase)
      : loop
        ? (route?.strideWeight ?? 1)
        : 0;
    const turn = demo && !load ? clamp((t - 6.3) / 1.7) : mode === 'turn' ? clamp(t / 2) : 0;
    const turnWeight = smooth(0, 0.2, turn);
    const yaw = PI * 0.5 * smooth(0.08, 0.86, turn);
    const pivotTime = demo && load ? clamp(min(t - 1.13, 6.87 - t) / 0.82) : 1;
    const cargoYaw = (smooth(0.07, 0.92, pivotTime) - 1) * PI * 0.5;
    const cargoRotation = rot(Y, cargoYaw);
    const look = sin(smooth(0.04, 0.85, turn) * PI);
    const grip = load
      ? demo
        ? smooth(0.045, 0.51, t) * smooth(7.955, 7.49, t)
        : (route?.grip ?? 1)
      : 0;
    const lift = load
      ? demo
        ? smooth(0.55, 1.1, t) * smooth(7.45, 6.9, t)
        : (route?.lift ?? 1)
      : 0;
    const crouch = grip * (1 - lift);
    const startHeight = floor && demo && load ? floor(-0.56, -distance) : 0;
    const endHeight = floor && demo && load ? floor(-0.56, 3.6 - distance) : 0;
    const tableDelta = t < 4 ? startHeight : endHeight;
    const u = phase - Math.floor(phase);
    const sampleTime = u * sprint.frames.length;
    const frame = Math.floor(sampleTime);
    const race =
      run > 0.001
        ? sprint.frames[frame].map(
            (v, i) =>
              v + (sprint.frames[(frame + 1) % sprint.frames.length][i] - v) * (sampleTime - frame),
          )
        : null;
    const idle = sample(library['idle-subtle'], (t / 2.54 + cfg.blink) % 1);
    const clip = load ? 'walk-carry' : name === 'Dock' ? 'walk' : cfg.clip;
    const step = sample(library[clip], u);
    const turnPose = sample(library['turn-left-90'], turn);
    // Keep authored shoulders, arms and gaze. Tone down the capture's torso lean.
    for (let i = 1; i <= 8; i++) {
      idle[i].slerp(Q(), 0.72);
      step[i].slerp(Q(), load ? 0.74 : 0.44);
      turnPose[i].premultiply(rot(Y, -(0.1 + 0.2 * turn)));
    }
    const a = mix(mix(idle, step, walking), turnPose, turnWeight);
    // Match the pelvis to both foot placements as the torso leads into a turn.
    a[1].slerp(rot(Y, yaw), turnWeight * 0.78);
    const style = load ? null : cfg.style;
    const presence = style ? 1 - turnWeight : 0;
    const breath = style ? sin(t * style.breath + cfg.blink) : 0;
    if (presence) {
      // A glance pauses before returning to the route. The chest follows slightly.
      const glance = style.glance * smooth(0.1, 0.84, sin(t * style.breath * 0.72 + cfg.blink));
      const lean = style.lean + 0.009 * breath;
      for (let j = 2; j <= 8; j++) {
        const head = j === 6,
          neck = j === 5;
        const pitch = head ? style.chin : neck ? (style.chin + lean) / 2 : lean;
        a[j].premultiply(rot(X, pitch * presence));
        a[j].premultiply(rot(Y, glance * presence * (head ? 1 : neck ? 0.54 : 0.16)));
      }
    }
    // Lead with the gaze. The shoulders follow before the hips catch up.
    if (route?.turn || route?.pace) {
      for (let j = 2; j <= 8; j++) {
        const head = j === 6,
          neck = j === 5;
        a[j]
          .premultiply(rot(Y, route.turn * (head ? 0.53 : neck ? 0.36 : 0.22)))
          .premultiply(rot(Z, -route.turn * (head ? 0.025 : 0.085)))
          .premultiply(rot(X, route.pace * (head ? 0.025 : 0.105)));
      }
    }
    const cycle = 2 * PI * u;
    const drive = gait ? walking : 0;
    const weight = sin(cycle - 0.19);
    const forward = Math.cos(cycle - 0.06);
    const preparation = gait && demo ? smooth(0.96, 1.34, t) * smooth(1.8, 1.35, t) : 0;
    if (drive || preparation) {
      // The pelvis leads the planted foot, the opposite shoulder moves forward,
      // and the gaze stays steady through impact. Rotations here are world-space.
      const twist = drive * forward * stepLength;
      const roll = drive * weight;
      const aim = drive * sin(2 * cycle - 0.71);
      a[1].premultiply(rot(Y, -0.107 * twist)).premultiply(rot(Z, 0.049 * roll));
      for (let j = 2; j <= 8; j++) {
        const tilt = j === 2 ? -0.025 : j < 5 ? 0.025 : j === 5 ? 0.016 : j === 6 ? 0 : 0.048;
        // Carry the counter-swing up the back and through the shoulders,
        // tapering at the neck so the head stays on the route.
        const shoulder = controlled
          ? j === 2
            ? 0.24
            : j < 5 || j > 6
              ? 1
              : j === 5
                ? 0.38
                : 0
          : 0;
        const yaw = j === 2 ? -0.024 : j < 5 ? 0.044 : j === 5 ? 0.018 : j === 6 ? -0.014 : 0.066;
        // Reduce the forward pitch inherited from the source shoulders.
        const pitch = (clip === 'walk' ? -0.082 : -0.01) * drive * (j < 5 || j > 6 ? 1 : 0.26);
        a[j]
          .premultiply(rot(X, pitch + 0.036 * preparation + (j === 6 ? -0.009 : 0.012) * aim))
          .premultiply(rot(Y, (yaw + 0.044 * shoulder) * twist))
          .premultiply(rot(Z, -(tilt + 0.025 * shoulder) * roll));
      }
    }
    const legs = [];
    const sway = walking * (step[0].x * 0.67) + 0.012 * sin(2 * t) * (1 - walking);
    const balance = presence
      ? presence * ((style.sway - 1) * sway + (1 - walking) * (style.weight + 0.006 * breath))
      : 0;
    const transfer =
      (controlled ? 0.043 - 0.01 * run : 0.032) * weight + 0.006 * sin(cycle * 2 + 0.4);
    const shift =
      sway +
      balance +
      drive * (transfer - 0.64 * step[0].x) +
      0.025 * preparation -
      0.048 * sin(turn * PI * 2) -
      0.034 * sin(pivotTime * PI * 2);
    const bob = (step[0].y - (load ? 0.84 : clip === 'walk' ? 0.897 : 0.865)) * (load ? 0.45 : 0.6);
    const pelvis = current.Hips.copy(P.Hips);
    pelvis.x += shift;
    pelvis.y +=
      -0.018 +
      walking * (bob * (style?.bob ?? 1) - 0.01) +
      (-0.112 + tableDelta) * crouch -
      0.004 * lift +
      0.003 * sin(t * 2.7);
    if (drive) {
      // Lower the body at double support. Rise as the free knee passes.
      const drop = (0.032 - 0.021 * run) * stepLength * stepLength;
      const level =
        -0.012 -
        drop * (0.5 + 0.5 * Math.cos(2 * cycle + 0.09)) -
        run * (0.033 - 0.036 * Math.cos(2 * cycle + 0.72));
      pelvis.y += drive * (level + 0.028 - bob * (style?.bob ?? 1));
      if (race) pelvis.y += run * (P.Hips.y + (race[0] - 0.94) - pelvis.y);
    }
    pelvis.y -= 0.009 * preparation;
    pelvis.z +=
      -0.047 * crouch - 0.026 * lift + 0.011 * preparation + 0.006 * drive * sin(2 * cycle - 0.51);
    for (const leg of sides) {
      const { i, s, hip, foot, thigh, shin } = leg;
      const q = phase + i * 0.5,
        f = q - Math.floor(q);
      const swing = clamp((f - 0.5) * 2);
      const contact = Math.floor(q) - i * 0.5;
      const anchor = (p) => (loop ? p + 0.25 : min(cycles, max(0, p)));
      let z =
        stepLength *
        (anchor(contact) +
          (anchor(contact + 1) - anchor(contact)) * smooth(0.04, 0.96, swing) -
          travel);
      const reach = sin(PI * swing);
      const last = demo && (contact < 0 || contact >= cycles - 0.5);
      const spin = s > 0 ? smooth(0.06, 0.45, turn) : smooth(0.47, 0.91, turn);
      const planted = s > 0 ? smooth(0, 0.48, pivotTime) : smooth(0.49, 1, pivotTime);
      const heel = sin(spin * PI) + sin(planted * PI);
      const pivot = rot(Y, (spin + planted - 1) * PI * 0.5 - cargoYaw);
      let h = (last ? 0.065 : load ? 0.07 : (style?.lift ?? 0.095)) * reach * reach + 0.049 * heel;
      let pitch = reach * reach * (0.045 + (last || load ? 0.217 : 0.273) * sin(2 * PI * swing));
      let lateral = spread + 0.014 * reach;
      if (gait && (demo || loop)) {
        // Each contact has a fixed world position. Feet narrow from standing
        // width on departure, then open back out for the last planted turn.
        const lane = (p) =>
          !loop && (p <= 0 || p >= cycles) ? spread : gait.width + 0.005 * sin(p * 2.4 + s);
        // At a jog support shortens and the heel folds under the thigh.
        // Keep the sole fixed through stance, including heel and toe rolls.
        const release = 0.5 - 0.11 * run;
        const step = controlled ? smooth(release, 1, f) : smooth(0.091, 0.968, swing);
        z =
          stepLength * (anchor(contact) + (anchor(contact + 1) - anchor(contact)) * step - travel);
        lateral =
          lane(contact) + (lane(contact + 1) - lane(contact)) * step + 0.014 * reach * reach;
        if (controlled) z -= stepLength * 0.061 * run;
        // Roll around the toe at push-off and the heel on landing. The ankle
        // follows the pivot arc, including the fore-aft component of the rotation.
        const power = (last ? 0.62 : 1) * (0.82 + 0.18 * stepLength) * (1 + s * 0.037 * gait.lead);
        const push = controlled
          ? smooth(release - 0.15, release + 0.095, f) * smooth(0.86, release + 0.095, f)
          : smooth(0, 0.31, swing) * smooth(0.729, 0.31, swing);
        const landing = f < 0.5 ? f + 1 : f;
        const land = controlled
          ? smooth(0.8, 0.97, landing) * smooth(1.085, 0.97, landing)
          : smooth(0.615, 0.884, swing) * smooth(1, 0.884, swing);
        pitch = power * ((0.465 + 0.32 * run) * push - (0.188 - 0.105 * run) * land);
        const edge = (gait.toe + gait.heel) * smooth(-0.055, 0.055, pitch) - gait.heel;
        const radius = P[foot].y - bottom;
        const sn = sin(pitch),
          cs = Math.cos(pitch);
        const rollZ = edge * (1 - cs) + radius * sn;
        // The traveller wears rounded boots. Their soles make contact
        // inside the tip of the toe and heel as the foot rolls.
        const rounding = controlled ? -0.016 * Math.abs(sn) : 0.005 * (land + push);
        const rollY = edge * sn + radius * (cs - 1) + rounding;
        const clearance = controlled
          ? smooth(release, release + 0.16, f) * smooth(1, release + 0.16, f)
          : smooth(0.11, 0.46, swing) * smooth(0.9, 0.46, swing);
        z += rollZ;
        h =
          0.049 * heel + rollY + power * ((0.048 + 0.089 * run) * clearance + 0.01 * reach * reach);
      }
      if (race) {
        // Rebuild the captured pose at this lead's limb lengths. Preserve a fixed
        // ground contact through stance and use the clip's ankle arc in flight.
        const j = 1 + i * 14;
        const legOffset = V()
          .fromArray(race, j + 6)
          .multiplyScalar(thigh)
          .addScaledVector(V().fromArray(race, j + 9), shin);
        // Mara runs in an ankle-length gown. Hold the same planted foot and
        // cadence but tuck the boot under her body during recovery.
        const gown = name === 'Mara' ? smooth(0.19, 0.39, f) * smooth(0.95, 0.71, f) : 0;
        const angle = race[j + 12] * (1 - 0.48 * gown);
        const radius = P[foot].y - bottom;
        const roll =
          (angle > 0 ? gait.toe : -gait.heel) * sin(angle) + radius * (Math.cos(angle) - 1);
        // Both the support weight and the planted ankle must refer to the
        // approaching footfall when contact begins before the cycle wraps.
        const footfall = f > 0.8 ? f - 1 : f;
        const support = smooth(-0.08, 0.04, footfall) * smooth(0.27, 0.17, footfall);
        const stance = (0.11 - footfall) * stepLength + radius * sin(angle);
        const flight = max(
          roll,
          (((race[j + 13] - 0.17) * (thigh + shin)) / 0.8) * (1 - 0.72 * gown),
        );
        legOffset.z *= 1 - 0.46 * gown;
        h += run * (flight + (roll - flight) * support - h);
        z += run * (legOffset.z + (stance - legOffset.z) * support - z);
        lateral += run * (s * (P[hip].x + legOffset.x) - lateral);
        pitch += run * (angle - pitch);
      }
      // End the stride in a planted stance while the breathing and eye clocks keep running.
      if (loop && walking < 1) {
        // On key release the root stops at once. Return one boot at a time.
        const delay = f < 0.5 ? 0.155 : 0;
        const landing = controlled && route.rest ? smooth(delay + 0.155, delay, route.rest) : 1;
        const legWeight = controlled && route.rest ? route.settle * landing : walking;
        lateral = spread + (lateral - spread) * legWeight;
        h = (h + 0.13 * (1 - landing)) * legWeight;
        pitch *= legWeight;
        z *= legWeight;
      }
      const pos = V(s * lateral, P[foot].y - bottom + h, P[foot].z + z).applyQuaternion(pivot);
      const orientation = pivot.multiply(rot(Y, 0.078 * s)).multiply(rot(X, pitch));
      if (floor) {
        const { x, z } = pos.clone().applyQuaternion(cargoRotation);
        const height = floor(x, z);
        const dx = (floor(x + 0.055, z) - floor(x - 0.055, z)) / 0.11;
        const dz = (floor(x, z + 0.082) - floor(x, z - 0.082)) / 0.164;
        // Align the sole to gentle inclines. Don't roll it on a vertical step.
        if (dx * dx + dz * dz < 0.17) {
          const n = V(-dx, 1, -dz).applyQuaternion(rot(Y, -cargoYaw));
          pos.y += (P[foot].y - bottom) * (n.length() - 1);
          orientation.premultiply(Q().setFromUnitVectors(Y, n.normalize()));
        }
        pos.y += height;
      }
      // Keep hips within reach of each planted ankle, including on short legs.
      const off = delta(P[hip], P.Hips).applyQuaternion(a[1]);
      const horizontal = (pos.x - pelvis.x - off.x) ** 2 + (pos.z - pelvis.z - off.z) ** 2;
      const limit = pos.y + sqrt(max(0, (thigh + shin - 0.002) ** 2 - horizontal)) - off.y;
      // Ease into leg extension to prevent the knee snapping straight at contact.
      const softness = drive * 0.023;
      const margin = max(0, softness - Math.abs(pelvis.y - limit));
      pelvis.y = min(pelvis.y, limit) - (softness ? (margin * margin) / (4 * softness) : 0);
      legs.push({ leg, pos, orientation, spin });
    }
    bones.Hips.position.copy(pelvis).applyMatrix4(rootInv);
    for (let j = 0; j < 6; j++) {
      const q = a[1 + j];
      if (j > 0) q.premultiply(rot(X, crouch * (j >= 4 ? 0.6 : 0.52) - lift * 0.04));
      if (j === 5) {
        q.multiply(rot(Y, 0.09 * sin(t * 1.42 + cfg.blink) * (0.9 - 0.5 * grip) + 0.105 * look));
        q.multiply(rot(X, 0.026 * sin(t * 3.52) + 0.12 * lift + 0.1 * crouch));
      }
      set(spine[j], spine[j - 1], q);
    }
    for (const { leg, pos, orientation, spin } of legs) {
      const { s, hip, knee, foot, thigh, shin, thighAxis, shinAxis } = leg;
      const h = delta(P[hip], P.Hips).applyQuaternion(D.Hips).add(pelvis);
      const pole = V(s * 0.065, 0, 1).applyQuaternion(rot(Y, yaw * 0.84 + spin * PI * 0.08));
      const k = bend(h, pos, pole, thigh, shin);
      aim(hip, 'Hips', thighAxis, delta(k, h));
      aim(knee, hip, shinAxis, delta(pos, k));
      set(foot, knee, orientation);
    }
    crate.visible = !!load;
    stands.visible = demo && load;
    if (load) {
      stands.children[0].position.y = startHeight;
      stands.children[1].position.y = endHeight;
      const cy =
        0.845 +
        (1 - lift) * tableDelta +
        lift * (P.Hips.y + 0.05 - 0.845 + walking * bob * 0.66 + 0.005 * sin(t * 4.9));
      crate.position.set(0.65 * sway * lift, cy, 0.56 - 0.216 * lift);
      crate.rotation.set(-0.024 * lift, 0.024 * lift * sin(phase * 2 * PI), 0.032 * sway * lift);
      stands.position.z = -distance;
    }
    for (const limb of sides) {
      const { s, i, side, arm, elbow, hand, upper, fore, palm, armAxis, foreAxis } = limb;
      const shoulder = side + 'Shoulder';
      set(shoulder, 'Spine2', a[7 + i].premultiply(rot(X, crouch * 0.32)));
      const start = delta(P[arm], P[shoulder]).applyQuaternion(D[shoulder]).add(current[shoulder]);
      const d = a[9 + i * 3].normalize(),
        e = a[10 + i * 3].normalize(),
        tip = a[11 + i * 3].normalize();
      if (presence) {
        // Keep the captured counter-swing. Relax into a different elbow bend
        // on each side when the feet come to rest. Fade before the pivot.
        const rest = presence * (1 - style.swing * walking);
        const bend = style.bend[i] + 0.024 * breath;
        d.lerp(V(s * style.arm, -1, -0.13 - 0.09 * bend), rest * 0.86).normalize();
        e.lerp(V(s * 0.065, -1, bend), rest * 0.88).normalize();
        tip.lerp(e, rest * 0.8).normalize();
      }
      if (drive) {
        // Upper arm reverses first. Elbow and wrist continue travelling briefly.
        const arc =
          gait.arc *
          (route?.stride ? 1.13 + 0.32 * route.pace : 1) *
          (1 + s * gait.lead * 0.058 + 0.035 * sin(phase * 1.56));
        const shoulderAngle = -0.112 - 0.21 * run - s * arc * Math.cos(cycle - 0.1);
        const elbowAngle = 0.205 + 0.63 * run - s * arc * 1.22 * Math.cos(cycle - 0.45);
        const wristAngle = 0.155 - s * arc * 1.14 * Math.cos(cycle - 0.73);
        const reach = (style?.arm ?? 0.203) + (controlled ? 0.045 + 0.092 * s * forward : 0);
        d.lerp(
          V(s * reach, -Math.cos(shoulderAngle), sin(shoulderAngle)),
          drive * 0.78,
        ).normalize();
        e.lerp(
          V(s * (0.058 + 0.061 * s * forward), -Math.cos(elbowAngle), sin(elbowAngle)),
          drive * 0.84,
        ).normalize();
        tip.lerp(V(0.04 * s, -Math.cos(wristAngle), sin(wristAngle)), drive * 0.9).normalize();
      }
      if (race) {
        const j = 1 + i * 14;
        d.lerp(V().fromArray(race, j), drive * run).normalize();
        e.lerp(V().fromArray(race, j + 3), drive * run).normalize();
        tip.lerp(e, drive * run).normalize();
      }
      const desired = start.clone().addScaledVector(d, upper).addScaledVector(e, fore);
      // Relax the hand along the forearm as the weight transfers to the lead leg.
      tip
        .lerp(e, 0.42 + 0.16 * drive)
        .lerp(V(0, -1, 0), 0.48 - 0.34 * drive)
        .normalize();
      const knuckle = V(0.1 * s, 0, 1).applyQuaternion(rot(Y, yaw));
      const handQ = basis(tip, knuckle).multiply(palm);
      if (grip > 0) {
        const target = V(0.3 * s, 0.052, -0.094)
          .applyQuaternion(crate.quaternion)
          .add(crate.position);
        desired.lerp(target, grip);
        const k = bend(start, desired, V(0.47 * s, -0.83, -0.8), upper, fore);
        d.copy(delta(k, start));
        e.copy(delta(desired, k));
        handQ.slerp(
          crate.quaternion
            .clone()
            .multiply(basis(V(-s * 0.036, -0.128, 1), Y))
            .multiply(palm),
          grip,
        );
      }
      aim(arm, shoulder, armAxis, d);
      aim(elbow, arm, foreAxis, e);
      set(hand, elbow, handQ);
      // Rest curls progressively farther from index to pinky. Relax the thumb beside
      // the index as the arm swings. The carry instead wraps each digit onto the rail.
      const along = delta(P[hand + 'Middle1'], P[hand])
        .applyQuaternion(handQ)
        .normalize();
      const across = delta(P[hand + 'Index1'], P[hand]).applyQuaternion(handQ);
      across.addScaledVector(along, -across.dot(along)).normalize();
      const inward = V().crossVectors(along, across).multiplyScalar(s);
      for (const [j, finger] of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'].entries()) {
        const id = hand + finger;
        if (!bones[id + 1]) continue;
        const thumb = finger === 'Thumb';
        let parent = hand;
        for (let b = 1; b <= 3; b++) {
          const bone = id + b;
          const base = D[parent];
          const fwd = delta(P[id + min(3, b + 1)], P[id + min(2, b)]).normalize();
          const curl = thumb
            ? [0.49, 0.32, 0.16][b - 1]
            : 0.13 + 0.055 * j + (b - 1) * (0.15 + 0.027 * j) + 0.032 * sin(t * 3.4 + i + j * 0.27);
          const spread = thumb ? [0.17, -0.16, -0.26][b - 1] : 0.012 * (1 - j);
          const free = along
            .clone()
            .addScaledVector(inward, curl)
            .addScaledVector(across, spread)
            .normalize();
          const q = Q().setFromUnitVectors(fwd.clone().applyQuaternion(base), free).multiply(base);
          if (grip > 0) {
            const dir = thumb
              ? [V(-s, -0.02, 0.34), V(-0.55 * s, -0.63, 0.22), V(-0.22 * s, -0.82, 0.34)][b - 1]
              : [
                  V(-s, -0.08, j === 3 ? 2.6 : 0.31 + j * 0.19),
                  V(-0.72 * s, -0.04, j === 3 ? -0.02 : -0.58),
                  V(0.09 * s, 0, -1),
                ][b - 1];
            const aim = Q().setFromUnitVectors(
              fwd.applyQuaternion(q),
              dir.normalize().applyQuaternion(crate.quaternion),
            );
            q.premultiply(Q().slerp(aim, grip));
          }
          set(bone, parent, q);
          parent = bone;
        }
      }
    }
    if (cargoYaw) {
      bones.Hips.position.copy(pelvis).applyQuaternion(cargoRotation).applyMatrix4(rootInv);
      bones.Hips.quaternion
        .setFromRotationMatrix(new Matrix4().extractRotation(rootInv))
        .multiply(cargoRotation)
        .multiply(D.Hips)
        .multiply(R.Hips);
      crate.position.applyQuaternion(cargoRotation);
      crate.quaternion.premultiply(cargoRotation);
    }
    const blink = (t + cfg.blink) % 3.17;
    for (const [weights, index] of face)
      weights[index] = smooth(0.02, 0.097, blink) * smooth(0.226, 0.106, blink);
    actor.updateMatrixWorld(true);
    return { distance, yaw: yaw + cargoYaw, crate, grip, lift, phase };
  }
  return {
    pose,
    crate,
    stands,
    stride,
    period,
    style: cfg.style,
    distanceAt: (t, mode = 'idle') => timing(t, mode).distance,
  };
}
