import { groupOrder } from '../src/frontier/flow/muster';
import { standing as outfit } from '../src/frontier/ride/gear';
import { standing } from '../src/sim/authority';
import { expect, test } from 'vitest';
import { SimBridge } from '../src/frontier/sim';
import { deploy, resume } from '../src/frontier/flow/journal';
import { progress } from '../src/frontier/flow/progress';
import { choices } from '../src/frontier/flow/watch';
import { recordYear, replayYear } from '../src/sim/year';
import type { HouseholdOrder } from '../src/sim/household';

function opening() {
  const s = new SimBridge(17, true, true);
  deploy(s, 'Fair', 16, true);
  const y = s.year;
  const order = (action: HouseholdOrder['action']) => s.order({ type: 'household', action });
  return { s, y, h: y.household!, r: y.realms.player, order };
}
test.each(['cart-pay', 'cart-lift', 'cart-steal', 'cart-leave', 'cart-proof'] as const)(
  'cart outcome %s sticks',
  (action) => {
    const { s, y, r, order } = opening();
    expect(progress(y).target).toBe('fish');
    expect(order('cart-proof')).toBeTruthy();
    if (action === 'cart-proof') {
      expect(order('cart-check')).toBeNull();
      expect(progress(y).target).toBe('office');
      expect(choices(y, 'office').map((c) => c.key)).toContain('U');
    }
    expect(order(action)).toBeNull();
    expect(order('cart-steal')).toBeTruthy();
    expect(r.gold).toBe(action === 'cart-pay' ? 8 : action === 'cart-steal' ? 18 : 12);
    expect(r.food).toBe(action === 'cart-lift' ? 6 : 0);
    expect(!order('partner')).toBe(action === 'cart-proof' || action === 'cart-pay');
    if (action === 'cart-steal') {
      expect(order('invest')).toMatch(/theft/);
      expect(order('escort')).toMatch(/theft/);
      expect(r.gold).toBe(18);
    }
    s.skip(3);
    const copy = new SimBridge();
    resume(copy, replayYear(recordYear(y)));
    expect(copy.year.household?.cart).toBe(action);
    expect(copy.year.realms.player.gold).toBe(r.gold);
  },
);
test('trade validates stock, address and shared stock on both doors', () => {
  const { order, r, y } = opening();
  r.timber = 0;
  const gold = r.gold;
  expect(order('trade-2')).toBeTruthy();
  expect(order('trade-15')).toBeTruthy();
  expect(order('trade-104')).toBeTruthy();
  expect(order('trade-0')).toBeNull();
  expect(order('trade-0')).toBeTruthy();
  expect(choices(y, 'trade-0')).toHaveLength(0);
  expect(order('trade-2')).toBeNull();
  expect(r.gold).toBe(gold - 1);
  expect(order('courier')).toBeNull();
  expect(order('cart-pay')).toBeTruthy();
  expect(progress(y).target).toBe('fenacre');
});

test.each(['cart-lift', 'trade-1', 'trade-60'] as const)(
  'a meal from %s unlocks clothing without authority',
  (source) => {
    const { order, r, y, h, s } = opening();
    expect(order('trade-meal')).toMatch(/6 food/);
    expect(order(source)).toBeNull();
    const trust = r.word;
    const gold = r.gold;
    expect(choices(y, 'trade-5').map((c) => c.key)).toEqual(['J', 'Y']);
    expect(order('trade-meal')).toBeNull();
    expect(order('trade-5')).toBeTruthy();
    expect(order('trade-meal')).toBeTruthy();
    expect([r.word, r.food, r.gold]).toEqual([trust + 1, 0, gold]);
    expect(h.sharedMeal).toBe(true);
    expect(h.lunchAt).toBe(y.tick);
    expect(outfit(y)).toBe(1);
    expect(standing(y)).toMatchObject({ known: false, lead: false });
    s.skip(3);
    const copy = new SimBridge();
    resume(copy, replayYear(recordYear(y)));
    expect(copy.year.household?.sharedMeal).toBe(true);
    expect(copy.year.household?.lunchAt).toBe(h.lunchAt);
    expect(choices(copy.year, 'trade-5')).toMatchObject([
      { key: 'J', order: { action: 'courier' } },
    ]);
    expect(copy.order(choices(copy.year, 'trade-5')[0].order)).toBeNull();
    expect(progress(copy.year).target).toBe('fenacre');
  },
);
test('selling the catch closes the kitchen without awarding the cloak', () => {
  const { order, r, y } = opening();
  expect(order('cart-lift')).toBeNull();
  const gold = r.gold;
  expect(order('trade-sale')).toBeNull();
  expect(y.household?.lunchAt).toBe(y.tick);
  expect(order('trade-meal')).toBeTruthy();
  expect([r.gold, r.food, outfit(y)]).toEqual([gold + 4, 0, 0]);
});

