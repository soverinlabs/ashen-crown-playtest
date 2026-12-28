import type { Point } from './payroll';
import type { RouteOperation } from './route-operation';
import { advanceRegister, registerLane, type RegisterRun } from './register-run';

export const post = { x: -136.9, z: 45.4 };
const unload = { x: post.x - 1.05, z: post.z - 0.55 };
const diversion = { x: -215.4, z: 27 };
const sightLine = 22;
const roadSpeed = 4.15;
const retreatSpeed = 3.5;
const pursuitSpeed = 3.3;
const pursuitEnd = 36;
type Lane = 'trees' | 'road';
export type Split = {
  lane: Lane;
  withdraw: boolean;
  rack: Point;
  distance: number;
  lift: number;
  phase: 'loading' | 'moving' | 'retreat' | 'dropped' | 'taken' | 'received';
  confiscation?: number;
  seen: boolean;
  diverted: boolean;
  detail?: Point & {
    cover: 'fire' | 'gate';
    action: 'assigned' | 'return' | 'escort' | 'spent';
  };
};
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
function approach(p: Point, target: Point, amount: number) {
  const k = Math.min(1, amount / (dist(p, target) || 1));
  p.x += (target.x - p.x) * k;
  p.z += (target.z - p.z) * k;
}
function eligible(s: RouteOperation) {
  return (
    s.grainCrew === 'mill' &&
    s.entry === 'mill' &&
    s.start === 'passage' &&
    !s.shipment &&
    !s.inspectorLead &&
    s.millGuard?.action === 'watch' &&
    !s.sale &&
    s.loaded &&
    !s.loading &&
    s.inspection === 'waiting' &&
    !s.order &&
    s.convoy?.phase === 'waiting'
  );
}
export function canSplit(s: RouteOperation) {
  return (
    !s.split &&
    eligible(s) &&
    !s.result &&
    s.branch === 'yard' &&
    s.carrying &&
    s.cargo.x < -232 &&
    Math.abs(s.cargo.z - 16.4) < 1
  );
}
export function dispatchCase(s: RouteOperation, lane: Lane, withdraw: boolean) {
  if (!canSplit(s)) return;
  s.split = {
    lane,
    withdraw,
    rack: { x: s.cargo.x, z: s.cargo.z + 1.55 },
    distance: 0,
    lift: 0,
    phase: 'loading',
    seen: false,
    diverted: false,
  };
  s.message = 'Porter accepts. Keep the wagon still while he lifts the case.';
}
export function path(rack: Point, lane: Lane) {
  const x = lane === 'trees' ? -220.2 : -217.8;
  return [
    rack,
    { x: -222, z: 18.1 },
    { x, z: 21 },
    { x, z: 40 },
    { x: -215, z: 43 },
    { x: -142, z: 43 },
    unload,
  ];
}
// Cache the geometry outside the save. Only distance changes during travel.
const lanes = new WeakMap<Split, Point[]>();
export function handcart(b: Split) {
  let nodes = lanes.get(b);
  if (!nodes) {
    nodes = path(b.rack, b.lane);
    lanes.set(b, nodes);
  }
  let left = b.distance;
  for (let i = 1; i < nodes.length; i++) {
    const a = nodes[i - 1],
      c = nodes[i],
      d = dist(a, c);
    if (left <= d || i === nodes.length - 1) {
      const t = Math.max(0, Math.min(1, left / d));
      return {
        x: a.x + (c.x - a.x) * t,
        z: a.z + (c.z - a.z) * t,
        yaw: Math.atan2(c.x - a.x, c.z - a.z),
      };
    }
    left -= d;
  }
  throw Error('Empty handcart route');
}
export function recallCase(s: RouteOperation) {
  const b = s.split;
  if (!b) return;
  if (b.phase === 'loading') {
    delete s.split;
    s.message = 'Lift cancelled. Both cases stay on the wagon.';
  } else if (b.phase === 'moving') b.phase = 'retreat';
}
export function recoverCase(s: RouteOperation, p: Point) {
  const b = s.split;
  if (b?.phase === 'dropped' && dist(p, handcart(b)) < 4) {
    b.phase = 'moving';
    b.withdraw = false;
  }
}

