// Metres from the kitchen, along the street (+x) and across it (-z).
// Leave the guard room between the front board and the payroll shafts.
export const turnLimit = 1.94;
export const joinedLimit = 2.52;
const deliveryLine = 2.45;
export function kitchenTurn() {
  return { travel: 0, across: 0, speed: 0.84, yaw: 0, rolled: 0, guard: 3.7, gripped: true };
}
export type KitchenTurn = ReturnType<typeof kitchenTurn>;
export type TurnInput = { steer: number; push: boolean; brace: boolean; grip: boolean; aiming?: boolean };

// Walk around the shafts before closing on the flank left open by the turn.
const post = { x: -250.2, z: 1.6 };
const corner = { x: -251.48, z: 1.85 };
const wheel = { x: -253.1, z: 3.25 };
export const escortCorner = Math.hypot(corner.x - post.x, corner.z - post.z);
export const escortWalk = escortCorner + Math.hypot(wheel.x - corner.x, wheel.z - corner.z);

export function escortAt(metres: number) {
  if (metres <= 0) return { ...post };
  if (metres >= escortWalk) return { ...wheel };
  const turning = metres >= escortCorner;
  const a = turning ? corner : post;
  const b = turning ? wheel : corner;
  const t = turning ? (metres - escortCorner) / (escortWalk - escortCorner) : metres / escortCorner;
  return { x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) };
}

export function lanes(cart: Pick<KitchenTurn, 'travel' | 'across' | 'yaw'>) {
  const reach = cart.travel + Math.cos(cart.yaw) * 0.76;
  return {
    pay: reach >= 1.85 && cart.across < 1.65,
    prison: reach >= 1.85 && cart.across >= 0.72,
  };
}

export function rollTurn(
  c: KitchenTurn,
  input: TurnInput,
  dt: number,
  aid?: StreetAid,
  limitX = turnLimit,
  maxSpeed = 1.42,
) {
  c.gripped = input.grip;
  // Only the rut across a lane can hold a wedge against the guard.
  const blocked = lanes(c);
  const brace = input.grip && input.brace && (!!aid || blocked.pay || blocked.prison);
  const contact = c.guard - c.travel <= 1.18;
  const force =
    (input.grip && input.push ? 3.35 + (aid?.support ?? 0) * 1.65 : 0) - (contact ? 1.85 : 0);
  const velocity = c.speed + force * dt;
  c.speed = Math.sign(velocity) * Math.max(0, Math.abs(velocity) - dt * (brace ? 6 : 0.55));
  c.speed = Math.max(-0.72, Math.min(maxSpeed, c.speed));
  if (input.grip) {
    // Keep the guard at the front board clear of Helena at the kitchen threshold.
    const limit = Math.asin(Math.min(Math.sin(0.86), (0.65 + c.across) / 1.54));
    c.yaw = Math.max(-limit, Math.min(0.86, c.yaw + input.steer * dt * 1.3));
  }
  // A released axle cannot stay pinned against the side wall under a straight shove.
  if (contact && !input.grip) {
    // Keep the retreating handle within a walking step, even at full lock.
    c.yaw -= Math.sign(c.yaw) * Math.min(Math.abs(c.yaw) * (1 - Math.exp(-dt * 6)), dt * 1.15);
  }
  if (Math.abs(c.yaw) < 0.001) c.yaw = 0;
  const limited = aid && !(aid.phase === 'support' && aid.helper === 1 && aid.pushReady);
  const distance = limited
    ? Math.min(c.speed * dt, (1.34 - c.travel) / Math.cos(c.yaw))
    : c.speed * dt;
  if (distance < c.speed * dt) c.speed = 0;
  const x = c.travel + distance * Math.cos(c.yaw);
  const z = c.across + distance * Math.sin(c.yaw);
  if (x < 0 || x > limitX || z < -0.36 || z > 2.14) c.speed = 0;
  else {
    c.travel = x;
    c.across = z;
    c.rolled += distance;
  }
  c.guard = Math.max(c.travel + 1.16, c.guard - dt * (input.aiming ? 0.42 : 1.16));
}

export interface StreetAid {
  phase: 'lift' | 'contest' | 'cover' | 'support' | 'done';
  age: number;
  support: number;
  worker: number;
  reaction: number;
  restraint: number;
  helper: number;
  released: boolean;
  outcome?: 'cover' | 'support';
  pushReady: boolean;
}

