import { serviceNumber } from '../../sim/ardea-evidence';
import type { SimBridge } from '../sim';

// Re-reading the paper must not create a second order.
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

export const harborEnd = 1;
export const loafCue = 11.18;
export const claspCue = 16;
export const claspSeconds = 0.66;
// Leave time to read the order without advancing the arrest.
export const streetStart = copyCue + 4.2;

export type IntroSnapshot = {
  intro: number;
  loaf: boolean | null;
  clasp: boolean | null;
  copy: boolean | null;
};

export function steadyLoaf() {
  return interaction(loafCue, 0.72);
}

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
  let result: boolean | null = null;
  let held = false;
  let drag: number | undefined;
  function release() {
    held = false;
    drag = undefined;
  }
  function settle(value: boolean) {
    release();
    result = value;
    waiting = false;
    progress = value ? 1 : 0;
  }
  return {
    cue,
    settle,
    get progress() { return progress; },
    get waiting() { return waiting; },
    get taken() { return result === true; },
    get result() { return result; },
    get engaged() { return held || drag !== undefined; },
    hold(value: boolean) {
      held = waiting && value;
    },
    pull(amount: number) {
      if (waiting) drag = Math.max(0, Math.min(1, amount));
    },
    release,
    advance(seconds: number, dt: number) {
      const next = seconds + dt;
      if (result !== null || next < cue) return next;
      waiting = true;
      progress = drag ?? Math.max(0, Math.min(1, progress + (dt / duration) * (held ? 1 : -2)));
      if (progress === 1) {
        if (!record || record()) settle(true);
        else {
          release();
          progress = 0;
        }
      }
      return record ? cue : cue + progress * duration;
    },
  };
}
