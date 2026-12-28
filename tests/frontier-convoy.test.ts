import { expect, test } from 'vitest';
import { restoreOperation } from '../src/frontier/flow/operation-save';
import { prisonBend, warehousePlans, warehouseStep } from '../src/frontier/flow/firstSteps';
import { SimBridge } from '../src/frontier/sim';
import { deploy, resume } from '../src/frontier/flow/journal';
import {
  convoy,
  pursuitAction,
  chasingGuard,
  canScreen,
  escapePosition,
  leverBend,
} from '../src/sim/convoy';
import {
  caseWitness,
  intakeRail,
  newPayroll,
  payrollActions,
  payrollObjective,
  payrollOutcome,
  stepPayroll,
  warehouseApproach,
  warehouseTarget,
} from '../src/sim/payroll';
import { newRoute, watchAuthorized } from '../src/sim/route-operation';
import type { HouseholdOrder } from '../src/sim/household';
import { recordYear, replayYear } from '../src/sim/year';

test('post-rescue directions clear both rear wheel positions and retire on the lever side', () => {
  expect(leverBend({ x: -235.43, z: 0 }, false)).toEqual({ x: -235.94, z: 1.68 });
  expect(leverBend({ x: -235.56, z: 0.84 }, true)).toEqual({ x: -235.49, z: 1.68 });
  expect(leverBend({ x: -235.49, z: 1.68 }, true)).toEqual({ x: -232.71, z: 1.68 });
  expect(leverBend({ x: -234.8, z: -1.67 }, false)).toEqual({ x: -232.71, z: -1.68 });
  expect(leverBend({ x: -232.71, z: 1.68 }, true)).toBeUndefined();
});

function street() {
  let sim = new SimBridge(17, true, true);
  deploy(sim, 'Fair', 16, true);
  const act = (action: HouseholdOrder['action']) => sim.order({ type: 'household', action });
  expect(act('day-begin')).toBeNull();
  const day = () => sim.year.household!.day!;
  const road = (alpha = 0) => convoy(day(), sim.year.tick + alpha);
  function reload() {
    const before = { ...day() };
    const saved = recordYear(sim.year);
    sim = new SimBridge();
    resume(sim, replayYear(saved));
    expect(day()).toEqual(before);
  }
  return {
    skip: (ticks: number) => sim.skip(ticks),
    player: () => sim.year.realms.player,
    act,
    road,
    streetStep: () => warehouseStep(day(), sim.year.tick),
    day,
    reload,
  };
}

test('a blocked lead keeps the lever active until both carts move, then shows the clue', () => {
  const { skip, act, streetStep, day, road, reload } = street();
  expect(act('day-follow')).toBeNull();
  skip(8);
  expect(act('day-block')).toBeNull();
  skip(2);
  expect(road()).toMatchObject({ canHear: true, canTrail: false, canAsk: false });
  expect(act('day-hear')).toBeNull();
  expect(streetStep()).toBe('lever');
  skip(8);
  reload();
  expect(streetStep()).toBe('lever');
  expect(act('day-unblock')).toBeNull();
  expect(streetStep()).toEqual({ route: 'lead', age: 0 });
  skip(2);
  reload();
  expect(day().leadSource).toBe('marcus');
  expect(road()).toMatchObject({ blocked: false, age: 11, grainAge: 11 });
  expect(streetStep()).toEqual({ route: 'lead', age: 2 });
  skip(1);
  expect(streetStep()).toEqual({ route: 'lead', age: 3 });
});

