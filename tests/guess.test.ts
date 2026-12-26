import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { memory, resolveTurn, senses, think, type Senses } from '../src/brain';
import { features, type Observation } from '../src/brain/guess/features';
import { predict } from '../src/brain/guess/model';
import weights from '../src/brain/guess/weights.json';
import { trial } from '../src/brain/trials';
import { newYear, recordYear, replayYear, stepYear } from '../src/sim/year';

test('hidden squads, plans, hearings, stores and messages cannot change features or guesses', () => {
  const first = newYear(58);
  const second = newYear(58);
  for (const unit of second.units.filter((unit) => unit.side === 'player')) {
    unit.hp = 1;
    unit.z += 5;
    unit.goal = { x: 20, z: 10 };
    unit.stance = 'hold';
  }
  second.seats[0].hearings.player.proof = 'a private deed';
  second.realms.player.gold = 400;
  second.news.push({ tick: 0, side: 'player', text: 'March to Elderfen.' });
  const histories: Observation[][] = [[], []];
  for (let tick = 0; tick <= 45; tick += 15) {
    const vectors = [first, second].map((year, index) => {
      const view = senses(year, 'enemy');
      expect(view.foes).toHaveLength(0);
      const vector = features(view, histories[index]);
      histories[index].push(view);
      stepYear(year, 15);
      return vector;
    });
    expect(vectors[0]).toStrictEqual(vectors[1]);
    expect(predict(weights, vectors[0])).toStrictEqual(predict(weights, vectors[1]));
  }
});

test('movement requires a matching visible squad in the last 45 seconds', () => {
  const current = senses(newYear(), 'enemy');
  current.tick = 60;
  current.foes.push({ id: 'scout', kind: 'moth', hp: 90, x: 5, z: 0 });
  const earlier = structuredClone(current);
  earlier.tick = 15;
  earlier.foes[0].x = -15;
  const still = features(current, []);
  expect(features(current, [earlier])).not.toEqual(still);
  earlier.tick = 14;
  expect(features(current, [earlier])).toEqual(still);
  earlier.tick = 15;
  earlier.foes[0].id = 'other';
  expect(features(current, [earlier])).toEqual(still);
});

test('only a confident named court redirects an eligible gift; no new budget or orders', () => {
  const view = senses(newYear(), 'enemy');
  view.tick = 60;
  function gift(confidence: number, label: 'elderfen' | 'none' = 'elderfen') {
    const book = memory(undefined, true);
    book.guess!.history.push(view);
    book.guess!.prediction = {
      aim: { label: 'force', confidence: 1 },
      target: { label, confidence },
    };
    return think(view, book).find((plan) => plan.deal === 'gift')?.place;
  }
  expect(gift(0.699)).toBe('redreach');
  expect(gift(0.7)).toBe('elderfen');
  expect(gift(1, 'none')).toBe('redreach');
  view.seats[1].favor = 5;
  expect(gift(1)).toBe('redreach');
  view.seats[1].favor = 0;
  view.realm.gold = 0;
  expect(gift(1)).toBeUndefined();
});

test('a confident read prioritizes an answer without bypassing costs or exposing the guess early', () => {
  const year = newYear();
  const view = senses(year, 'enemy');
  view.calls = [
    { id: 1, place: 'elderfen', need: 'gold', expires: 30 },
    { id: 2, place: 'redreach', need: 'gold', expires: 30 },
  ];
  const answer = (enabled: boolean) =>
    think(view, memory(undefined, enabled)).find((plan) => plan.deal === 'answer')?.place;
  expect(answer(false)).toBe('elderfen');
  expect(answer(true)).toBe('redreach');
  view.realm.gold = 0;
  expect(answer(true)).toBeUndefined();
  const book = memory(undefined, true);
  think(view, book);
  book.guess!.prediction!.target.confidence = 0.699;
  resolveTurn(year, 'enemy', [], book);
  expect(senses(year, 'player').news).toHaveLength(0);
});

test('a repeated hearing uses one observation; Veyra repeats a court only after three minutes, in new words', () => {
  const year = newYear();
  const book = memory(undefined, true);
  [0, 15, 30, 45, 60, 120, 180].forEach((tick, index) => {
    stepYear(year, tick - year.tick);
    const view = senses(year, 'enemy');
    think(view, book);
    think(view, book);
    expect(book.guess!.history).toHaveLength(Math.min(index + 1, 3));
    resolveTurn(year, 'enemy', [], book);
    expect(senses(year, 'player').news.at(-1)).toMatchObject(
      tick < 180
        ? {
            tick: 0,
            text: 'Veyra: You want Redreach. You’ll pay more for it than I will. By force, I’d wager.',
          }
        : {
            tick: 180,
            text: 'Veyra: Your eyes keep drifting to Redreach. So do mine. By force, I’d wager.',
          },
    );
    expect(senses(year, 'enemy').news.some((item) => item.text.startsWith('Veyra:'))).toBe(false);
  });
});

function war(seed: number) {
  const year = newYear(seed);
  const player = memory('envoy', false);
  const enemy = memory('warden', true);
  const predictions = [];
  const lines: Senses['news'] = [];
  while (!year.winner) {
    const ours = think(senses(year, 'player'), player);
    const theirs = think(senses(year, 'enemy'), enemy);
    predictions.push(enemy.guess!.prediction);
    resolveTurn(year, 'player', ours, player);
    resolveTurn(year, 'enemy', theirs, enemy);
    const last = senses(year, 'player').news.at(-1);
    if (last?.tick === year.tick && last.text.startsWith('Veyra:')) lines.push(last);
    stepYear(year, 15);
  }
  return { predictions, lines, year };
}

test('same seed, same guesses, news and war, with exact command replay', () => {
  const result = war(708);
  expect(result.lines.length).toBeGreaterThan(1);
  expect(result.predictions.every((guess) => guess && Number.isFinite(guess.aim.confidence))).toBe(
    true,
  );
  expect(war(708)).toStrictEqual(result);
  expect(replayYear(recordYear(result.year))).toStrictEqual(result.year);
});

test('default-off orders match the original policy for all five player styles', () => {
  expect(memory().guess).toBeUndefined();
  const hash = createHash('sha256');
  for (let index = 0; index < 5; index++)
    hash.update(JSON.stringify(recordYear(trial(index).year)));
  expect(hash.digest('hex')).toBe(
    '2c116e4eaab51df4112499a2e4662263012f39c2532a452e1ca2bc5714729000',
  );
});
