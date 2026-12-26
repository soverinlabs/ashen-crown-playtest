import { expect, it } from 'vitest';
import {
  canHoldPost,
  harborActions,
  harborObjective,
  harborSites,
  newHarbor,
  stepHarbor,
  type Harbor,
} from '../src/sim/harbor-operation';
import { newPayroll } from '../src/sim/payroll';
import { newRoute, stepRoute, watchFork } from '../src/sim/route-operation';
import {
  bell,
  gate,
  newSignal,
  signalActions,
  stepSignal,
  watchPost,
} from '../src/sim/south-hollow';

const E = 'KeyE',
  F = 'KeyF';

function arrive(cargo: 'merchant' | 'watch', gold = 4) {
  const route = newRoute({
    ...newPayroll('expose', gold),
    load: gold === 12 ? 'passage' : 'evidence',
  });
  route.result = cargo;
  route.pass = cargo === 'merchant' ? 'river' : 'escort';
  const signal = newSignal(route);
  // Public proof leaves the Watch free. A quiet escort assigned to the gate cannot split.
  stepSignal(signal, bell, 0, cargo === 'watch' ? E : F);
  stepSignal(signal, gate, 2, cargo === 'merchant' ? E : F);
  expect(signal.outcome).toBe(cargo === 'merchant' ? 'families' : 'both');
  return newHarbor(signal);
}

function order(h: Harbor, key: string) {
  const offer = harborActions(h).find((a) => a.key === key)!;
  expect(offer).toBeDefined();
  stepHarbor(h, 20, key);
  return offer.label + ' ' + offer.detail;
}

it('trades the prison route for family passage only at the cost of the prisoners', () => {
  const h = arrive('merchant');
  expect(canHoldPost(h, 'quay')).toBe(false);
  expect(canHoldPost(h, 'signal')).toBe(false);
  order(h, E);
  const rescue = structuredClone(h);
  const bargain = order(h, F);
  expect(bargain).toMatch(/famil/i);
  expect(bargain).toMatch(/prison|Marcus/i);
  expect(bargain).not.toMatch(/8 gold/i);
  expect(h.gold).toBe(4);
  order(h, E);
  expect(h).toMatchObject({
    city: 'Army',
    captive: true,
    rescued: false,
    boarded: true,
    sail: true,
    gold: 4,
  });
  order(rescue, E);
  order(rescue, E);
  expect(rescue).toMatchObject({
    city: 'Army',
    captive: false,
    rescued: true,
    boarded: false,
    sail: true,
    gold: 4,
  });
});

it.each([
  [F, 'signal', 'Watch'],
  [E, 'quay', 'Army'],
] as const)(
  'intercepting with the armed Watch after %s leaves the %s to the %s',
  (key, post, city) => {
    const h = arrive('watch');
    expect(h.captive).toBe(true);
    order(h, key);
    expect(h.secured).toBe(post);
    order(h, E);
    order(h, E);
    expect(h).toMatchObject({ city, rescued: true, captive: false, boarded: false });
    if (post === 'signal') expect(h.sail).toBe(true);
  },
);

it.each([
  [E, 'signal'],
  [F, 'quay'],
] as const)('a failed %s order names the fallback %s and explains Marcus’s fate', (key, post) => {
  const h = arrive('merchant', 12);
  order(h, key);
  expect(h.secured).toBeNull();
  expect(h.claim).toBe(post);
  expect(h.message.toLowerCase()).toContain(post);
  expect(order(h, F)).toContain('Marcus');
  order(h, E);
  expect(h).toMatchObject({ captive: post === 'signal', boarded: true, gold: 4 });
});

it('trades a missed diversion for family seats when the pilot fare is already covered', () => {
  const route = newRoute({ ...newPayroll('expose', 12), load: 'passage' });
  route.result = 'army';
  route.pass = 'army';
  const h = newHarbor({ ...newSignal(route), alarm: true, outcome: 'families' });
  order(h, E);
  const rescue = structuredClone(h);
  expect(order(h, F)).toContain('family passage');
  expect(h.gold).toBe(12);
  expect(order(h, E)).toContain('8 gold');
  order(rescue, E);
  order(rescue, E);
  expect(h).toMatchObject({ city: 'Army', boarded: true, rescued: false, gold: 4 });
  expect(rescue).toMatchObject({ city: 'Army', boarded: false, rescued: true, gold: 4 });
});

function armedWatch(gold: number, entry: 'watch' | 'barricade' = 'watch') {
  const route = newRoute({ ...newPayroll(entry, gold), load: 'evidence', caseOwner: 'player' });
  Object.assign(route, { loaded: true, carrying: true, cargo: { ...watchFork } });
  stepRoute(route, watchFork, 0, F);
  expect(route.pass).toBe('escort');
  return newSignal(route);
}

