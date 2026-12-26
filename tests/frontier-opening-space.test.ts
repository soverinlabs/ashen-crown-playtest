import { expect, test, vi } from 'vitest';
import { Group, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three/webgpu';
import { rig } from '../src/frontier/flow/camera';
import { deploy } from '../src/frontier/flow/journal';
import { rearOffset, wagonControl } from '../src/frontier/flow/wagon';
import { Solids } from '../src/frontier/ride/solids';
import { SimBridge } from '../src/frontier/sim';
import type { FrontierContext, Terrain } from '../src/frontier/types';
import { cartHandle, handcart, pushBar } from '../src/frontier/world/handcart';
import { Carving } from '../src/frontier/world/paint';
import { kitchenSolids, kitchenWindows } from '../src/frontier/world/kitchen';
import { seizure, beyond, lane, officer, post, streetHelena } from '../src/frontier/world/seizure';
import type { HouseholdOrder } from '../src/sim/household';
import { familyLedger, helenaPresent } from '../src/frontier/world/helena';
import { familyContact, newPayroll, serviceSlip, stepPayroll } from '../src/sim/payroll';

// Use the actual opening actor poses and collider registration without a GPU.
function street() {
  const sim = new SimBridge(17, true, true);
  deploy(sim, 'Fair', 16, true);
  const terrain = { heightAt: () => 0 } as Terrain;
  const grid = (terrain.solids = new Solids(terrain));
  kitchenSolids(grid, 0);
  const scene = new Scene();
  const kitchen = new Group();
  kitchen.name = 'HelenaKitchen';
  scene.add(kitchen);
  const player = (grid.player = new Vector3(-255, 0, 2.7));
  const ctx = {
    sim,
    scene,
    terrain,
    camera: new PerspectiveCamera(42, 16 / 9, 0.1, 3000),
    canvas: { clientHeight: 900, addEventListener() {} },
    on() {},
    emit() {},
    toWorld: ({ x, z }: Vector3, lift = 0, out = new Vector3()) => out.set(x * 5, lift, z * 5),
    commander: { position: player, mounted: false, heading: Math.PI / 2, speed: 0 },
    renderer: { compileAsync: async () => {} },
    frame: () => {},
  } as unknown as FrontierContext;
  handcart(ctx);
  const cast = seizure(ctx);
  function draw(dt = 0) {
    sim.advance(dt);
    grid.civilians.length = 0;
    cast.draw(45);
  }
  function order(action: HouseholdOrder['action']) {
    expect(sim.order({ type: 'household', action })).toBeNull();
    draw();
  }
  order('day-begin');
  function approach(x: number, z: number) {
    const dx = x - player.x,
      dz = z - player.z;
    const meters = Math.hypot(dx, dz);
    expect(
      grid.move(player, Math.atan2(dx, dz), meters, 0.32, 0, undefined, false),
      `interrupted at ${player.x},${player.z}`,
    ).toBeCloseTo(meters);
  }
  return { grid, draw, order, approach, cast, ctx };
}

test.each([
  [1.44, 1, 0.3],
  [1.94, 2.14, -0.86],
  [0, 0, 0],
])('family rounds the actual flour cart at %s, %s, %s', (travel, across, yaw) => {
  const { cast, order } = street();
  order(
    `day-turn-${Math.round(travel * 100)}:${Math.round(across * 100)}:${Math.round(yaw * 100)}`,
  );
  const family = ['StreetParent', 'StreetChild'].map((name) => cast.group.getObjectByName(name)!);
  let min = Infinity;
  for (let frame = 0; frame <= 230; frame++) {
    cast.draw(frame / 10, true);
    for (const person of family) {
      if (!person.visible) continue;
      const dx = person.position.x + 260.55 - travel,
        dz = person.position.z - 1.85 + across;
      const x = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      const z = dz * Math.cos(yaw) + dx * Math.sin(yaw);
      const edge = Math.hypot(Math.max(0, -1.55 - x, x - 0.7), Math.max(0, Math.abs(z) - 0.58));
      min = Math.min(min, edge);
    }
  }
  expect(min).toBeGreaterThan(0.31);
});

test('an alternate opening clears only the preloaded checkpoint and its cast', () => {
  const { grid, cast } = street();
  const wall = grid.add('stone', -229, 4, 0.2, 2);
  expect(grid.nearest(-230, 0, 0.4)).toBeDefined();
  cast.retire();
  expect(grid.nearest(-230, 0, 0.4)).toBeUndefined();
  expect(grid.nearest(-230, 2.25, 0.4)).toBeUndefined();
  expect(grid.nearest(-229, 4, 0.3)).toBe(wall);
  expect(cast.group.parent).toBeNull();
});

test('the slip stays at intake, the copy follows Veyra’s wrist and only the original Helena answers', () => {
  const { ctx, cast, order } = street();
  order('day-copy');
  order('day-street');
  const mother = ctx.scene.getObjectByName('Helena')!;
  const pos = mother.position.clone();
  cast.retire();
  expect(ctx.scene.getObjectsByProperty('name', 'Helena')).toEqual([mother]);
  expect(mother.position.distanceTo(pos)).toBeLessThan(0.01);
  const state = newPayroll(undefined, 4, ctx.sim.year.household!.day!.evidence);
  state.informed = true;
  expect(helenaPresent(ctx, state)).toBe(true);
  mother.visible = false;
  expect(helenaPresent(ctx, state)).toBe(false);
  mother.visible = true;
  const stage = new Group();
  const hand = new Group();
  ctx.scene.add(stage, hand);
  const ledger = familyLedger(ctx, stage);
  const p = ctx.commander.position;
  p.set(serviceSlip.x, 0, serviceSlip.z + 1.25);
  hand.scale.setScalar(0.01);
  hand.position.set(p.x, 1.15, p.z - 0.55);
  ctx.time = 1;
  ledger.draw(state, 0, true, hand, hand);
  const page = stage.getObjectByName('TomasSlip')!;
  const desk = page.getWorldPosition(new Vector3());
  stepPayroll(state, p, 0, 'KeyG');
  ledger.draw(state, 0.4, false, hand, hand);
  const copy = stage.getObjectByName('PresentedKitchenCopy')!;
  for (const dx of [0, 0.21]) {
    hand.position.x += dx;
    ledger.sync();
    expect(copy.visible).toBe(true);
    expect(copy.position.distanceTo(hand.localToWorld(new Vector3(0, 8, 0)))).toBeLessThan(1e-5);
    expect(page.getWorldPosition(new Vector3())).toEqual(desk);
  }
  ledger.draw(state, 1, false, hand, hand);
  ledger.sync();
  expect(copy.visible).toBe(false);
  const target = familyContact(state);
  p.set(target.x, 0, target.z - 1.2);
  hand.position.set(p.x, 1.15, p.z + 0.55);
  stepPayroll(state, p, 0, 'KeyG');
  ledger.draw(state, 0.4, false, hand, hand);
  ledger.sync();
  expect(state.evidence?.decision).toBe('bargain');
  expect(copy.visible).toBe(true);
  ledger.draw(state, 0, true, hand, hand);
  ledger.sync();
  expect(copy.visible).toBe(false);
  expect(ctx.handling).toBeUndefined();
});

test.each([-1, 1])(
  'the bargain keeps the slip and Helena’s signal on opposite sides (%i)',
  (side) => {
    const { ctx, cast, order } = street();
    order('day-copy');
    order('day-street');
    cast.retire();
    const mother = streetHelena.get(ctx)!;
    const state = newPayroll(undefined, 4, ctx.sim.year.household!.day!.evidence);
    state.informed = true;
    state.entry = 'trade';
    const contact = familyContact(state);
    mother.root.position.set(contact.x, 0, contact.z);
    const stage = new Group();
    const right = new Group(),
      left = new Group();
    right.scale.setScalar(0.01);
    left.scale.setScalar(0.01);
    ctx.scene.add(stage, right, left);
    ctx.time = 1;
    const ledger = familyLedger(ctx, stage);
    stepPayroll(state, serviceSlip, 0, 'KeyG');
    ledger.draw(state, 0, true, right, left);
    // The recorded 0.67 m approach from the arrest, and its reflection.
    const p = ctx.commander.position;
    p.set(contact.x - 0.54863 * side, 0, contact.z - 0.38468);
    const heading = (ctx.commander.heading = 0.737815 * side);
    const lateral = new Vector3(Math.cos(heading), 0, -Math.sin(heading));
    stepPayroll(state, p, 0, 'KeyG');
    ledger.draw(state, 0.4, false, right, left);
    expect(ctx.handling?.action).toBe(side > 0 ? 'purse-left' : 'purse-right');
    const wrist = side > 0 ? left : right;
    wrist.position.copy(ledger.receiver);
    ledger.draw(state, 0.75, false, right, left);
    ledger.sync();
    const page = stage.getObjectByName('PresentedKitchenCopy')!;
    expect(page.visible).toBe(true);
    expect(page.position.distanceTo(wrist.localToWorld(new Vector3(0, 8, 0)))).toBeLessThan(1e-5);
    expect(page.position.clone().sub(p).dot(lateral) * side).toBeGreaterThan(0.5);
    const hand = side > 0 ? mother.hand : mother.otherHand;
    const palm = hand.localToWorld(new Vector3(0, -0.31, 0.08));
    expect(palm.y).toBeGreaterThan(1.46);
    expect(palm.sub(p).dot(lateral) * side).toBeLessThan(-0.27);
    ledger.draw(state, 1.5, false, right, left);
    ledger.sync();
    expect(page.visible).toBe(false);
    expect(ctx.handling).toBeUndefined();
    expect(hand.localToWorld(new Vector3(0, -0.31, 0.08)).y).toBeLessThan(1.1);
  },
);

test('Home finishes Helena’s payment reaction before offering the warehouse deals', () => {
  const { cast, draw, order } = street();
  order('day-home');
  order('day-lift');
  draw(0.9); // Paying just before the clock ticks must not shorten the handoff.
  order('day-pay');
  expect(cast.paymentComplete).toBe(false);
  draw(3.66);
  expect(cast.paymentComplete).toBe(false);
  draw(0.02);
  expect(cast.paymentComplete).toBe(true);
});

test.each([15.5, 18.9])('the guard grips the bar after the axle parks at %is', (stop) => {
  const { cast, draw, order, grid } = street();
  const gate = cast.group.getObjectByName('CrossingBarrier')!;
  const hand = cast.group.getObjectByName('GateSignalArm')!;
  const bay = cast.group.getObjectByName('SupplyStop')!;
  const cart = cast.group.getObjectByName('SupplyWagon')!;
  expect(bay.visible).toBe(false);
  order('day-deal');
  order('day-accept');
  expect(bay.visible).toBe(true);
  draw(12.5);
  expect(gate.rotation.x).toBeGreaterThan(1.5);
  draw(1.9);
  expect(gate.rotation.x).toBeGreaterThan(1.5);
  draw(stop - 14.4);
  order('day-grip');
  for (let cm = 30; cm <= 270; cm += 30) order(`day-push-${cm}`);
  const before = gate.rotation.x;
  order('day-push-300');
  expect(cart.position.x).toBeCloseTo(bay.position.x);
  expect(cart.position.z).toBeCloseTo(bay.position.z);
  expect(gate.rotation.x).toBeCloseTo(before);
  draw(Math.max(0, 16 - stop) + 0.21);
  expect(gate.rotation.x).toBeLessThan(0.01);
  let previous = gate.rotation.x;
  for (let i = 0; i < 10; i++) {
    draw(0.098);
    const palm = hand.localToWorld(new Vector3(0, -0.625, 0.084));
    const grip = gate.localToWorld(new Vector3(0.315, 0, -0.34));
    expect(palm.distanceTo(grip)).toBeLessThan(0.025);
    expect(gate.rotation.x).toBeGreaterThan(previous);
    expect(gate.rotation.x - previous).toBeLessThan(0.23);
    previous = gate.rotation.x;
  }
  expect(grid.free(-230, 0, 0.32, 0)).toBe(true);
  draw(1);
  expect(bay.visible).toBe(false);
});

test.each([9, 22])(
  'Mum clears Ardea before the guard signals the next cart after a %is push',
  (pushTime) => {
    const { cast, draw, order } = street();
    order('day-deal');
    order('day-accept');
    draw(pushTime);
    order('day-grip');
    for (let cm = 30; cm <= 300; cm += 30) order(`day-push-${cm}`);
    const guard = cast.group.getObjectByName('GateGuard')!;
    const cart = cast.group.getObjectByName('SupplyWagon')!;
    const gate = cast.group.getObjectByName('CrossingBarrier')!;
    const arm = cast.group.getObjectByName('HelenaLeftForearm')!.parent!;
    const crossingTime = 23 - Math.min(pushTime, 18);
    draw(crossingTime - 3);
    expect(cast.helenaThrough).toBe(false);
    expect(guard.rotation.y).toBeLessThan(-3);
    expect(gate.rotation.x).toBeGreaterThan(1.4);
    draw(3.5);
    expect(cast.helenaThrough).toBe(true);
    expect(cast.helena.x).toBeCloseTo(beyond.x);
    expect(arm.rotation.x).toBeLessThan(-1);
    expect(guard.rotation.y).toBeCloseTo(-2.1);
    expect(cast.armyAtGate).toBe(false);
    draw(1.75);
    expect(cast.armyAtGate).toBe(false);
    expect(cart.position.x).toBeLessThan(gate.position.x);
    draw(0.1);
    expect(cast.armyAtGate).toBe(true);
    expect(cart.position.x).toBeGreaterThan(gate.position.x);
  },
);

test('the guard signals before the driver rolls the supply wagon through the gate', () => {
  const { cast, draw, order, grid } = street();
  order('day-deal');
  order('day-accept');
  draw(22);
  order('day-grip');
  for (let cm = 30; cm <= 300; cm += 30) order(`day-push-${cm}`);
  const cart = cast.group.getObjectByName('SupplyWagon')!;
  const wheels = cart.children[0];
  const driver = cast.group.getObjectByName('SupplyDriver')!;
  const signal = cast.group.getObjectByName('GateSignalArm')!;
  const hands = ['SupplyLeftArm', 'SupplyRightArm'].map((name) => driver.getObjectByName(name)!);
  const parked = cart.position.clone();
  const old = parked.clone();
  const hero = grid.player!;
  hero.set(parked.x - rearOffset, 0, lane.z);
  let distance = 0;
  for (let frame = 1; frame <= 360; frame++) {
    draw(1 / 30);
    if (frame <= 165) expect(cart.position.equals(parked)).toBe(true);
    expect(hero.distanceTo(driver.position), `handoff frame ${frame}`).toBeGreaterThanOrEqual(0.67);
    if (frame === 165) {
      expect(cast.helenaThrough).toBe(true);
      expect(signal.rotation.x).toBeLessThan(-2);
    }
    if (frame < 165) continue;
    for (const [i, arm] of hands.entries()) {
      const hand = arm.localToWorld(new Vector3(0, -0.625, 0.084));
      const grip = cart.localToWorld(new Vector3((i ? 1 : -1) * pushBar.x, pushBar.y, pushBar.z));
      expect(hand.distanceTo(grip)).toBeLessThan(0.065);
    }
    distance += old.distanceTo(cart.position);
    old.copy(cart.position);
    expect(wheels.rotation.x * 0.5).toBeCloseTo(3 + distance, 3);
    // Actual contact samples must rotate with the cart and miss both posts.
    const contacts = grid.civilians.slice(-8);
    const shaft = cart.localToWorld(new Vector3(0.38, 0, 1.12));
    expect(contacts[6].distanceTo(shaft)).toBeLessThan(1e-6);
    for (const p of contacts) {
      expect(grid.nearest(p.x, p.z, 0.35)).toBeUndefined();
      expect(Math.hypot(p.x - cast.helena.x, p.z - cast.helena.z)).toBeGreaterThan(0.67);
    }
  }
  expect(cart.position.z).toBeCloseTo(0.47);
  expect(cast.armyAtGate).toBe(true);
});

test.each(['day-share', 'day-take'] as const)(
  'the family can approach the saved kitchen and complete %s clear of the counter',
  (action) => {
    const { grid, draw, order, approach } = street();
    order('day-home');
    draw(4);
    approach(cartHandle.x, cartHandle.z + 0.65);
    order('day-lift');
    approach(officer.x, officer.z - 0.95);
    order('day-pay');
    const family = grid.civilians.filter((p) => p.x < -263 && p.z > 5);
    expect(family).toHaveLength(2);
    function walk() {
      for (let i = 0; i < 40; i++) {
        draw(0.125);
        for (const { x, z } of family)
          expect(grid.nearest(x, z, 0.26), `blocked at ${x}, ${z}`).toBeUndefined();
      }
    }
    walk();
    expect(family[0].x).toBeCloseTo(-261.36);
    approach(-258.15, 2.35);
    order(action);
    walk();
    expect(family[0].x).toBeCloseTo(action === 'day-share' ? -260.18 : -264.98);
    expect(family[0].z).toBeCloseTo(action === 'day-share' ? 3.04 : 6.5);
  },
);

test('the wagon handle is reachable when the driver steps aside, and only completing the push opens the barrier', () => {
  const { grid, draw, order, approach } = street();
  order('day-deal');
  order('day-accept');
  draw(4); // Let the departing prison cart clear the first crossing.
  const x = lane.x - rearOffset;
  approach(-253, lane.z);
  approach(x, lane.z);
  expect(grid.civilians.every((p) => Math.hypot(p.x - x, p.z - lane.z) > 0.67)).toBe(true);
  order('day-grip');
  for (let cm = 40; cm < 299; cm += 40) order(`day-push-${cm}`);
  order('day-push-299');
  expect(grid.free(-230, 0, 0.32, 0)).toBe(false);
  order('day-push-300');
  expect(grid.free(-230, 0, 0.32, 0)).toBe(false);
  draw(1.2);
  expect(grid.free(-230, 0, 0.32, 0)).toBe(true);
  expect(grid.free(post.x - 1, post.z, 0.32, 0)).toBe(true);
  draw(24);
  // Keep walking straight from the handles, then turn back toward the family.
  approach(beyond.x - 1.5, lane.z);
  expect(Math.hypot(1.5, lane.z - beyond.z)).toBeLessThan(2.35);
  order('day-rations-family');
  approach(-238, -2.45);
  order('day-family');
});

test('the family reaches the checkpoint past the market cart and supply wagon without crossing solids', () => {
  const { grid, draw, order, approach } = street();
  order('day-follow');
  draw(36);
  approach(-253, 1.7);
  approach(post.x - 1.7, post.z);
  order('day-learn');
  approach(-234, 1.9);
  order('day-news');
  order('day-rations');
  const family = grid.civilians.filter((p) => p.x < -246 && p.z < -3);
  expect(family).toHaveLength(2);
  for (let frame = 0; frame < 48; frame++) {
    draw(0.125);
    for (const { x, z } of family)
      expect(grid.nearest(x, z, 0.26), `blocked at ${x}, ${z}`).toBeUndefined();
  }
  expect(family[0].x).toBeCloseTo(-239.5);
  expect(family[0].z).toBeCloseTo(-2.6);
  // Walk straight from Helena to within reach without clipping the parked wagon.
  approach(-238.4, -1.7);
  order('day-family');
});

test('kitchen shutters stay inside walking clearance and hanging herbs under camera cover', () => {
  const grid = new Solids({ heightAt: () => 0 } as Terrain);
  kitchenSolids(grid, 0);
  const fittings = new Carving();
  fittings.at([-259, 0, 8.5], Math.PI);
  kitchenWindows(fittings);
  const positions = fittings.mesh().geometry.getAttribute('position');
  expect(positions.count).toBeGreaterThan(0);
  let exposed = 0,
    uncovered = 0;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    if (y < 2 && grid.free(x, z, 0.32, 0)) exposed++;
    if (grid.roofAt(x, z) < y) uncovered++;
  }
  expect(exposed).toBe(0);
  expect(uncovered).toBe(0);
});

