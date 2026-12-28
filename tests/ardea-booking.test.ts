import { expect, test } from 'vitest';
import { restoreOperation } from '../src/frontier/flow/operation-save';
import { newHarbor } from '../src/sim/harbor-operation';
import { newSignal } from '../src/sim/south-hollow';
import { district } from '../src/sim/intake-road';
import {
  arrivalsLeft,
  bookingPhase,
  bookingTicks,
  forkLead,
  intakeCase,
  intakeRail,
  marchTicks,
  newPayroll,
  payrollActions,
  payrollObjective,
  payrollOutcome,
  payrollYard,
  startBooking,
  stepPayroll,
  warehouseLoad,
  type Payroll,
} from '../src/sim/payroll';
import { newRoute } from '../src/sim/route-operation';
import {
  advanceStreet,
  kitchenTurn,
  newStreet,
  streetAid,
  streetKey,
} from '../src/sim/street-turn';

function stage(seconds = 0, gold = 4) {
  const s = newPayroll('trade', gold, undefined, false, 'guard');
  startBooking(s, seconds);
  return s;
}

function open(s: Payroll) {
  stepPayroll(s, intakeCase(s), 0, 'KeyE');
  const load = payrollYard(s).warehouseLoad;
  stepPayroll(s, load, 0, 'KeyQ');
  stepPayroll(s, load, 0, 'KeyE');
  expect(s.load).toBe('open');
  return load;
}

function restore(s: Payroll) {
  const start = {
    x: -191,
    z: -148,
    hx: 0,
    hz: 0,
    facing: 0,
    horseHeading: 0,
    mounted: false,
    woods: {},
  };
  const data = {
    state: s,
    start,
    started: true,
    takeOnArrival: false,
    route: payrollOutcome(s) ? newRoute(s) : undefined,
  };
  return restoreOperation(JSON.parse(JSON.stringify(data)), start);
}

test('Riverside has no street duplicate, and a seal must reach the escort before lockup', () => {
  const s = stage(25);
  expect(arrivalsLeft(s)).toBe(2);
  expect(payrollActions(s, intakeRail)).toHaveLength(0);
  expect(intakeCase(s)).toEqual(district(intakeRail.x, intakeRail.z));
  const load = open(s);
  expect(payrollActions(s, warehouseLoad)).toHaveLength(0);
  stepPayroll(s, load, 0, 'KeyQ');
  expect(bookingPhase(s)).toBe('claim');
  expect(payrollOutcome(s)).toBeUndefined();
  expect(s.gold).toBe(4);
  expect(s.freed).toBe(false);
  const { yardTurn, warehouseGate, roadTurn } = payrollYard(s);
  expect(payrollObjective(s, load)[2]).toEqual(yardTurn);
  expect(payrollObjective(s, yardTurn)[2]).toEqual(warehouseGate);
  expect(payrollObjective(s, warehouseGate)[2]).toEqual(roadTurn);
  const resumed = restore(s)!.state;
  const guard = resumed.booking!.guard;
  stepPayroll(resumed, load, 74, 'KeyE');
  expect(resumed.freed).toBe(false);
  expect(arrivalsLeft(resumed)).toBe(0);
  stepPayroll(resumed, guard, 0, 'KeyE');
  expect(bookingPhase(resumed)).toBe('released');
  expect(resumed.gold).toBe(2);
  expect(resumed.intakeGold).toBe(2);
  const free = restore(resumed)!.state;
  stepPayroll(free, guard, 120, 'KeyE');
  expect(free).toEqual(resumed);
  expect(free.booking?.payKey).toBe('marcus');
});

