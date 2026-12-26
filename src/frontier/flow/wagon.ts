import { wagonBrakeCm, wagonDistanceCm } from '../../sim/household';
import type { FrontierContext } from '../types';

export const rearOffset = 1.35;

// Ride calls advance only after walking to the handles, facing east and
// checking the next step. Keep the wheels smooth between journal marks.
export function wagonControl(
  ctx: Pick<FrontierContext, 'wagonPush' | 'sim' | 'commander'>,
  lane: { x: number; z: number },
  checkpoint: () => void,
) {
  const origin = lane.x - rearOffset;
  const day = () => ctx.sim.year.household?.day;
  const handle = () => ctx.wagonPush ?? { x: origin + (day()?.wagonCm ?? 0) / 100, z: lane.z };
  let dirty = false;
  let lastSave = 0;

  let effort = 0;
  let pressure = 0;

  function atBrake() {
    const d = day();
    const push = ctx.wagonPush;
    const p = ctx.commander.position;
    return !!(
      push?.ready &&
      !ctx.commander.mounted &&
      d?.stage === 'move' &&
      d.wagonLatched &&
      d.wagonCm === wagonBrakeCm &&
      Math.hypot(p.x - push.x, p.z - push.z) <= 0.08
    );
  }

  // Only an intentional pull of the brake can commit the barricade. Blur,
  // escape, a blocked step and putting down the handles never choose for you.
  function brake() {
    if (!atBrake() || ctx.sim.order({ type: 'household', action: 'day-brake-jam' })) return false;
    dirty = true;
    flush(true);
    return true;
  }

  function flush(release = false, moving = false) {
    if (!moving) effort = pressure = 0;
    const push = ctx.wagonPush;
    if (push && day()?.stage === 'move') {
      const cm = Math.floor((push.x - origin) * 100 + 1e-6);
      if (cm > (day()?.wagonCm ?? 0)) {
        const error = ctx.sim.order({ type: 'household', action: `day-push-${cm}` });
        if (error) release = true;
        else dirty = true;
      }
    }
    if (release) ctx.wagonPush = undefined;
    if (dirty) {
      dirty = false;
      lastSave = day()?.wagonCm ?? 0;
      checkpoint();
    }
  }

  function take() {
    const d = day();
    const p = ctx.commander.position;
    const { x, z } = handle();
    if (
      !d ||
      d.stage !== 'move' ||
      ctx.wagonPush ||
      ctx.commander.mounted ||
      Math.hypot(p.x - x, p.z - z) > 2.35
    )
      return;
    if (d.wagonCm === undefined && ctx.sim.order({ type: 'household', action: 'day-grip-brake' }))
      return;
    effort = 0;
    lastSave = d.wagonCm ?? 0;
    const push = {
      x,
      z,
      ready: false,
      release() {
        if (ctx.wagonPush === push) flush(true);
      },
      advance(dt: number) {
        if (
          !push.ready ||
          ctx.wagonPush !== push ||
          day() !== d ||
          d.stage !== 'move' ||
          ctx.commander.mounted ||
          !(dt > 0) ||
          Math.hypot(p.x - push.x, p.z - z) > 0.08
        )
          return;
        const step = Math.min(0.08, dt);
        if (atBrake()) {
          pressure += step;
          if (pressure + 1e-6 < 1) return;
          if (ctx.sim.order({ type: 'household', action: 'day-brake-clear' })) return;
          dirty = true;
          pressure = 0;
        }
        const target = d.wagonLatched ? wagonBrakeCm : wagonDistanceCm;
        const end = origin + target / 100;
        // Integrate the first quarter-second of effort even when a frame crosses full speed.
        const ramp = Math.min(step, 0.24 - effort);
        const distance = step - ramp + (ramp * (effort + ramp / 2)) / 0.24;
        effort += ramp;
        push.x = Math.min(end, push.x + distance * 1.05);
        const cm = Math.floor((push.x - origin) * 100 + 1e-6);
        if (cm < target && cm - (d.wagonCm ?? 0) < 25) return;
        const error = ctx.sim.order({ type: 'household', action: `day-push-${cm}` });
        if (error) {
          push.x = origin + (d.wagonCm ?? 0) / 100;
          ctx.wagonPush = undefined;
          return;
        }
        dirty = true;
        if (cm === wagonDistanceCm) ctx.wagonPush = undefined;
      },
    };
    ctx.wagonPush = push;
  }

  // Save after ride updated the hero, never from inside a pending move.
  function update(visible: boolean) {
    if (ctx.wagonPush && !visible) flush(true);
    else if (
      dirty &&
      (!ctx.wagonPush ||
        atBrake() ||
        lastSave === wagonBrakeCm ||
        (day()?.wagonCm ?? 0) - lastSave >= 75)
    )
      flush(false, true);
  }
  return { handle, take, flush, update, atBrake, brake };
}
