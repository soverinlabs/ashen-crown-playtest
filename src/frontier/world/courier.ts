import { Group, MathUtils, Quaternion, Vector3 } from 'three/webgpu';
import { messengerLane, scoutLane, refuge, relay, type Courier } from '../../sim/courier';
import type { FrontierContext } from '../types';
import { actor } from './seizure';
import { Carving } from './paint';
import { reachGrip } from './reach-grip';
import type { portraitCopies } from './faces';

export function roadCourier(
  ctx: FrontierContext,
  stage: Group,
  portrait: ReturnType<typeof portraitCopies>,
) {
  const messenger = actor(0x225ba2, 0xb47752, false, false, 'parent', portrait('baker'));
  const scout = actor(0xaf2515, 0xb67c51, true, false, 'escort', portrait('jailer'));
  const packet = new Carving();
  packet.block(0xffefbc, 0, 0, 0, 0.34, 0.033, 0.27);
  packet.block(0x174d98, 0, 0, 0, 0.078, 0.047, 0.282);
  packet.beam(0xffb127, [0, -0.036, 0.045], [0, 0.036, 0.045], 0.086);
  const orders = packet.mesh();
  orders.name = 'WatchOrders';
  messenger.root.name = 'HollowCourier';
  scout.root.name = 'HollowScout';
  messenger.hand.name = 'CourierWrist';
  scout.hand.name = 'ScoutArm';
  stage.add(messenger.root, scout.root, orders);
  const reach = reachGrip(messenger.hand);
  const start = new Vector3(),
    end = new Vector3(),
    target = new Vector3();
  const palm = new Vector3(0, -0.625, 0.084).normalize(),
    aim = new Quaternion();
  const { smoothstep } = MathUtils;
  let previous: Courier | undefined;
  let signal = 0;
  return (c: Courier | undefined, dt: number, time: number) => {
    const reset = previous !== c;
    previous = c;
    messenger.root.visible = scout.root.visible = orders.visible = !!c;
    if (!c) return;
    const taking = c.stage === 'taking';
    const caught = c.grip > 0 || taking;
    const retreat = c.stage === 'cutOff' || c.stage === 'escaping';
    const clear = c.stage === 'cutOff' && c.rider === refuge;
    function fit(
      person: typeof scout,
      x: number,
      z: number,
      facing: number,
      moving: boolean,
      left: number,
      right: number,
    ) {
      const { root } = person;
      if (reset) person.resetStride();
      root.position.set(x, ctx.terrain.heightAt(x, z), z);
      const angle = facing - root.rotation.y;
      root.rotation.y = reset
        ? facing
        : root.rotation.y + Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 11));
      person.pose(time, moving, left, right);
      ctx.terrain.solids?.civilians.push(root.position);
    }
    const surrendered = c.diversion === 'stopped' || c.stage === 'stopped';
    const warning = c.stage === 'reported' || c.diversion === 'exposed';
    const raise = surrendered || clear || warning;
    signal = reset ? Number(raise) : MathUtils.clamp(signal + (raise ? dt : -dt) * 3.2, 0, 1);
    const arm = smoothstep(signal, 0, 1);
    const walking = c.stage === 'pursuit';
    fit(
      messenger,
      messengerLane,
      c.rider,
      caught ? -Math.PI / 2 : clear ? Math.PI / 2 : 0,
      walking || (c.stage === 'cutOff' && !clear),
      caught ? 1.6 : 0,
      0.92 + (clear ? 1.63 * arm : 0),
    );
    fit(
      scout,
      scoutLane,
      c.scout,
      taking ? Math.PI / 2 : retreat || c.grip === 1 ? Math.PI : 0,
      walking || (retreat && !surrendered && c.scout > relay),
      surrendered ? 2.4 * arm : 0,
      c.grip > 0 ? 1.2 + 1.32 * arm : surrendered || warning ? 0.15 + 2.25 * arm : 0.15,
    );
    const grab = smoothstep(c.grip, 0, 0.38) - smoothstep(c.grip, 0.63, 1);
    if (grab > 0) {
      // Both reach the same sealed orders between the lanes before custody changes.
      orders.position.set(
        (messengerLane + scoutLane) / 2,
        messenger.root.position.y + 1.13,
        c.scout + 0.18,
      );
      reach(orders, grab);
      scout.root.worldToLocal(target.copy(orders.position)).sub(scout.hand.position);
      scout.hand.quaternion.slerp(aim.setFromUnitVectors(palm, target.normalize()), grab);
    }
    messenger.hand.localToWorld(start.set(0, -0.319, 0.084));
    scout.hand.localToWorld(end.set(0, -0.625, 0.084));
    orders.position.lerpVectors(start, end, smoothstep(c.grip, 0.4, 0.62));
    orders.rotation.x = 0.33;
    orders.rotation.y = 0.5;
  };
}
