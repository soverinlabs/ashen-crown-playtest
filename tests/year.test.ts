import { expect, test } from 'vitest';
import { distance } from '../src/sim/data';
import {
  issue,
  newYear,
  stepYear,
  ford,
  river,
  march,
  eyes,
  seen,
  woods,
  hills,
  season,
  recordYear,
  replayYear,
  THAW,
  keeps,
  point,
  mills,
  openCalls,
  attention,
  kinds,
  troops,
} from '../src/sim/year';

test('two wet crossings, then dry ground and ice', () => {
  const year = newYear();
  const scout = year.units[0];
  for (const north of [-1, 1]) {
    Object.assign(scout, { x: -10, z: north * 4 });
    const goal = { x: 10, z: north * 3 };
    let crossed = false;
    for (let tick = 0; tick < 60; tick++) {
      Object.assign(scout, march(scout, goal, tick));
      if (river(scout)) {
        expect(ford(scout)).toBe(true);
        expect(Math.sign(scout.z)).toBe(north);
        crossed = true;
      }
    }
    expect(crossed).toBe(true);
    expect(distance(scout, goal)).toBeLessThan(0.01);
  }
  Object.assign(scout, { x: 0, z: 0 });
  expect(march(scout, keeps.enemy, 960).x).toBeGreaterThan(march(scout, keeps.enemy, 480).x);
  expect([479, 480, 959, 960, 1440].map(season)).toEqual([
    'Spring',
    'Summer',
    'Summer',
    'Winter',
    'Winter',
  ]);
  scout.goal = point(scout);
  year.tick = 959;
  stepYear(year, 10);
  expect(scout.hp).toBeLessThan(100);
  expect(year.units[1].hp).toBe(100);
});

test('moths, height, summer and still woods change sight', () => {
  const year = newYear();
  const unit = year.units[0];
  unit.kind = 'moth';
  const normal = eyes(year, 'player')[2].radius;
  Object.assign(unit, hills[0]);
  expect(eyes(year, 'player')[2].radius).toBeGreaterThan(normal);
  Object.assign(unit, woods[0]);
  year.tick = 480;
  expect(eyes(year, 'player')[2].radius).toBeGreaterThan(normal);
  const view = [{ x: unit.x + 6, z: unit.z, radius: 12 }];
  expect(seen(view, unit)).toBe(false);
  unit.moving = true;
  expect(seen(view, unit)).toBe(true);
});

test('an equal duel takes time and both strikes land', () => {
  const year = newYear();
  year.units = [year.units[0], year.units[9]];
  year.units.forEach((unit, index) => {
    Object.assign(unit, { x: -20 + index * 2, z: 0 });
    unit.goal = point(unit);
  });
  stepYear(year, 20);
  expect(year.units).toHaveLength(2);
  stepYear(year, 20);
  expect(year.units).toHaveLength(0);
});

test('force needs a garrison, and cannot erase a free oath', () => {
  const year = newYear(17, null, 6);
  const seat = year.seats[0];
  const unit = year.units[9];
  issue(year, 'player', { type: 'court', place: seat.id, deal: 'gift' });
  Object.assign(unit, point(seat));
  unit.goal = point(seat);
  stepYear(year, 8);
  expect(seat.oath).toBe('enemy');
  unit.x += 8;
  stepYear(year);
  expect(seat.oath).toBe('player');
  expect(seat.guard).toBe('neutral');
});

test('three freely sworn oaths bring aid, not a clock', () => {
  const year = newYear(17, null, 6);
  for (const seat of year.seats.slice(0, 3)) {
    expect(issue(year, 'player', { type: 'court', place: seat.id, deal: 'gift' })).toBeNull();
    stepYear(year, 15);
  }
  expect(year.fear).toBe('enemy');
  expect(year.realms.enemy.aid).toBeTruthy();
  const place = year.seats[3].id;
  issue(year, 'enemy', { type: 'court', place, deal: 'gift' });
  expect(year.seats[3].favor).toBe(-8);
  stepYear(year, THAW - year.tick - 1);
  expect(year.winner).toBeNull();
  expect(stepYear(year).winner).toBe('player');
  expect(replayYear(recordYear(year))).toEqual(year);
});

test('bread costs half a gift, uses the same envoy and can tip a close court', () => {
  for (const side of ['player', 'enemy'] as const) {
    const year = newYear(17, null, 6);
    const seat = year.seats[0];
    const give = (deal: 'bread' | 'gift') => issue(year, side, { type: 'court', place: seat.id, deal });
    expect(give('bread')).toBeNull();
    expect(year.realms[side].gold).toBe(85);
    expect(Math.abs(seat.favor)).toBe(2);
    expect(give('gift')).toBeTruthy();
    stepYear(year, 15);
    expect(give('bread')).toBeNull();
    expect(seat.oath).toBe(side);
    expect(replayYear(recordYear(year))).toStrictEqual(year);
  }
});

