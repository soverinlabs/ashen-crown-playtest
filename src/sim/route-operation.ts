import type { Household } from './household';
import {
  caseWitness,
  payrollOutcome,
  shipmentFork,
  offCenterAtGate,
  warehouseApproach,
  warehouseGate,
  warehouseLoad,
  yardTurn,
  type OpeningEntry,
  type Payroll,
  type Point,
} from './payroll';
import {
  convoyActions,
  besideMillRail,
  transferSeconds,
  exposedWheel,
  shieldsPack,
  reachSeconds,
  unloadCart,
  unloadSeconds,
  yieldDriver,
  screenOrders,
  canScreen,
  canProtect,
  advanceScreen,
  type Convoy,
  exchangePost,
  forkTurn,
  advanceRunner,
  inEarshot,
  pledge,
  sabinaPost,
  sabinaReply,
  shipmentActions,
  type Shipment,
} from './shipment';

export { armyBuyer, exchangePost } from './shipment';
export const watchFork = shipmentFork;
export const merchantHandoff = { x: -220, z: 50 };
export const cartStart = { x: -233.5, z: warehouseApproach.z };
export const driverPost = { x: cartStart.x - 1.18, z: cartStart.z };
const roadTurn = { x: warehouseGate.x, z: 0 };
export const millPost = { x: -218.6, z: 31 };
export const eastBend = { x: -210, z: -3.7 };
const sentryPost = { x: -205, z: -5.3 };
const sentryVerge = { x: -204, z: -6.7 };
const checkpoint = { x: -209.5, z: -4.908 };
const escape = { x: -201, z: -5.6 };
const inspectorAlley = { x: -203.45, z: -7 };
export { transferSeconds };

type Branch = 'yard' | 'road' | 'mill';
export type RouteOperation = {
  evidence?: Payroll['evidence'];
  entry?: OpeningEntry;
  yardAlarm?: boolean;
  millGuard?: Point & {
    action: 'watch' | 'close' | 'yield' | 'seized' | 'buyback';
    cageAlert?: true;
    filed?: true;
  };
  brothersSeparated?: boolean;
  start: 'verified' | 'passage' | 'intercept';
  shipment?: Shipment;
  convoy?: Convoy;
  cargo: Point;
  inspector: Point;
  inspectorLead?: 'pursuit' | 'pledged' | 'turned';
  sale?: 'chase' | 'return' | 'abandoned' | 'exchange' | 'witnessed' | 'sold';
  inspection: 'waiting' | 'closing' | 'diverted' | 'cleared' | 'seized' | 'returned';
  inspectionTime: number;
  heading: number;
  towSpeed: number;
  loaded: boolean;
  loading: number;
  carrying: boolean;
  branch: Branch;
  progress: number;
  rookAvailable: boolean;
  tomasAvailable: boolean;
  witness?: 'Tomas' | 'Marcus’s witness';
  order: 'rook' | 'tomas' | 'forgery' | null;
  gold: number;
  result: 'watch' | 'merchant' | 'army' | null;
  pass: 'escort' | 'river' | 'army' | null;
  message: string;
  remainder: number;
};
type Offer = { key: string; label: string; target: Point; detail?: string };
type Choice = Offer & { accept: () => void };

export function newRoute(payroll: Payroll, day?: Household['day']): RouteOperation {
  const start = payrollOutcome(payroll);
  if (!start) throw new Error('Resolve the weapons docket before moving the shipment.');
  const fork = start === 'intercept';
  const separated = !payroll.entry && payroll.freed && payroll.booked;
  // Intake recognizes the confiscated case when Veyra checks its docket.
  // A witness who gets away with the original leaves no report here.
  const filed =
    !payroll.entry &&
    payroll.caseFiled &&
    payroll.freed &&
    start === 'verified' &&
    payroll.caseOwner === 'player';
  const reported = filed || (separated && start === 'verified' && payroll.caseOwner === 'player');
  const witness = start === 'verified' ? caseWitness(payroll) : undefined;
  // A guard recognizes Veyra if she speaks to Marcus after drawing attention.
  const cageAlert =
    (payroll.entry === 'trade' || payroll.entry === 'expose') &&
    day?.leadSource === 'marcus' &&
    day.resolved !== undefined &&
    (day.decoyAt !== undefined ||
      (day.blockedAt !== undefined &&
        day.clearedAt !== undefined &&
        day.clearedAt >= day.resolved));
  return {
    entry: payroll.entry,
    ...(separated && { brothersSeparated: true }),
    ...(payroll.yardAlarm && { yardAlarm: true }),
    ...((payroll.yardAlarm || cageAlert || reported) && {
      millGuard: {
        x: -216.1,
        z: 28,
        action: 'watch' as const,
        ...(cageAlert && { cageAlert: true as const }),
        ...(filed && { filed: true as const }),
      },
    }),
    ...(payroll.evidence && { evidence: payroll.evidence }),
    start,
    ...(fork && { shipment: pledge('guard') }),
    cargo: { ...(fork ? watchFork : cartStart) },
    inspector: { ...(fork ? sentryVerge : sentryPost) },
    inspection: 'waiting',
    inspectionTime: 0,
    heading: fork ? -Math.PI / 4 : Math.PI / 2,
    towSpeed: 0,
    loaded: fork,
    loading: 0,
    carrying: false,
    branch: fork ? 'road' : 'yard',
    progress: fork ? nearest(watchFork).progress : yardTurn.x - cartStart.x,
    rookAvailable: payroll.ally && !payroll.favor,
    tomasAvailable: witness === 'Tomas',
    witness,
    order: null,
    gold: payroll.gold,
    result: null,
    pass: null,
    message: fork
      ? 'Sabina wants the marked load at the mill. Guard it for family passage, or sell it here.'
      : payroll.entry
        ? payroll.message
        : start === 'verified'
          ? payroll.message + ' The Watch can seize these weapons.'
          : 'Marcus has safe passage. The merchants will take the sealed cart at the mill.',
    remainder: 0,
  };
}

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);
const step = 1 / 60;
export const loadSeconds = 0.85;

export function transferring(s: RouteOperation) {
  if (s.millGuard?.action === 'buyback') return true;
  return (
    (s.inspection === 'seized' || s.inspection === 'returned') &&
    s.inspectionTime < transferSeconds - 1e-9
  );
}

function inspect(s: RouteOperation, state: RouteOperation['inspection'], message: string) {
  s.inspection = state;
  s.inspectionTime = 0;
  s.message = message;
}

function canLure(s: RouteOperation) {
  return s.inspection === 'closing' && s.branch === 'road' && distance(s.cargo, checkpoint) >= 5;
}

