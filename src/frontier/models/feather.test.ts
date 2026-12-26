import { afterEach, expect, test, vi } from 'vitest';
import { feather, type Recognition } from './feather';

function setup(state: string) {
  const browser = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
  vi.stubGlobal('window', browser);
  vi.stubGlobal('document', new EventTarget());
  const start = vi.fn();
  const abort = vi.fn();
  let engine: InstanceType<Recognition>;
  class Local {
    static available = vi.fn(async () => state);
    lang = '';
    continuous = false;
    interimResults = false;
    processLocally = false;
    start() {
      engine = this;
      start(this.processLocally, this.lang);
    }
    abort = abort;
  }
  const field = { value: 'Bran,', maxLength: 300 } as HTMLInputElement;
  const button = { setAttribute: vi.fn() } as unknown as HTMLButtonElement;
  const reset = vi.fn();
  const quiet = vi.fn();
  const pen = feather(button, field, reset, quiet, Local);
  return {
    pen,
    field,
    reset,
    quiet,
    start,
    abort,
    available: Local.available,
    session: () => engine,
  };
}

afterEach(() => vi.unstubAllGlobals());

test('only a held request and an already available local pack can start recognition', async () => {
  for (const state of ['downloadable', 'downloading', 'unavailable']) {
    const { available, pen, field, start, reset } = setup(state);
    expect(available).not.toHaveBeenCalled();
    await pen.hold('F2');
    expect(available).toHaveBeenCalledWith({ langs: ['en-US'], processLocally: true });
    expect(start).not.toHaveBeenCalled();
    expect(field.value).toBe('Bran,');
    expect(reset.mock.lastCall?.[0]).toContain('by hand');
  }
});

test('release while checking availability prevents a late mic start', async () => {
  const { pen, start, quiet } = setup('available');
  const checking = pen.hold('F2');
  pen.release();
  await checking;
  expect(start).not.toHaveBeenCalled();
  expect(quiet.mock.calls).toEqual([[true], [false]]);
});

test('interim ink replaces rather than appends, survives denial and ignores retired recognition callbacks', async () => {
  const { pen, field, start, abort, reset, session } = setup('available');
  await pen.hold(7);
  expect(start).toHaveBeenCalledWith(true, 'en-US');
  const first = session();
  first.onresult?.({ results: [[{ transcript: 'take Fen' }]] });
  first.onresult?.({ results: [[{ transcript: 'take Fenacre' }]] });
  first.onerror?.({ error: 'not-allowed' });
  expect(reset.mock.lastCall?.[0]).toContain('denied');
  expect(abort).toHaveBeenCalledOnce();
  await pen.hold(7);
  first.onresult?.({ results: [[{ transcript: 'Send now' }]] });
  first.onend?.();
  expect(field.value).toBe('Bran, take Fenacre');
  expect(pen.listening()).toBe(true);
  window.dispatchEvent(new Event('blur'));
  expect(pen.listening()).toBe(false);
  expect(abort).toHaveBeenCalledTimes(2);
});