export function advanceCase(s: RouteOperation, p: Point, dt: number) {
  const b = s.split,
    g = s.millGuard;
  if (!b || !g) return;
  if (b.phase === 'loading') {
    if (
      !s.carrying ||
      dist(s.cargo, { x: b.rack.x, z: b.rack.z - 1.55 }) > 0.4 ||
      dist(p, s.cargo) > 3.4
    )
      return recallCase(s);
    b.lift = Math.min(2.2, b.lift + dt);
    if (b.lift === 2.2) {
      b.phase = 'moving';
      s.message = 'One case away. Take the balance to the mill for 4 gold.';
    }
    return;
  }
  if (b.phase === 'taken') {
    b.confiscation = Math.min(1, (b.confiscation ?? 0) + dt / 0.82);
    return;
  }
  if (b.phase !== 'moving' && b.phase !== 'retreat') return;
  const cart = handcart(b);
  if (s.yardAlarm || (cart.z >= sightLine && cart.x > -219 && dist(g, cart) < 7)) b.seen = true;
  if (b.seen && cart.z < pursuitEnd && !b.diverted) {
    if (dist(p, g) < 3.45 && dist(p, cart) > 1) b.diverted = true;
    else if (b.withdraw && b.phase === 'moving') b.phase = 'retreat';
    if (!b.diverted) {
      approach(g, cart, pursuitSpeed * dt);
      if (dist(g, cart) < 1.15) {
        b.phase = 'taken';
        b.confiscation = 0;
        return;
      }
    }
  }
  if (b.diverted) approach(g, diversion, 3 * dt);
  if (b.phase === 'retreat') {
    b.distance = Math.max(0, b.distance - retreatSpeed * dt);
    if (!b.distance || (cart.z < 21 && dist(g, cart) > 6) || cart.z > pursuitEnd) b.phase = 'dropped';
    return;
  }
  b.distance += (b.lane === 'road' ? roadSpeed : 3.45) * dt;
  if (b.distance > 100 && dist(handcart(b), unload) < 0.001) b.phase = 'received';
}
export function assignDetail(b: Split, cover: 'fire' | 'gate', run?: RegisterRun) {
  if (b.phase !== 'received' || b.detail || (run && run.phase !== 'running')) return;
  b.detail = { ...post, cover, action: 'assigned' };
}
export function recallDetail(b: Split) {
  if (b.detail?.action === 'assigned') b.detail.action = 'return';
}

// The detail responds to the bell. A command alone never changes custody.
export function advanceDetail(b: Split | undefined, run: RegisterRun, dt: number) {
  const d = b?.detail;
  if (!d) return advanceRegister(run, dt);
  let message;
  while (dt > 0) {
    const t = Math.min(dt, 1 / 60);
    dt -= t;
    if (d.action === 'assigned' && run.phase !== 'running') d.action = 'return';
    if (d.action === 'assigned') {
      approach(d, { x: registerLane, z: d.cover === 'fire' ? 55 : 63 }, 3.6 * t);
      if (Math.hypot(d.x - registerLane, d.z - run.z) < 1.15) {
        d.action = 'escort';
        run.phase = 'returning';
        message = 'The lookout turned the runner. Meet them at the barrier.';
      }
    } else if (d.action === 'return') {
      approach(d, post, 3.6 * t);
      if (dist(d, post) < 0.001) d.action = 'spent';
    } else if (d.action === 'escort') {
      approach(d, { x: registerLane - 1, z: run.z }, 3.6 * t);
    }
    message = advanceRegister(run, t) ?? message;
  }
  return message;
}