// Either alarm sends one guard to the mill road. The road patrol and
// mill detail contest one pack. Resolving the patrol ends the search.
function millPatrol(s: RouteOperation) {
  const g = s.millGuard;
  if (!g) return;
  if (g.action === 'buyback') {
    // Leave the case in the guard's hands until he reaches the side rail.
    if (s.inspection === 'seized') {
      g.x = Math.max(-217.4, g.x - 1.45 * step);
      if (g.x === -217.4) inspect(s, 'returned', 'He puts the case back on the cart.');
    } else {
      s.inspectionTime = Math.min(transferSeconds, s.inspectionTime + step);
      if (s.inspectionTime >= transferSeconds) g.action = 'yield';
    }
    return;
  }
  if (g.action === 'seized') {
    s.inspectionTime = Math.min(4, s.inspectionTime + step);
    if (!transferring(s)) g.x = Math.min(-216.1, g.x + 1.45 * step);
    return;
  }
  const approach =
    s.branch === 'mill' &&
    s.cargo.z >= 19 &&
    s.cargo.z <= 28.1 &&
    (s.inspection === 'waiting' || s.inspection === 'closing');
  if (!approach || g.action === 'yield') {
    if (g.action === 'close') g.action = 'watch';
    g.x = Math.min(-216.1, g.x + 1.45 * step);
    return;
  }
  if (g.action === 'watch') {
    g.action = 'close';
    s.message = g.cageAlert
      ? 'The cage escort warned the mill. Cut between the redcoat and the cart or lose the ammunition.'
      : (s.brothersSeparated || g.filed) && !s.yardAlarm
        ? 'The clerk warned the mill. Shield the wheel or lose the ammunition.'
        : 'The yard raised the alarm. Cut between the redcoat and the cart or lose the ammunition.';
  }
  g.x = Math.max(-217.4, g.x - 1.7 * step);
  if (Math.abs(s.cargo.z - g.z) > 0.08 || distance(s.cargo, g) > 1.23) return;
  g.action = 'seized';
  s.towSpeed = 0;
  inspect(
    s,
    'seized',
    s.shipment?.deal === 'guard'
      ? 'He takes the ammunition. Half pay. Sabina will refuse the family berth.'
      : s.shipment?.deal === 'verify'
        ? 'He takes the ammunition. Half pay. Sabina must still honor your docket.'
        : 'He takes the ammunition. Deliver the short load or divert it at the yard.',
  );
}

// Buying back a confiscated case needs the original rail alongside the guard.
function besideMillGuard(s: RouteOperation, p: Point) {
  const guard = s.millGuard;
  return guard?.action === 'seized' && besideMillRail(s) && distance(p, guard) <= 4.8;
}

function canShield(s: RouteOperation, p: Point) {
  const g = s.millGuard;
  return (
    g?.action === 'close' &&
    s.carrying &&
    p.z > s.cargo.z &&
    p.x > -218.2 &&
    p.x < g.x + 0.4 &&
    distance(p, g) <= 2.8
  );
}

function patrol(s: RouteOperation, p: Point) {
  const mill = s.millGuard;
  if (mill?.action === 'buyback') return millPatrol(s);
  millPatrol(s);
  if (mill?.action === 'seized') return;
  if (s.shipment?.screen?.action === 'hold' || s.shipment?.screen?.action === 'held') return;
  if (s.inspection === 'waiting') {
    if (
      s.branch !== 'road' ||
      s.cargo.z > warehouseGate.z ||
      ((s.start === 'intercept' || s.convoy?.phase === 'stopped') && s.cargo.x > -197)
    )
      return;
    inspect(
      s,
      'closing',
      s.yardAlarm
        ? 'Broken seal. Papers won’t clear the cart. Distract the inspector or double back to the mill.'
        : 'The inspector wants your ammunition. Unhitch and lure him east, or turn back to the mill.',
    );
  }
  s.inspectionTime = Math.min(4, s.inspectionTime + step);
  if (transferring(s)) return;
  if (s.sale) return salePatrol(s, p);
  const guard = s.inspector;
  if (canLure(s) && !s.carrying && p.x > guard.x + 1 && distance(guard, p) < 4) {
    if (canDeal(s)) s.inspectorLead = 'pursuit';
    inspect(
      s,
      'diverted',
      s.inspectorLead
        ? 'He knows the prison guard. Meet him by the east verge or return to the cart.'
        : 'He followed you away from the load. Return to the cart and ride through.',
    );
  }
  const target =
    s.inspection === 'seized' && distance(s.cargo, checkpoint) < 2.5
      ? { x: s.cargo.x, z: s.cargo.z - 1.2 }
      : s.shipment?.screen?.action === 'safe' && guard.x < -206.8
        ? { x: -206.8, z: -3.75 }
        : s.inspection === 'diverted'
          ? s.shipment?.status === 'running' ||
            ((s.inspectorLead === 'pledged' || s.inspectorLead === 'turned') &&
              s.inspectionTime > 0.35)
            ? inspectorAlley
            : escape
          : s.inspection === 'closing' || s.inspection === 'seized'
            ? checkpoint
            : s.shipment
              ? sentryVerge
              : sentryPost;
  const d = distance(guard, target);
  const rate = Math.min(1, ((s.inspection === 'diverted' ? 2.75 : 2.05) * step) / (d || 1));
  guard.x += (target.x - guard.x) * rate;
  guard.z += (target.z - guard.z) * rate;
  if (
    s.inspection === 'closing' &&
    Math.abs(s.cargo.x - guard.x) < 0.08 &&
    distance(s.cargo, guard) <= 1.23
  ) {
    s.towSpeed = 0;
    inspect(s, 'seized', 'He took your ammunition. Recover it here or deliver a short load.');
  }
}

// The three paths share a junction. Distance along each path starts there,
// so crossing lanes always takes the cart through the turn, even in reverse.
function lane(...points: Point[]) {
  let offset = 0;
  return points.slice(1).map((b, i) => {
    const a = points[i];
    const length = distance(a, b);
    const edge = { a, b, offset, length, dx: (b.x - a.x) / length, dz: (b.z - a.z) / length };
    offset += length;
    return edge;
  });
}
export const paths = {
  yard: lane(yardTurn, cartStart),
  road: lane(yardTurn, warehouseGate, roadTurn, eastBend, forkTurn, watchFork),
  mill: lane(yardTurn, { x: -221, z: 19 }, { x: -218.6, z: 22 }, millPost, merchantHandoff),
};
const sidestreet = { x: -191, z: -4.55 };
const clearOfCart = { x: -208, z: -4.925 };
export const saleDuration = 0.85;
function salePatrol(s: RouteOperation, p: Point) {
  const guard = s.inspector;
  if (s.sale === 'exchange') {
    if (s.inspectionTime < transferSeconds + saleDuration) return;
    if (
      !s.carrying &&
      !s.result &&
      (!s.shipment || s.shipment.owner === 'sabina') &&
      distance(p, guard) <= 4.5
    ) {
      s.sale = 'witnessed';
      s.message = 'You saw him sell the ammunition. Confront him here for help at the quay.';
    } else {
      s.sale = 'sold';
      if (!s.result && (!s.shipment || s.shipment.owner === 'sabina'))
        s.message = 'The buyer has the ammunition. Deliver the short load.';
    }
    return;
  }
  if (s.sale !== 'return' && s.sale !== 'chase' && s.sale !== 'abandoned') return;
  const giveBack = s.sale === 'return';
  const target = giveBack
    ? guard.x > clearOfCart.x
      ? clearOfCart
      : { x: s.cargo.x, z: s.cargo.z - 1.2 }
    : guard.x < clearOfCart.x
      ? clearOfCart
      : guard.x < sidestreet.x
        ? sidestreet
        : exchangePost;
  const d = distance(guard, target);
  const rate = Math.min(1, (2.6 * step) / (d || 1));
  guard.x += (target.x - guard.x) * rate;
  guard.z += (target.z - guard.z) * rate;
  if (rate < 1) return;
  if (target === exchangePost) {
    s.sale = 'exchange';
    s.inspectionTime = transferSeconds;
  } else if (giveBack && target !== clearOfCart) {
    delete s.sale;
    inspect(s, 'returned', 'Ammunition back on the cart. Take the reins.');
  }
}
function interceptSale(s: RouteOperation, p: Point) {
  return (
    s.sale === 'chase' &&
    s.inspector.x >= -205 &&
    s.inspector.x < -193 &&
    p.x > s.inspector.x &&
    distance(p, s.inspector) <= 2.1
  );
}
const branches = Object.keys(paths) as Branch[];
function nearest(p: Point) {
  let branch: Branch = 'yard',
    progress = 0,
    best = Infinity;
  for (const name of branches)
    for (const e of paths[name]) {
      const x = p.x - e.a.x,
        z = p.z - e.a.z;
      const t = Math.max(0, Math.min(e.length, x * e.dx + z * e.dz));
      const d = Math.hypot(x - t * e.dx, z - t * e.dz);
      if (d < best) {
        best = d;
        branch = name;
        progress = e.offset + t;
      }
    }
  return { branch, progress };
}

