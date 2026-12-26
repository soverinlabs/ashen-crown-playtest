import { routesTick } from '../../sim/routes';
import { expect, test } from 'vitest';
import { SimBridge } from '../sim';
import { deploy, resume } from './journal';
import { crownWarning, progress, permissions, lesson } from './progress';
import { recordYear, replayYear } from '../../sim/year';
import type { RouteAction } from '../../sim/routes';
import { senses } from '../../brain';

function campaign() {
  const sim = new SimBridge(17, true, true);
  deploy(sim, 'Fair');
  const y = sim.year,
    h = y.household!,
    r = y.realms.player;
  const order = (action: RouteAction | 'first') => sim.order({ type: 'household', action });
  return { sim, y, h, r, order };
}
test('the next objective reflects work, trust, command, and votes in either order', () => {
  const { y, order, r, h } = campaign();
  expect(progress(y).target).toBe('office');
  expect(order('escort')).toBeTruthy();
  expect(order('partner')).toBeTruthy();
  expect(order('courier')).toBeNull();
  expect(progress(y).target).toBe('fenacre');
  expect(order('deliver')).toBeNull();
  expect(progress(y).target).toBe('glasscourt');
  expect(order('cancel')).toBeNull();
  expect(r.word).toBe(1);
  expect(order('deliver')).toBeTruthy();
  expect(r.gold).toBe(12);
  order('courier');
  order('deliver');
  order('deliver');
  expect(progress(y).target).toBe('guards');
  expect(r.gold).toBe(30);
  expect(order('first')).toBeNull();
  expect(progress(y).title).toContain('trust');
  r.word = 2;
  expect(progress(y).target).toBe('glasscourt');
  y.seats[0].oath = 'player';
  expect(progress(y).title).toContain('alliance');
  r.word = 1;
  expect(progress(y).title).toContain('trust');
  expect(h.receipts!.length).toBeLessThanOrEqual(8);
});
test('four timed payments survive replay and cannot be claimed twice', () => {
  const { sim, y, r, h, order } = campaign();
  expect(order('invest')).toBeNull();
  expect(order('invest')).toBeTruthy();
  expect(r.gold).toBe(4);
  expect(senses(y, 'enemy').riverTrade).toBeUndefined();
  sim.skip(30);
  expect(h.freight?.earned).toBe(5);
  expect(senses(y, 'enemy').riverTrade).toBe(true);
  expect(senses(y, 'enemy')).not.toHaveProperty('freight');
  const copy = new SimBridge(17, true, true);
  resume(copy, replayYear(recordYear(y)));
  sim.skip(180);
  copy.skip(180);
  expect(h.freight?.blocked).toContain('Nysa');
  expect(h.freight).toMatchObject({ trips: 2, earned: 10 });
  expect(copy.year.household).toEqual(h);
  expect(copy.year.realms.player.gold).toBe(r.gold);
  expect(order('invest')).toBeTruthy();
  expect(senses(y, 'enemy').riverTrade).toBeUndefined();
  y.villages!.find((v) => v.id === 'fenacre')!.owner = 'player';
  let support = 0;
  for (let i = 0; i < 200; i++) {
    y.tick++;
    routesTick(y, (_, amount) => (support += amount), 960);
  }
  expect(support).toBe(2);
  expect(h.freight).toMatchObject({ trips: 4, earned: 20 });
  expect(order('invest')).toBeTruthy();
});
test('blockade pauses without stacking payouts and respects treasury cap', () => {
  const { sim, y, h, r, order } = campaign();
  r.gold = 7;
  expect(order('invest')).toBeTruthy();
  r.gold = 8;
  order('invest');
  y.bridge = { crossing: -14, closes: 20, opens: 100 };
  sim.skip(70);
  expect(h.freight?.blocked).toContain('Bridge');
  expect(h.freight?.trips).toBe(0);
  expect(h.receipts!.filter((x) => x.text.includes('paused'))).toHaveLength(1);
  y.bridge = null;
  r.gold = 499;
  sim.skip(1);
  expect(r.gold).toBe(500);
  expect(h.freight).toMatchObject({ trips: 1, earned: 1 });
});
test('escorts require actual troops and partners must keep trust', () => {
  const { sim, h, order, y } = campaign();
  order('first');
  expect(order('escort')).toBeNull();
  sim.skip(30);
  expect(h.freight?.blocked).toContain('guards');
  const unit = y.units.find((u) => u.side === 'player' && u.army === 0)!;
  Object.assign(unit, { x: -7, z: -9 });
  sim.skip(1);
  expect(h.freight?.earned).toBe(6);
  const other = campaign();
  other.order('courier');
  other.order('deliver');
  other.order('deliver');
  expect(other.order('partner')).toBeNull();
  other.r.word = 1;
  other.sim.skip(30);
  expect(other.h.freight?.blocked).toContain('trust');
  other.r.word = 2;
  other.sim.skip(1);
  expect(other.h.freight?.earned).toBe(3);
});

