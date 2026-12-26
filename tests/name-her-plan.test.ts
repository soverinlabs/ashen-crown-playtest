import { createHash } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { advance, war } from '../scripts/events-war';
import { parseShe, readShe } from '../src/ai/she-reader';
import { memory, playTurn, senses, think } from '../src/brain';
import { completedProfile } from '../src/brain/guess/policy';
import { scheduleEvent } from '../src/sim/events';
import {
  issue,
  newYear,
  recallYear,
  recordYear,
  replayYear,
  SEASON,
  stepYear,
  THAW,
  type Intent,
  type Year,
} from '../src/sim/year';
import { noticeRead } from '../src/ui/year-name';

const demo = () => newYear(17, null, 8, { demo: true });
const actual: Intent = { aim: 'force', focus: 'highmere' };
const tell = (year: Year, prediction: Intent, plan = actual) =>
  issue(year, 'player', { type: 'name', prediction }, plan);

test('the reader accepts just one complete reading or question', () => {
  expect(parseShe('she force highmere\nend')).toEqual(actual);
  expect(parseShe('she friends elderfen\nend')).toEqual({ aim: 'friends', focus: 'elderfen' });
  expect(parseShe('she keep\nend')).toStrictEqual({ aim: 'keep' });
  expect(parseShe('ask Which court?\nend')).toEqual({ ask: 'Which court?' });
  for (const answer of [
    null,
    7,
    {},
    ['she keep\nend'],
    '',
    'she keep',
    'she force\nend\nend',
    'she keep\nend\n',
    'she raid\nend',
    'she friends taren\nend',
    'she friends veyra\nend',
    'she friends redreach saltmere\nend',
    'she force\nshe keep\nend',
    'she  keep\nend',
    'she FORCE\nend',
    ' she force\nend',
    'she force\nend extra',
    'ask \nend',
    'ask <b>What?</b>\nend',
    'ask What?\nshe friends\nend',
    `ask ${'a'.repeat(220)}?\nend`,
  ])
    expect(parseShe(answer)).toBeUndefined();
});

test('only the words go to the loopback reader, and bad responses fail closed', async () => {
  const words = 'She’s buying off Taren';
  const request = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(
      Response.json({ choices: [{ message: { content: 'she friends highmere\nend' } }] }),
    )
    .mockResolvedValueOnce(Response.json({ content: 'she force\nend' }))
    .mockResolvedValueOnce(new Response('offline', { status: 503 }))
    .mockRejectedValueOnce(new Error('No reader'));
  try {
    const { signal } = new AbortController();
    expect(await readShe(words, signal)).toEqual({ aim: 'friends', focus: 'highmere' });
    expect(request).toHaveBeenCalledWith(
      'http://127.0.0.1:5183/v1/she',
      expect.objectContaining({
        method: 'POST',
        redirect: 'error',
        credentials: 'omit',
        body: JSON.stringify({ messages: [{ role: 'user', content: words }] }),
      }),
    );
    for (let attempt = 0; attempt < 3; attempt++)
      expect(await readShe(words, signal)).toBeUndefined();
  } finally {
    request.mockRestore();
  }
});

test('Veyra records her actual contested court, first choice or no focus', () => {
  const year = demo();
  const book = memory(undefined, true);
  playTurn(year, 'enemy', book);
  expect(book).toMatchObject(actual);
  const view = senses(year, 'enemy');
  view.tick = 60;
  for (const seat of view.seats) seat.favor = 0;
  book.guess!.history.push(view);
  book.guess!.prediction = {
    aim: { label: 'force', confidence: 1 },
    target: { label: 'elderfen', confidence: 1 },
  };
  think(view, book);
  expect(book.focus).toBe('elderfen');
  for (const seat of view.seats) seat.guard = 'player';
  think(view, book);
  expect(book.focus).toBeUndefined();
});