test.each(['player', 'mare', 'pedestrian', 'empty'])(
  'the driver recoils and guard checks the span for %s',
  (mode) => {
    const { cast, draw, order, grid, ctx } = street();
    order('day-deal');
    order('day-accept');
    draw(22);
    order('day-grip-brake');
    for (let cm = 40; cm <= 160; cm += 40) order(`day-push-${cm}`);
    order('day-brake-jam');
    for (let cm = 180; cm <= 300; cm += 30) order(`day-push-${cm}`);
    const cart = cast.group.getObjectByName('SupplyWagon')!;
    const gate = cast.group.getObjectByName('CrossingBarrier')!;
    grid.player!.set(cart.position.x - rearOffset, 0, lane.z);
    draw(6.29);
    const peak = cart.position.x;
    const wheel = cart.children[0].rotation.x;
    const visitor = new Vector3(-230, 0, 0);
    if (mode === 'player') grid.player!.copy(visitor);
    if (mode === 'mare') grid.mare = visitor;
    grid.civilians.length = 0;
    if (mode === 'pedestrian') grid.civilians.push(visitor);
    ctx.sim.advance(0.28);
    cast.draw(45);
    expect(peak - cart.position.x).toBeCloseTo(0.17);
    expect(wheel - cart.children[0].rotation.x).toBeCloseTo(0.34, 2);
    draw(0.95);
    if (mode === 'empty') {
      expect(gate.rotation.x).toBeCloseTo(0);
      vi.stubGlobal('window', ctx.canvas);
      try {
        const camera = rig(ctx);
        camera.center(true);
        camera.update(2, 0);
        ctx.camera.updateMatrixWorld();
        cast.group.updateMatrixWorld(true);
        for (const z of [-1.08, -2.2, -3.3]) {
          const mark = gate.localToWorld(new Vector3(0, 0, z));
          const screen = mark.clone().project(ctx.camera);
          expect(Math.max(Math.abs(screen.x), Math.abs(screen.y))).toBeLessThan(0.94);
          const ray = new Raycaster(ctx.camera.position, mark.sub(ctx.camera.position).normalize());
          expect(
            ray.intersectObject(cast.group).find((hit) => hit.object.visible)?.object.name,
          ).toBe('CrossingBarrier');
        }
      } finally {
        vi.unstubAllGlobals();
      }
    } else expect(gate.rotation.x).toBeGreaterThan(1.5);
    draw(2);
    expect(grid.free(-230, 0, 0.32, 0)).toBe(true);
  },
);