test('the dock crew can vouch for Veyra but cannot erase a theft', () => {
  const { order, r, s, y, h } = opening();
  expect(order('cart-lift')).toBeNull();
  expect(order('partner')).toBeTruthy();
  expect(order('trade-meal')).toBeNull();
  expect(progress(y).target).toBe('fish');
  const before = r.gold;
  expect(order('partner')).toBeNull();
  expect(r.gold).toBe(before);
  s.skip(31);
  expect(h.freight?.earned).toBe(3);
  expect(r.gold).toBe(before + 3);
  const thief = opening();
  for (const action of ['cart-steal', 'trade-1', 'trade-meal'] as const)
    expect(thief.order(action)).toBeNull();
  expect(thief.order('partner')).toMatch(/theft/);
});

test('a broke worker can earn backing, while selling only covers half the deposit', () => {
  for (const share of [false, true]) {
    const { order, r, y, s } = opening();
    for (let i = 0; i < 3; i++) expect(order('store-gold')).toBeNull();
    expect(r.gold).toBe(0);
    expect(order('cart-pay')).toMatch(/4 gold/);
    expect(order('cart-lift')).toBeNull();
    expect(order(share ? 'trade-meal' : 'trade-sale')).toBeNull();
    expect(order('invest')).toMatch(/8 gold/);
    if (share) {
      expect(order('partner')).toBeNull();
      s.skip(31);
      expect(r.gold).toBe(3);
    } else {
      expect(order('partner')).toMatch(/mail/);
      expect(r.gold).toBe(4);
      expect(order('take-gold')).toBeNull();
      expect(order('invest')).toBeNull();
      expect(r.gold).toBe(1);
    }
    expect(replayYear(recordYear(y)).realms.player.gold).toBe(r.gold);
  }
});
test('one catch buys either a full oven or lunch, even after reloading', () => {
  const { s, y, r, order } = opening();
  expect(order('trade-bake')).toBeTruthy();
  expect(order('cart-lift')).toBeNull();
  expect(choices(y, 'trade-1').map((c) => c.key)).toContain('Y');
  expect(order('trade-bake')).toBeNull();
  expect([r.gold, r.food]).toEqual([19, 0]);
  s.skip(3);
  const copy = new SimBridge();
  resume(copy, replayYear(recordYear(y)));
  expect(copy.year.household?.baked).toBe(true);
  for (const action of ['trade-bake', 'trade-1', 'trade-meal', 'trade-sale', 'partner'] as const)
    expect(copy.order({ type: 'household', action })).toBeTruthy();
  expect(copy.year.realms.player.gold).toBe(19);
});
test.each(['trade-sale', 'trade-meal', 'trade-1'] as const)(
  '%s precludes baking the catch',
  (action) => {
    const { order } = opening();
    expect(order('cart-lift')).toBeNull();
    expect(order(action)).toBeNull();
    expect(order('trade-bake')).toBeTruthy();
  },
);
test.each(['trade-bake', 'trade-meal', 'trade-sale'] as const)(
  'after %s a second buyer pays on arrival only',
  (action) => {
    const { s, order, y, h } = opening();
    expect(order('cart-lift')).toBeNull();
    expect(order(action)).toBeNull();
    expect(order('restock')).toBeTruthy();
    expect(order('invest')).toBeNull();
    expect(choices(y, 'fish').some((c) => c.label.includes('next catch'))).toBe(true);
    expect(order('restock')).toBeNull();
    expect(order('trade-1')).toBeTruthy();
    expect(order('restock')).toBeTruthy();
    s.skip(4);
    const copy = new SimBridge();
    resume(copy, replayYear(recordYear(y)));
    expect(copy.year.household?.restock).toBe('promised');
    copy.skip(30);
    expect(copy.year.household?.restock).toBe('delivered');
    expect(copy.year.household?.freight?.earned).toBe(action === 'trade-bake' ? 7 : 8);
    s.skip(80);
    expect(h.freight?.earned).toBe(action === 'trade-bake' ? 12 : 13);
    expect(order('restock')).toBeTruthy();
  },
);
test('a closed bridge delays both the dinner and its payment', () => {
  const { order, s, y, h, r } = opening();
  for (const action of ['cart-lift', 'trade-bake', 'invest', 'dispatch', 'unload'] as const)
    expect(order(action)).toBeNull();
  y.bridge = { crossing: -14, closes: y.tick + 10, opens: y.tick + 50 };
  s.skip(35);
  expect(h.freight?.blocked).toMatch(/closed/);
  expect(h.lunchAt).toBeUndefined();
  expect(r.gold).toBe(11);
  s.skip(21);
  expect(h.lunchAt).toBe(y.tick - 6);
  expect(r.gold).toBe(18);
});