function release(s: RouteOperation, message: string) {
  s.carrying = false;
  s.towSpeed = 0;
  s.message = message;
}

type CartClearance = (x: number, z: number, yaw: number) => boolean;

// The driver can take unattended freight only after Veyra has seen the offer
// and left the loading yard. Scouting, luring a sentry and standing still are safe.
function leaveYard(s: RouteOperation, p: Point) {
  if (s.entry === 'barricade' || s.start === 'intercept' || s.result) return;
  if (!s.convoy && !s.loaded && distance(p, warehouseLoad) <= 2.5) {
    s.convoy = { phase: 'waiting', driver: { ...driverPost } };
    s.message = 'The army driver is waiting. Leave the yard without the load and he takes it.';
  }
  if (
    s.convoy?.phase !== 'waiting' ||
    s.carrying ||
    s.branch !== 'yard' ||
    (s.loaded && !s.shipment) ||
    s.inspection !== 'waiting' ||
    p.x < yardTurn.x - 1 ||
    distance(p, s.cargo) < 7
  )
    return;
  s.convoy.phase = 'hauling';
  if (!s.loaded) {
    s.loaded = true;
    s.loading = loadSeconds;
  }
  s.message = 'The army driver is taking the load to the fork. Get ahead to stop him.';
}

function escapeCart(s: RouteOperation, p: Point, clear?: CartClearance) {
  if (s.shipment?.screen?.action === 'hold' && s.cargo.x >= -212.35) {
    s.towSpeed = 0;
    return;
  }
  const c = s.convoy!;
  const last = paths.road[paths.road.length - 1];
  const end = last.offset + last.length;
  const at = s.branch === 'road' ? s.progress : -s.progress;
  const ahead = (pos: number) => {
    if (pos < 0) return { x: yardTurn.x + pos, z: yardTurn.z };
    const e = paths.road.find((e) => pos <= e.offset + e.length) ?? last;
    return { x: e.a.x + e.dx * (pos - e.offset), z: e.a.z + e.dz * (pos - e.offset) };
  };
  const lead = ahead(at + 1.6);
  const target = Math.atan2(lead.x - s.cargo.x, lead.z - s.cargo.z);
  const delta = target - s.heading;
  const heading =
    s.heading + Math.max(-0.038, Math.min(0.038, Math.atan2(Math.sin(delta), Math.cos(delta))));
  const rear = {
    x: s.cargo.x - 1.18 * Math.sin(s.heading),
    z: s.cargo.z - 1.18 * Math.cos(s.heading),
  };
  const gap = distance(rear, c.driver);
  if (gap > 0.001) {
    const stride = Math.min(1, (step * 1.9) / gap);
    c.driver.x += (rear.x - c.driver.x) * stride;
    c.driver.z += (rear.z - c.driver.z) * stride;
    return;
  }
  const dx = p.x - s.cargo.x,
    dz = p.z - s.cargo.z;
  const forward = dx * Math.sin(heading) + dz * Math.cos(heading);
  if (
    forward > 0 &&
    forward < 2.65 &&
    Math.abs(dx * Math.cos(heading) - dz * Math.sin(heading)) < 1.3
  ) {
    s.towSpeed = 0;
    return;
  }
  const speed = Math.min(s.towSpeed + step * 2.5, 1.58, Math.sqrt((end - at) * 5));
  const next = Math.min(end, at + speed * step);
  const q = ahead(next);
  if (clear && !clear(q.x, q.z, heading)) {
    s.towSpeed = 0;
    return;
  }
  s.branch = next < 0 ? 'yard' : 'road';
  s.progress = Math.abs(next);
  s.heading = heading;
  s.towSpeed = speed;
  Object.assign(s.cargo, q);
  c.driver.x = q.x - 1.18 * Math.sin(heading);
  c.driver.z = q.z - 1.18 * Math.cos(heading);
  if (next === end) {
    c.phase = 'unloading';
    c.unload = 0;
    s.towSpeed = 0;
    s.message = 'He’s going for the ammunition on the wheel. Cut him off!';
  }
}

function tow(
  s: RouteOperation,
  p: Point,
  rider: ReturnType<typeof nearest>,
  clear?: CartClearance,
) {
  const along =
    rider.branch === s.branch ? rider.progress - s.progress : -rider.progress - s.progress;
  const separation = distance(s.cargo, p);
  // The traces pull at 2.8 m. The breeching takes up the slack when the
  // rider backs between the shafts, not when circling across the hitch.
  const alignment =
    (p.x - s.cargo.x) * Math.sin(s.heading) + (p.z - s.cargo.z) * Math.cos(s.heading);
  const pull = Math.max(0, Math.min(Math.abs(along), separation) - 2.8);
  // The road and mill lanes meet end to end. A backing horse can straddle that join.
  const straight = s.branch !== 'yard' && rider.branch !== 'yard';
  const push =
    (rider.branch === s.branch || straight) && alignment > 0.85 * separation
      ? Math.max(0, 2.63 - separation)
      : 0;
  const error = Math.sign(along) * (pull - push);
  if (Math.abs(error) < 1e-8) {
    s.towSpeed = 0;
    return;
  }
  // Limit acceleration at take-up, then brake over the remaining distance.
  // Speed is signed in lane coordinates, including through a junction.
  // Soften the last few centimetres. Repeatedly hitting full extension and
  // resetting speed causes a visible stutter at the mare’s walking pace.
  const gap = Math.abs(error);
  const target =
    Math.sign(error) * Math.min(push ? 3 : 7, Math.sqrt(2 * 40 * gap), 20 * gap + 0.15);
  const speed = s.towSpeed + Math.max(-32 * step, Math.min(32 * step, target - s.towSpeed));
  const travel =
    Math.sign(error) * Math.min(Math.abs(error), Math.max(0, Math.sign(error) * speed * step));
  if (!travel) {
    s.towSpeed = speed;
    return;
  }
  let progress = s.progress + travel;
  let branch = s.branch;
  let velocity = Math.abs(error - travel) < 1e-8 ? 0 : speed;
  if (progress < 0) {
    if (branch === rider.branch && !(straight && push)) {
      progress = 0;
      velocity = 0;
    } else {
      branch = branch !== rider.branch ? rider.branch : branch === 'road' ? 'mill' : 'road';
      progress = -progress;
      velocity = -velocity;
    }
  }
  const route = paths[branch];
  const last = route[route.length - 1];
  if (progress > last.offset + last.length) {
    progress = last.offset + last.length;
    velocity = 0;
  }
  const edge = route.find((e) => progress <= e.offset + e.length)!;
  const x = edge.a.x + edge.dx * (progress - edge.offset);
  const z = edge.a.z + edge.dz * (progress - edge.offset);
  const angle = Math.atan2(p.x - x, p.z - z) - s.heading;
  const yaw =
    s.heading + Math.max(-0.1, Math.min(0.1, Math.atan2(Math.sin(angle), Math.cos(angle))));
  if (clear && !clear(x, z, yaw)) {
    s.towSpeed = 0;
    return;
  }
  s.towSpeed = velocity;
  s.progress = progress;
  s.branch = branch;
  s.heading = yaw;
  s.cargo.x = x;
  s.cargo.z = z;
}

