import { expect, it } from 'vitest';
import { Scene } from 'three/webgpu';
import { harborOperation } from '../src/frontier/world/harbor-operation';
import type { FrontierContext } from '../src/frontier/types';
import { newPayroll, warehouseApproach, yardTurn, type Point } from '../src/sim/payroll';
import {
  newRoute,
  paths,
  stepRoute,
  watchFork,
  routeActions,
  routeObjective,
  merchantHandoff,
  millPost,
  transferring,
  type RouteOperation,
} from '../src/sim/route-operation';
import { newSignal, bell, gate, stepSignal, signalActions } from '../src/sim/south-hollow';
import { newHarbor, stepHarbor, harborActions } from '../src/sim/harbor-operation';
import { exposedWheel, sabinaPost, validShipment, shipmentReply } from '../src/sim/shipment';
import { restoreOperation } from '../src/frontier/flow/operation-save';

function fork() {
  const state = { ...newPayroll(undefined, 0), forkClaim: true, freed: true };
  const s = newRoute(state);
  expect(s.start).toBe('intercept');
  expect(s.cargo).toEqual(watchFork);
  expect(s.loaded).toBe(true);
  stepRoute(s, watchFork, 0.1, 'KeyE');
  expect(s.carrying).toBe(true);
  return { s, state };
}

function pursue() {
  const { s, state } = fork();
  stepRoute(s, watchFork, 1, 'KeyE');
  expect(s.shipment).toMatchObject({ status: 'running', owner: 'army', berth: false });
  expect(s.gold).toBe(8);
  expect(routeActions(s, watchFork)).toEqual([]);
  stepRoute(s, watchFork, 0, 'KeyE');
  stepRoute(s, sabinaPost, 0, 'KeyG');
  expect(s.shipment?.status).toBe('running');
  expect(s.result).toBeNull();
  expect(s.gold).toBe(8);
  return { s, state };
}

it('escorts a civilian pilot only after an actual feint and risks interception on a late switch', () => {
  const { s: route, state } = pursue();
  stepRoute(route, sabinaPost, 7);
  stepRoute(route, sabinaPost, 0, 'KeyE');
  const signal = newSignal(route);
  stepSignal(signal, bell, 0, 'KeyE');
  stepSignal(signal, gate, 2, 'KeyE');
  const h = newHarbor(signal);
  expect(h.sabinaBerth).toBeFalsy();
  stepHarbor(h, 0.8, 'KeyF');
  expect(harborActions(h).find((a) => a.key === 'KeyG')?.label).toContain('pilot');
  const start = {
    ...watchFork,
    hx: -187,
    hz: -9,
    facing: 0,
    horseHeading: 0,
    mounted: true,
    woods: {},
  };
  const checkpoint = {
    state,
    route,
    start,
    signal,
    harbor: h,
    started: true,
    takeOnArrival: false,
  };
  const restore = () => restoreOperation(JSON.parse(JSON.stringify(checkpoint)), start);
  const late = structuredClone(h);
  stepHarbor(late, 2.7);
  stepHarbor(late, 10, 'KeyG');
  expect(late.pilot?.stage).toBe('blocked');
  stepHarbor(late, 10, 'KeyE');
  expect(late.rescued).toBe(true);
  const cancel = structuredClone(h);
  stepHarbor(cancel, 1, 'KeyG');
  stepHarbor(cancel, 10, 'KeyF');
  expect(cancel.pilot?.stage).toBe('recalled');
  expect(cancel.tradeRights).toBeFalsy();
  const scene = new Scene();
  const draw = harborOperation({ scene } as unknown as FrontierContext);
  draw(h, 0);
  const pilot = scene.getObjectByName('HarborPilot')!;
  const previous = pilot.position.clone();
  // Check the contact and the boarding lanes, not just the squad centers.
  const cast = pilot.parent!.children.filter((unit) =>
    /^(ArmyUnit|WatchUnit|Harbor)/.test(unit.name),
  );
  const patrol = cast.filter((unit) => unit.name.startsWith('ArmyUnit'));
  const check = () => {
    for (const actor of [pilot, ...patrol]) {
      if (!actor.visible) continue;
      for (const other of cast) {
        if (!other.visible || other === actor) continue;
        if (actor.position.distanceTo(other.position) < 0.65) {
          throw new Error(actor.name + ' crossed ' + other.name);
        }
      }
    }
  };
  for (let i = 0; i < 130; i++) {
    stepHarbor(h, 1 / 30, i === 0 ? 'KeyG' : undefined);
    draw(h, 1 / 30);
    expect(pilot.position.distanceTo(previous)).toBeLessThan(0.1);
    previous.copy(pilot.position);
    check();
    if (i === 20 || i === 75 || i === 111) expect(restore().harbor).toEqual(h);
  }
  expect(h.pilot?.stage).toBe('safe');
  stepHarbor(h, 0, 'KeyE');
  for (let i = 0; i < 180; i++) {
    draw(h, 1 / 30);
    check();
  }
  expect(h).toMatchObject({ boarded: true, city: 'Army', rescued: false, gold: 8 });
  expect(pilot.position.z).toBeLessThan(-98);
  for (const delay of [0.62, 1, 1.5, 2, 2.5, 3, 3.5]) {
    const another = newHarbor(signal);
    for (let i = 0; i < Math.round(delay * 30); i++) {
      stepHarbor(another, 1 / 30, i === 0 ? 'KeyF' : undefined);
      draw(another, 1 / 30);
      check();
    }
    draw(another, 0);
    for (let i = 0; i < 155; i++) {
      stepHarbor(another, 1 / 30, i === 0 ? 'KeyG' : undefined);
      draw(another, 1 / 30);
      check();
    }
  }
});

