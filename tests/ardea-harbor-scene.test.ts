import { walkHarbor } from '../src/sim/harbor-walk';
import { expect, it } from 'vitest';
import { Raycaster, Scene, Vector3 } from 'three/webgpu';
import { harborOperation } from '../src/frontier/world/harbor-operation';
import { deckPoint, harborStage, stageHeight } from '../src/frontier/world/harbor-stage';
import type { FrontierContext } from '../src/frontier/types';
import { newHarbor, stepHarbor, type Harbor } from '../src/sim/harbor-operation';
import { newPayroll } from '../src/sim/payroll';
import { newRoute } from '../src/sim/route-operation';
import { newSignal } from '../src/sim/south-hollow';

function crew(cargo: Harbor['cargo'], outcome: 'both' | 'proof' | 'families' = 'both') {
  const route = newRoute({ ...newPayroll('expose', 4), load: 'evidence' });
  route.result = cargo;
  route.pass = cargo === 'watch' ? 'escort' : 'river';
  return newHarbor({ ...newSignal(route), outcome }, true);
}
it('the inspector reaches the jailer before the prisoner rope drops while the crew holds the quay', () => {
  const scene = new Scene();
  const draw = harborOperation({ scene } as unknown as FrontierContext);
  const route = newRoute({ ...newPayroll('expose', 4), load: 'evidence' });
  Object.assign(route, { result: 'army', pass: 'army', inspectorLead: 'turned', gold: 0 });
  const s = newHarbor({ ...newSignal(route), outcome: 'families' });
  stepHarbor(s, 0.9, 'KeyF');
  stepHarbor(s, 6, 'KeyE');
  draw(s, 0);
  const node = (name: string) => scene.getObjectByName(name)!;
  const man = node('HarborInspector');
  const jailer = node('HarborJailer');
  const crew = node('WatchUnit0');
  const rope = node('PrisonerLead');
  const sentry = crew.position.clone();
  const last = man.position.clone();
  const band = node('InspectorBand');
  const rest = band.localToWorld(new Vector3(0, -0.25, 0));
  expect(man.visible).toBe(true);
  stepHarbor(s, 0, 'KeyG');
  let reached = false;
  for (let i = 0; i < 125; i++) {
    stepHarbor(s, 1 / 30);
    draw(s, 1 / 30);
    expect(man.position.distanceTo(last)).toBeLessThan(0.09);
    last.copy(man.position);
    expect(crew.position.distanceTo(sentry)).toBeLessThan(0.01);
    for (const [army, n] of [
      ['Watch', s.ally.strength],
      ['Army', s.enemy.strength],
    ] as const) {
      for (let k = 0; k < n; k++)
        expect(man.position.distanceTo(node(army + 'Unit' + k).position)).toBeGreaterThan(0.63);
    }
    if (!s.rescued) expect(rope.visible).toBe(true);
    else if (!reached) {
      reached = true;
      expect(man.position.distanceTo(jailer.position)).toBeLessThan(1);
      expect(band.localToWorld(new Vector3(0, -0.25, 0)).y - rest.y).toBeGreaterThan(0.25);
    }
  }
  expect(reached).toBe(true);
  expect(rope.visible).toBe(false);
  expect(s.secured).toBe('quay');
});

