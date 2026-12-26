import { expect, test } from 'vitest';
import { memory, resolveTurn, senses, styles, think } from '../src/brain';
import { marchTimes, trial } from '../src/brain/trials';
import {
  disposition,
  decisionAt,
  issue,
  keeps,
  march,
  newYear,
  point,
  recordYear,
  replayYear,
  sides,
  stepYear,
  THAW,
} from '../src/sim/year';

for (const side of sides)
  test(`${side} cannot read hidden troops or their orders`, () => {
    const year = newYear();
    const first = senses(year, side);
    expect(first.foes).toHaveLength(0);
    for (const unit of year.units)
      if (unit.side !== side) {
        unit.z += 11;
        unit.goal = { x: 0, z: 0 };
        unit.kind = 'moth';
        unit.hp = 4;
      }
    const second = senses(year, side);
    expect(first).toEqual(second);
    expect(think(first, memory())).toEqual(think(second, memory()));
    const scout = year.units.find((unit) => unit.side !== side)!;
    scout.hp = 100;
    scout.x = first.own[0].x;
    scout.z = first.own[0].z;
    stepYear(year);
    expect(senses(year, side).foes).toHaveLength(1);
    scout.x *= -1;
    scout.goal = { x: scout.x, z: scout.z };
    expect(senses(year, side).marks).toHaveLength(1);
    stepYear(year, 46);
    expect(senses(year, side).marks).toHaveLength(0);
  });

test('an aim holds for two minutes even after losses', () => {
  const year = newYear();
  const book = memory();
  think(senses(year, 'enemy'), book);
  expect(book.aim).toBe('force');
  year.units = year.units.slice(0, 10);
  stepYear(year, 119);
  think(senses(year, 'enemy'), book);
  expect(book.aim).toBe('force');
  stepYear(year);
  think(senses(year, 'enemy'), book);
  expect(book.aim).toBe('friends');
});

test('private marches and recruitment cannot change the other plan over time', () => {
  for (const side of sides) {
    const rival = side === 'player' ? 'enemy' : 'player';
    const still = newYear(),
      moving = newYear();
    const before = memory(),
      after = memory();
    const ids = moving.units.filter((unit) => unit.side === rival).map((unit) => unit.id);
    expect(
      issue(moving, rival, {
        type: 'field',
        ids,
        stance: 'hold',
        pos: { x: rival === 'player' ? -38 : 38, z: 24 },
      }),
    ).toBeNull();
    expect(issue(moving, rival, { type: 'raise', army: 1, kind: 'moth' })).toBeNull();
    for (let index = 0; index < 6; index++) {
      stepYear(still, 15);
      stepYear(moving, 15);
      const left = senses(still, side),
        right = senses(moving, side);
      expect(left).toStrictEqual(right);
      expect(think(left, before)).toStrictEqual(think(right, after));
    }
  }
});

test('new aid can displace a planned answer without wasting a turn', () => {
  const year = newYear();
  const book = memory();
  const realm = year.realms.enemy;
  realm.gold = 21;
  realm.food = 44;
  year.calls.enemy = [{ id: 1, place: 'redreach', need: 'gold', expires: 44 }];
  const plans = think(senses(year, 'enemy'), book).filter((plan) => plan.deal === 'answer');
  expect(plans).toHaveLength(1);
  realm.aid = 'saltmere';
  realm.promise = { place: 'glasscourt', due: 30 };
  year.units[9].hit = 0;
  expect(senses(year, 'enemy').calls).toHaveLength(0);
  resolveTurn(year, 'enemy', plans, book);
  expect(realm.helped).toBe(true);
  expect(year.calls.enemy).toHaveLength(1);
  expect(book.turn).toBe(1);
});