test.each(['jam', 'clear'] as const)(
  'driver braces on the rim through grip, release and %s',
  (choice) => {
    const { cast, order, draw, ctx } = street();
    order('day-deal');
    order('day-accept');
    draw(22);
    ctx.commander.position.set(lane.x - rearOffset, 0, lane.z);
    const control = wagonControl(ctx, lane, () => {});
    const cart = cast.group.getObjectByName('SupplyWagon')!;
    const collars = cart.getObjectByName('SupplyBrakeCollars')!;
    const driver = cast.group.getObjectByName('SupplyDriver')!;
    const part = (name: string) => driver.getObjectByName(name)!;
    const palm = (side: string) =>
      part('Supply' + side + 'Arm').localToWorld(new Vector3(0, -0.625, 0.084));
    const foot = (side: string) => part(side + 'Boot').localToWorld(new Vector3(0, -0.08, 0));
    function take() {
      control.take();
      const handle = ctx.wagonPush!;
      handle.ready = true;
      return handle;
    }
    let handle = take();
    function advance() {
      handle.advance(1 / 60);
      ctx.commander.position.x = handle.x;
      draw(1 / 60);
    }
    for (let i = 0; i < 110 && !control.atBrake(); i++) advance();
    expect(control.atBrake()).toBe(true);
    const left = foot('Left'),
      right = foot('Right');
    expect(left.distanceTo(right)).toBeGreaterThan(0.45);
    expect(left.y).toBeCloseTo(0, 3);
    expect(right.y).toBeCloseTo(0, 3);
    const planted = () => {
      expect(foot('Left').distanceTo(left)).toBeLessThan(0.01);
      expect(foot('Right').distanceTo(right)).toBeLessThan(0.01);
      expect(
        palm('Left').distanceTo(collars.localToWorld(new Vector3(0.65, 0.47, 0))),
      ).toBeLessThan(0.01);
      expect(
        palm('Right').distanceTo(cart.localToWorld(new Vector3(0.65, 0.535, -0.09))),
      ).toBeLessThan(0.01);
    };
    planted();
    handle.release();
    draw(0.34);
    planted();
    handle = take();
    advance();
    planted();
    if (choice === 'jam') expect(control.brake()).toBe(true);
    else for (let i = 0; i < 59; i++) advance();
    draw();
    expect(ctx.sim.year.household?.day?.wagonBrake).toBe(choice);
    expect(collars.position.y).toBeCloseTo(choice === 'jam' ? -0.24 : 0);
    planted();
  },
);

