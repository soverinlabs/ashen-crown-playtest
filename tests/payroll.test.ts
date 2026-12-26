import { expect, test } from 'vitest';
import { newRoute, routeActions, stepRoute, loadSeconds } from '../src/sim/route-operation';
import {
  caseWitness,
  focusedPayrollActions,
  intakeRail,
  jailerTurn,
  jailerWatching,
  keyProgress,
  newPayroll,
  payrollActions,
  payrollObjective,
  payrollOutcome,
  stepPayroll,
  westCrossing,
  warehouseTarget,
  warehouseGate,
  yardTurn,
  yardLots,
  shipmentFork,
  warehouseApproach,
  warehouseLoad,
  witnessPost,
  type Payroll,
} from '../src/sim/payroll';

const yard = { x: -254, z: 0 };
const road = { x: -238, z: 0 };
const total = (s: Payroll) => s.gold + s.watchGold + s.tomasGold + s.intakeGold + s.purses * 8;

test.each([30, 60])(
  'a personal rescue requires a square planted hold at %i Hz, even after reload',
  (hz) => {
    const s: Payroll = {
      ...newPayroll(),
      informed: true,
      freed: true,
      captured: true,
      booked: true,
      caseOwner: 'intake',
      tomas: { x: -223.25, z: 2.25 },
      escort: { x: -235, z: 2.25 },
    };
    const p = { x: s.tomas.x, z: s.tomas.z + 0.82 };
    const before = total(s);
    stepPayroll(s, p, 0, 'KeyE');
    expect(s.untieBy).toBe('veyra');
    stepPayroll(s, p, 0.2, undefined, true, Math.PI - 0.3);
    expect(s.untieTicks).toBe(0);
    stepPayroll(s, p, 0.5, undefined, true, Math.PI);
    expect(s.untieTicks).toBe(30);
    const restored: Payroll = JSON.parse(JSON.stringify(s));
    stepPayroll(restored, p, 1 / hz);
    expect(restored.captured).toBe(true);
    expect(restored.untieBy).toBeUndefined();
    stepPayroll(s, { ...p, z: p.z + 2 }, 1 / hz, undefined, true, Math.PI);
    expect(s.untieBy).toBeUndefined();
    stepPayroll(restored, p, 0, 'KeyE');
    for (let i = 0; i < 0.9 * hz; i++) stepPayroll(restored, p, 1 / hz, undefined, true, Math.PI);
    expect(restored.captured).toBe(true);
    stepPayroll(restored, p, 1 / hz, undefined, true, Math.PI);
    expect(restored.captured).toBe(false);
    expect(restored.booked).toBe(true);
    expect(restored.caseOwner).toBe('intake');
    expect(total(restored)).toBe(before);
  },
);

test('the optional rescue cannot override the crate and docket actions at a distance', () => {
  const s: Payroll = {
    ...newPayroll(),
    informed: true,
    freed: true,
    captured: true,
    booked: true,
    caseOwner: 'intake',
  };
  expect(payrollObjective(s, s.tomas)[2]).toBe(s.tomas);
  expect(payrollObjective(s, warehouseApproach)[0]).toContain('weapons crate');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  expect(payrollObjective(s, warehouseApproach)[0]).toContain('shipping number');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  expect(payrollObjective(s, warehouseApproach)[0]).toContain('intake');
});

test('a rider beside the stopped cage can find the jailer without unlocking from a gap', () => {
  const s = newPayroll();
  s.prison = { x: -230.54, z: -1.5 };
  s.inspecting = true;
  const miss = { x: -230.48, z: 1.19 };
  const [goal, label, step] = payrollObjective(s, miss);
  expect(goal).toContain('behind the cage');
  expect(label).toBe('Jailer');
  expect(step!.x).toBeCloseTo(-231.51);
  expect(step!.z).toBeCloseTo(-2.13);
  stepPayroll(s, miss, 0, 'KeyE');
  expect(s.freed).toBe(false);
  stepPayroll(s, step!, 0, 'KeyE');
  expect(s.freed).toBe(true);
});

test('one prompt leads to a paid stop, with other jobs and the reins available separately', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 0.2);
  expect(s.goal).toContain('Steal 8 gold');
  expect(focusedPayrollActions(s, yard)).toMatchObject([
    { key: 'KeyE', label: 'Steal 8 gold for Rook' },
  ]);
  stepPayroll(s, yard, 0, 'KeyE');
  expect(payrollObjective(s, yard)[2]).toBe(s.rook);
  expect(focusedPayrollActions(s, yard)).toHaveLength(0);
  expect(payrollActions(s, yard).map((a) => a.key)).toEqual(['KeyQ', 'Digit1', 'Digit2', 'Digit3']);
  expect(focusedPayrollActions(s, road)).toMatchObject([
    { key: 'KeyE', label: 'Pay Rook 8 · Stop Marcus’s wagon' },
    { key: 'KeyQ', label: 'Pay Rook 8 · Save his order for later' },
  ]);
  stepPayroll(s, road, 0, 'KeyE');
  expect([s.gold, s.watchGold, s.favor, s.inspecting]).toEqual([4, 8, 'prison', false]);
  expect(focusedPayrollActions(s, road)).toHaveLength(0);
  stepPayroll(s, behind(s), 1);
  expect(focusedPayrollActions(s, behind(s))).toHaveLength(0);
  expect(payrollActions(s, behind(s)).some((a) => a.hold)).toBe(true);
  expect(s.goal).toContain('Wait for Rook');
  expect(payrollObjective(s, road).slice(1)).toEqual(['Rook', s.rook]);
  expect(payrollObjective(s, behind(s)).slice(1)).toEqual(['Rook', s.rook]);
  stepPayroll(s, behind(s), 4);
  expect(payrollObjective(s, behind(s)).slice(1)).toEqual(['Key', s.prison]);
  expect(focusedPayrollActions(s, behind(s))).toMatchObject([
    { key: 'KeyE', label: 'Order the jailer to unlock Marcus' },
  ]);
  expect(s.goal).toContain('key');
  expect(s.inspecting).toBe(true);
  stepPayroll(s, behind(s), 0, 'KeyE');
  expect(s.freed).toBe(true);
});

test('the loose purse changes custody once, a distant keypress cannot pay or order Rook', () => {
  const s = newPayroll();
  expect(payrollActions(s, yard).map((a) => a.key)).toEqual([
    'KeyE',
    'KeyQ',
    'Digit1',
    'Digit2',
    'Digit3',
  ]);
  stepPayroll(s, road, 0, 'KeyE');
  expect(s.ally).toBe(false);
  stepPayroll(s, yard, 0, 'KeyE');
  stepPayroll(s, yard, 0, 'KeyE');
  expect([s.gold, s.purses, s.ally]).toEqual([12, 2, false]);
  stepPayroll(s, road, 0, 'KeyQ');
  stepPayroll(s, road, 0, 'KeyE');
  expect([s.gold, s.watchGold, s.ally]).toEqual([4, 8, true]);
  expect(total(s)).toBe(28);
  stepPayroll(s, yard, 0, 'Digit3');
  expect(s.favor).toBeNull();
});

