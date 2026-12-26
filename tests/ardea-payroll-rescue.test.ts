import { expect, test } from 'vitest';
import { Scene, Vector3 } from 'three/webgpu';
import { newPayroll, payOffice, stepPayroll, westCrossing } from '../src/sim/payroll';
import { payrollScene } from '../src/frontier/world/payroll';
import type { FrontierContext } from '../src/frontier/types';

function setup() {
  const scene = new Scene();
  const position = new Vector3(-254, 0, 0);
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const run = newPayroll();
  draw(run, 0);
  const step = (action?: string, held = false) => {
    stepPayroll(run, position, 1 / 60, action, held);
    draw(run, 1 / 60);
  };
  const get = (name: string) => scene.getObjectByName(name)!;
  return { draw, run, step, get, position };
}

test('Rook signals before the stop, holds the jailer back and clears Marcus’s turn', () => {
  const { draw, run, step, get, position } = setup();
  const rook = get('Rook'),
    jailer = get('PrisonGuard'),
    marcus = get('Marcus');
  const palm = () => get('RookSignal').localToWorld(new Vector3(0, -0.625, 0.084));
  const shield = () => get('RookShield').getWorldPosition(new Vector3());
  const low = shield().y;
  step('KeyE');
  position.set(run.rook.x, 0, run.rook.z - 1);
  step('KeyE');
  expect(run.favor).toBe('prison');
  const point = rook.position.clone();
  for (let i = 0; i < 360 && !run.inspecting; i++) step();
  expect(run.inspecting).toBe(true);
  expect(rook.position.distanceTo(point)).toBeGreaterThan(3);
  expect(palm().y).toBeGreaterThan(1.82);
  const stop = jailer.position.clone();
  const wagon = get('PrisonCart').position.clone();
  for (let i = 0; i < 60; i++) step();
  expect(jailer.position.equals(stop)).toBe(true);
  expect(get('PrisonCart').position.equals(wagon)).toBe(true);
  expect(rook.position.z).toBeLessThan(point.z - 0.9);
  expect(shield().y).toBeGreaterThan(low + 0.2);
  expect(shield().x).toBeGreaterThan(rook.position.x);
  expect(shield().x).toBeLessThan(jailer.position.x);
  const paused = shield();
  draw(run, 0);
  expect(shield().distanceTo(paused)).toBeLessThan(1e-6);
  position.set(run.prison.x - 1, 0, run.prison.z + 1.2);
  const start = marcus.position.clone();
  step('KeyE');
  expect(run.freed).toBe(true);
  for (let i = 1; i < 36; i++) step();
  expect(marcus.position.equals(start)).toBe(true);
  expect(marcus.rotation.y).toBeLessThan(1);
  let wave = 0;
  for (let i = 0; i < 480; i++) {
    step();
    expect(marcus.position.distanceTo(rook.position)).toBeGreaterThan(0.8);
    if (Math.abs(marcus.position.x - westCrossing.x) < 0.25)
      wave = Math.max(wave, get('MarcusLeftForearm').localToWorld(new Vector3(0, -0.319, 0.084)).y);
  }
  expect(wave).toBeGreaterThan(1.78);
  expect(marcus.position.x).toBeCloseTo(westCrossing.x);
  draw(newPayroll(), 0);
  expect(shield().y).toBeCloseTo(low);
  expect(get('RookSignal').rotation.z).toBe(0);
});

test('the clerk clears the jailer and Rook during a late order at the lock', () => {
  const { run, step, get, position } = setup();
  const clerk = get('PayClerk');
  const guard = get('PrisonGuard');
  const rook = get('Rook');
  step('KeyE');
  for (let i = 0; i < 390; i++) step();
  position.set(run.rook.x, 0, run.rook.z + 1);
  step('KeyE');
  expect(run.favor).toBe('prison');
  for (let i = 0; i < 480 && !run.inspecting; i++) step();
  expect(run.inspecting).toBe(true);
  position.set(run.prison.x - 1, 0, run.prison.z + 1.2);
  for (let i = 0; i < 360 && clerk.position.x < guard.position.x - 0.4; i++) step();
  expect(Math.abs(clerk.position.x - guard.position.x)).toBeLessThan(0.45);
  step('KeyE');
  expect(run.freed).toBe(true);
  for (let i = 0; i < 60; i++) {
    step();
    expect(clerk.position.distanceTo(guard.position)).toBeGreaterThan(1);
    expect(clerk.position.distanceTo(rook.position)).toBeGreaterThan(1);
  }
});