test('stopping the convoy gives a direct lead but holds grain and custody across replay', () => {
  const { skip, player, act, road, day, reload } = street();
  expect(act('day-block')).toBeTruthy();
  expect(act('day-follow')).toBeNull();
  skip(9);
  expect(road()).toMatchObject({ canBlock: true, untilBarrier: 1, untilIntake: 27 });
  expect(act('day-block')).toBeNull();
  expect(act('day-block')).toBeTruthy();
  expect(act('day-hear')).toBeTruthy();
  expect(road(0.75)).toMatchObject({ blocked: true, stopped: false, age: 9.75 });
  reload();
  skip(1);
  expect(road()).toMatchObject({
    blocked: true,
    stopped: true,
    age: 10,
    untilBarrier: 0,
    untilIntake: 26,
  });
  expect(act('day-learn')).toBeTruthy();
  expect(act('day-hear')).toBeNull();
  expect(day().leadSource).toBe('marcus');
  expect(act('day-news')).toBeNull();
  expect(act('day-rations')).toBeNull();
  skip(45);
  reload();
  expect(road()).toMatchObject({ age: 10, grainAge: 10, grainDelivered: false, atPrison: false });
  expect(act('day-list')).toMatch(/barrier/);
  expect(act('day-release')).toBeTruthy();
  expect(player()).toMatchObject({ gold: 4, food: 4 });
  expect(act('day-unblock')).toBeNull();
  expect(road(0.99).age).toBe(10);
  expect(act('day-unblock')).toBeTruthy();
  expect(act('day-block')).toBeTruthy();
  skip(14);
  expect(road()).toMatchObject({ age: 23, grainDelivered: false });
  skip(1);
  reload();
  expect(road()).toMatchObject({ age: 24, grainDelivered: false, atPrison: false });
  skip(11);
  expect(act('day-list')).toMatch(/road/);
  skip(1);
  expect(road()).toMatchObject({ age: 36, grainDelivered: true, atPrison: true, untilIntake: 0 });
  expect(act('day-list')).toBeNull();
  expect(act('day-release')).toBeNull();
  reload();
  expect(act('day-release')).toBeTruthy();
  expect(player()).toMatchObject({ gold: 4, food: 0 });
});

test.each(['ignore', 'cancel', 'clear'] as const)(
  '%s the barrier and keep the guard fallback',
  (mode) => {
    const { skip, player, act, day, road, streetStep, reload } = street();
    expect(act('day-follow')).toBeNull();
    if (mode !== 'ignore') expect(act('day-block')).toBeNull();
    if (mode === 'cancel') expect(act('day-unblock')).toBeNull();
    skip(10);
    expect(act('day-block')).toBeTruthy();
    if (mode === 'clear') {
      skip(8);
      expect(act('day-unblock')).toBeNull();
      skip(1);
    }
    reload();
    expect(road().age).toBe(10);
    skip(2);
    expect(act('day-hear')).toBeTruthy();
    expect(act('day-learn')).toBeNull();
    expect(day().leadSource).toBe('guard');
    expect(streetStep()).toEqual({ route: 'lead', age: 0 });
    skip(24);
    expect(road().grainDelivered).toBe(true);
    expect(player()).toMatchObject({ gold: 4, food: 0 });
  },
);

test.each(['day-home', 'day-deal'] as const)('%s retains its original convoy schedule', (route) => {
  const { skip, act, road } = street();
  expect(act(route)).toBeNull();
  expect(act('day-block')).toBeTruthy();
  expect(act('day-unblock')).toBeTruthy();
  skip(36);
  expect(road()).toMatchObject({ age: 36, grainDelivered: true, atPrison: true, blocked: false });
});

test('the pursuit cues expire on the exact ticks their orders stop working', () => {
  const { skip, act, road, reload } = street();
  expect(act('day-follow')).toBeNull();
  skip(4);
  expect(road().canTrail).toBe(false);
  expect(act('day-trail')).toBeTruthy();
  skip(1);
  expect(road().canTrail).toBe(true);
  expect(act('day-trail')).toBeNull();
  expect(road().canTrail).toBe(false);
  skip(6);
  expect(road()).toMatchObject({ canBlock: false, canHear: false, canAsk: false });
  skip(1);
  expect(road()).toMatchObject({ canHear: true, canAsk: true });
  skip(2);
  reload();
  expect(road().canHear).toBe(true);
  skip(1);
  expect(road()).toMatchObject({ canHear: false, canAsk: true });
  expect(act('day-hear')).toBeTruthy();
  expect(act('day-learn')).toBeNull();
  expect(road().canAsk).toBe(false);
});

test('an interrupted trail resumes with the cart, not the time spent waiting', () => {
  const { skip, act, day, road, reload } = street();
  expect(act('day-follow')).toBeNull();
  skip(6);
  expect(act('day-trail')).toBeNull();
  skip(2);
  expect(act('day-block')).toBeNull();
  skip(50);
  expect(act('day-unblock')).toBeNull();
  reload();
  expect(road(0.9).age).toBe(10);
  skip(2);
  expect(act('day-hear')).toBeTruthy();
  skip(1);
  expect(road().age).toBe(12);
  expect(act('day-hear')).toBeNull();
  expect(day().leadSource).toBe('marcus');
  expect(act('day-learn')).toBeTruthy();
});

