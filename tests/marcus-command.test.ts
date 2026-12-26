import { Scene } from 'three/webgpu';
import { expect, it } from 'vitest';
import { harborOperation } from '../src/frontier/world/harbor-operation';
import type { FrontierContext } from '../src/frontier/types';
import { newPayroll } from '../src/sim/payroll';
import { newRoute } from '../src/sim/route-operation';
import { newSignal, meeting, stepSignal, bell, gate, rescueTravel } from '../src/sim/south-hollow';
import { restoreOperation } from '../src/frontier/flow/operation-save';
import { newEvidence, discoverEvidence } from '../src/sim/ardea-evidence';
import { newHarbor, stepHarbor, harborActions, marcusPost } from '../src/sim/harbor-operation';

function lead(decision: 'reveal' | 'conceal' = 'conceal', proof = true) {
  const evidence = newEvidence();
  discoverEvidence(evidence, 'kitchen', 417);
  discoverEvidence(evidence, 'case', 417);
  const state = {
    ...newPayroll(undefined, proof && decision === 'conceal' ? 8 : 0),
    evidence,
    freed: true,
    booked: true,
    load: 'passage' as const,
  };
  const route = newRoute(state);
  route.result = 'merchant';
  route.pass = 'river';
  const signal = newSignal(route);
  stepSignal(signal, meeting, 0, decision === 'reveal' ? 'KeyE' : 'KeyF');
  expect(evidence.decision).toBe(decision);
  stepSignal(signal, bell, 3, 'KeyF');
  stepSignal(signal, gate, rescueTravel, proof ? 'KeyG' : 'KeyE');
  expect(signal.outcome).toBe(proof ? 'both' : 'families');
  const harbor = newHarbor(signal);
  const start = {
    ...gate,
    hx: gate.x,
    hz: gate.z,
    facing: 0,
    horseHeading: 0,
    mounted: true,
    woods: {},
  };
  const checkpoint = { state, route, start, signal, harbor, started: true, takeOnArrival: false };
  return restoreOperation(JSON.parse(JSON.stringify(checkpoint)), start).harbor!;
}

it.each(['KeyE', 'KeyF'])('keeps the reunited brothers with the families through %s', (order) => {
  const h = lead('reveal');
  const scene = new Scene();
  const draw = harborOperation({ scene } as unknown as FrontierContext);
  draw(h, 0);
  expect(h.brothersTogether).toBe(true);
  for (const key of ['KeyE', order, 'KeyE']) {
    stepHarbor(h, 10, key);
    draw(h, h.phase === 'done' ? 0 : 3);
  }
  const passengers = [
    'HarborParent',
    'HarborChild',
    'HarborMarcus',
    'HarborTomas',
    'HarborVeyra',
  ].map((name) => scene.getObjectByName(name)!);
  let gap = Infinity;
  for (let i = 0; i < 200; i++) {
    draw(h, 1 / 30);
    for (const [i, person] of passengers.entries()) {
      expect(person.visible).toBe(true);
      for (const other of passengers.slice(i + 1))
        gap = Math.min(gap, person.position.distanceTo(other.position));
    }
  }
  expect(h.boarded).toBe(order === 'KeyF');
  for (const person of passengers.slice(0, 4)) expect(person.position.z < -98).toBe(h.boarded);
  expect(h.personal).toContain('Marcus and Tomas');
  expect(gap).toBeGreaterThan(0.65);
});

it('Marcus leads on the ground only while free and unaware of the substitution', () => {
  const h = lead();
  const other = lead('reveal');
  expect(other.marcus).toBeUndefined();
  const scene = new Scene();
  const draw = harborOperation({ scene } as unknown as FrontierContext);
  for (const state of [h, other]) stepHarbor(state, 10, 'KeyE');
  draw(h, 0);
  const man = scene.getObjectByName('HarborMarcus')!;
  const pos = man.position.clone();
  const group = { x: h.ally.x, z: h.ally.z };
  expect(harborActions(h).find((a) => a.key === 'KeyG')?.label).toContain('Marcus');
  expect(harborActions(other).some((a) => a.key === 'KeyG')).toBe(false);
  for (let i = 0; i < 120 && h.phase === 'counter'; i++) {
    stepHarbor(h, 1 / 30, i === 0 ? 'KeyG' : undefined);
    draw(h, 1 / 30);
    expect(man.position.distanceTo(pos)).toBeLessThan(0.105);
    expect(h.ally.x).toBeCloseTo(group.x);
    expect(h.ally.z).toBeCloseTo(group.z);
    if (h.marcus!.moving) expect(h.rescued).toBe(false);
    pos.copy(man.position);
  }
  expect(h.rescued).toBe(true);
  expect(h.secured).toBe('quay');
  expect(h.gold).toBe(0);
  expect(man.position.z).toBeCloseTo(-81, 1);
  stepHarbor(h, 0, 'KeyE');
  draw(h, 6);
  expect(h.personal).toContain('Marcus leads the prisoners inland');
  expect(h.sail).toBe(true);
  expect(man.position.x).toBeLessThan(-16);
  expect(scene.getObjectsByProperty('name', 'HarborMarcus')).toHaveLength(1);
});

it('an order recalled before contact returns Marcus without rescuing or spending', () => {
  const h = lead();
  stepHarbor(h, 10, 'KeyE');
  stepHarbor(h, 1.5, 'KeyG');
  expect(h.marcus!.moving).toBe(true);
  stepHarbor(h, 0.1, 'KeyF');
  expect(h.marcus!.moving).toBe(true);
  stepHarbor(h, 20);
  expect(h.marcus).toMatchObject({ ...marcusPost, moving: false });
  expect(h.rescued).toBe(false);
  expect(h.gold).toBe(0);
  stepHarbor(h, 0, 'KeyE');
  expect(h.personal).toContain('Marcus sails');
});

it('a stronger patrol arriving before Marcus costs the port', () => {
  const h = lead('conceal', false);
  stepHarbor(h, 0.85, 'KeyF');
  stepHarbor(h, 10, 'KeyE');
  expect(h.secured).toBe('quay');
  stepHarbor(h, 20, 'KeyG');
  expect(h.rescued).toBe(true);
  expect(h.secured).toBeNull();
});
