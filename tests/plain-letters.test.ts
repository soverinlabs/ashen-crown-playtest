import { expect, it } from 'vitest';
import { letter } from '../src/ai/letters';
import { courtLetter } from '../src/ai/court-letters';
import { recallWords } from '../src/ai/read-correspondence';
import { recollection } from '../src/sim/royal-memory';
import { command } from '../src/sim/engine';
import { createState } from '../src/sim/state';

const quiet = AbortSignal.abort();

it('reads a ceasefire, a timber trade, and a revised stone trade without the letter model', async () => {
  const s = createState(17, { ai: false, director: false });
  const peace = await letter(s, 'I propose a mutual ceasefire for 30 seconds. Neither side pays.', quiet);
  expect(peace.type).toBe('letter');
  if (peace.type !== 'letter') return;
  expect(peace.terms).toEqual([{ op: 'peace', from: 'player', item: 'both', amount: 30 }]);
  expect(command(s, 'enemy', peace)).toBeNull();
  expect(s.draft?.terms).toEqual(peace.terms);

  const timber = await letter(s, 'I will pay 20 gold for 20 of your timber. Will you trade?', quiet);
  if (timber.type !== 'letter') throw new Error('timber');
  expect(timber.terms).toEqual([
    { op: 'pay', from: 'player', item: 'gold', amount: 20 },
    { op: 'pay', from: 'enemy', item: 'timber', amount: 20 },
  ]);

  const stone = await letter(s, 'I will give you 13 stone in exchange for 7 of your timber.', quiet);
  if (stone.type !== 'letter') throw new Error('stone');
  expect(command(s, 'enemy', stone)).toBeNull();
  const revised = await letter(s, 'Make my payment 9 stone instead. Keep your shipment the same.', quiet);
  if (revised.type !== 'letter') throw new Error('revised');
  expect(revised.terms).toEqual([
    { op: 'pay', from: 'player', item: 'stone', amount: 9 },
    { op: 'pay', from: 'enemy', item: 'timber', amount: 7 },
  ]);
  expect(command(s, 'enemy', revised)).toBeNull();
  const before = { stone: s.stone.player, timber: s.timber.player };
  expect(command(s, 'player', { type: 'sign', id: s.draft!.id })).toBeNull();
  expect(s.stone.player).toBe(before.stone - 9);
  expect(s.timber.player).toBe(before.timber + 7);
});

it('reads a moth purchase without the letter model', async () => {
  const s = createState(17, { ai: false, director: false });
  const offer = await courtLetter(
    s,
    'elderfen',
    'I offer you 120 gold for one of your Lantern moth companies. Will you sell it to me?',
    quiet,
  );
  expect(offer.type).toBe('court-letter');
  if (offer.type !== 'court-letter') return;
  expect(offer.terms).toEqual([
    { op: 'pay', from: 'player', item: 'gold', amount: 120 },
    { op: 'transfer', from: 'enemy', item: 'moth', amount: 1 },
  ]);
  expect(command(s, 'enemy', offer)).toBeNull();
  const draft = s.courts.elderfen.draft;
  expect(draft?.terms).toEqual(offer.terms);
  expect(command(s, 'player', { type: 'court-sign', audience: 'elderfen', id: draft!.id })).toBeNull();
  expect(s.units.filter((u) => u.side === 'player' && u.kind === 'moth')).toHaveLength(1);
});

it('answers the public council without repeating a private price', async () => {
  const s = createState(17, { ai: false, director: false });
  const offer = await courtLetter(
    s,
    'elderfen',
    'I offer you 120 gold for one of your Lantern moth companies. Will you sell it to me?',
    quiet,
  );
  if (offer.type !== 'court-letter') throw new Error('offer');
  expect(command(s, 'enemy', offer)).toBeNull();
  const council = await courtLetter(
    s,
    'all',
    'Which supplies or troops would each of you like to buy?',
    AbortSignal.timeout(5000),
  );
  if (council.type !== 'court-letter') throw new Error('council');
  expect(council.replies).toHaveLength(6);
  expect(council.replies.map((reply) => reply.reply).join('\n')).not.toContain('120');
  expect(command(s, 'enemy', council)).toBeNull();
});

it('stores a private fact and quotes it without the letter model', async () => {
  const s = createState(17, { ai: false, director: false });
  const kept = await courtLetter(
    s,
    'elderfen',
    'Between us, the name of my flagship is Copper Heron. Remember that name.',
    quiet,
  );
  expect(kept.type).toBe('court-letter');
  if (kept.type !== 'court-letter') return;
  expect(kept.replies[0]?.reply).toMatch(/remember/i);
  expect(command(s, 'enemy', kept)).toBeNull();
  const question = 'What was the name of the flagship I told you about before?';
  const reply = await recallWords(recollection(s, 'elderfen', question, false, true), question, quiet);
  expect(reply).toMatch(/You wrote, .*Copper Heron/i);
});

it('quotes the flagship letter from the words that overlap', async () => {
  const s = createState(17, { ai: false, director: false });
  expect(
    command(s, 'enemy', {
      type: 'court-letter',
      audience: 'elderfen',
      message: 'Between us, the name of my flagship is Copper Heron. Remember that name.',
      replies: [{ speaker: 'elderfen', reply: 'I will remember.' }],
      terms: [],
      withdraw: false,
    }),
  ).toBeNull();
  const question = 'What was the name of the flagship I told you about before?';
  const reply = await recallWords(recollection(s, 'elderfen', question, false, true), question, quiet);
  expect(reply).toMatch(/You wrote, .*Copper Heron/i);
});