test('one order, actual travel, inspection takes precedence over reading the case beside Tomas', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 0, 'KeyE');
  stepPayroll(s, road, 0, 'KeyE');
  stepPayroll(s, road, 0, 'Digit2');
  stepPayroll(s, road, 0, 'Digit1');
  expect(s.favor).toBe('prison');
  expect(s.inspecting).toBe(false);
  stepPayroll(s, road, 5);
  expect(s.inspecting).toBe(true);
  const rider = { x: -231.76, z: 0 };
  // A delayed order leaves the wagon centre outside reach, guard still beside the rider.
  s.prison.x = -229.6;
  expect(Math.hypot(s.prison.x - rider.x, s.prison.z - rider.z)).toBeGreaterThan(2.5);
  s.tomas = { x: -232, z: 0.6 };
  s.caseOwner = 'tomas';
  expect(payrollActions(s, rider).find((a) => a.key === 'KeyE')?.label).toMatch(/jailer to unlock/);
  stepPayroll(s, rider, 0, 'KeyE');
  expect(s.freed && s.completed).toBe(true);
  expect(s.readCase).toBe(false);
  expect(s.informed).toBe(false);
  stepPayroll(s, road, 8);
  stepPayroll(s, road, 0, 'KeyE');
  expect(s.informed).toBe(true);
  expect(s.message).toContain('warehouse');
  expect(total(s)).toBe(28);
});

test('a receipt travels with the clerk and only cuts a count short after he reports', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 10, 'KeyE');
  stepPayroll(s, road, 0, 'KeyQ');
  expect(s.witnessedPay).toBe(true);
  expect(s.reportedPay).toBe(false);
  stepPayroll(s, road, 6);
  stepPayroll(s, road, 6, 'Digit2');
  expect(s.inspecting).toBe(true);
  expect(s.countLeft).toBeGreaterThan(3);
  stepPayroll(s, road, 1);
  expect(s.reportedPay).toBe(true);
  expect(s.countLeft).toBeLessThan(3);
  stepPayroll(s, road, 4);
  expect(s.inspecting).toBe(false);
  const x = s.prison.x;
  stepPayroll(s, road, 1);
  expect(s.prison.x).toBeGreaterThan(x);
  expect(s.favor).toBe('prison');
});

test('a dropped wagon stays behind, a delivered wagon pays only what remained', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 0, 'KeyE');
  stepPayroll(s, yard, 0, 'KeyQ');
  stepPayroll(s, { x: -253, z: -2.5 }, 0.1);
  expect(s.driving).toBe(false);
  expect(s.wagon.x).toBe(-254);
  stepPayroll(s, yard, 0, 'KeyQ');
  for (let i = 1; i <= 14 * 60; i++) stepPayroll(s, { x: -254 + i / 30, z: 0 }, 1 / 60);
  expect([s.driving, s.delivered, s.gold, s.watchGold, s.purses]).toEqual([false, true, 12, 16, 0]);
  stepPayroll(s, s.wagon, 1, 'KeyQ');
  expect(s.driving).toBe(false);
  expect(total(s)).toBe(28);
});

test('Tomas must reach the rack, keeps his share, and loses it at intake if caught', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 0, 'KeyE');
  stepPayroll(s, yard, 0.25, 'Digit1');
  expect(s.tomasGold).toBe(0);
  stepPayroll(s, yard, 1);
  expect([s.purses, s.gold, s.tomasGold]).toEqual([1, 12, 8]);
  stepPayroll(s, yard, 4);
  expect(s.captured).toBe(true);
  stepPayroll(s, yard, 45);
  expect(s.tomasGold).toBe(0);
  expect(s.intakeGold).toBe(16);
  expect(total(s)).toBe(28);
});

test('calling Tomas back avoids the ambush and leaves the clerk holding the case', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 1, 'Digit2');
  const abandoned = structuredClone(s);
  stepPayroll(s, yard, 6, 'Digit3');
  stepPayroll(abandoned, yard, 6);
  expect([s.job, s.captured, s.caseOwner]).toEqual(['cover', false, 'clerk']);
  expect([abandoned.captured, abandoned.caseOwner]).toEqual([true, 'tomas']);
});

test('missed robbery leads to an intake recovery and a challenge at the prisoner wagon', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 55);
  const gate = { x: -223, z: -0.4 };
  expect([s.intakeGold, s.caseOwner, s.gold]).toEqual([24, 'intake', 4]);
  stepPayroll(s, gate, 0, 'KeyE');
  expect(s.caseOwner).toBe('player');
  stepPayroll(s, gate, 0, 'KeyE');
  expect(s.inspecting).toBe(true);
  stepPayroll(s, gate, 0, 'KeyE');
  expect(s.freed).toBe(true);
  expect(total(s)).toBe(28);
});

test('fixed-step replay survives save and frame subdivision', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 1.25, 'Digit1');
  const replay = JSON.parse(JSON.stringify(s));
  stepPayroll(s, road, 5);
  for (let i = 0; i < 150; i++) stepPayroll(replay, road, 1 / 30);
  expect(s).toEqual(replay);
});

test('rescuing Tomas in transit preserves his purse for Marcus, never credits the player', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 0, 'KeyE');
  stepPayroll(s, yard, 3, 'Digit1');
  expect(s.captured).toBe(true);
  stepPayroll(s, road, 0, 'KeyQ');
  stepPayroll(s, road, 6, 'Digit1');
  expect(s.covered && s.captured).toBe(true);
  stepPayroll(s, { ...s.tomas }, 0, 'KeyE');
  expect(s.captured).toBe(true);
  stepPayroll(s, { ...s.tomas }, 55 / 60, undefined, true);
  expect(s.captured).toBe(false);
  stepPayroll(s, road, 17);
  stepPayroll(s, { x: s.prison.x - 1, z: -0.2 }, 0, 'KeyE');
  expect([s.freed, s.intakeGold, s.gold, s.tomasGold]).toEqual([true, 8, 4, 0]);
  expect(total(s)).toBe(28);
});

test('a paid seizure secures the remaining wagon, the column keeps moving when Veyra turns back', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 0, 'KeyE');
  stepPayroll(s, road, 0, 'KeyQ');
  stepPayroll(s, road, 1, 'Digit3');
  const x = s.prison.x;
  expect(s.seized).toBe(false);
  stepPayroll(s, yard, 12);
  expect(s.prison.x).toBeGreaterThan(x);
  expect(s.seized).toBe(true);
  const stoppedAt = s.wagon.x;
  stepPayroll(s, yard, 30);
  expect([s.wagon.x, s.purses, s.favor, s.inspecting]).toEqual([stoppedAt, 2, 'wagon', false]);
  expect(total(s)).toBe(28);
});

