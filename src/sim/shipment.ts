import { shipmentFork, type Point } from './payroll';
import type { RouteOperation } from './route-operation';
import { guardOnPursuit } from './split-shipment';

export const transferSeconds = 0.7;
export function besideMillRail(s: RouteOperation) {
  return (
    s.branch === 'mill' && Math.abs(s.cargo.x + 218.6) <= 0.15 && Math.abs(s.cargo.z - 28) <= 0.27
  );
}

// Same receiver and road direction as the raised army standard at the fork.
export const forkTurn = { x: -191, z: -4 };
const dx = shipmentFork.x - forkTurn.x,
  dz = shipmentFork.z - forkTurn.z;
const length = Math.hypot(dx, dz);
const forkLane = { dx: dx / length, dz: dz / length };
export const armyBuyer = {
  x: shipmentFork.x - 1.81 * forkLane.dz,
  z: shipmentFork.z + 1.81 * forkLane.dx,
};
export const exchangePost = {
  x: armyBuyer.x - 1.12 * forkLane.dx,
  z: armyBuyer.z - 1.12 * forkLane.dz,
};
export const sabinaPost = { x: -208, z: -5.4 };
export const sabinaReply = { x: sabinaPost.x, z: sabinaPost.z + 0.92 };
export const runnerPost = { x: -190.9, z: -7.3 };
export const runnerTurn = { x: -194, z: -5.4 };
function runnerTrack(x: number) {
  if (x < -205.7) return runnerTurn.z - (0.4 * (-205.7 - x)) / 1.3;
  const t = Math.max(0, (x - runnerTurn.x) / (runnerPost.x - runnerTurn.x));
  return runnerTurn.z + t * (runnerPost.z - runnerTurn.z);
}
const reportX = sabinaPost.x + 1;
const shoulder = (x: number) => (x > -197.95 ? -7.55 : x < -204.15 ? -5.7 : -6.2);
export const inEarshot = (deal: Shipment) => deal.runner.x <= sabinaPost.x + 3;
const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z) <= 2;

export type Shipment = {
  deal: 'guard' | 'verify';
  owner: 'sabina' | NonNullable<RouteOperation['result']>;
  runner: Point;
  status: 'pledged' | 'running' | 'stopped' | 'reported' | 'delivered' | 'lost';
  berth: boolean;
  // Older reports already had the crew in position.
  barProgress?: number;
  screen?: Point & { action: 'hold' | 'recall' | 'safe' | 'held' };
};

export const boatman = { x: -208.67, z: -1.51 };
const blockPost = { x: -209.65, z: -2.36 };
const arrest = { x: -208.73, z: -2.61 };
function toward(p: Point, goal: Point, stride: number) {
  const d = Math.hypot(p.x - goal.x, p.z - goal.z);
  const scale = d ? Math.min(1, stride / d) : 0;
  p.x += (goal.x - p.x) * scale;
  p.z += (goal.z - p.z) * scale;
}

// The oarsman is the only sailor Sabina can spare to take the families.
// Calling him away exposes him to the same inspector who takes ammunition.
export function canScreen(s: RouteOperation, p: Point) {
  return (
    s.start !== 'intercept' &&
    s.shipment?.status === 'pledged' &&
    !s.shipment.screen &&
    s.branch === 'road' &&
    s.cargo.x > -218 &&
    s.cargo.x < -212 &&
    (s.convoy?.phase === 'hauling' ||
      (s.carrying && s.inspection === 'closing' && p.x < -210.3 && Math.sin(s.heading) > 0))
  );
}
export function canProtect(s: RouteOperation, p: Point) {
  return (
    (s.shipment?.screen?.z ?? 0) <= -2.35 &&
    s.cargo.x >= -214 &&
    p.x < blockPost.x &&
    Math.hypot(p.x - blockPost.x, p.z - blockPost.z) < 2.9
  );
}
export function screenOrders(s: RouteOperation, p: Point) {
  const deal = s.shipment;
  if (!deal) return [];
  const a = deal.screen;
  if (a?.action !== 'hold')
    return canScreen(s, p)
      ? [
          {
            key: 'Digit2',
            label: s.carrying ? 'Oarsman · draw the guard off' : 'Oarsman · block the cart',
            target: boatman,
            accept() {
              deal.screen = { ...boatman, action: 'hold' };
              s.message =
                'He steps out. Cover him at the bend or recall him before the inspector takes him.';
            },
          },
        ]
      : [];
  const actions = [
    {
      key: 'Digit2',
      label: 'Recall him · lose the screen',
      target: a as Point,
      accept() {
        a.action = 'recall';
        s.message = 'The oarsman falls back. He won’t risk the berth again.';
      },
    },
  ];
  if (canProtect(s, p))
    actions.push({
      key: 'KeyG',
      label: 'Drive the inspector back',
      target: s.inspector,
      accept() {
        a.action = 'safe';
        if (s.convoy?.phase === 'hauling') {
          s.convoy.phase = 'stopped';
          s.towSpeed = 0;
        }
        s.inspection = 'diverted';
        s.inspectionTime = 0;
        s.message = s.carrying
          ? 'The oarsman gets clear. Your ammunition is safe.'
          : 'The driver yields. Ride back to the cart and take the reins.';
      },
    });
  return actions;
}

