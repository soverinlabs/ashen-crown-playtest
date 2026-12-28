import { restoreOperation } from '../src/frontier/flow/operation-save';
import { bell, gate, newSignal, stepSignal, signalActions } from '../src/sim/south-hollow';
import { harborActions, newHarbor, stepHarbor, watchRelief } from '../src/sim/harbor-operation';
import { describe, expect, it } from 'vitest';
import { validShipment } from '../src/sim/shipment';
import {
  intakeCase,
  intakeRail,
  payrollActions,
  payrollOutcome,
  newPayroll,
  stepPayroll,
  warehouseApproach,
  warehouseLoad,
  westCrossing,
  yardTurn,
  yardLots,
  type Payroll,
  type Point,
} from '../src/sim/payroll';
import {
  cartStart,
  exchangePost,
  eastBend,
  loadSeconds,
  merchantHandoff,
  newRoute,
  paths,
  routeActions,
  routeObjective,
  stepRoute,
  transferring,
  watchFork,
  type RouteOperation,
} from '../src/sim/route-operation';

function loaded(overrides: Partial<Payroll> = {}) {
  const state = newRoute({ ...newPayroll(), load: 'evidence', caseOwner: 'player', ...overrides });
  stepRoute(state, warehouseApproach, loadSeconds, 'KeyE');
  expect(state.loading).toBe(0);
  expect(state.carrying).toBe(true);
  return state;
}
function ride(s: RouteOperation, a: Point, b: Point, speed = 4.5) {
  const frames = Math.ceil((Math.hypot(b.x - a.x, b.z - a.z) / speed) * 60);
  for (let i = 1; i <= frames; i++) {
    const p = { x: a.x + ((b.x - a.x) * i) / frames, z: a.z + ((b.z - a.z) * i) / frames };
    const old = { ...s.cargo };
    stepRoute(s, p, 1 / 60);
    if (transferring(s)) stepRoute(s, p, 0.7);
    if (!s.carrying || Math.hypot(old.x - s.cargo.x, old.z - s.cargo.z) > 7 / 60 + 1e-6)
      throw new Error('Lost cart or jumped along the route');
  }
}
const approach = { x: -214, z: -2.4 };
function lure(s: RouteOperation) {
  stepRoute(s, approach, 0, 'KeyQ');
  expect(s.carrying).toBe(false);
  const cargo = { ...s.cargo };
  for (let frame = 1; frame <= 120; frame++) {
    const x = approach.x + Math.min(frame, 120 - frame) * 0.1;
    stepRoute(s, { x, z: -3.5 }, 1 / 60);
  }
  expect(s.inspection).toBe('diverted');
  expect(s.cargo).toEqual(cargo);
  stepRoute(s, approach, 0, 'KeyE');
  expect(s.carrying).toBe(true);
}
function travel(s: RouteOperation, branch: 'road' | 'mill', atPost?: (p: Point) => void) {
  ride(s, warehouseApproach, yardTurn);
  for (const [i, e] of paths[branch].entries()) {
    if (branch === 'road' && i === 2) {
      ride(s, e.a, approach);
      if (!atPost) {
        const papers = routeActions(s, approach).find((a) => a.key === 'KeyF');
        if (papers) stepRoute(s, approach, 0, papers.key);
        else lure(s);
      }
      ride(s, approach, e.b);
      atPost?.(e.b);
      if (atPost) stepRoute(s, e.b, 0, 'KeyF');
      continue;
    }
    ride(s, e.a, e.b);
    if (i === 2) atPost?.(e.b);
  }
}
describe('Ardea shipment', () => {
  function patrolRun(overrides: Partial<Payroll> = {}, speed = 4.5) {
    const s = loaded(overrides);
    ride(s, warehouseApproach, yardTurn, speed);
    ride(s, yardTurn, paths.road[0].b, speed);
    ride(s, paths.road[0].b, paths.road[1].b, speed);
    ride(s, paths.road[1].b, approach, speed);
    expect(s.inspection).toBe('closing');
    return s;
  }
  it.each([false, true])('reaches the inspector after a broken seal, market crew %s', (called) => {
    const cargo = newPayroll('expose', 4, undefined, false, 'marcus', undefined, true, 15);
    const p = { x: -221.1, z: 3.1 };
    if (called) stepPayroll(cargo, p, 0, 'KeyQ');
    stepPayroll(cargo, p, 16);
    for (const lot of [1, 0, 0]) stepPayroll(cargo, yardLots[lot], 0, 'KeyE');
    expect(cargo.load).toBe('evidence');
    const s = patrolRun(cargo);
    const action = (at: Point) => routeActions(s, at).find((a) => a.key === 'KeyF')?.label;
    if (called) {
      expect(action(approach)).toContain('docket');
      stepRoute(s, approach, 0, 'KeyF');
      expect(s.inspection).toBe('cleared');
    } else {
      expect(action(approach)).toBeUndefined();
      ride(s, approach, eastBend);
      const post = { ...eastBend };
      while (post.x < -205 && !transferring(s)) {
        post.x += 4.5 / 60;
        stepRoute(s, post, 1 / 60);
      }
      stepRoute(s, post, 0.7);
      expect(action(post)).toContain('surrender gate pass');
      stepRoute(s, post, 0, 'KeyF');
      expect(s.inspection).toBe('returned');
    }
    expect(s.witness).toBeUndefined();
    expect(s.gold).toBe(4);
  });
  function finishRoad(s: RouteOperation, p: Point, key: string) {
    ride(s, p, paths.road[3].b);
    ride(s, paths.road[3].b, watchFork);
    stepRoute(s, watchFork, 0, key);
  }
  function pursuit() {
    const s = patrolRun({ gold: 0, entry: 'watch' });
    ride(s, approach, eastBend);
    const p = { ...eastBend };
    while (p.x < -205 && !transferring(s)) {
      p.x += 4.5 / 60;
      stepRoute(s, p, 1 / 60);
    }
    stepRoute(s, p, 0.7);
    expect(routeActions(s, p).find((a) => a.key === 'KeyQ')?.label).toContain('buyer');
    stepRoute(s, p, 0, 'KeyQ');
    expect(s).toMatchObject({ inspection: 'seized', sale: 'chase', carrying: false });
    return { s, p };
  }
  it('intercept from the front returns one pack by hand while the same sale watched from the fork buys a quay rescue', () => {
    const { s, p } = pursuit();
    const cargo = { ...s.cargo };
    stepRoute(s, p, 2.5);
    stepRoute(s, { x: s.inspector.x - 1, z: s.inspector.z + 1 }, 0, 'KeyG');
    expect(s.sale).toBe('chase');
    const returned = structuredClone(s);
    stepRoute(returned, { x: s.inspector.x + 1, z: s.inspector.z + 1 }, 0, 'KeyG');
    expect(returned.sale).toBe('return');
    expect(returned.inspection).toBe('seized');
    const canceled = structuredClone(returned);
    stepRoute(canceled, p, 1, 'KeyE');
    expect(canceled).toMatchObject({ sale: 'abandoned', carrying: true, inspection: 'seized' });
    finishRoad(canceled, p, 'KeyE');
    stepRoute(canceled, exchangePost, 12);
    expect(canceled).toMatchObject({ result: 'army', gold: 4, sale: 'sold' });
    expect(canceled.inspectorLead).toBeUndefined();
    stepRoute(returned, p, 4);
    expect(returned).toMatchObject({ inspection: 'returned', gold: 0, cargo });
    expect(returned.sale).toBeUndefined();
    const missed = structuredClone(s);
    stepRoute(missed, p, 9);
    expect(missed.sale).toBe('sold');
    const near = { x: exchangePost.x - 1.55, z: exchangePost.z };
    stepRoute(missed, near, 1, 'KeyG');
    expect(missed.inspectorLead).toBeUndefined();
    stepRoute(s, near, 9);
    expect(s.sale).toBe('witnessed');
    expect(validShipment(s)).toBe(true);
    expect(validShipment({ ...s, carrying: true })).toBe(false);
    const start = {
      x: -235,
      z: 1,
      hx: -235,
      hz: 1,
      facing: 0,
      horseHeading: 0,
      mounted: true,
      woods: {},
    };
    const state: Payroll = {
      ...newPayroll(),
      gold: 0,
      entry: 'watch',
      load: 'evidence',
      caseOwner: 'player',
    };
    const saved = (route: RouteOperation) =>
      restoreOperation(
        JSON.parse(JSON.stringify({ start, state, started: true, takeOnArrival: false, route })),
        start,
      ).route!;
    expect(saved(returned).inspection).toBe('returned');
    expect(() => saved({ ...s, inspector: cargo })).toThrow('Invalid operation checkpoint');
    const seen = saved(s);
    stepRoute(seen, p, 0, 'KeyG');
    expect(seen.inspectorLead).toBeUndefined();
    stepRoute(seen, near, 0, 'KeyG');
    expect(seen).toMatchObject({
      sale: 'sold',
      inspectorLead: 'turned',
      inspection: 'seized',
      gold: 0,
      cargo,
    });
    expect(routeActions(seen, near)).toHaveLength(0);
    for (const route of [returned, missed, seen]) {
      expect(validShipment(route)).toBe(true);
      stepRoute(route, p, 0, 'KeyE');
      finishRoad(route, p, 'KeyE');
      expect(route).toMatchObject({ result: 'army', gold: route === returned ? 8 : 4 });
      const sig = newSignal(route);
      stepSignal(sig, bell, 0, 'KeyF');
      stepSignal(sig, gate, 2, 'KeyE');
      const h = newHarbor(sig);
      stepHarbor(h, 1, 'KeyF');
      stepHarbor(h, 12, 'KeyE');
      expect(h.secured).toBe('quay');
      expect(harborActions(h).some((a) => a.label.includes('inspector'))).toBe(route === seen);
      if (route === seen) {
        stepHarbor(h, 12, 'KeyG');
        expect(h).toMatchObject({ secured: 'quay', rescued: true });
      }
    }
  });
  it.each(['KeyQ', 'KeyE'])(
    'the wrong crate inspected with %s changes the next checkpoint across save and reload',
    (key) => {
      const p = newPayroll('watch', 0);
      stepPayroll(p, { ...yardLots[1], z: warehouseApproach.z }, 0, key);
      expect(p.inspectedLots).toBe(2);
      stepPayroll(p, warehouseApproach, 0, 'KeyQ');
      stepPayroll(p, warehouseApproach, 0, 'KeyE');
      stepPayroll(p, warehouseApproach, 0, 'KeyE');
      stepPayroll(p, intakeRail, 0, 'KeyE');
      const route: RouteOperation = JSON.parse(JSON.stringify(newRoute(p)));
      stepRoute(route, warehouseApproach, loadSeconds, 'KeyE');
      ride(route, warehouseApproach, yardTurn);
      ride(route, yardTurn, paths.road[0].b);
      ride(route, paths.road[0].b, paths.road[1].b);
      ride(route, paths.road[1].b, approach);
      stepRoute(route, approach, 0, 'KeyF');
      expect(route.inspection).toBe(key === 'KeyQ' ? 'cleared' : 'closing');
      ride(route, approach, eastBend);
      finishRoad(route, eastBend, 'KeyF');
      expect(route.result).toBe('watch');
      expect(signalActions(newSignal(route), bell).some((a) => a.key === 'Digit1')).toBe(
        key === 'KeyQ',
      );
    },
  );
  it.each(['watch', 'expose', 'records', 'escort'] as const)(
    'the broken seal stops %s clearance but a personal diversion saves the whole delivery',
    (entry) => {
      const s = patrolRun({ entry, yardAlarm: true, gold: 0 });
      expect(s.message).toContain('Broken seal');
      expect(routeObjective(s, approach)[0]).toContain('Broken seal');
      expect(routeActions(s, approach).some((a) => a.key === 'KeyF')).toBe(false);
      stepRoute(s, approach, 0, 'KeyF');
      expect(s.inspection).toBe('closing');
      const ignored = structuredClone(s);
      lure(s);
      for (const route of [s, ignored]) {
        ride(route, approach, eastBend);
        finishRoad(route, eastBend, 'KeyE');
        expect(route.result).toBe('army');
      }
      expect(ignored).toMatchObject({ inspection: 'seized', gold: 4 });
      expect(s).toMatchObject({ inspection: 'diverted', gold: 8 });
    },
  );
  it('Rook or neighbors can still physically draw off an inspector warned about a broken seal', () => {
    const s = patrolRun({ ally: true, yardAlarm: true });
    stepRoute(s, approach, 0, 'Digit3');
    expect(s).toMatchObject({ order: 'rook', rookAvailable: false, inspection: 'diverted' });
    const neighbors = patrolRun({ entry: 'barricade', yardAlarm: true });
    stepRoute(neighbors, approach, 0, 'KeyF');
    expect(neighbors.inspection).toBe('diverted');
    for (const route of [s, neighbors]) {
      expect(route.inspectorLead).toBeUndefined();
      ride(route, approach, eastBend);
      finishRoad(route, eastBend, 'KeyF');
      expect(route.result).toBe('watch');
    }
  });
  it.each([
    ['watch', 'Watch supply permit'],
    ['escort', 'army clerk'],
    ['barricade', 'neighbors'],
    ['expose', 'signed pass'],
    ['records', 'docket'],
  ] as const)('accepts the %s approach only before contact', (entry, paper) => {
    const s = patrolRun({ entry });
    expect(routeActions(s, approach).find((a) => a.key === 'KeyF')?.label).toContain(paper);
    stepRoute(s, approach, 0, 'KeyF');
    expect(s.inspection).toBe(entry === 'barricade' ? 'diverted' : 'cleared');
    finishRoad(s, approach, 'KeyF');
    expect(s.result).toBe('watch');
    expect(signalActions(newSignal(s), bell).some((a) => a.key === 'Digit1')).toBe(
      entry !== 'barricade',
    );
  });
  it.each([
    ['watch', 0],
    ['mill', 2],
    ['trade', 2],
  ] as const)('a %s pledge only recruits the inspector on a paid delivery', (entry, gold) => {
    const s = patrolRun({ entry, gold });
    stepRoute(s, approach, 0, 'KeyQ');
    const verge = { x: -201, z: -4.2 };
    for (let i = 1; i <= 300; i++)
      stepRoute(s, { x: Math.min(verge.x, approach.x + i * 0.09), z: verge.z }, 1 / 60);
    expect(routeActions(s, verge).find((a) => a.key === 'KeyG')?.label).toContain('Pledge');
    stepRoute(s, verge, 0, 'KeyG');
    stepRoute(s, verge, 0, 'KeyG');
    expect(s).toMatchObject({ inspectorLead: 'pledged', gold });
    const copy: RouteOperation = JSON.parse(JSON.stringify(s));
    stepRoute(copy, approach, 3, 'KeyE');
    const mill = structuredClone(copy);
    ride(copy, approach, eastBend);
    finishRoad(copy, eastBend, '');
    const watch = structuredClone(copy);
    expect(routeActions(watch, watchFork).find((a) => a.key === 'KeyF')?.detail).toContain(
      'No pay',
    );
    expect(routeActions(copy, watchFork).find((a) => a.key === 'KeyE')?.label).toContain('4 gold');
    stepRoute(watch, watchFork, 0, 'KeyF');
    stepRoute(copy, watchFork, 0, 'KeyE');
    expect(watch).toMatchObject({ result: 'watch', gold });
    expect(watch.inspectorLead).toBeUndefined();
    expect(copy).toMatchObject({ result: 'army', gold: gold + 4, inspectorLead: 'turned' });
    const sig = newSignal(copy);
    stepSignal(sig, bell, 0, 'KeyF');
    stepSignal(sig, gate, 2, 'KeyE');
    const h = newHarbor(sig);
    expect(harborActions(h).find((a) => a.key === 'KeyE')?.detail).toContain('inspector');
    const lost = structuredClone(h);
    stepHarbor(lost, 1, 'KeyE');
    expect(harborActions(lost).some((a) => a.detail.includes('inspector'))).toBe(false);
    stepHarbor(h, 1, 'KeyF');
    expect(h.message).toContain('Switch to the quay');
    stepHarbor(h, 12, 'KeyE');
    stepHarbor(h, 12, 'KeyG');
    expect(h).toMatchObject({ phase: 'settle', secured: 'quay', rescued: true });
    ride(mill, approach, paths.road[1].b);
    ride(mill, paths.road[1].b, paths.road[0].b);
    ride(mill, paths.road[0].b, yardTurn);
    for (const e of paths.mill) ride(mill, e.a, e.b);
    stepRoute(mill, merchantHandoff, 0, 'KeyE');
    expect(mill).toMatchObject({ result: 'merchant', gold: entry === 'mill' ? gold + 4 : gold });
    expect(mill.inspectorLead).toBe(entry === 'mill' ? 'turned' : undefined);
  });
  it.each([undefined, 'watch', 'expose', 'barricade'] as const)(
    'following the inspector from %s buys one real intervention at the quay',
    (entry) => {
      const s = patrolRun({ entry, gold: 4 });
      expect(routeActions(s, approach).find((a) => a.key === 'KeyQ')?.detail).toContain('prison');
      const cargo = { ...s.cargo };
      stepRoute(s, approach, 0, 'KeyQ');
      const verge = { x: -201, z: -4.2 };
      for (let i = 1; i <= 300; i++) {
        const p = { x: Math.min(verge.x, approach.x + i * 0.09), z: verge.z };
        stepRoute(s, p, 1 / 60);
      }
      expect(s.inspectorLead).toBe('pursuit');
      expect(s.cargo).toEqual(cargo);
      stepRoute(s, approach, 0, 'KeyG');
      expect(s.gold).toBe(4);
      const ignored = structuredClone(s);
      stepRoute(s, verge, 0, 'KeyG');
      stepRoute(s, verge, 0, 'KeyG');
      expect(s).toMatchObject({ gold: 0, inspectorLead: 'turned' });
      function harbor(route: RouteOperation) {
        stepRoute(route, approach, 3, 'KeyE');
        ride(route, approach, eastBend);
        finishRoad(route, eastBend, entry === 'barricade' ? 'KeyF' : 'KeyE');
        const sig = newSignal(route);
        stepSignal(sig, bell, 0, 'KeyF');
        stepSignal(sig, gate, 2, 'KeyE');
        const h = newHarbor(sig);
        stepHarbor(h, 1, 'KeyF');
        stepHarbor(h, 12, 'KeyE');
        expect(h.secured).toBe('quay');
        return h;
      }
      const plain = harbor(ignored);
      const paid = harbor(s);
      expect(plain.gold - paid.gold).toBe(4);
      expect(harborActions(plain).some((a) => a.key === 'KeyG')).toBe(false);
      expect(harborActions(paid).find((a) => a.key === 'KeyG')?.label).toContain('inspector');
      const canceled = structuredClone(paid);
      stepHarbor(canceled, 0.65, 'KeyG');
      expect(canceled.insider?.moving).toBe(true);
      expect(canceled.rescued).toBe(false);
      stepHarbor(canceled, 20, 'KeyF');
      expect(canceled.rescued).toBe(false);
      expect(canceled.insider?.target).toBe('signal');
      if (entry !== 'barricade') {
        const delayed = structuredClone(paid);
        stepHarbor(delayed, 1.8, 'KeyE');
        stepHarbor(delayed, 10, 'KeyG');
        expect(delayed).toMatchObject({ phase: 'settle', rescued: true, secured: null });
        expect(delayed.message).toContain('reached the quay first');
      }
      const fast = structuredClone(paid);
      stepHarbor(fast, 20, 'KeyG');
      const purse = paid.gold;
      stepHarbor(paid, 0, 'KeyG');
      for (let i = 0; i < 240; i++) stepHarbor(paid, 1 / 60);
      expect(fast.enemy.x).toBeCloseTo(paid.enemy.x, 6);
      expect(fast.enemy.z).toBeCloseTo(paid.enemy.z, 6);
      for (const h of [paid, fast]) {
        expect(h).toMatchObject({
          phase: 'settle',
          rescued: true,
          secured: 'quay',
          captive: false,
          gold: purse,
          insider: { target: 'lane', moving: false },
        });
        stepHarbor(h, 0, 'KeyE');
        expect(h.city).toBe(entry === 'barricade' ? 'Watch' : 'Merchants');
        expect(h.boarded).toBe(false);
      }
      stepHarbor(plain, 20, 'KeyE');
      stepHarbor(plain, 0, 'KeyE');
      expect(plain).toMatchObject({ city: 'Army', rescued: true, captive: false });
    },
  );
  function provision(entry: 'watch'|'mill'){
    const state=newPayroll(entry,4);
    stepPayroll(state, warehouseApproach, 0, 'KeyE');
    stepPayroll(state, warehouseApproach, 0, 'KeyE');
    stepPayroll(state, intakeRail, 0, 'KeyE');
    const route=newRoute(state,{grainOrder:entry,grainSaved:'protected'} as NonNullable<Parameters<typeof newRoute>[1]>);
    stepRoute(route,warehouseApproach,loadSeconds,'KeyE');
    return {state,route};
  }
  it('calls the Watch but must physically draw the inspector to the post',()=>{
    const {route}=provision('watch');
    ride(route, warehouseApproach, yardTurn);
    ride(route, yardTurn, paths.road[0].b);
    ride(route, paths.road[0].b, paths.road[1].b);
    ride(route, paths.road[1].b, approach);
    const exposed=structuredClone(route);
    stepRoute(route,approach,0,'KeyF');
    expect(route).toMatchObject({drawing:true,inspection:'closing'});
    for(const s of [route,exposed]){
      ride(s,approach,eastBend);
      stepRoute(s,eastBend,2)
    }
    expect(route.inspection).toBe('cleared');
    ride(exposed,eastBend,paths.road[3].b);
    expect(exposed.inspection).toBe('seized');
  });
  it('holds one crate through a recall, reload and paid landing',()=>{
    const {state,route}=provision('mill');
    const unattended=structuredClone(route);
    travel(unattended,'mill');
    expect(unattended.inspection).toBe('seized');
    ride(route,warehouseApproach,yardTurn);
    for (const [i,e] of paths.mill.entries()){
      if(i!==2){ride(route,e.a,e.b);continue;}
      const wheel={x:-217.7,z:27.8};
      ride(route,e.a,wheel);
      stepRoute(route,wheel,0,'KeyG');
      expect(route.millGuard?.action).toBe('yield');
      ride(route,wheel,e.b);
    }
    stepRoute(route,merchantHandoff,1,'KeyE');
    expect(route).toMatchObject({result:null,gold:4,carrying:true});
    expect(route.ferry).toBeCloseTo(1);
    expect(routeObjective(route, merchantHandoff)[0]).toContain('crate');
    expect(routeObjective({ ...route, ferry: 2 }, merchantHandoff)[0]).toContain('far bank');
    expect(routeObjective(route, { x: -220, z: 46 })[0]).toContain('Return to the hoist');
    const start={x:-235,z:1,hx:-235,hz:1,facing:0,horseHeading:0,mounted:true,woods:{}};
    const saved=()=> restoreOperation(JSON.parse(JSON.stringify({start,state,started:true,takeOnArrival:false,route})),start).route!;
    const recalled=saved();
    stepRoute(recalled,{x:-220,z:46},.7);
    expect(recalled.ferry).toBeUndefined();
    expect(recalled).toMatchObject({result:null,carrying:true,gold:4});
    const landed=saved();
    stepRoute(landed,merchantHandoff,3);
    stepRoute(landed,merchantHandoff,4,'KeyE');
    expect(landed).toMatchObject({result:'merchant',gold:12,carrying:false});
    expect(landed.ferry).toBeUndefined();
  });
  it.each(['impounded','recovered'] as const)('keeps %s grain out of Watch relief and preserves independent passage',entry=>{
    const road=loaded({entry,gold:12});
    const river=structuredClone(road);
    travel(road,'road');
    stepRoute(road,watchFork,0,'KeyF');
    const alarm=newSignal(road);
    stepSignal(alarm,bell,0,'KeyE');
    stepSignal(alarm,gate,2,'KeyF');
    expect(watchRelief(newHarbor(alarm),'signal')).toBe(false);
    travel(river,'mill');
    stepRoute(river,merchantHandoff,0,'KeyE');
    const quiet=newSignal(river);
    stepSignal(quiet,bell,0,'KeyF');
    const paid=structuredClone(quiet);
    stepSignal(quiet,gate,.5,'KeyE');
    expect(quiet.outcome).toBe(entry==='recovered'?'families':null);
    const gold=paid.route.gold;
    stepSignal(paid,gate,.4,'KeyE');
    stepSignal(paid,gate,.2,'KeyG');
    expect(paid.outcome).toBeNull();
    stepSignal(paid,gate,2,'KeyG');
    expect(paid.outcome).toBe('both');
    expect(paid.route.gold).toBeLessThan(gold);
  });
  it.each(['watch', 'mill'] as const)(
    'grain for the %s changes the road, rescue and ferry on the same proof',
    (entry) => {
      const supplied = entry === 'watch';
      const p = newPayroll(entry, 4);
      stepPayroll(p, warehouseApproach, 0, 'KeyE');
      stepPayroll(p, warehouseApproach, 0, 'KeyE');
      stepPayroll(p, intakeRail, 0, 'KeyE');
      const route = newRoute(p);
      stepRoute(route, warehouseApproach, loadSeconds, 'KeyE');
      const river = structuredClone(route);
      ride(route, warehouseApproach, yardTurn);
      ride(route, yardTurn, paths.road[0].b);
      ride(route, paths.road[0].b, paths.road[1].b);
      ride(route, paths.road[1].b, approach);
      expect(routeActions(route, approach).some((a) => a.key === 'KeyF')).toBe(supplied);
      stepRoute(route, approach, 0, 'KeyF');
      expect(route.inspection).toBe(supplied ? 'cleared' : 'closing');
      if (!supplied) lure(route);
      ride(route, approach, eastBend);
      ride(route, eastBend, paths.road[3].b);
      ride(route, paths.road[3].b, watchFork);
      expect(routeActions(route, watchFork).find((a) => a.key === 'KeyF')?.detail).toContain(
        supplied ? 'hold the signal' : 'stays at the gate',
      );
      stepRoute(route, watchFork, 0, 'KeyF');
      const s = newSignal(route);
      if (!supplied) expect(signalActions(s, bell)[0].detail).toContain('mill kept the grain');
      stepSignal(s, bell, 0, 'KeyE');
      stepSignal(s, gate, 2, 'KeyF');
      const h = newHarbor(s);
      expect(h).toMatchObject({ gold: 4, proof: true, families: true, captive: true });
      expect(watchRelief(h, 'signal')).toBe(supplied);
      stepHarbor(h, 20, 'KeyF');
      expect(h.secured).toBe('signal');
      stepHarbor(h, 20, 'KeyE');
      expect(h.secured).toBe(supplied ? 'signal' : null);

      travel(river, 'mill');
      stepRoute(river, merchantHandoff, 0, 'KeyE');
      const ferry = newSignal(river);
      stepSignal(ferry, bell, 0, 'KeyF');
      stepSignal(ferry, gate, 2, 'KeyG');
      if (supplied) {
        expect(ferry.outcome).toBeNull();
        stepSignal(ferry, gate, 2, 'KeyE');
      }
      const crew = newHarbor(ferry);
      expect(crew).toMatchObject({
        gold: supplied ? 4 : 12,
        proof: !supplied,
        families: true,
      });
      stepHarbor(crew, 0.85, 'KeyF');
      stepHarbor(crew, 10, 'KeyE');
      expect(harborActions(crew).find((a) => a.key === 'KeyG')?.label).toBe(
        supplied ? undefined : 'Send the ferry crew to free Marcus',
      );
    },
  );
  it.each([1.65, 4.5, 7])(
    'ignoring the inspector at %s m/s loses ammunition only at physical contact',
    (speed) => {
      const s = patrolRun({ entry: 'expose' }, speed);
      stepRoute(s, approach, 8);
      expect(s.inspection).toBe('closing');
      ride(s, approach, eastBend, speed);
      expect(routeActions(s, eastBend).find((a) => a.key === 'KeyQ')?.label).toContain('too close');
      const p = { ...eastBend };
      while (p.x < -205 && !transferring(s)) {
        p.x += speed / 60;
        stepRoute(s, p, 1 / 60);
      }
      expect(s.inspection).toBe('seized');
      expect(Math.hypot(s.inspector.x - s.cargo.x, s.inspector.z - s.cargo.z)).toBeCloseTo(1.2, 1);
      const before = { ...s.cargo };
      stepRoute(s, p, 0.35, 'KeyG');
      expect(s.cargo).toEqual(before);
      expect(s.gold).toBe(4);
      stepRoute(s, p, 0.35);
      const surrendered = structuredClone(s);
      const paid = structuredClone(s);
      const army = structuredClone(s);
      stepRoute(paid, p, 0.7, 'KeyG');
      stepRoute(paid, p, 0, 'KeyG');
      expect(paid).toMatchObject({ inspection: 'returned', gold: 0, witness: 'Marcus’s witness' });
      stepRoute(surrendered, p, 0.7, 'KeyF');
      expect(surrendered).toMatchObject({ inspection: 'returned', gold: 4, witness: undefined });
      finishRoad(army, p, 'KeyE');
      expect(army).toMatchObject({ result: 'army', gold: 8 });
      for (const cart of [s, paid, surrendered]) {
        finishRoad(cart, p, 'KeyF');
        const sig = newSignal(cart);
        expect(signalActions(sig, bell).some((a) => a.key === 'Digit1')).toBe(cart !== s);
        stepSignal(sig, bell, 0, 'KeyE');
        stepSignal(sig, gate, 2, 'KeyF');
        expect(watchRelief(newHarbor(sig), 'signal')).toBe(cart === paid);
      }
    },
  );
  it('distinguishes physical diversion from waiting, instant rehitch and wasting Rook', () => {
    const s = patrolRun({ load: 'passage', ally: true });
    const rook = structuredClone(s);
    expect(routeActions(s, approach).find((a) => a.key === 'KeyQ')?.label).toContain(
      'lure him east',
    );
    stepRoute(s, approach, 4, 'KeyQ');
    stepRoute(s, approach, 0, 'KeyE');
    expect(s.inspection).toBe('closing');
    lure(s);
    expect(s.rookAvailable).toBe(true);
    stepRoute(rook, approach, 0, 'Digit3');
    expect(rook).toMatchObject({ inspection: 'diverted', order: 'rook', rookAvailable: false });
    for (const cart of [s, rook]) {
      finishRoad(cart, approach, 'KeyE');
      const sig = newSignal(cart);
      stepSignal(sig, bell, 0, 'KeyF');
      stepSignal(sig, gate, 2, 'KeyE');
      expect(newHarbor(sig, true).rook).toBe(cart === s);
    }
  });
  it.each([
    ['expose', 'Marcus’s witness'],
    ['records', undefined],
    ['covered', 'Tomas'],
    ['booked', undefined],
  ] as const)(
    'carries %s testimony through Watch dispatch and harbor defense',
    (source, witness) => {
      const p =
        source === 'covered' || source === 'booked'
          ? {
              ...newPayroll(),
              informed: true,
              freed: true,
              readCase: true,
              caseOwner: source === 'covered' ? ('tomas' as const) : ('player' as const),
              booked: source === 'booked',
            }
          : newPayroll(source);
      if (source === 'records') stepPayroll(p, intakeRail, 0, 'KeyE');
      stepPayroll(p, warehouseApproach, 0, 'KeyE');
      const match = payrollActions(p, warehouseApproach)[0];
      expect(match.detail).toContain(witness ?? 'No witness');
      const sealed = structuredClone(p);
      stepPayroll(sealed, warehouseApproach, 0, 'KeyQ');
      expect(newRoute(sealed).witness).toBeUndefined();
      stepPayroll(p, warehouseApproach, 0, 'KeyE');
      const cart = newRoute(p);
      stepRoute(cart, warehouseApproach, loadSeconds, 'KeyE');
      travel(cart, 'road');
      stepRoute(cart, watchFork, 0, 'KeyF');
      const s = newSignal(cart);
      const dispatch = signalActions(s, bell).find((a) => a.key === 'Digit1');
      expect(dispatch?.detail).toContain(witness ?? '8 gold');
      const alarm = structuredClone(s);
      if (!witness) expect(signalActions(alarm, bell)[0].detail).toContain('evacuate');
      stepSignal(alarm, bell, 0, 'KeyE');
      stepSignal(alarm, gate, 2, 'KeyF');
      const posted = newHarbor(alarm);
      expect(posted).toMatchObject({ proof: true, families: true });
      expect(watchRelief(posted, 'signal')).toBe(!!witness);
      stepHarbor(posted, 20, 'KeyF');
      expect(posted.secured).toBe('signal');
      stepHarbor(posted, 20, 'KeyE');
      expect(posted.secured).toBe(witness ? 'signal' : null);
      const fallback = structuredClone(s);
      stepSignal(fallback, bell, 0, 'KeyF');
      stepSignal(fallback, gate, 2, 'KeyG');
      expect(fallback).toMatchObject({ outcome: 'both', escortOrder: 'gate' });
      stepSignal(s, bell, 0, 'Digit1');
      stepSignal(s, gate, 0.7, 'KeyG');
      expect(s.lift).toBe(witness ? 0.5 : 0);
      stepSignal(s, gate, 1);
      expect(s.outcome).toBeNull();
      stepSignal(s, gate, 0.7, 'KeyG');
      expect(s.outcome).toBe(witness ? 'both' : null);
      if (!witness) stepSignal(s, gate, 0, 'KeyF');
      const h = newHarbor(s);
      expect(h).toMatchObject({ escortOrder: 'signal', proof: true, families: !!witness, gold: 4 });
    },
  );
  it.each([true, false])(
    'mill charter preserves dockhand rescue only with Tomas’s pledge (%s)',
    (backed) => {
      const cart = loaded({
        gold: 4,
        caseOwner: backed ? 'tomas' : 'player',
        booked: !backed,
        readCase: true,
      });
      if (backed) stepRoute(cart, warehouseApproach, 0, 'Digit2');
      travel(cart, 'mill', (p) => {
        if (!backed) stepRoute(cart, p, 0, 'KeyE');
      });
      expect(cart.order).toBe(backed ? 'tomas' : 'forgery');
      stepRoute(cart, merchantHandoff, 0, 'KeyE');
      const s = newSignal(cart);
      stepSignal(s, bell, 0, 'KeyF');
      expect(signalActions(s, gate).find((o) => o.key === 'KeyG')?.cost).toBe(backed ? 4 : 8);
      stepSignal(s, gate, 2, 'KeyG');
      const h = newHarbor(s);
      expect(h.gold).toBe(backed ? 8 : 0);
      stepHarbor(h, 20, 'KeyF');
      expect(harborActions(h).some((o) => o.key === 'KeyG')).toBe(backed);
    },
  );
  it('cannot spend Tomas’s signature at the mill and use it again for the gate', () => {
    const cart = loaded({ caseOwner: 'tomas', readCase: true });
    expect(routeActions(cart, warehouseApproach).find((a) => a.key === 'Digit2')?.detail).toContain(
      'Lose',
    );
    stepRoute(cart, warehouseApproach, 0, 'Digit2');
    travel(cart, 'road');
    stepRoute(cart, watchFork, 0, 'KeyF');
    const s = newSignal(cart);
    stepSignal(s, bell, 0, 'Digit1');
    stepSignal(s, gate, 2, 'KeyG');
    expect(s.outcome).toBeNull();
    expect(cart).toMatchObject({ gold: 4, witness: undefined, order: 'tomas' });
  });
  it.each(['barricade', 'escort'] as const)(
    'spends only the gold left after %s on a real dockside interception',
    (entry) => {
      const p = newPayroll(entry, 4);
      stepPayroll(p, warehouseApproach, 0, 'KeyE');
      stepPayroll(p, warehouseApproach, 0, 'KeyQ');
      const route = newRoute(p);
      stepRoute(route, warehouseApproach, loadSeconds, 'KeyE');
      travel(route, 'mill');
      stepRoute(route, merchantHandoff, 0, 'KeyE');
      const s = newSignal(route);
      stepSignal(s, bell, 0, 'KeyF');
      stepSignal(s, gate, 2, 'KeyG');
      const h = newHarbor(s);
      const funded = entry === 'barricade';
      expect(h.gold).toBe(funded ? 12 : 4);
      stepHarbor(h, 20, 'KeyG');
      expect(h.phase).toBe('deploy');
      const quay = structuredClone(h);
      stepHarbor(quay, 20, 'KeyE');
      expect(harborActions(quay).some((o) => o.key === 'KeyG')).toBe(false);
      stepHarbor(h, 20, 'KeyF');
      expect(harborActions(h).some((o) => o.key === 'KeyG')).toBe(funded);
      const unpaid = structuredClone(h);
      stepHarbor(unpaid, 20, 'KeyE');
      stepHarbor(unpaid, 0, 'KeyE');
      expect(unpaid).toMatchObject({ city: 'Army', rescued: true, boarded: false, gold: h.gold });
      const cancel = structuredClone(h);
      stepHarbor(cancel, 0.65, 'KeyG');
      expect(cancel.gold).toBe(h.gold);
      stepHarbor(cancel, 20, 'KeyF');
      stepHarbor(cancel, 0, 'KeyE');
      expect(cancel).toMatchObject({
        city: 'Merchants',
        rescued: false,
        boarded: true,
        gold: h.gold,
        dockhands: { target: 'quay', moving: false },
      });

      stepHarbor(h, 1, 'KeyG');
      if (!funded) {
        expect(h).toMatchObject({ order: null, gold: 4, dockhands: { target: 'quay' } });
        return;
      }
      expect(h).toMatchObject({
        gold: 12,
        dockhands: { target: 'signal', moving: true },
        ally: { target: 'lane' },
      });
      stepHarbor(h, 1, 'KeyG');
      expect(h).toMatchObject({ gold: 12, dockhands: { moving: false }, ally: { moving: true } });
      const abandon = structuredClone(h);
      stepHarbor(abandon, 20, 'KeyE');
      stepHarbor(abandon, 0, 'KeyE');
      expect(abandon).toMatchObject({ city: 'Army', rescued: true, gold: 12 });
      stepHarbor(h, 20, 'KeyG');
      stepHarbor(h, 20, 'KeyG');
      expect(h).toMatchObject({ phase: 'settle', gold: 4, secured: 'signal', rescued: true });
      stepHarbor(h, 0, 'KeyE');
      expect(h).toMatchObject({
        city: 'Merchants',
        gold: 4,
        captive: false,
        boarded: false,
        sail: true,
      });
      expect(newHarbor(s)).toMatchObject({ gold: 12, dockhands: { target: 'quay' } });
    },
  );
  it.each([
    ['barricade', 'mill', 'KeyE', 'Signal the neighbors', 'Call the neighbors', 0, 3, 3],
    ['barricade', 'road', 'KeyF', 'Signal the neighbors', 'Call the neighbors', 0, 4, 3],
    ['escort', 'road', 'KeyE', 'Show the clerk your pass', 'Call in the clerk’s debt', 0, 3, 4],
    ['escort', 'road', 'KeyF', 'Send the Watch inside', 'Commit the escort', 0, 4, 3],
    ['escort', 'mill', 'KeyE', 'Show the river seal', 'Charter the ferry · 8 gold', 8, 3, 3],
  ] as const)(
    'Mum %s to %s via %s carries the actual delivery to the gate and port',
    (entry, branch, key, quiet, favor, fee, ally, enemy) => {
      const route = loaded({ entry, gold: 8 });
      travel(route, branch);
      const target = branch === 'road' ? watchFork : merchantHandoff;
      const offers = routeActions(route, target);
      if (entry === 'barricade' && branch === 'road')
        expect(offers.some((a) => a.key === 'KeyE')).toBe(false);
      expect(offers.find((a) => a.key === key)?.detail).toBeTruthy();
      stepRoute(route, target, 0, key);
      const signal = newSignal(route);
      expect(signalActions(signal, bell).find((a) => a.key === 'KeyF')?.label).toBe(quiet);
      stepSignal(signal, bell, 0, 'KeyF');
      expect(signalActions(signal, gate).find((a) => a.key === 'KeyG')).toMatchObject({
        label: favor,
        cost: fee,
      });
      const gold = route.gold;
      stepSignal(signal, gate, 1, 'KeyG');
      expect(signal.outcome).toBeNull();
      stepSignal(signal, gate, 0.5, 'KeyG');
      expect(route.gold).toBe(gold - fee);
      const harbor = newHarbor(signal);
      expect(harbor).toMatchObject({
        families: true,
        proof: true,
        captive: true,
        ally: { strength: ally },
        enemy: { strength: enemy },
      });
    },
  );
  it.each([
    ['KeyE', true, 'Marcus remains a prisoner.'],
    ['KeyQ', false, 'Marcus sails with you.'],
  ] as const)(
    'preserves the guard bargain %s through the same army delivery and diversion',
    (key, captive, marcus) => {
      const payroll = newPayroll('trade', 4);
      stepPayroll(payroll, warehouseApproach, 0, 'KeyE');
      stepPayroll(payroll, warehouseApproach, 0, key);
      expect(payroll.freed).toBe(!captive);
      if (key === 'KeyE') stepPayroll(payroll, intakeRail, 0, 'KeyE');
      const route = newRoute(payroll);
      stepRoute(route, warehouseApproach, loadSeconds, 'KeyE');
      travel(route, 'road');
      stepRoute(route, watchFork, 0, 'KeyE');
      expect(route).toMatchObject({ result: 'army', gold: 12 });
      const signal = newSignal(route);
      stepSignal(signal, bell, 0, 'KeyF');
      stepSignal(signal, gate, 2, 'KeyG');
      expect(signal).toMatchObject({ outcome: 'both', route: { gold: 4 } });
      const harbor = newHarbor(signal);
      stepHarbor(harbor, 0.8, 'KeyE');
      stepHarbor(harbor, 10, 'KeyF');
      expect(harbor).toMatchObject({ phase: 'counter', secured: 'signal' });
      stepHarbor(harbor, 10, 'KeyF');
      stepHarbor(harbor, 0, 'KeyE');
      expect(harbor).toMatchObject({
        phase: 'done',
        city: 'Watch',
        gold: 4,
        boarded: true,
        sail: true,
        rescued: false,
        wasCaptive: captive,
        captive,
        personal: 'Families aboard. ' + marcus,
      });
    },
  );
  it.each([
    ['clerk', 'KeyE', 'verified', 4, 'Trade the prison route for family passage', 'Army'],
    ['clerk', 'KeyQ', 'passage', 12, 'Hire hands · 8 gold to the signal', 'Merchants'],
    ['intake', 'KeyE', 'verified', 4, 'Trade the prison route for family passage', 'Army'],
    ['intake', 'KeyQ', 'passage', 12, 'Hire hands · 8 gold to the signal', 'Merchants'],
  ] as const)(
    'carries Payroll %s case and crate choice %s through the same mill sale, free lift and harbor defense',
    (source, key, start, gold, defense, city) => {
      const payroll = newPayroll();
      stepPayroll(payroll, payroll.wagon, 0, 'KeyE');
      stepPayroll(payroll, westCrossing, 5, 'KeyE');
      stepPayroll(payroll, payroll.prison, 0, 'KeyE');
      stepPayroll(payroll, westCrossing, 8);
      stepPayroll(payroll, westCrossing, 0, 'KeyE');
      if (source === 'clerk') stepPayroll(payroll, payroll.clerk, 0, 'KeyE');
      else stepPayroll(payroll, warehouseApproach, 20);
      expect(payroll).toMatchObject({
        favor: 'prison',
        freed: true,
        informed: true,
        caseOwner: source === 'clerk' ? 'player' : 'intake',
        gold: 4,
      });
      stepPayroll(payroll, warehouseApproach, 0, 'KeyE');
      stepPayroll(payroll, warehouseApproach, 0, key);
      if (source === 'intake' && key === 'KeyE') {
        expect(payroll.message).toContain('refuses Marcus passage');
        expect(payrollOutcome(payroll)).toBeUndefined();
        expect(() => newRoute(payroll)).toThrow('Resolve the weapons docket');
        stepPayroll(payroll, intakeCase(payroll), 0, 'KeyE');
        expect(payroll.caseOwner).toBe('player');
      }
      expect(payrollOutcome(payroll)).toBe(start);
      const route = newRoute(payroll);
      stepRoute(route, warehouseApproach, loadSeconds, 'KeyE');
      travel(route, 'mill');
      stepRoute(route, merchantHandoff, 0, 'KeyE');
      expect(route).toMatchObject({
        start,
        result: 'merchant',
        gold,
        order: null,
        rookAvailable: false,
      });
      const signal = newSignal(route);
      stepSignal(signal, bell, 0, 'KeyF');
      expect(signalActions(signal, gate).some((a) => a.key === 'KeyG')).toBe(gold >= 8);
      stepSignal(signal, gate, 2, 'KeyE');
      expect(signal).toMatchObject({ alarm: false, outcome: 'families', route: { gold } });
      const harbor = newHarbor(signal, payroll.ally && !payroll.favor);
      stepHarbor(harbor, 0.8, 'KeyE');
      stepHarbor(harbor, 10, 'KeyF');
      expect(harbor).toMatchObject({ phase: 'counter', secured: 'signal', gold, rook: false });
      expect(harborActions(harbor).find((a) => a.key === 'KeyF')?.label).toBe(defense);
      stepHarbor(harbor, 10, 'KeyF');
      stepHarbor(harbor, 0, 'KeyE');
      expect(harbor).toMatchObject({ phase: 'done', city, gold: 4, boarded: true, sail: true });
    },
  );
  it('requires the resolved docket and a physical load at the warehouse', () => {
    expect(() => newRoute(newPayroll())).toThrow();
    const s = newRoute({ ...newPayroll(), load: 'passage' });
    stepRoute(s, watchFork, 1, 'KeyE');
    expect(s.loaded).toBe(false);
    stepRoute(s, warehouseLoad, 0.2, 'KeyE');
    expect(s.loading).toBeCloseTo(loadSeconds - 0.2);
    expect(s.cargo).toEqual(cartStart);
    expect(routeActions(s, warehouseLoad)).toEqual([]);
    const replay = structuredClone(s);
    stepRoute(s, warehouseApproach, 0.65);
    for (let i = 0; i < 39; i++) stepRoute(replay, warehouseApproach, 1 / 60);
    expect(s).toEqual(replay);
  });
  it('explains the cost of getting an escort after protecting Marcus', () => {
    expect(loaded({ load: 'passage' }).message).toContain('4 gold');
    expect(loaded({ load: 'passage', ally: true }).message).toContain('Rook');
    expect(loaded().message).toContain('Watch offers an escort');
  });
  it('returns from the off-site match, then guides the rider to either marked handoff', () => {
    const payroll = { ...newPayroll(), informed: true, freed: true };
    stepPayroll(payroll, warehouseApproach, 0, 'KeyE');
    stepPayroll(payroll, warehouseApproach, 0, 'KeyE');
    expect(() => newRoute(payroll)).toThrow();
    stepPayroll(payroll, payroll.clerk, 0, 'KeyE');
    const initial = newRoute(payroll);
    expect(initial.start).toBe('verified');
    let p = payroll.clerk;
    for (let i = 0; i < 4; i++) p = routeObjective(initial, p)[2];
    expect(p).toEqual(warehouseApproach);
    stepRoute(initial, p, loadSeconds, 'KeyE');
    expect(routeObjective(initial, p)[0]).toContain('Left');
    ride(initial, p, yardTurn);
    for (const branch of ['mill', 'road'] as const) {
      const s = structuredClone(initial);
      let rider = { ...yardTurn, z: yardTurn.z + (branch === 'mill' ? 1 : -1) };
      ride(s, yardTurn, rider);
      for (let i = 0; i < paths[branch].length; i++) {
        const next = routeObjective(s, rider)[2];
        ride(s, rider, next);
        rider = next;
      }
      expect(rider).toEqual(branch === 'mill' ? merchantHandoff : watchFork);
      stepRoute(s, rider, 0, 'KeyE');
      expect(s.result).toBe(branch === 'mill' ? 'merchant' : 'army');
      expect(routeObjective(s, rider)[0]).not.toBe(s.message);
    }
  });
  it('does not rotate the parked axle when the tow length rounds up', () => {
    const s = loaded();
    const p = { ...warehouseApproach, x: warehouseApproach.x + 1.8 };
    stepRoute(s, p, 0.5);
    const still = structuredClone(s);
    stepRoute(s, p, 20);
    expect(s).toEqual(still);
    expect(s.heading).toBeCloseTo(Math.PI / 2);
  });
  it('lets the same verified shipment arm the Watch or sell to the army exactly once', () => {
    const s = loaded();
    travel(s, 'road');
    const army = structuredClone(s);
    stepRoute(s, watchFork, 0, 'KeyF');
    expect(s).toMatchObject({ result: 'watch', pass: 'escort', gold: 4, carrying: false });
    stepRoute(army, watchFork, 0, 'KeyE');
    stepRoute(army, watchFork, 0, 'KeyE');
    expect(army).toMatchObject({ result: 'army', pass: 'army', gold: 12 });
    expect(routeActions(army, watchFork)).toEqual([]);
  });
  it('requires an unspent Rook order to seize a protected shipment without paying', () => {
    const s = loaded({ load: 'passage', ally: true, gold: 0 });
    const spent = loaded({ load: 'passage', ally: true, gold: 0, favor: 'prison' });
    for (const op of [s, spent]) {
      stepRoute(op, warehouseApproach, 0, 'Digit1');
      travel(op, 'road');
      stepRoute(op, watchFork, 0, 'KeyF');
    }
    expect(s).toMatchObject({ result: 'watch', order: 'rook', rookAvailable: false });
    expect(spent.result).toBeNull();
    stepRoute(spent, watchFork, 0, 'KeyE');
    expect(spent.result).toBe('army');
  });
  it.each([
    { captured: true, pay: false, gold: 4 },
    { captured: false, pay: false, gold: 12 },
    { captured: true, pay: true, gold: 8 },
  ])(
    'changes the merchant price with Tomas or a paid receipt $captured $pay',
    ({ captured, pay, gold }) => {
      const s = loaded(captured ? { captured } : { caseOwner: 'tomas', readCase: true });
      stepRoute(s, warehouseApproach, 0, 'Digit2');
      travel(s, 'mill', (p) => {
        if (pay) {
          stepRoute(s, p, 0, 'KeyE');
          stepRoute(s, p, 0, 'KeyE');
          expect(s.gold).toBe(0);
        }
      });
      stepRoute(s, merchantHandoff, 0, 'KeyE');
      expect(s).toMatchObject({ result: 'merchant', pass: 'river', gold });
    },
  );
  it('accepts a forged seizure only at the road post', () => {
    const s = loaded({ load: 'passage' });
    travel(s, 'road', (p) => {
      stepRoute(s, p, 0, 'KeyE');
      expect(s).toMatchObject({ gold: 0, order: 'forgery' });
    });
    stepRoute(s, watchFork, 0, 'KeyF');
    expect(s.result).toBe('watch');
  });
  it('leaves the cart at its last reachable position and allows a reversal', () => {
    const s = loaded();
    ride(s, warehouseApproach, yardTurn);
    const turn = paths.road[0].b;
    ride(s, yardTurn, turn);
    const saved = { ...s.cargo };
    stepRoute(s, merchantHandoff, 1, 'KeyE');
    expect(s.cargo).toEqual(saved);
    expect(s.result).toBeNull();
    expect(routeObjective(s, merchantHandoff)[2]).toEqual(saved);
    stepRoute(s, merchantHandoff, 0, 'KeyE');
    expect(s.carrying).toBe(false);
    for (const key of ['KeyE', 'KeyQ', 'KeyE']) stepRoute(s, turn, 0, key);
    ride(s, turn, yardTurn);
    for (const e of paths.mill) ride(s, e.a, e.b);
    stepRoute(s, merchantHandoff, 0, 'KeyE');
    expect(s.result).toBe('merchant');
  });
});