test('200 complete two sided wars replay exactly without either brain', () => {
  const swings: number[] = [];
  let onTime = 0,
    noRush = 0;
  let leads = 0,
    reversals = 0,
    free = 0,
    sworn = 0;
  const wins = Object.fromEntries(styles.map((style) => [style, 0]));
  for (let index = 0; index < 200; index++) {
    const { year, full, pair, gap, quiet, firstOath, majority, changes } = trial(index);
    expect(year.tick, `early loss in war ${index}`).toBeGreaterThanOrEqual(480);
    for (const side of sides) {
      expect(full[side].gold / year.tick).toBeLessThan(0.1);
      expect(full[side].food / year.tick).toBeLessThan(0.1);
    }
    if (firstOath >= 120 && firstOath <= 210) onTime++;
    if (!majority || majority >= 480) noRush++;
    swings.push(changes);
    expect(year.winner).not.toBe('draw');
    expect(year.winner).toBeTruthy();
    const copy = replayYear(JSON.parse(JSON.stringify(recordYear(year))));
    expect(copy, `war ${index}`).toStrictEqual(year);
    expect(gap, `orders in war ${index}`).toBeLessThan(30);
    expect(quiet, `choices in war ${index}`).toBeLessThan(30);
    if (year.winner && year.winner !== 'draw') wins[pair[year.winner]]++;
    if (year.tick > 960 && year.summer !== 'neutral') {
      leads++;
      if (year.winner !== 'draw' && year.winner !== year.summer) reversals++;
    }
    for (const seat of year.seats)
      if (seat.oath !== 'neutral') {
        sworn++;
        if (seat.guard === 'neutral') free++;
      }
  }
  expect(reversals / leads).toBeGreaterThanOrEqual(0.25);
  expect(onTime).toBeGreaterThanOrEqual(180);
  expect(noRush).toBeGreaterThanOrEqual(180);
  swings.sort((left, right) => left - right);
  expect((swings[99] + swings[100]) / 2).toBeGreaterThanOrEqual(3);
  expect(reversals / leads).toBeLessThanOrEqual(0.4);
  expect(free / sworn).toBeGreaterThan(1 / 3);
  for (const style of styles) expect(wins[style] / 80, style).toBeLessThanOrEqual(0.65);
}, 180000);

test('a spring march takes half a minute to town and over 90 seconds across the valley', () => {
  const { town, across } = marchTimes();
  expect(town).toHaveLength(24);
  expect(across).toHaveLength(24);
  expect(Math.min(...town)).toBeGreaterThanOrEqual(30);
  expect(Math.max(...town)).toBeLessThanOrEqual(40);
  expect(Math.min(...across)).toBeGreaterThanOrEqual(90);
});

test('three earned oaths bring double gifts and aid, not a victory clock', () => {
  const year = newYear();
  for (const place of ['elderfen', 'highmere', 'glasscourt', 'glasscourt']) {
    expect(issue(year, 'player', { type: 'court', place, deal: 'pledge' })).toBeNull();
    stepYear(year, 30);
  }
  stepYear(year, 479 - year.tick);
  expect(year.seats.filter((seat) => seat.oath === 'player')).toHaveLength(2);
  stepYear(year);
  expect(
    year.seats.filter((seat) => seat.oath === 'player' && seat.guard === 'neutral'),
  ).toHaveLength(3);
  expect(year.fear).toBe('enemy');
  expect(year.realms.enemy.aid).toBeTruthy();
  expect(issue(year, 'enemy', { type: 'court', place: 'saltmere', deal: 'gift' })).toBeNull();
  expect(year.seats[3].favor).toBe(-8);
  stepYear(year, THAW - year.tick - 1);
  expect(year.winner).toBeNull();
  expect(stepYear(year).winner).toBe('player');
  expect(replayYear(recordYear(year))).toStrictEqual(year);
});

test('on Press Bran runs past his post, while Nessa asks before facing a larger force', () => {
  for (const army of [0, 1]) {
    const year = newYear();
    const captain = year.units[army * 3];
    year.units = [captain, year.units[9], year.units[10]];
    for (const [index, unit] of year.units.entries()) {
      unit.x = index ? -9.5 + index * 0.5 : -22;
      unit.z = 0;
      unit.goal = point(unit);
    }
    const press = () =>
      issue(year, 'player', {
        type: 'field',
        ids: [captain.id],
        stance: 'press',
        pos: { x: -21.5, z: 0 },
      });
    expect(press()).toBeNull();
    stepYear(year, 2);
    if (army === 0) expect(captain.x).toBeGreaterThan(-21.5);
    else {
      expect(captain.x).toBe(-22);
      expect(captain.caution).toBe(-1);
      expect(press()).toBeNull();
      stepYear(year);
      expect(captain.x).toBeGreaterThan(-22);
    }
  }
});

test('gold alone cannot buy trust, a patrol earns it in stages, and a guard only overrides it while present', () => {
  const year = newYear();
  const seat = year.seats[0];
  expect(disposition(seat, 'player')).toBe('Cold');
  for (let index = 0; index < 8; index++) {
    expect(issue(year, 'player', { type: 'court', deal: 'bread', place: seat.id })).toBeNull();
    expect(issue(year, 'player', { type: 'court', deal: 'gift', place: seat.id })).toBeTruthy();
    stepYear(year, 15);
  }
  expect(seat.favor).toBe(16);
  expect(issue(year, 'player', { type: 'court', deal: 'bread', place: seat.id })).toBeTruthy();
  expect(replayYear(recordYear(year))).toStrictEqual(year);
  expect(disposition(seat, 'player')).toBe('Listening');
  expect(seat.oath).toBe('neutral');
  const patrol = year.units[0];
  Object.assign(patrol, point(seat), { goal: point(seat) });
  stepYear(year, 20);
  expect(disposition(seat, 'player')).toBe('Leaning');
  stepYear(year, 50);
  expect(seat.oath).toBe('player');
  Object.assign(patrol, keeps.player, { goal: point(keeps.player) });
  const guard = year.units[9];
  Object.assign(guard, point(seat), { goal: point(seat) });
  stepYear(year, 95);
  expect(seat.oath).toBe('enemy');
  Object.assign(guard, keeps.enemy, { goal: point(keeps.enemy) });
  stepYear(year);
  expect(seat.oath).toBe('player');
});