export function advanceScreen(s: RouteOperation, dt: number) {
  const a = s.shipment?.screen;
  if (!a) return;
  if (a.action !== 'hold') {
    toward(a, a.action === 'held' ? { x: -209.47, z: -2 } : boatman, dt * 1.7);
    if (a.action === 'held') toward(s.inspector, { x: -208.43, z: -1.65 }, dt * 1.7);
    return;
  }
  toward(a, blockPost, dt * 1.7);
  if (s.cargo.x < -214.8) return;
  toward(s.inspector, arrest, dt * 1.03);
  if (Math.hypot(a.x - s.inspector.x, a.z - s.inspector.z) <= 1) {
    a.action = 'held';
    if (s.convoy?.phase !== 'hauling') s.inspection = 'diverted';
    s.message = 'The inspector has the oarsman. No family berth. Get the load through.';
  }
}

export type Convoy = {
  phase: 'waiting' | 'hauling' | 'stopped' | 'unloading' | 'settled';
  driver: Point;
  // Seconds into the lift, retained after a block until the driver steps clear.
  // Older saves only recorded a completed seizure.
  unload?: number;
};

export const unloadSeconds = 2;
export const reachSeconds = 1.14;
// Aim behind the wheel. The Watch receiver stands directly beside the axle.
export const exposedWheel = {
  x: shipmentFork.x + 1.95 * forkLane.dz - 1.35 * forkLane.dx,
  z: shipmentFork.z - 1.95 * forkLane.dx - 1.35 * forkLane.dz,
};
const retreat = {
  x: armyBuyer.x - 2.34 * forkLane.dx,
  z: armyBuyer.z - 2.34 * forkLane.dz,
};
export function yieldDriver(c: Convoy, dt: number) {
  toward(c.driver, retreat, dt * 2.55);
  if (c.driver.x === retreat.x && c.driver.z === retreat.z) delete c.unload;
}

export function shieldsPack(s: RouteOperation, p: Point) {
  const c = s.convoy;
  return (
    c?.phase === 'unloading' &&
    (c.unload ?? unloadSeconds) < reachSeconds &&
    Math.hypot(p.x - exposedWheel.x, p.z - exposedWheel.z) < 1.1 &&
    Math.hypot(p.x - c.driver.x, p.z - c.driver.z) <= 1.65
  );
}

// Step around the axle to the case. A rider at the exposed wheel can
// physically deny the approach. Leave it and the driver resumes his reach.
export function unloadCart(s: RouteOperation, p: Point, dt: number) {
  const c = s.convoy!;
  if (c.unload === undefined || c.unload >= unloadSeconds) return;
  if (shieldsPack(s, p)) return;
  c.unload = Math.min(unloadSeconds, c.unload + dt);
  const t = Math.min(1, c.unload / 1.16);
  const a = (t * t * (3 - 2 * t) * Math.PI) / 2;
  const right = 1.13 * Math.sin(a);
  const rear = 1.18 * Math.cos(a);
  c.driver.x = s.cargo.x + right * Math.cos(s.heading) - rear * Math.sin(s.heading);
  c.driver.z = s.cargo.z - right * Math.sin(s.heading) - rear * Math.cos(s.heading);
  if (c.unload === unloadSeconds)
    s.message =
      'The army has the ammunition. Bargain at the fork. No delivery pay or family berth.';
}

