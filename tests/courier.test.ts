import { expect, it } from 'vitest';
import { restoreOperation } from '../src/frontier/flow/operation-save';
import { newPayroll, type Payroll } from '../src/sim/payroll';
import { newRoute, stepRoute, watchFork } from '../src/sim/route-operation';
import {
  signalActions,
  signalObjective,
  newSignal,
  stepSignal,
  bell,
  gate,
  type Signal,
} from '../src/sim/south-hollow';
import { harborActions, harborObjective, newHarbor, stepHarbor } from '../src/sim/harbor-operation';

const payroll: Payroll = { ...newPayroll(), load: 'evidence', caseOwner: 'player', gold: 0 };
function warned() {
  const route = newRoute(payroll);
  Object.assign(route, { loaded: true, carrying: true, cargo: { ...watchFork } });
  stepRoute(route, watchFork, 0, 'KeyF');
  const s = newSignal(route);
  stepSignal(s, { x: -155, z: 0 }, 4);
  return s;
}
function save(s: Signal) {
  const { route, ...signal } = s;
  const start = {
    x: -155,
    z: 0,
    hx: -155,
    hz: 0,
    facing: 0,
    horseHeading: 0,
    mounted: true,
    woods: {},
  };
  return restoreOperation(
    JSON.parse(
      JSON.stringify({ state: payroll, start, route, signal, started: true, takeOnArrival: false }),
    ),
    start,
  ).signal!;
}
it('can beat the scout from ahead, recover on the return or lose the orders only when the scout reaches the relay', () => {
  const s = warned();
  const z = s.courier!.scout;
  expect(signalActions(s, { x: -155, z: z - 1 })).toHaveLength(0);
  const early = save(s);
  const damaged = structuredClone(s);
  damaged.courier!.rider += 2;
  expect(() => save(damaged)).toThrow('Invalid operation checkpoint');
  const intercept = signalObjective(early, { x: -155, z: 8 })[2];
  expect(signalActions(early, intercept)[0].key).toBe('KeyG');
  stepSignal(early, intercept, 0, 'KeyG');
  expect(early.courier?.stage).toBe('cutOff');
  stepSignal(early, bell, 0, 'Digit1');
  expect(signalActions(early, gate).some((a) => a.key === 'KeyG')).toBe(false);
  stepSignal(early, gate, 14);
  expect(signalActions(early, gate).find((a) => a.key === 'KeyG')?.cost).toBe(0);
  stepSignal(early, gate, 2, 'KeyG');
  expect(early.outcome).toBe('both');
  stepSignal(s, { x: -155, z: 24 }, 4);
  expect(s.courier?.stage).toBe('taking');
  const late = save(s);
  stepSignal(late, { x: -155, z: 24 }, 1.5);
  expect(late.courier?.stage).toBe('escaping');
  const recover = signalObjective(late, { x: -155, z: 24 })[2];
  expect(signalActions(late, recover)[0].key).toBe('KeyG');
  stepSignal(late, recover, 0, 'KeyG');
  expect(late.courier?.stage).toBe('stopped');
  const missed = save(s);
  stepSignal(missed, bell, 10.8);
  expect(missed.courier!.stage).toBe('escaping');
  stepSignal(missed, bell, 0.3);
  expect(missed.courier!.stage).toBe('reported');
  const forged = structuredClone(missed);
  forged.courier!.scout = 3;
  expect(() => save(forged)).toThrow('Invalid operation checkpoint');
  for (const run of [missed, late]) {
    stepSignal(run, bell, 0, 'Digit1');
    expect(signalActions(run, gate).some((a) => a.key === 'KeyG')).toBe(false);
    stepSignal(run, gate, 2, 'KeyE');
    const port = newHarbor(save(run));
    expect(port.enemy.strength).toBe(run === missed ? 4 : 3);
    const quay = structuredClone(port);
    stepHarbor(port, 12, 'KeyF');
    expect(port.secured).toBe(run === missed ? null : 'signal');
    stepHarbor(quay, 12, 'KeyE');
    expect(quay.secured).toBe('quay');
  }
});
it('keeps Tomas’s signed gate pass after a loss without giving the scout an extra duplicate soldier', () => {
  const s = warned();
  s.route.witness = 'Tomas';
  stepSignal(s, bell, 30);
  stepSignal(s, bell, 0, 'Digit1');
  expect(signalActions(s, gate).find((a) => a.key === 'KeyG')?.label).toContain('Tomas');
  stepSignal(s, gate, 2, 'KeyG');
  const h = newHarbor(save(s));
  expect(h.enemy.strength).toBe(4);
  expect(h.ally.strength).toBe(4);
  stepHarbor(h, 10, 'KeyF');
  expect(h.secured).toBe('signal');
});

it('risks the gate crew to pull the garrison off the signal only if the lie survives', () => {
  const s = warned();
  stepSignal(s, { x: -155, z: s.courier!.scout + 1 }, 0, 'KeyG');
  expect(signalActions(s, { x: -152.88, z: s.courier!.rider })).toHaveLength(0);
  stepSignal(s, { x: -155, z: 19 }, 1);
  const rider = { x: -152.88, z: s.courier!.rider };
  expect(signalObjective(s, rider)[1]).toBe('Courier');
  expect(signalActions(s, rider)[0].key).toBe('KeyF');
  stepSignal(s, rider, 0, 'KeyF');
  for (const stops of [true, false]) {
    const run = save(s);
    if (stops) stepSignal(run, { x: -155, z: run.courier!.scout - 1 }, 0, 'KeyG');
    stepSignal(run, bell, 18);
    stepSignal(run, bell, 0, 'KeyF');
    stepSignal(run, gate, 2, 'KeyG');
    const port = newHarbor(save(run));
    expect(port.enemy.target).toBe(stops ? 'quay' : 'signal');
    expect(port.enemy.strength).toBe(stops ? 3 : 4);
    expect(port.escortOrder).toBe('gate');
    expect(harborObjective(port)[0]).toContain(stops ? 'open signal' : 'quay is open');
    expect(
      harborActions(port)
        .map((a) => a.detail)
        .join(' '),
    ).not.toContain('Draw the patrol');
    expect(harborActions(port).some((a) => a.key === 'KeyG')).toBe(stops);
    stepHarbor(port, 12, stops ? 'KeyG' : 'KeyE');
    expect(port.secured).toBe(stops ? 'signal' : 'quay');
  }
});
