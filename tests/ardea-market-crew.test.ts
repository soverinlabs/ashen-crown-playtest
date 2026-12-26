import { expect, test } from 'vitest';
import { yardCrew } from '../src/sim/convoy';
import {
  caseWitness,
  crewInYard,
  newPayroll,
  payrollActions,
  payrollObjective,
  stepPayroll,
  warehouseGate,
  yardLots,
  yardRecall,
  type Payroll,
} from '../src/sim/payroll';
import { newRoute } from '../src/sim/route-operation';
import { restoreOperation } from '../src/frontier/flow/operation-save';

const start = {
  ...warehouseGate,
  hx: -221,
  hz: 0,
  facing: 0,
  horseHeading: 0,
  mounted: false,
  woods: {},
};
const restore = (s: Payroll) =>
  restoreOperation(
    JSON.parse(JSON.stringify({ state: s, start, started: true, takeOnArrival: false })),
    start,
  )?.state;
const near = { x: -221.1, z: 3.1 };
const approach = (age = 15) =>
  newPayroll('expose', 4, undefined, false, 'marcus', undefined, true, age);
const call = (s: Payroll) => stepPayroll(s, near, 0, 'KeyQ');

test('a recalled mare leaves the crowded hitch by the carriage lane and turns inside the yard', () => {
  const caller = { x: -230.355, z: 16.288 };
  const next = (x: number, z: number) => yardRecall({ x, z }, caller);
  expect(next(-252.25, 4.65)).toEqual({ x: -246.2, z: 1.45 });
  expect(next(-249.237, 4.7)).toEqual(next(-252.25, 4.65));
  expect(next(-246.2, 1.45)).toEqual({ x: -232.2, z: 1.6 });
  expect(next(-232.2, 1.6)).toEqual({ x: warehouseGate.x - 0.8, z: 3.6 });
  expect(next(-221, 6)).toEqual({ x: warehouseGate.x, z: 16.4 });
  expect(next(-221, 16.4)).toBeUndefined();
  expect(yardRecall({ x: -252, z: 4.65 }, { x: -232, z: 2 })).toBeUndefined();
});

test('only an escaped Marcus who reached the market can answer a signal', () => {
  const early = approach(9);
  const missed = newPayroll('records', 4, undefined, false, 'marcus', undefined, true);
  for (const s of [early, missed, newPayroll('expose')]) {
    call(s);
    expect(s.crewTicks).toBeUndefined();
  }
  stepPayroll(early, near, 1.5);
  expect(payrollActions(early, near).some((a) => a.key === 'KeyQ')).toBe(true);
  expect(early.crewTicks).toBeUndefined();
  stepPayroll(early, { x: -228, z: 4 }, 0, 'KeyQ');
  expect(early.crewTicks).toBeUndefined();
  call(early);
  expect(early.crewTicks).toBe(0);
  expect(payrollObjective(early, near)[0]).toMatch(/Follow Marcus/);
});
test('the two bodies yield to Veyra and retain their places on reload', () => {
  for (let i = 0; i <= 900; i++) {
    const { porter: a, marcus: b } = yardCrew(i / 60);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(1.02);
  }
  const s = approach();
  call(s);
  stepPayroll(s, { x: -219.64, z: 11 }, 9);
  expect(s.crewStopped).toBe(true);
  expect(crewInYard(s)).toBe(false);
  const r = restore(s)!;
  expect(r.crewTicks).toBe(s.crewTicks);
  expect(payrollObjective(r, { x: -219.64, z: 11 })[0]).toMatch(/Step aside/);
  expect(yardCrew(r.crewTicks! / 60).marcus.z).toBeLessThan(10.31);
  stepPayroll(r, near, 15);
  expect(crewInYard(r)).toBe(true);
  expect(r.crewStopped).toBeUndefined();
  expect(() => restore({ ...r, crewTicks: 901 })).toThrow(/Invalid operation/);
  expect(() => restore({ ...r, crewTicks: -1 })).toThrow(/Invalid operation/);
  expect(() => restore({ ...r, entry: 'records' })).toThrow(/Invalid operation/);
  expect(() => restore({ ...r, coverLot: 1, coverTicks: 15 })).toThrow(/Invalid operation/);
});

test('a porter can conceal one mistaken break, giving up a named gate pass', () => {
  const original = approach();
  const covered = restore(original)!;
  call(covered);
  for (const s of [original, covered]) {
    stepPayroll(s, near, 16);
    const labels = [1, 2, 0].map(
      (i) => payrollActions(s, yardLots[i]).find((x) => x.key === 'KeyE')?.label,
    );
    expect(new Set(labels).size).toBe(1);
    expect(labels[0]).toBeTruthy();
    stepPayroll(s, yardLots[1], 0, 'KeyE');
  }
  expect(original.yardAlarm).toBe(true);
  expect(caseWitness(original)).toBe('Marcus’s witness');
  expect(covered.yardAlarm).toBeUndefined();
  expect(covered.coverLot).toBe(1);
  expect(caseWitness(covered)).toBeUndefined();

  const r = restore(covered)!;
  stepPayroll(r, yardLots[2], 0, 'KeyE');
  expect(r.yardAlarm).toBe(true);
  for (const s of [original, covered]) {
    stepPayroll(s, yardLots[0], 0, 'KeyE');
    stepPayroll(s, yardLots[0], 0, 'KeyE');
    expect(s.load).toBe('evidence');
    const route = newRoute(s);
    expect(!!route.millGuard).toBe(s === original);
    expect(route.witness).toBe(s === original ? 'Marcus’s witness' : undefined);
    expect(!!route.yardAlarm).toBe(s === original);
  }
});