// Each approach stays inside the convex hull of the guard's post and possible targets.
export function guardOnPursuit(s: RouteOperation, guard: Point) {
  const b = s.split;
  if (
    !b || !eligible(s) || b.seen !== true || b.lift !== 2.2 || !Number.isFinite(b.distance) ||
    !['moving', 'retreat', 'dropped', 'taken', 'received'].includes(b.phase) ||
    !(b.lane === 'road' || (b.lane === 'trees' && s.yardAlarm === true)) ||
    !b.rack || !Number.isFinite(b.rack.x) || !Number.isFinite(b.rack.z)
  ) return false;
  const [rack, bend, lane] = path(b.rack, b.lane);
  if (!s.yardAlarm && b.withdraw && b.phase !== 'taken') {
    // Automatic retreat starts within one 60 Hz step of crossing the sight line.
    // A diversion can only move the guard toward the decoy, even mid-retreat.
    const fromRail = (p: Point) => Math.hypot(Math.max(0, -217.4 - p.x, p.x + 216.1), p.z - 28);
    const latest = dist(rack, bend) + dist(bend, lane) + sightLine - lane.z + roadSpeed / 60;
    const pursuit = b.phase === 'retreat' || b.phase === 'dropped'
      ? (Math.max(0, latest - b.distance) / retreatSpeed) * pursuitSpeed
      : 0;
    if (fromRail(guard) > Math.max(pursuit, b.diverted ? fromRail(diversion) : 0) + 1e-9) return false;
  }
  const target = b.diverted === true ? diversion : { x: -216.1, z: 28 };
  const cross = (a: Point, b: Point, p: Point) =>
    (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
  const hull = [rack, bend];
  if (cross(bend, lane, target) > 0) hull.push(lane);
  hull.push(target, { x: lane.x, z: pursuitEnd });
  return hull.every((a, i) => cross(a, hull[(i + 1) % hull.length], guard) >= -1e-9);
}

export function validSplit(s: RouteOperation, run?: RegisterRun) {
  const b = s.split;
  if (b === undefined) return true;
  if (
    !b ||
    !eligible(s) ||
    !Number.isFinite(s.millGuard?.x) ||
    !Number.isFinite(s.millGuard?.z) ||
    !b.rack ||
    !Number.isFinite(b.rack.x) ||
    b.rack.x < -236 ||
    b.rack.x >= -232 ||
    !Number.isFinite(b.rack.z) ||
    Math.abs(b.rack.z - 17.95) >= 1 ||
    !['road', 'trees'].includes(b.lane) ||
    typeof b.withdraw !== 'boolean' ||
    typeof b.seen !== 'boolean' ||
    typeof b.diverted !== 'boolean' ||
    (b.diverted && !b.seen) ||
    !Number.isFinite(b.distance) ||
    b.distance < 0 ||
    !Number.isFinite(b.lift) ||
    b.lift < 0 ||
    !['loading', 'moving', 'retreat', 'dropped', 'taken', 'received'].includes(b.phase)
  )
    return false;
  if (b.phase === 'loading') {
    return (
      b.distance === 0 &&
      b.lift < 2.2 &&
      !b.detail &&
      !b.seen &&
      s.carrying &&
      !s.result &&
      dist(s.cargo, { x: b.rack.x, z: b.rack.z - 1.55 }) <= 0.4
    );
  }
  const nodes = path(b.rack, b.lane);
  const length = nodes.slice(1).reduce((n, c, i) => n + dist(nodes[i], c), 0);
  if (
    b.phase === 'taken'
      ? !(typeof b.confiscation === 'number' && b.confiscation >= 0 && b.confiscation <= 1)
      : b.confiscation !== undefined
  )
    return false;
  if (
    b.lift !== 2.2 ||
    b.distance > length + 0.1 ||
    (b.phase === 'received') !== dist(handcart(b), unload) < 0.001 ||
    (b.phase === 'taken' && (!b.seen || b.diverted || dist(handcart(b), s.millGuard!) > 1.16))
  )
    return false;
  const d = b.detail;
  if (d === undefined) return true;
  return (
    !!d &&
    b.phase === 'received' &&
    ['fire', 'gate'].includes(d.cover) &&
    ['assigned', 'return', 'escort', 'spent'].includes(d.action) &&
    Number.isFinite(d.x) &&
    Number.isFinite(d.z) &&
    d.x >= post.x &&
    d.x <= registerLane &&
    d.z >= post.z &&
    d.z <= 70 &&
    (run
      ? d.action !== 'escort' ||
        (['returning', 'secured', 'posted'].includes(run.phase) && Math.abs(d.z - run.z) < 1.5)
      : dist(d, post) === 0 && d.action !== 'escort')
  );
}
