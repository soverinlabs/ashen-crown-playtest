import { MathUtils, Quaternion, Vector3, type Object3D } from 'three/webgpu';

// Keep the existing upper arm and forearm lengths as the hand meets a moving grip.
export function reachGrip(wrist: Object3D) {
  const upper = wrist.parent!;
  const down = new Vector3(0, -1, 0);
  const palm = new Vector3(0, -0.319, 0.084);
  const a = wrist.position.length(),
    b = palm.length();
  palm.normalize();
  const aim = new Vector3(),
    elbow = new Vector3(),
    rotation = new Quaternion();
  return (key: Object3D, weight: number) => {
    if (weight <= 0) return;
    // Blend the target in space before solving. Blending a pair of large
    // wrist rotations can whip the hand around as Marcus turns to run.
    wrist.localToWorld(aim.copy(palm).multiplyScalar(b));
    aim.lerp(key.getWorldPosition(elbow), weight);
    upper.parent!.worldToLocal(aim).sub(upper.position);
    const d = MathUtils.clamp(aim.length(), 0.05, a + b);
    const along = (d * d + a * a - b * b) / (2 * d);
    aim.normalize();
    elbow
      .copy(down)
      .addScaledVector(aim, aim.y)
      .normalize()
      .multiplyScalar(Math.sqrt(Math.max(0, a * a - along * along)))
      .addScaledVector(aim, along);
    const blend = MathUtils.smoothstep(weight, 0, 0.2);
    upper.quaternion.slerp(rotation.setFromUnitVectors(down, elbow.normalize()), blend);
    aim.multiplyScalar(d).applyQuaternion(rotation.invert()).sub(wrist.position);
    wrist.quaternion.slerp(rotation.setFromUnitVectors(palm, aim.normalize()), blend);
  };
}