it('earns a landing by drawing the patrol off and commits the family berth only at the mast', () => {
  const { s: route, state } = pursue();
  stepRoute(route, route.shipment!.runner, 0, 'KeyG');
  stepRoute(route, sabinaPost, 7, 'KeyE');
  const signal = newSignal(route);
  stepSignal(signal, bell, 0, 'KeyE');
  stepSignal(signal, gate, 2, 'KeyE');
  const h = newHarbor(signal);
  expect(h.sabinaBerth).toBe(true);
  const showG = () => harborActions(h).find((a) => a.key === 'KeyG');
  stepHarbor(h, 0.3, 'KeyE');
  expect(showG()).toBeUndefined();
  stepHarbor(h, 0.5, 'KeyG');
  expect(h.order).toBe('KeyE');
  expect(showG()?.detail).toContain('families');
  stepHarbor(h, 0.7, 'KeyG');
  expect(h.tradeRights).toBeUndefined();
  const preserve = structuredClone(h);
  stepHarbor(preserve, 10, 'KeyF');
  stepHarbor(preserve, 10, 'KeyE');
  stepHarbor(preserve, 0, 'KeyG');
  expect(preserve).toMatchObject({ boarded: true, rescued: true, city: 'Army' });
  const scene = new Scene();
  const draw = harborOperation({ scene } as unknown as FrontierContext);
  draw(h, 0);
  const marine = scene.getObjectByName('Dockhand0')!;
  const parent = scene.getObjectByName('HarborParent')!;
  const from = marine.position.clone();
  const startZ = parent.position.z;
  const previous = from.clone();
  for (let i = 0; i < 160; i++) {
    stepHarbor(h, 1 / 30);
    draw(h, 1 / 30);
    expect(marine.position.distanceTo(previous)).toBeLessThan(0.1);
    previous.copy(marine.position);
  }
  expect(marine.position.distanceTo(from)).toBeGreaterThan(1.7);
  expect(parent.position.z - startZ).toBeGreaterThan(3);
  expect(h).toMatchObject({ phase: 'counter', secured: 'signal', tradeRights: true });
  expect(h.message).toContain('lose their seats');
  expect(harborActions(h).map((a) => a.key)).toEqual(['KeyE']);
  const start = {
    ...watchFork,
    hx: -187,
    hz: -9,
    facing: 0,
    horseHeading: 0,
    mounted: true,
    woods: {},
  };
  const checkpoint = {
    state,
    route,
    start,
    signal,
    harbor: h,
    started: true,
    takeOnArrival: false,
  };
  const restore = () => restoreOperation(JSON.parse(JSON.stringify(checkpoint)), start);
  expect(restore().harbor).toEqual(h);
  h.dockhands!.strength++;
  expect(restore).toThrow('Invalid operation');
  h.dockhands!.strength--;
  stepHarbor(h, 20, 'KeyE');
  expect(showG()).toBeUndefined();
  stepHarbor(h, 0, 'KeyE');
  expect(h).toMatchObject({
    boarded: false,
    rescued: true,
    city: 'Merchants',
    gold: preserve.gold,
  });
});

it('a report needs contact at Sabina, and an intercepted report changes both her counteroffer and who boards', () => {
  const { s } = pursue();
  const blocked = structuredClone(s);
  const stop = { ...s.shipment!.runner };
  for (const r of [s, blocked]) {
    stepRoute(r, stop, 0, r === s ? 'KeyG' : undefined);
    stepRoute(r, sabinaPost, 7);
    expect(validShipment(r)).toBe(true);
    expect(r.result).toBeNull();
    expect(r.cargo).toEqual(watchFork);
  }
  expect(s.shipment!.status).toBe('stopped');
  expect(s.shipment!.runner.x).toBe(stop.x);
  expect(s.shipment!.runner.z).toBeLessThan(stop.z);
  expect(blocked.shipment!.status).toBe('reported');
  expect(shipmentReply(blocked, sabinaPost)).toContain('army');
  expect(shipmentReply(s, sabinaPost)).toContain('my word');
  expect(shipmentReply(blocked, watchFork)).toBeUndefined();
  expect(routeActions(blocked, sabinaPost, false).map((a) => a.key)).toEqual(['KeyE', 'KeyF']);
  expect(routeActions(s, sabinaPost, false).map((a) => a.key)).toEqual(['KeyE']);
  const paid = structuredClone(blocked);
  stepRoute(paid, sabinaPost, 0, 'KeyF', undefined, false);
  stepRoute(paid, sabinaPost, 0, 'KeyF');
  expect(paid.shipment!.berth).toBe(true);
  expect(paid.gold).toBe(0);
  for (const r of [s, blocked]) {
    stepRoute(r, sabinaPost, 0, 'KeyE', undefined, false);
    expect(validShipment(r)).toBe(true);
    const hollow = newSignal(r);
    stepSignal(hollow, bell, 0, 'KeyE');
    stepSignal(hollow, gate, 2, 'KeyE');
    const port = newHarbor(hollow);
    expect(port.captive).toBe(false);
    stepHarbor(port, 20, 'KeyE');
    stepHarbor(port, 20, 'KeyE');
    expect(port.rescued).toBe(true);
    expect(harborActions(port).some((a) => a.key === 'KeyG')).toBe(r === s);
    stepHarbor(port, 0, 'KeyG');
    if (r === blocked) {
      expect(port.phase).toBe('settle');
      stepHarbor(port, 0, 'KeyE');
    }
    expect(port.sail).toBe(true);
    expect(port.boarded).toBe(r === s);
    expect(port.gold).toBe(r === s ? 8 : 0);
  }
});