test('a late case snatch warns of danger without sending riders away from freed Marcus', () => {
  const s = newPayroll();
  s.freed = true;
  s.marcus = { ...westCrossing };
  s.job = 'case';
  s.tomas = { ...s.clerk };
  stepPayroll(s, westCrossing, 0.1);
  expect(s.caseOwner).toBe('tomas');
  expect(payrollObjective(s, westCrossing)[0]).toBe('Speak to Marcus at the crossing.');
  expect(s.message).toBe('Tomas has the case. The escort can still catch him.');
  stepPayroll(s, westCrossing, 0, 'KeyE');
  expect(s.informed).toBe(true);
});

test('the case carrier leaves a mounted approach to the key and a return lane for Marcus', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 0.5, 'KeyE');
  stepPayroll(s, yard, 1.1, 'Digit2');
  for (let i = 1; i <= 30; i++) stepPayroll(s, { x: yard.x + (16 * i) / 30, z: 0 }, 0.1);
  stepPayroll(s, road, 0, 'KeyE');
  stepPayroll(s, road, 0, 'Digit2');
  for (let i = 0; i < 95; i++) {
    stepPayroll(s, road, 0.1);
    expect(s.captured).toBe(false);
    if (s.tomas.x >= -238) expect(s.tomas.z).toBeGreaterThan(1.05);
  }
  expect(s.caseOwner).toBe('tomas');
  expect(s.inspecting).toBe(true);
  stepPayroll(s, { x: s.prison.x - 1.7, z: 0 }, 0, 'KeyE');
  expect(s.freed).toBe(true);
  stepPayroll(s, road, 8);
  expect(s.tomas.z).toBeGreaterThan(1.05);
  expect(s.marcus.z).toBeLessThan(-1);
});

const behind = (s: Payroll) => ({ x: s.prison.x - 1, z: 0 });

test('the street arrest rolls into the raid without a jump or a key prompt over the purse', () => {
  const s = newPayroll(undefined, 4, undefined, true);
  expect(s.prison).toEqual({ x: -252, z: 0 });
  expect(s.marcus).toEqual(s.prison);
  expect(payrollActions(s, yard)[0].target).toBe(s.wagon);
  stepPayroll(s, yard, 0, 'KeyE');
  expect(s.taken).toBe(true);
  for (let frame = 0; frame < 450; frame++) {
    const { x, z } = s.prison;
    const rider = behind(s);
    expect(payrollActions(s, rider).some((a) => a.hold)).toBe(false);
    stepPayroll(s, rider, 1 / 60, frame === 40 ? 'KeyE' : undefined, true);
    expect(Math.hypot(s.prison.x - x, s.prison.z - z)).toBeLessThan(0.045);
    expect(Math.hypot(s.prison.x - s.marcus.x, s.prison.z - s.marcus.z)).toBeLessThan(1.1);
  }
  expect(s.freed).toBe(false);
  expect(s.keyTicks).toBeNull();
  stepPayroll(s, road, 0.5);
  expect(s.prison.x).toBeGreaterThan(-232);
  expect(s.prison.z).toBe(-1.5);
  expect(payrollActions(s, behind(s)).some((a) => a.hold)).toBe(true);
  expect(newPayroll().prison).toEqual({ x: -232, z: -1.5 });
  expect(newPayroll('trade', 4, undefined, true).prison).toEqual({ x: -223, z: -1.5 });
});

test.each(['KeyE', 'KeyQ'])('street approach %s preserves both paid ways to free Marcus', (key) => {
  const s = newPayroll(undefined, 4, undefined, true);
  const rider = { x: -238.8, z: -0.38 };
  stepPayroll(s, yard, 3.8, 'KeyE');
  for (let i = 1; i <= 145; i++)
    stepPayroll(s, { x: yard.x + ((rider.x - yard.x) * i) / 145, z: (rider.z * i) / 145 }, 1 / 60);
  stepPayroll(s, rider, 0.43);
  expect(s.prison.x).toBeLessThan(-232);
  stepPayroll(s, rider, 0, key);
  if (key === 'KeyQ') stepPayroll(s, rider, 0, 'Digit1');
  stepPayroll(s, rider, 5.3);
  expect([s.gold, s.watchGold]).toEqual([4, 8]);
  expect(s.inspecting).toBe(key === 'KeyE');
  expect(s.covered).toBe(key === 'KeyQ');
  stepPayroll(s, rider, 0, 'Digit2');
  if (key === 'KeyE') stepPayroll(s, behind(s), 0, 'KeyE');
  stepPayroll(s, key === 'KeyE' ? behind(s) : rider, 11);
  expect(s.captured).toBe(key === 'KeyE');
  if (key === 'KeyQ') {
    stepPayroll(s, { ...s.tomas }, 15, 'KeyE');
    expect(s.readCase).toBe(true);
    expect(s.rook.x).toBeLessThan(-238);
    expect(Math.hypot(s.tomas.x - s.wagon.x, s.tomas.z - s.wagon.z)).toBeGreaterThan(2.4);
    stepPayroll(s, behind(s), 0, 'KeyE');
    stepPayroll(s, behind(s), 0, 'KeyE');
  }
  expect(s.freed).toBe(true);
  expect(total(s)).toBe(28);
});

test('the rider must reach Rook, who waits for the handoff before moving', () => {
  const s = newPayroll();
  const before = { ...s.rook };
  stepPayroll(s, yard, 0, 'KeyE');
  stepPayroll(s, { ...road, z: 0.51 }, 0, 'KeyE');
  expect([s.ally, s.gold]).toEqual([false, 12]);
  stepPayroll(s, { ...road, z: 0.5 }, 0.4, 'KeyE');
  expect([s.ally, s.gold, s.rook]).toEqual([true, 4, before]);
  stepPayroll(s, road, 1 / 60);
  expect(s.rook.x).toBeGreaterThan(before.x);
});

test('Tomas crosses behind the mare, then comes alongside to challenge the jailer', () => {
  const s: Payroll = {
    ...newPayroll(),
    prison: { x: -225.895, z: -1.5 },
    tomas: { x: -229.634, z: -2.709 },
    job: 'return',
    caseOwner: 'tomas',
    covered: true,
    ally: true,
    favor: 'tomas',
  };
  const rider = { x: -229.325, z: -0.26 };
  stepPayroll(s, rider, 0, 'KeyE');
  expect(s.readCase).toBe(true);
  // Replay the last approach. Wait as Tomas clears the hindquarters.
  const stop = -225.85;
  let minGap = Infinity;
  for (let tick = 0; tick < 240; tick++) {
    if (tick >= 39) rider.x = Math.min(stop, rider.x + 5 / 60);
    stepPayroll(s, rider, 1 / 60);
    if (Math.abs(s.tomas.x - rider.x) < 1.2)
      minGap = Math.min(minGap, Math.abs(s.tomas.z - rider.z));
  }
  expect(minGap).toBeGreaterThan(1.4);
  expect(Math.hypot(s.tomas.x - rider.x, s.tomas.z - rider.z)).toBeLessThan(2.5);
  expect(focusedPayrollActions(s, rider)[0]?.label).toMatch(/Challenge/);
  stepPayroll(s, rider, 0, 'KeyE');
  expect(s.inspecting).toBe(true);
});

