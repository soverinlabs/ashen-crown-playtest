import { expect, it } from 'vitest';
import { dialogue } from '../graphics/dialogue.js';
import { voices } from '../graphics/voices.js';
import { positions } from '../graphics/life.js';

it('gives every waterfront resident a relevant exchange and keeps quoted prices fixed', () => {
  const speak = dialogue(42);
  for (const [id] of positions) {
    if (!(id in voices)) {
      expect([28, 30, 31, 32, 34]).toContain(id);
      expect(speak(id, 'buy', 0, 'day')[1]).toContain('One gold, please.');
      continue;
    }
    const first = speak(id, 'ask', 0, 'day');
    expect(first[0]).toBeTruthy();
    expect(first[1]).toBeTruthy();
    expect(speak(id, 'ask', 1, 'day')[1]).not.toBe(first[1]);
    expect(speak(id, 'ask', 60, 'rain')[1]).toBe(voices[id].rain);
    expect(speak(id, 'ask', 95, 'dusk')[1]).toBe(voices[id].dusk);
  }
});
it('replays seeded lines with independent histories and time variation', () => {
  const ask = (seed: number, t: number) => dialogue(seed)(9, 'ask', t, 'day')[1];
  const a = dialogue(22);
  a(7, 'ask', 1, 'day');
  expect(a(9, 'ask', 2, 'day')[1]).toBe(ask(22, 2));
  expect(new Set([1, 2, 3, 4].map((seed) => ask(seed, 2))).size).toBe(2);
  expect(new Set([0, 19, 38].map((t) => ask(22, t))).size).toBe(2);
});
it('keeps the loaf reward conditional and remembers the last completed transaction', () => {
  const say = dialogue(42);
  expect(say(62, 'donate', 2, 'day')[1]).not.toContain('loaf');
  expect(say(62, 'credit', 2, 'day')[1]).toContain('loaf');
  expect(say(62, 'ask', 5, 'day')[1]).toContain('infirmary');
  expect(say(9, 'sell', 8, 'day')[1]).toContain('two gold');
  expect(say(9, 'ask', 10, 'day')[0]).toContain('jug');
  expect(say(9, 'ask', 60, 'rain')[1]).toBe(voices[9].rain);
});
