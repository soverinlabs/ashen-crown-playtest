import { district } from './intake-road';
import { prisonGate, yardCrew } from './convoy';
import { escortAt, escortWalk, lanes } from './street-turn';
import {
  decideEvidence,
  discoverEvidence,
  hasFamilyProof,
  serviceNumber,
  type FamilyEvidence,
} from './ardea-evidence';

// All distances are in street metres. The rider is controlled by the scene.
// Actions are key-down edges and are always checked against the current positions.
export type Point = { x: number; z: number };
type Favor = 'tomas' | 'prison' | 'wagon';
type Job = 'purse' | 'case' | 'cover' | 'return';
export type OpeningEntry =
  'expose' | 'records' | 'trade' | 'barricade' | 'escort' | 'watch' | 'mill' | 'impounded' | 'recovered';
export type Payroll = {
  evidence?: FamilyEvidence;
  entry?: OpeningEntry;
  guardTrade?: boolean;
  booking?: {
    ticks: number;
    postTicks: number;
    guard: Point;
    payKey: 'marcus' | 'clerk';
  };
  reachTicks?: number;
  reachFrom?: Point;
  contested?: boolean;
  trappedPay?: boolean;
  trappedPrison?: boolean;
  wagon: Point;
  tomas: Point;
  clerk: Point;
  rook: Point;
  escort: Point;
  prison: Point;
  marcus: Point;
  gold: number;
  purses: number;
  tomasGold: number;
  watchGold: number;
  intakeGold: number;
  caseOwner: 'clerk' | 'tomas' | 'player' | 'intake';
  taken: boolean;
  driving: boolean;
  delivered: boolean;
  impounded: boolean;
  captured: boolean;
  // A hold spends no new order. 54 is the last frame with both wrists bound.
  untieBy?: 'rook' | 'veyra';
  untieTicks?: number;
  booked?: boolean;
  // The clerk reached intake with the case. Tomas may have escaped empty-handed.
  caseFiled?: true;
  ally: boolean;
  paymentTicks?: number;
  favor: Favor | null;
  job: Job | null;
  covered: boolean;
  seized: boolean;
  inspecting: boolean;
  // Only an explicit press can start a reach. Null also disarms a held key after interruption.
  keyTicks: number | null;
  unlocking: number;
  readCase: boolean;
  readTicks?: number;
  witnessedPay: boolean;
  reportedPay: boolean;
  freed: boolean;
  completed: boolean;
  informed: boolean;
  inspectedLots?: number;
  brokenLots?: number;
  identified?: boolean;
  yardAlarm?: boolean;
  crewWait?: number;
  crewTicks?: number;
  crewStopped?: boolean;
  coverLot?: number;
  coverTicks?: number;
  forkClaim?: boolean;
  load: 'sealed' | 'open' | 'evidence' | 'passage';
  countLeft: number;
  counted: boolean;
  pursuit: number;
  riderX?: number;
  message: string;
  goal: string;
  // Fraction of an unconsumed simulation step in seconds.
  remainder: number;
};

export const payOffice = { x: -226, z: 1.8 };
// Only the army impounds its cart on the shoulder. The player's own
// delivery still goes straight to the pay office inside the reins' reach.
const impoundTurn = payOffice.x - 6;
const impoundOffset = 0.86;
function bend(x: number) {
  return Math.max(0, Math.min(1, (x - impoundTurn) / 6));
}
export function payCartBearing(wagon: Point) {
  const t = bend(wagon.x);
  const slope = wagon.z > payOffice.z ? impoundOffset * t * (1 - t) : 0;
  return Math.atan2(1, slope);
}
function impound(wagon: Point) {
  const speed = 1.05 * Math.sin(payCartBearing(wagon));
  wagon.x = Math.min(payOffice.x, wagon.x + speed * step);
  const t = bend(wagon.x);
  // Existing saves can be halfway along the old straight approach.
  const z = payOffice.z + impoundOffset * t * t * (3 - 2 * t);
  wagon.z += Math.max(-0.4 * step, Math.min(0.4 * step, z - wagon.z));
  return wagon.x >= payOffice.x;
}
const intake = { x: -223, z: -2.65 };
const intakeCorner = { x: -225, z: -4.45 };
const clerkSpeed = 1.25;
// Once Rook physically blocks the guard, Tomas can break into a full sprint.
const chasePace = 2.85;
const coveredPace = 3.25;
const chaseSpeed = (s: Payroll) => (s.covered ? coveredPace : chasePace);
const caseReach = 1.1;
const arrest = { x: -252, z: 0 };
const prisonStart = { x: -232, z: -1.5 };
const prisonSpeed = 0.45;
// At the gate the clerk hangs the case on the street side of the van.
// The rider can reach it without squeezing between the van and the clerk.
export const intakeRail = { x: prisonGate.x, z: prisonGate.z + 0.59 };
export const intakeDesk = { x: intakeRail.x - 0.24, z: intakeRail.z - 0.52 };
export function intakeCase(s: Payroll) {
  return s.booking ? riversideYard.intakeRail : s.prison.x >= prisonGate.x ? intakeRail : intake;
}
export const westCrossing = { x: -238, z: -1.9 };
const safeHouse = { x: -252, z: -1.9 };
const roadTurn = { x: -221.1, z: 0 };
export const shipmentFork = { x: -187, z: -9 };
export function forkLead(s: Payroll, p: Point) {
  return (
    s.informed &&
    !s.booking &&
    !s.forkClaim &&
    !s.driving &&
    s.load === 'sealed' &&
    !s.inspectedLots &&
    p.z < 3 &&
    p.z > -18 &&
    p.x > -229
  );
}
export const warehouseGate = { x: -221.1, z: 5.5 };
export const yardTurn = { x: -221.1, z: 16.4 };
export const warehouseApproach = { x: -230.7, z: 16.4 };
export const warehouseLoad = { x: -230.7, z: 15 };
// Set the side lots back so even a tight eastbound tow clears their front rims.
export const yardLots = [warehouseLoad, { x: -226.9, z: 14.86 }, { x: -224.1, z: 14.86 }];
export const witnessPost = { x: warehouseLoad.x + 2.35, z: warehouseLoad.z + 5.55 };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

// Keep object identity stable for the duration of a pointer stroke.
const marketYard = {
  intakeRail, intakeDesk, warehouseGate, yardTurn, warehouseApproach, warehouseLoad,
  yardLots, roadTurn,
};
const moved = (p: Point) => district(p.x, p.z);
const districtLots = yardLots.map(moved);
const riversideYard = {
  intakeRail: moved(intakeRail),
  intakeDesk: moved(intakeDesk),
  warehouseGate: moved(warehouseGate),
  yardTurn: moved(yardTurn),
  warehouseApproach: moved(warehouseApproach),
  warehouseLoad: districtLots[0],
  yardLots: districtLots,
  roadTurn: moved(roadTurn),
};
export function payrollYard(s: Payroll) {
  return s.booking ? riversideYard : marketYard;
}

// Three workers precede Marcus. Each passes the desk for a search, an inventory
// and a transfer to the inner guard. The same clock runs before and after the pledge.
const searchTicks = 25 * 60;
export const bookingTicks = 4 * searchTicks;
export const marchTicks = 8 * 60;
export function arrivalsLeft(s: Payroll) {
  return s.booking ? Math.max(0, 3 - Math.floor(s.booking.ticks / searchTicks)) : 0;
}
export function bookingPhase(s: Payroll) {
  if (!s.booking) return;
  if (s.freed) return 'released';
  if (s.booking.ticks >= bookingTicks) return 'secured';
  if (s.guardTrade && s.load === 'passage') return 'claim';
  return 'waiting';
}
function secureMarcus(s: Payroll) {
  // The hook key at the grain barrier opens the chain. The hidden pay key
  // remains with Marcus until the clerk searches him.
  s.booking!.payKey = 'clerk';
  s.message = 'The inner gate closed. Marcus is in holding. The clerk logged his pay key.' +
    (s.guardTrade && s.load === 'passage' ? ' Keep your gold. The load can still go to the mill.' : '');
}
export function startBooking(s: Payroll, secondsAtGate: number) {
  if (!Number.isFinite(secondsAtGate) || s.booking || s.freed || (s.entry !== 'trade' && s.entry !== 'records')) return;
  if (s.entry === 'trade') s.guardTrade = true;
  const elapsed = Math.floor(Math.max(0, secondsAtGate) * 60);
  s.booking = {
    ticks: Math.min(bookingTicks, elapsed),
    postTicks: Math.min(marchTicks, Math.max(0, elapsed - bookingTicks)),
    guard: district(-215.15, -12),
    payKey: 'marcus',
  };
  if (bookingPhase(s) === 'secured') secureMarcus(s);
  else if (s.guardTrade)
    s.message = 'The escort has the chain key. Bring the seal and 2 gold before they search Marcus.';
  s.goal = payrollObjective(s)[0];
}

// A mark taken from the load identifies the shipment only with the manifest.
// Reading Tomas's copy counts while he still has it.
function hasManifest(s: Payroll) {
  return (
    s.entry === 'expose' ||
    s.caseOwner === 'player' ||
    (s.caseOwner === 'tomas' && s.readCase && !s.captured)
  );
}

export function payrollOutcome(s: Payroll): 'verified' | 'passage' | 'intercept' | undefined {
  if (s.forkClaim) return 'intercept';
  if (s.load === 'passage' && bookingPhase(s) !== 'claim') return 'passage';
  if (s.load === 'evidence' && hasManifest(s)) return 'verified';
}

// Reading the case proves the number. Only its free holder can countersign
// a gate release. A list recovered from the clerk cannot replace that person.
export function caseWitness(s: Payroll) {
  if (s.entry === 'expose' && s.crewTicks === undefined) return 'Marcus’s witness';
  if (!s.entry && s.caseOwner === 'tomas' && s.readCase && !s.captured && !s.booked) return 'Tomas';
}