test.each(['trade-bake', 'trade-meal'] as const)(
  'physical delivery after %s survives interruption and pays once',
  (action) => {
    const { s, order, y, h } = opening();
    expect(order('unload')).toBeTruthy();
    expect(order('dispatch')).toBeTruthy();
    for (const step of ['cart-lift', action, 'invest', 'dispatch'] as const)
      expect(order(step)).toBeNull();
    expect(order('dispatch')).toBeTruthy();
    s.skip(35);
    expect(h.freight?.earned).toBe(0);
    const copy = new SimBridge();
    resume(copy, replayYear(recordYear(y)));
    expect(copy.year.household?.porter).toBe('walking');
    expect(copy.order({ type: 'household', action: 'unload' })).toBeNull();
    expect(copy.order({ type: 'household', action: 'unload' })).toBeTruthy();
    copy.skip(2);
    expect(copy.year.household?.restock).toBe('delivered');
    expect(copy.year.household?.freight?.earned).toBe(action === 'trade-bake' ? 7 : 8);
    expect(replayYear(recordYear(copy.year)).household?.freight).toEqual(
      copy.year.household?.freight,
    );
  },
);

test('the baker opens civilian work and Tegea offers a costly second job after reload', () => {
  const { s, y, order } = opening();
  expect(order('cart-lift')).toBeNull();
  expect(order('trade-bake')).toBeNull();
  expect(choices(y, 'trade-5')).toHaveLength(0);
  expect(choices(y, 'slateford')).toHaveLength(0);
  expect(s.order(choices(y, 'trade-1')[0].order)).toBeNull();
  expect(progress(y).target).toBe('fenacre');
  expect(order('deliver')).toBeNull();
  s.skip(3);
  const copy = new SimBridge();
  resume(copy, replayYear(recordYear(y)));
  const city = copy.year.seats.find((s) => s.id === 'elderfen')!;
  const favor = city.favor;
  const press = (place: string) =>
    copy.order(choices(copy.year, place).find((c) => c.key === 'J')!.order);
  expect(progress(copy.year).target).toBe('slateford');
  expect(press('slateford')).toBeNull();
  expect(city.favor).toBe(favor + 2);
  expect(copy.year.realms.player.gold).toBe(43);
  expect(standing(copy.year).lead).toBe(false);
  expect(choices(copy.year, 'trade-1')).toHaveLength(0);
  expect(press('slateford')).toBeNull();
  expect(copy.order({ type: 'household', action: 'cancel' })).toBeNull();
  expect(city.favor).toBe(favor + 2);
  expect(press('slateford')).toBeNull();
  expect(press('slateford')).toBeNull();
  expect(progress(copy.year).target).toBe('office');
  expect(press('office')).toBeNull();
  expect(city.favor).toBe(favor);
  expect(copy.year.realms.player.gold).toBe(85);
  expect(choices(copy.year, 'slateford')).toHaveLength(0);
});

test('paying the miners unlocks one stone delivery, including across a save', () => {
  const { s, y, r, order } = opening();
  expect(order('cover')).toBeTruthy();
  expect(order('stone')).toBeTruthy();
  for (const action of ['cart-lift', 'trade-bake', 'carrier', 'deliver', 'deliver'] as const)
    expect(order(action)).toBeNull();
  expect(order('cover')).toBeNull();
  expect(r.gold).toBe(31);
  expect(order('collector')).toBeTruthy();
  expect(order('cover')).toBeTruthy();
  expect(order('stone')).toBeNull();
  expect(order('deliver')).toBeNull();
  s.skip(3);
  const copy = new SimBridge();
  resume(copy, replayYear(recordYear(y)));
  expect(progress(copy.year).target).toBe('fenacre');
  expect(copy.order({ type: 'household', action: 'deliver' })).toBeNull();
  expect(copy.year.realms.player.gold).toBe(61);
  expect(copy.order({ type: 'household', action: 'stone' })).toBeTruthy();
  expect(copy.order({ type: 'household', action: 'collector' })).toBeTruthy();
});

