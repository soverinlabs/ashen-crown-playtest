import { expect, test } from 'vitest';
import {
  cartWage,
  streetCues,
  saveKitchen,
  warehouseChoices,
} from '../src/frontier/flow/firstSteps';
import { deploy, resume } from '../src/frontier/flow/journal';
import { SimBridge } from '../src/frontier/sim';
import { approachElapsed, crossingSeconds } from '../src/sim/ardea';
import type { HouseholdOrder } from '../src/sim/household';
import { recordYear, replayYear } from '../src/sim/year';

function opening() {
  const sim = new SimBridge(17, true, true);
  deploy(sim, 'Fair', 16, true);
  const order = (action: HouseholdOrder['action']) => sim.order({ type: 'household', action });
  expect(order('day-begin')).toBeNull();
  return { sim, order };
}

test('clearing Ardea’s gate still leaves a distinct decision at South Hollow', () => {
  const passage = streetCues.deal;
  expect(passage.join(' ')).toContain('Ardea’s gate');
  for (const [key, title, benefit, cost] of warehouseChoices.passage)
    expect([title, benefit, cost].join(' '), key).toContain('South Hollow');
});

test('the kitchen guidance quotes the wage before the officer’s price', () => {
  const { sim, order } = opening();
  const gold = () => sim.year.realms.player.gold;
  const start = gold();
  expect(order('day-home')).toBeNull();
  expect(order('day-pay')).toBeTruthy();
  expect(gold()).toBe(start);
  expect(order('day-lift')).toBeNull();
  const earned = gold();
  expect(cartWage).toContain(`Earn ${earned - start} gold`);
  expect(order('day-pay')).toBeNull();
  expect(saveKitchen).toBe(`pay the officer ${earned - gold()} gold`);
});

test('refusing the deal keeps the arrest clock and requires earning the kitchen payment once', () => {
  const { sim, order } = opening();
  expect(order('day-bargain')).toBeTruthy();
  expect(order('day-deal')).toBeNull();
  const began = sim.year.tick;
  sim.skip(14);
  expect(order('day-bargain')).toBeNull();
  expect(order('day-bargain')).toBeTruthy();
  expect(order('day-accept')).toBeTruthy();
  expect(order('day-pay')).toBeTruthy();
  const copy = new SimBridge(17, true, true);
  resume(copy, replayYear(recordYear(sim.year)));
  expect(copy.year.household?.day).toEqual({ stage: 'home', began });
  expect(copy.year.realms.player.gold).toBe(4);
  for (const action of ['day-lift', 'day-pay'] as const)
    expect(copy.order({ type: 'household', action })).toBeNull();
  expect(copy.order({ type: 'household', action: 'day-pay' })).toBeTruthy();
  const saved = replayYear(recordYear(copy.year));
  expect(saved.household?.day).toMatchObject({ stage: 'safe', began });
  expect(saved.realms.player.gold).toBe(2);
});

test('accepting the officer’s terms closes the kitchen bargain', () => {
  const { order } = opening();
  expect(order('day-deal')).toBeNull();
  expect(order('day-accept')).toBeNull();
  expect(order('day-bargain')).toBeTruthy();
  expect(order('day-clear')).toBeNull();
  expect(order('day-bargain')).toBeTruthy();
});

test('choosing passage after the cart keeps one wage and requires moving the wagon', () => {
  const { sim, order } = opening();
  expect(order('day-pass')).toBeTruthy();
  expect(order('day-home')).toBeNull();
  expect(order('day-pass')).toBeTruthy();
  expect(order('day-lift')).toBeNull();
  expect(order('day-accept')).toBeTruthy();
  const began = sim.year.tick;
  sim.skip(9);
  expect(order('day-pass')).toBeNull();
  expect(sim.year.household?.day).toMatchObject({ stage: 'move', began, acceptedAt: began + 9 });
  expect(sim.year.realms.player.gold).toBe(12);
  for (const action of ['day-pass', 'day-lift', 'day-bargain', 'day-pay', 'day-clear'] as const)
    expect(order(action)).toBeTruthy();
  expect(order('day-grip')).toBeNull();
  expect(order('day-push-40')).toBeNull();
  const copy = new SimBridge(17, true, true);
  resume(copy, replayYear(recordYear(sim.year)));
  expect(copy.order({ type: 'household', action: 'day-lift' })).toBeTruthy();
  for (const cm of [80, 120, 160, 200, 240, 280, 300])
    expect(copy.order({ type: 'household', action: `day-push-${cm}` })).toBeNull();
  expect(copy.order({ type: 'household', action: 'day-pay' })).toBeTruthy();
  expect(copy.order({ type: 'household', action: 'day-lift' })).toBeTruthy();
  const saved = replayYear(recordYear(copy.year));
  expect(saved.household?.day).toMatchObject({ stage: 'passage', began, wagonCm: 300 });
  expect(saved.realms.player.gold).toBe(12);
});

test.each([
  [0, 23],
  [8, 15],
  [18, 5],
  [45, 5],
])(
  'Helena walks during the wagon job for %i seconds and needs %i more after clearance',
  (approach, wait) => {
    const { sim, order } = opening();
    expect(order('day-deal')).toBeNull();
    sim.skip(8);
    expect(order('day-accept')).toBeNull();
    sim.skip(approach);
    expect(approachElapsed(sim.year.household!.day!, sim.year.tick)).toBe(23 - wait);
    expect(order('day-clear')).toBeNull();
    sim.skip(4);
    const saved = replayYear(recordYear(sim.year));
    expect(crossingSeconds(saved.household!.day!)).toBe(wait);
    expect(crossingSeconds({ stage: 'passage', began: 0, resolved: 10 })).toBe(23);
  },
);

test('inspection preserves an undecided street on reload without replaying the arrest', () => {
  const { sim, order } = opening();
  expect(order('day-street')).toBeTruthy();
  expect(order('day-copy')).toBeNull();
  expect(order('day-street')).toBeNull();
  expect(order('day-street')).toBeTruthy();
  sim.skip(50);
  const save = recordYear(sim.year);
  for (const stage of ['home', 'deal', 'follow'] as const) {
    const copy = new SimBridge(17, true, true);
    resume(copy, replayYear(save));
    expect(copy.year.household?.day).toMatchObject({
      stage: 'choice',
      arrestSeen: true,
      evidence: { sources: { kitchen: 417 } },
    });
    expect(copy.year.realms.player.gold).toBe(4);
    expect(copy.order({ type: 'household', action: `day-${stage}` })).toBeNull();
    expect(copy.year.household?.day).toMatchObject({ stage, began: copy.year.tick });
    expect(copy.order({ type: 'household', action: 'day-street' })).toBeTruthy();
  }
});
