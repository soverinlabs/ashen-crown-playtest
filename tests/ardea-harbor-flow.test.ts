import { expect, it } from 'vitest';
import { harborArrival, harborDeparture } from '../src/frontier/flow/harbor-operation';
import { newHarbor, stepHarbor } from '../src/sim/harbor-operation';
import { intakeRail, newPayroll, stepPayroll, warehouseApproach } from '../src/sim/payroll';
import { merchantHandoff, newRoute, stepRoute } from '../src/sim/route-operation';
import { bell, gate, newSignal, stepSignal } from '../src/sim/south-hollow';

function arrive(entry: 'trade' | undefined, key: string, post = false) {
  const payroll = newPayroll(entry);
  if (!entry) payroll.informed = payroll.freed = payroll.completed = true;
  stepPayroll(payroll, warehouseApproach, 0, 'KeyE');
  stepPayroll(payroll, warehouseApproach, 0, key);
  if (key === 'KeyE') stepPayroll(payroll, entry ? intakeRail : payroll.clerk, 0, 'KeyE');
  const route = newRoute(payroll);
  Object.assign(route, { loaded: true, carrying: true, cargo: { ...merchantHandoff } });
  stepRoute(route, merchantHandoff, 0, 'KeyE');
  const signal = newSignal(route);
  stepSignal(signal, bell, 0, post ? 'KeyE' : 'KeyF');
  stepSignal(signal, gate, 2, post ? 'KeyF' : 'KeyE');
  return { signal, state: newHarbor(signal) };
}

it.each([
  ['trade', 'KeyQ', false, false, 'guard freed Marcus'],
  ['trade', 'KeyE', false, true, 'still in chains'],
  [undefined, 'KeyQ', false, false, 'merchants'],
  [undefined, 'KeyE', false, false, 'in hiding'],
  [undefined, 'KeyE', true, true, 'back in chains'],
] as const)('explains %s warehouse %s with public docket %s', (entry, key, post, captive, text) => {
  const { signal, state } = arrive(entry, key, post);
  expect(state.wasCaptive).toBe(captive);
  expect(harborArrival(signal, state)).toContain(text);
});

it('names the rescued column when Marcus was already free, and Marcus for amnesty', () => {
  const free = arrive('trade', 'KeyQ').state;
  const bound = arrive('trade', 'KeyE').state;
  for (const key of ['KeyE', 'KeyE', 'KeyF']) stepHarbor(free, 20, key);
  for (const key of ['KeyE', 'KeyF', 'KeyF']) stepHarbor(bound, 20, key);
  expect(free).toMatchObject({ phase: 'done', rescued: true, wasCaptive: false });
  expect(harborDeparture(free)).toContain('prisoners');
  expect(bound).toMatchObject({ phase: 'done', rescued: false, wasCaptive: true, captive: false });
  expect(harborDeparture(bound)).toContain('Marcus');
});
