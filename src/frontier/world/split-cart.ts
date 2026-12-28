import { Group, MathUtils, Quaternion, Vector3, type Object3D } from 'three/webgpu';
import { handcart, path, type Split } from '../../sim/split-shipment';
import type { FrontierContext } from '../types';
import { Carving, type Point } from './paint';
import type { actor } from './seizure';
import { splitLift } from './split-lift';
import { resetSplitFeet, splitFeet, splitStride } from './split-stride';

const halfTrack = 0.43;
const radius = 0.38;

function wheelMesh() {
  const wheel = new Carving();
  // Concentric faces keep the tread at one radius as the spokes turn.
  const ring = (angle: number, r: number, x: number): Point => [
    x,
    r * Math.sin(angle),
    r * Math.cos(angle),
  ];
  const section = (angle: number) => [
    ring(angle, radius, -0.021),
    ring(angle, radius, 0.021),
    ring(angle, 0.34, 0.021),
    ring(angle, 0.34, -0.021),
  ];
  const segments = 24;
  for (let i = 0; i < segments; i++) {
    const a = (i * Math.PI * 2) / segments,
      b = ((i + 1) * Math.PI * 2) / segments;
    const start = section(a),
      end = section(b);
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4;
      wheel.face(0x412d22, start[j], start[k], end[k], end[j]);
    }
    if (i % 4 === 0) wheel.beam(0xb68344, [0, 0, 0], ring(a, 0.35, 0), 0.022);
  }
  return wheel.mesh();
}

// Steering depends only on route distance, so recall and reload retrace each bend.
function steering(b: Split) {
  const nodes = path(b.rack, b.lane);
  const legs = nodes.slice(1).map((end, i) => {
    const dx = end.x - nodes[i].x,
      dz = end.z - nodes[i].z;
    return { yaw: Math.atan2(dx, dz), length: Math.hypot(dx, dz) };
  });
  let distance = 0;
  const bends = legs.slice(1).map((next, i) => {
    const leg = legs[i];
    distance += leg.length;
    const span = Math.min(1.5, leg.length / 2, next.length / 2);
    return { start: distance - span, end: distance + span, from: leg.yaw, to: next.yaw };
  });
  return (travel: number) => {
    for (const bend of bends)
      if (travel <= bend.end)
        return MathUtils.lerp(
          bend.from,
          bend.to,
          MathUtils.smoothstep(travel, bend.start, bend.end),
        );
    return legs[legs.length - 1].yaw;
  };
}

export const porters = new WeakMap<FrontierContext, ReturnType<typeof actor>>();
export function splitCart(
  ctx: FrontierContext,
  stage: Object3D,
  pack: Object3D,
  guard: ReturnType<typeof actor>,
) {
  const root = new Group(),
    deck = new Carving();
  root.name = 'PorterHandcart';
  stage.add(root);
  for (const side of [-1, 1]) {
    deck.block(0x895832, side * 0.18, 0.52, 0, 0.34, 0.09, 0.81);
    deck.block(0x583524, side * 0.32, 0.62, 0, 0.06, 0.17, 0.83);
    deck.beam(0x91592b, [side * 0.29, 0.46, 0.3], [side * 0.29, 0.88, -1.1], 0.045);
    deck.block(0xcb994b, side * 0.29, 0.85, -1.04, 0.1, 0.12, 0.21);
  }
  deck.block(0x353535, 0, 0.38, 0, 1, 0.09, 0.09);
  root.add(deck.mesh());
  const left = wheelMesh(),
    right = left.clone();
  left.position.set(-halfTrack, radius, 0);
  right.position.set(halfTrack, radius, 0);
  root.add(left, right);
  for (const mesh of root.children) mesh.castShadow = mesh.receiveShadow = true;
  const lift = splitLift(ctx, root, pack, splitFeet(ctx));
  const stride = splitStride(ctx, root);
  const grip = new Vector3(),
    axis = new Vector3(0, -1, 0),
    q = new Quaternion();
  let yawAt: ReturnType<typeof steering>, previous: Split | undefined;
  return (b: Split | undefined, t: number, dt: number) => {
    const porter = porters.get(ctx);
    root.visible = !!b;
    if (!porter || !b) {
      if (previous && porter && !b) resetSplitFeet(porter);
      previous = undefined;
      return;
    }
    if (b !== previous) {
      yawAt = steering(b);
      previous = b;
    }
    const c = handcart(b);
    const yaw = yawAt(b.distance);
    const dx = halfTrack * Math.cos(yaw),
      dz = -halfTrack * Math.sin(yaw);
    const leftHeight = ctx.terrain.heightAt(c.x - dx, c.z - dz);
    const rightHeight = ctx.terrain.heightAt(c.x + dx, c.z + dz);
    root.position.set(c.x, (leftHeight + rightHeight) / 2, c.z);
    root.rotation.set(0, yaw, Math.atan2(rightHeight - leftHeight, 2 * halfTrack), 'YXZ');
    // On a bend the outside wheel travels farther than the inside wheel.
    const arc = halfTrack * (yaw - yawAt(0));
    left.rotation.x = (b.distance + arc) / radius;
    right.rotation.x = (b.distance - arc) / radius;
    pack.visible = true;
    if (b.phase === 'loading') return lift(porter, b, t, dt);
    stride(porter, b, t, dt, yaw);
    root.localToWorld(pack.position.set(0, 0.725, 0));
    pack.quaternion.copy(root.quaternion);
    if (b.phase === 'taken') {
      const take = MathUtils.smoothstep(b.confiscation ?? 0, 0.15, 0.98);
      guard.root.rotation.y = Math.atan2(c.x - guard.root.position.x, c.z - guard.root.position.z);
      guard.root.localToWorld(grip.set(0, 1.13, 0.51));
      pack.position.lerp(grip, take);
      pack.quaternion.slerp(guard.root.quaternion, take);
      for (const arm of [guard.hand, guard.otherHand]) {
        pack.localToWorld(grip.set(arm === guard.hand ? 0.26 : -0.26, 0, 0));
        guard.root.worldToLocal(grip).sub(arm.position);
        arm.quaternion.slerp(
          q.setFromUnitVectors(axis, grip.normalize()),
          MathUtils.smoothstep(b.confiscation ?? 0, 0, 0.28),
        );
      }
    }
  };
}