test.each(['jam', 'clear'] as const)('Mum crosses before the army hits a %s brake', (choice) => {
  const { cast, draw, order, grid } = street();
  order('day-deal');
  order('day-accept');
  draw(22);
  order('day-grip-brake');
  for (let cm = 40; cm <= 160; cm += 40) order(`day-push-${cm}`);
  const brake = cast.group.getObjectByName('SupplyBrake')!;
  expect(brake.visible).toBe(true);
  expect(brake.rotation.x).toBeCloseTo(0);
  const driverGrip = cast.group.getObjectByName('SupplyLeftArm')!;
  const palmGap = (arm: typeof driverGrip) =>
    arm
      .localToWorld(new Vector3(0, -0.625, 0.084))
      .distanceTo(brake.localToWorld(new Vector3(0.65, 0.47, 0)));
  expect(palmGap(driverGrip)).toBeLessThan(0.055);
  order(`day-brake-${choice}`);
  if (choice === 'jam') expect(palmGap(driverGrip)).toBeGreaterThan(0.18);
  for (let cm = 180; cm <= 300; cm += 30) order(`day-push-${cm}`);
  const cart = cast.group.getObjectByName('SupplyWagon')!;
  const driver = cast.group.getObjectByName('SupplyDriver')!;
  const parked = cart.position.clone();
  const hero = grid.player!;
  const carrier = cast.group.getObjectByName('GrainCarrier')!;
  const arm = carrier.getObjectByName('GrainBrakeArm')!;
  const miller = cast.group.getObjectByName('MillPorter')!;
  const guard = cast.group.getObjectByName('GateGuard')!;
  hero.set(parked.x - rearOffset, 0, lane.z);
  draw(5.5);
  expect(cast.helenaThrough).toBe(true);
  expect(cast.armyBlocked).toBe(false);
  expect(cast.armyAtGate).toBe(false);
  expect(cart.position.equals(parked)).toBe(true);
  const wheels = cart.children[0];
  let seated: { x: number; spin: number } | undefined;
  let peak = parked.x;
  let axleFirst = false;
  for (let frame = 0; frame < 160; frame++) {
    draw(1 / 30);
    if (choice === 'jam') {
      peak = Math.max(peak, cart.position.x);
      // A moving wheel may compress the spring, never slide under a locked shoe.
      if (brake.rotation.x === 0 && !seated) {
        seated = { x: cart.position.x, spin: wheels.rotation.x };
        expect(peak - seated.x).toBeCloseTo(0.17, 2);
      }
      if (seated) {
        expect(brake.rotation.x).toBe(0);
        expect(cart.position.x).toBe(seated.x);
        expect(wheels.rotation.x).toBe(seated.spin);
      }
    } else {
      expect(brake.rotation.x).toBeGreaterThan(0.6);
    }
    expect(driver.visible).toBe(true);
    // The carrier must hold the lever during the shove and the recoil.
    if (frame >= 14 && frame <= 31) {
      const brace = carrier.getObjectByName('GrainBraceArm')!;
      const rim = cart.localToWorld(new Vector3(0.65, 0.535, -0.09));
      const rimGap = brace.localToWorld(new Vector3(0, -0.625, 0.084)).distanceTo(rim);
      if (choice === 'jam') {
        expect(palmGap(arm), 'contact frame ' + frame).toBeLessThan(0.065);
        expect(rimGap).toBeLessThan(0.02);
        if (frame < 27) {
          for (const [side, name] of [
            [-1, 'SupplyLeftArm'],
            [1, 'SupplyRightArm'],
          ] as const) {
            const palm = driver.getObjectByName(name)!.localToWorld(new Vector3(0, -0.625, 0.084));
            const bar = cart.localToWorld(new Vector3(side * pushBar.x, pushBar.y, pushBar.z));
            expect(palm.distanceTo(bar)).toBeLessThan(0.05);
          }
        }
        for (const name of ['LeftBoot', 'RightBoot']) {
          const sole = carrier.getObjectByName(name)!.localToWorld(new Vector3(0, -0.08, 0));
          expect(sole.y).toBeCloseTo(0, 2);
        }
      } else {
        expect(palmGap(arm)).toBeGreaterThan(1);
        expect(rimGap).toBeGreaterThan(1);
      }
    }
    if (choice === 'jam' && frame >= 69 && frame < 95) {
      const floor = ['LeftBoot', 'RightBoot'].flatMap((name) =>
        [-0.093, 0.219].map(
          (edge) => driver.getObjectByName(name)!.localToWorld(new Vector3(0, -0.08, edge)).y,
        ),
      );
      expect(Math.min(...floor)).toBeCloseTo(0, 2);
    }
    if (cast.armyAtGate && !cast.armyThrough) axleFirst = true;
    if (cast.armyThrough) expect(driver.position.x).toBeGreaterThanOrEqual(-229.4);
    for (const p of [carrier.position, miller.position]) {
      expect(grid.civilians).toContain(p);
      expect(grid.nearest(p.x, p.z, 0.32)).toBeUndefined();
      for (const other of [
        driver.position,
        cast.helena,
        guard.position,
        hero,
        ...grid.civilians.slice(-8),
      ])
        expect(p.distanceTo(other)).toBeGreaterThan(0.66);
    }
    for (const p of grid.civilians.slice(-8)) expect(grid.nearest(p.x, p.z, 0.35)).toBeUndefined();
    expect(hero.distanceTo(driver.position)).toBeGreaterThanOrEqual(0.67);
    if (cast.armyBlocked) {
      expect(driver.position.z).toBeLessThan(cart.position.z - 1);
      expect(grid.nearest(driver.position.x, driver.position.z, 0.35)).toBeUndefined();
      expect(driver.position.distanceTo(hero)).toBeGreaterThan(1.5);
      for (const arm of ['SupplyLeftArm', 'SupplyRightArm']) {
        const sleeve = driver.getObjectByName(arm)!;
        expect(Math.abs(sleeve.rotation.z)).toBeLessThanOrEqual(0.68);
        expect(sleeve.scale.x).toBe(1);
      }
    }
  }
  expect(!!seated).toBe(choice === 'jam');
  expect(axleFirst).toBe(choice === 'clear');
  expect(cast.armyThrough).toBe(choice === 'clear');
  expect(cast.armyBlocked).toBe(choice === 'jam');
  expect(cast.armyAtGate).toBe(choice === 'clear');
  if (choice === 'clear') {
    expect(guard.position.x).toBe(post.x);
    expect(miller.position.z).toBeLessThan(-4);
    expect(carrier.position.z).toBeLessThan(-4);
  }
  if (choice === 'jam') {
    const hand = arm.localToWorld(new Vector3(0, -0.625, 0.084));
    const lever = brake.localToWorld(new Vector3(0.65, 0.47, 0));
    expect(hand.distanceTo(lever)).toBeLessThan(0.04);
    expect(miller.position.z).toBeGreaterThan(-1.4);
    expect(carrier.position.z - driver.position.z).toBeGreaterThan(0.8);
    expect(guard.position.x - post.x).toBeGreaterThan(1.5);
    expect(grid.civilians).toContain(guard.position);
    expect(cart.position.x - parked.x).toBeCloseTo(0.26);
    expect(brake.rotation.x).toBeCloseTo(0);
    draw(30);
    expect(cart.visible).toBe(true);
    expect(cast.armyAtGate).toBe(false);
    for (const radius of [0.32, 0.65]) {
      hero.set(-234, 0, 0.48);
      expect(grid.move(hero, Math.PI / 2, 5.8, radius, 0)).toBeCloseTo(5.8);
      expect(grid.move(hero, -Math.PI / 2, 5.8, radius, 0)).toBeCloseTo(5.8);
    }
  }
});

