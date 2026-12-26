import { expect, test } from 'vitest';
import { payrollReceipt, proofTerms } from '../src/frontier/flow/payroll';
import {
  discoverEvidence,
  hasFamilyProof,
  newEvidence,
  serviceNumber,
} from '../src/sim/ardea-evidence';
import {
  canReadCase,
  focusedPayrollActions,
  intakeCase,
  intakeRail,
  newPayroll,
  payrollObjective,
  payrollOutcome,
  stepPayroll,
  warehouseApproach,
  warehouseLoad,
} from '../src/sim/payroll';
import { newRoute, stepRoute, watchFork } from '../src/sim/route-operation';
import { bell, gate, newSignal, signalActions, stepSignal } from '../src/sim/south-hollow';

function kitchenCopy() {
  const evidence = newEvidence();
  discoverEvidence(evidence, 'kitchen', serviceNumber);
  return evidence;
}

function expectMatch(message: string) {
  expect(message.match(/417/g)).toHaveLength(1);
  expect(message).toContain('Helena sent Tomas to serve in your place.');
}

test('taking the case after the docket shows the family match and the shipment result together', () => {
  const s = newPayroll(undefined, 4, kitchenCopy());
  const behind = { x: s.prison.x - 1, z: 0 };
  stepPayroll(s, behind, 0, 'KeyE');
  stepPayroll(s, behind, 8, undefined, true);
  stepPayroll(s, { x: -238, z: 0 }, 0, 'KeyE');
  expect(s.informed).toBe(true);
  stepPayroll(s, warehouseApproach, 24, 'KeyE');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  expect(payrollOutcome(s)).toBeUndefined();
  stepPayroll(s, intakeRail, 0, 'KeyE');
  const route = newRoute(s);
  expectMatch(route.message);
  expect(route.message).toContain('Marcus stays in hiding');
  expect(route.message).toContain('Watch');
  const receipt = payrollReceipt(route.message, true);
  expectMatch(receipt.family);
  expect(receipt.shipment).toBe(
    'The loading number matches the signed manifest. Marcus stays in hiding. The Watch can seize these weapons.',
  );
  const next = 'Lead the cart.';
  expect(payrollReceipt(next, true)).toEqual({ family: receipt.family, shipment: next });
  expect(payrollReceipt(next, false)).toEqual({ family: '', shipment: next });
});

test.each([true, false])(
  'records proves the cargo with optional service-number investigation = %s',
  (read) => {
    const s = newPayroll('records', 8, kitchenCopy());
    stepPayroll(s, intakeCase(s), 0, 'KeyE');
    expect(hasFamilyProof(s.evidence!)).toBe(false);
    expect(s.message).not.toMatch(/Helena|Tomas|417/);
    expect(focusedPayrollActions(s, intakeCase(s)).map((a) => a.key)).toEqual(['KeyQ']);
    stepPayroll(s, { x: intakeCase(s).x - 3, z: intakeCase(s).z }, 0, 'KeyQ');
    expect(hasFamilyProof(s.evidence!)).toBe(false);
    if (read) {
      stepPayroll(s, intakeCase(s), 0, 'KeyQ');
      expectMatch(s.message);
      expect(focusedPayrollActions(s, intakeCase(s))).toHaveLength(0);
    }
    expect(s.message).toContain(
      'Marcus is listed as cargo. Match the number on the weapons crate.',
    );
    stepPayroll(s, warehouseLoad, 0, 'KeyE');
    stepPayroll(s, warehouseLoad, 0, 'KeyE');
    expect(hasFamilyProof(newRoute(s).evidence!)).toBe(read);
    expect(newRoute(s).message).toBe(
      'The prison list matches the crate. The Watch will accept this proof.',
    );
  },
);

test.each(['escort', 'mill', 'watch', 'barricade', 'trade'] as const)(
  '%s retains the matched case and prisoner proof at shipment handoff',
  (entry) => {
    const s = newPayroll(entry, 8, kitchenCopy());
    stepPayroll(s, warehouseLoad, 0, 'KeyE');
    stepPayroll(s, warehouseLoad, 0, 'KeyE');
    stepPayroll(s, intakeCase(s), 0, 'KeyE');
    const route = newRoute(s);
    expectMatch(route.message);
    expect(route.message).toContain(
      'The army counted prisoners as weapons. The Watch will accept this proof.',
    );
  },
);

test('a witness identifies cargo without a family match', () => {
  const s = newPayroll('expose', 8, kitchenCopy());
  stepPayroll(s, warehouseLoad, 0, 'KeyE');
  stepPayroll(s, warehouseLoad, 0, 'KeyE');
  const route = newRoute(s);
  expect(hasFamilyProof(route.evidence!)).toBe(false);
  expect(route.message).toBe('The witness confirms it. The army counted prisoners as weapons.');
});

test.each([true, false])('witness proves cargo with optional 417 visit = %s', (visit) => {
  const s = newPayroll('expose', 4, kitchenCopy());
  expect(s.goal).toContain('check 417 at intake first');
  expect(payrollObjective(s)[0]).toBe(s.goal);
  expect(canReadCase(s)).toBe(true);
  stepPayroll(s, { x: intakeRail.x - 3, z: intakeRail.z }, 0, 'KeyE');
  expect(hasFamilyProof(s.evidence!)).toBe(false);
  expect(focusedPayrollActions(s, intakeRail).map((a) => a.label)).toEqual([
    'Check Mum’s 417 with the clerk',
  ]);
  if (visit) {
    stepPayroll(s, intakeRail, 0, 'KeyE');
    expectMatch(s.message);
    expect(focusedPayrollActions(s, intakeRail)).toHaveLength(0);
  }
  expect(payrollObjective(s, warehouseApproach)[0].includes('ends your chance')).toBe(!visit);
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  expect(canReadCase(s)).toBe(false);
  expect(focusedPayrollActions(s, intakeRail)).toHaveLength(0);
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  expect(payrollOutcome(s)).toBe('verified');
  stepPayroll(s, intakeRail, 0, 'KeyE');
  const route = newRoute(s);
  expect(hasFamilyProof(route.evidence!)).toBe(visit);
  Object.assign(route, { loaded: true, carrying: true, cargo: { ...watchFork } });
  stepRoute(route, watchFork, 0, 'KeyE');
  expect(route.gold).toBe(12);
  const signal = newSignal(route);
  stepSignal(signal, bell, 0, 'KeyF');
  expect(signalActions(signal, gate).some((a) => a.key === 'KeyH')).toBe(visit);
});

test('no intake detour when the kitchen number is unknown or already matched', () => {
  const matched = kitchenCopy();
  discoverEvidence(matched, 'slip', serviceNumber);
  for (const evidence of [newEvidence(), matched]) {
    const s = newPayroll('expose', 4, evidence);
    expect(focusedPayrollActions(s, intakeRail)).toHaveLength(0);
    expect(payrollObjective(s)[0]).not.toContain('417');
  }
});

test('the crate distinguishes a live witness from a recoverable and a confiscated case', () => {
  const s = newPayroll();
  s.caseOwner = 'tomas';
  s.readCase = true;
  expect(proofTerms(s)).toContain('Tomas can sign');
  s.captured = true;
  expect(proofTerms(s)).toContain('Free Tomas');
  s.booked = true;
  s.caseOwner = 'intake';
  expect(proofTerms(s)).toContain('intake');
  s.caseOwner = 'player';
  expect(proofTerms(s)).toContain('Verify the shipment here');
  expect(proofTerms(s)).not.toContain('intake');
  expect(proofTerms(newPayroll('expose'))).toContain('Marcus’s witness');
});