test('a precise read earns Word, favor and 60 seconds of squad sight, even in fog', () => {
  const year = newYear(57, null, 8, { demo: true, events: true });
  year.tick = 180;
  expect(scheduleEvent(year, 'event fog everywhere warn=20 last=30')).toBe(true);
  stepYear(year, 20);
  const enemy = senses(year, 'enemy');
  const court = year.seats.find((seat) => seat.id === 'highmere')!;
  const before = court.favor;
  expect(tell(year, actual)).toBeNull();
  expect(year.council!.last).toMatchObject({ verdict: 'right', reply: expect.any(String) });
  expect(year.council!.last!.text).toMatch(
    /You read Veyra.*Highmere.*60 seconds.*\+1 Word.*Taren.*\+2 favor/,
  );
  expect(year.realms.player.word).toBe(3);
  expect(court.favor).toBe(before + 2);
  expect(senses(year, 'enemy').foes).toEqual(enemy.foes);
  expect(senses(year, 'player').foes).toHaveLength(enemy.own.length);
  expect(senses(year, 'player').rivalKeep).toBeNull();
  stepYear(year, 59);
  expect(senses(year, 'player').foes).toHaveLength(enemy.own.length);
  stepYear(year);
  expect(senses(year, 'player').foes).toHaveLength(0);
});

test('an aim alone is enough; wrong court gets only 30 seconds, even with no focus', () => {
  const year = demo();
  expect(tell(year, { aim: 'force' })).toBeNull();
  expect(year.council!.last?.verdict).toBe('right');
  expect(year.realms.player.word).toBe(3);
  expect(year.seats.every((seat) => !seat.favor)).toBe(true);
  for (const plan of [actual, { aim: 'force' } as const]) {
    const half = demo();
    expect(tell(half, { aim: 'force', focus: 'saltmere' }, plan)).toBeNull();
    expect(half.council!.last).toMatchObject({
      verdict: 'half',
      text: expect.stringContaining('30 seconds'),
    });
    expect(half.realms.player.word).toBe(2);
    expect(half.seats.every((seat) => !seat.favor)).toBe(true);
    expect(senses(stepYear(half, 29), 'player').foes).toHaveLength(9);
    expect(senses(stepYear(half), 'player').foes).toHaveLength(0);
  }
});

test('sight through woods reveals squads without changing automatic targeting or leaving marks', () => {
  const year = demo();
  const friendly = year.units.find((unit) => unit.side === 'player')!;
  const foe = year.units.find((unit) => unit.side === 'enemy')!;
  Object.assign(friendly, { x: 22, z: -11, kind: 'kiln', goal: { x: 22, z: -11 } });
  Object.assign(foe, { x: 27, z: -11, goal: { x: 27, z: -11 } });
  const control = structuredClone(year);
  expect(senses(control, 'player').foes).toHaveLength(0);
  expect(tell(year, { aim: 'force' })).toBeNull();
  expect(senses(year, 'player').foes.some((unit) => unit.id === foe.id)).toBe(true);
  stepYear(year);
  stepYear(control);
  expect(year.units).toStrictEqual(control.units);
  expect(year.shots).toStrictEqual(control.shots);
  expect(year.marks).toStrictEqual(control.marks);
});

test('only a player in the demo with a valid plan can spend the seasonal reading; rewards cap', () => {
  const year = demo();
  const order = { type: 'name', prediction: actual } as const;
  expect(issue(year, 'enemy', order, actual)).toBeTruthy();
  expect(issue(year, 'player', order)).toBeTruthy();
  expect(tell(year, { aim: 'attack' } as Intent)).toBeTruthy();
  expect(tell(year, actual, { aim: 'force', focus: 'veyra' } as Intent)).toBeTruthy();
  expect(year).toStrictEqual(demo());
  stepYear(year, SEASON - 1);
  year.realms.player.word = 10;
  year.seats[4].favor = 15;
  expect(tell(year, actual)).toBeNull();
  expect(year.realms.player.word).toBe(10);
  expect(year.seats[4].favor).toBe(16);
  expect(tell(year, actual)).toBeTruthy();
  stepYear(year);
  expect(tell(year, { aim: 'keep' })).toBeNull();
  expect(year.council!.last?.verdict).toBe('wrong');
  expect(year.council!.until).toBe(SEASON + 59);
});

