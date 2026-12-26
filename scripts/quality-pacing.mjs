// node scripts/quality-pacing.mjs trace.json
// Use consecutive intervals from one uninterrupted traversal. Never filter stalls.
// Only use "presented" with independently observed display presentation timestamps.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function checkPacing(intervalsMs, metadata) {
  const { refreshHz, source, uncapped, recording } = metadata ?? {};
  const reasons = [];
  if (
    !Array.isArray(intervalsMs) ||
    !intervalsMs.length ||
    intervalsMs.some((ms) => !Number.isFinite(ms) || ms <= 0) ||
    intervalsMs.includes(undefined)
  ) {
    return {
      pass: false,
      reasons: ['Expected consecutive positive frame intervals in milliseconds'],
    };
  }
  const sorted = intervalsMs.toSorted((a, b) => a - b);
  const frames = sorted.length;
  const durationMs = intervalsMs.reduce((sum, ms) => sum + ms, 0);
  const fps = (1000 * frames) / durationMs;
  const at = (q) => sorted[Math.ceil(frames * q) - 1];
  const p99Ms = at(0.99);
  const over33 = sorted.filter((ms) => ms > 33).length;
  if (source !== 'presented') reasons.push('Display presentation timing missing');
  if (!Number.isFinite(refreshHz) || refreshHz < 80)
    reasons.push('Verified refresh rate of at least 80 Hz required');
  else if (fps > refreshHz * 1.01) reasons.push('Measured rate exceeds display refresh rate');
  if (uncapped !== false) reasons.push('Confirm normal frame limiting');
  if (recording !== false) reasons.push('Confirm capture was off');
  if (durationMs < 10000) reasons.push('Less than 10 seconds measured');
  if (fps < 80) reasons.push('Mean frame time exceeds 12.5 ms');
  if (p99Ms > 16.7) reasons.push('p99 exceeds 16.7 ms');
  if (over33) reasons.push('Frame longer than 33 ms');
  return {
    pass: reasons.length === 0,
    reasons,
    frames,
    durationMs,
    fps,
    p50Ms: at(0.5),
    p95Ms: at(0.95),
    p99Ms,
    maxMs: sorted.at(-1),
    overBudget: sorted.filter((ms) => ms > 12.5).length,
    over33,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const trace = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  const result = checkPacing(trace?.intervalsMs, trace);
  console.log(JSON.stringify(result, null, 2));
  if (!result.pass) process.exitCode = 1;
}
