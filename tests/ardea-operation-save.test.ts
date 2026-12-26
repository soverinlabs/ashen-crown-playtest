import { restoreOperation } from '../src/frontier/flow/operation-save';
import { newPayroll } from '../src/sim/payroll';
import { newRoute } from '../src/sim/route-operation';
import { newSignal, stepSignal, gate, bell } from '../src/sim/south-hollow';
import { newHarbor, stepHarbor } from '../src/sim/harbor-operation';
import { expect, test } from 'vitest';
import { SimBridge } from '../src/frontier/sim';
import { campaign } from '../src/frontier/flow/campaign';
import { bind, deploy, unbind, type Binding } from '../src/frontier/flow/journal';
function settings(sim: SimBridge): Binding {
  const info = sim.senses();
  const ids = info.own.filter((unit) => unit.army === 0).map((unit) => unit.id);
  const arc = campaign();
  arc.choose(info.seats[2]);
  arc.search.choose(info, 0);
  return {
    groups: [
      ['1', ids],
      ['4', [...ids, 'lost']],
    ],
    assigned: ['4'],
    selected: [...ids, 'lost'],
    ordered: true,
    lesson: arc.save(),
    unpaid: [{ type: 'raise', kind: 'archer', army: 1 }],
  };
}
test('reload keeps the same cart, partial winch, signed order and committed harbor positions', () => {
  const sim = new SimBridge();
  deploy(sim, 'Fair');
  const start = {
    x: -235,
    z: 1,
    hx: -235,
    hz: 1,
    facing: 0,
    horseHeading: 0,
    mounted: true,
    woods: {},
  };
  const state = newPayroll();
  state.load = 'evidence';
  state.caseOwner = 'tomas';
  state.readCase = true;
  const route = newRoute(state);
  route.order = 'tomas';
  route.result = 'merchant';
  route.pass = 'river';
  route.gold = 12;
  const signal = newSignal(route);
  stepSignal(signal, bell, 0, 'KeyF');
  stepSignal(signal, gate, 0.7, 'KeyG');
  const data: Binding = {
    ...settings(sim),
    journey: { ...start, ...gate },
    operation: { start, state, started: true, takeOnArrival: false, route, signal },
  };
  const load = () => unbind(bind(sim.year, data)).settings!.operation!;
  // Pre-crossroads snapshots carry custody only in the street record.
  state.freed = state.booked = true;
  expect(load().route!.brothersSeparated).toBe(true);
  state.freed = state.booked = false;
  const restored = load();
  expect(restored.route!.brothersSeparated).toBeUndefined();
  expect(restored.signal!.route).toBe(restored.route);
  expect(restored.signal!.lift).toBe(0.5);
  stepSignal(restored.signal!, gate, 0.7, 'KeyG');
  expect(restored.route!.gold).toBe(8);
  const harbor = newHarbor(restored.signal!);
  stepHarbor(harbor, 0.7, 'KeyF');
  data.operation = { ...restored, harbor };
  expect(load().harbor).toEqual(harbor);
  expect(load().route!.gold).toBe(8);
  restored.route!.gold = -1;
  expect(load).toThrow('Damaged local record');
});

test('resuming the last call keeps the exact fraction of a second and rejects impossible times', () => {
  const sim = new SimBridge();
  deploy(sim, 'Fair');
  const data = settings(sim);
  const reload = (activeSeconds?: number) =>
    unbind(bind(sim.year, { ...data, activeSeconds })).settings!.activeSeconds;
  expect(reload()).toBeUndefined();
  expect(reload(1800.125)).toBe(1800.125);
  expect(reload(2400)).toBe(2400);
  for (const t of [-1, NaN, 2401]) expect(() => reload(t)).toThrow('Damaged local record');
});

test('private pilot requires the bargain, a protected courier and a family crossing on reload', () => {
  const start = { x: 0, z: 0, hx: 0, hz: 0, facing: 0, horseHeading: 0, mounted: true, woods: {} };
  const state = newPayroll(undefined, 4, {
    sources: { kitchen: 417, slip: 417 },
    origin: 'slip',
    decision: 'bargain',
    recipient: 'helena',
  });
  state.load = 'evidence';
  state.readCase = true;
  state.caseOwner = 'tomas';
  const route = newRoute(state);
  route.result = 'merchant';
  route.pass = 'river';
  const signal = newSignal(route);
  signal.courier = { stage: 'cutOff', scout: 14, rider: 40.8, grip: 0 };
  signal.outcome = 'families';
  const harbor = newHarbor(signal);
  const load = () =>
    restoreOperation(
      structuredClone({ start, state, started: true, takeOnArrival: false, route, signal, harbor }),
      start,
    );
  expect(load().harbor?.helenaPilot).toBe(true);
  signal.courier.rider = 30;
  expect(load).toThrow();
  signal.courier.rider = 40.8;
  signal.outcome = 'proof';
  expect(load).toThrow();
  signal.outcome = 'families';
  route.evidence = undefined;
  expect(load).toThrow();
});
