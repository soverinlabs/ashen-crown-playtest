import { Vector3 } from 'three/webgpu';
import type { Hero } from '../ride';
import type { FrontierContext } from '../types';
import { escortKeySocket, prisonLockSocket, type seizure } from '../world/seizure';
import { canScreen, convoy } from '../../sim/convoy';
import type { HouseholdOrder } from '../../sim/household';

// R stays physical until contact. Only the transfer and turned lock enter the journal.
export function streetKey(
  ctx: FrontierContext,
  scene: ReturnType<typeof seizure>,
  player: () => Hero | undefined,
  commit: (action: HouseholdOrder['action']) => boolean,
) {
  const { sim } = ctx;
  const day = () => sim.year.household!.day!;
  const position = ctx.commander.position;
  const aim = new Vector3(),
    socket = new Vector3(),
    up = new Vector3(0, 1, 0);
  let last = 0,
    started = 0,
    held: 'snatch-key' | 'unlock-marcus' | undefined;
  let transferred = false;
  function receipt(kind: 'key' | 'unlock' | 'cover') {
    return commit(`day-${kind}-${Math.min(999, Math.max(0, Math.floor(sim.alpha * 1000)))}`);
  }
  function reach(lock: boolean) {
    const yaw = lock ? Math.PI / 2 : scene.keyGuard.rotation.y + Math.atan2(0.205, 0.185);
    if (lock) prisonLockSocket(scene.prisonGate, socket);
    else escortKeySocket(scene.keyGuard, socket);
    if (lock) aim.set(-0.12, 0, 0.526);
    else aim.set(-0.1, 0, 0.409);
    aim.applyAxisAngle(up, yaw).negate().add(socket);
    return yaw;
  }
  function watched() {
    const { position: guard, rotation } = scene.keyGuard;
    return (
      (position.x - guard.x) * Math.sin(rotation.y) +
        (position.z - guard.z) * Math.cos(rotation.y) >
      0
    );
  }
  function canGrab() {
    if (watched()) {
      scene.refuseGrab();
      return false;
    }
    return closeEnough();
  }
  function closeEnough() {
    const guard = scene.keyGuard.position;
    return Math.hypot(position.x - guard.x, position.z - guard.z) <= 1.05;
  }
  function cancel() {
    if (ctx.handling && ['key-step', 'snatch-key', 'unlock-marcus'].includes(ctx.handling.action))
      ctx.handling = undefined;
    held = undefined;
  }
  function take(lock: boolean) {
    if (held || ctx.commander.mounted) return;
    reach(lock);
    if (Math.hypot(aim.x - position.x, aim.z - position.z) > 2.35) return;
    const d = day();
    if (
      !d.turn ||
      d.leadSource !== 'marcus' ||
      d.unlockedAt !== undefined ||
      d.stage !== 'lead' ||
      !convoy(d, sim.year.tick).stopped ||
      lock !== (d.keyTakenAt !== undefined)
    )
      return;
    if (!lock && !canGrab()) return;
    held = lock ? 'unlock-marcus' : 'snatch-key';
    transferred = false;
    started = last = ctx.time;
  }
  function update(live: boolean) {
    const d = day(),
      hero = player(),
      now = sim.year.tick + sim.alpha;
    if (
      !live ||
      !hero ||
      ctx.commander.mounted ||
      !d.turn ||
      d.stage !== 'lead' ||
      !convoy(d, now).stopped
    ) {
      if (held) cancel();
      return;
    }
    if (canScreen(d, now, position.x, position.z)) receipt('cover');
    if (!held) return;
    const dt = Math.min(0.07, ctx.time - last);
    last = ctx.time;
    if (!dt) return;
    const lock = held === 'unlock-marcus';
    if (
      !transferred &&
      (!hero.keys.down('KeyR') ||
        !hero.resting() ||
        hero.keys.down(
          'KeyA',
          'KeyS',
          'KeyW',
          'KeyD',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
        ))
    ) {
      cancel();
      return;
    }
    if (!lock && !transferred && !canGrab()) return cancel();
    if (ctx.handling?.action === held) {
      const elapsed = ctx.time - ctx.handling.start;
      if (!transferred && elapsed >= (lock ? 0.88 : 0.36)) {
        transferred = receipt(lock ? 'unlock' : 'key');
        if (!transferred) return cancel();
      }
      if (elapsed >= (lock ? 1.14 : 0.94)) cancel();
      return;
    }
    if (ctx.time - started > 3.2) return cancel();
    const yaw = reach(lock);
    // Walk around Marcus on the rear side rather than crossing the body or the rail.
    if (!lock && position.x > -236.82) {
      // The hook sits on the far hip. Round the escort on the approach side.
      const right = position.z >= 0;
      aim.x = -236.86;
      aim.z = right ? 0.8 : -0.8;
    } else if (!lock && position.z < 0.2 && position.x <= -236.82) {
      aim.x = -237.26;
      aim.z = position.x > -237.22 && position.z < -0.34 ? -0.58 : 0.24;
    } else if (lock && position.z > 0.04 && position.x < -235.94) {
      aim.x = -236.29;
      if (position.x < -236.42) aim.z = Math.max(0.56, position.z);
    } else if (lock && position.z > 0.18 && position.x >= -235.94) {
      aim.x = -236.29;
      aim.z = Math.max(position.z, 1.34);
    }
    const dx = aim.x - position.x,
      dz = aim.z - position.z;
    const gap = Math.hypot(dx, dz);
    const walk = gap > 0.013;
    const yawGoal = walk ? Math.atan2(dx, dz) : yaw;
    const error = yawGoal - ctx.commander.heading;
    const turn = Math.atan2(Math.sin(error), Math.cos(error));
    hero.face(ctx.commander.heading + turn * Math.min(1, dt * 15));
    if (walk || Math.abs(turn) > 0.038) {
      const step =
        walk && Math.abs(turn) < 0.82 ? hero.stepOnFoot(yawGoal, Math.min(gap, dt * 1.85)) : 0;
      ctx.handling = { action: 'key-step', start: started, walkSpeed: step / dt };
      return;
    }
    hero.face(yaw);
    ctx.handling = { action: held, start: ctx.time, castSource: socket.clone() };
  }
  return {
    take,
    update,
    stance(lock: boolean) {
      reach(lock);
      return aim;
    },
    get inReach() {
      return !watched() && closeEnough();
    },
    get watched() {
      return watched();
    },
    get active() {
      return held;
    },
  };
}