// Use the nearest part of the route, so players can enter from the back,
// turn around or ride past a post without having to hit hidden checkpoints.
export function offCenterAtGate(p: Point, warehouseGate = marketYard.warehouseGate) {
  const dx = Math.abs(p.x - warehouseGate.x);
  return Math.abs(p.z - warehouseGate.z) < 1.3 && dx > 1.55 && dx < 3.3;
}
export const yardArea = { x: -227, z: 16.5, width: 16, depth: 7 };
export function payrollArea(s: Payroll) { return s.booking ? riversideArea : yardArea; }
const riversideArea = { ...yardArea, ...moved(yardArea) };
// Enter through the street mouth before aiming for a caller behind the warehouses.
// The local obstacle solver still steers around people at each bend.
const hitchExit = { x: -246.2, z: 1.45 };
const carriageLane = { x: -232.2, z: 1.6 };
// Arrive on the west side so a witness at the gate can hold his ground.
const gateMouth = { x: warehouseGate.x - 0.8, z: warehouseGate.z - 1.9 };
export function yardRecall(mare: Point, caller: Point): Point | undefined {
  if (
    caller.z < warehouseGate.z - 0.3 ||
    caller.z > yardArea.z + yardArea.depth / 2 ||
    Math.abs(caller.x - yardArea.x) > yardArea.width / 2 ||
    mare.x < -257 ||
    mare.x > yardTurn.x + 4 ||
    mare.z < -3
  )
    return;
  // The two westbound footpaths are too narrow for the mare to turn.
  if (mare.x < -247.5 && mare.z > 2.65 && mare.z < 7.2) return hitchExit;
  if (mare.x < -235 && mare.z < 7.2) return carriageLane;
  if (mare.x < warehouseGate.x - 1.7 && mare.z < warehouseGate.z + 1.7) return gateMouth;
  if (caller.z > 14 && mare.z < yardTurn.z - 1.6) return yardTurn;
}
export function searchingYard(s: Payroll, p: Point) {
  const yardArea = payrollArea(s);
  return (
    s.informed &&
    !(s.guardTrade && needsList(s)) &&
    s.load === 'sealed' &&
    !s.identified &&
    Math.abs(p.x - yardArea.x) <= yardArea.width / 2 &&
    Math.abs(p.z - yardArea.z) <= yardArea.depth / 2
  );
}

export function warehouseTarget(s: Payroll, p: Point): Point | undefined {
  const { warehouseGate, yardTurn, roadTurn, warehouseApproach } = payrollYard(s);
  if (!s.informed || s.load === 'passage') return;
  if (offCenterAtGate(p, warehouseGate)) return warehouseGate;
  if (searchingYard(s, p)) return;
  const offLane = Math.abs(p.x - yardTurn.x) > 1.1;
  if (s.load === 'evidence' || needsList(s)) {
    if (hasManifest(s)) return;
    if (p.z > roadTurn.z + 13 && offLane) return yardTurn;
    if (p.z > warehouseGate.z + 1) return warehouseGate;
    if (p.z > roadTurn.z + 1.4) return roadTurn;
    return s.caseOwner === 'tomas' ? s.tomas : s.caseOwner === 'intake' ? intakeCase(s) : s.clerk;
  }
  const last = s.load === 'sealed' && !s.identified ? yardTurn : warehouseApproach;
  if (p.z >= roadTurn.z + 14.6 && p.x < roadTurn.x - 2.9) return last;
  if (p.z < roadTurn.z + 3 && offLane) return roadTurn;
  if (p.z < warehouseGate.z - 1) return warehouseGate;
  if (p.z < yardTurn.z - 0.6) return yardTurn;
  return last;
}

export function needsList(s: Payroll) {
  return (
    (s.entry === 'records' || !!s.guardTrade) && s.caseOwner === 'intake' && s.load === 'sealed'
  );
}

// The witness can already prove the shipment. Intake is an optional stop
// for riders who saw Mum’s number and still have the sealed crate.
export function canReadCase(s: Payroll) {
  return (
    s.entry === 'expose' &&
    s.load === 'sealed' &&
    s.caseOwner === 'intake' &&
    s.evidence?.sources.kitchen === serviceNumber &&
    s.evidence.sources.case === undefined &&
    !s.evidence.decision &&
    !hasFamilyProof(s.evidence)
  );
}

const clerkStart = { x: -249, z: -2.3 };
export const familyMatch = `Service ${serviceNumber} matches Mum’s copy. Helena sent Tomas to serve in your place.`;
export const serviceSlip = { x: -227.4, z: -3.35 };
export function familyContact(s: Payroll): Point {
  switch (s.entry) {
    case 'barricade':
    case 'escort':
      return { x: -226, z: -0.98 };
    case 'expose':
    case 'trade':
    case 'records':
      return { x: -234, z: 2.8 };
    default:
      return { x: -258.15, z: 3.3 };
  }
}
function familyLead(s: Payroll) {
  return (
    s.informed &&
    !s.forkClaim &&
    !s.driving &&
    s.load === 'sealed' &&
    s.evidence?.sources.kitchen === serviceNumber &&
    !s.evidence.decision
  );
}
export function canReadSlip(s: Payroll) {
  return familyLead(s) && !hasFamilyProof(s.evidence!) && !s.evidence!.sources.slip;
}
export function canBargain(s: Payroll) {
  return familyLead(s) && hasFamilyProof(s.evidence!);
}
const firstGoal = 'Free Marcus. Steal 8 gold to pay Captain Rook.';
const leads = {
  expose: 'Marcus named a Watch guard who can identify the shipment at the crate.',
  records: 'The guard lets you into army intake. Take the prison list to the weapons crate.',
  trade: 'The guard wants a sealed shipment for Marcus’s release.',
  barricade: 'Your neighbors will help at South Hollow. Find the weapons first.',
  escort: 'Deliver weapons to the army and its clerk will let the families through.',
  watch: 'The Watch received your grain. They can stop the inspector on the army road.',
  impounded: 'The patrol has the grain. Find proof or sell the weapons without help.',
  recovered: 'Keep the bell quiet. Half the grain buys one crossing at South Hollow.',
  mill: 'The mill received your grain. Bring the full weapons load for 8 gold and a free ferry.',
};
const listGoal = 'Collect the prison list at army intake.';
const warehouseGoal = 'Follow the prison cart through the striped gate to the warehouse.';
export function newPayroll(
  entry?: OpeningEntry,
  gold = 4,
  evidence?: FamilyEvidence,
  fromStreet = false,
  leadSource?: 'guard' | 'marcus',
  turn?: Parameters<typeof lanes>[0],
  escaped = false,
  escapeAge = Infinity,
): Payroll {
  const rescued = escaped && !!entry && entry !== 'trade';
  const departing = fromStreet && !entry;
  const state: Payroll = {
    ...(evidence && { evidence: structuredClone(evidence) }),
    entry,
    ...(entry === 'trade' && leadSource === 'guard' && { guardTrade: true }),
    wagon: { x: -254, z: 1.8 },
    tomas: { x: -255.6, z: -1.55 },
    clerk: { ...clerkStart },
    rook: { x: -238, z: -1 },
    escort: escortAt(0),
    prison: { ...(entry ? prisonGate : departing ? arrest : prisonStart) },
    marcus: departing ? { ...arrest } : { x: -233, z: -1.15 },
    gold,
    purses: entry ? 0 : 3,
    tomasGold: 0,
    watchGold: 0,
    intakeGold: 0,
    caseOwner: entry ? 'intake' : 'clerk',
    taken: false,
    driving: false,
    delivered: false,
    impounded: false,
    captured: false,
    ally: false,
    favor: null,
    job: null,
    covered: false,
    seized: false,
    inspecting: false,
    keyTicks: null,
    unlocking: 0,
    readCase: false,
    witnessedPay: false,
    reportedPay: false,
    freed: rescued,
    ...(rescued &&
      entry === 'expose' &&
      escapeAge < 10.42 && {
        crewWait: Math.ceil((10.42 - escapeAge) * 60),
      }),
    completed: rescued,
    informed: !!entry,
    load: 'sealed',
    countLeft: 0,
    counted: false,
    pursuit: 0,
    message: entry ? leads[entry] : 'The army is taking Marcus away. Rook can stop his wagon.',
    goal: firstGoal,
    remainder: 0,
  };
  if (departing && turn) {
    state.contested = true;
    state.marcus.x -= 1.1;
    state.marcus.z += 0.35;
    const block = lanes(turn);
    // Guard the wagon's outer wheel, clear of the family at the counter.
    if (block.pay || block.prison) state.escort = escortAt(escortWalk);
    if (block.pay) state.trappedPay = true;
    if (block.prison) state.trappedPrison = true;
  }
  if (rescued && (entry === 'expose' || entry === 'records'))
    state.message =
      entry === 'expose'
        ? 'Marcus reached his witness. Find the marked load in the yard.'
        : 'Marcus is hiding. Get the loading list from the intake clerk.';
  if (state.guardTrade)
    state.message = 'The guard demands the prison list and 2 gold to release Marcus.';
  if (entry) state.goal = payrollObjective(state)[0];
  return state;
}

const guardDrawn = 'The guard took the bait. Tomas is after the clerk.';
const paymentReach = 1.5;

const reachTicks = 45;
const step = 1 / 60;
const releaseTicks = 36;
const lastReachX = prisonGate.x - prisonSpeed * step * reachTicks;

function shieldStep(rook: Point, escort: Point, clearedAt?: number) {
  const side = rook.x >= escort.x ? 1 : -1;
  const x = escort.x + side * 1.22;
  const clear = clearedAt !== undefined && clearedAt > Math.max(x, escort.x) + 1.4;
  walk(rook, { x, z: clear ? 3.5 : Math.min(0.42, escort.z + 0.45) }, 1.75);
  return distance(rook, escort) <= 1.36;
}

function flankStep(escort: Point, clerk: Point) {
  walk(escort, { x: Math.max(-244.5, clerk.x - 1), z: 0.6 }, 1.72);
}

