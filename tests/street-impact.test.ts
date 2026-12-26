import { expect, test } from 'vitest';
import { advanceStreet, kitchenTurn, newStreet, streetAid } from '../src/sim/street-turn';

function afterEscape() {
  const e = newStreet();
  e.phase = 'follow';
  e.custody = 'escaped';
  e.follow = 'cross';
  e.stock = 'taken';
  e.stockAge = 5;
  e.marcus = { x: -260.8, z: -2.1 };
  e.thief = { x: -255.4, z: 3.25 };
  e.player = { x: -258, z: 2.9 };
  return { e, c: { ...kitchenTurn(), gripped: false }, a: streetAid() };
}

function wait({ e, c, a }: ReturnType<typeof afterEscape>, frames: number) {
  const idle = { grip: false, push: false, brace: false, steer: 0 };
  for (let n = 0; n < frames; n++) advanceStreet(e, c, a, idle, false, 1 / 60);
}

test('cover alone cannot recover flour before Marcus reaches the collector', () => {
  const run = afterEscape();
  wait(run, 95);
  expect(run.e.stock).toBe('taken');
  expect(run.e.crossing).toBeCloseTo(0.72);
  const left = structuredClone(run);
  left.e.player.z = 0;
  wait(left, 180);
  expect(left.e.phase).toBe('follow');
  expect(left.e.crossing).toBe(0);
  expect(left.e.stock).toBe('taken');
  wait(run, 180);
  expect(run.e.stock).toBe('safe');
  expect(run.e.phase).toBe('done');
  left.e.player.z = 2.9;
  wait(left, 90);
  expect(left.e.stock).toBe('safe');
  expect(left.e.phase).toBe('done');
});

test('blocking Marcus delays the recovery until Veyra clears his path and covers Helena', () => {
  const run = afterEscape();
  run.e.player = { x: -256.25, z: 0 };
  wait(run, 240);
  expect(run.e.marcus.z).toBeLessThanOrEqual(-0.55);
  expect(run.e.stock).toBe('taken');
  run.e.player = { x: -258, z: 2.9 };
  wait(run, 120);
  expect(run.e.stock).toBe('safe');
  const reloaded = JSON.parse(JSON.stringify(run));
  wait(reloaded, 120);
  expect(reloaded.e.phase).toBe('done');
  expect(reloaded.e.stock).toBe('safe');
});
