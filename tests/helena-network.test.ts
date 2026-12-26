import { expect, it } from 'vitest';
import { Scene } from 'three/webgpu';
import { harborOperation } from '../src/frontier/world/harbor-operation';
import type { FrontierContext } from '../src/frontier/types';
import { newEvidence, discoverEvidence } from '../src/sim/ardea-evidence';
import {
  newPayroll,
  canReadSlip,
  canBargain,
  familyContact,
  focusedPayrollActions,
  serviceSlip,
  stepPayroll,
  warehouseLoad,
  type OpeningEntry,
} from '../src/sim/payroll';
import { newRoute, stepRoute, watchFork, merchantHandoff } from '../src/sim/route-operation';
import { pledge } from '../src/sim/shipment';
import {
  newSignal,
  helenaNetwork,
  stepSignal,
  signalActions,
  signalObjective,
  bell,
  gate,
  pilotSecured,
  type Signal,
} from '../src/sim/south-hollow';
import { newHarbor, harborActions, stepHarbor } from '../src/sim/harbor-operation';
import { restoreOperation } from '../src/frontier/flow/operation-save';

function street(entry: OpeningEntry = 'expose') {
  const evidence = newEvidence();
  discoverEvidence(evidence, 'kitchen', 417);
  return newPayroll(entry, 0, evidence);
}

it('requires the kitchen number, contact at the desk and a separate visit to Helena', () => {
  expect(canReadSlip(newPayroll('watch'))).toBe(false);
  for (const entry of [
    'expose',
    'trade',
    'records',
    'escort',
    'barricade',
    'mill',
    'watch',
  ] as const) {
    const s = street(entry);
    const mum = familyContact(s);
    stepPayroll(s, mum, 0, 'KeyG');
    stepPayroll(s, { ...serviceSlip, z: serviceSlip.z + 1.49 }, 0, 'KeyG');
    expect(s.evidence!.origin).toBeNull();
    expect(focusedPayrollActions(s, serviceSlip).find((a) => a.key === 'KeyG')?.label).toContain(
      'Tomas',
    );
    stepPayroll(s, serviceSlip, 0, 'KeyG');
    expect(s.evidence!.origin).toBe('slip');
    expect(canReadSlip(s)).toBe(false);
    stepPayroll(s, { ...mum, z: mum.z + 1.61 }, 0, 'KeyG');
    expect(canBargain(s)).toBe(true);
    expect(focusedPayrollActions(s, mum).find((a) => a.key === 'KeyG')?.detail).toContain(
      'exemption',
    );
    stepPayroll(s, mum, 0, 'KeyG');
    expect(s.evidence).toMatchObject({ decision: 'bargain', recipient: 'helena' });
    expect(canBargain(s)).toBe(false);
  }
});

function delivery(destination: 'army' | 'merchant' | 'watch', promise = true, verify = false) {
  const state = street();
  stepPayroll(state, serviceSlip, 0, 'KeyG');
  if (promise) stepPayroll(state, familyContact(state), 0, 'KeyG');
  stepPayroll(state, warehouseLoad, 0, 'KeyE');
  stepPayroll(state, warehouseLoad, 0, 'KeyE');
  expect(canBargain(state)).toBe(false);
  const route = newRoute(state);
  if (verify) route.shipment = pledge('verify');
  const point = destination === 'merchant' ? merchantHandoff : watchFork;
  Object.assign(route, { carrying: true, loaded: true, cargo: { ...point } });
  stepRoute(route, point, 0, destination === 'watch' ? 'KeyF' : 'KeyE');
  expect(route.result).toBe(destination);
  const signal = newSignal(route);
  return { state, signal };
}
function save(input: ReturnType<typeof delivery>, harbor?: ReturnType<typeof newHarbor>) {
  const {
    state,
    signal: { route, ...signal },
  } = input;
  const start = {
    x: -155,
    z: 10,
    hx: -155,
    hz: 10,
    facing: 0,
    horseHeading: 0,
    mounted: true,
    woods: {},
  };
  return restoreOperation(
    JSON.parse(
      JSON.stringify({ state, start, route, signal, harbor, started: true, takeOnArrival: false }),
    ),
    start,
  );
}
function cut(signal: Signal) {
  const approach = { x: -155, z: signal.pass === 'river' ? 23 : 0 };
  stepSignal(signal, approach, 2);
  const target = signalObjective(signal, approach)[2];
  expect(signalActions(signal, target)[0]?.key).toBe('KeyG');
  stepSignal(signal, target, 0, 'KeyG');
  expect(signal.courier?.stage).toBe('cutOff');
  expect(pilotSecured(signal)).toBe(false);
}
function port(signal: Signal) {
  stepSignal(signal, bell, 20);
  stepSignal(signal, bell, 0, 'KeyE');
  stepSignal(signal, gate, 2, 'KeyE');
  return newHarbor(signal);
}
it.each(['army', 'merchant'] as const)(
  'uses the protected courier to free prisoners and board families after %s delivery',
  (destination) => {
    const input = delivery(destination);
    const { signal } = input;
    expect(delivery(destination, false).signal.courier).toBeUndefined();
    expect(helenaNetwork(signal.route)).toBe(true);
    cut(signal);
    const lost = structuredClone(signal);
    stepSignal(lost, { x: -155, z: 18 }, 1);
    stepSignal(lost, { x: -152.88, z: lost.courier!.rider }, 0, 'KeyF');
    expect(lost.courier?.diversion).toBe('chase');
    stepSignal(lost, { x: -155, z: lost.courier!.scout - 1 }, 0, 'KeyG');
    expect(port(lost)).toMatchObject({ enemy: { target: 'quay' } });
    expect(pilotSecured(lost)).toBe(false);
    const h = port(signal);
    expect(h.helenaPilot).toBe(true);
    stepHarbor(h, 0.8, 'KeyF');
    expect(harborActions(h).find((a) => a.key === 'KeyG')?.label).toContain('Mum');
    const late = structuredClone(h);
    stepHarbor(late, 2.7);
    stepHarbor(late, 10, 'KeyG');
    expect(late.pilot?.stage).toBe('blocked');
    stepHarbor(h, 10, 'KeyG');
    expect(h).toMatchObject({ phase: 'counter', pilot: { stage: 'safe' }, rescued: false });
    expect(save(input, h).harbor).toEqual(h);
    stepHarbor(h, 0.2, 'KeyE');
    expect(h.rescued).toBe(false);
    expect(h.ally.target).toBe('lane');
    stepHarbor(h, 10);
    stepHarbor(h, 0, 'KeyE');
    expect(h).toMatchObject({
      phase: 'done',
      rescued: true,
      boarded: true,
      captive: false,
      city: 'Army',
    });
    expect(save(input, h).harbor).toEqual(h);
    signal.courier!.rider -= 1;
    expect(() => save(input, h)).toThrow('Invalid operation checkpoint');
  },
);
it('cannot stack the Watch courier and a private pilot', () => {
  const { signal } = delivery('watch');
  cut(signal);
  expect(port(signal).helenaPilot).toBeUndefined();
});

