import { expect, test } from 'vitest';
import {
  intakeDesk,
  newPayroll,
  payrollObjective,
  shipmentFork,
  stepPayroll,
  warehouseLoad,
} from '../src/sim/payroll';
import { newRoute, stepRoute } from '../src/sim/route-operation';

for (const entry of ['records', 'trade'] as const) {
  test(entry + ' leaves intake with directions and carries the result past the yard', () => {
    const s = newPayroll(entry, 4, undefined, false, 'guard');
    expect(payrollObjective(s, { x: -215, z: -12 })[1]).toBe('Yard gate');
    expect(payrollObjective(s, { x: -214, z: -4 })[1]).toBe('Market road');
    expect(payrollObjective(s, shipmentFork)[1]).toBe('East fork');
    stepPayroll(s, intakeDesk, 0, 'KeyE');
    expect(s.caseOwner).toBe('player');
    expect(s.freed).toBe(false);
    expect(payrollObjective(s, intakeDesk)[0]).toContain('striped gate');
    const resumed = structuredClone(s);
    stepPayroll(resumed, warehouseLoad, 0, 'KeyQ');
    stepPayroll(resumed, warehouseLoad, 0, 'KeyE');
    expect(resumed.load).toBe('open');
    expect(resumed.gold).toBe(4);
    const choice = entry === 'trade' ? 'KeyQ' : 'KeyE';
    stepPayroll(resumed, warehouseLoad, 0, choice);
    stepPayroll(resumed, warehouseLoad, 0, choice);
    expect(resumed.freed).toBe(entry === 'trade');
    const route = newRoute(resumed);
    expect(route.gold).toBe(entry === 'trade' ? 2 : 4);
    expect(route.start).toBe(entry === 'trade' ? 'passage' : 'verified');
    stepRoute(route, warehouseLoad, 0.1);
    stepRoute(route, { x: -221, z: 16.4 }, 0.1);
    expect(route.convoy?.phase).toBe('hauling');
  });
}

test('the clerk offers the case at the marked rail on the second approach', () => {
  const s = newPayroll('trade', 4, undefined, false, 'guard');
  stepPayroll(s, { x: -222.957, z: 0.5 }, 0, 'KeyE');
  expect(s.caseOwner).toBe('intake');
  stepPayroll(s, { x: -222.957, z: -0.332 }, 0, 'KeyE');
  expect(s.caseOwner).toBe('player');
  expect(s.gold).toBe(4);
  expect(s.freed).toBe(false);
});