it.each([
  ['hidden', 16],
  ['repaid', 8],
  ['refused', 0],
] as const)('losing the quay preserves the price of a %s diversion', (branch, remaining) => {
  const { s } = pursue();
  if (branch === 'hidden') stepRoute(s, s.shipment!.runner, 0, 'KeyG');
  stepRoute(s, sabinaPost, 7);
  stepRoute(s, sabinaPost, 0, branch === 'repaid' ? 'KeyF' : 'KeyE');
  const hollow = newSignal(s);
  stepSignal(hollow, bell, 0, 'KeyE');
  stepSignal(hollow, gate, 2, 'KeyE');
  const port = newHarbor(hollow);
  stepHarbor(port, 20, 'KeyE');
  expect(port.secured).toBeNull();
  const rejected = branch === 'refused';
  expect(port.familyDeal).toBe(rejected);
  const offer = harborActions(port).find((a) => a.key === 'KeyF')!;
  expect(offer.detail).toContain(rejected ? '8 gold' : 'Sabina');
  if (!rejected) {
    const legacy = { ...structuredClone(port), familyDeal: true };
    expect(harborActions(legacy)).toEqual(harborActions(port));
    stepHarbor(legacy, 20, 'KeyF');
    expect(harborActions(legacy)[0].label).not.toContain('families');
    stepHarbor(legacy, 0, 'KeyG');
    expect(legacy).toMatchObject({ boarded: true, gold: remaining });
  }
  stepHarbor(port, 20, 'KeyF');
  const boarding = harborActions(port);
  expect(boarding.some((a) => a.key === 'KeyG')).toBe(!rejected);
  if (rejected) expect(boarding[0].label).toContain('8 gold');
  stepHarbor(port, 0, rejected ? 'KeyE' : 'KeyG');
  expect(port).toMatchObject({
    city: 'Army',
    boarded: true,
    rescued: false,
    gold: remaining,
  });
});

it('the crew bars passage before any settlement, and bargains only at Sabina’s current position', () => {
  const { s } = pursue();
  const vigil = { x: -206.3, z: -4.5 };
  stepRoute(s, vigil, 4.9);
  expect(s.shipment?.status).toBe('reported');
  expect(shipmentReply(s, vigil)).toBeUndefined();
  expect(routeActions(s, vigil)).toEqual([]);
  stepRoute(s, vigil, 0, 'KeyF');
  expect(s.gold).toBe(8);
  expect(s.result).toBeNull();
  stepRoute(s, vigil, 1);
  expect(routeActions(s, { x: -207, z: -7 })).toEqual([]);
  const nearby = { x: -206.32, z: -3.9 };
  expect(routeActions(s, nearby).map((a) => a.key)).toEqual(['KeyE', 'KeyF']);
  stepRoute(s, nearby, 0, 'KeyF');
  expect(s.shipment?.berth).toBe(true);
  expect(shipmentReply(s, nearby)).toBeUndefined();
});

it('a Watch report survives reload mid-block and a stale sale or payment cannot transfer cargo twice', () => {
  const state = { ...newPayroll('watch', 4), forkClaim: true };
  const route = newRoute(state);
  const start = {
    ...watchFork,
    hx: -187,
    hz: -9,
    facing: 0,
    horseHeading: 0,
    mounted: true,
    woods: {},
  };
  stepRoute(route, watchFork, 0, 'KeyE');
  stepRoute(route, watchFork, 5.9, 'KeyF');
  const saved = { state, route, start, started: true, takeOnArrival: false };
  const resumed = restoreOperation(JSON.parse(JSON.stringify(saved)), start).route!;
  expect(resumed.shipment).toMatchObject({ owner: 'watch', status: 'reported', berth: false });
  expect(routeActions(resumed, sabinaPost)).toEqual([]);
  const legacy = structuredClone(saved);
  delete legacy.route.shipment!.barProgress;
  const posted = restoreOperation(legacy, start).route!;
  expect(routeActions(posted, sabinaPost).map((a) => a.key)).toEqual(['KeyE']);
  stepRoute(resumed, watchFork, 1, 'KeyE');
  expect(resumed.gold).toBe(4);
  expect(shipmentReply(resumed, sabinaPost)).toContain('Watch');
  expect(routeActions(resumed, sabinaPost).map((a) => a.key)).toEqual(['KeyE']);
  stepRoute(resumed, sabinaPost, 0, 'KeyF');
  expect(resumed.result).toBeNull();
  stepRoute(resumed, sabinaPost, 0, 'KeyE');
  expect(resumed).toMatchObject({
    gold: 4,
    result: 'watch',
    pass: 'escort',
    shipment: { owner: 'watch', berth: false },
  });
  route.shipment!.barProgress = -1;
  expect(() => restoreOperation(saved, start)).toThrow('Invalid operation');
});

it('reload keeps a running report and rejects forged ownership, reports and passenger rights', () => {
  const { s: route, state } = pursue();
  const start = {
    ...watchFork,
    hx: -187,
    hz: -9,
    facing: 0,
    horseHeading: 0,
    mounted: true,
    woods: {},
  };
  const checkpoint = { state, route, start, started: true, takeOnArrival: false };
  const restored = restoreOperation(JSON.parse(JSON.stringify(checkpoint)), start);
  expect(restored.route).toEqual(route);
  for (const change of [
    { berth: true },
    { status: 'reported' },
    { owner: 'merchant' },
    { runner: { x: Infinity, z: 0 } },
  ]) {
    const invalid = structuredClone(checkpoint);
    Object.assign(invalid.route.shipment!, change);
    expect(() => restoreOperation(invalid, start)).toThrow('Invalid operation');
  }
});