test.each(['lever', 'trail', 'guard', 'whistle'] as const)(
  '%s lead survives replay and changes where the player can obtain proof',
  (source) => {
    const { act, skip, reload, day } = street();
    const whistle = source === 'whistle';
    if (whistle) {
      expect(act('day-whistle-23499')).toBeTruthy();
      expect(act('day-whistle-31000')).toBeTruthy();
      expect(act('day-whistle-25317')).toBeNull();
      expect(act('day-whistle-27000')).toBeTruthy();
      reload();
      expect(day().decoyAt).toBe(25.317);
      expect(act('day-copy')).toBeNull();
      expect(act('day-street')).toBeNull();
    }
    expect(act('day-follow')).toBeNull();
    expect(act('day-whistle-24000')).toBeTruthy();
    skip(6);
    if (source === 'lever') expect(act('day-block')).toBeNull();
    if (source === 'trail') expect(act('day-trail')).toBeNull();
    if (whistle) {
      expect(act('day-trail-left')).toBeNull();
      skip(1);
      expect(pursuitAction(day(), 23, -0.6, 1.6)).toBeUndefined();
      expect(act(pursuitAction(day(), 23, -0.6, -1.6)!)).toBeNull();
    } else {
      skip(6);
      expect(act(source === 'guard' ? 'day-learn' : 'day-hear')).toBeNull();
    }
    if (source === 'lever') expect(act('day-unblock')).toBeNull();
    reload();
    const [proof, bargain] = warehousePlans('lead', day().leadSource);
    const guard = source === 'guard';
    expect(proof[0]).toBe(guard ? 'records' : 'expose');
    expect(bargain[0]).toBe('trade');
    const s = newPayroll(proof[0]);
    const streetPoint = { x: -230, z: 0 };
    if (guard) {
      expect(warehouseTarget(s, streetPoint)).toBe(intakeRail);
      expect(payrollObjective(s)[0]).toContain('intake');
      stepPayroll(s, streetPoint, 0, 'KeyE');
      expect(s.caseOwner).toBe('intake');
      expect(payrollActions(s, intakeRail)[0].label).toContain('prison list');
      stepPayroll(s, intakeRail, 0, 'KeyE');
      expect(s.caseOwner).toBe('player');
      expect(payrollOutcome(s)).toBeUndefined();
    }
    expect(payrollActions(s, intakeRail)).toHaveLength(0);
    expect(warehouseTarget(s, streetPoint)).not.toBe(intakeRail);
    stepPayroll(s, warehouseApproach, 0, 'KeyE');
    expect(payrollOutcome(s)).toBeUndefined();
    stepPayroll(s, warehouseApproach, 0, 'KeyE');
    expect(payrollOutcome(s)).toBe('verified');
    const proofRoute = newRoute(s, day());
    expect(watchAuthorized(proofRoute)).toBe(true);
    expect(!!proofRoute.millGuard).toBe(source === 'lever' || whistle);
    expect(proofRoute.witness).toBe(guard ? undefined : 'Marcus’s witness');
    expect(s.freed).toBe(false);

    const deal = newPayroll(bargain[0], 4, undefined, false, day().leadSource);
    if (guard) {
      expect(warehouseTarget(deal, streetPoint)).toBe(intakeRail);
      expect(payrollObjective(deal)[0]).toContain('2 gold');
      stepPayroll(deal, warehouseApproach, 0, 'KeyE');
      expect(deal.load).toBe('sealed');
      stepPayroll(deal, intakeRail, 0, 'KeyE');
      expect(deal.caseOwner).toBe('player');
    }
    stepPayroll(deal, warehouseApproach, 0, 'KeyE');
    expect(deal.freed).toBe(false);
    if (guard) {
      const poor = { ...deal, gold: 1 };
      stepPayroll(poor, warehouseApproach, 0, 'KeyQ');
      expect(poor).toMatchObject({ freed: false, gold: 1, load: 'open' });
      stepPayroll(poor, warehouseApproach, 0, 'KeyE');
      expect(payrollOutcome(poor)).toBe('verified');
      expect(poor).toMatchObject({ freed: false, gold: 1, intakeGold: 0 });
      expect(
        payrollActions(deal, warehouseApproach).find((a) => a.key === 'KeyQ')?.label,
      ).toContain('2 gold');
    }
    stepPayroll(deal, warehouseApproach, 0, 'KeyQ');
    stepPayroll(deal, warehouseApproach, 0, 'KeyQ');
    expect(deal).toMatchObject({ gold: guard ? 2 : 4, intakeGold: guard ? 2 : 0 });
    expect(deal.freed).toBe(true);
    expect(payrollOutcome(deal)).toBe('passage');
    const tradeRoute = newRoute(deal, day());
    expect(watchAuthorized(tradeRoute)).toBe(false);
    expect(!!tradeRoute.millGuard).toBe(source === 'lever' || whistle);
    expect(tradeRoute.yardAlarm).toBeUndefined();
  },
);