test('reinforcements can finish a drill after a lone guard has taken Saltmere', () => {
  for (const version of [7, 8] as const) {
    const year = newYear(17, null, version);
    const seat = year.seats[3];
    const post = (ids: string[]) =>
      issue(year, 'player', { type: 'field', ids, stance: 'hold', pos: point(seat) });
    expect(post(['player0'])).toBeNull();
    stepYear(year, 300);
    expect(seat.guard).toBe('player');
    expect(post(['player1', 'player2'])).toBeNull();
    while (year.tick < 470 && seat.drill < 19) stepYear(year);
    expect(seat.drill).toBe(19);
    expect(seat.hearings.player.proof).toBe('');
    stepYear(year);
    expect(seat.seconds).toBe(0);
    expect(seat.hearings.player.proof).toBe(version === 7 ? '' : 'squads trained my guard');
    stepYear(year, 50);
    expect(seat.willing).toBe(version === 7 ? 'neutral' : 'player');
    expect(replayYear(JSON.parse(JSON.stringify(recordYear(year))))).toStrictEqual(year);
  }
});

test('repeating a stopped stance confirms Nessa’s route instead of discarding it', () => {
  const year = newYear();
  const scout = year.units[3];
  const order = { type: 'field' as const, ids: [scout.id], stance: 'hold' as const };
  const goal = { x: 45, z: 0 };
  expect(issue(year, 'player', { ...order, pos: goal })).toBeNull();
  while (year.tick < 200 && scout.caution !== -1) stepYear(year);
  expect(scout.caution).toBe(-1);
  const stopped = scout.x;
  expect(issue(year, 'player', order)).toBeNull();
  expect(scout.goal).toEqual(goal);
  stepYear(year);
  expect(scout.x).toBeGreaterThan(stopped);
  expect(replayYear(recordYear(year))).toStrictEqual(year);
});

test('the court forecast includes the full wait for a late deed', () => {
  const year = newYear();
  const seat = year.seats[4];
  expect(issue(year, 'player', { type: 'court', place: seat.id, deal: 'gift' })).toBeNull();
  stepYear(year, 140);
  const forecast = () => decisionAt(year.tick, year.seats, seat, 'player');
  expect(forecast()).toBeNull();
  expect(issue(year, 'player', { type: 'court', place: seat.id, deal: 'store' })).toBeNull();
  expect(forecast()).toBe(191);
  stepYear(year, 50);
  expect(forecast()).toBe(191);
  expect(seat.oath).toBe('neutral');
  stepYear(year);
  expect(seat.oath).toBe('player');
});

test('the thaw breaks a tied vote by Word and never leaves an empty crown', () => {
  for (const side of sides) {
    const year = newYear();
    year.realms[side].word++;
    expect(stepYear(year, THAW).winner).toBe(side);
  }
  expect(sides).toContain(stepYear(newYear(), THAW).winner);
});

test('the flood limits even an uncontested mass siege on either bank', () => {
  for (const side of sides) {
    const year = newYear();
    year.units = year.units.filter((unit) => unit.side !== side);
    for (const unit of year.units) {
      Object.assign(unit, keeps[side]);
      unit.goal = point(unit);
    }
    stepYear(year, 479);
    expect(year.keeps[side]).toBeGreaterThan(0);
    expect(year.winner).toBeNull();
    expect(year.keeps[side]).toBeLessThan(560);
  }
});

test('Tove waits for confirmation and a burned bridge reroutes both sides until repaired', () => {
  const year = newYear();
  const unit = year.units[6];
  const retreat = { type: 'field', ids: [unit.id], stance: 'back' } as const;
  for (const expected of ['hold', 'back']) {
    expect(issue(year, 'player', { ...retreat, ids: [unit.id] })).toBeNull();
    expect(unit.stance).toBe(expected);
  }
  Object.assign(unit, { x: -4, z: -14, goal: { x: -4, z: -14 } });
  expect(issue(year, 'player', { type: 'bridge', crossing: -14, repair: false })).toBeNull();
  stepYear(year, 10);
  expect(march(unit, keeps.enemy, year.tick, year.version, year.bridge).z).toBeGreaterThan(-14);
  expect(issue(year, 'player', { type: 'bridge', crossing: -14, repair: true })).toBeNull();
  expect(year.bridge).toBeNull();
});