// Even a straight sprint must beat the clerk's remaining walk around the bend.
// Count the last partial step on each leg so a close interception stays legal.
function clerkEscaped(s: Payroll) {
  if (s.caseOwner !== 'clerk') return s.caseOwner === 'intake';
  if (s.clerk.x < -236) return false;
  const ticks = (a: Point, b: Point) => Math.ceil(distance(a, b) / (step * clerkSpeed));
  const left =
    s.clerk.x < intakeCorner.x
      ? ticks(s.clerk, intakeCorner) + ticks(intakeCorner, intake)
      : ticks(s.clerk, intake);
  // Allow a signal as Rook closes. First discard cases even a clear
  // sprint cannot catch, and skip detailed pursuit with room to spare.
  const shielding = s.ally && s.favor === 'tomas' && !s.captured;
  const gap = distance(s.tomas, intake) - caseReach;
  if (!shielding) return gap > left * step * chaseSpeed(s);
  if (gap > left * step * coveredPace) return true;
  if (gap + distance(intakeCorner, intake) < (left - 1) * step * chasePace) return false;
  // At the bend Tomas follows the moving case. Test only close calls.
  // The clerk files before Tomas moves on the last step.
  const carrier = { ...s.clerk },
    runner = { ...s.tomas };
  const rook = { ...s.rook },
    escort = { ...s.escort };
  let covered = s.covered;
  for (let tick = 0; tick < left; tick++) {
    const target = carrier.x < intakeCorner.x ? intakeCorner : intake;
    if (walk(carrier, target, clerkSpeed) && target === intake) return true;
    if (walk(runner, carrier, covered ? coveredPace : chasePace, caseReach)) return false;
    if (!covered) {
      if (tick >= (s.paymentTicks ?? 0)) covered = shieldStep(rook, escort);
      if (!covered) flankStep(escort, carrier);
    }
  }
  return true;
}

function sparePurse(s: Payroll) {
  return (
    !s.freed &&
    !s.captured &&
    !s.tomasGold &&
    !s.delivered &&
    !s.impounded &&
    !s.driving &&
    s.purses > 1
  );
}

function secondPurse(s: Payroll) {
  return sparePurse(s) && (!s.job || (s.job === 'cover' && s.favor === 'tomas' && clerkEscaped(s)));
}

// One glance per four seconds of travel. A stopped column pauses the cycle.
export function jailerTurn(s: Payroll): number {
  if (s.freed || s.inspecting || s.prison.x < prisonStart.x || s.prison.x >= prisonGate.x) return 0;
  const phase = ((s.prison.x - prisonStart.x) / prisonSpeed) % 4;
  const t = Math.max(0, Math.min(1, (phase - 2.6) / 0.4, (4 - phase) / 0.4));
  return t * t * (3 - 2 * t);
}

export function jailerWatching(s: Payroll): boolean {
  return jailerTurn(s) >= 0.5;
}

export function keyProgress(s: Payroll): number {
  return (s.keyTicks ?? 0) / reachTicks;
}

export function releaseTime(s: Payroll): number {
  return s.freed ? (s.unlocking > 0 ? (releaseTicks - s.unlocking) * step : 2) : 0;
}

function behindWagon(s: Payroll, p: Point): boolean {
  return (
    s.prison.x >= prisonStart.x &&
    s.prison.x < prisonGate.x &&
    p.x < s.prison.x - 0.65 &&
    distance(p, s.prison) <= 2.5
  );
}

function spotted(s: Payroll) {
  s.keyTicks = null;
  s.message = 'The jailer spotted you. Marcus missed the key.';
}

type Offer = { key: string; label: string; target: Point; hold?: true; detail?: string };
type Choice = Offer & { accept: () => void };

function hire(s: Payroll, p: Point) {
  s.ally = true;
  s.witnessedPay = s.clerk.x < intake.x && distance(s.clerk, p) < 5;
  s.message = 'Rook’s men turn against the escort. They’ll cover one move.';
}

function atCrossing(s: Payroll) {
  return distance(s.marcus, westCrossing) < 0.25;
}

function release(s: Payroll) {
  s.message =
    s.inspecting && s.counted ? 'The jailer turns the key.' : 'The key turns in the lock.';
  s.freed = s.completed = true;
  s.unlocking = releaseTicks; // 0.6 s for the key turn, latch and grille to clear his wrist.
  s.keyTicks = null;
  s.inspecting = false;
  s.countLeft = 0;
}

// The hinged lid closes the kitchen side. The loose cord hangs over the back rail.
function purseSide(s: Payroll, p: Point) {
  const x = p.x - s.wagon.x,
    z = p.z - s.wagon.z;
  return (
    (x <= -1 && x >= -2.35 && Math.abs(z) <= 0.8) ||
    (Math.abs(x + 0.38) <= 0.95 && z <= -0.8 && z >= -1.75)
  );
}

function pocket(s: Payroll, p: Point) {
  s.taken = true;
  s.riderX = p.x;
  s.purses--;
  s.gold += 8;
  s.message = 'You stole 8 gold.';
}

export function cancelReach(s: Payroll) {
  if (s.reachTicks === undefined) return;
  delete s.reachTicks;
  delete s.reachFrom;
  s.message = 'The cord slipped free. The purse is still on the wagon.';
}

// The jailer stands on the rear step, off the wagon's centreline.
export function jailerPost(s: Payroll): Point {
  return { x: s.prison.x - 0.97, z: s.prison.z - 0.63 };
}

function canUntie(s: Payroll, p: Point) {
  return (
    s.captured && distance(p, s.tomas) <= 2.5 && (s.covered || distance(s.escort, s.tomas) > 2.5)
  );
}

function stopUntying(s: Payroll) {
  delete s.untieBy;
  delete s.untieTicks;
}

// Each tick still belongs to the contested street. Walking away, losing
// cover or releasing E interrupts the pull before custody changes.
function pullCord(s: Payroll, p: Point, facing?: number) {
  if (!s.untieBy) return;
  const rook = s.untieBy === 'rook';
  if (!canUntie(s, p) || (rook && (!s.covered || s.favor !== 'tomas'))) {
    stopUntying(s);
    return;
  }
  const range = distance(rook ? s.rook : p, s.tomas);
  const tick = s.untieTicks ?? 0;
  const square =
    facing === undefined ||
    Math.cos(facing - Math.atan2(s.tomas.x - p.x, s.tomas.z - p.z)) >= Math.cos(0.04);
  if (rook ? range > 0.96 || range < 0.73 : !square || Math.abs(range - 0.82) > 0.012) {
    if (tick >= 18) stopUntying(s);
    else if (rook && range < 1.4) s.untieTicks = tick + 1;
    return;
  }
  if (tick < 54) {
    s.untieTicks = tick + 1;
    return;
  }
  stopUntying(s);
  s.captured = false;
  s.job = 'return';
  s.message = s.booked
    ? 'Tomas is free, but the clerk struck his name. He cannot sign for the mill or the gate.'
    : 'Tomas is free. He can still vouch for the load.';
}

function sealRisk(s: Payroll) {
  return crewInYard(s) && s.coverLot === undefined
    ? 'Break seal · porter covers one mistake'
    : 'Break seal · risk road clearance';
}

function canCallCrew(s: Payroll, p: Point) {
  return (
    s.entry === 'expose' &&
    s.freed &&
    !s.crewWait &&
    s.crewTicks === undefined &&
    s.load === 'sealed' &&
    !s.yardAlarm &&
    distance(p, warehouseGate) <= 3.65
  );
}

export function crewInYard(s: Payroll) {
  return s.crewTicks !== undefined && yardCrew(s.crewTicks / 60).porter.z >= 14.6;
}

