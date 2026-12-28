import { test, expect } from 'vitest';
import { drawPledge, pledgeResult } from '../src/frontier/flow/pledgeMotion';
test('a tap cannot take the slip or promise payment, and a pull can be reversed', () => {
  let at = 0;
  const pull = (frames: number, dir: number, open = true) => {
    for (let i = 0; i < frames; i++) at = drawPledge(at, dir, 1 / 60, open);
    return pledgeResult(at, open);
  };
  expect(pull(1, 50, false)).toBeUndefined();
  expect(pull(65, 1, false)).toBe('learn');
  at = 0;
  expect(pull(23, 1)).toBeUndefined();
  expect(pull(13, 0)).toBeUndefined();
  expect(pull(65, -1)).toBe('records');
  expect(pull(90, 1)).toBe('trade');
});