export function streetAid(): StreetAid {
  return {
    phase: 'lift',
    age: 0,
    support: 0,
    worker: 0,
    reaction: 0,
    restraint: 0,
    helper: 0,
    released: false,
    pushReady: false,
  };
}

function approach(value: number, target: number, step: number) {
  return value + Math.sign(target - value) * Math.min(step, Math.abs(target - value));
}

type Point = { x: number; z: number };
export interface StreetEncounter {
  duty?: {
    stage: 'work' | 'return' | 'done';
    shared: boolean;
    released: boolean;
    progress: number;
  };
  phase: 'lift' | 'contest' | 'run' | 'escort' | 'follow' | 'done';
  custody: 'free' | 'held' | 'bound' | 'aboard' | 'escaped';
  stock: 'exposed' | 'safe' | 'taken';
  witness: 'near' | 'far' | null;
  follow: 'push' | 'cross' | 'wheel' | null;
  player: Point;
  marcus: Point;
  lead: Point;
  holder: Point;
  worker: Point;
  cart: Point;
  pay: Point;
  cage: Point;
  thief: Point;
  blocked: { pay: boolean; prison: boolean };
  age: number;
  pull: number;
  shield: number;
  recoil: number;
  stockAge: number;
  workerSafe: boolean;
  yaw: number;
  speed: number;
  jam: number;
  held: number;
  seize: number;
  wedged: boolean;
  reaching: boolean;
  raised: boolean;
  detour: boolean;
  stepped: boolean;
  crossing: number;
  nearWheel: boolean;
  rail: boolean;
}
const at = (x: number, z: number): Point => ({ x, z });
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
function move(p: Point, target: Point, d: number) {
  const r = gap(p, target);
  if (r <= d) {
    p.x = target.x;
    p.z = target.z;
    return true;
  }
  p.x += ((target.x - p.x) * d) / r;
  p.z += ((target.z - p.z) * d) / r;
  return false;
}
export const crateDrop = { x: -260.55, z: 3.23, progress: 0.9 } as const;
export function newStreet(beforeAttack = false): StreetEncounter {
  return {
    ...(beforeAttack && {
      duty: { stage: 'work', shared: false, released: false, progress: 0 },
    }),
    phase: 'lift',
    custody: 'free',
    stock: 'exposed',
    witness: null,
    follow: null,
    player: beforeAttack ? at(-258.6, crateDrop.z) : at(-261.9, 1.85),
    marcus: at(-260.75, 0.81),
    lead: at(-253, -1.8),
    holder: at(-254.9, 0.35),
    worker: at(-257.35, beforeAttack ? crateDrop.z : 3.77),
    cart: at(-260.55, 1.85),
    pay: at(-254, 1.8),
    cage: at(-252, 0),
    thief: at(-258, 1.85),
    blocked: { pay: false, prison: false },
    age: 0,
    pull: 0,
    shield: 0,
    recoil: 0,
    stockAge: 0,
    workerSafe: false,
    yaw: Math.PI / 2,
    speed: 0,
    jam: 0,
    held: 0,
    seize: 0,
    wedged: false,
    reaching: false,
    raised: false,
    detour: false,
    stepped: false,
    crossing: 0,
    nearWheel: false,
    rail: false,
  };
}
function shift(e: StreetEncounter, phase: StreetEncounter['phase']) {
  e.phase = phase;
  e.age = 0;
}
function shaft(c: KitchenTurn, x: number, z = 0) {
  return at(
    -260.55 + c.travel + x * Math.cos(c.yaw) + z * Math.sin(c.yaw),
    1.85 - c.across - x * Math.sin(c.yaw) + z * Math.cos(c.yaw),
  );
}
function solid(p: Point, e: StreetEncounter, c: KitchenTurn) {
  const dx = p.x - e.cart.x,
    dz = p.z - e.cart.z;
  return (
    Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)) < 1.14 &&
    Math.abs(dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)) < 0.96
  );
}
export function gripRange(e: StreetEncounter, c: KitchenTurn) {
  return gap(e.player, shaft(c, -1.35)) < 0.83;
}
export function atCrate(e: StreetEncounter) {
  return gap(e.worker, e.player) <= 1.45;
}
export function streetKey(e: StreetEncounter, c: KitchenTurn) {
  const duty = e.duty;
  if (duty && duty.stage !== 'done') {
    if (duty.stage === 'work' && duty.progress < crateDrop.progress && atCrate(e)) {
      duty.shared = !duty.shared;
      if (!duty.shared) duty.released = true;
    }
    return;
  }
  if (e.phase === 'done') return;
  if (c.gripped) {
    c.gripped = false;
    e.raised = false;
  } else if (gripRange(e, c)) {
    e.reaching = !e.reaching;
  } else if (e.follow === 'wheel' && !e.recoil && !e.reaching) {
    e.raised = true;
    if (atRail(e) && !guardInReach(e)) {
      e.nearWheel = side(e.player) === 'near';
      e.rail = true;
    }
  } else if (e.custody === 'held' && gap(e.player, e.holder) < 1.16 && !e.recoil) {
    e.raised = true;
  }
}
export type Departure = 'aboard' | 'escaped' | 'rail-left' | 'rail-right';
export type DepartureOrder = `day-depart-${Departure}:${'flour' | 'lost'}:${number}:${number}:${number}:${number}`;