function choices(s: Payroll, p: Point): Choice[] {
  const offers: Choice[] = [];
  if (s.reachTicks !== undefined || payrollOutcome(s)) return offers;
  function add(key: string, label: string, target: Point, accept: () => void, hold?: true) {
    if (!offers.some((a) => a.key === key)) offers.push({ key, label, target, accept, hold });
  }
  const near = (q: Point) => distance(p, q) <= 2.5;
  const { warehouseGate, warehouseLoad, yardLots, roadTurn } = payrollYard(s);
  if (s.booking && bookingPhase(s) === 'claim') {
    if (distance(p, s.booking.guard) <= 1.55 && s.gold >= 2)
      add('KeyE', 'Hand the claim and 2 gold to the escort', s.booking.guard, () => {
        s.gold -= 2;
        s.intakeGold += 2;
        s.freed = s.completed = true;
        s.message = 'The escort takes 2 gold and unlocks the chain. Marcus leaves with the pay key.';
      });
    return offers;
  }
  const open = !s.delivered && !s.impounded;
  const atGate = s.prison.x >= prisonGate.x;
  if (s.driving) {
    add('KeyQ', 'Release the reins', s.wagon, () => {
      s.driving = false;
      s.message = s.seized
        ? 'Rook holds the wagon for you.'
        : 'The load stays here. The escort can take it back.';
    });
  } else {
    if (canCallCrew(s, p))
      add(
        'KeyQ',
        'Call Marcus to cover a broken seal · give up his gate witness',
        warehouseGate,
        () => {
          s.crewTicks = 0;
          s.message =
            'Marcus: “Follow us. She can cover one mistake, but she can’t sign at the gate.”';
        },
      );
    if (canReadSlip(s) && distance(p, serviceSlip) <= 1.48)
      add('KeyG', 'Compare Tomas’s slip to Mum’s copy', serviceSlip, () => {
        if (discoverEvidence(s.evidence!, 'slip', serviceNumber)) s.message = familyMatch;
      });
    if (canBargain(s) && distance(p, familyContact(s)) <= 1.6)
      add('KeyG', 'Ask Mum for a pilot · keep 417 secret', familyContact(s), () => {
        if (decideEvidence(s.evidence!, 'bargain', 'helena'))
          s.message =
            'Mum: “Deliver to the mill or army. Protect my courier on the South Hollow road.”';
      });
    if (forkLead(s, p) && near(shipmentFork)) {
      add('KeyE', 'Guard Sabina’s shipment · give up the yard evidence', shipmentFork, () => {
        s.forkClaim = true;
        s.message = 'Sabina wants this cart at the mill. The army will buy it here.';
      });
      return offers;
    }
    const searching = searchingYard(s, p);
    if (searching) {
      const index = yardLots.findIndex(
        (lot) => p.z >= roadTurn.z + 14.6 && Math.abs(p.x - lot.x) < 1.4 && near(lot),
      );
      if (index < 0) return offers;
      const lot = yardLots[index];
      const bit = 1 << index;
      const contents =
        index === 1 ? 'Parallel lines mean canvas' : 'The chevron marks brass spools';

      add('KeyQ', 'Read freight stamp quietly', lot, () => {
        s.inspectedLots = (s.inspectedLots ?? 0) | bit;
        if (index === 0) {
          s.identified = true;
          s.message = hasManifest(s)
            ? 'The prison list matches this lot. Army steel.'
            : 'Crossed blades. The porter nods. Army steel.';
        } else s.message = contents + '. Look for strokes crossing in the middle.';
      });
      if (index !== 0 && !((s.inspectedLots ?? 0) & bit)) {
        add('KeyE', sealRisk(s), lot, () => {
          s.inspectedLots = (s.inspectedLots ?? 0) | bit;
          s.brokenLots = (s.brokenLots ?? 0) | bit;
          if (crewInYard(s) && s.coverLot === undefined) {
            s.coverLot = index;
            s.coverTicks = 0;
            s.message =
              contents + '. The porter covers the damage. One more break costs your road papers.';
            return;
          }
          s.yardAlarm = true;
          s.message =
            contents + '. Broken wax voids road papers. Look for strokes crossing in the middle.';
        });
      }
      if (index !== 0) return offers;
    }
    if (s.informed && p.z >= roadTurn.z + 14.6 && near(warehouseLoad) && !(s.guardTrade && needsList(s))) {
      if (s.load === 'sealed') {
        add(
          'KeyE',
          searching ? sealRisk(s) : 'Order the crew to open the crate',
          warehouseLoad,
          () => {
            s.identified = true;
            s.inspectedLots = (s.inspectedLots ?? 0) | 1;
            s.load = 'open';
            s.message = s.guardTrade && bookingPhase(s) === 'secured'
              ? 'Too late for a release. Match the list to prove the shipment.'
              : s.guardTrade
              ? 'The guard wants 2 gold and a sealed crate. You can still take proof instead.'
              : s.entry === 'trade'
                ? 'A broken seal costs Marcus his release. Reseal it or take proof.'
                : s.entry === 'records' && hasManifest(s)
                  ? 'The crate number is on your list. Compare the two or seal the crate.'
                  : s.entry === 'expose'
                    ? 'The witness recognizes the signature. Take proof or reseal for the mill.'
                    : s.entry
                      ? 'The prison list is on a weapons crate. Take proof or sell it sealed.'
                      : 'The crew will hide Marcus only if you leave the number secret.';
          },
        );
      } else if (s.load === 'open') {
        add(
          'KeyE',
          s.entry === 'expose'
            ? 'Match the witness’s list · get proof'
            : hasManifest(s)
              ? 'Match the docket to the case'
              : 'Read number · find the case',
          warehouseLoad,
          () => {
            s.load = 'evidence';
            s.message = s.entry
              ? s.entry === 'expose'
                ? 'The witness confirms it. The army counted prisoners as weapons.'
                : hasManifest(s)
                  ? 'The prison list matches the crate. The Watch will accept this proof.'
                  : 'Check the shipping number against the prison list at intake.'
              : hasManifest(s)
                ? 'The numbers match. The army signed for these weapons. Marcus stays in hiding.'
                : 'You have the loading number. The crew refuses Marcus passage.';
          },
        );
        if (s.guardTrade && s.gold < 2) return offers;
        if (s.guardTrade && bookingPhase(s) === 'secured') return offers;
        const seal = s.booking && s.guardTrade
          ? 'Reseal for a release claim · 2 gold at the escort'
          : s.guardTrade
          ? 'Reseal · pay 2 gold to free Marcus'
          : s.entry === 'trade'
            ? 'Reseal crate · free Marcus'
            : s.entry
              ? 'Reseal · mill pays 8 gold'
              : 'Reseal crate · safe passage for Marcus';
        add('KeyQ', seal, warehouseLoad, () => {
          s.load = 'passage';
          if (s.booking && s.guardTrade) {
            s.message = 'Take the sealed claim to the escort before the inner gate closes. Pay 2 gold there.';
            return;
          }
          if (s.guardTrade) {
            s.gold -= 2;
            s.intakeGold += 2;
          }
          if (s.entry === 'trade') s.freed = s.completed = true;
          s.message = s.entry
            ? s.guardTrade
              ? 'The guard takes 2 gold and releases Marcus.'
              : s.entry === 'trade'
                ? 'The guard accepts the seal and releases Marcus.'
                : s.freed
                  ? 'Marcus is free. The mill will buy the sealed cargo.'
                  : 'The mill will buy the sealed cargo. Marcus remains in prison.'
            : 'The crew keeps the docket. Marcus leaves under merchant protection.';
        });
      }
      return offers;
    }
    // These openings arrive after the convoy. Only the records clerk remains.
    if (s.entry) {
      if (canReadCase(s) && near(intakeCase(s)))
        add('KeyE', `Check Mum’s ${serviceNumber} with the clerk`, intakeCase(s), () => {
          s.caseOwner = 'player';
          s.message = 'The witness is waiting at the crate.';
        });
      if (needsList(s) && distance(p, intakeCase(s)) <= caseReach)
        add('KeyE', 'Take the prison list from the clerk', intakeCase(s), () => {
          s.caseOwner = 'player';
          s.message = s.guardTrade && bookingPhase(s) === 'secured'
            ? 'Marcus is in holding. Find the weapons crate for proof.'
            : s.guardTrade
            ? 'Find the weapons crate. Seal a claim or take proof instead.'
            : 'Marcus is listed as cargo. Match the number on the weapons crate.';
        });
      // Taking a cargo list is not consent to investigate the crossed-out number.
      if (
        (s.entry === 'records' || s.guardTrade) &&
        s.caseOwner === 'player' &&
        familyLead(s) &&
        !hasFamilyProof(s.evidence!) &&
        near(intakeCase(s))
      )
        add('KeyQ', 'Compare the crossed number with Mum’s copy', intakeCase(s), () => {
          s.readCase = true;
        });
      if (s.load === 'evidence' && s.caseOwner === 'intake' && near(intakeCase(s)))
        add('KeyE', 'Match the docket to the prison list', intakeCase(s), () => {
          s.caseOwner = 'player';
          s.message = 'The army counted prisoners as weapons. The Watch will accept this proof.';
        });
      return offers;
    }
    // A live inspection has priority over incidental conversations in the
    // same reach circle, especially when Tomas brings the case to the cart.
    // The guard holds the key at the rear axle. A horse can reach him
    // before its chest clears the cart, especially after a long count.
    const key = jailerPost(s);
    if (s.inspecting && (near(key) || near(s.prison))) {
      add('KeyE', 'Order the jailer to unlock Marcus', key, () => release(s));
    }
    if (canUntie(s, p)) {
      const covered = s.covered && s.favor === 'tomas';
      add(
        'KeyE',
        covered ? 'Hold E · Rook frees Tomas' : 'Hold E · Untie Tomas',
        s.tomas,
        () => {
          if (s.untieBy) return;
          s.untieBy = covered ? 'rook' : 'veyra';
          s.untieTicks = 0;
          s.keyTicks = null;
        },
        true,
      );
    }
    if (s.freed && !s.informed && atCrossing(s) && near(s.marcus)) {
      add('KeyE', 'Hear Marcus out', s.marcus, () => {
        s.informed = true;
        s.message =
          '“They put my name on a weapons shipment. East, through the teal flags, behind the warehouse.”';
      });
    }
    // At the crossing, Rook and Tomas can both be within reach. A rider
    // returning with the docket should never pay Rook instead of matching it.
    if (s.load === 'evidence' && !hasManifest(s)) {
      const tomas = s.caseOwner === 'tomas';
      const holder = tomas ? s.tomas : s.caseOwner === 'intake' ? intakeCase(s) : s.clerk;
      if (near(holder) && (!tomas || !s.captured)) {
        add('KeyE', tomas ? 'Match docket with Tomas' : 'Take case · match docket', holder, () => {
          if (tomas) s.readCase = true;
          else s.caseOwner = 'player';
          s.message = 'The loading number matches the signed manifest. Marcus stays in hiding.';
        });
      }
    }
    if (near(s.tomas) && s.caseOwner === 'tomas' && !s.readCase && !s.captured) {
      add('KeyE', 'Read the case with Tomas', s.tomas, () => {
        s.readCase = true;
        s.readTicks = 69;
        s.message = 'Marcus is listed as a volunteer. Tomas keeps the original.';
      });
    }
    if (
      distance(s.rook, p) <= paymentReach &&
      !s.ally &&
      s.gold >= 8 &&
      !offers.some((a) => a.key === 'KeyE')
    ) {
      const pay = () => {
        s.gold -= 8;
        s.watchGold += 8;
        s.paymentTicks = 24;
        hire(s, p);
      };
      if (!s.freed && !atGate && !s.inspecting) {
        add('KeyE', 'Pay Rook 8 · Stop Marcus’s wagon', s.rook, () => {
          pay();
          s.favor = 'prison';
          s.message = 'Rook takes 8 gold. Follow him to the prisoners.';
        });
        add('KeyQ', 'Pay Rook 8 · Save his order for later', s.rook, pay);
      } else {
        add('KeyE', 'Pay Rook 8 · Choose one order', s.rook, pay);
      }
    }
    if (s.caseOwner === 'clerk' && near(s.clerk)) {
      add('KeyE', 'Cut off the clerk · take the case', s.clerk, () => {
        s.caseOwner = 'player';
        s.message = 'He gives up the case for a way out. The register names Marcus.';
      });
    }
    if (!s.freed && !s.inspecting && s.prison.x >= prisonStart.x && near(s.prison)) {
      if (hasManifest(s) && (s.caseOwner === 'player' || near(s.tomas))) {
        add('KeyE', 'Challenge the register with the case', s.prison, () => {
          s.inspecting = true;
          s.countLeft = 6;
          s.message = 'The names don’t match. The guard puts the key beside the register.';
        });
      } else if (s.tomasGold && !s.captured && near(s.tomas)) {
        add('KeyE', 'Tomas pays 8 for Marcus', s.tomas, () => {
          s.intakeGold += s.tomasGold;
          s.tomasGold = 0;
          release(s);
        });
      } else if (behindWagon(s, p) && (s.keyTicks !== null || s.prison.x < lastReachX)) {
        const alternate = s.job === 'case' || (s.caseOwner === 'tomas' && !s.captured);
        add(
          'KeyE',
          jailerWatching(s)
            ? alternate
              ? 'Jailer guards the key · Stay with Tomas'
              : 'Jailer watching · Wait for his turn'
            : alternate
              ? 'Hold to signal Marcus instead'
              : 'Hold to signal Marcus',
          key,
          () => {
            if (jailerWatching(s)) spotted(s);
            else s.keyTicks ??= 0;
          },
          true,
        );
      }
    }
    if (!s.informed && s.caseOwner === 'intake' && near(intakeCase(s))) {
      add('KeyE', 'Lift the case at intake', intakeCase(s), () => {
        s.caseOwner = 'player';
        s.message = 'The clerk filed the transfer agreement. Marcus is on the list.';
      });
    }
    if (open && near(s.wagon)) {
      if (!s.taken && s.purses > 1) {
        const blocked = s.contested && !purseSide(s, p);
        add(
          'KeyE',
          blocked ? 'Get behind the wagon · the lid blocks your reach' : 'Steal 8 gold for Rook',
          s.wagon,
          () => {
            if (!s.contested) return pocket(s, p);
            if (blocked) {
              s.message = 'The guard sees you at the lid. Circle behind the wagon.';
              s.pursuit = 4.5;
              return;
            }
            s.reachTicks = 0;
            s.reachFrom = { x: p.x, z: p.z };
            s.message = 'Pulling the cord · move to let go';
          },
        );
      }
      if (Math.abs(p.z) <= 2)
        add('KeyQ', 'Take the reins', s.wagon, () => {
          s.driving = true;
          s.message = 'Stay beside the team. Bring the load east to the Watch.';
        });
    }
  }

  if (s.ally && !s.favor && distance(s.rook, p) < 9) {
    function order(key: string, label: string, favor: Favor, target: Point) {
      add(key, label, target, () => {
        s.favor = favor;
        s.message = `Rook takes the order. ${label}.`;
      });
    }
    order(
      'Digit1',
      (!s.job || s.job === 'cover') && sparePurse(s) && clerkEscaped(s)
        ? 'Cover Tomas · second purse in reach'
        : 'Cover Tomas',
      'tomas',
      s.tomas,
    );
    if (!s.freed && !atGate && !s.inspecting)
      order('Digit2', 'Stop Marcus’s wagon', 'prison', s.prison);
    if (open && !s.driving) order('Digit3', 'Seize the wagon', 'wagon', s.wagon);
  } else if (!s.captured && distance(p, s.tomas) < 10) {
    if (secondPurse(s)) {
      add('Digit1', 'Tomas · second purse', s.wagon, () => {
        s.job = 'purse';
        s.message = 'Tomas goes for the far side. His purse is his to spend.';
      });
    }
    if ((!s.job || s.job === 'cover') && s.caseOwner === 'clerk' && !clerkEscaped(s)) {
      add('Digit2', 'Tomas · steal case', s.clerk, () => {
        s.job = 'case';
        s.message = s.covered
          ? 'Rook blocks the escort. Tomas is after the clerk.'
          : s.favor === 'tomas'
            ? 'Tomas is after the clerk. Rook is moving to block the escort.'
            : s.pursuit
              ? guardDrawn
              : 'Chalk marks an ambush ahead. Call him back or draw the guard away.';
      });
    }
    if (!s.job || s.job === 'case' || s.job === 'purse') {
      add('Digit3', s.job ? 'Recall Tomas' : 'Tomas · cover exit', s.tomas, () => {
        s.job = 'cover';
        s.message = 'Tomas breaks for the exit. The guard has to go around him.';
      });
    }
  }
  return offers;
}