test('a mounted rider stopped behind the cage can reach Tomas and the register from the marked lane', () => {
  const s = newPayroll();
  s.prison = { x: -223, z: -1.5 };
  s.tomas = { x: -223.42, z: 1.36 };
  s.caseOwner = 'tomas';
  s.readCase = true;
  const blocked = { x: -225.81, z: -1.7 };
  const [directions, label, lane] = payrollObjective(s, blocked);
  expect(directions).toContain('Back up');
  expect(label).toBe('Register');
  expect(lane!.z).toBe(0);
  expect(focusedPayrollActions(s, blocked).some((a) => a.label.includes('Challenge'))).toBe(false);
  expect(payrollObjective(s, { x: -225.3, z: -1.5 })[2]).toEqual(lane);
  expect(payrollObjective(s, lane)[2]).toBe(s.prison);
  expect(focusedPayrollActions(s, lane!)[0].label).toContain('Challenge');
  stepPayroll(s, lane!, 0, 'KeyE');
  expect(s.inspecting).toBe(true);
  expect(s.freed).toBe(false);
});

test('an unpaid diversion offers the earned challenge instead of sending the rider back to Rook', () => {
  const s = newPayroll(undefined, 4, undefined, true);
  stepPayroll(s, yard, 0.5, 'KeyE');
  stepPayroll(s, yard, 1.1, 'Digit2');
  for (let i = 1; i <= 180; i++) stepPayroll(s, { x: yard.x + (16 * i) / 180, z: 0 }, 1 / 60);
  stepPayroll(s, road, 7);
  stepPayroll(s, { ...s.tomas }, 9, 'KeyE');
  expect(payrollObjective(s, behind(s))[2]).toBe(s.prison);
  expect(payrollActions(s, behind(s))[0].label).toContain('Challenge');
  stepPayroll(s, behind(s), 0, 'KeyE');
  stepPayroll(s, behind(s), 0, 'KeyE');
  expect([s.freed, s.gold, s.watchGold, s.ally]).toEqual([true, 12, 0, false]);
});

test('spending the same order on the inspection or on Tomas changes warehouse proof and recovery', () => {
  const stop = newPayroll();
  stepPayroll(stop, yard, 0, 'KeyE');
  for (let i = 1; i <= 180; i++) stepPayroll(stop, { x: yard.x + (16 * i) / 180, z: 0 }, 1 / 60);
  const cover = structuredClone(stop);
  stepPayroll(stop, road, 0, 'KeyE');
  stepPayroll(cover, road, 0, 'KeyQ');
  stepPayroll(cover, road, 0, 'Digit1');
  expect(cover.covered).toBe(false);
  for (const s of [stop, cover]) {
    stepPayroll(s, road, 4);
    expect(s.covered).toBe(s === cover);
    expect(payrollActions(s, road).find((a) => a.key === 'Digit2')?.target).toBe(s.clerk);
    stepPayroll(s, road, 4, 'Digit2');
    expect([s.gold, s.watchGold, total(s)]).toEqual([4, 8, 28]);
    expect(s.caseOwner).toBe('tomas');
  }
  expect([stop.favor, stop.inspecting, stop.captured]).toEqual(['prison', true, true]);
  expect([cover.favor, cover.inspecting, cover.captured]).toEqual(['tomas', false, false]);
  const held = { ...cover.tomas };
  stepPayroll(cover, road, 1.15, 'KeyE');
  expect(cover.readCase).toBe(true);
  expect(cover.tomas).toEqual(held);
  stepPayroll(cover, road, 10.85);
  expect(payrollActions(cover, behind(cover))[0].label).toContain('Challenge');
  stepPayroll(cover, behind(cover), 0, 'KeyE');
  for (const s of [stop, cover]) {
    stepPayroll(s, behind(s), 22, 'KeyE');
    expect(s.freed).toBe(true);
    stepPayroll(s, road, 0, 'KeyE');
    expect(s.informed).toBe(true);
    stepPayroll(s, warehouseApproach, 0, 'KeyE');
    stepPayroll(s, warehouseApproach, 0, 'KeyE');
    expect(s.load).toBe('evidence');
  }
  expect(payrollOutcome(cover)).toBe('verified');
  expect(cover.tomas).toEqual(witnessPost);
  expect(stop.tomas).not.toEqual(witnessPost);
  expect(payrollOutcome(stop)).toBeUndefined();
  expect(stop.caseOwner).toBe('intake');
  stepPayroll(stop, intakeRail, 0, 'KeyE');
  expect(payrollOutcome(stop)).toBe('verified');
  expect(stop.captured).toBe(true);
  expect(newRoute(cover)).toMatchObject({ witness: 'Tomas', tomasAvailable: true });
  expect(newRoute(stop)).toMatchObject({ witness: undefined, tomasAvailable: false });
  expect(total(stop)).toBe(28);
});

test.each([-228, -224])(
  'a late carrier at %i can walk around the parked pay wagon to sign',
  (x) => {
    const s: Payroll = {
      ...newPayroll(),
      freed: true,
      informed: true,
      covered: true,
      readCase: true,
      impounded: true,
      caseOwner: 'tomas',
      favor: 'tomas',
      wagon: { x: -226, z: 1.8 },
      tomas: { x, z: 0.18 },
    };
    stepPayroll(s, warehouseApproach, 24);
    expect(s.tomas).toEqual(witnessPost);
  },
);

test('the rear key requires a fresh press and 45 continuous ticks, independent of frame rate', () => {
  const s = newPayroll();
  const p = behind(s);
  expect(payrollActions(s, p).filter((a) => a.hold)).toMatchObject([
    { key: 'KeyE', label: 'Hold to signal Marcus' },
  ]);
  stepPayroll(s, p, 0, 'KeyE');
  expect(s.freed).toBe(false);
  const split = structuredClone(s);
  stepPayroll(s, p, 44 / 60, undefined, true);
  expect(s.freed).toBe(false);
  expect(keyProgress(s)).toBeCloseTo(44 / 45);
  stepPayroll(s, p, 1 / 60, undefined, true);
  expect(s.freed && s.completed).toBe(true);
  expect(keyProgress(s)).toBe(0);
  expect(s.goal).toContain('restraints');
  for (let i = 0; i < 90; i++) stepPayroll(split, p, 1 / 120, undefined, true);
  expect(split).toEqual(s);
  expect(payrollActions(s, p).some((a) => a.hold)).toBe(false);
  expect(s.gold).toBe(4);
});

