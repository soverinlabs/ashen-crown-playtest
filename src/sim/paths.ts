// Routes around the valley's buildings for companies. Pure and deterministic:
// the grid comes from the generated footprints, and the same start and goal
// always give the same next waypoint. Open ground keeps the straight line.
import { footprints } from './footprints';

type Pos = { x: number; z: number };

const CELL = 0.5;
/** A company centre keeps this far from a wall so its ranks (about 6 m half width) clear it. */
const MARGIN = 1.15;
const X0 = -82;
const Z0 = -46;
const W = 328;
const H = 184;
const STEP = 10;
const DIAGONAL = 14;
/** Walking through a building costs this much more than going round. */
const THROUGH = 14;
/** Cells A* may open before it gives up and walks straight. */
const SEARCHED = 12000;
/** Plan a detour once a building is this many cells down the line. */
const NEAR = 24;
/** Lean the search toward the goal: a little longer routes, far less work. */
const LEAN = 2;

let blob: Int32Array | null = null;

function cellOf(x: number, z: number) {
  const i = Math.floor((x - X0) / CELL);
  const j = Math.floor((z - Z0) / CELL);
  return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i;
}

/** Blocked cells hold the id (1+) of the connected building they belong to. */
function grid() {
  if (blob) return blob;
  const solid = new Uint8Array(W * H);
  const mark = (
    x: number,
    z: number,
    reach: number,
    inside: (dx: number, dz: number) => boolean,
  ) => {
    const i0 = Math.max(0, Math.floor((x - reach - X0) / CELL));
    const i1 = Math.min(W - 1, Math.floor((x + reach - X0) / CELL));
    const j0 = Math.max(0, Math.floor((z - reach - Z0) / CELL));
    const j1 = Math.min(H - 1, Math.floor((z + reach - Z0) / CELL));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++)
        if (inside(X0 + (i + 0.5) * CELL - x, Z0 + (j + 0.5) * CELL - z)) solid[j * W + i] = 1;
  };
  for (const row of footprints) {
    if (row.length === 4) {
      const reach = row[3] + MARGIN;
      mark(row[1], row[2], reach, (dx, dz) => dx * dx + dz * dz <= reach * reach);
    } else {
      const [, x, z, yaw, east, north] = row;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      mark(x, z, Math.hypot(east, north) + MARGIN, (dx, dz) => {
        const e = Math.abs(dx * cos + dz * sin) - east;
        const n = Math.abs(dz * cos - dx * sin) - north;
        const outside = Math.hypot(Math.max(e, 0), Math.max(n, 0));
        return outside + Math.min(Math.max(e, n), 0) <= MARGIN;
      });
    }
  }
  blob = new Int32Array(W * H);
  let id = 0;
  const stack: number[] = [];
  for (let start = 0; start < W * H; start++) {
    if (!solid[start] || blob[start]) continue;
    blob[start] = ++id;
    stack.push(start);
    while (stack.length) {
      const c = stack.pop()!;
      const i = c % W;
      const j = (c - i) / W;
      for (const [di, dj] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const n = nj * W + ni;
        if (solid[n] && !blob[n]) {
          blob[n] = id;
          stack.push(n);
        }
      }
    }
  }
  return blob;
}

const SIZE = W * H;
const cost = new Int32Array(SIZE);
const came = new Int32Array(SIZE);
const seen = new Uint32Array(SIZE);
const closed = new Uint32Array(SIZE);
let stamp = 0;
let heapKey = new Int32Array(1 << 14);
let heapCell = new Int32Array(1 << 14);
let heapSize = 0;

function heapPush(key: number, cell: number) {
  if (heapSize === heapKey.length) {
    const keys = new Int32Array(heapSize * 2);
    const cells = new Int32Array(heapSize * 2);
    keys.set(heapKey);
    cells.set(heapCell);
    heapKey = keys;
    heapCell = cells;
  }
  let at = heapSize++;
  while (at > 0) {
    const up = (at - 1) >> 1;
    if (heapKey[up] < key || (heapKey[up] === key && heapCell[up] <= cell)) break;
    heapKey[at] = heapKey[up];
    heapCell[at] = heapCell[up];
    at = up;
  }
  heapKey[at] = key;
  heapCell[at] = cell;
}

function heapPop() {
  const top = heapCell[0];
  const key = heapKey[--heapSize];
  const cell = heapCell[heapSize];
  let at = 0;
  for (;;) {
    let child = at * 2 + 1;
    if (child >= heapSize) break;
    if (
      child + 1 < heapSize &&
      (heapKey[child + 1] < heapKey[child] ||
        (heapKey[child + 1] === heapKey[child] && heapCell[child + 1] < heapCell[child]))
    )
      child++;
    if (heapKey[child] > key || (heapKey[child] === key && heapCell[child] >= cell)) break;
    heapKey[at] = heapKey[child];
    heapCell[at] = heapCell[child];
    at = child;
  }
  heapKey[at] = key;
  heapCell[at] = cell;
  return top;
}