test('the clerk cannot pass the list across the intake lane', () => {
  const s = newPayroll('records');
  stepPayroll(s, { x: -224.92, z: -2.4 }, 0, 'KeyE');
  expect(s.caseOwner).toBe('intake');
  stepPayroll(s, intakeRail, 0, 'KeyE');
  expect(s.caseOwner).toBe('player');
});

test('a rider who passed intake can still return and match the docket after opening the crate', () => {
  const s = newPayroll('records');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  expect(payrollOutcome(s)).toBeUndefined();
  expect(warehouseTarget(s, { x: -230, z: 0 })).toBe(intakeRail);
  stepPayroll(s, intakeRail, 0, 'KeyE');
  expect(payrollOutcome(s)).toBe('verified');
  expect(s.freed).toBe(false);
});

test.each([
  [6, 'watch', 2],
  [12, 'watch', 0],
  [12, 'mill', 2],
] as const)('Home at %i ticks gives grain to %s and keeps %i gold', (ticks, owner, gold) => {
  const { act, skip, road, day, reload, player } = street();
  expect(act('day-grain-watch')).toBeTruthy();
  for (const action of ['day-copy', 'day-street', 'day-home', 'day-lift', 'day-pay'] as const)
    expect(act(action)).toBeNull();
  const start = road().grainAge;
  skip(ticks);
  expect(road().impounded).toBe(ticks >= 10);
  expect(road().grainAge).toBe(start);
  expect(act(`day-grain-${owner}`)).toBeNull();
  expect(act('day-grain-watch')).toBeTruthy();
  expect(act('day-grain-mill')).toBeTruthy();
  skip(5);
  reload();
  expect(day().grainOrder).toBe(owner);
  expect(player().gold).toBe(gold);
  expect(road().grainAge).toBe(owner === 'watch' ? start + 4 : start);
  expect(road().millAge).toBe(owner === 'mill' ? 4 : 0);
  expect(road().gateAge > 10).toBe(owner === 'watch');
});

test.each([-1, 1] as const)(
  'pursuit from side %i closes that wheel, with a lever counter and recovery',
  (side) => {
    for (const response of ['flank', 'stop', 'miss']) {
      const { act, skip, day, reload } = street();
      expect(act('day-follow')).toBeNull();
      skip(5);
      expect(pursuitAction(day(), 21, -4.2, side)).toBeUndefined();
      expect(act(pursuitAction(day(), 21, -2, side)!)).toBeNull();
      expect(day().guardedSide).toBe(side);
      if (response === 'stop') expect(act('day-block')).toBeNull();
      skip(7);
      reload();
      expect(pursuitAction(day(), 28, -3.1, -side)).toBeUndefined();
      expect(pursuitAction(day(), 28, 0, 0)).toBeUndefined();
      const covered = pursuitAction(day(), 28, -0.68, side * 1.58);
      if (response === 'stop') {
        expect(act(covered!)).toBeNull();
        expect(act('day-unblock')).toBeNull();
      } else {
        expect(covered).toBeUndefined();
        expect(act(side === -1 ? 'day-hear-left' : 'day-hear-right')).toBeTruthy();
        expect(act('day-hear')).toBeTruthy();
        if (response === 'miss') {
          skip(3);
          expect(pursuitAction(day(), 31, -0.68, -side * 1.58)).toBeUndefined();
          expect(act('day-learn')).toBeNull();
        } else expect(act(pursuitAction(day(), 28, -0.68, -side * 1.58)!)).toBeNull();
      }
      reload();
      expect(warehousePlans('lead', day().leadSource)[0][0]).toBe(
        response === 'miss' ? 'records' : 'expose',
      );
    }
  },
);