test('signalling Marcus after the count expires gives no credit to the jailer', () => {
  const s = newPayroll();
  s.counted = s.inspecting = true;
  s.countLeft = 1 / 60;
  const p = behind(s);
  stepPayroll(s, p, 1 / 60);
  expect(s.inspecting).toBe(false);
  stepPayroll(s, p, 0, 'KeyE');
  stepPayroll(s, p, 45 / 60, undefined, true);
  expect(s.freed).toBe(true);
  expect(s.message).toBe('The key turns in the lock.');
});

test('letting go, falling behind or overtaking cancels the reach until another press', () => {
  for (const interrupt of ['release', 'distance', 'overtake']) {
    const s = newPayroll();
    stepPayroll(s, behind(s), 0, 'KeyE');
    stepPayroll(s, behind(s), 0.5, undefined, true);
    const p =
      interrupt === 'distance'
        ? road
        : interrupt === 'overtake'
          ? { ...s.prison, z: 0 }
          : behind(s);
    stepPayroll(s, p, 0, undefined, interrupt !== 'release');
    expect(keyProgress(s)).toBe(0);
    stepPayroll(s, behind(s), 0.8, undefined, true);
    expect(s.freed).toBe(false);
    stepPayroll(s, behind(s), 0, 'KeyE');
    stepPayroll(s, behind(s), 0.75, undefined, true);
    expect(s.freed).toBe(true);
  }
});

test('the visible shoulder turn interrupts a theft and the next clear window allows recovery', () => {
  const s = newPayroll();
  stepPayroll(s, behind(s), 2.4);
  stepPayroll(s, behind(s), 0);
  expect(s.goal).toBe('Hold E so Marcus can steal the key.');
  expect(payrollObjective(s, behind(s))[1]).toBe('Key');
  stepPayroll(s, behind(s), 0, 'KeyE');
  stepPayroll(s, behind(s), 0.3, undefined, true);
  expect(jailerTurn(s)).toBeGreaterThan(0);
  expect(jailerWatching(s)).toBe(false);
  expect(keyProgress(s)).toBeGreaterThan(0);
  stepPayroll(s, behind(s), 0.3, undefined, true);
  expect(jailerWatching(s)).toBe(true);
  expect(s.message).toContain('spotted');
  expect(s.goal).toContain('Wait for the jailer');
  expect(keyProgress(s)).toBe(0);
  expect(payrollActions(s, behind(s)).find((a) => a.hold)?.label).toContain('watching');
  stepPayroll(s, behind(s), 0, 'KeyE');
  stepPayroll(s, behind(s), 1.9, undefined, true);
  expect(s.freed).toBe(false);
  expect(jailerWatching(s)).toBe(false);
  stepPayroll(s, behind(s), 0, 'KeyE');
  stepPayroll(s, behind(s), 0.75, undefined, true);
  expect(s.freed).toBe(true);
});

test('a last-second arrival sends the rider to the clerk instead of offering an impossible grab', () => {
  const s = newPayroll();
  s.favor = 'tomas';
  stepPayroll(s, behind(s), 19.9);
  expect(jailerWatching(s)).toBe(false);
  expect(payrollActions(s, behind(s)).some((a) => a.hold)).toBe(false);
  expect(payrollObjective(s)[2]).toBe(s.clerk);
  stepPayroll(s, behind(s), 0.5);
  expect(payrollObjective(s)[2]).toBe(s.clerk);
  stepPayroll(s, s.clerk, 0, 'KeyE');
  stepPayroll(s, behind(s), 0, 'KeyE');
  expect(s.inspecting).toBe(true);
  expect(payrollActions(s, behind(s)).some((a) => a.hold)).toBe(false);
  stepPayroll(s, behind(s), 0, 'KeyE');
  expect(s.freed).toBe(true);
});

test('the cart waits for Marcus to step clear, then moves away before the meeting', () => {
  const s = newPayroll();
  s.inspecting = true;
  const start = s.prison.x;
  stepPayroll(s, behind(s), 0, 'KeyE');
  expect(s.message).toContain('key turns');
  stepPayroll(s, road, 0.6);
  expect(s.marcus.x).toBe(start - 1);
  expect(s.message).toBe('The lock is open.');
  expect(s.goal).toContain('Follow Marcus');
  stepPayroll(s, road, 0.4);
  expect(s.prison.x).toBe(start);
  expect(s.marcus.x).toBeLessThan(start - 1);
  expect(payrollActions(s, s.marcus).some((a) => a.label === 'Hear Marcus out')).toBe(false);
  stepPayroll(s, road, 3);
  expect(s.prison.x).toBeGreaterThan(start);
  expect(s.goal).toContain('Speak to Marcus');
  stepPayroll(s, road, 0, 'KeyE');
  expect(s.informed).toBe(true);
});

function learnRoute() {
  const s = newPayroll();
  stepPayroll(s, behind(s), 0, 'KeyE');
  stepPayroll(s, behind(s), 8, undefined, true);
  stepPayroll(s, road, 0, 'KeyE');
  expect(s.informed).toBe(true);
  return s;
}

test('Marcus reveals a reachable load, no invisible checkpoints or crate actions through the wall', () => {
  const uninformed = newPayroll();
  stepPayroll(uninformed, warehouseApproach, 0, 'KeyE');
  expect(uninformed.load).toBe('sealed');
  expect(warehouseTarget(uninformed, road)).toBeUndefined();
  const s = learnRoute();
  const turn = { x: -221.1, z: 0 };
  expect(warehouseTarget(s, road)).toEqual(turn);
  expect(warehouseTarget(s, turn)).toEqual(warehouseGate);
  expect(warehouseTarget(s, { x: -220.72, z: 5.24 })).toEqual(yardTurn);
  const stopped = { x: -219.35, z: 5.24 };
  expect(warehouseTarget(s, stopped)).toEqual(warehouseGate);
  expect(payrollObjective(s, stopped)[0]).toContain('Back up');
  expect(warehouseTarget(s, warehouseGate)).toEqual(yardTurn);
  expect(warehouseTarget(s, yardTurn)).toBeUndefined();
  stepPayroll(s, { x: warehouseLoad.x, z: 13 }, 0, 'KeyE');
  stepPayroll(s, warehouseApproach, 0, 'KeyQ');
  expect(s.load).toBe('sealed');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  expect(s.load).toBe('open');
  expect(payrollActions(s, warehouseApproach).map((a) => [a.key, a.target])).toEqual([
    ['KeyE', warehouseLoad],
    ['KeyQ', warehouseLoad],
  ]);
  stepPayroll(s, yardTurn, 120, 'KeyQ');
  expect(s.load).toBe('open');
  expect(s.message).toContain('crew');
});

