import { afterEach, expect, test, vi } from 'vitest';
import { checkedLine, speechClient } from '../src/ai/speech';
import { userContent, type Moment } from '../src/ai/speech-moments';
import { senses } from '../src/brain';
import { finalCouncil, issue, newYear, recordYear, stepYear, THAW } from '../src/sim/year';
import { audience } from '../src/ui/year-cards';
import { yearSpeech } from '../src/ui/year-speech';

const moment: Moment = {
  speaker: 'elderfen',
  event: 'gift_sent',
  tick: 10,
  facts: { place: 'Elderfen', ruler: 'Queen Ilyen', gold: 30 },
};
const answer = 'Your gift means my people will eat tonight.';
const completion = (content: string) => Response.json({ choices: [{ message: { content } }] });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('the local server gets only one student message, without credentials or redirects', async () => {
  const server = vi
    .fn()
    .mockResolvedValueOnce(new Response())
    .mockResolvedValueOnce(completion(answer));
  vi.stubGlobal('fetch', server);
  expect(await speechClient()(moment)).toBe(answer);
  const local = { credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' };
  expect(server).toHaveBeenNthCalledWith(
    1,
    'http://127.0.0.1:5184/health',
    expect.objectContaining(local),
  );
  expect(server).toHaveBeenNthCalledWith(
    2,
    'http://127.0.0.1:5184/v1/chat/completions',
    expect.objectContaining({
      ...local,
      method: 'POST',
      body: JSON.stringify({
        messages: [{ role: 'user', content: userContent(moment) }],
        max_tokens: 60,
      }),
    }),
  );
  for (const endpoint of [
    'http://example.org',
    'http://localhost.example.org',
    'http://user:secret@127.0.0.1',
  ])
    expect(() => speechClient(endpoint)).toThrow();
});

test('health and completion share a 1.5 second deadline', async () => {
  vi.useFakeTimers();
  const server = vi
    .fn()
    .mockImplementationOnce(
      () => new Promise((resolve) => setTimeout(() => resolve(new Response()), 400)),
    )
    .mockImplementationOnce(
      (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason));
        }),
    );
  vi.stubGlobal('fetch', server);
  const pending = speechClient()(moment);
  await vi.advanceTimersByTimeAsync(1499);
  const signal = server.mock.calls[1][1].signal;
  expect(signal.aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(signal.aborted).toBe(true);
  expect(await pending).toBeUndefined();
});

test('offline, unhealthy, malformed and bad answers leave the written words alone', async () => {
  const server = vi
    .fn()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response())
    .mockResolvedValueOnce(Response.json({ choices: [] }))
    .mockResolvedValueOnce(new Response())
    .mockResolvedValueOnce(completion('Not enough words.'));
  vi.stubGlobal('fetch', server);
  const ask = speechClient();
  for (let index = 0; index < 4; index++) expect(await ask(moment)).toBeUndefined();
  expect(server).toHaveBeenCalledTimes(6);
});

test('serializes work and limits each speaker independently for twenty seconds', async () => {
  vi.useFakeTimers();
  let busy = 0;
  let peak = 0;
  const server = vi.fn(async (url: string) => {
    peak = Math.max(peak, ++busy);
    await Promise.resolve();
    busy--;
    return url.endsWith('/health') ? new Response() : completion(answer);
  });
  vi.stubGlobal('fetch', server);
  const ask = speechClient();
  const lines = await Promise.all([ask(moment), ask(moment), ask({ ...moment, speaker: 'bran' })]);
  expect(lines).toEqual([answer, undefined, answer]);
  expect(peak).toBe(1);
  await vi.advanceTimersByTimeAsync(19_999);
  expect(await ask(moment)).toBeUndefined();
  await vi.advanceTimersByTimeAsync(1);
  expect(await ask(moment)).toBe(answer);
});