for (const aid of ['cover', 'support'] as const)
  test(`the kitchen remembers ${aid} after a reload`, () => {
    const { act, day, reload } = street();
    expect(act(`day-turn-134:0:0:${aid}`)).toBeNull();
    reload();
    expect(day().turn?.aid).toBe(aid);
    expect(act('day-copy')).toBeNull();
    expect(act('day-street')).toBeNull();
  });

test('the kitchen turn survives replay, cannot be claimed twice and rejects off-street stops', () => {
  const { act, day, reload } = street();
  expect(act('day-turn-999:0:0')).toBeTruthy();
  expect(act('day-turn-120:-37:4')).toBeTruthy();
  expect(act('day-turn-120:80:45')).toBeNull();
  reload();
  expect(day().turn).toEqual({ travel: 1.2, across: 0.8, yaw: 0.45 });
  expect(act('day-turn-0:0:0')).toBeTruthy();
  expect(act('day-copy')).toBeNull();
  expect(act('day-street')).toBeNull();
});

for (const rescue of ['grain', 'hidden', 'covered'] as const)
  test(`the grain stop preserves the key, the pursuit and Marcus's ${rescue} outcome`, () => {
    const { skip, act, day, road, reload } = street();
    expect(act('day-turn-180:35:0')).toBeNull();
    expect(act('day-follow')).toBeNull();
    expect(act('day-key-100')).toBeTruthy();
    skip(8);
    expect(act('day-block')).toBeNull();
    skip(2);
    expect(act('day-hear')).toBeNull();
    expect(act('day-unlock-200')).toBeTruthy();
    reload();
    expect(day().keyTakenAt).toBeUndefined();
    if (rescue !== 'grain') {
      expect(act('day-key-300')).toBeNull();
      expect(act('day-key-400')).toBeTruthy();
      expect(act('day-unlock-500')).toBeTruthy();
      reload();
      expect(day().keyTakenAt).toBeCloseTo(26.3);
      skip(2);
      expect(act('day-unlock-210')).toBeNull();
      reload();
      expect(day().unlockedAt).toBeCloseTo(28.21);
      expect(act('day-cover-350')).toBeTruthy();
      skip(2);
      const t = 30.4;
      const guard = chasingGuard(day(), t);
      expect(canScreen(day(), t, guard.x - 0.8, guard.z)).toBe(false);
      expect(canScreen(day(), t, guard.x + 0.85, guard.z)).toBe(true);
      // A37, lock +1.65 s. She steps into the front shoulder of his charge.
      expect(canScreen(day(), 28.21 + 1.65, -235.7, 0.92)).toBe(true);
      expect(canScreen(day(), t, guard.x + 0.41, guard.z + 0.9)).toBe(false);
      expect(canScreen(day(), t, guard.x - 0.12, guard.z + 0.08)).toBe(false);
      for (let i = 0; i < 325; i++)
        expect(canScreen(day(), 28.21 + i / 90, -235.775, -0.114)).toBe(false);
      if (rescue === 'covered') expect(act('day-cover-400')).toBeNull();
      skip(3);
      expect(act('day-cover-0')).toBeTruthy();
      expect(escapePosition(day(), 40)).toMatchObject(
        rescue === 'covered' ? { x: -221.1, z: 5.5 } : { x: -242, z: 11.47 },
      );
    }
    expect(act('day-unblock')).toBeNull();
    reload();
    expect(road().blocked).toBe(false);
    expect(act('day-key-0')).toBeTruthy();
    expect(!!day().coveredAt).toBe(rescue === 'covered');
    const d = day();
    const payout = newPayroll(
      d.coveredAt !== undefined ? 'expose' : 'records',
      4,
      undefined,
      true,
      d.leadSource,
      d.turn,
      d.unlockedAt !== undefined,
    );
    expect(payout.freed).toBe(rescue !== 'grain');
    expect(payout.completed).toBe(rescue !== 'grain');
    expect(caseWitness(payout)).toBe(rescue === 'covered' ? 'Marcus’s witness' : undefined);
    if (rescue === 'covered') {
      stepPayroll(payout, warehouseApproach, 0, 'KeyE');
      const offer = payrollActions(payout, warehouseApproach).find((o) => o.key === 'KeyE');
      expect(offer?.detail).toContain('Marcus is free');
    }
  });