test('the docket remains unverified until compared with the case, excluding passage', () => {
  const s = learnRoute();
  stepPayroll(s, warehouseApproach, 24, 'KeyE');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  expect(s.load).toBe('evidence');
  expect(payrollOutcome(s)).toBeUndefined();
  expect(warehouseTarget(s, warehouseApproach)).toEqual(yardTurn);
  expect(warehouseTarget(s, yardTurn)).toEqual(warehouseGate);
  expect(warehouseTarget(s, warehouseGate)).toEqual({ x: -221.1, z: 0 });
  expect(warehouseTarget(s, road)).toEqual(intakeRail);
  stepPayroll(s, warehouseApproach, 10, 'KeyQ');
  expect(s.load).toBe('evidence');
  expect(s.marcus.x).toBeCloseTo(road.x);
  expect(s.goal).toContain('intake');
  stepPayroll(s, intakeRail, 0, 'KeyE');
  expect(s.goal).toContain('verified');
  expect(warehouseTarget(s, road)).toBeUndefined();
  expect(total(s)).toBe(28);
});

test('protecting Marcus closes access to the docket and moves him west even after a long pause', () => {
  const s = learnRoute();
  stepPayroll(s, warehouseApproach, 20, 'KeyE');
  stepPayroll(s, warehouseApproach, 0, 'KeyQ');
  expect(s.load).toBe('passage');
  expect(warehouseTarget(s, warehouseApproach)).toBeUndefined();
  stepPayroll(s, warehouseApproach, 1, 'KeyE');
  expect(s.marcus.x).toBeCloseTo(road.x - 1.45);
  stepPayroll(s, warehouseApproach, 180, 'KeyE');
  expect(s.marcus.x).toBe(-252);
  expect(s.load).toBe('passage');
  expect(payrollActions(s, warehouseApproach)).toEqual([]);
  expect(total(s)).toBe(28);
});

test('a previously obtained case verifies the shipment as soon as the player takes the docket', () => {
  const s = learnRoute();
  stepPayroll(s, s.clerk, 0, 'KeyE');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  expect(payrollActions(s, warehouseApproach)[0].label).toContain('Match');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  expect(s.goal).toContain('verified');
  expect(s.message).toContain('numbers match');
});

test('matching the docket with Tomas at the crossing takes priority over spending gold on Rook', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 0.5, 'KeyE');
  stepPayroll(s, yard, 1.1, 'Digit2');
  // Draw the escort east and let Tomas pass before freeing Marcus.
  for (let i = 1; i <= 30; i++) stepPayroll(s, { x: yard.x + (16 * i) / 30, z: 0 }, 0.1);
  stepPayroll(s, road, 4);
  stepPayroll(s, behind(s), 0, 'KeyE');
  stepPayroll(s, behind(s), 11, undefined, true);
  stepPayroll(s, road, 0, 'KeyE');
  expect(s.informed).toBe(true);
  expect(s.caseOwner).toBe('tomas');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  expect(warehouseTarget(s, road)).toBe(s.tomas);
  expect(payrollActions(s, road).find((a) => a.key === 'KeyE')?.label).toContain('Match');
  stepPayroll(s, road, 0, 'KeyE');
  expect(s.gold).toBe(12);
  expect(s.readCase).toBe(true);
  expect(s.goal).toContain('verified');
});

test('confiscation invalidates a prior reading. Guidance follows the physical case and the count', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 3.4, 'Digit2');
  stepPayroll(s, { ...s.tomas }, 0, 'KeyE');
  expect(s.readCase).toBe(true);
  stepPayroll(s, yard, 50, 'KeyE');
  expect(s.captured && s.caseOwner === 'intake').toBe(true);
  stepPayroll(s, road, 0, 'KeyE');
  stepPayroll(s, road, 12, 'Digit1');
  const lane = { x: -223, z: 0 };
  expect(payrollObjective(s)).toEqual([s.goal, 'Tomas', s.tomas]);
  stepPayroll(s, lane, 0, 'KeyE');
  expect(s.captured).toBe(true);
  stepPayroll(s, lane, 55 / 60, undefined, true);
  expect(s.captured).toBe(false);
  expect(s.booked).toBe(true);
  expect(s.message).toContain('cannot sign');
  const offer = payrollActions(s, lane).find((a) => a.key === 'KeyE')!;
  expect(offer.label).toContain('intake');
  expect(payrollObjective(s)).toEqual([s.goal, 'Intake', offer.target]);
  stepPayroll(s, lane, 0, 'KeyE');
  expect(s.caseOwner).toBe('player');
  expect(s.inspecting).toBe(false);
  stepPayroll(s, lane, 0, 'KeyE');
  expect(payrollObjective(s)).toEqual([s.goal, 'Key', s.prison]);
  stepPayroll(s, lane, 7);
  expect(s.message).toContain('again');
  stepPayroll(s, lane, 0, 'KeyE');
  stepPayroll(s, lane, 0, 'KeyE');
  expect(s.freed).toBe(true);
  stepPayroll(s, road, 14);
  stepPayroll(s, road, 0, 'KeyE');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  expect(focusedPayrollActions(s, warehouseApproach)[0].detail).toContain('No witness');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  const cart = newRoute(s);
  stepRoute(cart, warehouseApproach, loadSeconds, 'KeyE');
  expect(cart.witness).toBeUndefined();
  expect(routeActions(cart, warehouseApproach).some((a) => a.key === 'Digit2')).toBe(false);
});

test.each(['KeyQ', 'KeyE'])(
  'resolution %s locks the result and receipt even back at the pay wagon',
  (key) => {
    const s = learnRoute();
    stepPayroll(s, s.clerk, 0, 'KeyE');
    stepPayroll(s, warehouseApproach, 0, 'KeyE');
    stepPayroll(s, warehouseApproach, 0, key);
    const result = key === 'KeyE' ? 'verified' : 'passage';
    expect(payrollOutcome(s)).toBe(result);
    const receipt = [s.gold, s.purses, s.watchGold, s.intakeGold, s.message, s.goal];
    expect(payrollActions(s, yard)).toEqual([]);
    for (const action of ['KeyQ', 'KeyE', 'Digit1']) stepPayroll(s, yard, 45, action);
    expect(payrollOutcome(s)).toBe(result);
    expect([s.gold, s.purses, s.watchGold, s.intakeGold, s.message, s.goal]).toEqual(receipt);
  },
);

test('drawing the escort past the ambush guides the rider on to Rook', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 0, 'KeyE');
  stepPayroll(s, yard, 0, 'Digit2');
  expect(payrollObjective(s)[2]).toBe(s.escort);
  stepPayroll(s, { x: -250, z: 0 }, 0.2);
  stepPayroll(s, road, 0.3);
  expect(s.job).toBe('case');
  expect(s.pursuit).toBeGreaterThan(0);
  expect(s.message).toMatch(/guard took the bait/);
  expect(payrollObjective(s, road)).toEqual([s.goal, 'Rook', s.rook]);
  expect(s.goal).toContain('Pay Rook here');
  expect(payrollActions(s, road).find((a) => a.key === 'KeyE')?.target).toBe(s.rook);
});

