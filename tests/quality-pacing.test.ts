import { describe, expect, it } from 'vitest';
import { checkPacing } from '../scripts/quality-pacing.mjs';

const valid = { source: 'presented', refreshHz: 120, uncapped: false, recording: false };
const exact = Array(800).fill(12.5);

describe('displayed 80 FPS gate', () => {
  it('accepts a full 10 seconds on budget', () => {
    expect(checkPacing(exact, valid)).toMatchObject({
      pass: true,
      fps: 80,
      durationMs: 10000,
      overBudget: 0,
    });
  });
  it('never certifies unverified, short, uncapped, recorded or callback timing', () => {
    for (const change of [
      { source: 'raf' },
      { recording: true },
      { uncapped: true },
      { refreshHz: 60 },
      { refreshHz: undefined },
      { recording: undefined },
      { uncapped: undefined },
    ]) {
      expect(checkPacing(exact, { ...valid, ...change }).pass).toBe(false);
    }
    expect(checkPacing(exact, undefined).pass).toBe(false);
    expect(checkPacing(exact.slice(1), valid).pass).toBe(false);
    expect(checkPacing(Array(2000).fill(5), valid).pass).toBe(false);
  });
  it('keeps the worst frame even when p99 and mean pass', () => {
    const trace = [34, ...Array(1000).fill(10)];
    expect(checkPacing(trace, valid)).toMatchObject({
      pass: false,
      maxMs: 34,
      over33: 1,
      p99Ms: 10,
    });
    expect(trace[0]).toBe(34);
  });
  it('checks both p99 and mean independently', () => {
    expect(checkPacing([...Array(989).fill(10), ...Array(11).fill(17)], valid)).toMatchObject({
      pass: false,
      p99Ms: 17,
      over33: 0,
    });
    expect(checkPacing(Array(800).fill(12.51), valid).pass).toBe(false);
  });
  it('rejects corrupt samples instead of dropping them', () => {
    for (const trace of [
      null,
      [],
      Array(800),
      ...[0, -1, NaN, Infinity, '12', null].map((ms) => [...exact, ms]),
    ]) {
      expect(checkPacing(trace, valid).pass).toBe(false);
    }
  });
});