test('wrong guesses cost nothing; deterministic mockery never repeats in a row', () => {
  const year = demo();
  const lines = new Set<string>();
  for (const tick of [0, SEASON, SEASON * 2]) {
    stepYear(year, tick - year.tick);
    const before = structuredClone(year);
    expect(tell(year, { aim: 'friends', focus: 'highmere' })).toBeNull();
    expect(year.council!.last?.verdict).toBe('wrong');
    lines.add(year.council!.last!.reply!);
    expect(year.news.at(-1)?.text).toBe(`Veyra: ${year.council!.last!.reply}`);
    expect({ ...year, council: before.council, news: before.news }).toStrictEqual(before);
    expect(tell(year, actual)).toBeTruthy();
  }
  expect(lines.size).toBe(3);
  expect(replayYear(recordYear(year))).toStrictEqual(year);
});

test('a half read across the season boundary cannot shorten an existing reveal', () => {
  const year = stepYear(demo(), SEASON - 1);
  expect(tell(year, actual)).toBeNull();
  stepYear(year);
  expect(tell(year, { aim: 'force', focus: 'redreach' })).toBeNull();
  expect(year.council!.until).toBe(SEASON + 59);
});

test('reports replay in order among same-tick commands and in earlier council memories', () => {
  const year = demo();
  const book = memory(undefined, true);
  playTurn(year, 'enemy', book);
  expect(tell(year, actual)).toBeNull();
  noticeRead(book.guess!.learning.profile);
  expect(completedProfile(book.guess!)).toMatchObject({ timesRead: 1 });
  expect(issue(year, 'player', { type: 'court', place: 'elderfen', deal: 'lie' })).toBeNull();
  stepYear(year, SEASON);
  expect(tell(year, { aim: 'force', focus: 'redreach' })).toBeNull();
  stepYear(year, SEASON);
  expect(tell(year, { aim: 'friends' })).toBeNull();
  stepYear(year, THAW);
  const record = JSON.parse(JSON.stringify(recordYear(year)));
  expect(replayYear(record)).toStrictEqual(year);
  expect(recallYear(year, SEASON).council?.last?.verdict).toBe('right');
  record.reports[1].tick = 5;
  expect(() => replayYear(record)).toThrow();
});

test('old formats opt out and keep their original recording shape', () => {
  for (const version of [6, 7, 8] as const) {
    const year = newYear(17, null, version);
    expect(tell(year, actual)).toBeTruthy();
    expect(recordYear(year)).toStrictEqual({
      version,
      seed: 17,
      options: { spoil: null },
      ticks: 0,
      commands: [],
    });
    expect(replayYear(recordYear(year))).toStrictEqual(year);
  }
});

test('100 complete bot wars, including every order, match the pre-focus baseline', () => {
  const digest = createHash('sha256');
  for (let index = 0; index < 100; index++) {
    const game = war(index);
    advance(game, THAW);
    digest.update(JSON.stringify(game.year));
  }
  expect(digest.digest('hex')).toBe(
    'c6fab5a3a0db8e9132dd8e513e871210b5f94df12781e73c4535ccabb3101cc2',
  );
}, 120_000);

test('the ending checker replays council reports, so a war with a right read still gets a checked ending', async () => {
  const { labelBeats, outcome, replayWithout } = await import('../src/brain/story/counterfactual');
  const { rank, verify } = await import('../src/brain/story/story');
  const game = war(4);
  game.year = newYear(Math.imul(4 + 31, 2654435761), null, 8, { demo: true });
  advance(game, 90);
  const plan: Intent = { aim: game.books.enemy.aim!, focus: game.books.enemy.focus };
  expect(tell(game.year, plan, plan)).toBeNull();
  expect(game.year.council?.last?.verdict).toBe('right');
  advance(game, THAW);
  expect(game.year.winner).toBeTruthy();
  const record = JSON.parse(JSON.stringify(recordYear(game.year)));
  expect(record.reports).toHaveLength(1);
  const replay = replayWithout(record);
  expect(replay.refused).toBe(0);
  expect(outcome(replay.year)).toStrictEqual(outcome(game.year));
  expect(() => labelBeats(record)).not.toThrow();
  expect(verify(record, rank(record), () => false).verified).toBe(true);
}, 120_000);
