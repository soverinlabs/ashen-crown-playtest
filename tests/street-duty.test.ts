import { expect, test } from 'vitest';
import { dragKeys } from '../src/frontier/flow/streetDrag';
import { advanceStreet, kitchenTurn, newStreet, streetAid, streetKey } from '../src/sim/street-turn';

function opening() {
  return {
    e: newStreet(true),
    c: { ...kitchenTurn(), speed: 0.15, gripped: false },
    a: streetAid(),
  };
}

type Run = ReturnType<typeof opening>;

function act({ e, c, a }: Run, keys: string, frames: number) {
  const steer = Number(keys.includes('A')) - Number(keys.includes('D'));
  const input = { steer, push: keys.includes('W'), brace: keys.includes('S') };
  for (let n = 0; n < frames; n++) {
    advanceStreet(e, c, a, { ...input, grip: c.gripped }, false, 1 / 60);
  }
}

function toCart(run: Run, keys = '') {
  for (let t = 0; !run.c.gripped && t < 420; t++) act(run, keys, 1);
  expect(run.e.duty?.stage).toBe('done');
  expect(run.c.gripped).toBe(true);
  expect(run.c.travel).toBe(0);
  expect(run.e.age).toBe(0);
}

test('a shared crate reaches the board before both carriers lower it and turn', () => {
  const run = opening();
  streetKey(run.e, run.c);
  act(run, 'D', 180);
  expect(run.e.duty!.progress).toBeLessThan(0.9);
  act(run, 'D', 15);
  const { x } = run.e.worker;
  expect(run.e.duty!.progress).toBeGreaterThan(0.9);
  act(run, '', 30);
  expect(run.e.worker.x).toBe(x);
  expect(run.e.duty!.progress).toBeLessThan(1);
  expect(run.c.gripped).toBe(false);
  toCart(run);
  expect(run.e.duty!.progress).toBe(1);
});

test('holding through arrest cannot spend the assisted push, which can be braced and resumed', () => {
  const run = opening();
  streetKey(run.e, run.c);
  toCart(run, 'D');
  act(run, 'W', 110);
  const stop = run.c.travel;
  act(run, 'W', 890);
  expect(run.e.follow).toBe('push');
  expect(run.a.helper).toBe(1);
  expect(run.a.pushReady).toBe(false);
  expect(run.c.travel).toBeCloseTo(stop);
  act(run, 'S', 12);
  act(run, 'W', 40);
  expect(run.c.travel).toBeGreaterThan(stop);
  act(run, 'S', 30);
  expect(run.c.speed).toBeCloseTo(0);
  expect(run.e.phase).toBe('follow');
  const resumed = JSON.parse(JSON.stringify(run));
  act(run, 'W', 100);
  act(resumed, 'W', 100);
  expect(resumed).toEqual(run);
  expect(run.e.phase).toBe('done');
  expect(run.c.speed).toBe(0);
  expect(run.e.custody).toBe('aboard');
});

test('sharing the crate frees the porter to save flour and join a later push', () => {
  const help = opening();
  const alone = structuredClone(help);
  streetKey(help.e, help.c);
  act(help, 'D', 35);
  const release = JSON.parse(JSON.stringify(help));
  streetKey(release.e, release.c);
  toCart(help, 'D');
  toCart(release);
  toCart(alone);
  expect(help.e.duty?.progress).toBe(1);
  expect(release.e.duty.released).toBe(true);
  expect(release.e.worker.x).toBeLessThan(alone.e.worker.x);
  for (const run of [help, release, alone]) {
    act(run, 'W', 110);
    act(run, 'S', 75);
    act(run, '', 675);
    expect(run.e.custody).toBe('aboard');
    expect(run.e.duty?.progress).toBe(1);
  }
  for (const run of [release, alone]) {
    expect(run.e.stock).toBe('taken');
    expect(run.e.follow).toBe('wheel');
    expect(run.a.helper).toBe(0);
  }
  expect(help.e.stock).toBe('safe');
  expect(help.e.follow).toBe('push');
  expect(help.a.helper).toBe(1);
  const resumed = JSON.parse(JSON.stringify(help));
  act(resumed, 'W', 180);
  expect(resumed.e.phase).toBe('done');
  expect(resumed.c.travel).toBeGreaterThanOrEqual(2.45);
});

test('leave and rejoin by walking, then block the porter by wedging across both lanes', () => {
  const run = opening();
  act(run, 'D', 15);
  streetKey(run.e, run.c);
  expect(run.e.duty?.shared).toBe(false);
  act(run, 'A', 15);
  streetKey(run.e, run.c);
  expect(run.e.duty?.shared).toBe(true);
  toCart(run, 'D');
  expect(run.e.duty?.progress).toBe(1);
  act(run, 'WA', 24);
  act(run, 'W', 86);
  act(run, 'S', 750);
  expect(run.e.blocked).toEqual({ pay: true, prison: true });
  expect(run.e.workerSafe).toBe(false);
  expect(run.e.follow).toBe('wheel');
});

test('walking directly to Marcus leaves a busy porter but a long brace still buys time', () => {
  const run = opening();
  toCart(run, 'D');
  expect(run.e.duty!.progress).toBeLessThan(0.2);
  act(run, 'W', 110);
  act(run, 'S', 90);
  expect(run.e.stock).toBe('exposed');
  act(run, 'S', 550);
  expect(run.e.workerSafe).toBe(true);
  expect(run.e.stock).toBe('safe');
  expect(run.e.follow).toBe('wheel');
  expect(run.a.helper).toBe(0);
});

test('crate effort needs more than 12 pixels toward the kitchen, regardless of zoom', () => {
  expect(dragKeys('crate', 12, 40, 20, 0)).toEqual([]);
  expect(dragKeys('crate', -80, 0, 1, 0)).toEqual([]);
  expect(dragKeys('crate', 9, 12, 0.3, 0.4)).toEqual(['KeyD']);
  expect(dragKeys('crate', 9, 12, 30, 40)).toEqual(['KeyD']);
});

test('cart drags resolve push, brace and steering relative to the projected handles', () => {
  expect(dragKeys('cart', -12, 0, -1, 0)).toEqual([]);
  expect(dragKeys('cart', -100, 0, -100, 55)).toEqual(['KeyW']);
  expect(dragKeys('cart', -100, 15, -20, 0)).toEqual(['KeyW']);
  expect(dragKeys('cart', 80, 0, -20, 0)).toEqual(['KeyS']);
  expect(dragKeys('cart', 0, -60, -20, 0)).toEqual(['KeyA']);
  expect(dragKeys('cart', -60, 60, -20, 0)).toEqual(['KeyW', 'KeyD']);
  expect(dragKeys('cart', -60, -60, 0, -1)).toEqual(['KeyW', 'KeyD']);
  expect(dragKeys('cart', 60, 60, 0, 0)).toEqual([]);
});