it('keeps Sabina’s seats while protecting the courier opens an armed landing instead of duplicate family passage', () => {
  const input = delivery('merchant', true, true);
  const failed = structuredClone(input);
  cut(input.signal);
  stepSignal(failed.signal, { x: -155, z: 23 }, 2);
  const protectedPort = port(input.signal);
  const exposedPort = port(failed.signal);
  expect(protectedPort.message).toContain('armed help');
  expect(protectedPort.enemy.strength).toBe(3);
  expect(exposedPort.enemy.strength).toBe(4);
  for (const [record, h] of [
    [input, protectedPort],
    [failed, exposedPort],
  ] as const) {
    expect(h.sabinaBerth).toBe(true);
    expect(h.helenaPilot).toBeUndefined();
    expect(save(record, h).harbor).toEqual(h);
    expect(() => save(record, { ...h, helenaPilot: true })).toThrow('Invalid operation checkpoint');
    const signal = structuredClone(h);
    stepHarbor(signal, 0.8, 'KeyF');
    expect(harborActions(signal).some((a) => a.key === 'KeyG')).toBe(false);
    const landing = structuredClone(h);
    stepHarbor(landing, 0.8, 'KeyE');
    expect(harborActions(landing).some((a) => a.key === 'KeyG')).toBe(h === protectedPort);
    if (h === protectedPort) {
      stepHarbor(landing, 10, 'KeyG');
      stepHarbor(landing, 10, 'KeyE');
      stepHarbor(landing, 0, 'KeyE');
      expect(landing).toMatchObject({ city: 'Merchants', boarded: false, rescued: true });
    }
    stepHarbor(h, 10, 'KeyE');
    stepHarbor(h, 10, 'KeyE');
    stepHarbor(h, 0, 'KeyG');
    expect(h).toMatchObject({ city: 'Army', boarded: true, rescued: true, gold: 8 });
  }
});
it('keeps the patrol clear of Marcus and the Watch after the pilot reaches or loses the berth', () => {
  const scene = new Scene(),
    draw = harborOperation({ scene } as unknown as FrontierContext);
  for (const delay of [0.8, 3]) {
    const { signal } = delivery('army');
    cut(signal);
    const h = port(signal);
    draw(h, 0);
    const root = scene.getObjectByName('HarborBerth')!;
    const patrol = root.children.filter((n) => n.name.startsWith('ArmyUnit'));
    const others = root.children.filter((n) =>
      /^(HarborMarcus|WatchUnit|HarborPilot)/.test(n.name),
    );
    let clearance = Infinity;
    for (const [key, seconds] of [
      ['KeyF', delay],
      ['KeyG', 5],
      ['KeyE', 10],
      ['KeyE', 8],
    ] as const) {
      for (let frame = 0; frame < seconds * 30; frame++) {
        stepHarbor(h, 1 / 30, frame === 0 ? key : undefined);
        draw(h, 1 / 30);
        for (const soldier of patrol)
          for (const other of others)
            if (soldier.visible && other.visible)
              clearance = Math.min(clearance, soldier.position.distanceTo(other.position));
      }
    }
    expect(clearance).toBeLessThan(2);
    expect(clearance).toBeGreaterThan(0.65);
    expect(h).toMatchObject({
      phase: 'done',
      rescued: true,
      boarded: delay < 3,
      pilot: { stage: delay < 3 ? 'safe' : 'blocked' },
    });
    draw(undefined, 0);
  }
});