export function payrollActions(s: Payroll, p: Point): Offer[] {
  return choices(s, p).map(({ key, label, target, hold }) => {
    const offer: Offer = { key, label, target, hold };
    if (key === 'KeyG' && target !== serviceSlip)
      offer.detail =
        'Give up the exemption and telling Marcus. Deliver to the mill or army and protect her courier.';
    if (target === payrollYard(s).warehouseLoad && key === 'KeyE' && s.load === 'open') {
      const witness = caseWitness(s);
      if (witness)
        offer.detail = `${witness} can sign a gate pass if you arm the Watch. Marcus ${!s.freed ? 'stays in custody' : s.entry ? 'is free' : 'must hide'}.`;
      else if (s.crewTicks !== undefined)
        offer.detail = 'The porter is covering the yard. No witness can sign at the gate.';
      else if (s.entry === 'records' || s.entry === 'trade' || !s.entry)
        offer.detail =
          'No witness to sign a gate pass. Keep the Watch at the gate or pay 8 gold to save both families and proof.';
    }
    return offer;
  });
}

function rookApproaching(s: Payroll): boolean {
  return s.favor === 'prison' && !s.counted && !s.freed && s.prison.x < prisonGate.x;
}

// Keep the pay wagon's reins and all squad orders available through Space.
export function focusedPayrollActions(s: Payroll, p: Point): Offer[] {
  const physical = payrollActions(s, p).filter((a) => !a.key.startsWith('Digit'));
  const first = physical.find(
    (a) => a.key === 'KeyE' && !(a.hold && a.target !== s.tomas && rookApproaching(s)),
  );
  const second = physical.find((a) => a.key === 'KeyQ');
  const focused = first ? [first] : [];
  if (second && (second.target !== s.wagon || s.driving || s.ally || s.freed)) focused.push(second);
  const family = physical.find((a) => a.key === 'KeyG');
  if (family) focused.push(family);
  return focused;
}

// Stop short of occupied targets. A job takes effect only on arrival.
function walk(a: Point, b: Point, speed: number, stop = 0) {
  const d = distance(a, b);
  if (d <= stop) return true;
  const move = Math.min(speed * step, d - stop);
  a.x += ((b.x - a.x) * move) / d;
  a.z += ((b.z - a.z) * move) / d;
  return d - stop <= move;
}

// Take the shoulder outside the pay wagon, then the inside of the striped
// gateway. Leave the middle of the lane free for the mounted rider and cart.
function walkToYard(s: Payroll) {
  const t = s.tomas;
  const turn = warehouseGate.x - 1.25;
  const bypass = 3.6 + impoundOffset;
  const shoulder = bypass + 0.5;
  let target: Point;
  if (t.z >= witnessPost.z) target = witnessPost;
  else if (t.z >= shoulder) target = { x: turn, z: witnessPost.z };
  else if (t.x < turn && t.z >= bypass) target = { x: turn, z: bypass };
  else if (t.z < bypass && t.x < turn) {
    // Go around whichever end is nearer. Leave a margin so crossing the
    // threshold doesn't depend on subtracting two rounded world positions.
    const dx = t.x - s.wagon.x;
    if (Math.abs(dx) < 2.45 && t.z < 2.6) {
      const clear = s.wagon.x + (dx < 0 ? -2.55 : 2.55);
      target = { x: t.z > 0.45 ? t.x : clear, z: Math.min(0.45, t.z) };
    } else target = { x: t.x, z: bypass };
  } else target = { x: turn, z: shoulder };
  walk(t, target, 1.85);
}

