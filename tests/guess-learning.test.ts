import { expect, test } from 'vitest';
import { memory, playTurn, senses } from '../src/brain';
import { aims, features, targets } from '../src/brain/guess/features';
import { blankProfile, clip, commonAim, learn } from '../src/brain/guess/learning';
import { predict, softmax } from '../src/brain/guess/model';
import { completedProfile, newGuess, observe, speak, witness } from '../src/brain/guess/policy';
import weights from '../src/brain/guess/weights.json';
import { issue, keeps, newYear, recordYear, replayYear, stepYear } from '../src/sim/year';
import {
  learned,
  opening,
  profileKey,
  readProfile,
  theory,
  writeProfile,
} from '../src/ui/year-guess';

test('one batch raises both revealed probabilities; even repeated steps stay clipped', () => {
  const base = structuredClone(weights);
  const { adjustment } = blankProfile();
  const values = features(senses(newYear(), 'enemy'), []);
  learn(adjustment, [values], 'friends', 'elderfen');
  for (const [head, index] of [
    ['aim', aims.indexOf('friends')],
    ['target', targets.indexOf('elderfen')],
  ] as const) {
    expect(softmax(weights[head], values, adjustment[head])[index]).toBeGreaterThan(
      softmax(weights[head], values)[index],
    );
  }
  for (let count = 0; count < 250; count++) learn(adjustment, [values], 'friends', 'elderfen');
  expect(Math.max(...Object.values(adjustment).flat(2).map(Math.abs))).toBe(clip);
  expect(weights).toStrictEqual(base);
});

test('a forced oath trains once, on guesses in the prior 90 seconds, not the reveal', () => {
  const guess = newGuess();
  const year = newYear();
  observe(senses(year, 'player'), guess);
  expect(guess.learning.samples).toHaveLength(0);
  for (const tick of [0, 15, 90]) {
    year.tick = tick;
    observe(senses(year, 'enemy'), guess);
  }
  const expected = blankProfile();
  learn(
    expected.adjustment,
    guess.learning.samples.slice(1).map((sample) => sample.values),
    'force',
    'saltmere',
  );
  year.tick = 105;
  const seat = year.seats.find((place) => place.id === 'saltmere')!;
  seat.guard = seat.oath = 'player';
  witness(senses(year, 'player'), guess);
  expect(guess.learning.profile.counts.force).toBe(0);
  observe(senses(year, 'enemy'), guess);
  witness(senses(year, 'enemy'), guess);
  expect(guess.learning.profile.adjustment).toStrictEqual(expected.adjustment);
  expect(guess.learning.profile.counts).toEqual({ force: 1, friends: 0, keep: 0 });
  expect(guess.moment).toBeUndefined();
  expect(guess.prediction).toEqual(
    predict(weights, guess.learning.samples.at(-1)!.values, expected.adjustment),
  );
});

test('hidden orders and squads cannot change learning; only a visible keep arrival counts', () => {
  function war(hidden: boolean) {
    const year = newYear(17);
    const guess = newGuess();
    const scout = year.units.find((unit) => unit.side === 'player')!;
    if (hidden) {
      scout.z += 4;
      scout.goal = keeps.enemy;
      year.seats[0].hearings.player.proof = 'secret';
      year.news.push({ tick: 0, text: 'Redreach', side: 'player' });
    }
    observe(senses(year, 'enemy'), guess);
    expect(guess.learning.profile.counts.keep).toBe(0);
    Object.assign(scout, keeps.enemy);
    year.tick = 5;
    witness(senses(year, 'enemy'), guess);
    year.tick = 6;
    witness(senses(year, 'enemy'), guess);
    expect(guess.learning.profile.counts.keep).toBe(1);
    expect(guess.learning.profile.adjustment).not.toEqual(blankProfile().adjustment);
    return completedProfile(guess);
  }
  expect(war(true)).toStrictEqual(war(false));
});