it('moves the two merchant guards from the winch and leaves them at the signal during the rescue', () => {
  const scene = new Scene();
  const draw = harborOperation({ scene } as unknown as FrontierContext);
  const state = crew('merchant');
  state.gold = 12;
  stepHarbor(state, 20, 'KeyF');
  draw(state, 0);
  const node = (name: string) => scene.getObjectByName(name)!;
  const guards = [node('Dockhand0'), node('Dockhand1')];
  const flag = node('HarborFlagMerchants');
  const home = guards.map((g) => g.position.clone());
  expect(flag.visible).toBe(false);
  function order(key: string, seconds: number) {
    stepHarbor(state, 0, key);
    for (let i = 0; i < seconds * 30; i++) {
      const prev = guards.map((g) => g.position.clone());
      stepHarbor(state, 1 / 30);
      draw(state, 1 / 30);
      guards.forEach((g, j) => {
        expect(g.visible).toBe(true);
        expect(g.position.distanceTo(prev[j])).toBeLessThan(0.1);
        for (let k = 0; k < state.ally.strength; k++) {
          expect(g.position.distanceTo(node('WatchUnit' + k).position)).toBeGreaterThan(0.65);
        }
      });
    }
  }
  order('KeyG', 0.8);
  expect(state.gold).toBe(12);
  expect(flag.visible).toBe(false);
  order('KeyF', 1);
  guards.forEach((g, i) => expect(g.position.distanceTo(home[i])).toBeLessThan(0.01));
  order('KeyG', 2);
  expect(flag.visible).toBe(true);
  expect(state.gold).toBe(12);
  const stationed = guards.map((g) => g.position.clone());
  order('KeyG', 2.35);
  expect(state).toMatchObject({
    gold: 4,
    rescued: true,
    secured: 'signal',
    enemy: { target: 'lane', moving: false },
  });
  expect(node('WatchUnit0').position.z).toBeGreaterThan(-84);
  order('KeyE', 2);
  expect(state).toMatchObject({ city: 'Merchants', boarded: false });
  expect(flag.visible).toBe(true);
  guards.forEach((g, i) => {
    expect(g.position.distanceTo(home[i])).toBeGreaterThan(3);
    expect(g.position.distanceTo(stationed[i])).toBeLessThan(0.01);
  });
  draw(crew('watch'), 0);
  guards.forEach((g) => expect(g.visible).toBe(false));
});
it('presents solid plank tops to the overhead camera on the quay and the boarding ramp', () => {
  const scene = new Scene();
  const stage = harborStage({ scene } as unknown as FrontierContext);
  scene.updateMatrixWorld(true);
  for (const [x, z] of [
    [-10, -86.65],
    [-5, -85.45],
    [-3.7, -86],
  ]) {
    const ray = new Raycaster(new Vector3(x, 10, z), new Vector3(0, -1, 0));
    const [surface] = ray.intersectObject(stage.root);
    expect(surface.point.y).toBeCloseTo(stageHeight(x, z), 2);
  }
  stage.dispose();
});

it('keeps both passenger lanes clear through the rail, rigging and crew', () => {
  const scene = new Scene();
  const stage = harborStage({ scene } as unknown as FrontierContext);
  scene.updateMatrixWorld(true);
  const ship = stage.root.getObjectByName('PassageShip')!;
  // Both lane centers and 20 cm either side for shoulder clearance.
  for (const z of [-86.59, -86.39, -86.19, -85.81, -85.61, -85.41]) {
    for (const y of [1.89, 2.25, 2.68]) {
      const ray = new Raycaster(new Vector3(-4, y, z), new Vector3(1, 0, 0), 0, 2.4);
      expect(ray.intersectObject(ship).length, `blocked at z=${z}, y=${y}`).toBe(0);
    }
  }
  stage.dispose();
});