describe.each(['expose', 'trade', 'barricade', 'escort', 'watch', 'mill'] as const)(
  '%s opening',
  (entry) => {
    it.each(['KeyE', 'KeyQ'] as const)(
      'carries the %s crate decision from the yard to the gate',
      (key) => {
        const p = newPayroll(entry, 1);
        for (const target of [p.wagon, p.rook, p.tomas, p.prison, p.clerk, intakeRail]) {
          expect(payrollActions(p, target)).toEqual([]);
          stepPayroll(p, target, 5, 'KeyE');
        }
        expect(p).toMatchObject({
          entry,
          gold: 1,
          taken: false,
          freed: false,
          informed: true,
          purses: 0,
        });
        stepPayroll(p, warehouseApproach, 0, 'KeyE');
        expect(payrollActions(p, warehouseApproach).map((a) => a.key)).toEqual(['KeyE', 'KeyQ']);
        stepPayroll(p, warehouseApproach, 0, key);
        const proof = key === 'KeyE';
        const freed = !proof && entry === 'trade';
        if (proof && entry !== 'expose') {
          expect(payrollOutcome(p)).toBeUndefined();
          stepPayroll(p, p.wagon, 0, 'KeyE');
          expect(p.caseOwner).toBe('intake');
          stepPayroll(p, intakeRail, 0, 'KeyE');
        }
        expect(p.freed).toBe(freed);
        expect(payrollOutcome(p)).toBe(proof ? 'verified' : 'passage');
        const route = newRoute(p);
        stepRoute(route, warehouseApproach, loadSeconds, 'KeyE');
        expect(routeActions(route, warehouseApproach).map((a) => a.key)).toEqual(['KeyQ']);
        for (const branch of ['mill', 'road'] as const) {
          const cart = structuredClone(route);
          travel(cart, branch);
          const end = branch === 'mill' ? merchantHandoff : watchFork;
          const watch = branch === 'road' && (entry === 'watch' || proof);
          expect(routeActions(cart, end).some((a) => a.key === 'KeyF')).toBe(watch);
          for (const delivery of watch ? ['KeyE', 'KeyF'] : ['KeyE']) {
            const arrived = structuredClone(cart);
            stepRoute(arrived, end, 0, delivery);
            stepRoute(arrived, end, 0, delivery);
            if (branch === 'road' && entry === 'barricade' && delivery === 'KeyE') {
              expect(arrived.pass).toBeNull();
              expect(arrived.gold).toBe(1);
              continue;
            }
            const army = arrived.pass === 'army';
            const river = arrived.pass === 'river';
            const gold = 1 + (army || (river && (!proof || entry === 'mill')) ? 8 : 0);
            expect(arrived.gold).toBe(gold);
            const signal = newSignal(arrived);
            stepSignal(signal, bell, 0, 'KeyF');
            const free =
              entry === 'barricade' ||
              (army && entry === 'escort') ||
              (river && entry === 'mill') ||
              arrived.pass === 'escort';
            const both = signalActions(signal, gate).find((a) => a.key === 'KeyG');
            expect(both?.cost).toBe(free ? 0 : gold >= 8 ? 8 : undefined);
            stepSignal(signal, gate, 2, both ? 'KeyG' : 'KeyE');
            expect(signal.outcome).toBe(both ? 'both' : 'families');
            expect(signal.route.gold).toBe(gold - (both?.cost ?? 0));
            expect(signal.message).toContain(
              freed ? 'Marcus is free' : 'still in the riverside prison',
            );
          }
        }
      },
    );
  },
);