it('dispatch earns an intercept order without forcing a rescue or offering an empty defense', () => {
  const s = armedWatch(2);
  stepSignal(s, bell, 0, 'Digit1');
  stepSignal(s, gate, 0, F);
  const h = newHarbor(s);
  const quay = structuredClone(h);
  order(quay, E);
  expect(harborActions(quay).map((a) => a.key)).toEqual([E, F]);
  order(h, F);
  expect(harborActions(h)).toMatchObject([
    { key: E, label: 'Intercept Marcus’s guards', target: harborSites.lane },
  ]);
  expect(harborObjective(h)[0]).toContain('without giving up the port');
  const waiting = structuredClone(h);
  stepHarbor(h, 30, F);
  expect(h).toEqual(waiting);
  stepHarbor(h, 0.5, E);
  expect(h.ally).toMatchObject({ target: 'lane', moving: true });
  expect(harborActions(h)).toEqual([]);
  expect(h.message).toContain('Two Watch guards hold the signal');
  stepHarbor(h, 1, F);
  expect(h.order).toBe(E);
  expect(h.rescued).toBe(false);
  stepHarbor(h, 20);
  expect(h).toMatchObject({ phase: 'settle', secured: 'signal', rescued: true, captive: false });
  expect(harborActions(h).map((a) => a.key)).toEqual([E, F]);
  order(h, E);
  expect(h).toMatchObject({ city: 'Watch', sail: true, boarded: false, gold: 2 });
  expect(newHarbor(s)).toMatchObject({ phase: 'deploy', order: null, rescued: false });
});

it('the same escort still leaves a real choice when the families need the berth', () => {
  const s = armedWatch(10);
  stepSignal(s, bell, 0, 'Digit1');
  stepSignal(s, gate, 2, 'KeyG');
  const h = newHarbor(s);
  order(h, F);
  const rescue = structuredClone(h);
  expect(harborActions(h).map((a) => a.key)).toEqual([E, F]);
  expect(order(h, F)).toMatch(/families.*Marcus/);
  order(h, E);
  order(rescue, E);
  order(rescue, E);
  expect(h).toMatchObject({ city: 'Watch', rescued: false, boarded: true });
  expect(rescue).toMatchObject({ city: 'Watch', rescued: true, boarded: false });
});

it.each([2, 10])(
  'one quiet Watch escort can guard either the gate or the signal with %i gold',
  (gold) => {
    const start = armedWatch(gold);
    const post = signalActions(start, bell).find((a) => a.key === 'Digit1');
    expect(post?.target).toBe(watchPost);
    expect(post?.detail).toContain('8 gold');
    stepSignal(start, gate, 0, 'Digit1');
    expect(start.alarm).toBeNull();
    for (const dispatch of [false, true]) {
      const signal = structuredClone(start);
      stepSignal(signal, bell, 0, dispatch ? 'Digit1' : F);
      stepSignal(signal, bell, 0, dispatch ? F : 'Digit1');
      expect(signal.escortOrder).toBe(dispatch ? 'signal' : 'gate');
      expect(signal.alarm).toBe(false);
      const escort = signalActions(signal, gate).find((a) => a.key === 'KeyG');
      expect(escort?.cost).toBe(dispatch ? (gold >= 8 ? 8 : undefined) : 0);
      stepSignal(signal, gate, 2, 'KeyG');
      if (dispatch && gold < 8) {
        expect(signal.outcome).toBeNull();
        stepSignal(signal, gate, 0, F);
      }
      expect(signal.outcome).toBe(dispatch && gold < 8 ? 'proof' : 'both');
      const harbor = newHarbor(signal);
      expect(harbor.gold).toBe(dispatch && gold >= 8 ? gold - 8 : gold);
      order(harbor, F);
      const interception = order(harbor, E);
      expect(interception).toContain(dispatch ? 'hold' : 'undefended');
      order(harbor, E);
      expect(harbor).toMatchObject({
        city: dispatch ? 'Watch' : 'Army',
        rescued: true,
        captive: false,
        boarded: false,
      });
    }
  },
);

it('a merchant seal cannot deploy the Watch, and neighbors leave the escort free', () => {
  const signal = armedWatch(2, 'barricade');
  const merchant = newSignal({ ...signal.route, result: 'merchant', pass: 'river' });
  for (const s of [signal, merchant]) {
    stepSignal(s, bell, 0, 'Digit1');
    expect(s.alarm).toBeNull();
    expect(s.escortOrder).toBeNull();
  }
  stepSignal(signal, bell, 0, F);
  stepSignal(signal, gate, 2, 'KeyG');
  const h = newHarbor(signal);
  order(h, F);
  order(h, E);
  expect(h.secured).toBe('signal');
  expect(h.gold).toBe(2);
});