it('shows the order in motion, ships only ticketed passengers and resets the post on replay', () => {
  const scene = new Scene();
  const draw = harborOperation({ scene } as unknown as FrontierContext);
  const node = (name: string) => scene.getObjectByName(name)!;
  let state = crew('watch');
  const order = (key: string) => {
    stepHarbor(state, 20, key);
    draw(state, 0.01);
  };
  draw(undefined, 0);
  expect(scene.children.length).toBe(0);
  draw(state, 0);
  const root = node('HarborBerth');
  const pos = node('WatchUnit0').position.clone();
  const file = ['HarborMarcus', 'HarborPrisoner', 'HarborJailer'].map(node);
  const waiting = file.map((actor) => actor.position.clone());
  expect(node('MarcusLead').visible).toBe(true);
  expect(node('PrisonerLead').visible).toBe(true);
  expect(file.every((actor) => actor.visible)).toBe(true);
  stepHarbor(state, 0.72, 'KeyE');
  draw(state, 0.72);
  expect(node('WatchUnit0').position.x).toBeGreaterThan(pos.x);
  file.forEach((actor, i) => expect(actor.position).toEqual(waiting[i]));
  order('KeyF');
  expect(state.phase).toBe('counter');
  file.forEach((actor, i) => {
    expect(actor.visible).toBe(true);
    expect(actor.position.distanceTo(waiting[i])).toBeLessThan(0.01);
  });
  draw(state, 2.75);
  file.forEach((actor, i) => expect(actor.position.x - waiting[i].x).toBeCloseTo(3.5));
  order('KeyF');
  expect(root.children.filter((n) => n.name.startsWith('WatchUnit') && n.visible)).toHaveLength(
    state.ally.strength,
  );
  order('KeyE');
  expect(state.boarded).toBe(true);
  expect(draw(state, 1.5)).toBe(false);
  expect(node('HarborParent').position.x).toBeGreaterThan(-4);
  expect(node('BoardingRamp').visible).toBe(true);
  expect(draw(state, 2.2)).toBe(true);
  expect(node('HarborParent').position.z).toBeCloseTo(node('PassageShip').position.z + 1.32);
  expect(node('HarborChild').position.z).toBeCloseTo(node('PassageShip').position.z + 0.64);
  expect(node('HarborVeyra').position.z).toBeCloseTo(node('PassageShip').position.z + 0.49);
  walkHarbor(state, 0.1, 1);
  draw(state, 0.1);
  expect(node('HarborVeyra').position.z - node('PassageShip').position.z).toBeCloseTo(0.49 - 0.155);
  walkHarbor(state, 0.1, -1);
  draw(state, 0.1);
  expect(Math.cos(node('HarborVeyra').rotation.y)).toBeGreaterThan(0);
  draw(state, 3);
  const deckStart = node('HarborVeyra').position.clone();
  for (let i = 0; i < 32; i++) {
    walkHarbor(state, 0.1, 1);
    draw(state, 0.1);
  }
  expect(node('HarborVeyra').position.z).toBeCloseTo(deckStart.z - 3.35);
  expect(node('HarborVeyra').position.x).toBeCloseTo(deckStart.x);
  for (let i = 0; i < 32; i++) walkHarbor(state, 0.1, -1);
  draw(state, 0.1);
  expect(node('HarborVeyra').position.z).toBeCloseTo(deckStart.z);
  expect(node('HarborMarcus').position.z).toBeGreaterThan(-82);
  expect(node('HarborJailer').visible).toBe(true);
  expect(node('MarcusLead').visible).toBe(true);
  expect(node('PrisonerLead').visible).toBe(true);
  expect(node('HarborFlagWatch').visible).toBe(true);
  state = crew('merchant');
  draw(state, 0);
  expect(node('HarborFlagNeutral').visible).toBe(true);
  expect(node('BoardingRamp').visible).toBe(true);
  expect(node('HarborParent').position.z).toBeCloseTo(-85.44);
  order('KeyE');
  draw(state, 3);
  order('KeyE');
  const start = node('HarborParent').position.clone();
  order('KeyE');
  expect(state.sail && !state.boarded && state.rescued).toBe(true);
  draw(state, 6.7);
  expect(node('HarborParent').position).toEqual(start);
  expect(node('HarborMarcus').position.z).toBeCloseTo(deckPoint(1, 0, 0.47, 0.39).z);
  expect(node('HarborFlagArmy').visible).toBe(true);
  draw(crew('watch'), 0);
  file.forEach((actor, i) => expect(actor.position).toEqual(waiting[i]));
  expect(node('MarcusLead').visible).toBe(true);
  expect(scene.children.filter((n) => n.name === 'HarborBerth')).toHaveLength(1);
  draw(undefined, 0);
  expect(root.visible).toBe(false);
});