function parkWagon(choice: 'jam' | 'clear') {
  const s = street();
  s.order('day-deal');
  s.order('day-accept');
  s.draw(22);
  s.order('day-grip-brake');
  for (let cm = 40; cm <= 160; cm += 40) s.order(`day-push-${cm}`);
  s.order(`day-brake-${choice}`);
  for (let cm = 180; cm <= 300; cm += 30) s.order(`day-push-${cm}`);
  return s;
}

test.each([
  ['SupplyDriver', -233.085, -3.642, false],
  ['MillPorter', -229, -1.31, false],
  ['GrainCarrier', -232.08, -2.76, false],
  ['GateGuard', -227.42, 2.15, true],
] as const)('%s waits for a blocked shoulder and resumes without a jump', (name, x, z, mounted) => {
  const { cast, draw, grid, ctx } = parkWagon('jam');
  const occupant = grid.player!;
  const npc = cast.group.getObjectByName(name)!.position;
  ctx.commander.mounted = mounted;
  occupant.set(x, 0, z);
  draw(8.2);
  cast.retire();
  function step() {
    grid.civilians.length = 0;
    cast.crossing(1 / 30);
  }
  for (let i = 0; i < 110; i++) {
    step();
    expect(npc.distanceTo(occupant)).toBeGreaterThanOrEqual(mounted ? 1 : 0.67);
  }
  occupant.set(-238, 0, 0);
  for (let i = 0; i < 36; i++) {
    const old = npc.clone();
    step();
    expect(npc.distanceTo(old)).toBeLessThan(0.056);
  }
  expect(npc.x).toBeCloseTo(x);
  expect(npc.z).toBeCloseTo(z);
});