function advance(s: Payroll, p: Point) {
  if (s.coverTicks !== undefined && s.coverTicks < 90) s.coverTicks++;
  if (s.crewWait && --s.crewWait === 0) delete s.crewWait;
  if (s.crewTicks !== undefined && s.crewTicks < 900) {
    const next = yardCrew((s.crewTicks + 1) / 60);
    const occupied = (k: keyof typeof next) =>
      distance(next[k], p) < 0.7 &&
      distance(next[k], p) < distance(yardCrew(s.crewTicks! / 60)[k], p);
    if (occupied('marcus') || occupied('porter')) s.crewStopped = true;
    else {
      delete s.crewStopped;
      s.crewTicks++;
    }
  }
  if (s.booking && !s.freed) {
    if (s.booking.ticks === bookingTicks) {
      if (s.booking.postTicks < marchTicks) s.booking.postTicks++;
    } else if (++s.booking.ticks === bookingTicks) secureMarcus(s);
  }
  if (s.entry) return;
  const reaching = s.reachTicks !== undefined;
  if (s.reachTicks !== undefined) {
    if (
      !s.reachFrom ||
      distance(s.reachFrom, p) > 0.22 ||
      !purseSide(s, p) ||
      s.taken ||
      s.purses <= 1 ||
      s.delivered ||
      s.impounded
    )
      cancelReach(s);
    else if (++s.reachTicks >= 52) {
      delete s.reachTicks;
      delete s.reachFrom;
      pocket(s, p);
    }
  }
  // Keep the receipt stable while Marcus walks out under merchant protection.
  const result = payrollOutcome(s);
  if (result) {
    if (caseWitness(s) === 'Tomas') walkToYard(s);
    walk(s.marcus, result === 'passage' ? safeHouse : westCrossing, 1.45);
    return;
  }
  // The prison wagon can stop anywhere along the curb. Pass on the far side.
  const clerkTarget =
    s.clerk.x < -239
      ? { x: -239, z: -2.65 }
      : s.clerk.x < -236
        ? { x: -236, z: -4.45 }
        : s.clerk.x < intakeCorner.x
          ? intakeCorner
          : intake;
  if (
    s.clerk.x < intake.x &&
    walk(s.clerk, clerkTarget, s.clerk.x < -239 ? 1.15 : clerkSpeed) &&
    clerkTarget === intake
  ) {
    if (s.caseOwner === 'clerk') {
      s.caseOwner = 'intake';
      if (!s.entry) s.caseFiled = true;
      if (s.job === 'case' || (s.favor === 'tomas' && s.job === 'cover'))
        s.message = 'The clerk filed the case. Tomas can’t sign for the families.';
    }
    s.reportedPay = s.witnessedPay;
    if (s.reportedPay && s.counted && s.inspecting && s.countLeft > 3) {
      s.countLeft = 3;
      s.message = 'The clerk reported Rook. The count is being cut short.';
    }
  }
  if (!s.job && (p.x > -245 || s.clerk.x >= -239)) s.job = 'cover';
  // Cut back behind both the van and the inspection line before returning
  // to the road. A captor must take the same path with his prisoner.
  const rear = s.prison.x - 3.45;
  const crossing = s.caseOwner === 'tomas' && s.tomas.z < 0.05 && s.tomas.x > rear - 1;
  if (crossing && !s.readTicks && !(s.captured && s.covered)) {
    const z = s.tomas.x > rear + 0.1 ? -3.6 : 0.2;
    walk(s.tomas, { x: rear, z }, s.captured ? 1.02 : 1.85);
  } else if (s.captured) {
    // Keep the prisoner beside the van, clear of the mounted approach from the yard.
    const booked = { x: -223.25, z: 2.25 };
    const post = s.tomas.x < -223.3 ? { x: -223.3, z: 3.65 } : booked;
    if (!s.covered && walk(s.tomas, post, 1.02) && post === booked) {
      s.booked = true;
      s.intakeGold += s.tomasGold;
      s.tomasGold = 0;
      if (s.caseOwner === 'tomas') {
        s.caseOwner = 'intake';
        s.message =
          'The clerk booked Tomas and seized the case. Tomas can no longer sign for the families.';
      }
    }
  } else if (s.readTicks) {
    s.readTicks--;
  } else if (s.freed && (s.covered || s.informed) && caseWitness(s) === 'Tomas') {
    walkToYard(s);
  } else if (s.job === 'case') {
    if (s.caseOwner !== 'clerk') s.job = 'cover';
    else if (walk(s.tomas, s.clerk, chaseSpeed(s), caseReach)) {
      s.caseOwner = 'tomas';
      s.job = 'return';
      s.message =
        s.inspecting && s.counted
          ? 'Tomas has the case. Rook is holding the jailer for you.'
          : s.covered
            ? 'Tomas has the case. Rook is covering his retreat.'
            : 'Tomas has the case. The escort can still catch him.';
    }
  } else if (s.job === 'purse') {
    if (s.delivered || s.impounded || s.purses <= 1) s.job = 'cover';
    else if (walk(s.tomas, { x: s.wagon.x - 0.75, z: 0.7 }, 2.4) && !reaching) {
      s.tomasGold = 8;
      s.purses--;
      s.job = 'return';
      s.message = 'Tomas has eight. He’ll spend it to free Marcus.';
    }
  } else if (
    s.job === 'cover' &&
    s.ally &&
    s.favor === 'tomas' &&
    !s.freed &&
    s.caseOwner === 'clerk' &&
    s.tomas.x <= -236 &&
    !clerkEscaped(s)
  ) {
    // Use the clerk's route behind the cage as Rook closes. An order is
    // still needed to leave cover and take the case, and the clerk can escape.
    walk(s.tomas, { x: -236, z: -4.45 }, 1.85, 0.12);
  } else if (s.job) {
    // Cross the rider's line once near the ambush. Stay on the south
    // shoulder on both legs, leaving Marcus the north side on his way out.
    const forward = !s.freed && (s.job === 'return' || p.x > -238);
    // At intake the impounded payroll blocks the usual waiting spot.
    const margin = Math.min(1.7, 0.3 + (prisonGate.x - s.prison.x) * 0.5);
    const x = forward ? s.prison.x - margin : westCrossing.x;
    const lane = s.tomas.z < 1.1 && s.tomas.x < -239 ? -239 : x;
    // Step out of the shafts' path before rejoining the rider. The clerk
    // can beat Tomas to intake just as the pay wagon reaches his line.
    const along = s.tomas.x - s.wagon.x;
    const beside = along > -1.55 && along < (s.impounded || s.delivered ? 2.1 : 3.65);
    const outer = s.tomas.z >= s.wagon.z || (along > 2 && s.tomas.z >= 1.1);
    const shoulder = s.wagon.z + (outer ? 1.5 : -1.4);
    // With the register, clear the mounted lane behind the rider before
    // drawing level. A diagonal here puts the open page through the mare.
    const crossingLane =
      s.readCase &&
      s.caseOwner === 'tomas' &&
      !s.freed &&
      s.tomas.z < 1.2 &&
      s.tomas.z >= 0.05 &&
      s.tomas.x < p.x &&
      p.x - s.tomas.x < 3.5 &&
      Math.abs(p.z) < 0.9 &&
      !beside;
    const yielding = crossingLane || (beside && Math.abs(s.tomas.z - s.wagon.z) < 1.25);
    walk(s.tomas, { x: yielding ? s.tomas.x : lane, z: beside ? shoulder : 1.36 }, 1.85, 0.12);
  }

  if (s.paymentTicks) {
    s.paymentTicks--;
  } else if (s.favor === 'tomas' && !s.captured) {
    // Meet the escort on this side of the moving wheels. A signal beside
    // Tomas alone cannot stop a guard who is still running down the street.
    if (shieldStep(s.rook, s.escort, s.covered ? s.wagon.x : undefined) && !s.covered) {
      s.covered = true;
      s.message = s.tomasGold
        ? 'Rook stops the escort. Tomas can bring the gold to Marcus.'
        : s.job === 'purse'
          ? 'Rook stops the escort. Tomas is going for the gold.'
          : clerkEscaped(s)
            ? 'Rook stops the escort. The clerk has beaten Tomas to intake.'
            : 'Rook stops the escort. Tomas is clear of the guard.';
    }
  } else if (s.favor === 'tomas') {
    // Flank a close captor on the inner shoulder rather than walking
    // through Tomas to stand in the same place as his guard.
    const gap = Math.max(1.2, distance(s.escort, s.tomas));
    const block = {
      x: s.tomas.x + (0.65 * (s.escort.x - s.tomas.x)) / gap,
      z: s.tomas.z - 1,
    };
    if (s.untieBy === 'rook') {
      const scale = 0.93 / distance(block, s.tomas);
      walk(
        s.rook,
        {
          x: s.tomas.x + (block.x - s.tomas.x) * scale,
          z: s.tomas.z + (block.z - s.tomas.z) * scale,
        },
        1.75,
      );
    } else walk(s.rook, block, 1.75);
    const covering = distance(s.rook, block) < (s.covered ? 1.2 : 0.8);
    if (covering && !s.covered) {
      s.message = 'Rook holds the escort back. Untie Tomas.';
    }
    s.covered = covering;
  } else if (
    s.favor === 'prison' &&
    s.prison.x >= prisonStart.x &&
    !s.inspecting &&
    !s.freed &&
    !s.counted &&
    s.prison.x < prisonGate.x
  ) {
    if (walk(s.rook, s.prison, 1.65, 2.1)) {
      s.inspecting = true;
      s.counted = true;
      s.countLeft = s.reportedPay ? 3 : 8;
      s.message = s.reportedPay
        ? 'The clerk reported Rook. Order the jailer to open up now.'
        : 'Rook has the jailer covered. Order him to unlock Marcus.';
    }
  } else if (s.favor === 'wagon' && !s.seized && !s.driving && !s.delivered && !s.impounded) {
    if (walk(s.rook, { x: s.wagon.x - 1.25, z: 1.3 }, 1.65, 0.45)) {
      s.seized = true;
      s.message = 'Rook took the wagon. Come back for the reins.';
    }
  }

  // Seeing a mounted thief peel away from the ambush can draw the guard
  // off Tomas. Buying an order by itself does not protect the case.
  const movingEast = s.riderX !== undefined && p.x > s.riderX;
  s.riderX = p.x;
  if (s.taken && movingEast && p.x > s.escort.x - 0.5 && distance(p, s.escort) < 4) {
    if (!s.pursuit && s.job === 'case' && !s.captured && !s.ally) s.message = guardDrawn;
    s.pursuit = 4.5;
  } else s.pursuit = Math.max(0, s.pursuit - step);
  const drawnAway = s.pursuit > 0;
  // Once the carrier slips past the ambush, the escort cannot chase him
  // all the way across the district. Meet him again and he is at risk.
  const exposed =
    !s.covered &&
    (s.job === 'case' || s.caseOwner === 'tomas' || s.tomasGold > 0) &&
    (s.tomas.z < 1.1 || s.tomas.x <= s.escort.x + 1.2);
  const ambush = crossing && s.tomas.z < -0.5 ? { x: rear, z: 0.1 } : s.tomas;
  if (!s.taken && s.contested && drawnAway && !s.trappedPay) {
    walk(s.escort, p, 1.85, 1.05);
    if (distance(s.escort, p) < 1.3 && s.reachTicks !== undefined) {
      cancelReach(s);
      s.message = 'The guard knocks the cord away. Draw him off, then circle back.';
    }
  } else if (s.trappedPay || s.trappedPrison) {
    // The escort has to get to the head of the column before either driver can leave.
    if (walk(s.escort, { x: -249.5, z: 3.25 }, 1.35, 0.15)) {
      delete s.trappedPrison;
      delete s.trappedPay;
    }
  } else if (s.captured && !s.covered && !drawnAway) walk(s.escort, s.tomas, 1.55, 1.2);
  else if (s.covered) {
    const clear = s.wagon.x > Math.max(s.rook.x, s.escort.x) + 1.4;
    walk(s.escort, { x: s.escort.x, z: s.captured ? 2.35 : clear ? 3.65 : 0.48 }, 1.35);
  } else if (s.seized || (s.freed && !exposed)) {
    walk(s.escort, { x: -246, z: 1.1 }, 1.35);
  } else if (s.job === 'case' && !drawnAway) {
    flankStep(s.escort, s.clerk);
  } else if (exposed && !drawnAway && !s.seized && !s.captured) {
    if (walk(s.escort, ambush, 1.85, 1.15) && distance(s.escort, s.tomas) <= 1.16) {
      s.captured = true;
      s.readTicks = 0;
      s.message =
        s.caseOwner === 'tomas'
          ? 'The escort has Tomas. Draw the guard east or recover the case at intake.'
          : 'The escort has Tomas. Draw the guard east or send Rook to help.';
    }
  } else if (s.taken || s.driving) {
    walk(s.escort, { x: p.x - 1.4, z: Math.min(0.5, Math.max(-0.6, p.z)) }, 1.6, 1.15);
  } else {
    walk(s.escort, { x: s.wagon.x - 1.4, z: 1.2 }, 1.35, 0.35);
  }

  if (s.driving) {
    // Side reins have finite reach. Never drag a wagon across the map to
    // follow a rider who went through a narrow lane or outran the team.
    if (Math.abs(p.z) > 2 || Math.abs(p.x - s.wagon.x) > 2.65) {
      s.driving = false;
      s.message = s.seized
        ? 'The reins slip free. Rook holds the wagon for you.'
        : 'The reins slip free. Circle back before the escort takes the load.';
    } else {
      const target = Math.max(-258, Math.min(payOffice.x, p.x));
      s.wagon.x += Math.max(-1.8 * step, Math.min(4 * step, target - s.wagon.x));
      if (s.wagon.x >= payOffice.x) {
        s.driving = false;
        s.delivered = s.completed = true;
        const pay = s.purses * 8;
        s.watchGold += pay;
        s.purses = 0;
        if (!s.ally) hire(s, p);
        s.message = `The Watch takes ${pay} gold. ${s.watchGold} of 24 paid.`;
      }
    }
  } else if (!s.trappedPay && !s.delivered && !s.seized && !s.impounded && s.clerk.x >= -239) {
    if (impound(s.wagon)) {
      s.impounded = true;
      s.intakeGold += s.purses * 8;
      s.purses = 0;
      if (!s.informed)
        s.message = 'The army locked the remaining payroll away. The case is still evidence.';
    }
  }

  if (s.inspecting) {
    s.countLeft -= step;
    if (s.countLeft <= 0) {
      s.inspecting = false;
      s.countLeft = 0;
      s.message = hasManifest(s)
        ? 'The count is over. Show the case to challenge the register again.'
        : 'The count is over. The guard has the key again.';
    }
  }
  if (s.freed) {
    if (s.unlocking > 0) {
      if (
        --s.unlocking === 0 &&
        (s.message === 'The key turns in the lock.' || s.message === 'The jailer turns the key.')
      )
        s.message = 'The lock is open.';
      return;
    }
    walk(s.marcus, westCrossing, 1.45);
    // Leave room for the rear gate to open and Marcus to step clear.
    if (s.prison.x - s.marcus.x >= 3) walk(s.prison, prisonGate, prisonSpeed);
  } else {
    if (s.prison.x < prisonStart.x) {
      // Roll out from the arrest, pass behind Rook, then slow for inspection.
      const lane = s.prison.x < -237 ? { x: -237, z: -2.85 } : prisonStart;
      if (!s.trappedPrison) walk(s.prison, lane, 2.65);
      const boarded = s.contested ? 1 : Math.min(1, s.prison.x - arrest.x);
      s.marcus.x = s.prison.x - (s.contested ? 1.1 : boarded);
      s.marcus.z = s.prison.z + 0.35 * boarded;
      return;
    }
    if (!s.inspecting && (s.prison.x > prisonStart.x || p.x > -241 || s.clerk.x >= -235))
      walk(s.prison, prisonGate, prisonSpeed);
    s.marcus.x = s.prison.x - 1;
    if (s.keyTicks !== null) {
      if (s.inspecting || s.driving || !behindWagon(s, p)) s.keyTicks = null;
      else if (jailerWatching(s)) spotted(s);
      else if (++s.keyTicks === reachTicks) release(s);
    }
  }
}

