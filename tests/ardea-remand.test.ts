import { Group, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import { expect, test, vi } from 'vitest';
import * as faces from '../src/frontier/world/faces';
import { payrollScene } from '../src/frontier/world/payroll';
import type { FrontierContext } from '../src/frontier/types';
import { seizure } from '../src/frontier/world/seizure';
import { district, intakeRoad } from '../src/sim/intake-road';
import {
  bookingTicks,
  intakeCase,
  marchTicks,
  newPayroll,
  payrollYard,
  startBooking,
  stepPayroll,
} from '../src/sim/payroll';

function court() {
  const scene = new Scene();
  const p = district(-214, -10);
  const position = new Vector3(p.x, 0, p.z);
  const day = {
    stage: 'lead',
    began: 0,
    resolved: 50,
    leadSource: 'guard',
    turn: { travel: 1.2, across: 0.8, yaw: 0.45 },
    street: { free: false, flour: false, cageX: -252 },
  };
  const arrival = (intakeRoad(Infinity).rolled - day.street.cageX) / 1.76;
  const sim = { year: { tick: Math.floor(arrival), household: { day } }, alpha: arrival % 1 };
  const ctx = {
    scene,
    sim,
    camera: new PerspectiveCamera(),
    terrain: { heightAt: () => 0 },
    commander: { position, mounted: false },
  } as unknown as FrontierContext;
  const cast = seizure(ctx);
  cast.draw(45);
  const named = (name: string) => scene.getObjectByName(name)!;
  const workers = [0, 1, 2].map((i) => named('IntakeWorker' + i));
  return {
    cast,
    ctx,
    sim,
    arrival,
    named,
    workers,
    marcus: named('Marcus'),
    gate: named('RemandGrille'),
  };
}

test.each(['records', 'trade'] as const)(
  'remand search and holding are driven by the saved %s clock',
  (entry) => {
    const s = court();
    const payroll = newPayroll(entry, 4);
    startBooking(payroll, 0);
    const booking = payroll.booking!;
    s.cast.retire(undefined, entry === 'trade');
    const key = s.named('ConfiscatedPayKey');
    const front = district(-214, -15.58).z;
    for (let n = 0; n <= 3; n++) {
      booking.ticks = (n * bookingTicks) / 4;
      s.cast.crossing(0, payroll);
      expect(s.workers.filter((w) => w.visible && w.position.z < front)).toHaveLength(n);
      expect(s.marcus.visible).toBe(entry !== 'trade');
      expect(key.visible).toBe(false);
    }
    booking.ticks = bookingTicks;
    const last = s.marcus.position.clone();
    const guards = [s.named('PrisonEscort0'), s.named('PrisonEscort1')];
    let min = 99;
    for (let i = 0; i <= marchTicks; i += 2) {
      booking.postTicks = i;
      s.cast.crossing(1 / 30, payroll);
      const position = s.marcus.position;
      for (const body of [...guards, ...s.workers]) {
        if (body.visible) min = Math.min(min, body.position.distanceTo(position));
      }
      expect(s.marcus.visible).toBe(true);
      expect(last.distanceTo(position)).toBeLessThan(0.075);
      last.copy(position);
      if (Math.abs(position.z - front) < 0.26) expect(s.gate.position.x).toBeLessThan(-1);
    }
    expect(min).toBeGreaterThan(0.61);
    expect(key.visible).toBe(true);
    expect(s.marcus.position.z).toBeLessThan(front);
    expect(s.gate.position.x).toBeCloseTo(0);
    const resumed = court();
    resumed.cast.retire(undefined, entry === 'trade');
    resumed.cast.crossing(0, payroll);
    expect(resumed.marcus.position.distanceTo(last)).toBeLessThan(0.001);
  },
);

test.each([0, 210, marchTicks])('trade returns the animated head on lockup at tick %i', (postTicks) => {
  const head = new Group();
  head.name = 'MarcusPortrait';
  head.position.y = 1.48;
  const cast = vi.spyOn(faces, 'streetFaces').mockReturnValue({ marcus: head });
  try {
    const s = court();
    const payroll = newPayroll('trade', 4, undefined, false, 'guard');
    startBooking(payroll, 0);
    s.cast.retire(undefined, true);
    payrollScene(s.ctx, 'trade');
    expect(s.marcus.getObjectByName(head.name)).toBeUndefined();
    payroll.booking!.ticks = bookingTicks;
    payroll.booking!.postTicks = postTicks;
    s.cast.crossing(0, payroll);
    expect(s.marcus.visible).toBe(true);
    expect(s.marcus.getObjectByName(head.name)).toBe(head);
    expect(head.getObjectByName('StreetHeadwear')).toBeDefined();
  } finally {
    cast.mockRestore();
  }
});

test('the same transfer closes without starting a trade or records mission', () => {
  const s = court();
  const time = s.arrival + bookingTicks / 60 + 8;
  s.sim.year.tick = Math.floor(time);
  s.sim.alpha = time % 1;
  s.cast.draw(45);
  const front = district(-214, -15.58).z;
  expect(s.marcus.position.z).toBeLessThan(front);
  expect(s.workers.every((w) => w.position.z < front)).toBe(true);
});

test('a release mid-stride lets the rest of the line clear the grille, even on Continue', () => {
  const s = court();
  const deal = newPayroll('trade', 4, undefined, false, 'guard');
  startBooking(deal, 0);
  s.cast.retire(undefined, true);
  const guard = deal.booking!.guard;
  const { warehouseLoad } = payrollYard(deal);
  stepPayroll(deal, intakeCase(deal), 0, 'KeyE');
  stepPayroll(deal, warehouseLoad, 0, 'KeyQ');
  stepPayroll(deal, warehouseLoad, 0, 'KeyE');
  stepPayroll(deal, warehouseLoad, 0, 'KeyQ');
  s.cast.crossing(47, deal);
  stepPayroll(deal, guard, 47);
  s.cast.crossing(0, deal);
  expect(s.gate.position.x).toBeLessThan(-1);
  const previous = s.workers[1].position.clone();
  stepPayroll(deal, guard, 0, 'KeyE');
  expect(deal.freed).toBe(true);
  for (let i = 0; i < 120; i++) {
    s.cast.crossing(1 / 30, deal);
    stepPayroll(deal, guard, 1 / 30);
    expect(s.workers[1].position.distanceTo(previous)).toBeLessThan(0.06);
    previous.copy(s.workers[1].position);
    if (i === 35) {
      const resume = court();
      resume.cast.retire(s.cast.streetElapsed(), true);
      resume.cast.crossing(0, structuredClone(deal));
      expect(resume.workers[1].position.distanceTo(previous)).toBeLessThan(0.001);
    }
  }
  expect(s.gate.position.x).toBeCloseTo(0);
  s.cast.crossing(60, deal);
  expect(s.workers.every((w) => w.position.z < district(-214, -15.58).z)).toBe(true);
  expect(s.named('ConfiscatedPayKey').visible).toBe(false);
  expect(s.marcus.visible).toBe(false);
});

test('the transfer seal clears Veyra on the two recorded close approaches', () => {
  for (const [x, z] of [[-191.733, -147.67], [-191.489, -147.735]]) {
    const { cast } = court();
    const anchor = new Vector3();
    cast.offerSlip({ x, z }, 0, anchor);
    expect(Math.hypot(anchor.x - x, anchor.z - z)).toBeGreaterThan(0.32);
    const camera = new PerspectiveCamera(50, 1.6, 0.1, 100);
    camera.position.set(-191.65, 2.65, -145.05);
    camera.lookAt(-190.25, 1.12, -147.9);
    camera.updateMatrixWorld();
    const reader = new Vector3(x, 1.1, z).project(camera);
    anchor.project(camera);
    expect(Math.abs(reader.x - anchor.x)).toBeGreaterThan(0.12);
    expect(Math.abs(anchor.x)).toBeLessThan(0.9);
  }
});