test('taking wages sticks after cancelling or timing out and the debt can only pay once', () => {
  const { s, h, r, order } = opening();
  for (const action of ['cart-lift', 'trade-bake', 'carrier', 'deliver', 'deliver'] as const)
    expect(order(action)).toBeNull();
  r.gold = 11;
  expect(order('cover')).toBeTruthy();
  expect(h.quarry).toBeUndefined();
  r.gold = 43;
  for (const action of ['collector', 'deliver', 'cancel'] as const)
    expect(order(action)).toBeNull();
  expect(h.quarry).toBe('seized');
  expect(order('cover')).toBeTruthy();
  expect(order('stone')).toBeTruthy();
  expect(order('collector')).toBeNull();
  s.skip(242);
  expect(h.cargo).toBeUndefined();
  expect(h.quarry).toBe('seized');
  const gold = r.gold;
  for (const action of ['collector', 'deliver', 'deliver'] as const)
    expect(order(action)).toBeNull();
  expect(r.gold).toBe(gold + 42);
  expect(order('collector')).toBeTruthy();
});

test('fruit stands keep separate receipts and feed the same kitchen after reload', () => {
  const { order, y, s, r } = opening();
  expect(order('trade-87')).toMatch(/Unknown/);
  expect(choices(y, 'trade-60').map((c) => c.key)).toEqual(['J']);
  expect(order('trade-60')).toBeNull();
  expect(order('trade-60')).toMatch(/Already/);
  expect([r.gold, r.food]).toEqual([10, 6]);
  s.skip(3);
  const copy = new SimBridge();
  resume(copy, replayYear(recordYear(y)));
  expect(choices(copy.year, 'trade-60')).toHaveLength(0);
  expect(choices(copy.year, 'trade-61')).toHaveLength(1);
  expect(copy.order({ type: 'household', action: 'trade-sale' })).toBeNull();
  expect(copy.year.realms.player).toMatchObject({ gold: 14, food: 0 });
});

test('town workshops share stock locally and replay without consuming the cart catch', () => {
  const { y, r, order } = opening();
  const gold = r.gold,
    food = r.food;
  for (const id of [-1, 1, 320, 1.5]) expect(order(`workshop-${id}`)).toBeTruthy();
  expect(order('workshop-14')).toBeNull();
  expect(order('workshop-14')).toBeTruthy();
  expect(order('workshop-46')).toBeNull();
  expect(order('workshop-7')).toBeNull();
  expect(r.gold).toBe(gold + 1);
  expect(r.food).toBe(food + 4);
  const copy = replayYear(recordYear(y));
  expect(copy.household?.workshops).toEqual([14, 46, 7]);
  expect(copy.realms.player.gold).toBe(r.gold);
  const lift = opening();
  expect(lift.order('cart-lift')).toBeNull();
  expect(lift.order('workshop-7')).toBeTruthy();
  expect(lift.order('trade-bake')).toBeNull();
});
test('failed town purchases leave the offer available', () => {
  const { r, order } = opening();
  r.gold = 0;
  expect(order('workshop-14')).toBeTruthy();
  r.gold = 2;
  r.food = 500;
  expect(order('workshop-14')).toBeTruthy();
  r.food = 496;
  expect(order('workshop-14')).toBeNull();
  expect([r.food, r.gold]).toEqual([500, 0]);
});

test.each(['home', 'follow', 'deal'] as const)(
  'First morning survives replay at every step — %s',
  (route) => {
    const { s, y, r, h, order } = opening();
    function apply(action: HouseholdOrder['action']) {
      expect(order(action)).toBeNull();
      expect(order(action)).toBeTruthy();
      const restored = replayYear(recordYear(y));
      expect(restored.household?.day).toEqual(h.day);
      expect(restored.realms.player.gold).toBe(r.gold);
    }
    apply('day-begin');
    expect(r.gold).toBe(4);
    expect(order('cart-steal')).toBeTruthy();
    apply(`day-${route}`);
    expect(order('day-deal')).toBeTruthy();
    if (route === 'home') {
      apply('day-lift');
      expect(r.gold).toBe(12);
      apply('day-pay');
      expect(r.gold).toBe(2);
    } else if (route === 'follow') {
      expect(order('day-learn')).toBeTruthy();
      s.skip(34);
      apply('day-learn');
    } else {
      expect(order('day-clear')).toBeTruthy();
      apply('day-accept');
      apply('day-clear');
    }
    expect(h.day?.stage).toBe({ home: 'safe', follow: 'lead', deal: 'passage' }[route]);
  },
);

