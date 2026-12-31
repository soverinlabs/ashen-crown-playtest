import { piers } from './region.js';
import { stalls, tethers } from './rounds.js';
import { identity } from './residents/people.mjs';

// Divide the quieter stretches between existing trips into errands. Keep the
// centre free for the player, and face the houses during each stop.
export function neighbours(layout, paths) {
  const candidates = [];
  for (const { width, points } of layout.roads) {
    const first = candidates.length;
    for (let j = 1; j < points.length; j++) {
      const [a, b] = points[j - 1],
        [u, v] = points[j];
      const length = Math.hypot(u - a, v - b);
      const dx = (u - a) / length,
        dz = (v - b) / length;
      const offset = Math.max(1.05, Math.min(1.52, width * 0.33));
      for (const side of [-1, 1]) {
        let start = 0;
        for (let i = 0; i <= Math.ceil(length * 4); i++) {
          const x = a + dz * offset * side + (i * dx) / 4;
          const z = b - dx * offset * side + (i * dz) / 4;
          const end =
            i >= length * 4 ||
            !layout.open(x, z) ||
            !layout.open(x + dz * 0.2, z - dx * 0.2) ||
            !layout.open(x - dz * 0.2, z + dx * 0.2) ||
            paths.some((p) => gapSquared(p, x, z) < 0.94);
          if (!end && i - start < 48) continue;
          if (i - start > 16) {
            const span = (i - start - 1) / 4;
            const route = [
              0,
              x - dx * (span + 0.25),
              z - dz * (span + 0.25),
              x - dx / 4,
              z - dz / 4,
              side,
            ];
            const mx = (route[1] + route[3]) / 2,
              mz = (route[2] + route[4]) / 2;
            const distance = Math.sqrt(Math.min(...paths.map((p) => gapSquared(p, mx, mz))));
            candidates.push({ route, score: distance + 0.25 * span, priority: 0 });
          }
          start = i + 4;
        }
      }
    }
    // Give each road its strongest route before filling the longer streets.
    if (candidates.length > first) {
      const best = candidates.slice(first).reduce((a, b) => (a.score > b.score ? a : b));
      best.priority = 1;
    }
  }
  candidates.sort((a, b) => b.priority - a.priority || b.score - a.score);
  const added = [];
  let id = 400;
  for (const { route } of candidates) {
    const [, x, z, u, v] = route;
    if (added.some((p) => gapSquared(p, (x + u) / 2, (z + v) / 2) < 5)) continue;
    let clear = true;
    for (let i = 0; i <= 32 && clear; i++) {
      clear = !added.some((p) => gapSquared(p, x + ((u - x) * i) / 32, z + ((v - z) * i) / 32) < 1);
    }
    if (!clear) continue;
    // The preview ships all resident rigs except R08.
    while (identity(id).base === 8) id++;
    route[0] = id++;
    const job = localJob(layout, route);
    // Only trades with deliveries take a crate. A priest still walks to church empty-handed.
    const carry = [0, 3, 8, 9, 10, 11, 12, 21, 23].includes(job) && route[0] % 3 === 0;
    route.push(carry ? 'carry' : undefined, job);
    added.push(route);
    if (added.length === 126) break;
  }
  return added;
}

function gapSquared([, x, z, u, v], a, b) {
  const dx = u - x,
    dz = v - z;
  const t = Math.min(1, Math.max(0, ((a - x) * dx + (b - z) * dz) / (dx * dx + dz * dz)));
  return (a - x - t * dx) ** 2 + (b - z - t * dz) ** 2;
}

// Match clothing, work and conversation to real destinations along the trip.
// Workers on the original waterfront keep their authored occupations.
export function localJob(layout, trip) {
  const id = trip[0],
    load = trip[6];
  if (id < 75) return Math.floor(id / 3);
  const near = (a, b, radius) => gapSquared(trip, a, b) < radius * radius;
  const pick = (jobs) => jobs[id % jobs.length];
  if (piers.some(([a, b]) => near(a, b, 11))) return load ? 3 : pick([3, 4, 5, 6, 7, 19]);
  const by = (kind, range) => layout.plots.some((p) => p.kind === kind && near(p.x, p.z, range));
  if (by('warehouse', 10)) return load ? pick([3, 8]) : pick([3, 4, 8, 13, 19, 21]);
  if (load) return pick([0, 9, 10, 11, 12, 21, 23]);
  if (by('gate', 10)) return pick([15, 16, 17, 1, 13]);
  if (by('church', 12)) return pick([2, 17, 20]);
  if (by('hall', 11)) return pick([18, 17, 19, 16]);
  if (tethers.some(([a, b]) => near(a, b, 6))) return pick([13, 14, 22]);
  const stall = stalls.find(({ x: a, z: b }) => near(a, b, 6));
  if (stall) return pick([stall.job, 0, 9, 13, 23]);
  if (by('store', 7)) return pick([9, 10, 12, 21, 22, 23]);
  return pick([0, 11, 13, 15, 17, 20, 21, 24]);
}
