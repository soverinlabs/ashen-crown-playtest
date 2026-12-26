import { afterEach, expect, test, vi } from 'vitest';
import { voiceClient, VoiceQueue, type VoiceLine } from '../src/ai/voice';
import { senses } from '../src/brain';
import { issue, newYear, stand } from '../src/sim/year';
import { demoAudio, type DemoAudio } from '../src/ui/demo-audio';
import { yearSpeech } from '../src/ui/year-speech';
import { internetUsage } from '../src/ui/internet';

const captain: VoiceLine = { speaker: 'bran', text: 'Pressing on to Redreach.' };
const queen: VoiceLine = { speaker: 'veyra', text: 'I’ll be watching.' };

test.each([true, false])(
  'a court reads the displayed version once (model online: %s)',
  async (online) => {
    const written = 'The gift arrived. A deed must earn the oath.';
    const rewrite = 'Your gift means my people will eat tonight.';
    const say = vi.fn();
    const server = vi.fn(async (url: string) => {
      if (!online) throw Error('offline');
      return url.endsWith('/health')
        ? new Response()
        : Response.json({ choices: [{ message: { content: rewrite } }] });
    });
    vi.stubGlobal('fetch', server);
    const root = { isConnected: true, querySelector: vi.fn() } as unknown as HTMLElement;
    const speech = yearSpeech(root, vi.fn(), { say } as unknown as DemoAudio);
    const year = newYear();
    const before = senses(year, 'player');
    const order = { type: 'court', place: 'elderfen', deal: 'gift' } as const;
    const seat = before.seats.find((site) => site.id === order.place)!;
    speech.audience(seat);
    speech.audience(seat);
    expect(say).toHaveBeenCalledExactlyOnceWith({ speaker: seat.id, text: stand(seat) });
    expect(issue(year, 'player', order)).toBeNull();
    const after = senses(year, 'player');
    speech.observe(before, after, order);
    speech.say(after, order, written);
    await vi.waitFor(() => expect(say).toHaveBeenCalledTimes(2));
    expect(say.mock.calls[1][0]).toEqual(
      online
        ? { speaker: seat.id, text: rewrite, modelMs: expect.any(Number) }
        : { speaker: seat.id, text: written },
    );
    expect(speech.court(seat.id) ?? written).toBe(say.mock.calls[1][0].text);
  },
);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('the six-second deadline includes health, synthesis and reading the response', async () => {
  vi.useFakeTimers();
  const deadline = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
    const timer = new AbortController();
    setTimeout(() => timer.abort(), ms);
    return timer.signal;
  });
  const server = vi
    .fn()
    .mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      return Response.json({ status: 'ok', voices: {} });
    })
    .mockImplementationOnce(async (_url, { signal }) => ({
      ok: true,
      headers: new Headers({ 'Content-Type': 'audio/wav' }),
      arrayBuffer: () =>
        new Promise((_resolve, reject) =>
          signal.addEventListener('abort', () => reject(signal.reason)),
        ),
    }));
  vi.stubGlobal('fetch', server);
  const pending = voiceClient().speak(captain);
  await vi.advanceTimersByTimeAsync(5999);
  const { signal } = server.mock.calls[1][1];
  expect(signal.aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(signal.aborted).toBe(true);
  expect(await pending).toBeUndefined();
  expect(deadline).toHaveBeenCalledOnce();
});

test('only successful playback ducks the music; switching voices off stops and restores it', async () => {
  const setLevel = vi.fn();
  const heard = vi.fn();
  const source = {
    connect: vi.fn(),
    disconnect: vi.fn(),
    start: vi.fn(),
    onended: () => {},
    stop: vi.fn(() => source.onended()),
  };
  class Context {
    state = 'running';
    currentTime = 0;
    createGain = () => ({ gain: { setTargetAtTime: setLevel }, connect: vi.fn() });
    createOscillator = () => ({ frequency: {}, connect: vi.fn(), start: vi.fn() });
    createBufferSource = () => source;
    decodeAudioData = async () => ({});
  }
  const button = { setAttribute: vi.fn(), onclick: () => {} };
  vi.stubGlobal('window', { AudioContext: Context });
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('document', { createElement: () => button, addEventListener: vi.fn() });
  vi.stubGlobal('sessionStorage', { getItem: vi.fn(), setItem: vi.fn() });
  const server = vi
    .fn()
    .mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce(Response.json({ status: 'ok', voices: {} }))
    .mockResolvedValueOnce(new Response('samples', { headers: { 'Content-Type': 'audio/wav' } }));
  vi.stubGlobal('fetch', server);
  const root = { querySelector: () => ({ after: vi.fn() }) } as unknown as HTMLElement;
  const audio = demoAudio(root, true, heard);
  const normal = setLevel.mock.calls[0][0];
  audio.say(captain);
  audio.say(queen);
  await vi.waitFor(() => expect(heard).toHaveBeenCalledWith(queen, expect.any(Number), 'mac'));
  expect(heard).toHaveBeenCalledOnce();
  expect(source.start).toHaveBeenCalledOnce();
  expect(setLevel.mock.calls.at(-1)![0]).toBeLessThan(normal);
  button.onclick();
  expect(source.stop).toHaveBeenCalledOnce();
  expect(setLevel.mock.calls.at(-1)![0]).toBe(normal);
  expect(sessionStorage.setItem).toHaveBeenCalledWith('ashen.demo.voices', 'off');
  audio.say(queen);
  await Promise.resolve();
  expect(server).toHaveBeenCalledTimes(3);
});