test('the prison trail clears the shafts on the same side as each approach', () => {
  let far = prisonBend({ x: -255.03, z: 1.805 })!;
  expect(far.z).toBeGreaterThan(3);
  expect(prisonBend({ x: -253.61, z: 2.81 })).toEqual(prisonBend(far));
  far = prisonBend(far)!;
  expect(far.z).toBeGreaterThan(4);
  expect(prisonBend(prisonBend(far)!)).toBeUndefined();
  const street = prisonBend({ x: -256.5, z: 1.23 })!;
  expect(street.z).toBeLessThan(0);
  expect(prisonBend(street)).toBeUndefined();
  expect(prisonBend({ x: -250, z: 1.8 })).toBeUndefined();
});

test('Marcus stops alongside intake even if Veyra never speaks to the guard', () => {
  const { skip, act, road, reload } = street();
  expect(act('day-follow')).toBeNull();
  skip(16);
  expect(road().parked).toBe(false);
  skip(1);
  expect(road()).toMatchObject({ parked: true, prisonX: intakeRail.x, atPrison: false });
  reload();
  skip(30);
  expect(road()).toMatchObject({ parked: true, prisonX: intakeRail.x, atPrison: true });
});

test('the blocked prison cart resumes on the road after reload and stays at intake', () => {
  const { skip, act, road, reload } = street();
  expect(act('day-follow')).toBeNull();
  skip(8);
  expect(act('day-block')).toBeNull();
  skip(30);
  reload();
  expect(road()).toMatchObject({ stopped: true, parked: false, prisonX: -234.4 });
  expect(act('day-unblock')).toBeNull();
  skip(8);
  reload();
  expect(road()).toMatchObject({ parked: true, prisonX: intakeRail.x });
});

test.each(['records', 'trade'] as const)(
  '%s keeps custody and the street clock across saves before and after the crate decision',
  (entry) => {
    const start = {
      x: intakeRail.x,
      z: intakeRail.z,
      hx: -235,
      hz: 1,
      facing: 0,
      horseHeading: 0,
      mounted: false,
      woods: {},
    };
    let state = newPayroll(entry, 4, undefined, false, 'guard');
    function reload(streetElapsed: number) {
      const save = { state, start, started: true, takeOnArrival: false, streetElapsed };
      const restored = restoreOperation(JSON.parse(JSON.stringify(save)), start);
      expect(restored.streetElapsed).toBe(streetElapsed);
      state = restored.state;
    }
    stepPayroll(state, intakeRail, 0, 'KeyE');
    reload(1.25);
    expect(state).toMatchObject({ caseOwner: 'player', freed: false, gold: 4 });
    stepPayroll(state, warehouseApproach, 0, 'KeyE');
    const decision = entry === 'trade' ? 'KeyQ' : 'KeyE';
    stepPayroll(state, warehouseApproach, 0, decision);
    reload(19.5);
    stepPayroll(state, warehouseApproach, 0, decision);
    expect(state).toMatchObject(
      entry === 'trade'
        ? { freed: true, gold: 2, intakeGold: 2, load: 'passage' }
        : { freed: false, gold: 4, intakeGold: 0, load: 'evidence' },
    );
  },
);

