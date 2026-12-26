// Metres from the kitchen, along the street (+x) and across it (-z).
// Leave the guard room between the front board and the payroll shafts.
export const turnLimit = 1.94;
export const joinedLimit = 2.52;
export function kitchenTurn() {
  return { travel: 0, across: 0, speed: 0.84, yaw: 0, rolled: 0, guard: 3.7, gripped: true };
}
export type KitchenTurn = ReturnType<typeof kitchenTurn>;
export type TurnInput = { steer: number; push: boolean; brace: boolean; grip: boolean };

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
  c.speed = Math.max(-0.72, Math.min(1.42, c.speed));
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
  c.guard = Math.max(c.travel + 1.16, c.guard - dt * 1.16);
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
export function newStreet(): StreetEncounter {
  return {
    phase: 'lift',
    custody: 'free',
    stock: 'exposed',
    witness: null,
    follow: null,
    player: at(-261.9, 1.85),
    marcus: at(-260.75, 0.81),
    lead: at(-253, -1.8),
    holder: at(-254.9, 0.35),
    worker: at(-257.35, 3.77),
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
function gripRange(e: StreetEncounter, c: KitchenTurn) {
  return gap(e.player, shaft(c, -1.35)) < 0.83;
}
export function streetKey(e: StreetEncounter, c: KitchenTurn) {
  if (e.phase === 'done') return;
  if (c.gripped) {
    c.gripped = false;
    e.raised = false;
  } else if (gripRange(e, c)) {
    e.reaching = !e.reaching;
  } else if (e.custody === 'held' && gap(e.player, e.holder) < 1.16 && !e.recoil) {
    e.raised = true;
  }
}
export function streetLabel(e: StreetEncounter, c: KitchenTurn) {
  if (e.phase === 'done')
    return e.custody === 'escaped'
      ? e.follow === 'cross' && e.stock === 'safe'
        ? 'Marcus is clear of the wagon. He got the flour back.'
        : 'Marcus is clear of the wagon.'
      : e.follow === 'push'
        ? 'Helena kept the flour. Marcus is aboard.'
        : 'Marcus is aboard. You reached the wheel.';
  if (e.reaching) return 'Taking the handles · E to stop';
  if (e.phase === 'follow') {
    if (e.follow === 'cross')
      return 'Cover Helena · Block the soldier by the kitchen';
    if (e.follow === 'wheel')
      return c.gripped
        ? 'E · Release the cart to reach the wagon'
        : e.witness
          ? 'Reach the unguarded wheel of the cage'
          : 'Reach either wheel of the cage';
    if (c.gripped)
      return 'W · Push the last load with ' + (e.custody === 'escaped' ? 'Marcus' : 'the worker');
    return gripRange(e, c) ? 'E · Take the handles' : 'Return to the handles behind the cart';
  }
  if (c.gripped) {
    if (c.across < -0.33 && c.yaw < 0 && !c.speed)
      return 'A · Turn away from the wall while pushing';
    if (e.blocked.pay && e.blocked.prison) return 'Worker blocked · A/D steer or E release';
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

function moveLoad(e: StreetEncounter, c: KitchenTurn, a: StreetAid, i: TurnInput, dt: number) {
  const braced = i.grip && i.brace;
  if (i.grip) e.wedged = braced && (e.blocked.pay || e.blocked.prison);
  const helping = e.phase === 'follow' && e.follow === 'push' && a.helper === 1;
  const force = i.grip && i.push && (e.phase !== 'follow' || helping);
  if (!e.wedged || i.grip)
    rollTurn(
      c,
      { ...i, push: force, brace: i.brace || (e.follow === 'push' && !helping && i.push) },
      dt,
      undefined,
      helping ? joinedLimit : turnLimit,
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
  if (!e.workerSafe && !both && e.phase !== 'lift') {
    e.workerSafe = move(e.worker, at(-261.6, 3.77), dt * 1.08);
    if (e.workerSafe && e.stock === 'exposed' && e.blocked.pay && i.grip) e.stock = 'safe';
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

function followStreet(e: StreetEncounter, c: KitchenTurn, a: StreetAid, i: TurnInput, dt: number) {
  const free = e.custody === 'escaped';
  const p = e.player;
  if (free) {
    // Marcus is through the service gap. The pursuers return to the crossing.
    move(e.holder, at(-257.8, -0.42), dt * 1.5);
    move(e.lead, at(-255.8, -2.65), dt * 1.45);
    e.shield = approach(e.shield, 0, dt * 2);
  } else {
    if (!e.blocked.prison) e.cage.x = Math.min(-249.9, e.cage.x + 0.57 * dt);
    e.marcus.x = e.cage.x - 0.13;
    move(e.holder, at(e.cage.x - 1.85, 0), dt * 1.7);
    if (e.witness) {
      move(e.lead, at(e.cage.x - 0.9, e.witness === 'near' ? -1.25 : 1.25), dt * 1.7);
    } else move(e.lead, at(e.cage.x - 1.92, -0.76), dt * 1.7);
  }
  if (e.follow === 'push') {
    const helper = free ? e.marcus : e.worker;
    const seat = shaft(c, -0.2, -1.04);
    if (!free && helper.z > seat.z + 0.03) move(helper, at(e.cart.x - 2.45, seat.z), dt * 1.55);
    else if (move(helper, seat, dt * 1.55)) a.helper = 1;
    if (!i.push) a.pushReady = true;
    if (c.gripped && i.push && a.pushReady && a.helper && c.travel >= 2.45) shift(e, 'done');
  } else if (e.follow === 'wheel') {
    const watched = e.witness === side(p);
    e.shield = approach(e.shield, watched && gap(e.lead, p) < 1.25 ? 1 : 0, dt * 4);
    if (
      !watched &&
      !i.grip &&
      Math.abs(p.x - e.cage.x) < 0.43 &&
      Math.abs(p.z) > 1.04 &&
      Math.abs(p.z) < 1.62 &&
      e.speed > 0.05
    ) {
      e.nearWheel = side(p) === 'near';
      e.yaw = Math.atan2(e.cage.x - p.x, -p.z);
      e.speed = 0;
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
  e.recoil = approach(e.recoil, 0, dt * 1.8);
  if (!key) e.raised = false;
  moveLoad(e, c, a, i, dt);
  walkStreet(e, c, i, dt);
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
    e.raised = false;
    e.pull = approach(e.pull, 0, dt * 4);
  }
  a.age = e.age;
  a.phase =
    e.phase === 'lift' ? 'lift' : e.follow === 'push' ? 'support' : e.follow ? 'cover' : 'contest';
  a.reaction = e.shield;
}