test('the kitchen earns access to shipments, then guard orders survive reload', () => {
  const { s, y, order, r, h } = opening();
  const ids = s
    .senses()
    .own.filter((u) => u.army === 0)
    .map((u) => u.id);
  expect(ids).toHaveLength(3);
  const march = () => s.order({ type: 'field', ids, stance: 'hold', pos: { x: -48, z: 1 } });
  for (const a of ['day-begin', 'day-home', 'day-lift', 'day-pay'] as const)
    expect(order(a)).toBeNull();
  // The delivery is available, but paying the officer no longer selects it.
  expect(progress(y).target).toBe('');
  expect(march()).toBeTruthy();
  expect(order('first')).toBeTruthy();
  expect(order('partner')).toBeNull();
  s.skip(76);
  expect(h.freight?.earned).toBe(6);
  expect(order('first')).toBeNull();
  expect(r.gold).toBe(2);
  expect(march()).toBeNull();
  s.skip(10);
  const restored = replayYear(recordYear(y));
  expect(restored.household?.day?.stage).toBe('safe');
  expect(restored.household?.fed).toEqual([true, false]);
});

test.each(['crew', 'baker'] as const)('Livia pays once on arrival at the %s', (buyer) => {
  const { s, y, h, r, order } = opening();
  expect(order('day-crew')).toBeTruthy();
  for (const a of ['day-begin', 'day-home', 'day-lift', 'day-pay'] as const)
    expect(order(a)).toBeNull();
  expect(order(`day-${buyer}`)).toBeNull();
  expect(order('day-crew')).toBeTruthy();
  expect(order('day-baker')).toBeTruthy();
  s.skip(80);
  expect(r.gold).toBe(0);
  expect(replayYear(recordYear(y)).household?.porter).toBe('walking');
  expect(order('unload')).toBeNull();
  expect(order('unload')).toBeTruthy();
  expect(r.gold).toBe(buyer === 'crew' ? 4 : 8);
  expect(!!h.sharedMeal).toBe(buyer === 'crew');
  const loaded = replayYear(recordYear(y));
  expect(loaded.realms.player.gold).toBe(r.gold);
  expect(
    choices(loaded, buyer === 'crew' ? 'trade-5' : 'trade-1')
      .map((c) => c.label)
      .join(' '),
  ).toContain(buyer === 'crew' ? 'mail' : 'grain');
});

test.each(['share', 'take'] as const)(
  'Helena opens once and remembers the choice to %s bread',
  (decision) => {
    const { y, r, order } = opening();
    expect(order('day-share')).toBeTruthy();
    for (const action of ['day-begin', 'day-home', 'day-lift', 'day-pay'] as const)
      expect(order(action)).toBeNull();
    const { word, food } = r;
    expect(order(`day-${decision}`)).toBeNull();
    expect(order('day-take')).toBeTruthy();
    expect(order('day-share')).toBeTruthy();
    const restored = replayYear(recordYear(y));
    expect(restored.household?.day?.bread).toBe(decision);
    expect(restored.realms.player.word).toBe(word + Number(decision === 'share'));
    expect(restored.realms.player.food).toBe(food + (decision === 'take' ? 6 : 0));
  },
);

test('the cook buying Helena’s bread leaves the baker’s job open across a restart', () => {
  const { order, y, r } = opening();
  for (const a of [
    'day-begin',
    'day-home',
    'day-lift',
    'day-pay',
    'day-take',
    'trade-sale',
  ] as const)
    expect(order(a)).toBeNull();
  expect(order('day-crew')).toBeTruthy();
  expect(r.gold).toBe(6);
  expect(order('day-baker')).toBeNull();
  expect(order('trade-1')).toMatch(/delivery/);
  const resumed = new SimBridge();
  resume(resumed, replayYear(recordYear(y)));
  const act = (action: HouseholdOrder['action']) => resumed.order({ type: 'household', action });
  expect(act('day-share')).toBeTruthy();
  expect(act('day-baker')).toBeTruthy();
  expect(act('partner')).toBeNull();
  resumed.skip(45);
  expect(resumed.year.realms.player.gold).toBe(4);
  expect(act('unload')).toBeNull();
  expect(resumed.year.realms.player.gold).toBe(12);
  resumed.skip(1);
  expect(resumed.year.household?.freight?.trips).toBe(1);
  const restored = replayYear(recordYear(resumed.year));
  expect(restored.realms.player.gold).toBe(15);
  expect(restored.household?.traded).toEqual([5, 1]);
});

test('a full purse sends delivery overflow home exactly once', () => {
  const { order, r, h } = opening();
  for (const a of ['day-begin', 'day-home', 'day-lift', 'day-pay', 'day-baker'] as const)
    expect(order(a)).toBeNull();
  r.gold = 498;
  expect(order('unload')).toBeNull();
  expect(order('unload')).toBeTruthy();
  expect([r.gold, h.chest?.gold]).toEqual([500, 6]);
  expect(h.report).toContain('6 gold to your home chest');
});