export function convoyActions(s: RouteOperation, p: Point) {
  const c = s.convoy!;
  const dx = p.x - s.cargo.x,
    dz = p.z - s.cargo.z;
  const block = shieldsPack(s, p);
  if (block || c.phase === 'hauling') {
    const lead = dx * Math.sin(s.heading) + dz * Math.cos(s.heading);
    if (!block && (Math.hypot(dx, dz) > 3.5 || lead < 0.3)) return [];
    return [
      {
        key: 'KeyG',
        label: block ? 'Drive him off the ammunition' : 'Block the cart · force the driver off',
        target: block ? c.driver : s.cargo,
        accept() {
          c.phase = 'stopped';
          s.towSpeed = 0;
          if (s.shipment?.screen?.action === 'held') {
            s.inspection = 'diverted';
            s.message = 'The driver yields. Recover the cart. The oarsman is still captive.';
            return;
          }
          s.message = s.shipment
            ? 'Take the reins. Your agreement with Sabina still stands.'
            : 'The driver yields. Take the reins and choose who gets the weapons.';
        },
      },
    ];
  }
  if (
    c.phase !== 'unloading' ||
    (c.unload ?? unloadSeconds) < unloadSeconds ||
    Math.hypot(dx, dz) > 3.5
  )
    return [];
  function settle(owner: 'army' | 'watch') {
    c.phase = 'settled';
    if (s.shipment) {
      s.shipment.status = 'lost';
      s.shipment.owner = owner;
    }
    s.result = owner;
    s.pass = owner === 'watch' ? 'escort' : 'army';
    s.inspection = 'seized';
    s.inspectionTime = 4;
    if (owner === 'watch') s.gold -= 4;
    s.message =
      owner === 'watch'
        ? 'The Watch gets the remaining crate. They can only hold the gate.'
        : 'No gold. The army keeps the weapons and stamps your pass.';
  }
  const offers = [
    {
      key: 'KeyG',
      label: 'Accept an army pass · no pay',
      target: s.cargo,
      accept() {
        settle('army');
      },
    },
  ];
  if (s.gold >= 4)
    offers.push({
      key: 'KeyF',
      label: 'Divert the last crate to the Watch · 4 gold',
      target: s.cargo,
      accept() {
        settle('watch');
      },
    });
  return offers;
}

export function pledge(deal: Shipment['deal']): Shipment {
  return { deal, owner: 'sabina', runner: { ...runnerPost }, status: 'pledged', berth: false };
}

export function advanceRunner(s: RouteOperation, dt: number) {
  const deal = s.shipment;
  if (deal?.status === 'reported') {
    if (deal.barProgress !== undefined && deal.barProgress < 1)
      deal.barProgress = Math.min(1, deal.barProgress + dt);
    return;
  }
  if (deal?.status === 'stopped') {
    deal.runner.z = Math.max(shoulder(deal.runner.x), deal.runner.z - 1.45 * dt);
    return;
  }
  if (deal?.status !== 'running') return;
  const stride = deal.runner.x < -205.7 ? 2.68 : 2.8;
  deal.runner.x = Math.max(reportX, deal.runner.x - stride * dt);
  deal.runner.z = runnerTrack(deal.runner.x);
  if (deal.runner.x === reportX) {
    deal.status = 'reported';
    deal.barProgress = 0;
    s.message = 'The runner points out your cart. Sabina signals her crew to bar the way.';
  }
}

export function shipmentReply(s: RouteOperation, p: Point) {
  const deal = s.shipment;
  if (!deal || s.result) return;
  if (deal.status === 'stopped' && near(p, sabinaPost))
    return 'Sabina: “You have my word. I’ll keep seats for your family.”';
  if (deal.status === 'reported' && (deal.barProgress ?? 1) >= 1 && near(p, sabinaReply))
    return `Sabina: “My runner saw you give my weapons to the ${deal.owner === 'army' ? 'army' : 'Watch'}. Eight gold or no seats.”`;
}