test('checks length, clocks, quotes, speaker and names in facts', () => {
  for (const line of [
    'I thank you.',
    'word '.repeat(31),
    'Your gift came at 12:40 this morning.',
    `“${answer}”`,
    `'${answer}'`,
    `"${answer}"`,
    'Veyra will pay dearly for this insult.',
    'I gave your gold to Lord Invented.',
    'My people will never bow to Redreach.',
    'Morgath has been a friend to us.',
    'We ride at 4 pm this evening.',
    'You saved my people.\nWe remember it.',
  ])
    expect(checkedLine(line, moment)).toBeUndefined();
  for (const line of [
    'Ilyen will remember your kindness to Elderfen.',
    "We won't forget the bread you sent.",
    'word '.repeat(30),
  ])
    expect(checkedLine(line, moment)).toBe(line.trim());
});

function fakeSpeech() {
  const server = vi.fn(async (url: string, _options: RequestInit) =>
    url.endsWith('/health') ? new Response() : completion(answer),
  );
  vi.stubGlobal('fetch', server);
  const render = vi.fn();
  const root = { isConnected: true, querySelector: vi.fn() };
  const speech = yearSpeech(root as unknown as HTMLElement, render);
  return { speech, server, render, root };
}

test('a successful order changes only the matching card, not the recording', async () => {
  const { speech, render } = fakeSpeech();
  const year = newYear();
  const before = senses(year, 'player');
  const order = { type: 'court', place: 'elderfen', deal: 'gift' } as const;
  expect(issue(year, 'player', order)).toBeNull();
  const recording = recordYear(year);
  const info = senses(year, 'player');
  speech.observe(before, info, order);
  speech.say(info, order);
  const seat = info.seats.find((site) => site.id === order.place)!;
  const card = () => audience(info, seat, [], undefined, speech.court(seat.id));
  const written = card();
  expect(written).not.toContain('spoken');
  await vi.waitFor(() => expect(render).toHaveBeenCalledOnce());
  expect(card()).toContain(`<small class="spoken">spoken</small> ${answer}`);
  expect(speech.court('redreach')).toBeUndefined();
  speech.paint(info, false);
  expect(card()).toBe(written);
  expect(recordYear(year)).toEqual(recording);
});

test('a late news reply cannot replace the next toast', async () => {
  const { speech, server, render } = fakeSpeech();
  const year = newYear();
  const before = senses(year, 'player');
  year.news.push({
    tick: 0,
    side: 'player',
    text: 'Nessa: Outnumbered. Give the order again to go on.',
  });
  const info = senses(year, 'player');
  speech.observe(before, info);
  speech.say(info, info.news.at(-1));
  speech.say(info);
  await vi.waitFor(() => expect(server).toHaveBeenCalledTimes(2));
  expect(server.mock.calls[1][1].body).toContain('captain_refuse');
  expect(render).not.toHaveBeenCalled();
});

test('another captain falling back does not consume Tove’s first refusal', async () => {
  const { speech, server, render } = fakeSpeech();
  const info = senses(newYear(), 'player');
  for (const army of [0, 2]) {
    const ids = info.own.filter((unit) => unit.army === army).map((unit) => unit.id);
    const order = { type: 'field', stance: 'back', ids } as const;
    speech.observe(info, info, order);
    speech.say(info, order);
  }
  await vi.waitFor(() => expect(render).toHaveBeenCalledOnce());
  expect(server.mock.calls[1][1].body).toContain('tove_first_retreat');
});

test('each of the five council paragraphs asks once for its own final line', async () => {
  const { speech, server, root } = fakeSpeech();
  vi.stubGlobal('document', { createElement: () => ({}) });
  const year = newYear();
  const before = senses(year, 'player');
  stepYear(year, THAW);
  const info = senses(year, 'player');
  speech.observe(before, info, undefined, finalCouncil(year));
  for (const [stage, seat] of info.seats.entries()) {
    const paragraph = { isConnected: true, replaceChildren: vi.fn() };
    root.querySelector.mockReturnValue(paragraph);
    speech.crown(info, stage);
    speech.crown(info, stage);
    await vi.waitFor(() =>
      expect(paragraph.replaceChildren).toHaveBeenCalledWith(
        { className: 'spoken', textContent: 'spoken' },
        ' ',
        answer,
      ),
    );
    const body = JSON.parse(String(server.mock.calls.at(-1)![1].body));
    expect(body.messages[0].content.split('\n').slice(0, 2)).toEqual([seat.id, 'final_council']);
  }
  expect(server).toHaveBeenCalledTimes(10);
});