test('riding after the clerk keeps the moving case marked', () => {
  const s = newPayroll();
  stepPayroll(s, { x: -251, z: 0 }, 0.5);
  expect(payrollObjective(s)[2]).toBe(s.clerk);
});

test('the yard hides the answer, even on a records detour, and an alarm survives recovery', () => {
  const s = newPayroll('records');
  const stops = yardLots.map(({ x }) => ({ x, z: warehouseApproach.z }));
  for (const stop of stops) {
    expect(warehouseTarget(s, stop)).toBeUndefined();
    expect(focusedPayrollActions(s, stop).map((a) => [a.key, a.label])).toEqual([
      ['KeyE', 'Break seal · risk road clearance'],
      ['KeyQ', 'Read freight stamp quietly'],
    ]);
  }
  stepPayroll(s, stops[1], 0, 'KeyE');
  expect(s.message).toContain('canvas');
  const resume: Payroll = JSON.parse(JSON.stringify(s));
  stepPayroll(resume, stops[2], 0, 'KeyQ');
  expect(resume.message).toContain('brass');
  expect(resume).toMatchObject({
    brokenLots: 2,
    inspectedLots: 6,
    yardAlarm: true,
    load: 'sealed',
  });
  expect(warehouseTarget(resume, yardTurn)).toBeUndefined();
  stepPayroll(resume, warehouseApproach, 0, 'KeyQ');
  expect(resume.identified).toBe(true);
  expect(resume.load).toBe('sealed');
  stepPayroll(resume, warehouseApproach, 0, 'KeyE');
  stepPayroll(resume, warehouseApproach, 0, 'KeyE');
  expect(warehouseTarget(resume, { x: -230, z: 0 })).toBe(intakeRail);
  stepPayroll(resume, intakeRail, 0, 'KeyE');
  expect(payrollOutcome(resume)).toBe('verified');
  expect(newRoute(resume).yardAlarm).toBe(true);
});

test.each(['records', 'barricade', 'watch', 'mill'] as const)(
  '%s can ignore the yard and guard an unverified shipment',
  (entry) => {
    const s = newPayroll(entry);
    const east = { x: -209, z: -4 };
    expect(payrollObjective(s, east)[2]).toBe(shipmentFork);
    stepPayroll(s, east, 0, 'KeyE');
    expect(payrollOutcome(s)).toBeUndefined();
    expect(focusedPayrollActions(s, shipmentFork)[0].label).toContain('Guard Sabina');
    const walkAway = structuredClone(s);
    expect(warehouseTarget(walkAway, warehouseApproach)).toBeUndefined();
    stepPayroll(walkAway, warehouseApproach, 0, 'KeyQ');
    expect(payrollObjective(walkAway, warehouseApproach)[0]).toContain('Army steel confirmed');
    expect(focusedPayrollActions(walkAway, shipmentFork)).toHaveLength(0);
    stepPayroll(s, shipmentFork, 0, 'KeyE');
    expect(s.inspectedLots).toBeUndefined();
    const route = newRoute(s);
    expect(route).toMatchObject({
      start: 'intercept',
      cargo: shipmentFork,
      loaded: true,
      carrying: false,
      shipment: { deal: 'guard', status: 'pledged', berth: false },
    });
    expect(route.witness).toBeUndefined();
    stepRoute(route, shipmentFork, 0, 'KeyE');
    expect(route.carrying).toBe(true);
  },
);

test.each([
  // Recorded approaches at the instant the rider orders Tomas after the clerk.
  {
    wagon: -248.487,
    prison: -230.755,
    clerk: -232.958,
    rook: [-238.664, -0.906],
    guard: [-243.179, -0.077],
    runner: [-246.019, 0.106],
    caught: true,
  },
  // Two near-identical Rook blocks at the bend. A late intercept still costs the case.
  {
    wagon: -247.035,
    prison: -230.635,
    clerk: -231.229,
    rook: [-238.596, -0.763],
    guard: [-242.395, -0.081],
    runner: [-243.413, -0.116],
    caught: true,
  },
  {
    wagon: -246.667,
    prison: -230.478,
    clerk: -230.792,
    rook: [-238.613, -0.728],
    guard: [-241.897, -0.139],
    runner: [-242.795, 0.073],
    caught: true,
  },
  {
    wagon: -242.625,
    prison: -228.745,
    clerk: -225.979,
    rook: [-238.352, -0.429],
    guard: [-245.21, -0.192],
    runner: [-238.119, 1.348],
    caught: false,
  },
])(
  'Rook physically stops the escort clear of the rolling payroll at $wagon',
  ({ wagon, prison, clerk, rook, guard, runner, caught }) => {
    const s = newPayroll();
    Object.assign(s, {
      taken: true,
      ally: true,
      purses: 2,
      watchGold: 8,
      favor: 'tomas',
      job: 'case',
      rook: { x: rook[0], z: rook[1] },
      escort: { x: guard[0], z: guard[1] },
      tomas: { x: runner[0], z: runner[1] },
      clerk: { x: clerk, z: -4.45 },
      wagon: { x: wagon, z: 1.8 },
      prison: { x: prison, z: -1.5 },
    });
    let stopped = false,
      minGuard = Infinity,
      minWheel = Infinity;
    for (let i = 0; i < 540; i++) {
      stepPayroll(s, road, 1 / 60);
      const gap = Math.hypot(s.rook.x - s.escort.x, s.rook.z - s.escort.z);
      if (s.covered && !stopped) {
        expect(gap).toBeLessThan(1.4);
        stopped = true;
      }
      minGuard = Math.min(minGuard, gap);
      for (const a of [s.rook, s.escort, s.tomas]) {
        const dx = a.x - s.wagon.x;
        if (dx > -1.2 && dx < 1.96) minWheel = Math.min(minWheel, Math.abs(a.z - s.wagon.z));
      }
    }
    expect(stopped).toBe(true);
    expect(minGuard).toBeGreaterThan(1);
    expect(minWheel).toBeGreaterThan(1.1);
    expect(s.caseOwner).toBe(caught ? 'tomas' : 'intake');
  },
);