// A player still holding the shafts can let the escort leave. On foot the
// back of the street is an exit, so a failed reach never forces a retry.
export function streetDeparture(e: StreetEncounter, c: KitchenTurn): DepartureOrder | undefined {
  const left = e.phase === 'follow' && !c.gripped && e.player.x <= -262.65;
  const passed = e.phase === 'follow' && e.follow === 'wheel' && c.gripped && e.cage.x >= -249.91;
  if (e.phase !== 'done' && !left && !passed) return;
  if (e.custody !== 'aboard' && e.custody !== 'escaped') return;
  const result = e.phase === 'done' && e.rail && e.custody === 'aboard'
    ? e.player.z < 0 ? 'rail-left' : 'rail-right'
    : e.custody;
  const cm = (n: number) => Math.round(n * 100);
  return `day-depart-${result}:${e.stock === 'safe' ? 'flour' : 'lost'}:${cm(c.travel)}:${cm(c.across)}:${cm(c.yaw)}:${cm(e.cage.x + 252)}`;
}

export function streetLabel(e: StreetEncounter, c: KitchenTurn) {
  const duty = e.duty;
  if (duty?.stage === 'work') {
    if (duty.progress >= crateDrop.progress) return 'Lowering the crate at the kitchen';
    if (duty.shared) return 'Hold D · Carry it back to the kitchen   E · Let go';
    if (!atCrate(e)) return 'A · Return to the crate   D · Go to the cart';
    return 'E · Take the other end   D · Leave it to the porter';
  }
  if (duty?.stage === 'return')
    return duty.progress === 1
      ? 'Guards coming · The porter is free'
      : 'Guards coming · The porter is still carrying';
  if (e.phase === 'done')
    return e.custody === 'escaped'
      ? e.follow === 'cross' && e.stock === 'safe'
        ? 'Marcus is clear of the wagon. He got the flour back.'
        : 'Marcus is clear of the wagon.'
      : e.follow === 'push'
        ? 'Helena kept the flour. Marcus is aboard.'
        : e.rail
          ? 'Marcus is aboard. You held the rail.'
          : 'Marcus is aboard. You reached the wheel.';
  if (e.reaching) return 'Taking the handles · E to stop';
  if (e.phase === 'follow') {
    if (!c.gripped && e.player.x < -261.4) return 'D · Leave the struggle and continue down the street';
    if (e.follow === 'cross')
      return 'Cover Helena · Block the soldier by the kitchen';
    if (e.follow === 'wheel') {
      if (c.gripped) return 'E · Let go to reach Marcus, or let the wagon leave';
      if (gripRange(e, c)) return 'E · Take the handles';
      if (e.rail) return 'Hold E · Brace against the guard';
      if (e.recoil || e.shield > 0.5) return 'Guard blocking · Step away';
      return atRail(e) ? 'Hold E · Grip the side rail' : 'E · Reach for a wagon rail';
    }
    if (c.gripped)
      return 'W · Push the last load with ' + (e.custody === 'escaped' ? 'Marcus' : 'the worker');
    return gripRange(e, c) ? 'E · Take the handles' : 'Return to the handles behind the cart';
  }
  if (c.gripped) {
    if (c.across < -0.33 && c.yaw < 0 && !c.speed)
      return 'A · Turn away from the wall while pushing';
    if (e.blocked.pay && e.blocked.prison) return 'Worker blocked · A/D steer or E release';
    if (duty && e.stock === 'exposed' && e.blocked.pay && !e.workerSafe)
      return duty.progress < 1
        ? 'Porter busy · S to hold the flour   E to leave the cart'
        : 'Porter coming · S to hold the flour   E to leave the cart';
    if (e.custody === 'held') return 'E · Leave the cart to break the soldier’s grip';
    if (e.phase === 'lift') return 'W · Push with Marcus   A/D · Steer   E · Let go';
    return 'S · Brace the wheel   E · Leave the handles';
  }
  if (gripRange(e, c)) return 'E · Grip the cart again';
  if (e.recoil) return 'Blocked · Step around his shoulder';
  if (e.custody === 'held')
    return gap(e.player, e.holder) < 1.16
      ? 'Hold E · Pull the soldier off Marcus'
      : 'Reach the soldier holding Marcus from the side';
  if (e.phase === 'run') return 'Stand between Marcus and the returning soldier';
  if (e.phase === 'escort') return 'Stay close to the barred wagon';
  return 'WASD · Move around the cart';
}
function walkStreet(e: StreetEncounter, c: KitchenTurn, i: TurnInput, dt: number) {
  const p = e.player,
    before = { ...p };
  if (c.gripped) {
    Object.assign(p, shaft(c, -1.35));
    e.yaw = Math.PI / 2 + c.yaw;
  } else if (e.reaching) {
    c.gripped = move(p, shaft(c, -1.35), 1.9 * dt);
    e.reaching = !c.gripped;
    e.yaw = Math.PI / 2 + c.yaw;
  } else {
    const x = i.steer,
      z = Number(i.push) - Number(i.brace);
    const scale = (dt * 3.25) / Math.max(1, Math.hypot(x, z));
    const pass = (q: Point) =>
      !solid(q, e, c) &&
      gap(q, e.holder) >= Math.min(0.55, gap(p, e.holder)) &&
      gap(q, e.lead) >= Math.min(0.55, gap(p, e.lead)) &&
      gap(q, e.marcus) >= Math.min(0.55, gap(p, e.marcus)) &&
      gap(q, e.thief) >= Math.min(0.54, gap(p, e.thief)) &&
      !(Math.abs(q.x - e.pay.x) < 1.5 && Math.abs(q.z - e.pay.z) < 1.04) &&
      !(Math.abs(q.x - e.cage.x) < 1.65 && Math.abs(q.z - e.cage.z) < 1.05);
    const nextX = Math.min(-250, Math.max(-263, p.x + (e.recoil > 0.45 ? -dt * 2.1 : x * scale)));
    const nextZ = Math.min(3.8, Math.max(-3.6, p.z + z * scale));
    if (pass(at(nextX, p.z))) p.x = nextX;
    if (pass(at(p.x, nextZ))) p.z = nextZ;
    if (e.pull > 0) e.yaw = Math.atan2(e.holder.x - p.x, e.holder.z - p.z);
    else if (x || z) e.yaw = Math.atan2(x, z);
  }
  e.speed = gap(before, p) / dt;
}