test('the case stays in a hand as Tomas intercepts the clerk and the escort catches him', () => {
  const { run, step, get, draw } = setup();
  const orders = get('SignedOrders');
  const palm = (name: string) => get(name).localToWorld(new Vector3(0, -0.319, 0.084));
  step('Digit2');
  let shared = 0;
  for (let i = 0; i < 300 && !run.captured; i++) {
    step();
    const clerk = orders.worldToLocal(palm('ClerkCaseArm'));
    const tomas = orders.worldToLocal(palm('TomasRightForearm'));
    const owner = run.caseOwner === 'clerk' ? clerk : tomas;
    const side = run.caseOwner === 'clerk' ? 1 : -1;
    // The wrists slide from centre to opposite ends of the handle. Measure
    // each contact in the rotating handle frame, including the approach.
    const anchor = new Vector3(0, 0, side * Math.min(0.046, Math.max(0, side * owner.z)));
    expect(owner.distanceTo(anchor)).toBeLessThan(0.005);
    if (
      clerk.distanceTo(new Vector3(0, 0, 0.046)) < 0.005 &&
      tomas.distanceTo(new Vector3(0, 0, -0.046)) < 0.005
    )
      shared++;
    if (shared === 1) {
      const held = orders.position.clone();
      draw(run, 0);
      expect(orders.position.distanceTo(held)).toBeLessThan(1e-6);
    }
  }
  expect(shared).toBeGreaterThanOrEqual(3);
  expect(run.captured).toBe(true);
  expect(run.caseOwner).toBe('tomas');
  for (let i = 0; i < 30; i++) step();
  const binding = get('TomasBinding');
  expect(binding.visible).toBe(true);
  const held = binding.position.clone();
  draw(run, 0);
  expect(binding.position.distanceTo(held)).toBeLessThan(1e-6);
  for (let i = 0; i < 2; i++) {
    const arm = get(i ? 'TomasLeftForearm' : 'TomasRightForearm');
    const wrist = arm.localToWorld(new Vector3(0, -0.22, 0.072));
    expect(binding.localToWorld(new Vector3(0, 0, i)).distanceTo(wrist)).toBeLessThan(0.001);
  }
});

test('Rook blocks the escort and releases Tomas only after a complete pull', () => {
  const { run, position, step, get } = setup();
  step('Digit2');
  step('KeyE');
  for (let i = 0; i < 300 && !run.captured; i++) step();
  expect(run.captured).toBe(true);
  position.set(run.rook.x, 0, run.rook.z + 1);
  step('KeyQ');
  step('Digit1');
  expect(run.favor).toBe('tomas');
  for (let i = 0; i < 420 && !run.covered; i++) step();
  expect(run.covered).toBe(true);
  for (let i = 0; i < 32; i++) step();
  const rook = get('Rook');
  const opponent = get('PayEscort').position.clone().sub(rook.position).normalize();
  expect(rook.getWorldDirection(new Vector3()).dot(opponent)).toBeGreaterThan(0.9);
  const shield = get('RookShield').getWorldPosition(new Vector3()).sub(rook.position);
  expect(shield.dot(opponent)).toBeGreaterThan(0.4);
  expect(run.counted).toBe(false);
  position.set(run.tomas.x, 0, run.tomas.z + 1);
  step('KeyE', true);
  expect(run.untieBy).toBe('rook');
  for (let i = 1; i < 41; i++) step(undefined, true);
  expect(run.captured).toBe(true);
  expect(run.untieTicks).toBe(41);
  expect(Math.hypot(run.rook.x - run.tomas.x, run.rook.z - run.tomas.z)).toBeCloseTo(0.93);
  step();
  expect(run.untieTicks).toBeUndefined();
  expect(run.captured).toBe(true);
  expect(run.caseOwner).toBe('tomas');
  step('KeyE', true);
  for (let i = 1; i < 54; i++) step(undefined, true);
  expect(run.captured).toBe(true);
  expect(run.untieTicks).toBe(54);
  step(undefined, true);
  expect(run.untieBy).toBeUndefined();
  expect(run.favor).toBe('tomas');
  expect(run.captured).toBe(false);
  expect(run.caseOwner).toBe('tomas');
  for (let i = 0; i < 19; i++) step();
  expect(get('TomasBinding').visible).toBe(false);
  const register = get('TomasRegister');
  const orders = get('SignedOrders');
  const resting = orders.position.y;
  expect(register.visible).toBe(false);
  step('KeyE');
  expect(run.readCase).toBe(true);
  for (let i = 0; i < 30; i++) step();
  expect(register.visible).toBe(true);
  expect(orders.position.y).toBeGreaterThan(resting + 0.35);
  const palm = get('TomasRightForearm').localToWorld(new Vector3(0, -0.319, 0.084));
  expect(palm.distanceTo(orders.position)).toBeLessThan(0.005);
  for (let i = 0; i < 80; i++) step();
  expect(register.visible).toBe(false);
  expect(run.caseOwner).toBe('tomas');
});

test('delivering the payroll at the office cannot throw a purse across town', () => {
  const { run, position, step, get } = setup();
  step('KeyQ');
  expect(run.driving).toBe(true);
  for (let i = 0; i < 500 && !run.delivered; i++) {
    position.set(Math.min(run.wagon.x + 1, payOffice.x), 0, payOffice.z);
    step();
  }
  expect(run.delivered).toBe(true);
  expect(run.watchGold).toBe(24);
  expect(get('RookPayment').visible).toBe(false);
});
