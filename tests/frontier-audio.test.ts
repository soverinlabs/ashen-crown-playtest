import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function device(Context?: unknown) {
  vi.stubGlobal('window', { AudioContext: Context });
  vi.stubGlobal('AudioContext', Context);
  return import('../src/frontier/audio');
}

class Output {
  constructor(readonly options?: unknown) {}
  async setSinkId(id: string) {
    expect(id).toBe('');
  }
  close = vi.fn(async () => {});
}

test('music and movement reuse the output prepared during graphics startup', async () => {
  const { warmAudio, gameAudio } = await device(Output);
  await warmAudio();
  const audio = gameAudio();
  expect(audio).toMatchObject({ options: { sinkId: { type: 'none' } } });
  expect(gameAudio()).toBe(audio);
});

test('a late device switch never replaces the context unlocked by the player', async () => {
  const switchOutput = vi.spyOn(Output.prototype, 'setSinkId');
  const { warmAudio, gameAudio } = await device(Output);
  const loading = warmAudio();
  const active = gameAudio();
  await loading;
  expect(switchOutput).toHaveBeenCalledWith('');
  expect(switchOutput.mock.instances[0].close).toHaveBeenCalledOnce();
  expect(gameAudio()).toBe(active);
  switchOutput.mockRestore();
});

test('blocked speaker switching falls back to the browser default', async () => {
  const { warmAudio, gameAudio } = await device(
    class extends Output {
      async setSinkId() {
        throw new Error('denied');
      }
    },
  );
  await warmAudio();
  expect(gameAudio()).toMatchObject({ options: undefined });
});

test('browsers without output selection create just one regular context on demand', async () => {
  const Context = vi.fn(class {});
  const { warmAudio, gameAudio } = await device(Context);
  await warmAudio();
  expect(Context).not.toHaveBeenCalled();
  expect(gameAudio()).toBe(gameAudio());
  expect(Context).toHaveBeenCalledOnce();
});

test('a missing audio device leaves the game playable', async () => {
  const { warmAudio, gameAudio } = await device(
    class {
      constructor() {
        throw new Error('offline');
      }
    },
  );
  await warmAudio();
  expect(gameAudio()).toBeUndefined();
});