// The crate and porter keep moving while Veyra turns to face the guard.
// Only backing up with the other end gets the porter clear before contact.
function carryCrate(e: StreetEncounter, i: TurnInput, dt: number) {
  const d = e.duty!;
  const lowering = d.progress >= crateDrop.progress;
  // Set both feet before lowering. A carry step cannot also drop the load.
  const pace = d.shared && i.steer < 0 ? 0.28 : 0.075;
  d.progress = lowering
    ? Math.min(1, d.progress + dt * (1 - crateDrop.progress) / 0.64)
    : Math.min(crateDrop.progress, d.progress + dt * pace);
  e.worker.x = crateDrop.x + 3.2 * Math.max(0, 1 - d.progress / crateDrop.progress);
  if (d.progress === 1) d.shared = false;
}

function kitchenWork(e: StreetEncounter, c: KitchenTurn, i: TurnInput, dt: number) {
  const d = e.duty!;
  const p = e.player;
  const before = { ...p };
  c.gripped = false;
  if (d.progress < 1) carryCrate(e, i, dt);
  if (d.stage === 'work') {
    const handle = e.worker.x - 1.25;
    p.x = d.shared ? approach(p.x, handle, dt * 2.8)
      : Math.min(handle, p.x + i.steer * dt * 2.8);
    e.yaw = d.shared || i.steer >= 0 ? Math.PI / 2 : -Math.PI / 2;
    if (p.x <= -261.9 || d.progress === 1 || e.age >= 5) {
      d.stage = 'return';
      if (d.shared) d.released = true;
      d.shared = false;
    }
  } else {
    const turning = p.x > -261.9;
    const target = turning ? at(-261.9, crateDrop.z) : shaft(c, -1.35);
    e.yaw = Math.atan2(target.x - p.x, target.z - p.z);
    if (move(p, target, dt * 2.8) && !turning) {
      c.gripped = true;
      d.stage = 'done';
      e.age = 0;
      e.yaw = Math.PI / 2;
    }
  }
  e.speed = gap(before, p) / dt;
}