test('buying bread keeps the dock crew delivery available once Veyra earns the fee', () => {
  const { order, r, y } = opening();
  for (const a of ['day-begin', 'day-home', 'day-lift', 'day-pay', 'trade-1'] as const)
    expect(order(a)).toBeNull();
  expect(order('day-crew')).toBeTruthy();
  expect(r.gold).toBe(0);
  expect(order('courier')).toBeNull();
  expect(order('deliver')).toBeNull();
  expect(order('deliver')).toBeNull();
  expect(order('day-baker')).toBeTruthy();
  expect(order('day-crew')).toBeNull();
  expect(order('trade-sale')).toMatch(/delivery/);
  expect(order('unload')).toBeNull();
  const restored = replayYear(recordYear(y));
  expect(restored.realms.player.gold).toBe(20);
  expect(restored.household?.report).not.toMatch(/mail work|cloak/);
  expect(restored.household?.traded).toEqual([1, 5]);
});

test.each(['follow', 'deal'] as const)(
  'After %s, a saved mail run pays once and unlocks work and command',
  (route) => {
    const { s, y, order } = opening();
    expect(order('day-begin')).toBeNull();
    expect(order(`day-${route}`)).toBeNull();
    if (route === 'follow') {
      s.skip(13);
      expect(order('day-learn')).toBeNull();
    } else {
      expect(order('day-accept')).toBeNull();
      expect(order('day-clear')).toBeNull();
    }
    expect(order('partner')).toBeTruthy();
    expect(order('first')).toBeTruthy();
    expect(progress(y).target).toBe('');
    expect(order('courier')).toBeNull();
    expect(order('deliver')).toBeNull();
    const copy = new SimBridge();
    resume(copy, replayYear(recordYear(y)));
    const act = (action: HouseholdOrder['action']) => copy.order({ type: 'household', action });
    expect(act('deliver')).toBeNull();
    expect(act('deliver')).toBeTruthy();
    expect(copy.year.realms.player.gold).toBe(22);
    expect(act('partner')).toBeNull();
    expect(act('first')).toBeNull();
    const loaded = replayYear(recordYear(copy.year));
    expect(loaded.household?.day?.stage).toBe(route === 'follow' ? 'lead' : 'passage');
    expect(loaded.realms.player.gold).toBe(16);
    expect(standing(loaded)).toMatchObject({ known: true, lead: true });
  },
);

test('mail and shipment earnings beyond the purse limit survive a restart', () => {
  const { s, y, order } = opening();
  for (const action of ['day-begin', 'day-home', 'day-lift', 'day-pay', 'partner'] as const)
    expect(order(action)).toBeNull();
  for (let i = 0; i < 28; i++) {
    expect(order('courier')).toBeNull();
    expect(order('deliver')).toBeNull();
    expect(order('deliver')).toBeNull();
  }
  expect(order('deliver')).toBeTruthy();
  s.skip(31);
  const loaded = replayYear(recordYear(y));
  expect(loaded.realms.player.gold).toBe(500);
  expect(loaded.household?.chest?.gold).toBe(9);
  expect(loaded.household?.freight?.earned).toBe(3);
});

test('a missed supply run returns the guard budget once even with a full purse', () => {
  const { s, h, r, order } = opening();
  for (const a of [
    'day-begin',
    'day-deal',
    'day-accept',
    'day-clear',
    'courier',
    'deliver',
    'deliver',
    'first',
    'send',
  ] as const)
    expect(order(a)).toBeNull();
  r.gold = 499;
  s.skip(181);
  expect(h.delivery).toBeUndefined();
  expect([r.gold, h.chest?.gold]).toEqual([500, 7]);
  expect(h.report).toContain('7 gold to your home chest');
});

test('a shared guard order tracks arrival and expires on a halt, split or loss', () => {
  const { s, order } = opening();
  for (const action of [
    'day-begin',
    'day-home',
    'day-lift',
    'day-pay',
    'day-baker',
    'unload',
    'first',
  ] as const)
    expect(order(action)).toBeNull();
  const guards = () => s.senses().own.filter((u) => u.army === 0);
  const ids = guards().map((u) => u.id);
  expect(ids).toHaveLength(3);
  expect(s.order({ type: 'field', ids, stance: 'hold', pos: { x: -40, z: -2 } })).toBeNull();
  const receipt = groupOrder(guards(), 'Move and hold');
  expect(receipt(guards())).toMatch(/0\/3 in position/);
  expect(receipt(guards().slice(1))).toBeUndefined();
  s.skip(2);
  expect(s.order({ type: 'field', ids, stance: 'hold' })).toBeNull();
  expect(receipt(guards())).toBeUndefined();
  const stopped = groupOrder(guards(), 'Hold here');
  s.skip(10);
  expect(stopped(guards())).toBe('Hold here · In position');
  expect(
    s.order({ type: 'field', ids: [ids[1]], stance: 'hold', pos: { x: -32, z: 6 } }),
  ).toBeNull();
  expect(stopped(guards())).toBeUndefined();
});