test('a departing escort cannot be rewound by delaying pursuit or loading the street', () => {
  const { act, skip, reload, day, road } = street();
  const leave = 'day-depart-aboard:lost:0:0:0:210';
  expect(act(leave)).toBeNull();
  expect(day().evidence).toBeUndefined();
  expect(road().prisonX).toBeCloseTo(-249.9);
  skip(18);
  reload();
  expect(act(leave)).toBeTruthy();
  expect(act('day-flour')).toBeTruthy();
  expect(act('day-follow')).toBeNull();
  // At the former roadside stop the escort is still approaching the bend.
  expect(road().parked).toBe(false);
  const before = road().prisonX;
  skip(9);
  reload();
  expect(road().prisonX).toBeGreaterThan(before);
  expect(road().parked).toBe(false);
  skip(94);
  reload();
  expect(road().precinct).toMatchObject({ x: -190, z: -149 });
  expect(road().parked).toBe(true);
  expect(act('day-trail')).toBeTruthy();
  expect(act('day-learn')).toBeNull();
  reload();
  expect(day().leadSource).toBe('guard');
});

test('escape and kitchen stock survive Continue without a second rescue or payment', () => {
  const { act, reload, day, player } = street();
  const gold = player().gold;
  expect(act('day-depart-escaped:flour:253:0:0:0')).toBeTruthy();
  expect(act('day-depart-escaped:flour:110:70:32:0')).toBeNull();
  reload();
  expect(act('day-follow')).toBeTruthy();
  expect(act('day-flour')).toBeNull();
  expect(act('day-flour')).toBeTruthy();
  expect(day().street?.flour).toBe(false);
  expect(day().releasedAt).toBeDefined();
  expect(day().stage).toBe('safe');
  expect(player().gold).toBe(gold);
  reload();
  expect(act('day-grain-watch')).toBeNull();
});

test('contact carries forward the witnessed side without releasing Marcus', () => {
  const { act, skip, reload, day, road } = street();
  expect(act('day-depart-rail-left:flour:0:0:0:207')).toBeTruthy();
  expect(act('day-depart-rail-left:lost:0:0:0:207')).toBeNull();
  expect(act('day-follow')).toBeNull();
  skip(12);
  reload();
  expect(day().releasedAt).toBeUndefined();
  expect(road().canHear).toBe(true);
  expect(act('day-hear-left')).toBeTruthy();
  expect(act('day-hear-right')).toBeNull();
  expect(day().leadSource).toBe('marcus');
});

test.each(['watch', 'mill', 'barricade', 'escort'] as const)(
  'an escape before the wagon carries into %s without granting a warehouse witness',
  entry => {
    const run = newPayroll(entry, 4, undefined, false, undefined, undefined, true);
    expect(run.freed).toBe(true);
    expect(run.crewWait).toBeUndefined();
    expect(run.crewTicks).toBeUndefined();
    expect(run.evidence).toBeUndefined();
  },
);

test('withdrawal keeps custody and spends the cart wage once, even across Continue', () => {
  const { act, skip, reload, day, road, player } = street();
  const gold = player().gold;
  expect(act('day-depart-aboard:lost:0:0:0:18')).toBeNull();
  expect(act('day-flour')).toBeTruthy();
  expect(act('day-lift')).toBeTruthy();
  skip(18);
  reload();
  // At the former roadside stop the escort is still approaching the bend.
  expect(road().parked).toBe(false);
  const before = road().prisonX;
  skip(10);
  reload();
  expect(road().prisonX).toBeGreaterThan(before);
  expect(road().parked).toBe(false);
  skip(94);
  reload();
  expect(road().precinct).toMatchObject({ x: -190, z: -149 });
  expect(road().parked).toBe(true);
  expect(player().gold).toBe(gold);
  expect(act('day-home')).toBeNull();
  expect(act('day-lift')).toBeNull();
  reload();
  expect(player().gold).toBe(gold + 8);
  expect(act('day-lift')).toBeTruthy();
  expect(act('day-pay')).toBeNull();
  reload();
  expect(act('day-pay')).toBeTruthy();
  expect(player().gold).toBe(gold - 2);
  expect(day().street).toMatchObject({ free: false, flour: false });
  expect(day().stage).toBe('safe');
  expect(act('day-grain-mill')).toBeNull();
  reload();
  expect(day().grainOrder).toBe('mill');
});

