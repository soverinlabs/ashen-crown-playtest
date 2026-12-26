import { expect, test, vi } from 'vitest';
import { parseShe } from '../../ai/she-reader';
import { startPlan, stepPlan } from '../../brain/carry2';
import { plain } from '../../brain/plan2';
import { SimBridge } from '../sim';
import { localProvider, written } from './provider';
import { transport } from './transport';

test('WebLLM cache probes are lazy and a split tensor arrives byte for byte', async () => {
  const parts = ['first.bin', 'second.bin'];
  const manifest = {
    revision: 'local',
    wasm: 'test.wasm',
    parts,
    bytes: 4,
    files: parts.map((name) => ({ name, bytes: 2 })),
  };
  const get = vi
    .fn()
    .mockResolvedValueOnce(Response.json(manifest))
    .mockResolvedValueOnce(new Response(Uint8Array.of(4, 7)))
    .mockResolvedValueOnce(new Response(Uint8Array.of(2, 9)))
    .mockResolvedValueOnce(new Response(Uint8Array.of(4)));
  vi.stubGlobal('fetch', get);
  vi.stubGlobal('caches', { open: async () => ({}) });
  try {
    const files = await transport('https://game.invalid/models/', vi.fn());
    const cache = await caches.open('webllm/model');
    const url = files.base + 'params_shard_0.bin';
    await cache.match(url);
    const response = await cache.match(url);
    expect(get).toHaveBeenCalledTimes(1);
    expect(new Uint8Array(await response!.arrayBuffer())).toEqual(Uint8Array.of(4, 7, 2, 9));
    expect(files.fetched()).toBe(4);
    const truncated = await cache.match(url);
    await expect(truncated!.arrayBuffer()).rejects.toThrow('Incomplete reader file');
    files.restore();
  } finally {
    vi.unstubAllGlobals();
  }
});

test('8 GB and unknown devices stay on written phrases without starting WebLLM', async () => {
  const worker = vi.fn();
  vi.stubGlobal('Worker', worker);
  vi.stubGlobal('caches', {});
  try {
    for (const deviceMemory of [8, undefined]) {
      vi.stubGlobal('navigator', { deviceMemory, gpu: {} });
      const status = vi.fn();
      const provider = localProvider({}, { name: 'Silent', speak: vi.fn(), stop: vi.fn() });
      await provider.load(status);
      expect(status).toHaveBeenCalledWith('Preset phrases');
      expect(await provider.read({ kind: 'order', words: 'Bran, hold the north ford' })).toEqual({
        trained: false,
        text: 'bran hold north_crossing start=now until=done\nend',
      });
      expect(
        await provider.read({
          kind: 'order',
          words: 'Tove’s Wardens, hold North Bridge if Highmere swears to Dawn',
        }),
      ).toEqual({
        trained: false,
        text: 'tove_wardens hold north_crossing start=she_holds:highmere until=done\nend',
      });
    }
    expect(worker).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

test('written orders are strict, reviewable and sent through the bridge', () => {
  const sim = new SimBridge();
  const order = (words: string) => written({ kind: 'order', words });
  expect(order('Send the lancers to the north ford and retreat')).toBe('');
  expect(order('Bran, hold unknown')).toBe('');
  expect(order('Nessa’s Moths, hold the North Bridge on my word.')).toBe(
    'nessa_moths hold north_crossing start=my_word until=done\nend',
  );
  expect(order('Bran, hold South Ford until my word')).toBe(
    'bran hold south_crossing start=now until=my_word\nend',
  );
  const text = order('Bran, hold the north ford');
  expect(plain(text)).toContain('hold the north crossing');
  const plan = startPlan(sim.year, 'player', text);
  expect(sim.year.journal).toHaveLength(0);
  stepPlan(sim.year, 'player', plan, (_year, _side, command) => sim.order(command));
  expect(sim.year.journal[0].command).toMatchObject({
    type: 'field',
    stance: 'hold',
    pos: { x: 0, z: -14 },
  });
  const tower = startPlan(sim.year, 'player', order('Build a tower at Redreach'));
  stepPlan(sim.year, 'player', tower, (_year, _side, command) => sim.order(command));
  expect(tower.steps[0]).toMatchObject({
    status: 'retrying',
    reason: 'Bring a squad within 7 of town.',
  });
  expect(sim.year.journal).toHaveLength(1);
});

test('a written prediction names only the aim and court the player supplied', () => {
  const read = (words: string) => parseShe(written({ kind: 'she', words }));
  expect(read('She is buying off Highmere')).toEqual({ aim: 'friends', focus: 'highmere' });
  expect(read('Dawn is taking Saltmere')).toEqual({ aim: 'force', focus: 'saltmere' });
  expect(read('She is coming for Dusk Keep')).toEqual({ aim: 'keep' });
  expect(read('She is buying off Dusk Keep')).toBeUndefined();
  expect(read('Where is she?')).toBeUndefined();
});

test.skipIf(!__READER_STAGED__)(
  'one worker serves the newest queued edit without confusing replies',
  async () => {
    const messages: string[] = [];
    const worker = {
      onmessage: undefined as ((event: { data: unknown }) => void) | undefined,
      postMessage: ({ words }: { words: string }) => messages.push(words),
    };
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          return worker;
        }
      },
    );
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('navigator', { gpu: {}, deviceMemory: 16 });
    vi.stubGlobal('caches', {});
    try {
      const provider = localProvider({}, { name: 'Captions only', speak: vi.fn(), stop: vi.fn() });
      const load = provider.load(vi.fn());
      worker.onmessage!({ data: { type: 'ready' } });
      await load;
      const read = (words: string) => provider.read({ kind: 'order', words });
      const abandoned = read('Bran');
      const intermediate = read('Tove');
      const wanted = read('Nessa');
      await expect(intermediate).rejects.toThrow('Replaced');
      expect(messages).toEqual(['Bran']);
      worker.onmessage!({ data: { type: 'answer', text: 'old' } });
      await expect(abandoned).resolves.toEqual({ text: 'old', trained: true });
      expect(messages).toEqual(['Bran', 'Nessa']);
      worker.onmessage!({ data: { type: 'answer', text: 'new' } });
      await expect(wanted).resolves.toEqual({ text: 'new', trained: true });
    } finally {
      vi.unstubAllGlobals();
    }
  },
);