function ride(s: RouteOperation, a: Point, b: Point) {
  const frames = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 15);
  for (let i = 1; i <= frames; i++) {
    const p = { x: a.x + ((b.x - a.x) * i) / frames, z: a.z + ((b.z - a.z) * i) / frames };
    stepRoute(s, p, 1 / 60);
    if (transferring(s)) {
      if (s.millGuard?.action === 'seized')
        expect(routeObjective(s, p).slice(1)).toEqual(['Mill guard', s.millGuard]);
      stepRoute(s, p, 0.7);
    }
    if (!s.carrying) throw Error('Lost the cart');
  }
}
it.each(['guard', 'verify', 'legacy'])(
  'mill delivery honors a %s shipment and pays at most once',
  (kind) => {
    const s = newRoute({
      ...newPayroll(undefined, 0),
      load: kind === 'guard' ? 'passage' : 'evidence',
      caseOwner: 'player',
    });
    stepRoute(
      s,
      warehouseApproach,
      1,
      kind === 'guard' ? 'KeyF' : kind === 'verify' ? 'KeyG' : 'KeyE',
    );
    expect(s.carrying).toBe(true);
    ride(s, warehouseApproach, yardTurn);
    for (const e of paths.mill) ride(s, e.a, e.b);
    stepRoute(s, merchantHandoff, 1, 'KeyE');
    stepRoute(s, merchantHandoff, 1, 'KeyE');
    expect(s.gold).toBe(kind === 'legacy' ? 0 : 8);
    expect(s.result).toBe('merchant');
    expect(validShipment(s)).toBe(true);
    expect(!!s.shipment?.berth).toBe(kind !== 'legacy');
    if (kind === 'verify') {
      const signed = newSignal(s);
      stepSignal(signed, bell, 0, 'KeyE');
      const warning = signalActions(signed, gate).find((a) => a.key === 'KeyF')!.detail;
      expect(warning).toContain('identifies Marcus');
      expect(warning).toContain('Sabina');
      stepSignal(signed, gate, 2, 'KeyF');
      expect(newHarbor(signed)).toMatchObject({ captive: true, sabinaBerth: true });
    }
  },
);

it.each([0, 4])(
  'a guarded load hauled back from the fork can lose ammunition or buy it back with %i gold',
  (gold) => {
    const { s } = fork();
    s.gold = gold;
    for (const e of [...paths.road].reverse()) {
      if (e.b.x === -191) {
        const stop = { x: -212.5, z: -3.7 };
        ride(s, e.b, stop);
        stepRoute(s, stop, 3);
        expect(s.inspection).toBe('seized');
        stepRoute(s, stop, 1, 'KeyG');
        expect(s.inspection).toBe(gold ? 'returned' : 'seized');
        ride(s, stop, e.a);
      } else ride(s, e.b, e.a);
    }
    for (const e of paths.mill) ride(s, e.a, e.b);
    stepRoute(s, merchantHandoff, 0, 'KeyE');
    expect(s.result).toBe('merchant');
    expect(s.gold).toBe(0);
    expect(s.shipment?.berth).toBe(!!gold);
    expect(validShipment(s)).toBe(true);
  },
);

