import { expect, test } from 'vitest';
import { senses } from '../src/brain';
import { distinct, line, rank, preview, verify } from '../src/brain/story/story';
import { labelBeats } from '../src/brain/story/counterfactual';
import { trial } from '../src/brain/trials';
import { finalCouncil, issue, newYear, recordYear, stepYear, THAW } from '../src/sim/year';
import { ceremony } from '../src/ui/year-cards';

test('only replay-checked changes get a counterfactual clause at the crown', () => {
  const year = newYear(17);
  stepYear(year, 950);
  expect(issue(year, 'player', { type: 'court', place: 'highmere', deal: 'store' })).toBeNull();
  expect(issue(year, 'enemy', { type: 'court', place: 'saltmere', deal: 'bread' })).toBeNull();
  stepYear(year, THAW);
  const record = recordYear(year);
  const ranked = rank(record);
  const ending = verify(record, ranked, () => false);
  expect(ending).toEqual({
    verified: true,
    lines: ['15:50 · You set aside winter food. Without it, Veyra wins on a tiebreak.'],
  });
  const info = senses(year, 'player');
  const council = finalCouncil(year);
  expect(ceremony(info, 0, null, council, undefined, ending)).not.toContain('What decided it');
  for (const spoil of [null, 'seal'] as const) {
    const card = ceremony(info, 5, spoil, council, undefined, ending);
    expect(card).toContain('What decided it');
    expect(card).toContain(ending.lines[0]);
  }
  const fallback = ceremony(info, 5, null, council, undefined, preview(ranked));
  expect(fallback).toContain('not replay-checked');
  expect(fallback).not.toContain('Without it');
});

test('five checks at most; a timeout discards partial claims but preserves the ranking', () => {
  const record = recordYear(trial(0).year);
  const ranked = rank(record);
  expect(ranked.every(({ score }) => score > 0 && score < 1)).toBe(true);
  expect(ranked[0].score).toBeGreaterThan(ranked.at(-1)!.score);
  let checks = 0;
  const ending = verify(record, ranked, () => ++checks > 5);
  expect(checks).toBe(5);
  expect(ending.verified).toBe(true);
  expect(ending.lines.length).toBeLessThanOrEqual(3);
  checks = 0;
  const fallback = verify(record, ranked, () => ++checks === 2);
  expect(fallback).toEqual(preview(ranked));
  expect(fallback.lines).toHaveLength(2);
  expect(fallback.lines.join(' ')).not.toContain('Without');
});

test('the crown does not claim a change that disappears with a delay', () => {
  const year = newYear(17);
  stepYear(year, 100);
  expect(issue(year, 'player', { type: 'court', place: 'highmere', deal: 'store' })).toBeNull();
  const record = recordYear(stepYear(year, THAW));
  const ranked = rank(record);
  const [label] = labelBeats(record);
  expect(label).toMatchObject({ weighty: true, winnerChanged: true, decisive: false });
  expect(line(ranked[0], label)).not.toContain('Without');
  expect(verify(record, ranked, () => false)).toEqual({ verified: true, lines: [] });
});

test('one beat per side, court and consequence, even when the score differs', () => {
  const year = newYear(17);
  stepYear(year, 950);
  expect(issue(year, 'player', { type: 'court', place: 'highmere', deal: 'store' })).toBeNull();
  const record = recordYear(stepYear(year, THAW));
  const [candidate] = rank(record);
  const [label] = labelBeats(record);
  const first = { candidate, label };
  const changed = { ...label, without: { ...label.without, enemy: 2 } };
  const court = { ...label, winnerChanged: false };
  const otherSide = { ...candidate, features: { ...candidate.features, side: 'enemy' as const } };
  const otherTown = {
    ...candidate,
    features: { ...candidate.features, court: 'redreach' as const },
  };
  const other = { ...otherSide, features: { ...otherSide.features, court: 'redreach' as const } };
  const second = { candidate: other, label: court };
  expect(
    distinct([
      first,
      { candidate: otherSide, label: court },
      { candidate: otherTown, label: court },
      { candidate: other, label: changed },
      second,
    ]),
  ).toEqual([first, second]);
});
