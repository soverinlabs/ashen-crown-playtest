import { expect, it } from 'vitest';
import { analyzeRoute } from '../scripts/quality-route.mjs';

import { trace } from './quality-fixture';
it('distinguishes valid sampling from actual presentation and retains hitches', () => {
  const data = trace();
  data.frames.splice(300, 4);
  expect(analyzeRoute(data)).toMatchObject({
    valid: true,
    cold: { pacing: { pass: false, maxMs: 50 }, inputProxyMs: 18, firstMotionMs: 8 },
    warm: { pacing: { pass: false, maxMs: 10 } },
  });
});

it('rejects capture, hidden pages, missing keys, partial traces, skipped draws and reduced scale', () => {
  for (const mutate of [
    (d) => (d.recording = true),
    (d) => d.hidden.push([500, true]),
    (d) => d.inputs.pop(),
    (d) => (d.inputs[1][0] = 1200),
    (d) => (d.frames[1250][1] += 5),
    (d) => d.frames.pop(),
    (d) => d.frames[23][3]--,
    (d) => (d.frames[1300][4] = 1536),
  ] as ((d: ReturnType<typeof trace>) => unknown)[]) {
    const d = trace();
    mutate(d);
    expect(analyzeRoute(d).valid).toBe(false);
  }
});

it('requires full stamina on both starts', () => {
  const d = trace();
  d.frames[0].pop();
  d.frames[1191][6] = 0.95;
  expect(analyzeRoute(d).reasons).toEqual([
    'cold: Full initial stamina required',
    'warm: Full initial stamina required',
  ]);
});

it('catches a stalled middle even when both endpoints match', () => {
  const d = trace();
  for (let i = 200; i < 320; i++) d.frames[i][1] = d.frames[200][1];
  expect(analyzeRoute(d).reasons).toContain('cold: Less than one metre of progress in a second');
});