function guess(c: number, goal: number) {
  const di = Math.abs((c % W) - (goal % W));
  const dj = Math.abs(Math.floor(c / W) - Math.floor(goal / W));
  return STEP * Math.max(di, dj) + (DIAGONAL - STEP) * Math.min(di, dj);
}

/**
 * Cheapest cell route from start to goal, going round buildings where it can
 * (A*). Returns the cells from the start onward, or null past the search cap.
 */
function search(start: number, goal: number): number[] | null {
  const blocks = grid();
  const home = blocks[goal];
  stamp++;
  heapSize = 0;
  cost[start] = 0;
  came[start] = -1;
  seen[start] = stamp;
  heapPush(LEAN * guess(start, goal), start);
  let expanded = 0;
  while (heapSize) {
    const c = heapPop();
    if (closed[c] === stamp) continue;
    closed[c] = stamp;
    if (c === goal) {
      const route: number[] = [];
      for (let at = goal; at >= 0; at = came[at]) route.push(at);
      return route.reverse();
    }
    if (++expanded > SEARCHED) return null;
    const i = c % W;
    const j = (c - i) / W;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di;
        const nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const n = nj * W + ni;
        if (closed[n] === stamp) continue;
        // No cutting a building's corner on the diagonal.
        if (di && dj && (blocks[j * W + ni] || blocks[nj * W + i]) && !blocks[c] && !blocks[n])
          continue;
        const through = blocks[n] && blocks[n] !== home ? THROUGH : 1;
        const next = cost[c] + (di && dj ? DIAGONAL : STEP) * through;
        if (seen[n] !== stamp || next < cost[n]) {
          seen[n] = stamp;
          cost[n] = next;
          came[n] = c;
          heapPush(next + LEAN * guess(n, goal), n);
        }
      }
  }
  return null;
}

/**
 * How many cells along the straight line the first building lies, or -1 when
 * there is none. The building the company is still stepping out of and the
 * one its goal stands in do not count.
 */
function clear(from: Pos, to: Pos, own: number, home: number) {
  const blocks = grid();
  const met: number[] = [];
  const add = (i: number, j: number) =>
    met.push(i < 0 || j < 0 || i >= W || j >= H ? 0 : blocks[j * W + i]);
  // Every cell the segment touches, in order (a grid walk, not samples).
  const fx = (from.x - X0) / CELL;
  const fz = (from.z - Z0) / CELL;
  const tx = (to.x - X0) / CELL;
  const tz = (to.z - Z0) / CELL;
  let i = Math.floor(fx);
  let j = Math.floor(fz);
  const ei = Math.floor(tx);
  const ej = Math.floor(tz);
  const dx = tx - fx;
  const dz = tz - fz;
  const si = Math.sign(dx);
  const sj = Math.sign(dz);
  const di = si ? Math.abs(1 / dx) : Infinity;
  const dj = sj ? Math.abs(1 / dz) : Infinity;
  let ni = si ? (si > 0 ? i + 1 - fx : fx - i) * di : Infinity;
  let nj = sj ? (sj > 0 ? j + 1 - fz : fz - j) * dj : Infinity;
  add(i, j);
  for (let guard = 0; (i !== ei || j !== ej) && guard < W + H; guard++) {
    if (ni === nj) {
      // Through a corner: count both side cells.
      add(i + si, j);
      add(i, j + sj);
      i += si;
      j += sj;
      ni += di;
      nj += dj;
    } else if (ni < nj) {
      i += si;
      ni += di;
    } else {
      j += sj;
      nj += dj;
    }
    add(i, j);
  }
  let first = 0;
  while (first < met.length && own && met[first] === own) first++;
  let last = met.length - 1;
  while (last >= first && home && met[last] === home) last--;
  for (let at = first; at <= last; at++) if (met[at]) return at;
  return -1;
}

/** Where a company at `from` should head next on its way to `to`. */
export function waypoint(from: Pos, to: Pos): Pos {
  const start = cellOf(from.x, from.z);
  const goal = cellOf(to.x, to.z);
  if (start < 0 || goal < 0 || start === goal) return to;
  const blocks = grid();
  const own = blocks[start];
  const home = blocks[goal];
  // Open ground, or the obstacle is still far off: keep the straight line.
  const ahead = clear(from, to, own, home);
  if (ahead < 0 || ahead > NEAR) return to;
  const route = search(start, goal);
  if (!route) return to;
  // Head for the farthest cell on the route still in plain sight.
  let best = -1;
  for (let at = 1; at < route.length; at++) {
    const c = route[at];
    if (c === goal) return to;
    const ci = c % W;
    const centre = { x: X0 + (ci + 0.5) * CELL, z: Z0 + ((c - ci) / W + 0.5) * CELL };
    if (best < 0 || clear(from, centre, own, home) < 0) best = c;
    else break;
  }
  if (best < 0) return to;
  const bi = best % W;
  return { x: X0 + (bi + 0.5) * CELL, z: Z0 + ((best - bi) / W + 0.5) * CELL };
}

/** Cell id of the building at a point, 0 on open ground. For tests and tools. */
export function buildingAt(at: Pos) {
  const c = cellOf(at.x, at.z);
  return c < 0 ? 0 : grid()[c];
}
