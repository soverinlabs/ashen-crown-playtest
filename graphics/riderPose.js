import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

const v = (...xyz) => new Vector3(...xyz);
const q = () => new Quaternion();
const across = v(1, 0, 0);

// Apply to the traveller's freshly sampled idle pose. Solve in the same metre
// space as the saddle so camera heading and terrain height cannot move a grip.
export function riderPose(player) {
  const { actor, root, travel } = player;
  const bone = (name) => actor.getObjectByName('mixamorig' + name);
  const spine = bone('Spine'),
    neck = bone('Neck');
  const limbs = ['Left', 'Right'].map((side, i) => {
    const part = (name) => bone(side + name);
    return {
      sign: i ? -1 : 1,
      hip: part('UpLeg'),
      knee: part('Leg'),
      ankle: part('Foot'),
      arm: part('Arm'),
      elbow: part('ForeArm'),
      hand: part('Hand'),
      knuckle: part('HandMiddle1'),
      fingers: ['Index', 'Middle', 'Ring', 'Pinky'].flatMap((name) =>
        [1, 2, 3].map((n) => part('Hand' + name + n)),
      ),
    };
  });
  const inv = new Matrix4(),
    local = new Matrix4(),
    rotation = new Matrix4();
  const at = (b) => v().setFromMatrixPosition(local.multiplyMatrices(inv, b.matrixWorld));
  const rot = (b) =>
    q().setFromRotationMatrix(rotation.extractRotation(local.multiplyMatrices(inv, b.matrixWorld)));
  function orient(b, target) {
    b.quaternion.copy(rot(b.parent)).invert().multiply(target).normalize();
    b.updateMatrixWorld(true);
  }
  function turn(b, axis, angle) {
    orient(b, q().setFromAxisAngle(axis, angle).multiply(rot(b)));
  }
  function aim(a, b, dir) {
    orient(
      a,
      q()
        .setFromUnitVectors(at(b).sub(at(a)).normalize(), dir.normalize())
        .multiply(rot(a)),
    );
  }
  // Same two-link geometry as actions.js. Keep knees outside the barrel
  // and elbows low, even when a short rider reaches the end of a strap.
  function reach(a, b, c, goal, pole) {
    const origin = at(a),
      joint = at(b),
      dir = goal.clone().sub(origin);
    const upper = joint.distanceTo(origin),
      lower = joint.distanceTo(at(c));
    const d = MathUtils.clamp(dir.length(), Math.abs(upper - lower) + 0.001, upper + lower - 0.001);
    dir.normalize();
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const along = (d * d + upper * upper - lower * lower) / (2 * d);
    aim(
      a,
      b,
      dir
        .multiplyScalar(along)
        .addScaledVector(pole, Math.sqrt(Math.max(0, upper * upper - along * along))),
    );
    aim(b, c, goal.sub(at(b)));
  }
  // The long gowns use a walking cut. Bring their side seams over the
  // saddle near the waist, then let the fabric fall beside the stirrups.
  const gown = [];
  if (
    actor.getObjectByName('medieval_dress_Elena') ||
    actor.getObjectByName('medieval_dress_Mara')
  ) {
    actor.traverse((mesh) => {
      if (!mesh.isSkinnedMesh || !/^(medieval_dress|Apron)/.test(mesh.name)) return;
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y < 0.91) gown.push({ pos, i, y });
      }
    });
  }
  const rest = travel.position.clone();
  const stirrup = 0.79 + Math.max(0, (1.89 - player.height) * 0.8);
  return (offset, speed, phase, weight = 1) => {
    travel.position.copy(rest);
    travel.updateWorldMatrix(true, true);
    if (!weight) return;
    inv.copy(root.matrixWorld).invert();
    const pace = MathUtils.smoothstep(speed, 0, 8);
    const beat = Math.sin(phase * 4 * Math.PI) * pace;
    const seat = at(limbs[0].hip).lerp(at(limbs[1].hip), 0.5);
    travel.position.addScaledVector(v(0, 1.684 + offset + 0.014 * beat, -0.11).sub(seat), weight);
    travel.updateMatrixWorld(true);
    const lean = (0.08 + 0.22 * pace + 0.035 * beat) * weight;
    turn(spine, across, lean);
    turn(neck, across, -lean * 0.82);
    for (const l of limbs) {
      const s = l.sign;
      const sole = rot(l.ankle);
      const foot = at(l.ankle).lerp(v(0.43 * s, stirrup + offset + 0.076, 0.012), weight);
      reach(l.hip, l.knee, l.ankle, foot, v(s * 0.85, 0, 1));
      orient(l.ankle, sole);
      const grip = v(0.122 * s, 1.94 + offset, 0.335);
      const along = v(-0.1 * s, -0.06, 1).normalize();
      const palm = at(l.knuckle).distanceTo(at(l.hand));
      const wrist = at(l.hand).lerp(grip.addScaledVector(along, -palm), weight);
      reach(l.arm, l.elbow, l.hand, wrist, v(0.36 * s, -1, -0.74));
      aim(l.hand, l.knuckle, at(l.knuckle).sub(at(l.hand)).normalize().lerp(along, weight));
      const curl = v(0, -s, 0);
      for (const finger of l.fingers) turn(finger, curl, 0.56 * weight);
    }
    player.clothPose(phase, 0);
    for (const { pos, i, y } of gown) {
      const x = pos.getX(i);
      const flare = MathUtils.smoothstep(0.91 - y, 0, 0.27);
      const gather = MathUtils.smoothstep(0.58 - y, 0, 0.45);
      const width = Math.abs(x);
      const drape = (0.31 + width * 0.42 - gather * 0.05) * MathUtils.smoothstep(width, 0, 0.18);
      pos.setX(i, MathUtils.lerp(x, Math.sign(x) * drape, weight * flare));
    }
  };
}