test.each(['close', 'lost', 'late'] as const)(
  'following Marcus (%s) preserves the source of the prison lead and Helena’s news on reload',
  (path) => {
    const { s, y, order } = opening();
    expect(order('day-begin')).toBeNull();
    expect(order('day-follow')).toBeNull();
    expect(order('day-trail')).toBeTruthy();
    expect(order('day-news')).toBeTruthy();
    s.skip(6);
    if (path !== 'late') {
      expect(order('day-trail')).toBeNull();
      expect(order('day-trail')).toBeTruthy();
    }
    expect(order('day-hear')).toBeTruthy();
    const copy = new SimBridge();
    resume(copy, replayYear(recordYear(y)));
    const act = (action: HouseholdOrder['action']) => copy.order({ type: 'household', action });
    copy.skip(path === 'lost' ? 9 : 6);
    expect(act('day-trail')).toBeTruthy();
    if (path === 'close') expect(act('day-hear')).toBeNull();
    else {
      expect(act('day-hear')).toBeTruthy();
      expect(act('day-learn')).toBeNull();
    }
    expect(act('day-learn')).toBeTruthy();
    expect(act('day-hear')).toBeTruthy();
    const leadSource = path === 'close' ? 'marcus' : 'guard';
    const resolved = copy.year.tick;
    const restored = new SimBridge();
    resume(restored, replayYear(recordYear(copy.year)));
    expect(restored.year.household!.day).toMatchObject({ stage: 'lead', leadSource, resolved });
    expect(restored.year.household!.report).toContain('riverside prison');
    restored.skip(21);
    const news = { type: 'household', action: 'day-news' } as const;
    expect(restored.order(news)).toBeNull();
    const toldHelenaAt = restored.year.tick;
    const final = new SimBridge();
    resume(final, replayYear(recordYear(restored.year)));
    expect(final.order(news)).toBeTruthy();
    expect(progress(final.year).target).toBe('');
    expect(final.year.household!.day).toMatchObject({ leadSource, resolved, toldHelenaAt });
    expect(final.year.realms.player.gold).toBe(4);
    expect(final.order({ type: 'household', action: 'courier' })).toBeNull();
  },
);

test.each([
  ['day-family', 'trade-67', 6],
  ['day-release', 'trade-67', 6],
  ['day-family', 'workshop-14', 4],
  ['day-release', 'workshop-14', 4],
] as const)(
  'Helena’s last bundle pays for %s once, then %s can cover the other choice',
  (first, trade, portions) => {
    const { s, y, order } = opening();
    for (const a of ['day-begin', 'day-follow'] as const) expect(order(a)).toBeNull();
    s.skip(36);
    expect(order('day-learn')).toBeNull();
    for (const a of ['day-rations', 'day-family', 'day-list', 'day-release'] as const)
      expect(order(a)).toMatch(/Tell Helena/);
    expect(order('day-news')).toBeNull();
    expect(order('day-rations')).toBeNull();
    expect(y.realms.player.food).toBe(4);
    expect(order('day-release')).toMatch(/list/);
    if (first === 'day-release') expect(order('day-list')).toBeNull();
    expect(order(first)).toBeNull();
    expect(y.realms.player.food).toBe(0);
    const copy = new SimBridge();
    resume(copy, replayYear(recordYear(y)));
    const act = (action: HouseholdOrder['action']) => copy.order({ type: 'household', action });
    copy.skip(1);
    expect(act('day-rations')).toBeTruthy();
    if (first === 'day-family') expect(act('day-list')).toBeNull();
    expect(act('day-list')).toBeTruthy();
    const second = first === 'day-family' ? 'day-release' : 'day-family';
    expect(act(second)).toMatch(/4 food/);
    expect(act(trade)).toBeNull();
    expect(act(trade)).toBeTruthy();
    expect(act(first)).toBeTruthy();
    expect(copy.year.realms.player.food).toBe(portions);
    expect(act(second)).toBeNull();
    const final = new SimBridge();
    resume(final, replayYear(recordYear(copy.year)));
    const later = copy.year.tick;
    expect(final.year.household!.day).toMatchObject({
      rationsAt: y.tick,
      listedAt: first === 'day-release' ? y.tick : later,
      familyAt: first === 'day-family' ? y.tick : later,
      releasedAt: first === 'day-release' ? y.tick : later,
      stage: 'lead',
    });
    expect(final.year.realms.player).toMatchObject({ food: portions - 4, gold: 2 });
  },
);