test('new permissions are taught during a job, including reversals', () => {
  const { y, r, order } = campaign();
  const spawn = permissions(y);
  order('courier');
  order('first');
  const leader = permissions(y);
  expect(lesson(spawn, leader)).toContain('Command');
  expect(lesson(leader, leader)).toBe('');
  y.seats[1].oath = 'player';
  const ally = permissions(y);
  expect(lesson(leader, ally)).toContain('spies');
  r.word = 1;
  expect(lesson(ally, permissions(y))).toContain('on hold');
});

test('crown warning follows possession while a job keeps its waypoint', () => {
  const { y, order } = campaign();
  order('courier');
  const state = y.relics!;
  expect(crownWarning(y)).toBe('');
  state.items.dawn.holder = state.items.dusk.holder = { side: 'enemy', name: 'Captain', army: 0 };
  expect(crownWarning(y)).toContain('Pharah holds 2/3');
  state.items.night.holder = state.items.dusk.holder;
  state.crown = { side: 'enemy', start: 1920 };
  y.tick = 1945;
  expect(crownWarning(y)).toContain('Pharah wins in 35s');
  expect(progress(y).target).toBe('fenacre');
  state.crown.side = 'player';
  expect(crownWarning(y)).toContain('Protect your captains for 35s');
  delete state.crown;
  delete state.items.night.holder;
  delete state.items.dusk.holder;
  expect(crownWarning(y)).toBe('');
});

test('combined unlocks survive the same tick', () => {
  const { y, order } = campaign();
  order('first');
  const start = permissions(y);
  order('courier');
  order('deliver');
  order('deliver');
  const text = lesson(start, permissions(y));
  for (const feature of ['horse', 'train troops', 'build defenses'])
    expect(text).toContain(feature);
});

test('the final minute takes priority over long-term trust advice', () => {
  const { y, r } = campaign();
  y.tick = 2879;
  r.word = 1;
  expect(progress(y).title).toContain('Final minute');
  for (const seat of y.seats.slice(0, 3)) seat.oath = 'player';
  expect(progress(y).title).toContain('Protect your lead');
});

test('a crown route must still be possible before the final vote', () => {
  const { y } = campaign();
  const state = y.relics!;
  state.items.night.holder = state.items.dawn.holder = { side: 'player', name: 'Captain', army: 0 };
  y.tick = 2840;
  expect(crownWarning(y)).toBe('');
  state.crown = { side: 'player', start: 2810 };
  expect(crownWarning(y)).toContain('30s');
});

test.each([
  [0, 'You lacked 30 food for Kyrene. Trust -2 · Support -9'],
  [42, 'Kyrene received 30 food. Trust +2 · Support +9'],
] as const)('promise history reflects actual changes with %i food', (food, text) => {
  const { sim, h, r } = campaign();
  r.promise = { place: 'glasscourt', due: 1 };
  r.word = 2;
  r.food = food;
  sim.skip(1);
  expect(h.receipts?.[0].text).toBe(text);
});

test('low trust guides the player to supply a squad before promising food', () => {
  const { y, r, order } = campaign();
  order('courier');
  order('deliver');
  order('deliver');
  order('first');
  r.food = 0;
  r.word = 1;
  expect(progress(y).target).toBe('fish');
  expect(order('fund')).toBeNull();
  expect(progress(y).target).toBe('fenacre');
  expect(progress(y).detail).toContain('30 food on arrival');
});