test('a late cover order opens a second purse instead of an impossible case chase', () => {
  const rider = { x: -238.53, z: -0.14 };
  const s: Payroll = {
    ...newPayroll(),
    taken: true,
    ally: true,
    gold: 4,
    watchGold: 8,
    purses: 2,
    job: 'cover',
    wagon: { x: -242.54, z: 1.8 },
    prison: { x: -228.71, z: -1.5 },
    clerk: { x: -225.87, z: -4.45 },
    tomas: { x: -238.12, z: 1.34 },
    rook: { x: -238.6, z: -0.88 },
    escort: { x: -245.1, z: -0.2 },
  };
  stepPayroll(s, rider, 0, 'Digit1');
  expect(s.favor).toBe('tomas');
  expect(payrollObjective(s, rider)[0]).toContain('second purse');
  expect(payrollActions(s, rider).some((a) => a.key === 'Digit2')).toBe(false);
  stepPayroll(s, rider, 0, 'Digit2');
  expect(s.job).toBe('cover');
  const idle = structuredClone(s);
  stepPayroll(idle, rider, 4);
  expect(idle.caseOwner).toBe('intake');
  expect(idle.message).toContain('filed');
  expect(idle.caseFiled).toBe(true);
  expect(idle.message).not.toContain('clear run');
  stepPayroll(s, rider, 0.38);
  stepPayroll(s, rider, 0, 'Digit1');
  expect(s.job).toBe('purse');
  const meet = { x: -224.6, z: 0.18 };
  stepPayroll(s, rider, 10);
  expect(payrollObjective(s, meet)[0]).toContain('bringing');
  stepPayroll(s, meet, 0, 'KeyE');
  expect(s.freed).toBe(false);
  stepPayroll(s, rider, 5);
  expect([s.tomasGold, s.caseOwner, s.captured, s.covered]).toEqual([8, 'intake', false, true]);
  stepPayroll(s, meet, 0, 'KeyE');
  expect(caseWitness(s)).toBeUndefined();
  expect(s.freed).toBe(true);
  expect([s.gold, s.tomasGold, s.intakeGold, total(s)]).toEqual([4, 0, 8, 28]);
});

// A28 Reserve. Act only when the player can see Rook reach the escort.
// Use the same rider and street for an early signal, contact, hesitation and refusal.
const rider28 = { x: -238.57048, z: -0.147465 };
function payAtBend(): Payroll {
  return {
    ...newPayroll(),
    taken: true,
    ally: true,
    gold: 4,
    watchGold: 8,
    purses: 2,
    job: 'cover',
    wagon: { x: -246.685, z: 1.8 },
    prison: { x: -230.485, z: -1.5 },
    rook: { x: -238, z: -1 },
    escort: { x: -242.509116, z: -0.103543 },
    tomas: { x: -242.824296, z: 0.062681 },
    clerk: { x: -230.8125, z: -4.45 },
  };
}
function blockAtBend() {
  const s = payAtBend();
  stepPayroll(s, rider28, 0, 'Digit1');
  let tick = 0;
  while (!s.covered && tick < 150) {
    stepPayroll(s, rider28, 1 / 60);
    tick++;
  }
  expect(s.covered).toBe(true);
  expect(Math.hypot(s.rook.x - s.escort.x, s.rook.z - s.escort.z)).toBeLessThanOrEqual(1.36);
  return tick;
}
test.each([-18, -9, -1, 0, 1, 9, 18])(
  'Tomas can intercept when signalled %i ticks from the physical block',
  (offset) => {
    const s = payAtBend();
    stepPayroll(s, rider28, 0, 'Digit1');
    stepPayroll(s, rider28, (blockAtBend() + offset) / 60);
    expect(payrollActions(s, rider28).find((a) => a.key === 'Digit2')?.label).toMatch(/steal case/);
    stepPayroll(s, rider28, 0, 'Digit2');
    expect(s.job).toBe('case');
    stepPayroll(s, rider28, 8);
    expect(s.caseOwner).toBe('tomas');
    expect(s.captured).toBe(false);
    expect(s.caseFiled).toBeUndefined();
    expect(s.gold).toBe(4);
  },
);

test('cover alone protects a person but cannot take the case', () => {
  const s = payAtBend();
  stepPayroll(s, rider28, 0, 'Digit1');
  stepPayroll(s, rider28, blockAtBend() / 60);
  expect(s.covered).toBe(true);
  expect(s.caseOwner).toBe('clerk');
  const saved: Payroll = JSON.parse(JSON.stringify(s));
  stepPayroll(saved, rider28, 8);
  expect(saved.caseOwner).toBe('intake');
  expect(saved.caseFiled).toBe(true);
  expect(saved.captured).toBe(false);
  expect(caseWitness(saved)).toBeUndefined();
  expect(payrollActions(saved, rider28).find((a) => a.key === 'Digit2')).toBeUndefined();
});

test.each([0, 18, 60, 90])('no false promise on the last offered signal after %i ticks', (lag) => {
  const s = payAtBend();
  stepPayroll(s, rider28, lag / 60);
  stepPayroll(s, rider28, 0, 'Digit1');
  let last: Payroll | undefined;
  for (let i = 0; i < 180; i++) {
    if (!payrollActions(s, rider28).some((a) => a.key === 'Digit2')) break;
    last = structuredClone(s);
    stepPayroll(s, rider28, 1 / 60);
  }
  expect(last).toBeDefined();
  expect(payrollActions(s, rider28).find((a) => a.key === 'Digit2')).toBeUndefined();
  stepPayroll(last!, rider28, 0, 'Digit2');
  stepPayroll(last!, rider28, 8);
  expect(last!.caseOwner).toBe('tomas');
  expect(last!.captured).toBe(false);
});
test('command view describes the live interception without telling a rider to wait or reopen it', () => {
  const s = payAtBend();
  expect(payrollObjective(s, rider28, true)[0]).toMatch(/one order/);
  stepPayroll(s, rider28, 0, 'Digit1');
  stepPayroll(s, rider28, 0.5);
  expect(payrollObjective(s, rider28, true)[0]).toMatch(/Send Tomas for the case/);
  expect(payrollObjective(s, rider28, true)[0]).not.toMatch(/wait|hold space/i);
  stepPayroll(s, rider28, 0, 'Digit2');
  expect(payrollObjective(s, rider28, true)[0]).toMatch(/Meet Tomas/);
  expect(s.message).toMatch(/moving to block/);
  stepPayroll(s, rider28, 1);
  expect(s.covered).toBe(true);
  expect(payrollObjective(s, rider28, false)[0]).toMatch(/Meet Tomas/);
});
test('riding past the jailer keeps Tomas in sight until a deliberate key signal', () => {
  const s = newPayroll();
  stepPayroll(s, behind(s), 2.4);
  s.favor = 'tomas';
  s.job = 'case';
  const p = behind(s);
  expect(payrollObjective(s, p)[1]).toBe('Tomas');
  expect(focusedPayrollActions(s, p)[0].label).toMatch(/signal Marcus instead/);
  stepPayroll(s, p, 0, 'KeyE');
  expect(payrollObjective(s, p)[1]).toBe('Key');
  stepPayroll(s, p, 0, undefined, false);
  s.job = 'return';
  s.caseOwner = 'tomas';
  expect(payrollObjective(s, p)[1]).toBe('Tomas');
});
