import { expect, test } from 'vitest';
import { bind, deploy, resume, unbind, type Binding } from '../src/frontier/flow/journal';
import { SimBridge } from '../src/frontier/sim';
import type { HouseholdOrder } from '../src/sim/household';
import { aidReason, canClaim, workshopOffer } from '../src/sim/trades';

function play(saved?: string) {
  const s = new SimBridge(17, true, true);
  if (saved) resume(s, unbind(saved).year);
  else deploy(s, 'Fair', 16, true);
  return {
    order: (action: HouseholdOrder['action']) => s.order({ type: 'household', action }),
    save: () =>
      bind(s.year, {
        lesson: { hunt: {} },
        groups: [],
        assigned: [],
        selected: [],
        unpaid: [],
        ordered: false,
      } as Binding),
    h: s.year.household!,
    r: s.year.realms.player,
  };
}

test('a paid hamlet purchase can supply another town, then be repaid once after reload', () => {
  const a = play();
  expect(a.order('workshop-323')).toBeNull();
  const b = play(a.save());
  const { gold, food, timber, word } = b.r;
  expect(b.order('aid-0')).toBeNull();
  expect(b.r).toMatchObject({ gold, food, timber: timber! - 2 });
  const c = play(b.save());
  expect(c.r.word).toBe(word + 1);
  expect(c.h).toMatchObject({ aided: [0], aidFrom: 0, workshops: [323, 0] });
  expect(c.order('workshop-0')).toBeTruthy();
  expect(c.order('aid-0')).toBeTruthy();
  expect(c.order('workshop-19')).toBeNull();
  expect(c.order('aid-16')).toBeTruthy();
  expect(c.order('claim-14')).toBeNull();
  const d = play(c.save());
  expect(d.h.aidFrom).toBeUndefined();
  expect(d.h).toMatchObject({ aided: [0], claimed: [14], workshops: [323, 0, 19, 14] });
  expect(d.r).toMatchObject({ gold: gold - 2, food: food + 4, timber });
  expect(d.order('claim-46')).toBeTruthy();
  expect(d.order('workshop-14')).toBeTruthy();
  expect(d.order('aid-16')).toBeNull();
  expect(d.r.word).toBe(word + 1);
  expect(d.order('claim-14')).toBeTruthy();
  expect(d.order('claim-36')).toBeNull();
  expect(play(d.save()).h).toMatchObject({ aided: [0, 16], claimed: [14, 36] });
});

test('invalid, same-town, insufficient, and over-cap transfers leave the receipt available', () => {
  const { order, h, r } = play();
  r.stone = 0;
  for (const action of ['aid--1', 'aid-320', 'aid-0.5', 'aid-14', 'aid-10', 'claim-14'] as const)
    expect(order(action)).toBeTruthy();
  expect(h.workshops).toBeUndefined();
  r.stone = 2;
  r.gold = 500;
  expect(order('aid-10')).toBeNull();
  expect(r.stone).toBe(0);
  expect(order('claim-14')).toBeTruthy();
  expect(order('claim-19')).toBeTruthy();
  expect(order('claim-9999')).toBeTruthy();
  r.food = 497;
  expect(order('claim-46')).toBeTruthy();
  expect(h.workshops).toEqual([10]);
  r.gold = 0;
  r.food = 496;
  expect(order('claim-46')).toBeNull();
  expect(r).toMatchObject({ food: 500, gold: 0 });
});

test('salt workers cannot consume the reserved catch', () => {
  const { order, h, r } = play();
  expect(order('cart-lift')).toBeNull();
  expect(order('aid-7')).toMatch(/Keep 6/);
  expect(h.aided).toBeUndefined();
  expect(order('workshop-14')).toBeNull();
  expect(order('aid-7')).toBeNull();
  expect(r.food).toBe(6);
  expect(order('trade-bake')).toBeNull();
});

test('only demand sites ask for help and only another settlement can repay them', () => {
  for (let id = 0; id < 1500; id++) {
    const offer = workshopOffer(id);
    expect(!!aidReason(id)).toBe((offer?.count ?? 0) < 0);
    expect(canClaim(id, 0)).toBe(offer?.item === 'food' && offer.count === 4);
  }
  for (const from of [undefined, 10, 14, -1, 320]) expect(canClaim(14, from)).toBe(false);
});

test('a favor always has an unspent destination, even when just one shop remains', () => {
  const { order, h, r } = play();
  r.timber = 2;
  h.workshops = Array.from({ length: 1500 }, (_, i) => i).filter((id) => canClaim(id, 0));
  expect(order('aid-0')).toMatch(/No other town/);
  expect(r.timber).toBe(2);
  const last = h.workshops.pop()!;
  expect(order('aid-0')).toBeNull();
  expect(order(`workshop-${last}`)).toMatch(/last shop/);
  expect(order(`claim-${last}`)).toBeNull();
});
