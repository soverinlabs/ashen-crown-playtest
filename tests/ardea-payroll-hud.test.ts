import { expect, test } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import {
  frameTow,
  payrollCustody,
  payrollReceipt,
  recordsLead,
} from '../src/frontier/flow/payroll';
import {
  newPayroll,
  payrollObjective,
  stepPayroll,
  warehouseApproach,
  westCrossing,
} from '../src/sim/payroll';

const yard = { x: -254, z: 0 };

test('the arrow and payment prompt still agree after riding past Rook', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 0, 'KeyE');
  expect(payrollObjective(s, yard)[0]).toContain('Ride east to Rook');
  const foot = payrollObjective(s, { x: -253.74, z: 0.55 }, false, 'hitch');
  expect(foot[0]).toMatch(/Run east.*behind the pay wagon/);
  expect(foot[2]).toBe(s.rook);
  expect(payrollObjective(s, yard, false, 'foot')[0]).toContain('Run east');
  expect(payrollObjective(s, { x: -255.5, z: 3.3 }, false, 'hitch')[0]).not.toContain('behind');
  expect(payrollObjective(s, { x: -237.66, z: 0.36 })[0]).toContain('Pay Rook here');
  expect(payrollObjective(s, { x: -235, z: 0 })[0]).toContain('Ride west to Rook');
  expect(payrollReceipt(s.message, false).shipment).toBe('You stole 8 gold.');
  stepPayroll(s, westCrossing, 0, 'KeyE');
  expect(payrollObjective(s, westCrossing)[0]).toContain('Follow Rook');
});

test('army impound during the warehouse refusal changes custody without charging the rider', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 0, 'KeyE');
  stepPayroll(s, westCrossing, 5, 'KeyE');
  stepPayroll(s, s.prison, 8, 'KeyE');
  stepPayroll(s, westCrossing, 0, 'KeyE');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  expect(s.message).toContain('crew refuses Marcus passage');
  expect(payrollCustody(s)).toBe('16 on wagon');
  stepPayroll(s, warehouseApproach, 25);
  expect(payrollCustody(s)).toBe('Army holds 16');
  expect(s.gold).toBe(4);
  expect(s.message).toContain('crew refuses Marcus passage');
});

test('the Watch takes custody on delivery and a fresh run starts with all three purses', () => {
  const s = newPayroll();
  stepPayroll(s, yard, 0, 'KeyQ');
  for (let i = 1; i <= 14 * 60; i++) stepPayroll(s, { x: yard.x + i / 30, z: 0 }, 1 / 60);
  expect(payrollCustody(s)).toBe('Watch holds 24');
  expect(payrollCustody(newPayroll())).toBe('24 on wagon');
  expect(payrollObjective(s, { x: s.rook.x + 10, z: 0 })[0]).toContain('Ride west');
  expect(payrollObjective(s, s.rook)[0]).toContain('Hold Space');
});

test.each(['records', 'trade'] as const)('%s keeps the clerk focused on the prison list', (entry) => {
  const s = newPayroll(entry, 4, {
    sources: { kitchen: 417 },
    origin: null,
    decision: null,
    recipient: null,
  }, false, 'guard');
  const desk = { x: -227.4, z: -2.2 };
  expect(recordsLead(s, desk)).toBeUndefined();
  s.caseOwner = 'player';
  expect(recordsLead(s, desk)).toMatch(/red seal/);
});

test('a local lead keeps the secret until the slip is matched and leaves the yard objective intact', () => {
  const s = newPayroll(undefined, 4, {
    sources: { kitchen: 417 },
    origin: null,
    decision: null,
    recipient: null,
  });
  s.informed = true;
  const p = { x: -227.4, z: -2.2 };
  const before = payrollObjective(s, p);
  expect(recordsLead(s, yard)).toBeUndefined();
  expect(recordsLead(s, p)).toMatch(/red seal/);
  expect(recordsLead(s, p)).not.toMatch(/Mum|pilot|Helena|Tomas/);
  stepPayroll(s, p, 0, 'KeyG');
  expect(recordsLead(s, p)).toMatch(/pilot.*kitchen · 31 m W/);
  expect(payrollObjective(s, p)).toEqual(before);
  stepPayroll(s, { x: -258, z: 3 }, 0, 'KeyG');
  expect(recordsLead(s, p)).toBeUndefined();
});

test('matched case directs the player to the right crossing until the shipment is opened', () => {
  const s = newPayroll('expose', 4, {
    sources: { kitchen: 417, case: 417 },
    origin: 'case',
    decision: null,
    recipient: null,
  });
  s.informed = true;
  const desk = { x: -227.4, z: -3.35 };
  expect(recordsLead(s, desk)).toMatch(/grain crossing · 9 m SW/);
  expect(recordsLead(s, { x: -234, z: 2.8 }, false)).toMatch(/on her way/);
  s.load = 'open';
  expect(recordsLead(s, desk)).toBeUndefined();
});

test('Tomas and the mill crew stay in sight without reversing the mounted view', () => {
  for (const aspect of [16 / 9, 4 / 3]) {
    // Rider behind the striped awning, facing the road after the tactical order.
    const view = new PerspectiveCamera(42, aspect, 0.1, 1200);
    view.position.set(-248.118, 30.6, 22.745);
    view.quaternion.set(0.23136, 0.56964, 0.17119, -0.76986).normalize();
    view.updateMatrixWorld();
    const pose = view.matrixWorld.clone();
    const rider = new Vector3(-230.57, 15.5, 17.4);
    const crew = new Vector3(-232.75, 15.5, 18.03);
    const tomas = new Vector3(-228.35, 15.5, 20.55);
    const width = () => crew.clone().project(view).distanceTo(tomas.clone().project(view));
    const normal = width();
    for (const answer of [0, 0.1, 0.35, 0.75, 1, 0.5, 0]) {
      frameTow(view, 1, answer);
      view.updateMatrixWorld();
      expect(view.matrixWorld.equals(pose)).toBe(true);
      for (const actor of [crew, rider, tomas]) {
        const { x, y } = actor.clone().project(view);
        expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(0.8);
      }
      if (answer === 1) expect(width()).toBeGreaterThan(1.5 * normal);
      if (!answer) expect(width()).toBeCloseTo(normal, 5);
    }
  }
});