test('only voiced courts count, even if a later silent prediction disagrees', () => {
  const year = newYear();
  const guess = newGuess();
  observe(senses(year, 'enemy'), guess);
  expect(guess.voiced).toBeUndefined();
  speak(year.news, guess);
  const chip = theory(guess.voiced!);
  expect(chip).toContain('Redreach');
  year.tick = 15;
  observe(senses(year, 'enemy'), guess);
  guess.prediction!.target = { label: 'elderfen', confidence: 1 };
  speak(year.news, guess);
  expect(theory(guess.voiced!)).toBe(chip);
  year.tick = 16;
  year.seats[0].oath = 'player';
  witness(senses(year, 'enemy'), guess);
  expect(guess.moment?.text).toContain('Veyra saw it coming.');
  year.tick = 960;
  year.seats[1].oath = 'player';
  witness(senses(year, 'enemy'), guess);
  expect(guess.learning.profile).toMatchObject({ right: 1, fooled: 1, first: 'redreach' });
  expect(commonAim(guess.learning.profile)).toBe('friends');
  expect(learned(guess, true)).toContain('Spring: 1 of 1 right · Winter: 0 of 1 right');
  expect(senses(year, 'enemy').news).toEqual([]);
  expect(year.news).toEqual([]);
  observe(senses(year, 'enemy'), guess);
  guess.prediction!.target = { label: 'elderfen', confidence: 1 };
  speak(year.news, guess);
  expect(theory(guess.voiced!)).toContain('Elderfen');
});

function feint() {
  const year = newYear(17, null, 8, { events: 'trained' });
  const book = memory(undefined, true);
  const guess = book.guess!;
  while (!year.winner) {
    if (year.tick === 10) {
      const ids = senses(year, 'player')
        .own.filter((unit) => unit.army === 0)
        .map((unit) => unit.id);
      const { x, z } = year.seats[1];
      expect(
        issue(year, 'player', { type: 'field', ids, pos: { x, z }, stance: 'hold' }),
      ).toBeNull();
    }
    if (year.tick % 15 === 0) playTurn(year, 'enemy', book);
    stepYear(year);
    witness(senses(year, 'enemy'), guess);
    if (year.tick === 300) {
      expect(senses(year, 'player').news.at(-1)?.text).toBe(
        'You fooled Veyra. She was watching Redreach; Elderfen swore to you.',
      );
    }
  }
  expect(replayYear(recordYear(year))).toStrictEqual(year);
  return completedProfile(guess);
}

test('the same demo war learns exactly the same profile; only the adjustment and profile carry', () => {
  const first = feint();
  expect(first).toStrictEqual(feint());
  expect(opening(first)).toContain('Elderfen first');
  const next = memory(undefined, true, first).guess!;
  expect(next.voiced).toBeUndefined();
  expect(next.learning.profile.first).toBeUndefined();
  expect(next.learning.seasons.every(({ right, fooled }) => !right && !fooled)).toBe(true);
  const view = senses(newYear(), 'enemy');
  observe(view, next);
  expect(next.prediction).toEqual(predict(weights, features(view, []), first.adjustment));
  expect(completedProfile(next).wars).toBe(2);
  expect(first.wars).toBe(1);
  expect(next.learning.profile.adjustment).not.toBe(first.adjustment);
});

test('one versioned entry round trips, rejects corrupt adjustments and can be forgotten', () => {
  const entries = new Map<string, string>();
  const store = () => ({
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  });
  const profile = completedProfile(newGuess());
  profile.first = 'elderfen';
  profile.adjustment.target[0][1] = clip;
  profile.counts.force = profile.fooled = 3;
  expect(readProfile(store)).toBeUndefined();
  expect(writeProfile(profile, store)).toBe(true);
  expect([...entries.keys()]).toEqual([profileKey]);
  expect(readProfile(store)).toStrictEqual(profile);
  expect(writeProfile(undefined, store)).toBe(true);
  expect(entries.size).toBe(0);
  profile.adjustment.target[0][1] = clip * 2;
  writeProfile(profile, store);
  expect(readProfile(store)).toBeUndefined();
  entries.set(profileKey, '{');
  expect(readProfile(store)).toBeUndefined();
});

test('missing storage, blocked access and failed writes are harmless', () => {
  const blocked = (): never => {
    throw Error('denied');
  };
  for (const store of [
    () => undefined,
    blocked,
    () => ({ getItem: blocked, setItem: blocked, removeItem: blocked }),
  ]) {
    expect(readProfile(store)).toBeUndefined();
    expect(writeProfile(blankProfile(), store)).toBe(false);
    expect(writeProfile(undefined, store)).toBe(false);
  }
});