export const watchAuthorized = (s: RouteOperation) =>
  s.entry === 'watch' || s.start === 'verified' || s.order === 'rook' || s.order === 'forgery';
function canDeal(s: RouteOperation) {
  return s.gold >= 4 || s.entry !== 'barricade' || millPays(s);
}
function millPays(s: RouteOperation) {
  return (
    s.entry === 'mill' ||
    s.start === 'passage' ||
    s.shipment?.deal === 'verify' ||
    s.order === 'tomas' ||
    s.order === 'forgery'
  );
}
function arrived(s: RouteOperation, p: Point, q: Point) {
  return distance(s.cargo, q) <= 4.5 && distance(p, q) <= 3.5;
}
function credentials(s: RouteOperation) {
  // Neighbors distract him in person. A broken seal defeats paperwork at
  // the inspection, without voiding the Watch's authority at the fork.
  if (s.entry === 'barricade') return 'Have the neighbors draw him away';
  if (s.yardAlarm) return;
  if (s.order === 'rook' || s.order === 'forgery') return 'Show the seizure order';
  if (s.entry === 'escort') return 'Call in the army clerk’s favor';
  if (s.entry === 'watch') return 'Show the Watch supply permit';
  // Grain kept by the mill pays for the ferry. A docket proves whose
  // weapons these are, but the Watch did not supply an escort on this road.
  if (s.entry === 'mill') return;
  if (s.witness) return 'Show the signed pass';
  if (s.start === 'verified') return 'Challenge the seizure with the docket';
}
function atInspection(s: RouteOperation, p: Point) {
  return (
    s.inspection === 'closing' &&
    s.branch === 'road' &&
    distance(p, checkpoint) < 8 &&
    distance(s.cargo, checkpoint) < 11
  );
}
export function canRecover(s: RouteOperation, p: Point) {
  return (
    s.millGuard?.action !== 'seized' &&
    !s.sale &&
    s.inspection === 'seized' &&
    distance(s.cargo, s.inspector) <= 1.23 &&
    Math.abs(s.cargo.x - s.inspector.x) <= 0.15 &&
    distance(p, s.cargo) <= 5.5
  );
}
function choices(s: RouteOperation, p: Point, mounted: boolean): Choice[] {
  if (s.result || s.loading > 0 || transferring(s)) return [];
  const orders: Choice[] = screenOrders(s, p);
  const crew = s.shipment?.screen;
  if (crew?.action === 'hold') {
    if (s.carrying)
      orders.push({
        key: 'KeyQ',
        label: 'Unhitch · recall the oarsman',
        target: s.cargo,
        accept() {
          crew.action = 'recall';
          release(s, 'He falls back. The inspector can take your ammunition.');
        },
      });
    return orders;
  }
  return [...orders, ...deliveryChoices(s, p, mounted)];
}
function deliveryChoices(s: RouteOperation, p: Point, mounted: boolean): Choice[] {
  if (s.convoy?.phase === 'hauling' || s.convoy?.phase === 'unloading') return convoyActions(s, p);
  if (s.shipment && s.shipment.owner !== 'sabina') return shipmentActions(s, p);
  const offers: Choice[] = [];
  function add(key: string, label: string, target: Point, accept: () => void) {
    offers.push({ key, label, target, accept });
  }
  // The rider handles R. Only replace hitching, never testimony or a settlement on foot.
  function hitch(label: string, target: Point, accept: () => void) {
    if (mounted) add('KeyE', label, target, accept);
    else add('KeyR', 'Call or mount your horse to lead the cart', target, () => {});
  }
  if (!s.loaded) {
    if (p.z >= 14.6 && distance(p, warehouseLoad) <= 2.5) {
      function load() {
        s.loaded = true;
        s.carrying = mounted;
        s.loading = loadSeconds;
      }
      hitch('Load the weapons · hitch the cart', warehouseLoad, () => {
        load();
        s.message =
          s.entry === 'barricade'
            ? watchAuthorized(s)
              ? 'The barricade blocks the army. Arm the Watch or divert to the mill.'
              : s.gold >= 4
                ? 'The barricade blocks the army. Forge Watch orders for 4 gold or ride to the mill.'
                : 'The army is blocked. No Watch orders. Ride to the mill for 8 gold.'
            : s.entry === 'watch'
              ? 'The Watch accepts your cart at the fork. The army offers 8 gold instead.'
              : s.entry === 'mill'
                ? 'The mill pays 8 gold and ferries families free. No Watch permit on the army road.'
                : s.entry === 'escort'
                  ? 'Sell to the army at the fork for 8 gold and help from its clerk.'
                  : s.witness
                    ? `Arm the Watch at the fork. ${s.witness} can clear families while the escort holds the port.`
                    : watchAuthorized(s)
                      ? 'The army pays 8 gold. The Watch offers an escort. The mill offers a river seal.'
                      : 'Army pays 8. Mill pays 8 and a seal. ' +
                        (s.rookAvailable
                          ? 'Use Rook’s order for the Watch escort.'
                          : s.gold >= 4
                            ? 'Forge Watch orders for 4 gold at the striped post.'
                            : 'The Watch needs a seizure order.');
      });
      if (s.start === 'verified')
        add('KeyG', 'Pledge the docket to Sabina’s crew · load for the mill', warehouseLoad, () => {
          load();
          s.shipment = pledge('verify');
          s.message =
            'Your docket guarantees the family berth at the mill, even if the inspector takes ammunition.';
        });
      else
        add(
          'KeyF',
          mounted
            ? 'Guard Sabina’s load · hitch for the mill'
            : 'Guard Sabina’s shipment to the mill',
          warehouseLoad,
          () => {
            load();
            s.shipment = pledge('guard');
            s.message =
              'Guard the ammunition. Sabina gives families passage for a full load at the mill.';
          },
        );
    }
    return offers;
  }
  if (!s.carrying) {
    if (interceptSale(s, p))
      add('KeyG', 'Cut him off · force the pack back to the cart', s.inspector, () => {
        s.sale = 'return';
        s.message = 'He’s taking it back. Let him reach the cart before towing.';
      });
    if (s.sale === 'witnessed' && distance(p, s.inspector) <= 2)
      add('KeyG', 'Keep his sale quiet for help at the quay', s.inspector, () => {
        s.sale = 'sold';
        s.inspectorLead = 'turned';
        s.message = 'He’ll turn the jailer if you hold the quay. Return for the short load.';
      });
    if (
      s.inspectorLead === 'pursuit' &&
      s.inspection === 'diverted' &&
      canDeal(s) &&
      distance(s.inspector, escape) < 0.05 &&
      distance(s.inspector, p) <= 1.6
    )
      add(
        'KeyG',
        s.gold >= 4 ? 'Turn the inspector · 4 gold' : 'Pledge 4 gold from the sale',
        s.inspector,
        () => {
          if (s.gold < 4) {
            s.inspectorLead = 'pledged';
            s.inspectionTime = 0;
            s.message = 'He wants 4 gold from the buyer. Deliver for pay or lose his help.';
            return;
          }
          s.gold -= 4;
          s.inspectorLead = 'turned';
          s.inspectionTime = 0;
          s.message = 'He will turn the jailer. Draw the army to the signal, then take the quay.';
        },
      );
    if (distance(p, s.cargo) <= 3.6)
      hitch('Take the reins', s.cargo, () => {
        if (s.sale === 'return' || s.sale === 'chase') s.sale = 'abandoned';
        if (s.sale === 'witnessed') s.sale = 'sold';
        if (s.inspectorLead === 'pursuit') delete s.inspectorLead;
        s.carrying = true;
        if (s.sale) {
          s.message =
            s.inspectorLead === 'turned'
              ? 'He owes you help at the quay. Deliver the short load.'
              : 'You left the inspector with the pack. Deliver the short load.';
          return;
        }
        s.message =
          s.inspectorLead === 'turned'
            ? 'The inspector will meet you at the quay. Finish the delivery.'
            : s.inspectorLead === 'pledged'
              ? millPays(s)
                ? 'Sell the weapons for gold to pay the inspector.'
                : 'Sell to the army to pay the inspector.'
              : s.start === 'intercept'
                ? 'Take the full load west to the mill for passage. Selling here risks a witness.'
                : 'The load is yours again. Change roads at the yard.';
      });
    return offers;
  }
  const mill = s.millGuard;
  if (mill?.action === 'seized' && s.gold >= 4 && besideMillGuard(s, p)) {
    add('KeyG', 'Buy the ammunition back · 4 gold', mill, () => {
      s.gold -= 4;
      mill.action = 'buyback';
      s.towSpeed = 0;
      s.message = 'The redcoat brings the case back to the wheel.';
    });
  }
  if (mill?.action === 'close') {
    if (canShield(s, p))
      add('KeyG', 'Drive him off the wheel', mill, () => {
        mill.action = 'yield';
        s.message = 'He yields the road. The full load is yours.';
      });
    if (s.rookAvailable && !s.order)
      add('Digit3', 'Rook · stand down the mill guard', mill, () => {
        s.rookAvailable = false;
        s.order = 'rook';
        mill.action = 'yield';
        s.message = 'He obeys Rook. No reserve at the harbor.';
      });
  }
  if (atInspection(s, p)) {
    const papers = credentials(s);
    if (papers)
      add('KeyF', papers, s.inspector, () => {
        if (s.entry === 'barricade')
          inspect(s, 'diverted', 'Your neighbors drew the inspector off the road.');
        else inspect(s, 'cleared', 'The inspector steps aside. The ammunition stays with you.');
      });
    if (!papers && s.rookAvailable && !s.order)
      add('Digit3', 'Rook · draw off the inspector', s.inspector, () => {
        s.rookAvailable = false;
        s.order = 'rook';
        inspect(
          s,
          'diverted',
          'Rook takes command of the inspection. He cannot reinforce the harbor.',
        );
      });
  }
  if (canRecover(s, p)) {
    if (s.gold >= 4)
      add('KeyG', 'Buy back ammunition · 4 gold', s.inspector, () => {
        s.gold -= 4;
        inspect(s, 'returned', 'The inspector returns the ammunition for 4 gold.');
      });
    if (s.witness)
      add('KeyF', 'Recover ammunition · surrender gate pass', s.inspector, () => {
        if (s.witness === 'Tomas') s.tomasAvailable = false;
        s.witness = undefined;
        inspect(s, 'returned', 'He returns the ammunition and tears up the signed pass.');
      });
  }
  const short = s.inspection === 'seized';
  const price = short ? 4 : 8;
  function finish(result: NonNullable<RouteOperation['result']>, reward: number, message: string) {
    if (s.inspectorLead === 'pledged') {
      if (reward >= 4) {
        s.inspectorLead = 'turned';
        reward -= 4;
        message =
          result === 'army'
            ? 'Army pass secured. The inspector takes 4 gold. You keep 4.'
            : 'River seal secured. The inspector takes 4 gold. You keep 4.';
      } else {
        delete s.inspectorLead;
        message += ' No sale. The inspector stays loyal.';
      }
    }
    s.gold += reward;
    if (s.shipment) {
      const deal = s.shipment;
      deal.owner = result;
      if (deal.screen?.action === 'held') {
        deal.status = result === 'merchant' ? 'delivered' : 'lost';
        message += ' Sabina has no oarsman to take the families.';
      } else if (result !== 'merchant') {
        deal.status = 'running';
        release(
          s,
          'The runner saw you divert Sabina’s cart. Ride west and stop him before he reports.',
        );
        return;
      } else {
        deal.status = 'delivered';
        deal.berth = !short || deal.deal === 'verify';
        message += deal.berth
          ? ' Sabina reserves a berth for the families.'
          : ' Missing ammunition. Sabina refuses the family berth.';
      }
    }
    s.result = result;
    s.pass = result === 'watch' ? 'escort' : result === 'merchant' ? 'river' : 'army';
    release(s, message);
  }
  if (arrived(s, p, watchFork)) {
    if (s.entry !== 'barricade')
      add('KeyE', `Supply the army · ${price} gold and a pass`, watchFork, () =>
        finish(
          'army',
          price,
          short
            ? 'Half pay for missing ammunition. The army pays 4 gold and stamps your pass.'
            : s.entry === 'escort'
              ? 'The army pays 8 gold. Keep the bell quiet to use the clerk’s favor.'
              : 'The army pays 8 gold and stamps your road pass.',
        ),
      );
    if (watchAuthorized(s))
      add(
        'KeyF',
        short ? 'Arm the Watch · gate escort only' : 'Arm the Watch · take an escort',
        watchFork,
        () =>
          finish(
            'watch',
            0,
            short
              ? 'The Watch lacks ammunition for the harbor. The escort must stay at the gate.'
              : s.witness
                ? `${s.witness} will bring the pass to the gate. Send the escort to the harbor.`
                : 'The Watch takes the weapons and offers an escort. The army goes short.',
          ),
      );
  } else if (arrived(s, p, merchantHandoff)) {
    const pay = millPays(s) ? price : 0;
    add(
      'KeyE',
      pay ? `Trade for a river seal and ${pay} gold` : 'Trade for a river seal',
      merchantHandoff,
      () =>
        finish(
          'merchant',
          pay,
          'The crew hides the weapons. Your seal opens the river.' +
            (pay ? ` You pocket ${pay} gold.` : ''),
        ),
    );
  }
  const needsOrder = s.start === 'passage' ? !watchAuthorized(s) : !millPays(s);
  const post = s.start === 'passage' ? eastBend : millPost;
  if (
    needsOrder &&
    !(s.millGuard?.action === 'seized' && s.start !== 'passage' && !s.inspectorLead) &&
    !s.order &&
    distance(p, post) <= 5 &&
    distance(s.cargo, post) <= 7 &&
    s.gold >= 4
  ) {
    add(
      'KeyE',
      s.start === 'passage' ? 'Forge a seizure order · 4 gold' : 'Forge a mill receipt · 4 gold',
      post,
      () => {
        s.gold -= 4;
        s.order = 'forgery';
        s.message =
          s.start === 'passage'
            ? 'The Watch can take your load at the fork.'
            : `The mill owes you ${price} gold for the load.`;
      },
    );
  }
  if (!s.order && !arrived(s, p, merchantHandoff)) {
    if (s.rookAvailable && s.start === 'passage' && !atInspection(s, p))
      add('Digit1', 'Rook · use his order to authorize a seizure', watchFork, () => {
        s.rookAvailable = false;
        s.order = 'rook';
        s.message = 'Rook spends his only order. You can arm the Watch at the fork.';
      });
    if (s.tomasAvailable && s.start === 'verified' && s.shipment?.deal !== 'verify')
      add('Digit2', `Tomas · vouch for the load to earn ${price} gold`, merchantHandoff, () => {
        s.tomasAvailable = false;
        s.witness = undefined;
        s.order = 'tomas';
        s.message = `Tomas commits to the mill. Deliver the load for ${price} gold and a half-price ferry.`;
      });
  }
  const lure = canLure(s);
  const nearGuard = s.inspection === 'closing' && s.branch === 'road';
  if (canRecover(s, p)) {
    add('KeyQ', 'Unhitch · follow him to his buyer', s.cargo, () => {
      s.sale = 'chase';
      release(s, 'He’s selling the ammunition. Get ahead of him or follow him to the buyer.');
    });
    return offers;
  }
  add(
    'KeyQ',
    lure
      ? s.gold >= 4
        ? 'Unhitch · lure him east to turn him for 4 gold'
        : canDeal(s)
          ? 'Unhitch · lure him east to offer a share'
          : 'Unhitch · lure him east'
      : nearGuard
        ? 'Unhitch · too close to lure'
        : 'Unhitch the cart',
    s.cargo,
    () =>
      release(
        s,
        lure
          ? s.cargo.x > checkpoint.x
            ? 'Ride west toward the inspector alone. Turn back when he gives chase.'
            : 'Leave the cart and ride east past him. Return when he gives chase.'
          : nearGuard
            ? 'The cart is too close. Take the reins and back up first.'
            : 'Cart unhitched. Come back for the reins.',
      ),
  );
  return offers;
}
export function routeActions(s: RouteOperation, p: Point, mounted = true): Offer[] {
  return choices(s, p, mounted).map(({ key, label, target }) => {
    const offer: Offer = { key, label, target };
    if (key === 'KeyR') {
      if (!s.loaded) offer.detail = 'Mount to take the cart without a deal with Sabina.';
      return offer;
    }
    if (key === 'Digit2' && canScreen(s, p)) {
      offer.detail =
        'Protect him at the bend. If the inspector takes him, families lose Sabina’s berth.';
      return offer;
    }
    if (key === 'Digit3' && s.millGuard?.action === 'close') {
      offer.detail = 'Spend Rook’s only order. No reinforcement at the harbor.';
      return offer;
    }
    if (s.convoy?.phase === 'unloading') {
      if (shieldsPack(s, p)) {
        offer.detail = 'Take the cart back intact before he lifts the case.';
        return offer;
      }
      offer.detail =
        key === 'KeyG'
          ? 'An extra soldier defends the port. No family berth.'
          : 'The Watch can guard the gate, not the harbor. No family berth.';
      return offer;
    }
    if (!s.loaded && key !== 'KeyE') {
      offer.detail =
        key === 'KeyG'
          ? 'Proof secures pay and family passage at the mill. Divert the load and a runner will report you.'
          : 'Deliver intact to reserve family passage. Divert the load and a runner will report you.';
    } else if (key === 'KeyQ' && canRecover(s, p)) {
      offer.detail = 'Cut him off for the pack. Witness the sale instead to get help at the quay.';
    } else if (s.sale === 'return' && key === 'KeyE') {
      offer.detail = 'Leave now and he keeps the ammunition.';
    } else if (s.sale === 'witnessed' && key === 'KeyG') {
      offer.detail = 'Lose the ammunition. Hold the quay and he can free the prisoners.';
    } else if (s.inspectorLead === 'pursuit' && key === 'KeyG') {
      offer.detail =
        s.gold < 4
          ? 'Only a paid delivery buys his help at the quay. The Watch pays nothing.'
          : 'Take the quay and he can free the prisoners while your crew holds the berth.';
    } else if (key === 'KeyQ' && s.shipment?.screen?.action === 'hold') {
      offer.detail = 'He won’t risk the berth again.';
    } else if (key === 'KeyQ' && canLure(s) && canDeal(s)) {
      offer.detail =
        'He wears the prison band. Ride past him alone to bargain for help at the quay.';
    } else if (s.inspection === 'seized' && target === watchFork && key === 'KeyF') {
      offer.detail = 'No ammunition for the harbor. The Watch can only guard the gate.';
    } else if (s.entry === 'mill' && target === watchFork) {
      offer.detail =
        key === 'KeyF'
          ? 'Lose the free ferry. Without grain the Watch stays at the gate if you ring the alarm.'
          : 'Lose the free ferry. Face an extra soldier at the port.';
    } else if (s.entry === 'mill' && target === merchantHandoff && key === 'KeyE') {
      offer.detail =
        s.inspection === 'seized'
          ? 'Keep the bell quiet for a free family ferry. Without ammunition the crew cannot free Marcus.'
          : s.inspectorLead === 'turned' || s.inspectorLead === 'pledged'
            ? 'Keep the bell quiet for a free family ferry. The inspector can free Marcus at the quay.'
            : 'Keep the bell quiet for a free family ferry. At the quay, send its crew to Marcus instead.';
    } else if (
      s.entry === 'watch' &&
      target === watchFork &&
      key === 'KeyF' &&
      s.start === 'verified'
    ) {
      offer.detail =
        'With grain and weapons, the Watch can hold the signal if you sound the alarm and post proof.';
    } else if (s.witness && target === watchFork && key === 'KeyF') {
      offer.detail = `${s.witness} can clear the gate for free. Send the escort to the harbor.`;
    } else if (s.witness === 'Tomas' && key === 'Digit2') {
      offer.detail = 'Lose the Watch gate pass. Deliver to the mill for a 4 gold family ferry.';
    } else if (s.entry === 'escort') {
      if (target === watchFork)
        offer.detail =
          key === 'KeyE'
            ? 'The clerk helps for free. Face an extra soldier at the port.'
            : 'Lose the clerk’s help. Gain a Watch soldier at the port.';
      if (target === merchantHandoff)
        offer.detail =
          'Lose the clerk’s help. The ferry charges 8 gold to save both families and proof.';
    } else if (s.entry === 'barricade' && (target === watchFork || target === merchantHandoff))
      offer.detail =
        target === watchFork
          ? 'Gain a Watch soldier. Neighbors will help at South Hollow.'
          : 'Neighbors will help for free. Keep the river seal for the port.';
    if (s.inspectorLead === 'pledged' && (target === watchFork || target === merchantHandoff)) {
      const paid = key === 'KeyE' && (target === watchFork || millPays(s));
      if (paid)
        offer.label =
          target === watchFork ? 'Supply army · pass and 4 gold' : 'River seal and 4 gold';
      offer.detail =
        (paid
          ? 'The inspector keeps 4 and helps at the quay. '
          : 'No pay. Lose the inspector’s help. ') + (offer.detail ?? '');
    }
    if (
      s.shipment?.status === 'pledged' &&
      target === watchFork &&
      (key === 'KeyE' || key === 'KeyF')
    )
      offer.detail =
        (s.shipment.screen?.action === 'held'
          ? 'Sabina has lost her oarsman. No family berth. '
          : 'Break the promise. A runner can warn Sabina and cost you the berth. ') +
        (offer.detail ?? '');
    return offer;
  });
}