function moveLoad(e: StreetEncounter, c: KitchenTurn, a: StreetAid, i: TurnInput, dt: number) {
  const braced = i.grip && i.brace;
  if (i.grip) e.wedged = braced && (e.blocked.pay || e.blocked.prison);
  const helping = e.phase === 'follow' && e.follow === 'push' && a.helper === 1;
  // Holding the first push through the arrest should brace the load until a fresh shove.
  const joined = helping && (!e.duty || a.pushReady);
  const force = i.grip && i.push && (e.phase !== 'follow' || joined);
  // Leave room to brake before the handoff, even when the porter joins a rolling cart.
  const walkingPace = joined ? 1.1 : 1.2;
  const speedLimit = joined && force
    ? Math.min(walkingPace, Math.sqrt(5 * Math.max(0, deliveryLine - c.travel)))
    : walkingPace;
  if (!e.wedged || i.grip)
    rollTurn(
      c,
      { ...i, push: force, brace: i.brace || (e.follow === 'push' && !joined && i.push) },
      dt,
      undefined,
      helping ? joinedLimit : turnLimit,
      e.duty ? speedLimit : undefined,
    );
  else c.speed = 0;
  if (!helping && c.travel > 1.7) {
    c.rolled -= (c.travel - 1.7) / Math.cos(c.yaw);
    c.travel = 1.7;
    c.speed = 0;
  }
  Object.assign(e.cart, shaft(c, 0));
  e.blocked = lanes(c);
  const both = e.blocked.pay && e.blocked.prison;
  if (!e.blocked.pay && e.phase !== 'lift') {
    // The wage cart rolls on when the escort takes the other lane.
    const leaving = e.phase === 'escort' || e.phase === 'follow';
    e.pay.x = Math.min(leaving ? -247.3 : -252.75, e.pay.x + dt * (leaving ? 1.26 : 0.68));
  }
  if (e.stock === 'exposed') {
    Object.assign(e.thief, shaft(c, 1.54));
    if (c.guard - c.travel < 1.2 && !force && !braced) e.seize += dt;
    if (e.seize >= 1.35) e.stock = 'taken';
  } else if (e.stock === 'taken') {
    e.stockAge += dt;
    if (e.stockAge > 0.55) move(e.thief, at(-255.4, 3.25), dt * 1.18);
    if (!i.grip && e.stockAge > 5) e.wedged = false;
  }
  if (e.duty && e.duty.progress < 1) carryCrate(e, i, dt);
  else if (!e.workerSafe && !both && e.phase !== 'lift') {
    // Step around the deposited crate before reaching the stock.
    if (e.worker.z < 3.77) move(e.worker, at(crateDrop.x, 3.77), dt * 1.08);
    else e.workerSafe = move(e.worker, at(-261.6, 3.77), dt * 1.08);
  }
  if (e.workerSafe && e.stock === 'exposed' && e.blocked.pay && !both && i.grip) e.stock = 'safe';
  a.worker = e.workerSafe ? 1 : Math.max(0, (-257.35 - e.worker.x) / 4.25);
  a.released = !i.grip;
}
const shelter = at(-260.8, -2.1);
const intervene = at(-257.5, -0.45);
const side = (p: Point) => (p.z < 0 ? 'near' : 'far');