test('Word gates a feast and can only be spent on a lie once', () => {
  const year = newYear();
  const place = year.seats[4].id;
  const deal = (deal: 'pledge' | 'lie' | 'feast') =>
    issue(year, 'player', { type: 'court', place, deal });
  expect(deal('feast')).toBeTruthy();
  deal('pledge');
  stepYear(year, 30);
  expect(deal('feast')).toBeNull();
  expect(deal('lie')).toBeNull();
  expect(year.realms.player.word).toBe(0);
  deal('pledge');
  stepYear(year, 30);
  expect(deal('lie')).toBeTruthy();
  year.realms.player.food = 0;
  deal('pledge');
  stepYear(year, 30);
  expect(year.realms.player.broken).toBe(1);
});

test('the same command checks cap both sides and a keep ends play now', () => {
  const year = newYear();
  for (const side of ['enemy', 'player'] as const) {
    year.realms[side].gold = 500;
    for (let index = 0; index < 4; index++)
      issue(year, side, { type: 'raise', army: 0, kind: 'warden' });
    expect(year.units.filter((unit) => unit.side === side)).toHaveLength(12);
  }
  year.keeps.enemy = 1;
  year.units = year.units.filter((unit) => unit.side === 'player');
  Object.assign(year.units[0], keeps.enemy);
  stepYear(year, 12);
  expect(year.tick).toBe(1);
  expect(year.winner).toBe('player');
});

test('a diagonal crossing cannot stall just short of the far bank', () => {
  const unit = newYear().units[0];
  Object.assign(unit, { x: -5, z: 20 });
  const goal = { x: 6, z: -20 };
  for (let tick = 0; tick < 90; tick++) {
    Object.assign(unit, march(unit, goal, tick));
    expect(!river(unit) || ford(unit)).toBe(true);
  }
  expect(point(unit)).toEqual(goal);
});

test('a counter wins, Hold stays, Press follows and Fall back still fires', () => {
  for (const kind of kinds) {
    const year = newYear();
    const [ours, theirs] = (year.units = [year.units[0], year.units[9]]);
    Object.assign(ours, { kind, x: -20, z: 0 });
    Object.assign(theirs, { kind: troops[kind].beats, x: -18, z: 0 });
    for (const unit of year.units) unit.goal = point(unit);
    stepYear(year, 22);
    expect(year.units.map((unit) => unit.side)).toEqual(['player']);
  }
  const year = newYear();
  const [ours, theirs] = (year.units = [year.units[0], year.units[9]]);
  Object.assign(ours, { kind: 'warden', x: -20, z: 0 });
  Object.assign(theirs, { kind: 'warden', x: -11, z: 0 });
  for (const unit of year.units) unit.goal = point(unit);
  stepYear(year, 3);
  expect(ours.x).toBe(-20);
  issue(year, 'player', { type: 'field', ids: [ours.id], stance: 'press' });
  stepYear(year, 5);
  expect(ours.x).toBeGreaterThan(-20);
  const before = point(ours),
    hp = theirs.hp;
  issue(year, 'player', { type: 'field', ids: [ours.id], stance: 'back' });
  stepYear(year, 1);
  expect(ours.x).toBeLessThan(before.x);
  expect(theirs.hp).toBeLessThan(hp);
});

test('harvest doubles mill output and a raid stops it', () => {
  const year = newYear();
  const realm = year.realms.player;
  stepYear(year, 5);
  expect(realm.food).toBe(111);
  year.tick = 480;
  stepYear(year, 5);
  expect(realm.food).toBe(122);
  const raider = year.units[9];
  Object.assign(raider, mills.player);
  raider.goal = point(raider);
  stepYear(year, 5);
  expect(realm.food).toBe(113);
});

test('a busy court holds new events and pauses hidden requests', () => {
  const year = newYear();
  stepYear(year, 30);
  expect(openCalls(year, 'player')).toHaveLength(2);
  const realm = year.realms.player;
  realm.aid = 'glasscourt';
  realm.promise = { place: 'elderfen', due: 70 };
  const later = year.calls.player[1];
  const expires = later.expires;
  stepYear(year, 5);
  expect(openCalls(year, 'player').length + attention(year, 'player')).toBe(3);
  expect(later.expires).toBe(expires + 5);
  expect(
    issue(year, 'player', { type: 'court', place: later.place, deal: 'answer', call: later.id }),
  ).toBeTruthy();
  stepYear(year, 10);
  expect(year.calls.player).toHaveLength(1);
});