it.each(['guard', 'verify'] as const)(
  'agree to %s on foot, save mid-load, then mount or risk the army driver',
  (kind) => {
    const state = {
      ...newPayroll(undefined, 4),
      load: kind === 'guard' ? ('passage' as const) : ('evidence' as const),
      caseOwner: 'player' as const,
    };
    const s = newRoute(state);
    const start = {
      ...warehouseApproach,
      hx: -228,
      hz: 17,
      facing: 0,
      horseHeading: 0,
      mounted: false,
      woods: {},
    };
    const key = kind === 'guard' ? 'KeyF' : 'KeyG';
    expect(routeActions(s, start, false).map((a) => a.key)).toEqual(['KeyR', key]);
    stepRoute(s, start, 0, 'KeyE', undefined, false);
    expect(s.loaded).toBe(false);
    const refuse = structuredClone(s);
    stepRoute(refuse, start, 1, 'KeyE');
    expect(refuse.carrying).toBe(true);
    expect(refuse.shipment).toBeUndefined();
    stepRoute(s, start, 0.3, key, undefined, false);
    const restored = restoreOperation(
      JSON.parse(JSON.stringify({ state, route: s, start, started: true, takeOnArrival: false })),
      start,
    ).route!;
    expect(restored).toMatchObject({
      carrying: false,
      loaded: true,
      shipment: { deal: kind, status: 'pledged', owner: 'sabina' },
    });
    stepRoute(restored, start, 60);
    expect(routeObjective(restored, start)[0]).toMatch(/army takes/);
    expect(routeActions(restored, start, false).map((a) => a.key)).toEqual(['KeyR']);
    stepRoute(restored, start, 1, 'KeyE', undefined, false);
    expect(restored.carrying).toBe(false);
    const lost = structuredClone(restored);
    stepRoute(lost, { x: yardTurn.x + 1, z: 23 }, 60);
    expect(lost.convoy?.phase).toBe('unloading');
    expect(validShipment(lost)).toBe(true);
    stepRoute(restored, start, 0, 'KeyE');
    expect(restored.carrying).toBe(true);
    ride(restored, start, yardTurn);
    for (const e of paths.mill) ride(restored, e.a, e.b);
    stepRoute(restored, merchantHandoff, 0, 'KeyE');
    expect(restored.shipment).toMatchObject({
      berth: true,
      status: 'delivered',
      owner: 'merchant',
    });
    expect(restored.gold).toBe(12);
  },
);
it('cutting off the driver at the wheel saves the same load, stepping away loses it', () => {
  const state = { ...newPayroll(undefined, 4), load: 'passage' as const };
  const s = newRoute(state);
  stepRoute(s, warehouseApproach, 1, 'KeyF');
  stepRoute(s, warehouseApproach, 0, 'KeyQ');
  const outside = { x: yardTurn.x + 1, z: 23 };
  for (let i = 0; i < 600 && s.convoy?.phase !== 'unloading'; i++) stepRoute(s, outside, 0.1);
  expect(s.convoy?.phase).toBe('unloading');
  const wheel = exposedWheel;
  expect(routeObjective(s, wheel)[2]).toEqual(wheel);
  stepRoute(s, wheel, 0, 'KeyG');
  expect(s.convoy?.phase).toBe('unloading');
  stepRoute(s, wheel, 2);
  expect(routeActions(s, wheel).map((a) => a.label)).toEqual(['Drive him off the ammunition']);
  const start = {
    ...wheel,
    hx: wheel.x,
    hz: wheel.z,
    mounted: true,
    facing: 0,
    horseHeading: 0,
    woods: {},
  };
  const saved = restoreOperation(
    JSON.parse(JSON.stringify({ state, route: s, start, started: true, takeOnArrival: false })),
    start,
  ).route!;
  expect(saved.convoy).toEqual(s.convoy);
  const forged = structuredClone(saved);
  forged.convoy!.unload = -1;
  expect(validShipment(forged)).toBe(false);
  const legacy = structuredClone(saved);
  delete legacy.convoy!.unload;
  expect(routeActions(legacy, wheel)[0].label).toContain('army pass');
  const other = { x: 2 * watchFork.x - wheel.x, z: 2 * watchFork.z - wheel.z };
  stepRoute(saved, other, 1.1, 'KeyG');
  expect(saved.result).toBeNull();
  expect(routeActions(saved, wheel)).toEqual([]);
  stepRoute(saved, other, 1);
  stepRoute(saved, other, 0, 'KeyG');
  expect(saved.shipment).toMatchObject({ status: 'lost', berth: false, owner: 'army' });
  expect(saved.gold).toBe(4);
  expect(validShipment(saved)).toBe(true);
  stepRoute(s, wheel, 0, 'KeyG');
  expect(s.convoy?.phase).toBe('stopped');
  stepRoute(s, wheel, 0, 'KeyE');
  const bend = paths.road.at(-1)!.a;
  ride(s, wheel, bend);
  const lure = { x: -202, z: -4 };
  ride(s, bend, lure);
  expect(routeObjective(s, lure)[1]).toBe('Mill road');
  const short = structuredClone(s);
  ride(short, lure, paths.road[3].a);
  ride(short, paths.road[2].b, paths.road[2].a);
  expect(short.inspection).toBe('seized');
  stepRoute(s, lure, 0, 'KeyQ');
  expect(s.carrying).toBe(false);
  expect(routeObjective(s, lure)[0]).toMatch(/west toward the inspector/);
  // Ride within his sight without the cart, then take the intact load back.
  for (let i = 1; i <= 90; i++) stepRoute(s, { x: lure.x - i / 15, z: lure.z }, 1 / 60);
  expect(s.inspection).toBe('diverted');
  stepRoute(s, lure, 1, 'KeyE');
  ride(s, lure, paths.road[3].a);
  for (const e of paths.road.slice(0, -2).reverse()) ride(s, e.b, e.a);
  for (const e of paths.mill) ride(s, e.a, e.b);
  stepRoute(s, merchantHandoff, 0, 'KeyE');
  expect(s.shipment).toMatchObject({ status: 'delivered', berth: true, owner: 'merchant' });
  expect(s.gold).toBe(12);
  expect(validShipment(s)).toBe(true);
  for (const route of [saved, s]) {
    const signal = newSignal(route);
    stepSignal(signal, bell, 0, 'KeyE');
    stepSignal(signal, gate, 2, 'KeyE');
    expect(!!newHarbor(signal).sabinaBerth).toBe(route === s);
  }
});