function approachSoldier(e: StreetEncounter, goal: Point, dt: number, speed: number) {
  const g = e.lead,
    p = e.player;
  const dx = goal.x - g.x,
    dz = goal.z - g.z;
  // Check the swept path in front of the shield. A stride behind or
  // beside the moving file must let him continue.
  const length = Math.max(0.01, Math.hypot(dx, dz));
  const along = ((p.x - g.x) * dx + (p.z - g.z) * dz) / length;
  const width = Math.abs((p.x - g.x) * dz - (p.z - g.z) * dx) / length;
  const block =
    along > 0 &&
    along < length &&
    (gap(p, g) < 1.08 || (e.jam > 0 && gap(p, g) < 1.2) || (along < 0.93 && width < 0.8));
  if (block) {
    e.shield = approach(e.shield, 1, 3 * dt);
    e.jam += dt;
    e.witness = side(p);
    if (e.jam > 2.55) move(g, at(p.x - 1.1, p.z < g.z ? p.z + 0.91 : p.z - 0.91), dt * speed);
  } else {
    e.shield = approach(e.shield, 0, dt * 3);
    e.jam = 0;
    move(g, goal, speed * dt);
  }
}

function struggle(e: StreetEncounter, c: KitchenTurn, a: StreetAid, dt: number) {
  const p = e.player,
    m = e.marcus,
    h = e.holder;
  if (e.phase === 'contest') {
    const ready = move(m, intervene, dt * 1.37);
    const hand = move(h, at(intervene.x + 0.68, intervene.z), dt * 1.07);
    if (ready && hand && e.custody === 'free') e.custody = 'held';
    if (!e.stepped) {
      if (e.blocked.prison) e.detour = true;
      e.stepped = move(e.lead, e.detour ? at(-256, -3.25) : at(-255, -1.15), dt * 0.96);
    } else {
      approachSoldier(e, at(m.x, m.z - 0.68), dt, e.detour ? 0.72 : 1.12);
    }
    if (e.custody !== 'held') return;
    a.restraint = approach(a.restraint, 0.36, dt * 0.77);
    if (e.raised && gap(p, h) < 1.16 && gap(e.lead, m) > 1) {
      if (p.x < h.x - 0.55 && Math.abs(p.z - h.z) < 0.75) {
        e.recoil = 1;
        e.raised = false;
        e.witness = side(p);
      } else {
        e.pull = approach(e.pull, 1, dt * 1.38);
        // The returning guard faces the struggle. Only record the side
        // while he can see a sustained intervention in his approach.
        if (
          e.pull > 0.4 &&
          e.stepped &&
          gap(p, e.lead) < 3 &&
          (p.x - e.lead.x) * (m.x - e.lead.x) + (p.z - e.lead.z) * (m.z - e.lead.z) > 0
        )
          e.witness = side(p);
        if (e.pull === 1) {
          e.raised = false;
          e.custody = 'free';
          shift(e, 'run');
        }
      }
    } else e.pull = approach(e.pull, 0, dt * 3.5);
    if (gap(e.lead, m) < 0.86 && e.custody === 'held') {
      e.held += dt;
      if (e.held > 0.58) {
        e.custody = 'bound';
        shift(e, 'escort');
      }
    }
  } else if (e.phase === 'run') {
    e.pull = approach(e.pull, 0, dt * 1.3);
    a.restraint = approach(a.restraint, 0, dt * 3);
    const next = { ...m };
    move(next, m.z > -1.79 ? at(-257.65, -1.82) : shelter, dt * 1.35);
    if (!solid(next, e, c) && gap(next, e.lead) > 0.58) Object.assign(m, next);
    if (e.age > 1.03) move(h, m, dt * 1.15);
    approachSoldier(e, m, dt, 2.35);
    if (gap(m, e.lead) < 0.73 || gap(m, h) < 0.65) {
      e.custody = 'bound';
      shift(e, 'escort');
    } else if (gap(m, shelter) < 0.04) {
      e.custody = 'escaped';
      shift(e, 'follow');
      e.follow = e.stock === 'taken' ? 'cross' : 'push';
    }
  } else if (e.phase === 'escort') {
    a.restraint = approach(a.restraint, 0.91, dt * 0.65);
    const boarding = m.x >= e.cage.x - 1.23;
    const formed = boarding || (gap(m, h) < 1.1 && gap(m, e.lead) < 1.1 && h.z > m.z + 0.45);
    const boarded = formed && move(m, at(e.cage.x - 0.13, e.cage.z), dt * 1.12);
    // Round his outside shoulder before turning down the street.
    if (boarding) {
      move(h, at(e.cage.x - 1.35, 0.74), dt * 1.9);
      move(e.lead, at(e.cage.x - 1.35, -0.74), dt * 1.9);
    } else {
      move(
        h,
        h.z < m.z + 0.61 && h.x > m.x + 0.3
          ? at(m.x + 0.62, m.z + 0.65)
          : at(m.x - 0.15, m.z + 0.65),
        dt * 1.9,
      );
      move(e.lead, at(m.x - 0.15, m.z - 0.63), dt * 1.9);
    }
    if (boarded) {
      e.custody = 'aboard';
      a.restraint = 1;
      e.follow = e.stock === 'safe' ? 'push' : 'wheel';
      shift(e, 'follow');
    }
  }
}

