import { expect, test, vi } from 'vitest';
import { storyTime } from '../src/frontier/flow/harbor';
import {
  claspCue,
  claspSeconds,
  copyCue,
  handclasp,
  steadyLoaf,
  kitchenCopy,
} from '../src/frontier/flow/kitchenCopy';

test.each([24, 60, 120])('the port and kitchen run continuously before the clasp at %i fps', (fps) => {
  const clasp = handclasp();
  clasp.hold(true);
  clasp.pull(1);
  let t = 0;
  for (let i = 0; i < fps * 17; i++) {
    const next = clasp.advance(t, 1 / fps);
    expect(next - t).toBeLessThanOrEqual(1.01 / fps);
    t = next;
  }
  expect(t).toBe(claspCue);
  expect(storyTime(t)).toBe(11);
  expect(clasp.waiting).toBe(true);
  expect(clasp.progress).toBe(0);
  expect(clasp.advance(t, 20)).toBe(t);
});

test('the loaf follows a reversed drag and refusal frees the clock', () => {
  const bread = steadyLoaf();
  let t = bread.advance(0, 30);
  expect(storyTime(t)).toBeCloseTo(6.18);
  for (const p of [0, 0.8, 0.3]) {
    bread.pull(p);
    t = bread.advance(t, 0.01);
    expect(bread.progress).toBe(p);
  }
  bread.settle(false);
  expect(bread.progress).toBe(0);
  expect(bread.taken).toBe(false);
  expect(bread.advance(t, 1)).toBe(t + 1);
});

test('releasing a partial grip lets go, then a full keyboard hold completes it', () => {
  const clasp = handclasp();
  let t = clasp.advance(0, 30);
  clasp.hold(true);
  t = clasp.advance(t, claspSeconds / 2);
  expect(storyTime(t)).toBeCloseTo(11.33);
  clasp.hold(false);
  t = clasp.advance(t, 3);
  expect(t).toBe(claspCue);
  clasp.pull(1);
  clasp.release();
  expect(clasp.advance(t, 2)).toBe(t);
  expect(clasp.taken).toBe(false);
  clasp.hold(true);
  t = clasp.advance(t, claspSeconds);
  expect(clasp.taken).toBe(true);
  expect(storyTime(t)).toBeCloseTo(11.66);
  expect(storyTime(clasp.advance(t, 1))).toBeCloseTo(12.66);
});

test('one full drag completes the greeting and leaves the kitchen evidence for its own input', () => {
  const record = vi.fn(() => true);
  const paper = kitchenCopy(record);
  const clasp = handclasp();
  let t = clasp.advance(0, 30);
  clasp.pull(1);
  for (let i = 0; i < 40; i++) t = clasp.advance(t, 1 / 60);
  expect(clasp.taken).toBe(true);
  expect(paper.advance(t, 90)).toBe(copyCue);
  expect(paper.waiting).toBe(true);
  expect(paper.progress).toBe(0);
  expect(record).not.toHaveBeenCalled();
});
