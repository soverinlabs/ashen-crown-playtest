import { expect, test } from 'vitest';
import { decisionDue } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { distance, other } from '../src/sim/data';
import { feudReady } from '../src/sim/polish';
import { keeps, newYear, point, recallYear, stepYear, THAW } from '../src/sim/year';

test('Patient delays planning without changing the starting armies, courts or supplies', () => {
  const fair = newYear(17, null, 9);
  const slow = newYear(17, null, 9, { pace: 'Patient' });
  expect({ ...slow, pace: 'Fair' }).toEqual(fair);
  const turns: number[] = [];
  while (slow.tick <= 240) {
    if (decisionDue(slow, 'enemy')) turns.push(slow.tick);
    expect(decisionDue(slow, 'player')).toBe(slow.tick % 15 === 0);
    stepYear(slow);
  }
  expect(turns).toEqual([120, 180, 240]);
});

test('only opposing oaths tip a close rivalry into a feud', () => {
  expect(feudReady(1.9, 'player', 'enemy')).toBe(true);
  expect(feudReady(1.9, 'enemy', 'player')).toBe(true);
  expect(feudReady(1.9, 'player', 'player')).toBe(false);
  expect(feudReady(1.9, 'neutral', 'enemy')).toBe(false);
});

test.each([
  [5, []],
  [3, ['redreach']],
  [17, ['redreach', 'elderfen']],
] as const)('the rivalries in year %i each erupt at most once', (seed, pairs) => {
  const year = newYear(seed, null, 9);
  const declarations: string[] = [];
  while (year.tick < THAW && !year.winner) {
    stepYear(year);
    const feud = year.houses!.feud;
    if (feud?.announce !== year.tick) continue;
    expect(feud.start - year.tick).toBe(30);
    expect(
      year.news.filter((item) => item.tick === year.tick && item.text.startsWith('Feud declared:')),
    ).toHaveLength(1);
    declarations.push(feud.a);
  }
  expect(declarations).toEqual(pairs);
  expect(year.houses!.feudsBegun).toBe(pairs.length);
});

test('both ladder orders in war 206 follow a close approach, and a fallen tower is restored', () => {
  const { year } = baseTrial(206);
  expect(year.siege!.stats).toMatchObject({
    ladderOrders: 2,
    climbs: 1,
    towersLost: 1,
    towersRebuilt: 1,
  });
  for (const [index, { command, tick, side }] of year.journal.entries()) {
    if (command.type !== 'siege' || command.action !== 'ladder') continue;
    const state = recallYear(year, tick);
    const levy = state.units.find((unit) => unit.id === command.id)!;
    expect(levy.kind).toBe('levy');
    expect(distance(levy, keeps[other(side)])).toBeLessThanOrEqual(22);
    expect(levy.hp).toBeGreaterThanOrEqual(65);
    expect(year.journal[index - 1]).toMatchObject({
      tick,
      side,
      command: {
        type: 'field',
        ids: [levy.id],
        stance: 'hold',
        pos: point(state.siege!.forts[other(side)].gate),
      },
    });
  }
  const tower = (tick: number) => recallYear(year, tick).siege!.forts.player.towers[3];
  expect(tower(938)).toMatchObject({ hp: 0, rebuild: null });
  expect(tower(1054)).toMatchObject({ hp: 0, rebuild: 1084 });
  expect(tower(1084)).toMatchObject({ hp: 100, rebuild: null });
});
