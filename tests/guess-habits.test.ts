import { expect, test } from 'vitest';
import { schedule, scriptedTurn, scriptedWar } from '../scripts/guess-habits';
import { memory, resolveTurn, senses, think } from '../src/brain';
import { features, motion } from '../src/brain/guess/features';
import { keeps, newYear, SEASON, stepYear } from '../src/sim/year';

test('scripts cover 60% of training, neither original holdout, and all 100 new wars', () => {
  const count = (start: number, length: number) =>
    Array.from({ length }, (_, index) => start + index).filter(scriptedWar).length;
  expect(count(10000, 300)).toBe(180);
  expect(count(10300, 200)).toBe(0);
  expect(count(10500, 100)).toBe(100);
  for (let seed = 10500; seed < 10600; seed++) {
    const script = schedule(seed);
    expect(schedule(seed)).toEqual(script);
    expect(script.first).not.toBe(script.second);
    expect(Math.floor(script.rush / SEASON)).toBe(1 + (seed % 2));
  }
});

test('split captains, a 30-second feint and a keep rush change the actual routes and orders', () => {
  const script = schedule(10500);
  const info = senses(newYear(), 'player');
  const book = memory('envoy', false);
  const fields = (tick: number) => {
    info.tick = tick;
    return scriptedTurn(info, book, script).filter((plan) => plan.ids);
  };
  const split = fields(script.split);
  expect(split[0].army).not.toBe(split[1].army);
  expect(split[0].place).not.toBe(split[1].place);
  for (const delay of [0, 15, 30]) {
    const court = info.seats[delay < 30 ? script.first : script.second];
    expect(fields(script.feint + delay).map((plan) => plan.place)).toEqual([
      court.id,
      court.id,
      court.id,
    ]);
    expect(Object.values(book.routes).every((route) => route.includes(`:${court.id}:`))).toBe(true);
  }
  const rush = fields(script.rush);
  expect(book.aim).toBe('keep');
  expect(rush.flatMap((plan) => plan.ids)).toHaveLength(info.own.length);
  expect(rush.every((plan) => plan.do === 'attack' && plan.pos?.x === keeps.enemy.x)).toBe(true);
  expect(Object.values(book.routes).every((route) => route.includes(':keep:'))).toBe(true);
});

test('withdraw brings everyone back through the referee; idle issues nothing for a minute', () => {
  const script = schedule(10500);
  for (const start of [script.withdraw, script.idle]) {
    const year = newYear();
    const book = memory('marshal', false);
    stepYear(year, start);
    for (let elapsed = 0; elapsed < 60; elapsed += 15) {
      const info = senses(year, 'player');
      const plans = scriptedTurn(info, book, script);
      resolveTurn(year, 'player', plans, book);
      if (start === script.idle) expect(plans).toEqual([]);
      else {
        const returning = year.units.filter((unit) => info.own.some((own) => own.id === unit.id));
        expect(returning.length).toBeGreaterThan(0);
        expect(returning.every((unit) => unit.stance === 'back')).toBe(true);
        expect(Object.values(book.routes).every((route) => route.includes(':home:'))).toBe(true);
      }
      stepYear(year, 15);
    }
    expect(scriptedTurn(senses(year, 'player'), book, script).length).toBeGreaterThan(0);
  }
});

function sight(tick: number, east: number, id = 'seen') {
  const view = senses(newYear(), 'enemy');
  view.tick = tick;
  view.foes = [{ id, kind: 'moth', hp: 100, x: east, z: 0 }];
  return view;
}

test('directions, turns and closing counts require matching visible tracks in the last 30s', () => {
  const then = sight(0, -10);
  const now = sight(30, 10);
  const straight = [then, sight(15, 0)];
  const reversal = [then, sight(15, 15)];
  expect(motion(now, straight)).toMatchObject({ east: 1, turns: 0, inbound: 1, nearest: 40 });
  expect(motion(now, reversal).turns).toBe(1);
  expect(features(now, straight)).not.toEqual(features(now, reversal));
  expect(motion(now, [sight(-15, -20), sight(15, -10, 'other')])).toMatchObject({
    inbound: 0,
    east: 0,
    turns: 0,
  });
  now.foes.push(...sight(30, 20, 'other').foes);
  then.foes.push(...sight(0, 0, 'other').foes);
  expect(motion(now, straight)).toMatchObject({ inbound: 2, nearest: 30, mean: 35 });
});

test('a corroborated 70% keep read detaches just one squad until the threat passes', () => {
  const view = sight(30, 10);
  function orders(confidence: number, from: number) {
    const book = memory('marshal', true);
    book.guess!.history.push(sight(0, from), view);
    book.guess!.prediction = {
      aim: { label: 'keep', confidence },
      target: { label: 'none', confidence: 1 },
    };
    const plans = think(view, book);
    return { book, plans, home: plans.filter((plan) => plan.place === 'home') };
  }
  expect(orders(0.699, 0).home).toHaveLength(0);
  expect(orders(1, 15).home).toHaveLength(0);
  const { book, plans, home } = orders(0.7, 0);
  expect(home).toHaveLength(1);
  expect(home[0]).toMatchObject({ do: 'hold', pos: keeps.enemy });
  expect(home[0].ids).toHaveLength(1);
  const guard = home[0].ids![0];
  expect(plans.filter((plan) => plan.ids?.includes(guard))).toHaveLength(1);
  expect(think(view, book).some((plan) => plan.ids?.includes(guard))).toBe(false);
  book.guess!.prediction!.aim.confidence = 0.69;
  expect(think(view, book).some((plan) => plan.ids?.includes(guard) && plan.place !== 'home')).toBe(
    true,
  );
});
