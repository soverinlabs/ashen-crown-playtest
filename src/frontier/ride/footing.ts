import type { MareGait } from './gait';
import { MathUtils, Object3D, Quaternion, Vector3 } from 'three/webgpu';

const axis = new Vector3(),
  bend = new Vector3(),
  from = new Vector3(),
  to = new Vector3();
const rotation = new Quaternion(),
  parent = new Quaternion();

function aim(joint: Object3D, start: Vector3, end: Vector3, goal: Vector3) {
  rotation.setFromUnitVectors(
    from.subVectors(end, start).normalize(),
    to.subVectors(goal, start).normalize(),
  );
  joint.parent!.getWorldQuaternion(parent);
  joint.quaternion.premultiply(rotation.multiply(parent).premultiply(parent.invert()));
}

// Solve the two main spans after the front carpus folds on the upstroke.
function leg(hip: Object3D, knee: Object3D, ankle: Object3D, toe: Object3D, carpus?: Object3D) {
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3(),
    target = new Vector3();
  const pin = new Vector3(),
    sole = new Vector3(),
    pivot = new Vector3();
  const ankleWorld = new Quaternion();
  const restore = (carpus ? [hip, knee, ankle, carpus] : [hip, knee, ankle]).map((joint) => ({
    joint,
    original: new Quaternion(),
  }));
  let pinned = false,
    upper = 0,
    lower = 0,
    active = false;
  return {
    reset() {
      if (active) for (const { joint, original } of restore) joint.quaternion.copy(original);
      active = false;
    },
    plan(
      root: Object3D,
      ground: (x: number, z: number) => number,
      level: number,
      thickness: number,
      enabled: boolean,
      gait?: MareGait,
    ) {
      if (!enabled) {
        pinned = false;
        return 0;
      }
      toe.getWorldPosition(sole);
      const height = root.worldToLocal(target.copy(sole)).y;
      let lift = 0;
      if (gait?.weight) {
        lift = gait.place(target, toe.name.startsWith('front'), toe.name.endsWith('L'));
        root.localToWorld(target);
        const floor = ground(target.x, target.z) + thickness;
        target.y = MathUtils.lerp(Math.max(floor, sole.y), floor + lift, gait.weight);
        pinned = false;
      } else {
        const contact = 1 - MathUtils.smoothstep(height, level, level + 0.09);
        // A changing stride can outgrow the leg's reach. Slip only by the excess
        // instead of releasing the whole pin in one frame.
        if (!pinned) pin.copy(sole);
        const drift = Math.hypot(pin.x - sole.x, pin.z - sole.z);
        if (drift > 0.17) pin.lerp(sole, 1 - 0.17 / drift);
        pinned = contact > (pinned ? 0 : 0.55);
        target.copy(sole).lerp(pin, contact);
        const floor = ground(target.x, target.z) + thickness;
        target.y = Math.max(floor, MathUtils.lerp(sole.y, floor, contact));
        if (!contact && target.y === sole.y) return 0;
      }
      active = true;
      for (const { joint, original } of restore) original.copy(joint.quaternion);
      hip.getWorldPosition(a);
      knee.getWorldPosition(b);
      ankle.getWorldPosition(c);
      ankle.getWorldQuaternion(ankleWorld);
      target.sub(sole).add(c);
      if (carpus && lift && gait) {
        // Keep the toe's pitch from the clip while the cannon folds behind
        // the knee. Recompute reach before fitting the elbow to the target.
        carpus.parent!.getWorldQuaternion(parent);
        axis.set(1, 0, 0).transformDirection(root.matrixWorld).applyQuaternion(parent.invert());
        carpus.quaternion.premultiply(rotation.setFromAxisAngle(axis, lift * 3.5 * gait.weight));
        ankle.getWorldPosition(c);
      }
      upper = a.distanceTo(b);
      lower = b.distanceTo(c);
      const horizontal = (a.x - target.x) ** 2 + (a.z - target.z) ** 2;
      return Math.min(
        0,
        target.y + Math.sqrt(Math.max(0, (upper + lower - 0.001) ** 2 - horizontal)) - a.y,
      );
    },
    solve(drop: number, mare?: Object3D) {
      if (!active) return;
      a.y += drop;
      b.y += drop;
      c.y += drop;
      axis.subVectors(target, a).normalize();
      const d = MathUtils.clamp(
        target.distanceTo(a),
        Math.abs(upper - lower) + 0.0001,
        upper + lower - 0.0001,
      );
      const along = (upper * upper - lower * lower + d * d) / (2 * d);
      // The source leg can pass through fully straight and reverse its
      // bend. Keep elbows and hocks back in the mare's frame.
      if (mare) bend.set(0, 0, -1).transformDirection(mare.matrixWorld);
      else bend.subVectors(b, a);
      bend.addScaledVector(axis, -bend.dot(axis)).normalize();
      pivot
        .copy(a)
        .addScaledVector(axis, along)
        .addScaledVector(bend, Math.sqrt(Math.max(0, upper * upper - along * along)));
      aim(hip, a, b, pivot);
      ankle.getWorldPosition(c);
      aim(knee, pivot, c, target);
      ankle.quaternion.copy(ankle.parent!.getWorldQuaternion(parent).invert()).multiply(ankleWorld);
    },
  };
}

export function footing(
  root: Object3D,
  toes: Object3D[],
  ground: (x: number, z: number) => number,
  gait?: MareGait,
) {
  const horse = toes.length === 4;
  const legs = toes.map((toe) => {
    const ankle = toe.parent!;
    const front = toe.name.startsWith('front');
    const side = toe.name.slice(-1);
    const bone = (name: string) => root.getObjectByName(name + side)!;
    return horse
      ? leg(
          bone(front ? 'frontUpr' : 'rearUpr'),
          bone(front ? 'frontLwr' : 'rearHorselink'),
          ankle,
          toe,
          front ? root.getObjectByName('frontLeg' + side + '_04') : undefined,
        )
      : leg(ankle.parent!.parent!, ankle.parent!, ankle, toe);
  });
  let drop = 0;
  return {
    reset() {
      root.position.y -= drop;
      for (const limb of legs) limb.reset();
    },
    plant(dt: number, enabled: boolean, level: number) {
      let desired = 0;
      for (const limb of legs)
        desired = Math.min(
          desired,
          limb.plan(root, ground, level, horse ? 0.025 : 0.04, enabled, gait),
        );
      drop = enabled
        ? Math.max(horse ? -0.27 : -0.18, Math.min(desired, MathUtils.damp(drop, desired, 18, dt)))
        : 0;
      root.position.y += drop;
      for (const limb of legs) limb.solve(drop, gait?.weight ? root : undefined);
      return drop;
    },
  };
}
