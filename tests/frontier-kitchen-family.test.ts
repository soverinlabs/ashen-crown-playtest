import { expect, test } from 'vitest';
import { deploy, resume } from '../src/frontier/flow/journal';
import { progress } from '../src/frontier/flow/progress';
import { SimBridge } from '../src/frontier/sim';
import type { HouseholdOrder } from '../src/sim/household';
import { recordYear, replayYear } from '../src/sim/year';

function kitchen() {
  let sim = new SimBridge(17, true, true);
  deploy(sim, 'Fair', 16, true);
  const order = (action: HouseholdOrder['action']) => sim.order({ type: 'household', action });
  for (const action of ['day-begin', 'day-home', 'day-lift', 'day-pay'] as const)
    expect(order(action)).toBeNull();
  function reload() {
    const saved = replayYear(recordYear(sim.year));
    sim = new SimBridge(17, true, true);
    resume(sim, saved);
    return sim.year;
  }
  return { order, reload, wait: (ticks: number) => sim.skip(ticks) };
}

test('a family served at the kitchen cannot ask again after a reload', () => {
  const { order, reload, wait } = kitchen();
  expect(order('day-family')).toMatch(/kitchen/);
  expect(order('day-share')).toBeNull();
  wait(10);
  expect(order('trade-71')).toBeNull();
  reload();
  expect(order('day-family')).toMatch(/already fed/);
  const saved = reload();
  expect(saved.household?.day?.familyAt).toBeUndefined();
  expect(saved.realms.player.food).toBe(6);
});

test.each(['day-family', 'day-release'] as const)(
  'packed bread covers %s first, then fruit can cover the other after a reload',
  (first) => {
    const { order, reload, wait } = kitchen();
    wait(36);
    expect(order('day-take')).toBeNull();
    wait(4);
    expect(order('day-family')).toMatch(/still walking/);
    const before = reload();
    expect(before.realms.player.food).toBe(6);
    wait(1);
    expect(order('day-list')).toBeNull();
    expect(order(first)).toBeNull();
    const after = reload();
    const firstAt = after.tick;
    expect(after.realms.player.food).toBe(2);
    const second = first === 'day-family' ? 'day-release' : 'day-family';
    expect(order(second)).toMatch(/4 food/);
    wait(40);
    expect(order('trade-71')).toBeNull();
    expect(order(first)).toBeTruthy();
    expect(order(second)).toBeNull();
    const saved = reload();
    expect(saved.household?.day).toMatchObject({
      stage: 'safe',
      bread: 'take',
      familyAt: first === 'day-family' ? firstAt : saved.tick,
      releasedAt: first === 'day-release' ? firstAt : saved.tick,
    });
    expect(saved.realms.player).toMatchObject({ food: 4, gold: 0 });
    expect(order('day-family')).toMatch(/already fed/);
    expect(order('day-release')).toMatch(/already free/);
    expect(order('day-share')).toBeTruthy();
    expect(reload().realms.player.food).toBe(4);
  },
);

test.each([
  ['marcus', 'day-share', { bread: 'share' }],
  ['family', 'day-take', { bread: 'take' }],
  ['work', 'day-share', { bread: 'share' }],
  ['leave', 'day-crew', { shipment: 'crew' }],
] as const)('choosing %s once saves guidance but still allows %s', (plan, action, result) => {
  const { order, reload, wait } = kitchen();
  const choice = `day-plan-${plan}` as const;
  expect(order(choice)).toBeNull();
  expect(order(choice)).toBeTruthy();
  wait(12);
  const saved = reload();
  expect(saved.household?.day?.plan).toBe(plan);
  expect(progress(saved).target).toBe('');
  expect(saved.household?.day?.bread).toBeUndefined();
  expect(saved.household?.day?.shipment).toBeUndefined();
  expect(saved.realms.player).toMatchObject({ gold: 2, food: 0 });
  expect(order(choice)).toBeTruthy();
  expect(order(plan === 'family' ? 'day-plan-marcus' : 'day-plan-family')).toBeTruthy();
  expect(order(action)).toBeNull();
  const changed = reload();
  expect(changed.household?.day).toMatchObject({ plan, ...result });
  expect(changed.realms.player.gold).toBe(action === 'day-crew' ? 0 : 2);
});

test('an unavailable delivery leaves the guidance choice open', () => {
  const { order, reload } = kitchen();
  expect(order('trade-71')).toBeNull();
  expect(order('day-plan-work')).toMatch(/No delivery/);
  expect(reload().household?.day?.plan).toBeUndefined();
  expect(order('day-plan-family')).toBeNull();
  expect(reload().household?.day?.plan).toBe('family');
});

test.each(['day-share', 'day-take', 'day-baker'] as const)(
  'a late plan cannot override %s after reload',
  (action) => {
    const { order, reload } = kitchen();
    expect(order(action)).toBeNull();
    reload();
    expect(order('day-plan-leave')).toBeTruthy();
    expect(reload().household?.day?.plan).toBeUndefined();
  },
);

test('reconsidering packed bread survives reload without moving or duplicating food', () => {
  const { order, reload, wait } = kitchen();
  expect(order('day-redirect')).toBeTruthy();
  expect(order('day-take')).toBeNull();
  for (const forFamily of [true, false, true]) {
    expect(order('day-redirect')).toBeNull();
    const state = reload();
    expect(state.household!.day!.forFamily).toBe(forFamily);
    expect(state.realms.player.food).toBe(6);
  }
  wait(5);
  expect(order('day-family')).toBeNull();
  expect(order('day-redirect')).toBeTruthy();
  expect(reload().realms.player.food).toBe(2);
});

test.each([false, true])('Marcus remembers only the account he heard (fed first %s)', (fed) => {
  const { order, reload, wait } = kitchen();
  expect(order('day-reunite')).toBeTruthy();
  expect(order('day-take')).toBeNull();
  wait(36);
  expect(order('trade-71')).toBeNull();
  if (fed) expect(order('day-family')).toBeNull();
  expect(order('day-list')).toBeNull();
  expect(order('day-release')).toBeNull();
  wait(14);
  expect(order('day-reunite')).toBeTruthy();
  wait(1);
  const before = reload();
  expect(order('day-reunite')).toBeNull();
  const told = reload();
  expect(told.household!.day!.reunion).toEqual({ at: before.tick, home: 'safe', fed });
  expect(told.household!.report).toMatch(fed ? /seat/ : /find food/);
  expect(told.realms.player.food).toBe(before.realms.player.food);
  if (!fed) expect(order('day-family')).toBeNull();
  expect(order('day-reunite')).toBeTruthy();
  const after = reload();
  expect(after.household!.day!.reunion).toEqual(told.household!.day!.reunion);
  expect(after.realms.player.food).toBe(4);
});