// An intercepted runner never informs Sabina. The weapons still belong to
// their buyer. Only the contract, never the same cart, can now change hands.
export function shipmentActions(s: RouteOperation, p: Point) {
  const deal = s.shipment;
  if (!deal || deal.owner === 'sabina' || deal.owner === 'merchant' || s.result) return [];
  if (deal.status === 'running')
    return !inEarshot(deal) && near(p, deal.runner)
      ? [
          {
            key: 'KeyG',
            label: 'Stop the runner',
            target: deal.runner,
            accept() {
              deal.status = 'stopped';
              s.message = 'Runner: “All right! I’ll keep quiet.”';
            },
          },
        ]
      : [];
  const captain = deal.status === 'reported' ? sabinaReply : sabinaPost;
  if ((deal.barProgress ?? 1) < 1 || !near(p, captain)) return [];
  const owner = deal.owner;
  const settle = (berth: boolean) => {
    s.result = owner;
    s.pass = owner === 'watch' ? 'escort' : 'army';
    deal.berth = berth;
  };
  if (deal.status === 'stopped')
    return [
      {
        key: 'KeyE',
        label: 'Claim the family berth',
        target: captain,
        accept() {
          settle(true);
          s.message = 'The crew clears a berth. Free the families at South Hollow.';
        },
      },
    ];
  if (deal.status !== 'reported') return [];
  const actions = [
    {
      key: 'KeyE',
      label: 'Leave without the family berth',
      target: captain,
      accept() {
        settle(false);
        s.message = 'Sabina refused passage. Hold the port to board the families.';
      },
    },
  ];
  if (s.gold >= 8)
    actions.push({
      key: 'KeyF',
      label: 'Repay Sabina · 8 gold for the family berth',
      target: captain,
      accept() {
        s.gold -= 8;
        settle(true);
        s.message = 'Sabina takes the replacement cost. Her crew reopens the family berth.';
      },
    });
  return actions;
}