// Guidance and instructions share a single priority order. The yard route
// also depends on the rider's position, so warehouseTarget handles its turns.
export function payrollObjective(
  s: Payroll,
  p?: Point,
  ordersOpen = false,
  travel: 'mounted' | 'foot' | 'hitch' = 'mounted',
): [string, string?, Point?] {
  const { warehouseGate, warehouseLoad, roadTurn } = payrollYard(s);
  if (s.booking && bookingPhase(s) === 'claim') {
    const guard = s.booking.guard;
    if (p && p.z > roadTurn.z + 13 && Math.abs(p.x - warehouseGate.x) > 1.1)
      return ['Return through the freight lane with the seal.', 'Yard turn', payrollYard(s).yardTurn];
    if (p && p.z > warehouseGate.z + 1)
      return ['Take the sealed claim back to intake.', 'Striped gate', warehouseGate];
    if (p && p.z > roadTurn.z + 1.4)
      return ['Turn east outside the freight gate.', 'Street turn', roadTurn];
    if (p && p.x < guard.x - 1.5 && p.z > roadTurn.z - 3)
      return ['Hurry back to the escort at the wagon.', 'Intake gate', district(-214, 0)];
    return ['Hand the sealed claim and 2 gold to the escort.', 'Escort', guard];
  }
  const result = payrollOutcome(s);
  if (s.entry && result) return [s.message];
  if (result === 'passage') return ['Marcus has safe passage. The crew keeps the docket.'];
  if (result === 'verified') return ['Shipment verified · The case matches the weapons docket.'];
  if (s.driving)
    return ['Lead the team east beside the wagon to pay the Watch.', 'Pay office', payOffice];
  if (s.inspecting) {
    const key = jailerPost(s);
    if (p && distance(p, key) > 2.5 && distance(p, s.prison) > 2.5)
      return ['Move behind the cage to reach the jailer.', 'Jailer', key];
    return ['Make the jailer turn the key.', 'Key', s.prison];
  }
  if (s.unlocking > 0) return ['Releasing Marcus’s restraints.', 'Lock', s.prison];
  if (s.prison.x < prisonStart.x && !s.freed && (rookApproaching(s) || hasManifest(s)))
    return ['Follow the prison wagon. It slows beyond Rook.', 'Prisoners', s.prison];
  if (!s.entry && !s.freed && hasManifest(s)) {
    if (s.caseOwner === 'tomas' && distance(s.tomas, s.prison) > 4)
      return ['Bring Tomas and the case to the prisoner wagon.', 'Tomas', s.tomas];
    // The back rail stops a horse short of the register. The middle of
    // the street is within reach of both the cage and its witness.
    if (
      p &&
      (distance(p, s.prison) > 2.5 || (s.caseOwner === 'tomas' && distance(p, s.tomas) > 2.5))
    ) {
      const blocked = p.x < s.prison.x && p.z < -0.65 && distance(p, s.prison) < 3.5;
      return [
        blocked
          ? 'Back up. Ride down the middle beside the prisoner wagon.'
          : s.caseOwner === 'tomas'
            ? 'Ride between Tomas and the prisoner wagon to challenge the register.'
            : 'Ride down the middle beside the prisoner wagon. Show the case.',
        'Register',
        { x: s.prison.x - 1.3, z: 0 },
      ];
    }
    return ['Challenge the register with the case at the prisoner wagon.', 'Prisoners', s.prison];
  }
  if (p && rookApproaching(s) && behindWagon(s, p))
    return ['Stay by the wagon. Wait for Rook to stop it.', 'Rook', s.rook];
  // Passing the rear axle on the way to Tomas is not a decision to steal
  // the key. Keep the case in sight until the player starts the other job.
  const followingCase =
    !s.captured &&
    ((s.caseOwner === 'tomas' && !s.readCase) ||
      (s.job === 'case' && (s.covered || s.favor === 'tomas')));
  if (p && !s.freed && behindWagon(s, p) && (!followingCase || s.keyTicks !== null)) {
    const reach = choices(s, p).find((offer) => offer.hold && offer.target !== s.tomas);
    if (reach)
      return [
        jailerWatching(s)
          ? 'Wait for the jailer to look ahead.'
          : 'Hold E so Marcus can steal the key.',
        'Key',
        reach.target,
      ];
  }
  if (
    s.captured &&
    (s.covered || distance(s.escort, s.tomas) > 2.5) &&
    (!s.informed ||
      (p && distance(p, s.tomas) <= (s.covered ? 7 : 2.5)) ||
      (s.load === 'evidence' && s.caseOwner === 'tomas'))
  )
    return ['Ride to Tomas and untie him.', 'Tomas', s.tomas];
  if (s.informed) {
    // The prison exit overlaps the approach to Sabina. Keep the list in
    // view until the player actually leaves the precinct for the east fork.
    if (p && needsList(s) && p.x >= roadTurn.x + 4.1 && p.x < roadTurn.x + 12.1 && p.z < roadTurn.z - 2) {
      return p.z < roadTurn.z - 6.5
        ? ['Leave through the gate behind the wagon. The clerk has the list.', 'Yard gate', { x: roadTurn.x + 7.1, z: roadTurn.z - 5 }]
        : ['Turn west on the market road. Find the clerk beside the striped gate.', 'Market road', { x: roadTurn.x + 6.1, z: roadTurn.z }];
    }
    if (p && forkLead(s, p) && p.x > -216 && (!needsList(s) || p.x >= -209))
      return [
        distance(p, shipmentFork) <= 2.5
          ? 'Guard the cart for passage or ride west to investigate.'
          : 'Sabina needs a guard at the east fork. The yard is still open.',
        'East fork',
        shipmentFork,
      ];
    if (p && canCallCrew(s, p))
      return ['Bring the porter to cover a broken seal or leave her free to sign a gate pass.'];
    if (s.crewStopped && !s.identified && s.load === 'sealed')
      return ['Step aside so Marcus and the porter can pass.'];
    if (p && offCenterAtGate(p, warehouseGate))
      return ['Back up and line up between the striped posts.', 'Striped gate', warehouseGate];
    if (p && searchingYard(s, p))
      return [
        canReadCase(s)
          ? 'Search for crossed blades. Opening ends your chance to check 417 at intake.'
          : s.inspectedLots
            ? 'Search the yard. Weapons bear two strokes crossing in the middle.'
            : 'Search the yard for the weapons crate. Look for crossed blades or read the stamps.',
      ];
    if (s.identified && s.load === 'sealed' && p && distance(p, warehouseLoad) <= 2.5)
      return [
        canReadCase(s)
          ? 'Opening ends your chance to check 417 at intake.'
          : 'Army steel confirmed. Open the crate for the shipping number.',
      ];
    if (needsList(s))
      return [s.guardTrade && bookingPhase(s) !== 'secured'
        ? 'Take the prison list at intake. Keep 2 gold for Marcus.' : listGoal];
    if (s.crewTicks !== undefined && s.crewTicks < 900 && !s.identified && s.load === 'sealed')
      return ['Follow Marcus and the porter into the yard.', 'Striped gate', warehouseGate];
    if (canReadCase(s)) {
      if (p && distance(p, warehouseLoad) <= 2.5)
        return [`Opening the crate ends your chance to check ${serviceNumber} at intake.`];
      return [
        `Meet the witness behind the warehouse. You can check ${serviceNumber} at intake first.`,
      ];
    }
    if (s.load === 'evidence') {
      if (s.caseOwner === 'tomas') return ['Ride back to Tomas to match the docket to his case.'];
      return [
        s.caseOwner === 'intake'
          ? 'Match the shipping number to the case at army intake.'
          : 'Intercept the clerk to match the docket to his case.',
      ];
    }
    if (bookingPhase(s) === 'secured' && s.load === 'open' && s.guardTrade)
      return ['Marcus is in holding. Preserve the proof for the Watch.'];
    if (s.booking && s.guardTrade && s.load === 'open' && s.gold >= 2)
      return ['Reseal for a claim or keep the proof. Pay 2 gold only at the wagon.'];
    if (s.guardTrade && s.load === 'open')
      return [
        s.gold >= 2
          ? 'Spend 2 gold to free Marcus or keep proof.'
          : 'You lack 2 gold for release. Take proof to the Watch.',
      ];
    if (s.entry && s.load === 'open')
      return [
        s.entry === 'trade'
          ? 'Free Marcus or keep proof of the shipment.'
          : 'Take proof or seal the shipment for the mill.',
      ];
    if (s.load === 'open') return ['Read the shipping number or secure passage for Marcus.'];
    if ((s.guardTrade || s.entry === 'records') && s.caseOwner === 'player')
      return [p && p.z < roadTurn.z + 3
        ? 'Take the list through the striped gate across the road.'
        : 'Follow the lane into the freight yard. Look for crossed blades.'];
    return [warehouseGoal];
  }
  if (s.freed)
    return atCrossing(s)
      ? ['Speak to Marcus at the crossing.', 'Marcus', westCrossing]
      : ['Follow Marcus to the west crossing.', 'West crossing', westCrossing];
  if (s.ally && !s.favor && (s.prison.x < prisonGate.x || s.captured))
    return [
      p && distance(p, s.rook) >= 9
        ? `Ride ${p.x > s.rook.x ? 'west' : 'east'} to give Rook his one order.`
        : ordersOpen
          ? 'Rook owes one order. Who gets through?'
          : 'Hold Space to give Rook one order.',
      'Rook',
      s.rook,
    ];
  if (s.favor === 'wagon' && !s.delivered && !s.impounded)
    return [
      s.seized
        ? 'Take the reins from Rook and pay the Watch.'
        : 'Follow Rook back to the pay wagon.',
      'Pay wagon',
      s.wagon,
    ];
  if (rookApproaching(s)) return ['Follow Rook. Make the jailer free Marcus.', 'Rook', s.rook];
  if (s.caseOwner === 'tomas' && !s.captured && !s.readCase)
    return ['Ride to Tomas and check the list.', 'Tomas', s.tomas];
  if (s.job === 'purse' && !s.captured)
    return ['Stay with Tomas as he goes for the gold.', 'Pay wagon', s.wagon];
  if (s.favor === 'tomas' && !s.captured && clerkEscaped(s) && !s.tomasGold) {
    if (secondPurse(s))
      return [
        p && distance(p, s.tomas) >= 10
          ? 'Ride to Tomas. He can still buy Marcus’s release.'
          : ordersOpen
            ? 'The clerk is out of reach. Take the spare purse to free Marcus.'
            : 'Hold Space near Tomas. Send him for the second purse.',
        'Tomas',
        s.tomas,
      ];
    if (s.caseOwner === 'clerk')
      return ['Cut off the clerk or recover the case at intake.', 'Clerk', s.clerk];
  }
  if (
    s.favor === 'tomas' &&
    !s.captured &&
    s.caseOwner === 'clerk' &&
    s.job === 'cover' &&
    s.prison.x < lastReachX
  )
    return [
      p && distance(p, s.tomas) >= 10
        ? 'Ride closer to give Tomas the signal.'
        : ordersOpen
          ? 'Send Tomas for the case before the clerk files it.'
          : s.covered
            ? 'Hold Space near Tomas. Send him for the case.'
            : 'Send Tomas for the case as Rook closes. Hold Space.',
      'Tomas',
      s.tomas,
    ];
  if (s.job === 'case' && !s.captured && (s.covered || s.favor === 'tomas'))
    return ['Meet Tomas to check the register, or ride on to Marcus.', 'Tomas', s.tomas];
  if (s.job === 'case' && !s.captured && !s.pursuit)
    return ['Draw the guard east or recall Tomas.', 'Guard', s.escort];
  if (!s.ally && s.gold >= 8 && (s.prison.x < prisonGate.x || s.captured))
    return [
      s.prison.x < prisonGate.x
        ? p && distance(p, s.rook) <= paymentReach
          ? 'Pay Rook here. He can stop Marcus’s wagon.'
          : p &&
              travel === 'hitch' &&
              p.x >= s.wagon.x - 1.3 &&
              p.x <= s.wagon.x + 1.7 &&
              p.z < s.wagon.z &&
              p.x < -252 &&
              s.wagon.x < -252
            ? 'Run east to Rook or circle behind the pay wagon to mount.'
            : `${travel === 'mounted' ? 'Ride' : 'Run'} ${p && p.x > s.rook.x ? 'west' : 'east'} to Rook. He can stop Marcus’s wagon.`
        : 'Hire Rook to cover Tomas.',
      'Rook',
      s.rook,
    ];
  if (s.tomasGold && !s.captured)
    return [
      distance(s.tomas, s.prison) > 4.5
        ? 'Ride alongside Marcus. Tomas is bringing 8 gold.'
        : 'Meet Tomas at the prisoner wagon. He can pay for Marcus.',
      'Prisoners',
      s.prison,
    ];
  if (s.caseOwner === 'intake')
    return ['Recover the signed case at army intake.', 'Intake', intakeCase(s)];
  if (s.prison.x >= prisonGate.x && s.captured && s.caseOwner === 'tomas')
    return ['Follow Tomas to recover his case at intake.', 'Tomas', s.tomas];
  if (s.caseOwner === 'clerk' && s.prison.x >= lastReachX)
    return ['Intercept the clerk to challenge the transfer at intake.', 'Clerk', s.clerk];
  if (s.favor || s.delivered || s.captured)
    return [
      'Get behind the wagon. Signal Marcus when the jailer looks ahead.',
      'Prisoners',
      s.prison,
    ];
  if (p && !s.taken && !s.impounded && s.purses > 1 && distance(p, s.wagon) <= 2.5)
    return [firstGoal, 'Pay wagon', s.wagon];
  if (s.clerk.x > clerkStart.x)
    return ['Catch the clerk for proof or return to the payroll.', 'Clerk', s.clerk];
  return [firstGoal, 'Pay wagon', s.wagon];
}

