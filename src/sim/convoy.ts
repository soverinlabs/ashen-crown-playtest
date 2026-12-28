import { intakeEnd, intakeRoad } from './intake-road';
import { lanes } from './street-turn';
import type { Household } from './household';

type Day = NonNullable<Household['day']>;
const stop = 10;
// The cart parks alongside intake before the clerk finishes the prison list.
export const prisonGate = { x: -223, z: -1.5 };
const prison = 36;
export const grainStart = 14.55;
export const grainArrival = 36;

// Both carts need the crossing. Only time actually spent waiting is lost.
// Renderers may pass tick + alpha. Orders and replay use the integer tick.
export function convoy(day: Day, now: number) {
  const supply = day.stage === 'safe' && day.arrestSeen && day.resolved !== undefined;
  const elapsed = day.stage === 'choice' && !day.street ? 0 : Math.max(0, now - day.began);
  const blocked = day.blockedAt !== undefined && day.clearedAt === undefined;
  // Start moving on the next simulation step so clearing mid-frame cannot teleport a cart.
  const waiting = blocked ? elapsed : (day.clearedAt ?? day.began - 1) + 1 - day.began;
  // The guard holds the westbound load outside the bar until the permit is presented.
  const age = elapsed - Math.max(0, Math.min(waiting, elapsed) - stop);
  const permitAge = supply ? now - day.resolved! : 0;
  const orderAge = supply ? Math.max(0, now - (day.grainReleasedAt ?? Infinity) - 1) : 0;
  const watchAge = day.grainOrder === 'watch' ? orderAge : 0;
  const millAge = day.grainOrder === 'mill' ? orderAge : 0;
  const gateAge = supply
    ? day.grainOrder === 'watch'
      ? stop + watchAge
      : Math.min(stop, permitAge)
    : age;
  const grainAge = supply ? grainStart + watchAge : age;
  // Leaving payroll open draws the escort away from the cage until the first bend.
  const wedge = day.stage === 'follow' && !day.street && day.turn && age < 5 && lanes(day.turn);
  const earlyHearing = !!wedge && wedge.prison && !wedge.pay;
  const distanceX = (day.street?.cageX ?? -252) + age * 1.76;
  // The independent payroll encounter still owns its old exchange point.
  const precinct = day.street && !day.street.free ? intakeRoad(distanceX) : undefined;
  const prisonX = precinct?.x ?? Math.min(prisonGate.x, distanceX);
  const arrival = precinct ? (intakeEnd - day.street!.cageX) / 1.76 : prison;
  return {
    intakeTicks: Math.max(0, age - arrival),
    prisonX,
    precinct,
    parked: precinct?.parked ?? (prisonX >= prisonGate.x),
    age,
    gateAge,
    watchAge,
    millAge,
    impounded: !!supply && !day.grainOrder && permitAge >= stop,
    blocked,
    stopped: blocked && age >= stop,
    untilBarrier: Math.max(0, stop - age),
    untilIntake: Math.max(0, arrival - age),
    canBlock: day.stage === 'follow' && day.blockedAt === undefined && age < stop,
    canTrail: day.stage === 'follow' && day.trailedAt === undefined && age >= 5 && age < stop,
    earlyHearing,
    canHear: earlyHearing ||
      day.stage === 'follow' &&
      ((blocked && age >= stop) ||
        (day.trailedAt !== undefined && age >= (day.decoyAt !== undefined ? 7 : 12) && age < 15)),
    canAsk: day.stage === 'follow' && age >= 12,
    atPrison: age >= arrival,
    grainAge: Math.min(grainAge, grainArrival),
    grainDelivered: grainAge >= grainArrival,
  };
}

// Eastbound, the first guard covers the side where he saw Veyra.
// A halted convoy gives her either window. The rear rail and driver do not.
export function pursuitAction(day: Day, tick: number, dx: number, dz: number) {
  const road = convoy(day, tick);
  if (road.canTrail && Math.hypot(dx, dz) <= 4)
    return dz < 0 ? 'day-trail-left' : 'day-trail-right';
  if (!road.canHear || Math.abs(dx + 0.68) > 1.55 || Math.abs(dz) < 0.8 || Math.abs(dz) > 2.6)
    return;
  if (!road.blocked && day.guardedSide && day.guardedSide * dz > 0) return;
  return dz < 0 ? 'day-hear-left' : 'day-hear-right';
}

// One street, one clock. The turn by Helena clears both the kitchen and the cart's rear wheel.
const flight = [
  [0.9, -235.6, 0.58],
  [1.4, -235.55, 1.2],
  [1.87, -234.8, 1.55],
  [2.58, -233.25, 1.55],
  [3.78, -233.25, 4.05],
  [9.4, -221.1, 4.05],
  [10.25, -221.1, 5.5],
] as const;
// One yard lane. The porter lets Marcus clear the gate before falling in behind him.
const leadLane = [
  [0.86, -221.1, 5.5],
  [1.68, -219.64, 6.1],
  [8.13, -219.64, 18.55],
  [14.16, -231.28, 18.55],
] as const;
const porterLane = [
  [1.55, -219.64, 4.05],
  [9.06, -219.64, 18.55],
  [14.44, -230.02, 18.55],
] as const;
export function yardCrew(age: number) {
  return { marcus: along(leadLane, age), porter: along(porterLane, age) };
}
const hiding = [
  [0.9, -235.6, 0.58],
  [1.4, -235.55, 1.2],
  [1.87, -234.8, 1.55],
  [2.58, -233.25, 1.55],
  [3.78, -233.25, 4.05],
  // The guard has cut off the yard. Get behind the shop wall, clear of the public road.
  [7.28, -242, 4.05],
  [10.25, -242, 11.47],
] as const;