test('passage rations wait for Helena to cross, and prison intake uses the original departure time', () => {
  const { s, order, r, h } = opening();
  for (const a of ['day-begin', 'day-deal', 'day-accept'] as const) expect(order(a)).toBeNull();
  s.skip(10);
  expect(order('day-clear')).toBeNull();
  s.skip(11);
  expect(order('day-rations')).toBeTruthy();
  s.skip(1);
  expect(order('day-rations-family')).toBeNull();
  expect(h.day?.forFamily).toBe(true);
  expect(order('day-redirect')).toBeNull();
  expect(h.day?.forFamily).toBe(false);
  expect(order('day-redirect')).toBeNull();
  expect(h.day?.forFamily).toBe(true);
  const restored = replayYear(recordYear(s.year));
  expect(restored.household?.day?.forFamily).toBe(true);
  expect(restored.realms.player.food).toBe(4);
  expect(order('day-rations')).toMatch(/already/);
  expect(r.food).toBe(4);
  expect(order('day-family')).toBeNull();
  expect(order('day-family')).toBeTruthy();
  expect(order('day-redirect')).toBeTruthy();
  s.skip(13);
  expect(order('day-list')).toBeTruthy();
  s.skip(1);
  expect(order('day-list')).toBeNull();
  expect(order('day-release')).toMatch(/4 food/);
  expect(h.day?.releasedAt).toBeUndefined();
  expect(r.food).toBe(0);
});

test('the saved kitchen keeps its own bread choice and can release Marcus with packed food', () => {
  const { s, order, r } = opening();
  for (const a of ['day-begin', 'day-home', 'day-lift', 'day-pay'] as const)
    expect(order(a)).toBeNull();
  s.skip(36);
  expect(order('day-rations')).toBeTruthy();
  expect(order('day-take')).toBeNull();
  expect(order('day-family')).toBeTruthy();
  expect(order('day-list')).toBeNull();
  expect(order('day-release')).toBeNull();
  expect(order('day-release')).toBeTruthy();
  expect(order('day-rations')).toBeTruthy();
  expect(r.food).toBe(2);
});

test.each(['lead', 'passage'] as const)(
  'Marcus hears the %s outcome, never the private change of plan',
  (route) => {
    function meet(changed: boolean) {
      const { s, order, h } = opening();
      const act = (a: HouseholdOrder['action']) => expect(order(a)).toBeNull();
      act('day-begin');
      if (route === 'passage') {
        act('day-deal');
        act('day-accept');
        s.skip(10);
        act('day-clear');
        s.skip(26);
      } else {
        act('day-follow');
        s.skip(36);
        act('day-learn');
        act('day-news');
      }
      act(changed ? 'day-rations-family' : 'day-rations');
      if (changed) act('day-redirect');
      act('day-list');
      act('day-release');
      s.skip(15);
      act('day-reunite');
      const saved = replayYear(recordYear(s.year)).household!;
      expect(saved.day!.reunion).toEqual({ at: s.year.tick, home: route, fed: false });
      expect(saved.report).toMatch(route === 'lead' ? /word to Helena/ : /made it through/);
      expect(saved.report).toBe(h.report);
      return [saved.day!.reunion, saved.report];
    }
    expect(meet(true)).toEqual(meet(false));
  },
);

test('paying with fruit leaves Helena’s bundle available to the family after the reunion', () => {
  const { s, order, r, h } = opening();
  const act = (a: HouseholdOrder['action']) => expect(order(a)).toBeNull();
  act('day-begin');
  act('day-follow');
  s.skip(36);
  act('day-learn');
  act('day-news');
  act('trade-67');
  act('day-list');
  act('day-release');
  s.skip(15);
  act('day-reunite');
  expect(r.food).toBe(2);
  act('day-rations-family');
  act('day-family');
  expect(order('day-rations-family')).toMatch(/already/);
  expect(r.food).toBe(2);
  expect(h.day!.reunion!.fed).toBe(false);
  expect(replayYear(recordYear(s.year)).household!.day!.familyAt).toBe(s.year.tick);
});