it.each(['guard', 'verify', 'decline'] as const)(
  'abandoning %s turns the actual cart into a recoverable convoy',
  (kind) => {
    const state = {
      ...newPayroll(undefined, 4),
      load: kind === 'guard' ? ('passage' as const) : ('evidence' as const),
      caseOwner: 'player' as const,
    };
    const s = newRoute(state);
    stepRoute(s, warehouseApproach, 90);
    expect(s.loaded).toBe(false);
    expect(s.convoy?.phase).toBe('waiting');
    if (kind !== 'decline') {
      stepRoute(s, warehouseApproach, 1, kind === 'guard' ? 'KeyF' : 'KeyG');
      stepRoute(s, warehouseApproach, 0, 'KeyQ');
    }
    stepRoute(s, warehouseApproach, 120);
    expect(s.convoy?.phase).toBe('waiting');
    const outside = { x: yardTurn.x + 1, z: 23 };
    stepRoute(s, outside, 4);
    expect(s.convoy?.phase).toBe('hauling');
    expect(s.cargo.x).toBeGreaterThan(-231);
    const start = {
      ...outside,
      hx: outside.x,
      hz: outside.z,
      facing: 0,
      horseHeading: 0,
      mounted: false,
      woods: {},
    };
    const restored = restoreOperation(
      JSON.parse(JSON.stringify({ state, route: s, start, started: true, takeOnArrival: false })),
      start,
    ).route!;
    expect(restored).toEqual(JSON.parse(JSON.stringify(s)));
    stepRoute(s, { x: s.cargo.x - 2, z: s.cargo.z }, 0, 'KeyG');
    expect(s.convoy?.phase).toBe('hauling');
    const block = { x: s.cargo.x + 3.8, z: s.cargo.z };
    stepRoute(s, block, 10);
    expect(s.cargo.x).toBeLessThan(block.x - 2.5);
    stepRoute(s, block, 0, 'KeyG');
    expect(s.convoy?.phase).toBe('stopped');
    const stopped = { ...s.cargo };
    stepRoute(s, outside, 8);
    expect(s.cargo).toEqual(stopped);
    stepRoute(s, block, 0, 'KeyE');
    ride(s, block, yardTurn);
    for (const e of paths.mill) ride(s, e.a, e.b);
    stepRoute(s, merchantHandoff, 0, 'KeyE');
    expect(s.result).toBe('merchant');
    expect(!!s.shipment?.berth).toBe(kind !== 'decline');
    expect(validShipment(s)).toBe(true);
    stepRoute(restored, outside, 60);
    expect(restored.convoy?.phase).toBe('unloading');
    expect(restored.result).toBeNull();
    expect(routeActions(restored, outside)).toHaveLength(0);
    expect(validShipment(restored)).toBe(true);
    const forged = structuredClone(restored);
    forged.cargo.x -= 2;
    expect(validShipment(forged)).toBe(false);
    for (const buyBack of [false, true]) {
      const lost = structuredClone(restored);
      stepRoute(lost, watchFork, 0, 'KeyE');
      expect(lost.carrying).toBe(false);
      stepRoute(lost, watchFork, 0, buyBack ? 'KeyF' : 'KeyG', undefined, false);
      stepRoute(lost, watchFork, 0, 'KeyF');
      expect(lost.result).toBe(buyBack ? 'watch' : 'army');
      expect(lost.gold).toBe(buyBack ? 0 : 4);
      expect(validShipment(lost)).toBe(true);
      const sig = newSignal(lost);
      stepSignal(sig, bell, 0, 'KeyE');
      stepSignal(sig, gate, 2, 'KeyE');
      const h = newHarbor(sig);
      expect(h.sabinaBerth).toBeFalsy();
      expect(h.enemy.strength).toBe(buyBack ? 3 : 4);
      if (buyBack) expect(h.escortOrder).not.toBe('signal');
    }
  },
);
it('a barricade keeps the driver out, and penniless riders can still claim an unpaid pass', () => {
  const st = { ...newPayroll('barricade', 0), load: 'passage' as const };
  const road = newRoute(st);
  const outside = { x: yardTurn.x + 1, z: 23 };
  stepRoute(road, warehouseApproach, 1);
  stepRoute(road, outside, 90);
  expect(road.loaded).toBe(false);
  const broke = newRoute({ ...st, entry: undefined });
  stepRoute(broke, warehouseApproach, 1);
  stepRoute(broke, outside, 90);
  expect(routeActions(broke, watchFork).map((o) => o.key)).toEqual(['KeyG']);
  stepRoute(broke, watchFork, 0, 'KeyG');
  expect(broke.pass).toBe('army');
});

it.each(['guard', 'verify'] as const)(
  'keeps the same %s wagon and ammunition but loses the berth if Sabina’s oarsman falls',
  (kind) => {
    const s = newRoute({
      ...newPayroll(undefined, 0),
      load: kind === 'guard' ? 'passage' : 'evidence',
      caseOwner: 'player',
      yardAlarm: true,
    });
    stepRoute(s, warehouseApproach, 1, kind === 'guard' ? 'KeyF' : 'KeyG');
    ride(s, warehouseApproach, yardTurn);
    for (const e of paths.road.slice(0, 2)) ride(s, e.a, e.b);
    const entry = { x: -214, z: -2.35 };
    ride(s, paths.road[2].a, entry);
    expect(routeActions(s, entry).find((a) => a.key === 'Digit2')?.detail).toContain('berth');
    stepRoute(s, entry, 1, 'Digit2');
    expect(s.shipment?.screen?.action).toBe('hold');
    expect(validShipment(s)).toBe(true);
    const unhitched = structuredClone(s);
    stepRoute(unhitched, entry, 0, 'KeyQ');
    expect(unhitched.carrying).toBe(false);
    expect(unhitched.shipment?.screen?.action).toBe('recall');
    expect(validShipment(unhitched)).toBe(true);
    const cancel = structuredClone(s);
    stepRoute(cancel, entry, 4, 'Digit2');
    expect(cancel.shipment?.screen?.action).toBe('recall');
    expect(routeActions(cancel, entry).some((a) => a.key === 'Digit2')).toBe(false);
    expect(cancel.inspection).toBe('closing');
    const cover = { x: -210.4, z: -3.56 };
    ride(s, entry, cover);
    expect(routeActions(s, cover).map((a) => a.key)).toContain('KeyG');
    const state = {
      ...newPayroll(undefined, 0),
      load: kind === 'guard' ? 'passage' : 'evidence',
      caseOwner: 'player',
      yardAlarm: true,
    };
    const checkpoint = JSON.parse(
      JSON.stringify({ route: s, state, start: cover, started: true, takeOnArrival: false }),
    );
    const saved = restoreOperation(checkpoint, {
      ...cover,
      hx: cover.x,
      hz: cover.z,
      facing: 0,
      horseHeading: 0,
      mounted: true,
      woods: {},
    }).route!;
    expect(saved).toEqual(s);
    for (const protect of [true, false]) {
      const shared = structuredClone(saved);
      stepRoute(shared, entry, 0, 'KeyG');
      expect(shared.shipment?.screen?.action).toBe('hold');
      stepRoute(shared, cover, 5, protect ? 'KeyG' : undefined);
      expect(shared.shipment?.screen?.action).toBe(protect ? 'safe' : 'held');
      expect(shared.inspection).toBe('diverted');
      expect(validShipment(shared)).toBe(true);
      ride(shared, cover, paths.road[2].a);
      for (const e of paths.road.slice(0, 2).reverse()) ride(shared, e.b, e.a);
      for (const e of paths.mill) ride(shared, e.a, e.b);
      stepRoute(shared, merchantHandoff, 0, 'KeyE');
      expect(shared.gold).toBe(8);
      expect(shared.result).toBe('merchant');
      expect(shared.shipment?.berth).toBe(protect);
      expect(validShipment(shared)).toBe(true);
      const gateState = newSignal(shared);
      stepSignal(gateState, bell, 0, 'KeyE');
      stepSignal(gateState, gate, 2, 'KeyE');
      expect(!!newHarbor(gateState).sabinaBerth).toBe(protect);
      shared.shipment!.berth = !protect;
      expect(validShipment(shared)).toBe(false);
    }
  },
);