it('shows who boards for the pilot, exemption and occupation on the same lost quay', () => {
  const scene = new Scene();
  const draw = harborOperation({ scene } as unknown as FrontierContext);
  const route = newRoute({ ...newPayroll('records', 8), load: 'evidence', caseOwner: 'player' });
  route.result = 'army';
  route.pass = 'army';
  for (const key of ['KeyE', 'KeyG', 'KeyF']) {
    const state = newHarbor({ ...newSignal(route), outcome: 'exemption' });
    draw(state, 0);
    const root = scene.getObjectByName('HarborBerth')!;
    expect(root.children.filter((n) => n.name === 'HarborVeyra' && n.visible)).toHaveLength(1);
    const veyra = root.getObjectByName('HarborVeyra')!;
    expect(veyra.getObjectByName('VeyraMantle')!.visible).toBe(true);
    const marcus = root.getObjectByName('HarborMarcus')!;
    const ship = root.getObjectByName('PassageShip')!;
    for (let i = 0; i < 2; i++) {
      stepHarbor(state, 20, 'KeyE');
      draw(state, 3);
    }
    expect(state.secured).toBeNull();
    const here = veyra.position.clone();
    const released = marcus.position.clone();
    stepHarbor(state, 0, key);
    expect(state.phase).toBe('done');
    let gap = Infinity;
    for (let i = 0; i < 210; i++) {
      draw(state, 1 / 30);
      const v = veyra.position;
      const m = marcus.position;
      gap = Math.min(gap, Math.hypot(v.x - m.x, v.z - m.z));
      if (i < 66) continue;
      if (key === 'KeyF') expect(v).toEqual(here);
      else {
        expect(v.x - ship.position.x).toBeCloseTo(-0.48);
        expect(v.z - ship.position.z).toBeCloseTo(0.49);
        expect(v.y - ship.position.y).toBeCloseTo(1.16);
      }
      if (key === 'KeyE') expect(m.z - ship.position.z).toBeCloseTo(1.34);
      else expect(m).toEqual(released);
    }
    expect(gap).toBeGreaterThan(0.75);
  }
});

it.each(['signal', 'quay'])(
  'keeps the %s formations and all four boarding paths clear of one another',
  (post) => {
    const scene = new Scene();
    const draw = harborOperation({ scene } as unknown as FrontierContext);
    const route = newRoute({ ...newPayroll('trade', 4), load: 'passage' });
    route.result = 'merchant';
    route.pass = 'river';
    const state = newHarbor({ ...newSignal(route), outcome: 'families' }, true);
    draw(state, 0);
    expect(scene.getObjectByName('HarborMarcus')!.position.z).toBeCloseTo(-86);
    expect(scene.getObjectByName('MarcusLead')!.visible).toBe(false);
    expect(scene.getObjectByName('PrisonerLead')!.visible).toBe(true);
    // Outnumbered at the first post, Rook's reinforcements retake the other.
    for (const key of [post === 'signal' ? 'KeyE' : 'KeyF', 'KeyF', 'KeyE']) {
      stepHarbor(state, 20, key);
      draw(state, 0);
    }
    expect(state.secured).toBe(post);
    expect(state.boarded && !state.captive).toBe(true);
    const root = scene.getObjectByName('HarborBerth')!;
    const troops = root.children.filter(
      (unit) => unit.visible && /^(Watch|Army)Unit/.test(unit.name),
    );
    const party = ['HarborParent', 'HarborChild', 'HarborMarcus', 'HarborVeyra'].map((n) =>
      root.getObjectByName(n)!,
    );
    const flag = root.getObjectByName('HarborFlagMerchants')!.parent!;
    const army = root.getObjectByName('ArmyUnit0')!;
    const start = army.position.clone();
    let staffGap = Infinity,
      rankGap = Infinity,
      partyGap = Infinity;
    for (let frame = 0; frame < 75; frame++) {
      draw(state, 1 / 30);
      for (const soldier of troops) {
        staffGap = Math.min(staffGap, soldier.position.distanceTo(flag.position));
        for (const other of troops)
          if (soldier !== other)
            rankGap = Math.min(rankGap, soldier.position.distanceTo(other.position));
      }
      for (const unit of party) {
        const p = unit.position;
        if (p.x > -4 && p.x < -2.92) expect(Math.abs(p.z + 86)).toBeLessThan(0.43);
        for (const other of [...party, ...troops]) {
          const q = other.position;
          if (unit !== other) partyGap = Math.min(partyGap, Math.hypot(p.x - q.x, p.z - q.z));
        }
      }
    }
    expect(partyGap).toBeGreaterThan(0.75);
    expect(staffGap).toBeGreaterThan(1.4);
    expect(rankGap).toBeGreaterThan(post === 'signal' ? 1.4 : 0.85);
    if (post === 'signal') expect(start.x - army.position.x).toBeGreaterThan(1.5);
  },
);

