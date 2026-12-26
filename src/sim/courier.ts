import type { Point } from './payroll';

export type Courier = {
  stage: 'waiting' | 'pursuit' | 'taking' | 'escaping' | 'cutOff' | 'stopped' | 'reported';
  rider: number;
  scout: number;
  grip: number;
  diversion?: 'chase' | 'stopped' | 'exposed';
};
// The two lanes run beside the seasoning racks. Leave the middle clear for the horse.
export const messengerLane = -152.88,
  scoutLane = -153.9,
  refuge = 40.8,
  relay = 0;
const scoutStart = 7,
  lead = 5,
  contact = 27;
export const scoutPost = (c: Courier) => ({ x: scoutLane, z: c.scout });
const courierAt = (z: number) => z + (lead * (contact - z)) / (contact - scoutStart);
export function newCourier(): Courier {
  return { stage: 'waiting', rider: scoutStart + lead, scout: scoutStart, grip: 0 };
}
export function validCourier(c: Courier) {
  if (
    !c ||
    ![c.scout, c.rider, c.grip].every(Number.isFinite) ||
    !(
      c.scout >= relay &&
      c.scout <= contact &&
      c.rider >= scoutStart + lead &&
      c.rider <= refuge &&
      c.grip >= 0 &&
      c.grip <= 1
    )
  )
    return false;
  if (
    c.diversion !== undefined &&
    (c.stage !== 'cutOff' ||
      !['chase', 'stopped', 'exposed'].includes(c.diversion) ||
      (c.scout === relay) !== (c.diversion === 'exposed'))
  )
    return false;
  switch (c.stage) {
    case 'waiting':
      return c.scout === scoutStart && c.rider === scoutStart + lead && !c.grip;
    case 'pursuit':
      return (
        c.scout >= scoutStart && c.scout < contact && c.rider === courierAt(c.scout) && !c.grip
      );
    case 'cutOff':
      return c.scout < c.rider && !c.grip;
    case 'taking':
      return c.rider === contact && c.scout === contact && c.grip < 1;
    case 'reported':
      return c.rider === contact && c.scout === relay && c.grip === 1;
    case 'stopped':
    case 'escaping':
      return c.rider === contact && c.scout > relay && c.grip === 1;
    default:
      return false;
  }
}
export function canRedirect(c: Courier, p: Point) {
  return (
    c.stage === 'cutOff' &&
    !c.diversion &&
    c.rider - c.scout >= 5.5 &&
    c.scout > relay &&
    Math.hypot(p.x - messengerLane, p.z - c.rider) <= 2.7
  );
}
export function canCutOff(c: Courier, p: Point) {
  if (c.diversion === 'chase')
    return p.z < c.scout && Math.hypot(p.x - scoutLane, p.z - c.scout) <= 2.65;
  if (c.stage !== 'pursuit' && c.stage !== 'escaping') return false;
  return (
    Math.hypot(p.x - scoutLane, p.z - c.scout) <= 2.65 &&
    (c.stage === 'escaping' ? p.z < c.scout : p.z > c.scout)
  );
}
// A missed screen still leaves a second chance on the return road, before he signals north.
export function advanceCourier(c: Courier, p: Point, dt: number, act: boolean) {
  if (c.stage === 'waiting' && Math.abs(p.x - scoutLane) < 7 && p.z >= -3 && p.z <= 10)
    c.stage = 'pursuit';
  if (act && canCutOff(c, p)) {
    if (c.diversion === 'chase') {
      c.diversion = 'stopped';
      return 'The scout surrendered. Once she reaches shelter, the courier can draw the patrol to the quay.';
    }
    if (c.stage === 'escaping') {
      c.stage = 'stopped';
      return 'He surrenders. No reinforcements, but the courier lost her orders.';
    }
    c.stage = 'cutOff';
    return 'The courier will warn the gate. Ride alongside her to send a false order instead.';
  }
  if (c.stage === 'pursuit') {
    const left = (contact - c.scout) / 2.6;
    c.scout = Math.min(contact, c.scout + dt * 2.6);
    c.rider = courierAt(c.scout);
    if (dt < left) return;
    c.scout = c.rider = contact;
    c.stage = 'taking';
    dt -= left;
  }
  if (c.stage === 'taking') {
    const left = (1 - c.grip) * 0.85;
    c.grip = Math.min(1, c.grip + dt / 0.85);
    if (dt < left) return;
    c.grip = 1;
    c.stage = 'escaping';
    dt -= left;
  }
  if (c.stage === 'escaping') {
    c.scout = Math.max(relay, c.scout - dt * 2.6);
    if (c.scout === relay) {
      c.stage = 'reported';
      return 'The scout signaled the harbor. Four soldiers will guard the signal. The quay is open.';
    }
  }
  if (c.stage === 'cutOff') {
    if (c.diversion !== 'stopped') c.scout = Math.max(relay, c.scout - dt * 2.45);
    c.rider = Math.min(refuge, c.rider + dt * 2.28);
    if (c.diversion === 'chase' && c.scout === relay) {
      c.diversion = 'exposed';
      return 'The scout exposed the false order. Reinforcements will guard the signal.';
    }
  }
}
