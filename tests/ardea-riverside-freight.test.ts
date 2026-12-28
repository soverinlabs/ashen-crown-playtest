import { expect, test } from 'vitest';
import { district } from '../src/sim/intake-road';
import { newPayroll, payrollYard, startBooking, stepPayroll, intakeCase } from '../src/sim/payroll';
import { cartStart, newRoute, routeObjective, stepRoute } from '../src/sim/route-operation';

test('The same Riverside load leaves the depot along the causeway after a personal release', () => {
  const state = newPayroll('trade', 4, undefined, false, 'guard');
  startBooking(state, 20);
  const { warehouseLoad, warehouseApproach } = payrollYard(state);
  stepPayroll(state, intakeCase(state), 0, 'KeyE');
  for (const key of ['KeyQ', 'KeyE', 'KeyQ']) stepPayroll(state, warehouseLoad, 0, key);
  stepPayroll(state, state.booking!.guard, 0, 'KeyE');
  const s = newRoute(state);
  expect(s.cargo).toEqual(district(cartStart.x, cartStart.z));
  expect(routeObjective(s, state.booking!.guard)[2]!.z).toBeLessThan(-100);
  stepRoute(s, warehouseApproach, 5, 'KeyE');
  expect(s.carrying).toBe(true);
  const p = { ...warehouseApproach };
  for (const [x, z] of [[-190, p.z], [-190, 0], [-221.1, 0], [-221.1, 12]]) {
    const dx = x - p.x, dz = z - p.z;
    const n = Math.ceil(Math.hypot(dx, dz) * 20);
    for (let i = 0; i < n; i++) {
      p.x += dx / n;
      p.z += dz / n;
      stepRoute(s, p, 1 / 60);
    }
    expect(Math.hypot(s.cargo.x - x, s.cargo.z - z)).toBeLessThan(3.3);
  }
  expect(s.branch).toBe('mill');
});