it('releases only Marcus after a successful register defense and carries him away on the ship', () => {
  const scene = new Scene();
  const draw = harborOperation({ scene } as unknown as FrontierContext);
  const state = crew('watch', 'proof');
  const order = (key: string) => {
    stepHarbor(state, 20, key);
    draw(state, 0.01);
  };
  draw(state, 0);
  order('KeyE');
  draw(state, 3);
  const marcus = scene.getObjectByName('HarborMarcus')!;
  const other = scene.getObjectByName('HarborPrisoner')!;
  const held = other.position.clone();
  expect(marcus.position.z).toBeCloseTo(-80.12);
  order('KeyF');
  expect(state.rescued).toBe(false);
  expect(state.captive).toBe(false);
  const troops = scene
    .getObjectByName('HarborBerth')!
    .children.filter((unit) => unit.visible && /^(Watch|Army)Unit/.test(unit.name));
  const releaseStep = () => {
    draw(state, 0.2);
    for (const unit of troops)
      expect(marcus.position.distanceTo(unit.position)).toBeGreaterThan(0.85);
  };
  for (let i = 0; i < 8; i++) releaseStep();
  expect(marcus.position.z).toBeLessThan(-81);
  expect(marcus.position.x).toBeLessThan(-6);
  order('KeyE');
  for (let i = 0; i < 8; i++) releaseStep();
  draw(state, 6.7);
  expect(other.position).toEqual(held);
  expect(scene.getObjectByName('MarcusLead')!.visible).toBe(false);
  expect(scene.getObjectByName('PrisonerLead')!.visible).toBe(true);
  expect(marcus.position.z).toBeCloseTo(deckPoint(1, 0, 0.47, 0.39).z);
});

it.each([
  ['quay', 55],
  ['signal', 55],
  ['quay', 90],
  ['signal', 90],
] as const)(
  'clears the watch at the %s and turns inland from the release position at frame %i',
  (post, decision) => {
    const scene = new Scene();
    const draw = harborOperation({ scene } as unknown as FrontierContext);
    // Without public proof, a rescue at either post leads inland.
    const state = crew('watch', 'families');
    stepHarbor(state, 20, post === 'quay' ? 'KeyE' : 'KeyF');
    draw(state, 3);
    const marcus = scene.getObjectByName('HarborMarcus')!;
    stepHarbor(state, 20, 'KeyE');
    const jailer = scene.getObjectByName('HarborJailer')!;
    const start = jailer.position.clone();
    expect(scene.getObjectByName('MarcusLead')!.visible).toBe(true);
    expect(scene.getObjectByName('PrisonerLead')!.visible).toBe(true);
    expect(state.claim).toBe(post);
    expect(state.rescued).toBe(true);
    draw(state, 0);
    const ranks = scene
      .getObjectByName('HarborBerth')!
      .children.filter((unit) => unit.visible && /^(Watch|Army)Unit/.test(unit.name));
    let gap = Infinity;
    const advance = () => {
      const done = draw(state, 1 / 30);
      for (const unit of ranks) {
        gap = Math.min(gap, marcus.position.distanceTo(unit.position));
        expect(jailer.position.distanceTo(unit.position)).toBeGreaterThan(0.8);
      }
      if (done && state.phase === 'done') {
        expect(jailer.position.x - start.x).toBeGreaterThan(0.8);
        expect(scene.getObjectByName('MarcusLead')!.visible).toBe(false);
        expect(scene.getObjectByName('PrisonerLead')!.visible).toBe(false);
      }
      return done;
    };
    for (let frame = 0; frame < decision; frame++) advance();
    const turn = marcus.position.clone();
    stepHarbor(state, 0, 'KeyE');
    expect(state.flee).toBe(true);
    expect(advance()).toBe(false);
    expect(marcus.position.distanceTo(turn)).toBeLessThan(0.15);
    for (let frame = 0; frame < 120; frame++) advance();
    expect(advance()).toBe(true);
    expect(gap).toBeGreaterThan(0.85);
    expect(marcus.position.x).toBeLessThan(-16);
    expect(scene.getObjectByName('HarborVeyra')!.position.x).toBeLessThan(-16);
  },
);

