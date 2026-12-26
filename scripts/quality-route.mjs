// node scripts/quality-route.mjs path/to/trace.json
// Exit status checks sampling only. Callback timing cannot certify displayed FPS.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { checkPacing } from './quality-pacing.mjs';

const distance = (a, b) => Math.hypot(a[1] - b[1], a[2] - b[2]);

export function analyzeRoute(data, { film = false } = {}) {
  const reasons = [];
  const result = { valid: false, reasons };
  const { marks, frames, inputs, hidden, errors, viewport } = data ?? {};
  if (
    !marks ||
    ![frames, inputs, hidden, errors].every(Array.isArray) ||
    !frames.length ||
    frames.some(
      (f, i) => !Array.isArray(f) || !Number.isFinite(f[0]) || (i && f[0] <= frames[i - 1][0]),
    )
  ) {
    reasons.push('Missing trace data or non-monotonic timestamps');
    return result;
  }
  if (data.recording !== film) reasons.push('Unexpected capture mode');
  if (data.source !== 'raf' || typeof data.uncapped !== 'boolean')
    reasons.push('Unknown timing mode');
  if (errors.length) reasons.push('Browser or network errors');
  if (hidden.length) reasons.push('Visibility changed during run');
  if (viewport?.width !== 1920 || viewport?.height !== 1080)
    reasons.push('Expected 1920x1080 viewport');
  if (!(marks.coldEnd < marks.warmJump && marks.warmJump < marks.warm))
    reasons.push('Invalid repeat order');

  for (const name of ['cold', 'warm']) {
    const start = marks[name],
      end = marks[name + 'End'];
    const reject = (why) => reasons.push(name + ': ' + why);
    // Include intervals crossing the boundaries so the first and last hitch cannot disappear.
    const first = frames.findLastIndex(([t]) => t <= start);
    const last = frames.findIndex(([t]) => t >= end);
    if (![start, end].every(Number.isFinite) || end - start < 11800 || first < 0 || last <= first) {
      reject('Incomplete 11.9 s traversal');
      continue;
    }
    const rows = frames.slice(first, last + 1);
    if (rows.some((f) => f.length < 6 || !f.slice(1, 4).every(Number.isFinite))) {
      reject('Missing position or draw counter');
      continue;
    }
    if (rows.some((f) => f[4] !== 1920 || f[5] !== 1080))
      reject('Render scale changed or below target');
    const skipped = rows.filter((f, i) => i && f[3] <= rows[i - 1][3]).length;
    if (skipped) reject('No fresh draw on one or more callbacks');
    const keys = inputs.filter((v) => Array.isArray(v) && v[0] >= start && v[0] <= end);
    const up = keys.find((v) => v[1] === 'ArrowUp');
    if (
      keys.length !== 2 ||
      keys[0]?.[1] !== 'ShiftLeft' ||
      !up ||
      keys.some(([t, , delay]) => !Number.isFinite(t) || !Number.isFinite(delay) || delay <= 0)
    )
      reject('Missing or unexpected sprint input or delay sample');

    const origin = rows[0],
      finish = rows.at(-1);
    if (!Number.isFinite(origin[6]) || origin[6] < 0.999 || origin[6] > 1)
      reject('Full initial stamina required');
    const moved = distance(origin, finish);
    if (
      distance(origin, [0, 2079.29728, 121.79573]) > 1 ||
      distance(finish, [0, 2030.64, 111.84]) > 4 ||
      moved < 47
    )
      reject('Missed route endpoints');
    let discontinuous = false,
      minProgress = Infinity,
      anchor = 0;
    const intervals = [];
    for (let i = 1; i < rows.length; i++) {
      const f = rows[i],
        prev = rows[i - 1];
      const dt = f[0] - prev[0];
      intervals.push(dt);
      if (distance(f, prev) > 0.5 + dt * 0.008) discontinuous = true;
      while (rows[anchor + 1][0] <= f[0] - 1000) anchor++;
      if (f[0] - rows[anchor][0] >= 1000)
        minProgress = Math.min(minProgress, distance(f, rows[anchor]));
    }
    if (discontinuous) reject('Discontinuous position');
    if (minProgress < 1) reject('Less than one metre of progress in a second');
    const motion = rows.find((f) => distance(origin, f) > 0.02);
    if (!motion || !up || motion[0] < up[0] || up[0] < keys[0][0] || end - up[0] < 11800)
      reject('Input and motion do not cover the route');
    result[name] = {
      pacing: checkPacing(intervals, data),
      distance: moved,
      minProgress,
      skipped,
      inputProxyMs: up?.[2],
      firstMotionMs: motion && up ? motion[0] - up[0] : null,
    };
  }
  result.valid = reasons.length === 0;
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = analyzeRoute(JSON.parse(readFileSync(process.argv[2], 'utf8')));
  console.log(JSON.stringify(result, null, 2));
  if (!result.valid) process.exitCode = 1;
}