test.each(['jam', 'clear'] as const)(
  'the %s crossing stays physical during warehouse play and reload',
  (choice) => {
    const s = parkWagon(choice);
    s.draw(choice === 'jam' ? 8.17 : 9.63);
    const named = (name: string) => s.cast.group.getObjectByName(name)!;
    const wagon = named('SupplyWagon'),
      driver = named('SupplyDriver');
    const at = wagon.position.clone();
    const mum = s.cast.helena.clone();
    s.cast.retire();
    s.grid.civilians.length = 0;
    s.cast.crossing(0);
    expect(s.cast.group.parent).not.toBeNull();
    expect(s.cast.helena).toEqual(mum);
    expect(wagon.position).toEqual(at);
    expect(s.grid.civilians).toContain(driver.position);
    expect(s.grid.civilians).toContain(s.cast.helena);
    expect(s.grid.free(-230, 0, 0.32, 0)).toBe(choice === 'clear');
    s.grid.civilians.length = 0;
    s.cast.crossing(1.12);
    expect(s.grid.free(-230, 0, 0.32, 0)).toBe(true);
    if (choice === 'jam') expect(wagon.position).toEqual(at);
    else expect(wagon.position.x).toBeGreaterThan(at.x + 1.5);
    const resumed = parkWagon(choice);
    resumed.draw(choice === 'jam' ? 8 : 9);
    resumed.cast.retire(s.cast.streetElapsed());
    resumed.grid.civilians.length = 0;
    resumed.cast.crossing(0);
    for (const name of [
      'Helena',
      'SupplyWagon',
      'SupplyDriver',
      'GateGuard',
      'GrainCarrier',
      'MillPorter',
    ]) {
      const next = resumed.cast.group.getObjectByName(name)!;
      expect(next.visible).toBe(true);
      expect(next.position.distanceTo(named(name).position)).toBeLessThan(0.0001);
    }
  },
);