it.each(['trade', 'occupation'])(
  'shows the %s release before replay without moving the other prisoner',
  (deal) => {
    const scene = new Scene();
    const draw = harborOperation({ scene } as unknown as FrontierContext);
    const state = crew(deal === 'trade' ? 'watch' : 'army');
    state.rook = false;
    stepHarbor(state, 20, 'KeyE');
    draw(state, 3);
    stepHarbor(state, 20, 'KeyF');
    draw(state, 1);
    expect(!!state.secured).toBe(deal === 'trade');
    expect(state.captive).toBe(true);
    const marcus = scene.getObjectByName('HarborMarcus')!;
    const prisoner = scene.getObjectByName('HarborPrisoner')!;
    const held = prisoner.position.clone();
    stepHarbor(state, 0, 'KeyF');
    expect(state.captive || state.sail).toBe(false);
    expect(draw(state, 0)).toBe(false);
    expect(draw(state, 1)).toBe(false);
    expect(marcus.position.z).toBeLessThan(-82);
    expect(draw(state, 2)).toBe(true);
    expect(marcus.position.x).toBeCloseTo(-5.83);
    expect(prisoner.position).toEqual(held);
    expect(scene.getObjectByName('HarborParent')!.position.x).toBeCloseTo(-4.89);
  },
);

it('lets a free Marcus accept amnesty immediately', () => {
  const scene = new Scene();
  const draw = harborOperation({ scene } as unknown as FrontierContext);
  const state = crew('watch', 'proof');
  stepHarbor(state, 20, 'KeyE');
  draw(state, 3);
  stepHarbor(state, 20, 'KeyF');
  draw(state, 4);
  expect(state.captive).toBe(false);
  stepHarbor(state, 0, 'KeyF');
  expect(draw(state, 0)).toBe(true);
});

it('waits for the rescued column before replay when Marcus arrived free', () => {
  const draw = harborOperation({ scene: new Scene() } as unknown as FrontierContext);
  const state = crew('watch');
  state.captive = state.wasCaptive = false;
  stepHarbor(state, 20, 'KeyE');
  draw(state, 3);
  stepHarbor(state, 20, 'KeyE');
  expect(state.rescued).toBe(true);
  stepHarbor(state, 0, 'KeyF');
  expect(state.phase).toBe('done');
  expect(draw(state, 0)).toBe(false);
  expect(draw(state, 2)).toBe(false);
  expect(draw(state, 0.4)).toBe(true);
});