it('the driver stops at a real crew barrier, breaks through after a capture or yields if protected', () => {
  const s = newRoute({ ...newPayroll(undefined, 0), load: 'passage', caseOwner: 'player' });
  const wait = { x: -219, z: 22 };
  stepRoute(s, warehouseApproach, 1, 'KeyF');
  stepRoute(s, warehouseApproach, 0, 'KeyQ');
  for (let i = 0; i < 2000 && s.cargo.x < -216; i++) stepRoute(s, wait, 1 / 30);
  expect(s.convoy?.phase).toBe('hauling');
  stepRoute(s, wait, 2.9, 'Digit2');
  expect(s.shipment?.screen?.action).toBe('hold');
  expect(s.towSpeed).toBe(0);
  expect(validShipment(s)).toBe(true);
  const lost = structuredClone(s);
  stepRoute(lost, wait, 35);
  expect(lost.shipment?.screen?.action).toBe('held');
  expect(lost.convoy?.phase).toBe('unloading');
  expect(validShipment(lost)).toBe(true);
  stepRoute(lost, watchFork, 1, 'KeyG');
  expect(validShipment(lost)).toBe(true);
  const bend = { x: -210.4, z: -3.56 };
  stepRoute(s, bend, 4, 'KeyG');
  expect(s.convoy?.phase).toBe('stopped');
  expect(s.shipment?.screen?.action).toBe('safe');
  stepRoute(s, bend, 0, 'KeyE');
  expect(s.carrying).toBe(true);
  expect(validShipment(s)).toBe(true);
});

it.each(['guard', 'verify'] as const)(
  'an alarm exposes the %s load at the mill wheel, clean runs stay quiet',
  (kind) => {
    for (const decision of ['shield', 'spend', 'lose', 'quiet']) {
      const state = {
        ...newPayroll(undefined, 0),
        load: kind === 'guard' ? ('passage' as const) : ('evidence' as const),
        caseOwner: 'player' as const,
        yardAlarm: decision !== 'quiet',
        ally: true,
      };
      const s = newRoute(state);
      stepRoute(s, warehouseApproach, 1, kind === 'guard' ? 'KeyF' : 'KeyG');
      ride(s, warehouseApproach, yardTurn);
      for (const e of paths.mill.slice(0, 2)) ride(s, e.a, e.b);
      const center = { x: -218.6, z: 25.8 };
      ride(s, paths.mill[2].a, center);
      expect(routeActions(s, center).some((a) => a.key === 'KeyG')).toBe(false);
      expect(routeActions(s, center).some((a) => a.key === 'Digit3')).toBe(decision !== 'quiet');
      if (decision === 'spend') stepRoute(s, center, 0, 'Digit3');
      const edge = { x: -217.97, z: 26.2 };
      ride(s, center, edge);
      expect(routeActions(s, edge).some((a) => a.key === 'KeyG')).toBe(
        decision === 'lose' || decision === 'shield',
      );
      const checkpoint = JSON.parse(
        JSON.stringify({ route: s, state, start: edge, started: true, takeOnArrival: false }),
      );
      const saved = restoreOperation(checkpoint, {
        ...edge,
        hx: edge.x,
        hz: edge.z,
        facing: 0,
        horseHeading: 0,
        mounted: true,
        woods: {},
      }).route!;
      expect(saved).toEqual(s);
      if (decision === 'shield') stepRoute(saved, edge, 0, 'KeyG');
      ride(saved, edge, paths.mill[2].b);
      for (const e of paths.mill.slice(3)) ride(saved, e.a, e.b);
      expect(saved.inspection === 'seized').toBe(decision === 'lose');
      stepRoute(saved, merchantHandoff, 0, 'KeyE');
      stepRoute(saved, merchantHandoff, 0, 'KeyE');
      expect(saved.gold).toBe(decision === 'lose' ? 4 : 8);
      expect(saved.result).toBe('merchant');
      expect(validShipment(saved)).toBe(true);
      const sig = newSignal(saved);
      stepSignal(sig, bell, 0, 'KeyE');
      stepSignal(sig, gate, 2, 'KeyE');
      const h = newHarbor(sig, state.ally && !state.favor);
      expect(!!h.sabinaBerth).toBe(kind === 'verify' || decision !== 'lose');
      expect(h.rook).toBe(decision !== 'spend');
    }
  },
);

