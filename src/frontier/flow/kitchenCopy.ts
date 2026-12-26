import { serviceNumber } from '../../sim/ardea-evidence';
import type { SimBridge } from '../sim';

// Continue replays the same street scene. Re-read the paper without creating a second order.
export function readKitchenCopy(sim: SimBridge) {
  return (
    sim.year.household?.day?.evidence?.sources.kitchen === serviceNumber ||
    !sim.order({ type: 'household', action: 'day-copy' })
  );
}

// The second stroke is dry, Marcus has finished speaking, and the officer
// has not yet ordered his arrest. Keep the street, sound and hero on one clock.
export const copyCue = 47.45;
export const pullSeconds = 0.72;

// Cut from the harbor to the high kitchen shot before anyone speaks.
// Keep all movement, dialogue and the fleet reveal at their original pace.
export const harborEnd = 1.85;
const kitchenStart = 8;
export const claspCue = 16;
export const claspSeconds = 0.66;

export function handclasp() {
  return interaction(claspCue, claspSeconds);
}

// Read the painted notice from the street, never through the back wall.
export function canReadKitchenCopy(dx: number, dz: number) {
  return dz >= 0.3 && Math.hypot(dx, dz) <= 4.5;
}

export function kitchenCopy(record: () => boolean) {
  return interaction(copyCue, pullSeconds, record);
}

// The clasp advances the actors' shared clock. The copy moves independently
// while the guard waits, so a partial pull can slip back under the paint.
function interaction(cue: number, duration: number, record?: () => boolean) {
  let progress = 0;
  let waiting = false;
  let taken = false;
  let held = false;
  let clicked = false;
  function release() {
    held = clicked = false;
  }
  return {
    get progress() {
      return progress;
    },
    get waiting() {
      return waiting;
    },
    get taken() {
      return taken;
    },
    hold(value: boolean) {
      held = waiting && value;
    },
    click() {
      clicked = waiting;
    },
    release,
    advance(seconds: number, dt: number) {
      let next = seconds + dt;
      if (!record && seconds < harborEnd && next >= harborEnd) next += kitchenStart - harborEnd;
      // Cut back to the street after the last word about the ships. No march or dialogue is skipped.
      if (record && seconds < 29.1 && next >= 29.1) next += 33 - 29.1;
      if (taken || next < cue) return next;
      waiting = true;
      const direction = held || clicked ? 1 : record ? -2 : 0;
      progress = Math.max(0, Math.min(1, progress + (dt / duration) * direction));
      if (progress === 1) {
        release();
        taken = record ? record() : true;
        waiting = !taken;
        if (!taken) progress = 0;
      }
      return record ? cue : cue + progress * duration;
    },
  };
}