test('the arrest blocks walking at the moving cage and people, not the empty post', () => {
  const { cast, order, grid, ctx } = street();
  ctx.commander.position.set(-256.3, 0, 2.05);
  order('day-turn-120:80:45');
  order('day-copy');
  const actor = (name: string) => cast.group.getObjectByName(name)!.position;
  for (const time of [37.5, 39, 40.8, 42.75, 44.5]) {
    grid.civilians.length = 0;
    cast.draw(time, true);
    for (const name of ['Marcus', 'PrisonCarrier', 'PrisonEscort0']) {
      expect(grid.civilians.includes(actor(name)), name).toBe(true);
    }
    const cage = actor('PrisonCart');
    const wheel = grid.civilians.filter(
      (p) => Math.abs(Math.hypot(p.x - cage.x, p.z - cage.z) - 0.34) < 0.001,
    );
    expect(wheel.length).toBe(2);
    expect(grid.civilians.includes(actor('Officer'))).toBe(time < 43);
    expect(!!grid.nearest(officer.x, officer.z, 0.1)).toBe(time >= 43);
  }
});

// Exercise the two places where a walking player could be thrown sideways
// as the cage rounded the kitchen, then squeezed by the closing escort.
test.each([
  ['0:0:0', 42, 11],
  ['120:80:45', 38.5, 4],
  ['145:214:86', 37.5, 11],
  ['145:214:86', 39, 7],
  ['142:96:0', 42, 12],
] as const)('arrest formation yields smoothly at %s from %s bearing %s', (turn, start, heading) => {
  const { cast, order, grid, ctx } = street();
  const player = ctx.commander.position;
  order(`day-turn-${turn}`);
  order('day-copy');
  const escort = ['Marcus', 'PrisonCarrier', 'PrisonEscort0', 'PrisonEscort1'].map(
    (name) => cast.group.getObjectByName(name)!.position,
  );
  for (const hz of [30, 60]) {
    player.set(-256.3, 0, 2.05);
    const previous = player.clone();
    let shove = 0;
    let nearest = Infinity;
    for (let frame = 0; frame <= 7.5 * hz; frame++) {
      const t = 37.5 + frame / hz;
      grid.civilians.length = 0;
      cast.draw(t, true);
      shove = Math.max(shove, previous.distanceTo(player));
      if (t >= start) grid.move(player, (Math.PI * heading) / 16, 2.15 / hz, 0.32, 0);
      previous.copy(player);
      for (const guard of escort)
        nearest = Math.min(nearest, Math.hypot(guard.x - player.x, guard.z - player.z));
    }
    expect(nearest).toBeGreaterThan(0.58);
    expect(shove).toBeLessThan(0.12);
  }
});
test.each(
  [30, 60, 120].flatMap((hz) => [
    [hz, 37.5, -254.789, 2.862],
    [hz, 28.4, -255.083, 1.92],
  ]),
)(
  'waiting beside the payroll rail stays clear as Marcus is chained at %s Hz from %s',
  (hz, start, x, z) => {
    const { cast, order, grid, ctx } = street();
    const hero = ctx.commander.position;
    order('day-turn-152:95:0');
    // Marcus chooses his shoulder during the approach, before the player can wait here.
    if (start < 37.5) {
      for (let frame = 0; frame <= hz; frame++) {
        hero.set(x, 0, z);
        grid.civilians.length = 0;
        cast.draw(9.64 + frame / hz, true);
      }
    }
    hero.set(x, 0, z);
    const axle = new Vector3(-254, 0, 1.8);
    const rail = Array.from({ length: 8 }, () => new Vector3());
    const last = hero.clone();
    const marcus = cast.group.getObjectByName('Marcus')!.position;
    const castPositions = ['Marcus', 'PrisonEscort0', 'PrisonEscort1'].map(
      (n) => cast.group.getObjectByName(n)!.position,
    );
    let jump = 0;
    let clearance = Infinity;
    let closest = Infinity;
    for (let f = 0; f <= (45 - start) * hz; f++) {
      grid.civilians.length = 0;
      if (f === Math.round((37.5 - start) * hz)) order('day-copy');
      cast.draw(start + f / hz, true);

      grid.wagon(axle, rail, false);
      for (const p of castPositions)
        for (const r of rail) clearance = Math.min(clearance, Math.hypot(p.x - r.x, p.z - r.z));
      jump = Math.max(jump, hero.distanceTo(last));
      closest = Math.min(closest, Math.hypot(hero.x - marcus.x, hero.z - marcus.z));
      last.copy(hero);
    }
    expect(jump).toBeLessThan(0.12);
    expect(closest).toBeGreaterThan(0.58);
    expect(clearance).toBeGreaterThan(0.67);
    expect(Math.hypot(hero.x - x, hero.z - z)).toBeLessThan(0.06);
  },
);

test('Marcus and his escort stay on the road and remain at intake on return', () => {
  const { cast, order, draw, ctx } = street();
  order('day-follow');
  for (let tick = 1; tick <= 45; tick++) {
    ctx.sim.skip(1);
    if (tick === 20) ctx.commander.position.set(-280, 0, 3);
    if (tick === 42) ctx.commander.position.set(-225, 0, 2);
    draw();
    for (const name of ['Marcus', 'PrisonCarrier', 'PrisonCart', 'PrisonEscort0', 'PrisonEscort1']) {
      const actor = cast.group.getObjectByName(name)!;
      expect(actor.visible, name).toBe(true);
      expect(Math.abs(actor.position.z), name).toBeLessThan(2);
      if (tick >= 17) expect(Math.abs(actor.position.x + 223), name).toBeLessThan(4);
    }
  }
});