export function stepPayroll(
  s: Payroll,
  p: Point,
  dt: number,
  action?: string,
  holdingKey = false,
  facing?: number,
): void {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.z) || !Number.isFinite(dt) || dt < 0) return;
  const choice = action && choices(s, p).find((offer) => offer.key === action);
  if (choice) choice.accept();
  // A witness can identify the cargo without ever showing a service number.
  if (
    choice &&
    s.evidence &&
    (s.caseOwner === 'player' || (s.caseOwner === 'tomas' && s.readCase && !s.captured)) &&
    ((s.entry !== 'records' && !s.guardTrade) || s.readCase) &&
    discoverEvidence(s.evidence, 'case', serviceNumber) &&
    hasFamilyProof(s.evidence)
  ) {
    s.message += ' ' + familyMatch;
  }
  // A zero-time press arms a reach. Only held frames can advance it.
  const pressed = action === 'KeyE' && dt === 0;
  if (s.untieBy && ((!holdingKey && !pressed) || !canUntie(s, p))) stopUntying(s);
  if (s.keyTicks !== null && ((!holdingKey && !pressed) || !behindWagon(s, p))) s.keyTicks = null;
  s.remainder += dt;
  const ticks = Math.floor(s.remainder / step + 1e-9);
  s.remainder = Math.max(0, s.remainder - ticks * step);
  for (let i = 0; i < ticks; i++) {
    advance(s, p);
    if (s.untieBy) pullCord(s, p, facing);
  }
  s.goal = payrollObjective(s, p)[0];
}