type Guidance = [string, string, Point];
export function routeObjective(s: RouteOperation, p: Point): Guidance {
  if (s.result) {
    const title = {
      army: 'Army supplied · Road pass secured',
      watch: 'Watch armed · Escort secured',
      merchant: 'Weapons diverted · River seal secured',
    }[s.result];
    return [title, 'Shipment', s.cargo];
  }
  const mill = s.millGuard;
  if (mill?.action === 'buyback')
    return ['He carries the ammunition back to your cart.', 'Mill guard', mill];
  if (s.millGuard?.action === 'close' && s.carrying)
    return [
      canShield(s, p)
        ? 'G · Drive him off before he reaches the ammunition.'
        : 'Ride beside the redcoat to shield the wheel.' +
          (s.rookAvailable && !s.order ? ' Or hold Space for Rook.' : ''),
      'Mill guard',
      s.millGuard,
    ];
  if (s.shipment?.screen?.action === 'hold')
    return [
      canProtect(s, p)
        ? 'G · Drive him back before he takes the oarsman.'
        : s.carrying && s.cargo.x < -214.8
          ? 'Lead your cart to his oar. Be ready to drive the guard off.'
          : 'Cover the oarsman at the bend or hold Space to recall him.',
      'Oarsman',
      s.shipment.screen,
    ];
  if (canScreen(s, p) && !(s.carrying && atInspection(s, p) && credentials(s)))
    return [
      s.carrying
        ? 'Hold Space to call the oarsman or face the inspector.'
        : 'Block the cart yourself or hold Space to call the oarsman.',
      'Army cart',
      s.cargo,
    ];
  if (s.convoy?.phase === 'hauling' && s.cargo.x > -201 && p.x < s.cargo.x + 0.3)
    return [
      'Guard the wheel at the fork. Cut him off as he unloads.',
      'Ammunition wheel',
      exposedWheel,
    ];
  if (s.convoy?.phase === 'hauling')
    return [
      s.loading
        ? 'The army is loading the cart. Block the yard exit.'
        : 'Get in front of the cart. Press G to stop it.',
      'Army cart',
      s.cargo,
    ];
  if (s.convoy?.phase === 'unloading' && (s.convoy.unload ?? unloadSeconds) < reachSeconds)
    return [
      shieldsPack(s, p)
        ? 'G · Force him away. Move off and he takes the ammunition.'
        : 'Block the wheel before he takes the ammunition.',
      'Ammunition wheel',
      exposedWheel,
    ];
  if (s.convoy?.phase === 'unloading' && (s.convoy.unload ?? unloadSeconds) < unloadSeconds)
    return ['The driver has the pack. Stay close to bargain.', 'Army cart', s.cargo];
  if (s.convoy?.phase === 'unloading')
    return ['Bargain for passage beside the seized load.', 'Army cart', s.cargo];
  if (s.shipment?.status === 'running' && inEarshot(s.shipment))
    return ['He’s in earshot. Meet Sabina on the verge.', 'Sabina', sabinaPost];
  if (s.shipment?.status === 'running')
    return [
      'Ride west. Get beside the runner and press G before he reaches Sabina.',
      'Runner',
      s.shipment.runner,
    ];
  if (s.shipment?.status === 'stopped')
    return ['Secure passage for your family with Sabina.', 'Sabina', sabinaPost];
  if (s.shipment?.status === 'reported')
    return [
      (s.shipment.barProgress ?? 1) < 1 || distance(p, sabinaReply) > 2
        ? 'Approach Sabina at the oar.'
        : s.gold >= 8
          ? 'Pay for the weapons or leave without passage.'
          : 'Leave without passage. You’re short ' + (8 - s.gold) + ' gold.',
      'Sabina',
      sabinaReply,
    ];
  if ((!s.loaded || s.carrying) && offCenterAtGate(p))
    return ['Back up and line up between the striped posts.', 'Striped gate', warehouseGate];
  if (!s.loaded) {
    const goal = 'Take the weapons cart behind the warehouse.';
    if (p.z < 3 && Math.abs(p.x - roadTurn.x) > 1.1) return [goal, 'Street turn', roadTurn];
    if (p.z < warehouseGate.z - 1) return [goal, 'Striped gate', warehouseGate];
    if (p.z < yardTurn.z - 0.8 && !(p.z >= 14.6 && p.x < -224))
      return [goal, 'Yard turn', yardTurn];
    return [goal, 'Cart', warehouseApproach];
  }
  if (transferring(s) && s.millGuard?.action === 'seized')
    return ['He takes the ammunition.', 'Mill guard', s.millGuard];
  if (transferring(s))
    return [
      s.inspection === 'seized' ? 'He takes the ammunition.' : 'The ammunition is back aboard.',
      'Inspector',
      s.inspector,
    ];
  if (!s.carrying) {
    if (s.shipment?.status === 'pledged' && s.branch === 'yard' && s.convoy?.phase === 'waiting')
      return [
        'Mount here and take the reins. Leave east and the army takes the cart.',
        'Cart',
        s.cargo,
      ];
    if (s.sale === 'return')
      return ['Wait for him to put the pack back on the cart.', 'Cart', s.cargo];
    if (s.sale === 'witnessed')
      return ['Confront him for help at the quay or ride back.', 'Inspector', s.inspector];
    if (s.sale === 'chase' || s.sale === 'exchange')
      return [
        s.inspector.x >= -193
          ? 'Stay close to witness the sale at the army flag.'
          : interceptSale(s, p)
            ? 'G · Cut him off or follow him to the buyer.'
            : 'Ride ahead to cut him off or follow him to his buyer.',
        'Inspector',
        s.inspector,
      ];
    if (s.sale === 'sold' || s.sale === 'abandoned')
      return ['Ride back for the short load.', 'Cart', s.cargo];
    if (
      (s.start === 'intercept' || s.convoy?.phase === 'stopped') &&
      s.shipment &&
      arrived(s, s.cargo, watchFork)
    )
      return [
        s.shipment.screen?.action === 'held'
          ? 'Take the reins. The oarsman is still captive. No family berth.'
          : 'Mount and take the reins. Tow west to the mill or betray Sabina here.',
        'Cart',
        s.cargo,
      ];
    if (s.inspectorLead === 'pursuit' && distance(p, s.cargo) > 3.6)
      return [
        'Follow him east to buy help at the quay, or return to your cart.',
        'Inspector',
        escape,
      ];
    if (
      (s.inspectorLead === 'turned' || s.inspectorLead === 'pledged') &&
      distance(p, escape) < 6.5
    )
      return ['He’s stepping aside. Turn west toward the cart.', 'Cart', s.cargo];
    if (canLure(s))
      return s.cargo.x > checkpoint.x
        ? [
            'Ride west toward the inspector alone. Turn back when he follows.',
            'Inspector',
            s.inspector,
          ]
        : ['Ride east past the inspector alone to draw him away.', 'Lure him east', eastBend];
    return ['Ride back to the cart and take the reins.', 'Cart', s.cargo];
  }
  const { branch, progress } = nearest(p);
  const returnToMill =
    s.start === 'intercept' ||
    (s.convoy?.phase === 'stopped' && s.shipment && s.branch === 'road' && progress < s.progress);
  const west =
    returnToMill && branch === 'road' && !arrived(s, p, watchFork)
      ? (paths.road.find((e) => progress <= e.offset + e.length + 0.65)?.a ?? yardTurn)
      : null;
  if (canRecover(s, p))
    return [
      'Q · Follow him to his buyer or ride on with half the load.',
      west ? 'Mill road' : 'Watch fork',
      west ?? watchFork,
    ];
  if (s.inspection === 'closing' && s.branch === 'road' && p.z < 4) {
    const goal =
      atInspection(s, p) && credentials(s)
        ? 'Press F before he takes your ammunition.'
        : s.rookAvailable && !s.order && atInspection(s, p)
          ? 'Hold Space to send Rook before the inspector takes your ammunition.'
          : canLure(s)
            ? s.cargo.x > checkpoint.x
              ? 'Unhitch. Approach the inspector alone, then draw him back east.'
              : s.yardAlarm
                ? 'Broken seal. Unhitch and ride past alone to lure him east.'
                : 'Unhitch before the bend. Ride past alone to draw him away.'
            : 'Too close to lure him. Back up or risk your ammunition.';
    if (west) return [goal, 'Mill road', west];
    return p.x < eastBend.x - 0.6 ? [goal, 'Inspector', eastBend] : [goal, 'Turn', paths.road[3].b];
  }
  if (arrived(s, p, watchFork))
    return [
      s.shipment?.screen?.action === 'held'
        ? 'No berth. Sell here or take the cart west for a river seal.'
        : s.shipment
          ? 'Turn west for the mill or redirect the load. A runner will alert Sabina.'
          : s.entry === 'barricade'
            ? watchAuthorized(s)
              ? 'Supply the Watch or return to the mill.'
              : 'No army pass. Return to the striped post or the mill.'
            : watchAuthorized(s)
              ? 'Choose the army’s pay or the Watch escort.'
              : 'Take army pay or keep the cart.',
      'Watch fork',
      watchFork,
    ];
  if (arrived(s, p, merchantHandoff))
    return ['Trade for the river seal or keep the cart.', 'Mill', merchantHandoff];
  if (returnToMill && (branch !== 'mill' || progress < 0.4))
    return [
      s.inspection === 'seized' && s.shipment?.deal !== 'verify'
        ? 'Missing ammunition. The mill grants the seal without family seats.'
        : s.shipment?.screen?.action === 'held'
          ? 'The oarsman is captive. Reach the mill for the river seal.'
          : s.inspection === 'seized'
            ? 'Your docket protects the family berth. Reach the mill for half pay.'
            : 'Bring the full load through the yard to the mill for family passage.',
      'Mill road',
      west ?? paths.mill[0].b,
    ];
  if (branch === 'yard' || progress < 0.4)
    return [
      s.millGuard?.filed && s.millGuard.action === 'watch' && !s.yardAlarm
        ? 'The clerk warned the mill. Left for the Watch. Right to face the patrol.'
        : s.brothersSeparated && s.millGuard?.action === 'watch' && !s.yardAlarm
          ? 'The clerk booked Tomas. Left for the Watch. Right to face his mill patrol.'
          : s.entry === 'barricade'
            ? !watchAuthorized(s) && s.gold < 4
              ? 'Ride east, then turn right for the mill. The Watch needs orders.'
              : 'Ride east. Left for Watch with orders, right for the mill.'
            : s.entry === 'mill'
              ? 'Left for the army road without a permit. Right for the free ferry at the mill.'
              : 'Ride east. Left for Watch or army, right for the mill.',
      'Yard turn',
      yardTurn,
    ];
  const path = paths[branch];
  const edge = path.find((e) => progress < e.offset + e.length - 0.65) ?? path[path.length - 1];
  const road = branch === 'road';
  const needOrder = !s.order && (road ? !watchAuthorized(s) : !millPays(s));
  const post = road ? eastBend : millPost;
  const nearPost = distance(p, post) <= 5 && distance(s.cargo, post) <= 7;
  if (mill?.action === 'seized' && !road && nearPost && s.carrying) {
    if (s.gold >= 4 && besideMillGuard(s, p))
      return [
        s.shipment?.deal === 'guard'
          ? 'G · Buy the case back for 4 gold to save the family berth.'
          : watchAuthorized(s)
            ? 'G · Buy it back for 4 gold to arm the Watch. Ride on for the river seal.'
            : 'G · Buy it back for 4 gold or ride on with half a load.',
        'Mill guard',
        mill,
      ];
    if (s.gold >= 4 && !millPays(s) && !s.inspectorLead)
      return [
        'Align the cart with the guard to buy back the case. Or ride on for the seal.',
        'Mill guard',
        mill,
      ];
  }
  if (needOrder && nearPost) {
    const canPay = s.gold >= 4 || (road ? s.rookAvailable : s.tomasAvailable);
    if (canPay)
      return [
        road && s.entry === 'barricade'
          ? 'Forge Watch orders here or return to the mill.'
          : road
            ? 'Secure a Watch seizure here or ride on for army pay.'
            : s.inspection === 'seized'
              ? 'Secure 4 gold here or ride on for the seal alone.'
              : 'Secure 8 gold here or ride on for the seal alone.',
        edge.b === post ? 'Striped post' : road ? 'Turn' : 'Mill',
        edge.b,
      ];
  }
  const goal =
    s.inspection === 'seized' && (!road || s.entry !== 'barricade')
      ? road
        ? 'Short load. Army pays 4 gold. The Watch cannot defend the harbor.'
        : 'Missing ammunition. The mill pays at most 4 gold.'
      : road && s.entry === 'barricade'
        ? watchAuthorized(s)
          ? 'Arm the Watch at the fork.'
          : s.gold >= 4
            ? 'Forge Watch orders at the striped post.'
            : 'No orders. Turn back to the yard for the mill.'
        : road && s.entry === 'escort'
          ? 'Sell to the army to call in the clerk’s favor.'
          : !road && s.entry === 'mill'
            ? 'Supply the mill for 8 gold and a free ferry.'
            : road
              ? watchAuthorized(s)
                ? 'Arm the Watch or sell to the army at the fork.'
                : 'Lead the cart to the army for 8 gold.'
              : 'Trade the weapons at the mill for a river seal.';
  const q = edge.b;
  const name =
    q === watchFork
      ? 'Watch fork'
      : q === merchantHandoff
        ? 'Mill'
        : q === eastBend || q === millPost
          ? 'Striped post'
          : q === warehouseGate
            ? 'Gate'
            : 'Turn';
  return [goal, name, q];
}

