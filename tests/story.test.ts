import { expect, test } from 'vitest';
import { trial } from '../src/brain/trials';
import {
  beats,
  compare,
  labelBeats,
  outcome,
  replayDelayed,
  replayWithout,
} from '../src/brain/story/counterfactual';
import { describe } from '../src/brain/story/features';
import { vector } from '../src/brain/story/model';
import { issue, newYear, recordYear, stepYear, THAW } from '../src/sim/year';

function giftWar(contested = true) {
  const year = newYear(17);
  const place = 'highmere';
  stepYear(year, 60);
  expect(issue(year, 'player', { type: 'court', place, deal: 'store' })).toBeNull();
  expect(issue(year, 'enemy', { type: 'court', place, deal: 'gift' })).toBeNull();
  stepYear(year, 140);
  expect(issue(year, 'player', { type: 'court', place, deal: 'gift' })).toBeNull();
  if (contested) {
    stepYear(year, 15);
    expect(issue(year, 'enemy', { type: 'court', place, deal: 'gift' })).toBeNull();
  }
  return stepYear(year, THAW);
}

test('omitting nothing reproduces the complete finished state, including the journal', () => {
  const { year } = trial(2);
  const record = recordYear(year);
  expect(replayWithout(record)).toEqual({ year, refused: 0 });
  expect(record).toEqual(recordYear(year));
});

test('the gift that alone restores Highmere’s oath changes the winner and the decisive court', () => {
  const year = giftWar();
  expect(outcome(year)).toMatchObject({ winner: 'player', court: 'highmere', player: 1 });
  const record = recordYear(year);
  const labels = labelBeats(record);
  expect(labels[2]).toMatchObject({
    side: 'player',
    decisive: true,
    weighty: true,
    winnerChanged: true,
    courtChanged: true,
    marginChange: -1,
    refused: 0,
    without: { winner: 'enemy', court: null, player: 0 },
  });
  expect(labels[1]).toMatchObject({ side: 'enemy', decisive: false, weighty: false });
  beats(record).forEach((beat, index) => {
    expect(labels[index]).toEqual(
      compare(
        outcome(year),
        beat.side,
        replayWithout(record, beat.indices),
        labels[index].delayed && outcome(replayDelayed(record, beat.indices).year),
      ),
    );
  });
});

test('a delay that restores the original winner and court rules out a raw hit', () => {
  const year = giftWar(false);
  const record = recordYear(year);
  const delayed = replayDelayed(record, [2]);
  expect(delayed.refused).toBe(0);
  expect(delayed.year.journal[2].tick).toBe(220);
  expect(outcome(delayed.year)).toEqual(outcome(year));
  expect(labelBeats(record)[2]).toMatchObject({
    winnerChanged: true,
    courtChanged: true,
    weighty: true,
    decisive: false,
  });
});

test('opening orders, recruits and grain purchases stay in the war but never become candidates', () => {
  const year = newYear();
  const place = 'elderfen';
  stepYear(year, 59);
  expect(issue(year, 'player', { type: 'court', place, deal: 'gift' })).toBeNull();
  expect(issue(year, 'player', { type: 'field', ids: ['player0'], stance: 'hold' })).toBeNull();
  stepYear(year);
  expect(issue(year, 'enemy', { type: 'court', place, deal: 'grain' })).toBeNull();
  expect(issue(year, 'player', { type: 'court', place, deal: 'pledge' })).toBeNull();
  stepYear(year);
  expect(issue(year, 'player', { type: 'raise', kind: 'moth', army: 1 })).toBeNull();
  expect(issue(year, 'player', { type: 'field', ids: ['player9'], stance: 'hold' })).toBeNull();
  stepYear(year, 19);
  expect(issue(year, 'player', { type: 'field', ids: ['player9'], stance: 'press' })).toBeNull();
  const record = recordYear(stepYear(year, THAW));
  expect(beats(record).map(({ indices }) => indices)).toEqual([[3], [6]]);
  expect(describe(record)[0].features.before).toBe(4);
  expect(replayWithout(record).year).toEqual(year);
});

test('field windows are bounded from the first order, even with other orders interleaved', () => {
  const year = newYear(19, 'seal');
  stepYear(year, 61);
  const hold = (side: 'player' | 'enemy') => {
    expect(issue(year, side, { type: 'field', ids: [`${side}0`], stance: 'hold' })).toBeNull();
  };
  hold('player');
  stepYear(year, 10);
  hold('enemy');
  expect(issue(year, 'player', { type: 'raise', kind: 'moth', army: 1 })).toBeNull();
  stepYear(year, 10);
  hold('player');
  stepYear(year);
  hold('player');
  hold('enemy');
  const record = recordYear(stepYear(year, THAW));
  expect(beats(record).map((beat) => beat.indices)).toEqual([[0, 3], [1, 5], [4]]);
  expect(describe(record).map(({ features }) => features.orders)).toEqual([2, 2, 1]);
  const delayed = replayDelayed(record, [0, 3]);
  expect(delayed.refused).toBe(0);
  expect(delayed.year.journal).toEqual([
    record.commands[1],
    record.commands[2],
    { ...record.commands[0], tick: 81 },
    record.commands[4],
    record.commands[5],
    { ...record.commands[3], tick: 101 },
  ]);
  expect(replayWithout(record).year).toEqual(year);
});

test('a missing recruit invalidates only its later order; play continues to the thaw', () => {
  const year = newYear();
  expect(issue(year, 'enemy', { type: 'raise', kind: 'kiln', army: 0 })).toBeNull();
  expect(issue(year, 'enemy', { type: 'field', ids: ['enemy9'], stance: 'press' })).toBeNull();
  stepYear(year, 60);
  expect(issue(year, 'enemy', { type: 'court', place: 'highmere', deal: 'store' })).toBeNull();
  const record = recordYear(stepYear(year, THAW));
  const replay = replayWithout(record, [0]);
  expect(replay.refused).toBe(1);
  expect(replay.year.journal).toEqual(record.commands.slice(2));
  expect(replay.year.tick).toBe(THAW);
  expect(labelBeats(record)).toMatchObject([{ refused: 0, marginChange: -1 }]);
});

test('features need only a serialized factual journal, never an omission or its label', () => {
  const year = newYear();
  stepYear(year, 60);
  expect(issue(year, 'enemy', { type: 'court', place: 'elderfen', deal: 'pledge' })).toBeNull();
  stepYear(year, 30);
  expect(issue(year, 'enemy', { type: 'court', place: 'elderfen', deal: 'gift' })).toBeNull();
  const record = recordYear(stepYear(year, THAW));
  const rows = describe(JSON.parse(JSON.stringify(record)));
  expect(rows[0].features).toMatchObject({
    before: 0,
    after: 0,
    deed: true,
    kept: true,
    broken: false,
  });
  expect(rows[1].features).toMatchObject({ before: 9, after: 13, deed: false, kept: false });
  expect(rows).toEqual(describe(record));
  for (const { features } of rows) {
    const contaminated = { ...features, decisive: true, refused: 50, marginChange: 2 };
    expect(vector(features)).toEqual(vector(contaminated));
    expect(vector(features).every(Number.isFinite)).toBe(true);
  }
});