export function validShipment(s: RouteOperation) {
  const g = s.millGuard;
  if (
    g !== undefined &&
    (!g ||
      (!s.yardAlarm && s.grainCrew !== "mill" &&
        !g.cageAlert &&
        !g.filed &&
        !(s.brothersSeparated === true && !s.entry && s.start === 'verified')) ||
      (g.filed !== undefined &&
        (g.filed !== true ||
          s.entry !== undefined ||
          s.start !== 'verified' ||
          s.witness !== undefined ||
          s.tomasAvailable ||
          s.order === 'tomas')) ||
      (g.cageAlert !== undefined &&
        (g.cageAlert !== true || (s.entry !== 'trade' && s.entry !== 'expose'))) ||
      !['watch', 'close', 'yield', 'seized', 'buyback'].includes(g.action) ||
      !Number.isFinite(g.x) ||
      !Number.isFinite(g.z) ||
      ((g.x < -217.4 || g.x > -216.1 || g.z !== 28) && !guardOnPursuit(s, g)) ||
      (g.action === 'close' && (s.branch !== 'mill' || !s.loaded || !!s.result)) ||
      (g.action === 'buyback' &&
        (!!s.result ||
          !!s.sale ||
          !s.loaded ||
          !s.carrying ||
          !besideMillRail(s) ||
          !Number.isFinite(s.inspectionTime) ||
          !(
            (s.inspection === 'seized' && s.inspectionTime >= transferSeconds - 1e-9) ||
            (s.inspection === 'returned' &&
              g.x === -217.4 &&
              s.inspectionTime >= 0 &&
              s.inspectionTime < transferSeconds)
          ))) ||
      (g.action === 'seized' && (s.inspection !== 'seized' || !!s.sale || !s.loaded)))
  )
    return false;
  const c = s.convoy;
  if (c) {
    const arrived = c.phase === 'unloading' || c.phase === 'settled';
    if (
      !['waiting', 'hauling', 'stopped', 'unloading', 'settled'].includes(c.phase) ||
      !Number.isFinite(c.driver?.x) ||
      !Number.isFinite(c.driver?.z) ||
      (c.unload !== undefined &&
        ((!arrived && c.phase !== 'stopped') ||
          !Number.isFinite(c.unload) ||
          c.unload < 0 ||
          c.unload > unloadSeconds ||
          (c.phase === 'stopped' && c.unload >= reachSeconds) ||
          (c.phase === 'settled' && c.unload !== unloadSeconds))) ||
      !Number.isFinite(s.heading) ||
      !Number.isFinite(s.progress) ||
      s.start === 'intercept' ||
      s.entry === 'barricade' ||
      (c.phase !== 'waiting' && !s.loaded) ||
      ((arrived || c.phase === 'hauling') && (s.carrying || s.sale || s.branch === 'mill')) ||
      (arrived && Math.hypot(s.cargo.x - shipmentFork.x, s.cargo.z - shipmentFork.z) > 0.01) ||
      (c.phase === 'settled'
        ? !['army', 'watch'].includes(s.result!) ||
          s.pass !== (s.result === 'watch' ? 'escort' : 'army') ||
          s.inspection !== 'seized' ||
          (!!s.shipment && s.shipment.status !== 'lost')
        : (arrived || c.phase === 'hauling') &&
          (s.pass ||
            s.result ||
            s.inspection !== 'waiting' ||
            (s.shipment && s.shipment.status !== 'pledged')))
    )
      return false;
  }
  if (
    s.sale !== undefined &&
    (((s.sale === 'sold' || s.sale === 'witnessed' || s.sale === 'exchange') &&
      (s.inspector.x !== exchangePost.x || s.inspector.z !== exchangePost.z)) ||
      !s.loaded ||
      s.inspection !== 'seized' ||
      !['chase', 'return', 'abandoned', 'exchange', 'witnessed', 'sold'].includes(s.sale) ||
      !Number.isFinite(s.inspectionTime) ||
      s.inspectionTime < 0.7 ||
      ((s.sale === 'return' || s.sale === 'chase' || s.sale === 'witnessed') &&
        (s.carrying || s.result || (s.shipment && s.shipment.owner !== 'sabina'))) ||
      (s.inspectorLead !== undefined && (s.sale !== 'sold' || s.inspectorLead !== 'turned')))
  )
    return false;
  const d = s.shipment;
  if (d === undefined) return s.start !== 'intercept';
  const a = d?.screen;
  if (
    a !== undefined &&
    (!a ||
      !['hold', 'recall', 'safe', 'held'].includes(a.action) ||
      !(a.x >= blockPost.x && a.x <= boatman.x && a.z >= blockPost.z && a.z <= boatman.z) ||
      (a.action === 'hold' &&
        (d.status !== 'pledged' ||
          s.branch !== 'road' ||
          (c?.phase === 'hauling'
            ? s.inspection !== 'waiting'
            : !s.carrying || s.inspection !== 'closing'))) ||
      (a.action === 'held' && (d.berth || !['pledged', 'delivered', 'lost'].includes(d.status))))
  )
    return false;
  if (
    !d ||
    !s.loaded ||
    (d.barProgress !== undefined &&
      (d.status !== 'reported' ||
        !Number.isFinite(d.barProgress) ||
        d.barProgress < 0 ||
        d.barProgress > 1 ||
        (s.result && d.barProgress < 1))) ||
    !['guard', 'verify'].includes(d.deal) ||
    (d.deal === 'verify' && s.start !== 'verified') ||
    !Number.isFinite(d.runner?.x) ||
    !(d.status === 'stopped'
      ? d.runner.z >= shoulder(d.runner.x) && d.runner.z <= runnerTrack(d.runner.x)
      : d.runner.z === runnerTrack(d.runner.x)) ||
    d.runner.x < reportX ||
    d.runner.x > runnerPost.x ||
    typeof d.berth !== 'boolean'
  )
    return false;
  if (d.status === 'pledged')
    return d.owner === 'sabina' && !d.berth && !s.result && !s.pass && d.runner.x === runnerPost.x;
  if (s.carrying) return false;
  if (d.status === 'lost')
    return (
      (c?.phase === 'settled' || a?.action === 'held') &&
      (d.owner === 'watch' || d.owner === 'army') &&
      s.pass === (d.owner === 'watch' ? 'escort' : 'army') &&
      d.owner === s.result &&
      !d.berth &&
      d.runner.x === runnerPost.x
    );
  if (d.status === 'delivered')
    return (
      d.owner === 'merchant' &&
      s.result === 'merchant' &&
      s.pass === 'river' &&
      d.runner.x === runnerPost.x &&
      d.berth === (a?.action !== 'held' && (d.deal === 'verify' || s.inspection !== 'seized'))
    );
  if (
    (d.owner !== 'watch' && d.owner !== 'army') ||
    !['running', 'reported', 'stopped'].includes(d.status) ||
    (d.status === 'stopped' && inEarshot(d)) ||
    (d.status === 'reported') !== (d.runner.x === reportX)
  )
    return false;
  if (!s.result) return !d.berth && !s.pass;
  return (
    d.status !== 'running' &&
    (d.status === 'reported' || d.berth) &&
    s.result === d.owner &&
    s.pass === (d.owner === 'watch' ? 'escort' : 'army')
  );
}