// The cage screens the guard's view. Test the segment against its body,
// including diagonal sightings across the rear corners.
function seesReach(e: StreetEncounter) {
  const g = e.lead, p = e.player;
  if (gap(g, p) > 4.1 || gap(p, e.cage) > 4) return false;
  let enter = 0, exit = 1;
  for (const axis of ['x', 'z'] as const) {
    const radius = axis === 'x' ? 1.25 : 0.72;
    const offset = g[axis] - e.cage[axis];
    const delta = p[axis] - g[axis];
    if (Math.abs(delta) < 1e-6) {
      if (Math.abs(offset) > radius) return true;
      continue;
    }
    const a = (-radius - offset) / delta, b = (radius - offset) / delta;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
  }
  return enter > exit;
}

function atRail(e: StreetEncounter) {
  const z = Math.abs(e.player.z - e.cage.z);
  return Math.abs(e.player.x - e.cage.x) < 0.43 && z > 1.04 && z < 1.54;
}

function guardInReach(e: StreetEncounter) {
  return side(e.lead) === side(e.player) && gap(e.lead, e.player) < 1.03;
}

function guardRail(e: StreetEncounter, c: KitchenTurn, dt: number) {
  const g = e.lead, p = e.player, x = e.cage.x;
  const lane = side(p);
  const reaching = e.raised && !c.gripped && !e.reaching && !e.recoil;
  if (!reaching) e.rail = false;
  if (reaching && Math.abs(p.z) >= 1.02 && seesReach(e)) e.witness = lane;
  if (e.rail) {
    // Loading the rail alerts the escort even on the screened side.
    e.witness = lane;
    move(p, at(x - 0.1, lane === 'near' ? -1.3 : 1.3), dt * 1.8);
    e.speed = 0;
  }
  if (reaching) e.yaw = Math.atan2(x - p.x, -p.z);
  if (reaching && guardInReach(e) && !e.rail) {
    e.raised = false;
    e.recoil = 1;
  }

  const target = e.witness;
  const flank = target === 'near' ? -1 : 1;
  const rear = x - 2.16;
  let goal = at(x - 1.92, -0.76);
  if (target) {
    if (g.z * flank < 1.2) {
      goal = g.x > rear + 0.02 && g.z * flank < 0
        ? at(rear, -1.28 * flank)
        : at(rear, 1.28 * flank);
    } else {
      goal = at(x - 0.9, 1.28 * flank);
    }
  }
  const stride = { ...g };
  move(stride, goal, dt * (e.rail ? 2.85 : 2.15));
  if (gap(stride, p) >= Math.min(0.58, gap(g, p))) Object.assign(g, stride);
  const cutoff = guardInReach(e);
  e.shield = approach(e.shield, cutoff ? 1 : 0, dt * 4);
  if (e.rail && cutoff && e.shield >= 1) {
    e.speed = 0;
    shift(e, 'done');
  }
}

