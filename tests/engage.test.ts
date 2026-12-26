import { expect, test } from 'vitest';
import { startPlan, stepPlan } from '../src/brain/carry2';
import { GBNF, parse, plain, REGEX, valid, VERSION } from '../src/brain/plan2';
import { issue, newYear, recordYear, replayYear, stepYear } from '../src/sim/year';

const engagePlan = 'everyone engage redreach start=now until=never\nend';
const oldPlan = 'bran hold north_crossing start=now until=done\nend';

test('2.1 plans with engage parse and validate', () => {
  expect(VERSION).toBe('2.1');
  expect(GBNF).toContain('"engage"');
  expect(REGEX).toContain('engage');
  expect(valid(engagePlan)).toBe(true);
  expect(parse(engagePlan).steps[0]).toMatchObject({
    kind: 'field',
    troop: 'everyone',
    stance: 'engage',
    place: 'redreach',
  });
  expect(valid('nessa engage north_crossing start=my_word until=done')).toBe(true);
  expect(parse('bran_kilns engage saltmere start=now until=done').steps[0]).toMatchObject({
    troop: 'bran_kilns',
    stance: 'engage',
    place: 'saltmere',
  });
});

test('plans without engage are unchanged', () => {
  expect(valid(oldPlan)).toBe(true);
  expect(parse(oldPlan)).toEqual({
    steps: [
      {
        kind: 'field',
        troop: 'bran',
        stance: 'hold',
        place: 'north_crossing',
        start: { fact: 'now' },
        until: { fact: 'done' },
      },
    ],
    rules: [],
  });
  expect(plain(oldPlan)).toBe('Bran and his company: hold the north crossing, straight away');
  expect(plain('everyone press redreach start=now until=never')).toBe(
    'Everyone: press on to Redreach, straight away, and keep doing it all war',
  );
});

test('engage for everyone splits into per-captain orders with the right stances', () => {
  const year = newYear();
  const plan = startPlan(year, 'player', engagePlan);
  stepPlan(year, 'player', plan, issue);
  const field = year.journal
    .filter((row) => row.command.type === 'field')
    .map((row) => row.command);
  expect(field).toHaveLength(3);
  const byArmy = (army: number) =>
    year.units
      .filter((unit) => unit.side === 'player' && unit.army === army)
      .map((unit) => unit.id);
  expect(field[0]).toMatchObject({ stance: 'press', ids: byArmy(0) });
  expect(field[1]).toMatchObject({ stance: 'hold', ids: byArmy(1) });
  expect(field[2]).toMatchObject({ stance: 'press', ids: byArmy(2) });
  expect(
    year.units
      .filter((unit) => unit.side === 'player' && unit.army === 0)
      .every((unit) => unit.stance === 'press'),
  ).toBe(true);
  expect(
    year.units
      .filter((unit) => unit.side === 'player' && unit.army === 1)
      .every((unit) => unit.stance === 'hold'),
  ).toBe(true);
  expect(
    year.units
      .filter((unit) => unit.side === 'player' && unit.army === 2)
      .every((unit) => unit.stance === 'press'),
  ).toBe(true);
  expect(plan.reports.join('\n')).toMatch(/Bran: /);
  expect(plan.reports.join('\n')).toMatch(/Nessa: /);
  expect(plan.reports.join('\n')).toMatch(/Tove: /);
});

test("a captain's kind follows that captain", () => {
  const year = newYear();
  const kiln = year.units.find(
    (unit) => unit.side === 'player' && unit.army === 0 && unit.kind === 'kiln',
  );
  expect(kiln).toBeTruthy();
  const plan = startPlan(year, 'player', 'bran_kilns engage redreach start=now until=never');
  stepPlan(year, 'player', plan, issue);
  const field = year.journal.filter((row) => row.command.type === 'field');
  expect(field).toHaveLength(1);
  expect(field[0].command).toMatchObject({ stance: 'press', ids: [kiln!.id] });
  expect(year.units.find((unit) => unit.id === kiln!.id)!.stance).toBe('press');

  const nessa = newYear();
  const nessaKiln = nessa.units.find(
    (unit) => unit.side === 'player' && unit.army === 1 && unit.kind === 'kiln',
  );
  const held = startPlan(nessa, 'player', 'nessa_kilns engage redreach start=now until=never');
  stepPlan(nessa, 'player', held, issue);
  expect(nessa.journal[0].command).toMatchObject({ stance: 'hold', ids: [nessaKiln!.id] });
});

test('the meaning line shows all three readings', () => {
  const meaning = plain(engagePlan);
  expect(meaning).toContain('Bran, his own way: charge Redreach');
  expect(meaning).toContain('Nessa, her own way: hold Redreach');
  expect(meaning).toContain('Tove, his own way: press on to Redreach');
  expect(meaning).toMatch(
    /Bran, his own way: charge Redreach · Nessa, her own way: hold Redreach · Tove, his own way: press on to Redreach/,
  );
});

test('replaying the same commands gives the same war', () => {
  const play = () => {
    const year = newYear(23);
    const plan = startPlan(year, 'player', 'everyone engage redreach start=now until=time:8');
    for (let tick = 0; tick < 20; tick++) {
      stepPlan(year, 'player', plan, issue);
      stepYear(year);
    }
    return year;
  };
  const first = play();
  const second = play();
  expect(second).toStrictEqual(first);
  expect(replayYear(recordYear(first))).toStrictEqual(first);
});

test('a captain does not repeat the same engage reply twice in a row', () => {
  const year = newYear();
  const first = startPlan(year, 'player', 'bran engage redreach start=now until=never');
  stepPlan(year, 'player', first, issue);
  const once = first.reports.find((line) => line.startsWith('Bran: '))!;
  const again = startPlan(year, 'player', 'bran engage saltmere start=now until=never');
  again.spoken = first.spoken;
  stepPlan(year, 'player', again, issue);
  const twice = again.reports.find((line) => line.startsWith('Bran: '))!;
  expect(twice).not.toBe(once);
});
