import { expect, test } from 'vitest';
import { discoverEvidence, newEvidence } from '../src/sim/ardea-evidence';
import { newPayroll } from '../src/sim/payroll';
import { newRoute } from '../src/sim/route-operation';
import {
  bell,
  gate,
  meeting,
  newSignal,
  signalActions,
  signalObjective,
  stepSignal,
} from '../src/sim/south-hollow';
import { newHarbor } from '../src/sim/harbor-operation';

function crossing() {
  const evidence = newEvidence();
  discoverEvidence(evidence, 'kitchen', 417);
  const state = Object.assign(newPayroll(), {
    freed: true,
    booked: true,
    forkClaim: true,
    evidence,
  });
  const route = newRoute(state);
  route.result = 'army';
  route.pass = 'army';
  route.gold = 0;
  return newSignal(route);
}
test('417 stays private until a second source and direct contact. The bell remains reachable without stopping.', () => {
  const s = crossing();
  expect(signalActions(s, meeting)).toEqual([]);
  discoverEvidence(s.route.evidence!, 'case', 417);
  expect(signalActions(s, meeting)).toHaveLength(2);
  stepSignal(s, bell, 0, 'KeyF');
  expect(s.route.evidence?.decision).toBeNull();
  expect(signalActions(s, gate).some((a) => a.key === 'KeyH')).toBe(true);
});
test('the brothers can open the gate or Marcus can lead a rescue at port. The alarm defeats the first plan.', () => {
  const s = crossing();
  discoverEvidence(s.route.evidence!, 'case', 417);
  const keep = structuredClone(s);
  stepSignal(s, meeting, 0, 'KeyE');
  stepSignal(keep, meeting, 0, 'KeyF');
  expect(keep.route.evidence?.recipient).toBeNull();
  expect(s.route.evidence?.recipient).toBe('marcus');
  expect(s.alarm).toBeNull();
  expect(signalActions(s, meeting)).toEqual([]);
  const alarm = structuredClone(s);
  stepSignal(alarm, bell, 0, 'KeyE');
  expect(signalActions(alarm, gate).some((a) => a.key === 'KeyG')).toBe(false);
  for (const run of [s, keep]) stepSignal(run, bell, 0, 'KeyF');
  expect(signalActions(keep, gate).some((a) => a.key === 'KeyG')).toBe(false);
  stepSignal(keep, gate, 1.5, 'KeyE');
  expect(signalActions(s, gate).some((a) => a.key === 'KeyG')).toBe(false);
  stepSignal(s, gate, 13);
  stepSignal(s, gate, 1.5, 'KeyG');
  expect(s.outcome).toBe('both');
  expect(s.route.gold).toBe(0);
  expect(s.message).toContain('Tomas');
  expect(newHarbor(s).marcus).toBeUndefined();
  expect(newHarbor(keep).marcus).toBeDefined();
});

test('Marcus waits outside the barrier and Tomas crosses only after the winch opens it', async () => {
  const { Scene, Vector3 } = await import('three/webgpu');
  const { familyRoad } = await import('../src/frontier/world/family-road');
  const scene = new Scene();
  const draw = familyRoad({
    scene,
    commander: { position: new Vector3() },
    terrain: { heightAt: () => 0 },
  } as unknown as import('../src/frontier/types').FrontierContext);
  const s = crossing();
  discoverEvidence(s.route.evidence!, 'case', 417);
  stepSignal(s, meeting, 0, 'KeyE');
  stepSignal(s, bell, 0, 'KeyF');
  stepSignal(s, gate, 13);
  draw(s, 0);
  const marcus = scene.getObjectByName('CrossroadsMarcus')!;
  const tomas = scene.getObjectByName('HollowTomas')!;
  expect(marcus.position.z).toBeLessThan(74);
  expect(tomas.position.z).toBeGreaterThan(74);
  const abandon = structuredClone(s);
  stepSignal(abandon, gate, 1.5, 'KeyE');
  stepSignal(abandon, gate, 3);
  draw(abandon, 0);
  expect(tomas.position.z).toBeGreaterThan(80);
  expect(abandon.message).toContain('patrol took Tomas');
  expect(newHarbor(abandon).brothersTogether).toBeUndefined();
  stepSignal(s, gate, 1.5, 'KeyG');
  stepSignal(s, gate, 3);
  draw(s, 0);
  expect(tomas.position.z).toBeLessThan(74);
  const { harborArrival } = await import('../src/frontier/flow/harbor-operation');
  expect(harborArrival(s, newHarbor(s))).toContain('Marcus and Tomas');
});

test('the marker at Sabina points past the cart before it sends a rider to the east road', () => {
  const s = crossing();
  expect(s.route.shipment).toBeDefined();
  const [, label, exit] = signalObjective(s, { x: -191.79, z: -2.84 });
  expect(label).toBe('Pass south of the cart');
  expect(signalObjective(s, exit)[1]).toBe('East road');
});