function along(path: readonly (readonly [number, number, number])[], elapsed: number) {
  // Round each corner with a quadratic spanning equal time on either side.
  // Match both incoming and outgoing velocities, including the two stationary ends.
  const blend = 0.17;
  let i = 0;
  const last = path.length - 1;
  while (i < last && elapsed > path[i][0] + blend) i++;
  const [t, x, z] = path[i];
  const [t0, x0, z0] = path[Math.max(0, i - 1)],
    [t1, x1, z1] = path[Math.min(last, i + 1)];
  const vx = (x - x0) / (t - t0 || 1),
    vz = (z - z0) / (t - t0 || 1);
  const wx = (x1 - x) / (t1 - t || 1),
    wz = (z1 - z) / (t1 - t || 1);
  const dt = Math.min(elapsed - t, blend);
  const s = Math.max(0, Math.min(1, (dt + blend) / (2 * blend)));
  const q = blend * s * s;
  const walking = elapsed > path[0][0] - blend && elapsed < path[last][0] + blend;
  const turn = walkAngle(vx, vz, wx, wz, s);
  return { x: x + vx * dt + (wx - vx) * q, z: z + vz * dt + (wz - vz) * q, yaw: turn, walking };
}
function walkAngle(vx: number, vz: number, wx: number, wz: number, s: number) {
  if (!vx && !vz) return Math.atan2(wx, wz);
  if (!wx && !wz) return Math.atan2(vx, vz);
  return Math.atan2(vx + (wx - vx) * s, vz + (wz - vz) * s);
}
export function escapePosition(day: Day, now: number) {
  const elapsed = now - (day.unlockedAt ?? Infinity);
  return along(day.coveredAt === undefined ? hiding : flight, elapsed);
}

const chase = [
  [0.68, -237.04, -0.52],
  [1.32, -236.48, 1.45],
  [2.12, -235.32, 1.55],
  [3.25, -233.25, 1.55],
  [4.4, -233.25, 3.36],
  [4.857, -233.25, 4.08],
] as const;
export function chasingGuard(day: Day, now: number) {
  const stop = day.coveredAt ?? Infinity;
  const elapsed = Math.min(stop, now) - (day.unlockedAt ?? Infinity);
  const p = along(chase, elapsed);
  if (now >= stop) p.walking = false;
  return p;
}
// The route to the lever runs outside the cage. A stopped guard can occupy the rear corner.
export function leverBend({ x, z }: { x: number; z: number }, covered: boolean) {
  if (x >= -233) return;
  if (x <= -235.3 && z < 1.5 && z > -1.5) return { x: covered ? -235.49 : -235.94, z: 1.68 };
  return { x: -232.71, z: z <= -1.5 ? -1.68 : 1.68 };
}
export function canScreen(day: Day, now: number, x: number, z: number) {
  const age = now - (day.unlockedAt ?? Infinity);
  if (
    age < 0.9 - 1e-8 ||
    age > 3.6 + 1e-8 ||
    day.coveredAt !== undefined ||
    day.clearedAt !== undefined
  )
    return false;
  const p = chasingGuard(day, now);
  const dx = x - p.x,
    dz = z - p.z;
  // Screen the pursuer by occupying his path, including a shoulder block.
  // A player alongside or behind him cannot stop him by proximity alone.
  const forward = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
  const across = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw);
  return forward > 0 && Math.abs(across) <= 0.67 && Math.hypot(dx, dz) <= 1.12;
}

// Use the same clock as the porter. His sack reaches the landing after the lift.
export const grainLane = {
  watch: { cover: { x: -230.86, z: 1 }, landing: { x: -233.4, z: 2.71 } },
  mill: { cover: { x: -226.3, z: 0.46 }, landing: { x: -225.74, z: -4.66 } },
};

export function grainRun(day: Day, now: number) {
  if (!day.grainOrder || day.grainReleasedAt === undefined) return;
  const age = now - day.grainReleasedAt;
  const lane = grainLane[day.grainOrder];
  const phase = day.grainSaved ?? (age < 7 ? 'cover' : age < 10 ? 'seized' : age < 22 ? 'recover' : 'lost');
  return { age, phase, ...lane };
}

export function leftLever(day: Day, x:number, z:number) {
  const start=day.grainOrigin;
  return !start || Math.hypot(x-start.x,z-start.z)>=0.7;
}

export function grainMove(day: Day, now: number, x: number, z: number) {
  const run = grainRun(day, now);
  if (!run || !leftLever(day,x,z)) return;
  const near = (p: { x: number; z: number }, range: number) => Math.hypot(p.x - x, p.z - z) <= range;
  if (run.phase === 'cover' && run.age >= 5 && near(run.cover, 1.12)) return 'protected';
  if (run.phase === 'recover' && near(run.landing, 1.6)) return 'recovered';
}