test('search completes while carrying a seal. The mill remains open and Marcus stays inside', () => {
  const s = stage();
  stepPayroll(s, open(s), 0, 'KeyQ');
  const guard = s.booking!.guard;
  stepPayroll(s, guard, bookingTicks / 60);
  expect(bookingPhase(s)).toBe('secured');
  expect(s.booking!.payKey).toBe('clerk');
  expect(payrollOutcome(s)).toBe('passage');
  const saved = restore(s)!;
  expect(saved.route?.entry).toBe('records');
  startBooking(saved.state, 0);
  stepPayroll(saved.state, guard, 0, 'KeyE');
  expect(saved.state).toMatchObject({ freed: false, gold: 4, intakeGold: 0 });
  expect(saved.state.booking!.ticks).toBe(bookingTicks);
  saved.state.booking!.payKey = 'marcus';
  expect(restore(saved.state)).toBeUndefined();
});

test('late arrivals and Continue keep the march into holding in progress', () => {
  const s = stage(103);
  expect(s.booking!.postTicks).toBe(180);
  const saved = restore(s)!.state;
  stepPayroll(saved, saved.booking!.guard, 6);
  expect(saved.booking!.postTicks).toBe(marchTicks);
  expect(forkLead(saved, { x: -187, z: -9 })).toBe(false);
  saved.booking!.postTicks++;
  expect(restore(saved)).toBeUndefined();
  saved.booking!.postTicks--;
  saved.booking!.guard.x++;
  expect(restore(saved)).toBeUndefined();
});

test.each([
  [110, 4],
  [0, 1],
])('a late or unfunded attempt can still recover proof (%is, %i gold)', (seconds, gold) => {
  const s = stage(seconds, gold);
  const load = open(s);
  stepPayroll(s, load, 0, 'KeyQ');
  expect(s.load).toBe('open');
  stepPayroll(s, load, 0, 'KeyE');
  expect(payrollOutcome(s)).toBe('verified');
  expect(restore(s)?.state).toMatchObject({ freed: false, gold, caseOwner: 'player' });
});

test('a fresh cart obstruction creates a real escape window without saving the flour', () => {
  const e = newStreet(true),
    a = streetAid(),
    c = { ...kitchenTurn(), speed: 0.15, gripped: false };
  function act(keys: string, frames: number) {
    if (keys.includes('E')) streetKey(e, c);
    for (let i = 0; i < frames; i++)
      advanceStreet(
        e,
        c,
        a,
        {
          steer: Number(keys.includes('A')) - Number(keys.includes('D')),
          push: keys.includes('W'),
          brace: keys.includes('S'),
          grip: c.gripped,
        },
        keys.includes('E'),
        1 / 60,
      );
  }
  for (let i = 0; !c.gripped && i < 420; i++) act('', 1);
  act('WA', 110);
  act('S', 20);
  expect(e.detour).toBe(true);
  act('E', 2);
  act('D', 18);
  act('S', 54);
  act('A', 72);
  act('W', 8);
  expect(e.custody).toBe('held');
  act('E', 46);
  const missed = structuredClone({ e, c, a });
  act('', 360);
  expect(e.custody).toBe('escaped');
  expect(e.stock).toBe('taken');
  for (let i = 0; i < 450; i++)
    advanceStreet(
      missed.e,
      missed.c,
      missed.a,
      {
        steer: i < 14 ? 1 : 0,
        push: false,
        brace: false,
        grip: false,
      },
      false,
      1 / 60,
    );
  expect(missed.e.custody).toBe('aboard');
});

test.each([
  ['records', 'KeyE', false],
  ['records', 'KeyQ', false],
  ['trade', 'KeyE', false],
  ['trade', 'KeyQ', false],
  ['trade', 'KeyQ', true],
] as const)('%s via %s, delivered claim %s carries the same custody into port', (entry, key, paid) => {
  const s = newPayroll(entry, 4, undefined, false, 'marcus');
  startBooking(s, 10);
  stepPayroll(s, open(s), 0, key);
  stepPayroll(s, s.booking!.guard, paid ? 0 : 100, paid ? 'KeyE' : undefined);
  const route = restore(s)!.route!;
  route.result = 'merchant';
  route.pass = 'river';
  const signal = newSignal(route);
  signal.outcome = 'both';
  expect(newHarbor(signal).captive).toBe(!paid);
});