test('turn the driver back without double charging or earning two favors', () => {
  const { act, skip, day, reload, player } = street();
  for (const action of ['day-copy', 'day-street', 'day-home', 'day-lift', 'day-pay'] as const)
    expect(act(action)).toBeNull();
  skip(12);
  for (const order of ['watch','mill'] as const) {
    expect(act(`day-grain-${order}`)).toBeNull();
    expect(player().gold).toBe(0);
    skip(1);
    expect(act('day-grain-recall')).toBeNull();
  }
  expect(act('day-grain-watch')).toBeNull();
  skip(5);
  expect(act('day-grain-recall')).toBeTruthy();
  expect(act('day-grain-at:-22630:46')).toBeTruthy();
  expect(act('day-grain-at:-23086:100')).toBeNull();
  reload();
  expect(day().grainSaved).toBe('protected');
  skip(6);
  expect(act('day-grain-at:-23340:271')).toBeTruthy();
});

test.each([10, 22])('unloading recovery at tick %i preserves custody and the late deadline', (age) => {
  const { act, skip, day, reload, player } = street();
  for (const action of ['day-copy', 'day-street', 'day-home', 'day-lift', 'day-pay','day-grain-mill'] as const)
    expect(act(action)).toBeNull();
  skip(7);
  expect(act('day-grain-at:-22630:46')).toBeTruthy();
  expect(act('day-grain-at:-22574:-466')).toBeTruthy();
  skip(age-7);
  reload();
  expect(act('day-grain-at:-23340:271')).toBeTruthy();
  expect(!act('day-grain-at:-22574:-466')).toBe(age === 10);
  expect(act('day-grain-at:-22574:-466')).toBeTruthy();
  reload();
  expect(day().grainSaved).toBe(age === 10 ? 'recovered' : undefined);
  expect(day().arrestSeen).toBe(true);
  expect(player().gold).toBe(2);
});

test.each([[-23221,170,10],[-23086,100,5]])('idling at %i,%i cannot claim a sack after Continue', (x,z,age)=>{
  const {act,skip,day,reload}=street();
  for(const action of ['day-copy','day-street','day-home','day-lift','day-pay'] as const)
    expect(act(action)).toBeNull();
  expect(act(`day-grain-watch:${x}:${z}`)).toBeNull();
  skip(age);
  reload();
  expect(act(`day-grain-at:${x}:${z}`)).toBeTruthy();
  expect(day().grainSaved).toBeUndefined();
  expect(act(age===5?'day-grain-at:-23166:100':'day-grain-at:-23340:271')).toBeNull();
});

test('reading the family copy survives the street turn exactly once', () => {
  const { act, reload, day } = street();
  expect(act('day-copy')).toBeNull();
  const copy = day().evidence?.sources.kitchen;
  expect(copy).toBeDefined();
  expect(act('day-depart-aboard:lost:0:0:0:18')).toBeNull();
  reload();
  expect(day().evidence?.sources.kitchen).toBe(copy);
  expect(act('day-copy')).toBeTruthy();
});

test('walking past the posted order does not grant the service number', () => {
  const { act, reload, day } = street();
  expect(act('day-street')).toBeTruthy();
  expect(act('day-turn-0:0:0')).toBeNull();
  expect(act('day-street')).toBeNull();
  reload();
  expect(day().evidence).toBeUndefined();
});

test.each([
  ['day-turn-180:180:75', true],
  ['day-turn-180:0:0', false],
  ['day-turn-180:95:45', false],
  ['day-turn-0:0:0', false],
] as const)('%s opens early contact only when payroll escapes', (turn, early) => {
  const { act, day, road, skip, reload } = street();
  expect(act(turn)).toBeNull();
  expect(act('day-street')).toBeNull();
  expect(act('day-follow')).toBeNull();
  skip(2);
  reload();
  expect(road().earlyHearing).toBe(early);
  expect(pursuitAction(day(), 18, -0.68, 0)).not.toBe('day-hear-left');
  expect(pursuitAction(day(), 18, -0.68, -1.57) === 'day-hear-left').toBe(early);
  if (early) {
    expect(act('day-hear-left')).toBeNull();
    reload();
    expect(day().leadSource).toBe('marcus');
  }
});

test('missing the early wheel leaves the normal pursuit available', () => {
  const { act, road, skip } = street();
  expect(act('day-turn-180:180:75')).toBeNull();
  expect(act('day-street')).toBeNull();
  expect(act('day-follow')).toBeNull();
  skip(5);
  expect(road()).toMatchObject({ earlyHearing: false, canHear: false, canTrail: true });
});