it('hearing Marcus at a roadblock costs mill pay and family seats unless you defend the wheel', () => {
  for (const mode of ['moving', 'aborted', 'stopped', 'defended']) {
    const state = { ...newPayroll('trade'), load: 'passage' as const, freed: true };
    const s = newRoute(state, {
      stage: 'lead',
      leadSource: 'marcus',
      began: 0,
      resolved: 12,
      ...(mode !== 'moving' && { blockedAt: 7, clearedAt: mode === 'aborted' ? 9 : 12 }),
    });
    expect(s.yardAlarm).toBeUndefined();
    stepRoute(s, warehouseApproach, 1, 'KeyF');
    ride(s, warehouseApproach, yardTurn);
    for (const e of paths.mill.slice(0, 2)) ride(s, e.a, e.b);
    const edge = { x: -217.97, z: 26.2 };
    ride(s, paths.mill[2].a, edge);
    const alerted = mode === 'stopped' || mode === 'defended';
    expect(routeActions(s, edge).some((a) => a.key === 'KeyG')).toBe(alerted);
    expect(s.message.includes('cage escort')).toBe(alerted);
    expect(validShipment(s)).toBe(true);
    if (mode === 'defended') stepRoute(s, edge, 0, 'KeyG');
    ride(s, edge, paths.mill[2].b);
    for (const e of paths.mill.slice(3)) ride(s, e.a, e.b);
    stepRoute(s, merchantHandoff, 0, 'KeyE');
    stepRoute(s, merchantHandoff, 0, 'KeyE');
    expect(s.result).toBe('merchant');
    expect(s.gold).toBe(mode === 'stopped' ? 8 : 12);
    expect(validShipment(s)).toBe(true);
    const sig = newSignal(s);
    stepSignal(sig, bell, 0, 'KeyE');
    stepSignal(sig, gate, 2, 'KeyE');
    expect(!!newHarbor(sig).sabinaBerth).toBe(mode !== 'stopped');
  }
});
it.each(['vouch', 'shield', 'lose', 'recover', 'filed'] as const)(
  'the booking report changes the same mill run and leaves a way out (%s)',
  (play) => {
    const state = newPayroll(undefined, 4);
    state.freed = true;
    state.load = 'evidence';
    if (play === 'vouch') {
      state.caseOwner = 'tomas';
      state.readCase = true;
    } else {
      if (play === 'filed') state.caseFiled = true;
      else state.booked = state.captured = true;
      state.caseOwner = 'player';
    }
    const s = newRoute(state);
    expect(s.yardAlarm).toBeUndefined();
    expect(validShipment(s)).toBe(true);
    stepRoute(s, warehouseApproach, 1, 'KeyE');
    if (play === 'vouch') {
      expect(s.millGuard).toBeUndefined();
      stepRoute(s, warehouseApproach, 0, 'Digit2');
      expect(s.order).toBe('tomas');
    } else {
      expect(routeObjective(s, warehouseApproach)[0]).toContain(
        play === 'filed' ? 'clerk' : 'Tomas',
      );
      expect(s.millGuard?.action).toBe('watch');
      if (play === 'filed') expect(s.brothersSeparated).toBeUndefined();
      else expect(validShipment({ ...s, brothersSeparated: false })).toBe(false);
      stepRoute(s, warehouseApproach, 0, 'Digit2');
      expect(s.order).toBeNull();
    }
    ride(s, warehouseApproach, yardTurn);
    for (const { a, b } of paths.mill) {
      if (b === millPost && play === 'shield') {
        const wheel = { x: -217.85, z: 26.75 };
        ride(s, a, wheel);
        expect(s.millGuard?.action).toBe('close');
        const start = {
          ...wheel,
          hx: wheel.x,
          hz: wheel.z,
          mounted: true,
          facing: 0,
          horseHeading: 0,
          woods: {},
        };
        const checkpoint = { state, route: s, start, started: true, takeOnArrival: false };
        const resumed = restoreOperation(JSON.parse(JSON.stringify(checkpoint)), start);
        expect(resumed.route).toEqual(s);
        const invalid = structuredClone(checkpoint);
        invalid.state.booked = false;
        expect(() => restoreOperation(invalid, start)).toThrow('Invalid operation');
        expect(routeActions(s, wheel).find((o) => o.key === 'KeyG')?.target).toBe(s.millGuard);
        stepRoute(s, wheel, 0, 'KeyG');
        ride(s, wheel, b);
      } else ride(s, a, b);
      if (b === millPost && play !== 'vouch') {
        expect(s.millGuard?.action).toBe(play === 'shield' ? 'yield' : 'seized');
        stepRoute(s, b, 0, 'KeyE');
        if (play === 'shield') expect(s.order).toBe('forgery');
        else {
          expect(s.order).toBeNull();
          expect(s.gold).toBe(4);
          expect(routeActions(s, b).find((o) => o.key === 'KeyG')?.target).toBe(s.millGuard);
          if (play === 'recover') {
            stepRoute(s, b, 0, 'KeyG');
            expect(s.gold).toBe(0);
            expect(validShipment(s)).toBe(true);
            expect(validShipment({ ...s, cargo: { ...s.cargo, z: 25 } })).toBe(false);
            const start = {
              ...b,
              hx: b.x,
              hz: b.z,
              mounted: true,
              facing: 0,
              horseHeading: 0,
              woods: {},
            };
            const check = { state, route: s, start, started: true, takeOnArrival: false };
            const saved = () => restoreOperation(JSON.parse(JSON.stringify(check)), start).route!;
            expect(routeActions(s, b)).toEqual([]);
            stepRoute(s, b, 0.95);
            const resumed = saved();
            expect(resumed.inspection).toBe('returned');
            stepRoute(resumed, b, 1.05, 'KeyG');
            stepRoute(s, b, 1.05);
            expect(resumed).toEqual(s);
            expect(s.gold).toBe(0);
            expect(s.inspection).toBe('returned');
            expect(validShipment(s)).toBe(true);
            for (const e of paths.mill.slice(0, -1).reverse()) ride(s, e.b, e.a);
            for (const e of paths.road) ride(s, e.a, e.b);
            stepRoute(s, watchFork, 0, 'KeyF');
            expect(s.result).toBe('watch');
            return;
          }
        }
      }
    }
    stepRoute(s, merchantHandoff, 1, 'KeyE');
    expect(s.result).toBe('merchant');
    expect(s.gold).toBe(play === 'vouch' ? 12 : play === 'shield' ? 8 : 4);
    expect(validShipment(s)).toBe(true);
  },
);