export function stepRoute(
  s: RouteOperation,
  p: Point,
  dt: number,
  action?: string,
  clear?: CartClearance,
  mounted = true,
) {
  if (
    (s.result && s.sale !== 'abandoned' && s.sale !== 'exchange') ||
    !Number.isFinite(dt) ||
    dt < 0 ||
    !Number.isFinite(p.x) ||
    !Number.isFinite(p.z)
  )
    return;
  leaveYard(s, p);
  if (action)
    choices(s, p, mounted)
      .find((a) => a.key === action)
      ?.accept();
  if (!s.loaded) return;
  s.remainder += dt;
  const ticks = Math.floor(s.remainder / step + 1e-9);
  s.remainder = Math.max(0, s.remainder - ticks * step);
  const rider = nearest(p);
  for (let i = 0; i < ticks; i++) {
    if (s.loading > 0) {
      s.loading = Math.max(0, s.loading - step);
      if (s.loading < 1e-9) s.loading = 0;
      continue;
    }
    advanceScreen(s, step);
    if (s.convoy?.phase === 'hauling') {
      escapeCart(s, p, clear);
      continue;
    }
    if (s.convoy?.phase === 'unloading') {
      unloadCart(s, p, step);
      continue;
    }
    if (s.convoy?.phase === 'stopped' && s.convoy.unload !== undefined) yieldDriver(s.convoy, step);
    if (s.result || (s.shipment && s.shipment.owner !== 'sabina')) {
      if (s.sale || s.inspection === 'diverted' || s.inspection === 'cleared') patrol(s, p);
      advanceRunner(s, step);
      continue;
    }
    patrol(s, p);
    if (transferring(s) || !s.carrying) continue;
    if (distance(s.cargo, p) > 5.5) {
      if (s.shipment?.screen?.action === 'hold') s.shipment.screen.action = 'recall';
      release(s, 'The reins slip loose. The cart stays in the lane.');
      break;
    }
    tow(s, p, rider, clear);
    if (s.shipment?.screen?.action === 'hold' && s.cargo.x < -218) {
      s.shipment.screen.action = 'recall';
      s.message = 'The oarsman sees you turn back and falls back to Sabina.';
    }
  }
}
