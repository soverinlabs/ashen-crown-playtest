import { expect, test } from 'vitest';
import { Scene, Vector3 } from 'three/webgpu';
import { intakeRail, newPayroll } from '../src/sim/payroll';
import { payrollScene } from '../src/frontier/world/payroll';
import type { FrontierContext } from '../src/frontier/types';

function approach(angle: number) {
  const scene = new Scene(),
    position = new Vector3(-230, 0, 0);
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const s = newPayroll();
  s.job = 'case';
  const x = -224,
    z = -3;
  s.clerk = { x, z };
  s.tomas = { x: x - 1.095 * Math.cos(angle), z: z - 1.095 * Math.sin(angle) };
  const frame = (dt = 1 / 60) => draw(s, dt);
  for (let i = 0; i < 10; i++) frame();
  const get = (n: string) => scene.getObjectByName(n)!;
  const box = get('SignedOrders');
  const palm = (n: string) => box.worldToLocal(get(n).localToWorld(new Vector3(0, -0.319, 0.084)));
  return { s, frame, box, palm, runner: get('Tomas') };
}

test.each([-0.6, 0, 0.6])(
  'the moving case has two distinct grips at contact from %f radians',
  (angle) => {
    const { s, frame, box, palm } = approach(angle);
    const initial = box.position.clone();
    const grips = () => {
      const t = palm('TomasRightForearm'),
        c = palm('ClerkCaseArm');
      expect(t.distanceTo(new Vector3(0, 0, -0.046))).toBeLessThan(0.005);
      expect(c.distanceTo(new Vector3(0, 0, 0.046))).toBeLessThan(0.005);
    };
    grips();
    frame(0);
    grips();
    s.caseOwner = 'tomas';
    s.job = 'return';
    frame();
    grips();
    expect(initial.distanceTo(box.position)).toBeLessThan(0.03);
    for (let i = 0; i < 38; i++) {
      s.tomas.x -= 0.04;
      frame();
      expect(palm('TomasRightForearm').length()).toBeLessThan(0.05);
    }
    expect(palm('TomasRightForearm').length()).toBeLessThan(0.005);
  },
);

test('calling off the grab leaves the box in the clerk’s hand as both arms release', () => {
  const { s, frame, box, palm } = approach(0.4);
  const initial = box.position.clone();
  s.job = 'cover';
  frame();
  expect(initial.distanceTo(box.position)).toBeLessThan(0.12);
  expect(palm('ClerkCaseArm').length()).toBeLessThan(0.05);
  for (let i = 0; i < 21; i++) {
    s.tomas.x -= 0.04;
    frame();
    expect(palm('ClerkCaseArm').length()).toBeLessThan(0.05);
  }
  expect(palm('TomasRightForearm').length()).toBeGreaterThan(0.6);
  expect(s.caseOwner).toBe('clerk');
});

test('a seized case reaches the intake rail and stays filed through redraw', () => {
  const { s, frame, box } = approach(-0.3);
  s.caseOwner = 'tomas';
  s.job = 'return';
  frame();
  s.captured = true;
  s.caseOwner = 'intake';
  s.prison.x = -222;
  frame();
  for (let i = 0; i < 18; i++) frame();
  expect(box.position.x).toBeCloseTo(intakeRail.x);
  expect(box.position.z).toBeCloseTo(intakeRail.z);
  const filed = box.position.clone();
  s.clerk.x -= 0.5;
  frame();
  expect(box.position.equals(filed)).toBe(true);
  expect(box.visible).toBe(true);
});

test('the carrier pivots without snapping back on a repeated position', () => {
  const { s, frame, runner, palm } = approach(0);
  s.caseOwner = 'tomas';
  s.job = 'return';
  const dt = 1 / 60;
  for (let i = 0; i < 24; i++) {
    const repeated = i === 4 || i === 10;
    const yaw = runner.rotation.y;
    if (!repeated) s.tomas.x -= 0.052;
    frame(dt);
    const change = runner.rotation.y - yaw;
    const angle = Math.abs(Math.atan2(Math.sin(change), Math.cos(change)));
    expect(angle).toBeLessThan((repeated ? 0 : 9 * dt) + 1e-6);
    expect(palm('TomasRightForearm').length()).toBeLessThan(0.05);
  }
  expect(Math.sin(runner.rotation.y)).toBeLessThan(-0.95);
});