it.each([true, false])(
  'walks the rescued prisoner clear of the lane through the ending (Marcus captive %s)',
  (captive) => {
    const scene = new Scene();
    const draw = harborOperation({ scene } as unknown as FrontierContext);
    const state = crew('watch');
    state.captive = state.wasCaptive = captive;
    stepHarbor(state, 20, 'KeyE');
    draw(state, 3);
    const prisoner = scene.getObjectByName('HarborPrisoner')!;
    const marcus = scene.getObjectByName('HarborMarcus')!;
    const held = prisoner.position.clone();
    stepHarbor(state, 20, 'KeyE');
    expect(state.rescued).toBe(true);
    let gap = Infinity;
    let stride = 0;
    for (let frame = 0; frame < 90; frame++) {
      if (frame === 30) {
        expect(prisoner.position.x).toBeLessThan(held.x - 1);
        stepHarbor(state, 0, 'KeyE');
      }
      const prior = prisoner.position.clone();
      draw(state, 1 / 30);
      stride = Math.max(stride, prior.distanceTo(prisoner.position));
      gap = Math.min(gap, prisoner.position.distanceTo(marcus.position));
    }
    expect(gap).toBeGreaterThan(0.85);
    expect(stride).toBeLessThan(0.13);
    expect(state.phase).toBe('done');
    const safe = prisoner.position.clone();
    expect(safe.x).toBeLessThan(-16);
    expect(safe.y).toBeCloseTo(stageHeight(safe.x, safe.z));
    draw(state, 4);
    expect(prisoner.visible).toBe(true);
    expect(prisoner.position).toEqual(safe);
    draw(undefined, 0);
    const replay = crew('watch');
    draw(replay, 0);
    stepHarbor(replay, 20, 'KeyE');
    draw(replay, 3);
    expect(prisoner.position).toEqual(held);
  },
);

it.each([
  ['both', 'KeyE', 'Watch', null],
  ['both', 'KeyF', 'Army', null],
  ['proof', 'KeyE', 'Army', null],
  ['proof', 'KeyE', 'Watch', 'signal'],
  ['both', 'KeyE', 'Army', 'gate'],
] as const)(
  'shows the actual signal defenders through a %s rescue and %s ending (%s, assignment %s)',
  (outcome, order, city, assignment) => {
    const scene = new Scene();
    const draw = harborOperation({ scene } as unknown as FrontierContext);
    const state = crew('watch', outcome);
    state.escortOrder = assignment;
    stepHarbor(state, 20, 'KeyF');
    draw(state, 3);
    expect(state.secured).toBe('signal');
    const troops = Array.from({ length: 5 }, (_, i) => scene.getObjectByName('WatchUnit' + i)!);
    const guards = troops.slice(3);
    const posts = guards.map((m) => m.position.clone());
    const relief = assignment ? assignment === 'signal' : outcome === 'both';
    const flag = scene.getObjectByName('HarborFlagWatch')!;
    expect(flag.visible).toBe(relief);
    const low = flag.position.y;
    const army = scene.getObjectByName('ArmyUnit1')!;
    expect(troops[1].position.x - army.position.x).toBeGreaterThan(2.4);
    for (const [dt, key] of [
      [1.5, 'KeyE'],
      [0.45, 'KeyF'],
      [20, 'KeyE'],
    ] as const) {
      stepHarbor(state, dt, key);
      draw(state, dt);
      expect(flag.visible).toBe(relief);
      guards.forEach((m, i) => {
        expect(m.visible).toBe(true);
        if (relief) expect(m.position.distanceTo(posts[i])).toBeLessThan(0.01);
        else expect(m.position.distanceTo(posts[i])).toBeGreaterThan(1);
      });
    }
    expect(state.rescued).toBe(true);
    expect(state.secured).toBe(relief ? 'signal' : null);
    expect(troops.filter((m) => m.position.z > -84)).toHaveLength(relief ? 3 : 5);
    stepHarbor(state, 0, order);
    draw(state, 2);
    expect(state.city).toBe(city);
    expect(flag.visible).toBe(city === 'Watch');
    if (flag.visible) expect(flag.position.y).toBeGreaterThan(low);
    else expect(scene.getObjectByName('HarborFlagArmy')!.visible).toBe(true);
    guards.forEach((m, i) => {
      const moved = m.position.distanceTo(posts[i]);
      if (city === 'Watch') expect(moved).toBeLessThan(0.01);
      else expect(moved).toBeGreaterThan(1.5);
    });
  },
);
