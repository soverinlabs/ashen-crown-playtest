import { restoreOperation } from '../src/frontier/flow/operation-save';
import { expect, it } from 'vitest';
import { newPayroll } from '../src/sim/payroll';
import { newRoute, stepRoute, merchantHandoff } from '../src/sim/route-operation';
import {
  advanceCase,
  assignDetail,
  canSplit,
  dispatchCase,
  handcart,
  recallCase,
  recallDetail,
  recoverCase,
  validSplit,
} from '../src/sim/split-shipment';
import { newSignal, stepSignal, bell, gate } from '../src/sim/south-hollow';

const rider = { x: -230.56, z: 16.4 };
function load() {
  const s = newRoute({ ...newPayroll('mill', 2), load: 'passage' });
  Object.assign(s, {
    convoy: { phase: 'waiting', driver: { x: -234.68, z: 16.4 } },
    grainCrew: 'mill',
    loaded: true,
    carrying: true,
    cargo: { x: -233.36, z: 16.4 },
    heading: Math.PI / 2,
    millGuard: { x: -216.1, z: 28, action: 'watch' },
  });
  return s;
}
function mill(s: ReturnType<typeof load>) {
  Object.assign(s, { cargo: { ...merchantHandoff }, branch: 'mill' });
  stepRoute(s, merchantHandoff, 0, 'KeyE');
  stepRoute(s, merchantHandoff, 4);
  expect(s.result).toBe('merchant');
}
function move(s: ReturnType<typeof load>, seconds: number, p = rider) {
  for (let i = 0; i < seconds * 60; i++) advanceCase(s, p, 1 / 60);
  expect(validSplit(s)).toBe(true);
}
it('requires unpledged protected crew and a stationary lift', () => {
  const s = load();
  expect(canSplit(s)).toBe(true);
  for (const patch of [
    { grainCrew: 'watch' },
    { grainCrew: undefined },
    { inspectorLead: 'pledged' },
    { inspection: 'seized' },
    { entry: 'watch' },
  ])
    expect(canSplit(Object.assign(structuredClone(s), patch))).toBe(false);
  dispatchCase(s, 'road', false);
  move(s, 1);
  recallCase(s);
  expect(s.split).toBeUndefined();
  dispatchCase(s, 'road', true);
  move(s, 0.5, { x: -222, z: 17 });
  expect(s.split).toBeUndefined();
});
it('limits capture to informed patrols, permits diversion, withdrawal and recovery', () => {
  for (const lane of ['trees', 'road'] as const) {
    const s = load();
    dispatchCase(s, lane, false);
    move(s, 42);
    expect(s.split?.phase).toBe(lane === 'road' ? 'taken' : 'received');
    expect(s.split?.seen).toBe(lane === 'road');
  }
  const s = load();
  dispatchCase(s, 'road', true);
  move(s, 11);
  expect(s.split?.phase).toBe('dropped');
  recoverCase(s, rider);
  expect(s.split?.phase).toBe('dropped');
  recoverCase(s, handcart(s.split!));
  move(s, 39, { x: -216, z: 28 });
  expect(s.split?.phase).toBe('received');
  expect(s.split?.diverted).toBe(true);
});
it('settles once, preserves an en-route case and requires a physical return before posting', () => {
  const intact = load(),
    s = load(),
    gold = s.gold;
  mill(intact);
  expect(intact.gold).toBe(gold + 8);
  dispatchCase(s, 'trees', true);
  move(s, 6);
  assignDetail(s.split!, 'fire');
  expect(s.split?.detail).toBeUndefined();
  const replay = structuredClone(s);
  for (const r of [s, replay]) {
    mill(r);
    expect(r.split?.phase).toBe('moving');
    expect(validSplit(r)).toBe(true);
    stepRoute(r, merchantHandoff, 40, 'KeyE');
    expect(r.gold).toBe(gold + 4);
    expect(r.pass).toBe('river');
    expect(r.split?.phase).toBe('received');
    assignDetail(r.split!, 'fire');
  }
  expect(replay).toEqual(s);
  const h = newSignal(s);
  stepSignal(h, bell, 0, 'KeyE');
  const miss = structuredClone(h);
  stepSignal(miss, gate, 1);
  recallDetail(miss.route.split!);
  stepSignal(miss, gate, 12);
  expect(miss.register?.phase).toBe('burned');
  stepSignal(h, gate, 6);
  expect(h.register?.phase).toBe('returning');
  expect(validSplit(s, h.register)).toBe(true);
  const saved = structuredClone(h);
  for (const run of [h, saved]) {
    stepSignal(run, gate, 8);
    expect(run.register?.phase).toBe('secured');
    stepSignal(run, gate, 2, 'KeyG');
    expect(run.register?.phase).toBe('posted');
  }
  expect(h).toEqual(saved);
});
it('rejects forged post custody and impossible saves', () => {
  const s = load();
  dispatchCase(s, 'trees', false);
  move(s, 4);
  s.split!.phase = 'received';
  expect(validSplit(s)).toBe(false);
  s.split!.distance = Infinity;
  expect(validSplit(s)).toBe(false);
});
function checkpoint(route: ReturnType<typeof load>, signal?: ReturnType<typeof newSignal>) {
  const state = { ...newPayroll('mill', 2), load: 'passage' as const };
  if (route.yardAlarm) state.yardAlarm = true;
  const start = {
    ...rider,
    hx: rider.x,
    hz: rider.z,
    facing: 0,
    horseHeading: 0,
    mounted: true,
    woods: {},
  };
  return {
    state,
    start,
    started: true,
    takeOnArrival: false,
    route,
    signal: signal && { ...signal, route: undefined },
  };
}
function reload(route: ReturnType<typeof load>, signal?: ReturnType<typeof newSignal>) {
  const payload = checkpoint(route, signal);
  const result = restoreOperation(JSON.parse(JSON.stringify(payload)), payload.start);
  expect(result.route).toEqual(route);
  if (signal) expect(result.signal?.route).toBe(result.route);
  return result;
}
it('restores a road retreat, dropped case, recovery and diversion', () => {
  const route = load();
  dispatchCase(route, 'road', true);
  move(route, 6.4);
  expect(route.split?.seen).toBe(false);
  const early = structuredClone(route);
  for (let i = 0; i < 60 && !early.split!.diverted; i++) move(early, 1 / 60, { x: -216, z: 28 });
  expect(early.split).toMatchObject({ phase: 'moving', diverted: true, withdraw: true });
  move(route, 0.2);
  expect(route.split?.phase).toBe('retreat');
  const retreat = reload(route).route!;
  for (const branch of [retreat, reload(early).route!]) {
    const forged = structuredClone(branch);
    Object.assign(forged.millGuard!, forged.split!.rack);
    expect(() => reload(forged)).toThrow('Invalid operation checkpoint');
  }
  move(retreat, 1);
  expect(retreat.split?.phase).toBe('dropped');
  const dropped = reload(retreat).route!;
  recoverCase(dropped, handcart(dropped.split!));
  expect(dropped.split?.phase).toBe('moving');
  const recovered = reload(dropped).route!;
  move(recovered, 1, { x: -216, z: 28 });
  expect(recovered.split?.diverted).toBe(true);
  const diverted = reload(recovered).route!;
  move(diverted, 39);
  expect(diverted.split?.phase).toBe('received');
  reload(diverted);
});
it('resumes the road pursuit and confiscation across checkpoints', () => {
  const route = load();
  dispatchCase(route, 'road', false);
  move(route, 6.6);
  expect(route.split).toMatchObject({ seen: true, phase: 'moving' });
  const pursuit = reload(route).route!;
  move(pursuit, 1);
  expect(pursuit.split?.phase).toBe('taken');
  expect(pursuit.split?.confiscation).toBeGreaterThan(0);
  expect(pursuit.split?.confiscation).toBeLessThan(1);
  const taken = reload(pursuit).route!;
  move(taken, 1);
  expect(taken.split?.confiscation).toBe(1);
  reload(taken);
});
it('rejects displaced guards before pursuit and forged guards during pursuit', () => {
  const route = load();
  function rejectGuard(patch: Partial<NonNullable<typeof route.millGuard>>) {
    const payload = checkpoint(structuredClone(route));
    Object.assign(payload.route.millGuard!, patch);
    expect(() => restoreOperation(payload, payload.start)).toThrow('Invalid operation checkpoint');
  }
  rejectGuard({ z: 27 });
  dispatchCase(route, 'road', false);
  move(route, 4);
  expect(route.split?.seen).toBe(false);
  rejectGuard({ z: 27 });
  move(route, 2.6);
  expect(route.split?.seen).toBe(true);
  rejectGuard({ action: 'yield' });
  rejectGuard({ x: Infinity });
  rejectGuard({ z: NaN });
  rejectGuard({ x: -250 });
  rejectGuard({ z: 50 });
  rejectGuard({ x: -230, z: 34 });
});
it.each(['trees', 'road'] as const)('restores an early %s pursuit after a yard alarm', (lane) => {
  const route = load();
  route.yardAlarm = true;
  dispatchCase(route, lane, false);
  move(route, 4);
  expect(route.split?.seen).toBe(true);
  const restored = reload(route).route!;
  if (lane === 'trees') {
    delete restored.yardAlarm;
    expect(() => reload(restored)).toThrow('Invalid operation checkpoint');
  }
});
it('round trips pickup, transit, mill settlement, alarm and custody through the operation validator', () => {
  const route = load();
  dispatchCase(route, 'trees', true);
  move(route, 1);
  reload(route);
  move(route, 3);
  reload(route);
  mill(route);
  const h = newSignal(route);
  const replay = reload(route, h);
  for (const branch of [route, replay.route!]) stepRoute(branch, merchantHandoff, 36);
  expect(replay.route).toEqual(route);
  assignDetail(route.split!, 'gate');
  stepSignal(h, bell, 0, 'KeyE');
  stepSignal(h, gate, 5);
  expect(h.register?.phase).toBe('returning');
  const reloaded = reload(route, h).signal!;
  for (const branch of [h, reloaded]) {
    stepSignal(branch, gate, 7);
    stepSignal(branch, gate, 2, 'KeyG');
  }
  expect(reloaded).toEqual(h);
  reload(route, h);
  route.split!.distance = 1;
  expect(() => reload(route, h)).toThrow('Invalid operation checkpoint');
});
it('allows late failure, a blocked withdrawal and personal recovery without unearned help', () => {
  const s = load();
  dispatchCase(s, 'road', false);
  move(s, 8.4);
  if (s.split!.phase === 'moving') recallCase(s);
  move(s, 12);
  expect(['taken', 'dropped']).toContain(s.split!.phase);
  assignDetail(s.split!, 'gate');
  expect(s.split!.detail).toBeUndefined();
  const late = load();
  dispatchCase(late, 'trees', false);
  move(late, 40);
  mill(late);
  const h = newSignal(late);
  stepSignal(h, bell, 0, 'KeyE');
  stepSignal(h, gate, 7);
  assignDetail(late.split!, 'fire', h.register);
  stepSignal(h, gate, 3);
  expect(h.register?.phase).toBe('burned');
});
it('keeps the reins usable while the other load moves', () => {
  const s = load();
  dispatchCase(s, 'trees', false);
  move(s, 4);
  stepRoute(s, rider, 0, 'KeyQ');
  expect(s.carrying).toBe(false);
  const d = s.split!.distance;
  stepRoute(s, rider, 1);
  expect(s.split!.distance).toBeGreaterThan(d);
  stepRoute(s, rider, 0, 'KeyE');
  expect(s.carrying).toBe(true);
});