function followStreet(e: StreetEncounter, c: KitchenTurn, a: StreetAid, i: TurnInput, dt: number) {
  const free = e.custody === 'escaped';
  const p = e.player;
  if (free) {
    // Marcus is through the service gap. The pursuers return to the crossing.
    move(e.holder, at(-257.8, -0.42), dt * 1.5);
    move(e.lead, at(-255.8, -2.65), dt * 1.45);
    e.shield = approach(e.shield, 0, dt * 2);
  } else {
    const previousX = e.cage.x;
    if (!e.blocked.prison) e.cage.x = Math.min(-249.9, previousX + 0.57 * dt);
    if (e.rail) p.x = Math.min(-250, p.x + (e.cage.x - previousX));
    e.marcus.x = e.cage.x - 0.13;
    if (e.follow === 'wheel') {
      move(e.holder, at(e.cage.x - 3.0, 0), dt * 1.7);
      guardRail(e, c, dt);
    } else {
      move(e.holder, at(e.cage.x - 1.85, 0), dt * 1.7);
      if (e.witness) {
        move(e.lead, at(e.cage.x - 0.9, e.witness === 'near' ? -1.25 : 1.25), dt * 1.7);
      } else move(e.lead, at(e.cage.x - 1.92, -0.76), dt * 1.7);
    }
  }
  if (e.follow === 'push') {
    const helper = free ? e.marcus : e.worker;
    const seat = shaft(c, -0.2, -1.04);
    if (!free && e.duty && helper.z > 2.6) move(helper, at(-262.15, 2.6), dt * 1.55);
    else if (!free && helper.z > seat.z + 0.03) move(helper, at(e.cart.x - 2.45, seat.z), dt * 1.55);
    else if (move(helper, seat, dt * 1.55)) a.helper = 1;
    if (!i.push) a.pushReady = true;
    if (c.gripped && i.push && a.pushReady && a.helper && c.travel >= deliveryLine) {
      if (e.duty) e.speed = c.speed = 0;
      shift(e, 'done');
    }
  } else if (free && e.follow === 'cross') {
    // Round the shafts before closing on the collector. Leaving Helena exposed
    // interrupts the exchange even if Marcus has reached the sack.
    const corner = e.marcus.x < -256.26;
    const next = { ...e.marcus };
    const arrived = move(next, at(-256.25, corner ? -2 : 3), dt * 3.4);
    const clear = !solid(next, e, c) && gap(next, p) >= Math.min(0.55, gap(e.marcus, p));
    if (clear) Object.assign(e.marcus, next);
    const reaching = !corner && clear && arrived && gap(e.marcus, e.thief) < 0.93;
    const covering = !i.grip && gap(p, at(-258, 2.9)) < 0.95;
    e.crossing = approach(e.crossing, covering ? (reaching ? 1 : 0.72) : 0, dt * 0.72);
    if (e.crossing === 1) {
      e.stock = 'safe';
      shift(e, 'done');
    }
  }
}

export function advanceStreet(
  e: StreetEncounter,
  c: KitchenTurn,
  a: StreetAid,
  i: TurnInput,
  key: boolean,
  dt: number,
) {
  if (e.phase === 'done') {
    if (e.follow === 'wheel') e.age = Math.min(1, e.age + dt);
    e.speed = e.pull = 0;
    e.raised = e.reaching = false;
    return;
  }
  e.age += dt;
  if (e.duty && e.duty.stage !== 'done') return kitchenWork(e, c, i, dt);
  e.recoil = approach(e.recoil, 0, dt * 1.8);
  if (!key) e.raised = e.rail = false;
  moveLoad(e, c, a, i, dt);
  if (!e.rail) walkStreet(e, c, i, dt);
  if (e.phase === 'lift') {
    a.support = approach(a.support, 1, dt * 1.1);
    Object.assign(e.marcus, shaft(c, -0.2, -1.04));
    if (c.travel >= 1.25 || c.guard - c.travel <= 1.18) shift(e, 'contest');
  } else {
    a.support = approach(a.support, 0, dt);
    if (e.phase === 'follow') followStreet(e, c, a, i, dt);
    else struggle(e, c, a, dt);
  }
  if (e.phase === 'escort' || e.follow) {
    if (e.follow !== 'wheel') e.raised = false;
    e.pull = approach(e.pull, 0, dt * 4);
  }
  a.age = e.age;
  a.phase =
    e.phase === 'lift' ? 'lift' : e.follow === 'push' ? 'support' : e.follow ? 'cover' : 'contest';
  a.reaction = e.shield;
}
