import { expect, test, vi } from 'vitest';
import { storyTime } from '../src/frontier/flow/harbor';
import {
  claspCue,
  claspSeconds,
  copyCue,
  handclasp,
  kitchenCopy,
} from '../src/frontier/flow/kitchenCopy';

test.each([24, 60, 120])('Marcus waits for a fresh input inside ten seconds at %i fps', (fps) => {
  const clasp = handclasp();
  clasp.hold(true);
  clasp.click();
  let t = 0,
    cuts = 0;
  for (let i = 0; i < fps * 10; i++) {
    const next = clasp.advance(t, 1 / fps);
    if (next - t > 1.01 / fps) {
      cuts++;
      expect(storyTime(next)).toBeGreaterThanOrEqual(3);
      expect(storyTime(next)).toBeLessThan(3.3);
    }
    t = next;
  }
  expect(cuts).toBe(1);
  expect(t).toBe(claspCue);
  expect(storyTime(t)).toBe(11);
  expect(clasp.waiting).toBe(true);
  expect(clasp.progress).toBe(0);
  expect(clasp.advance(t, 20)).toBe(t);
});

test('the player controls the joint reach and can stop halfway without reversing the street', () => {
  const clasp = handclasp();
  let t = clasp.advance(0, 30);
  clasp.hold(true);
  t = clasp.advance(t, claspSeconds / 2);
  expect(storyTime(t)).toBeCloseTo(11.33);
  clasp.hold(false);
  expect(clasp.advance(t, 3)).toBe(t);
  clasp.click();
  clasp.release();
  expect(clasp.advance(t, 2)).toBe(t);
  expect(clasp.taken).toBe(false);
  clasp.hold(true);
  t = clasp.advance(t, claspSeconds / 2);
  expect(clasp.taken).toBe(true);
  expect(storyTime(t)).toBeCloseTo(11.66);
  expect(storyTime(clasp.advance(t, 1))).toBeCloseTo(12.66);
});

test('one click completes the greeting and leaves the kitchen evidence for its own input', () => {
  const record = vi.fn(() => true);
  const paper = kitchenCopy(record);
  const clasp = handclasp();
  let t = clasp.advance(0, 30);
  clasp.click();
  for (let i = 0; i < 40; i++) t = clasp.advance(t, 1 / 60);
  expect(clasp.taken).toBe(true);
  expect(paper.advance(t, 90)).toBe(copyCue);
  expect(paper.waiting).toBe(true);
  expect(paper.progress).toBe(0);
  expect(record).not.toHaveBeenCalled();
});