function player(ready = true) {
  vi.useFakeTimers();
  const started: VoiceLine[] = [];
  const prepared: VoiceLine[] = [];
  let finish: () => void;
  const queue = new VoiceQueue(async (line, signal) => {
    prepared.push(line);
    return () =>
      new Promise<void>((resolve) => {
        started.push(line);
        finish = resolve;
        signal.addEventListener('abort', () => resolve());
      });
  }, ready);
  return {
    queue,
    prepared,
    started,
    async end() {
      finish();
      await vi.advanceTimersByTimeAsync(0);
    },
  };
}

test('waits for a click; rulers and Veyra go first, FIFO within each group, without overlap', async () => {
  const { queue, prepared, started, end } = player(false);
  const ruler: VoiceLine = { speaker: 'elderfen', text: 'Your gift came.' };
  const second: VoiceLine = { speaker: 'nessa', text: 'Holding the mill.' };
  queue.enqueue(captain);
  queue.enqueue(queen);
  expect(prepared).toEqual([]);
  queue.unlock();
  queue.enqueue(second);
  queue.enqueue(ruler);
  await vi.advanceTimersByTimeAsync(500);
  expect(prepared).toEqual([queen]);
  expect(started).toEqual([queen]);
  await end();
  expect(started).toEqual([queen, ruler]);
  await end();
  await end();
  expect(started).toEqual([queen, ruler, captain, second]);
});

test('drops lines older than eight seconds, including time spent preparing audio', async () => {
  const { queue, prepared, end } = player();
  queue.enqueue(queen);
  queue.enqueue(captain);
  await vi.advanceTimersByTimeAsync(8001);
  queue.enqueue(queen);
  await end();
  expect(prepared).toEqual([queen, queen]);
  const start = vi.fn();
  const slow = new VoiceQueue(async () => {
    await new Promise((resolve) => setTimeout(resolve, 8010));
    return start;
  });
  slow.enqueue(captain);
  await vi.advanceTimersByTimeAsync(8100);
  expect(start).not.toHaveBeenCalled();
});

test('a captain can repeat after twenty seconds, and another captain is independent', async () => {
  const { queue, started, end } = player();
  queue.enqueue(captain);
  queue.enqueue(captain);
  queue.enqueue({ ...captain, speaker: 'tove' });
  await vi.advanceTimersByTimeAsync(0);
  await end();
  await end();
  await vi.advanceTimersByTimeAsync(19_999);
  queue.enqueue(captain);
  await vi.advanceTimersByTimeAsync(1);
  expect(started.map((line) => line.speaker)).toEqual(['bran', 'tove']);
  queue.enqueue(captain);
  await vi.advanceTimersByTimeAsync(0);
  expect(started.at(-1)).toBe(captain);
});

test('clear interrupts playback and discards queued lines and pending synthesis', async () => {
  const { queue, started } = player();
  queue.enqueue(captain);
  queue.enqueue(queen);
  await vi.advanceTimersByTimeAsync(0);
  queue.clear();
  await vi.advanceTimersByTimeAsync(0);
  queue.enqueue(queen);
  queue.clear();
  await vi.advanceTimersByTimeAsync(0);
  expect(started).toEqual([captain]);
});

test('offline health never starts audio, and a failed line does not suppress a retry', async () => {
  const fetcher = vi
    .fn()
    .mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce(Response.json({ status: 'down' }))
    .mockResolvedValueOnce(Response.json({ status: 'ok', voices: {} }))
    .mockResolvedValueOnce(new Response('samples', { headers: { 'Content-Type': 'audio/wav' } }));
  vi.stubGlobal('fetch', fetcher);
  const client = voiceClient();
  const start = vi.fn(async () => {});
  const queue = new VoiceQueue(async (line, signal) =>
    (await client.speak(line, signal)) ? start : undefined,
  );
  for (let attempt = 0; attempt < 3; attempt++) queue.enqueue(captain);
  await vi.waitFor(() => expect(start).toHaveBeenCalledOnce());
  const origin = 'http://127.0.0.1:5185';
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual(
    ['health', 'health', 'health', 'speak'].map((path) => `${origin}/${path}`),
  );
  for (const [, options] of fetcher.mock.calls)
    expect(options).toMatchObject({
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    });
  const options = fetcher.mock.calls[3][1];
  expect(options).toMatchObject({ method: 'POST', body: JSON.stringify(captain) });
  expect(options.signal).toBe(fetcher.mock.calls[2][1].signal);
  for (const endpoint of [
    'http://localhost.example',
    'http://user@127.0.0.1',
    'https://localhost',
    'http://localhost/path',
  ])
    expect(() => voiceClient(endpoint)).toThrow();
});

test('the voice client reports which local voice model answered', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ status: 'ok', engine: 'kokoro-82m', voices: {} }))
      .mockResolvedValueOnce(Response.json({ status: 'ok', voices: {} })),
  );
  const client = voiceClient();
  expect(client.engine()).toBe('');
  expect(await client.healthy()).toBe(true);
  expect(client.engine()).toBe('kokoro-82m');
  expect(await client.healthy()).toBe(true);
  expect(client.engine()).toBe('mac');
});

test('resource counts retain repeated nonlocal requests but not local ports or inline data', () => {
  const usage = internetUsage();
  const record = (...urls: string[]) =>
    usage.record(urls.map((name) => ({ name }) as PerformanceEntry));
  record('http://127.0.0.1:5185/speak', 'http://localhost:5184/health', 'data:image/png,abc');
  expect(usage.summary()).toBe('Internet: not used this war');
  record('https://fonts.example/a', 'https://fonts.example/a');
  record('https://localhost.example/b');
  expect(usage.summary()).toBe('Internet: 3 requests · fonts.example (2), localhost.example (1)');
});
