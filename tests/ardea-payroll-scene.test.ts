import { expect, test, vi } from 'vitest';
import { Group, Mesh, NodeMaterialObserver, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import {
  discoverEvidence,
  hasFamilyProof,
  newEvidence,
  serviceNumber,
} from '../src/sim/ardea-evidence';
import {
  intakeRail,
  jailerWatching,
  newPayroll,
  payrollOutcome,
  stepPayroll,
  warehouseApproach,
  warehouseLoad,
  witnessPost,
  yardLots,
} from '../src/sim/payroll';
import * as faces from '../src/frontier/world/faces';
import { payrollScene } from '../src/frontier/world/payroll';
import { streetCustody } from '../src/frontier/world/seizure';
import type { FrontierContext } from '../src/frontier/types';
import { Solids } from '../src/frontier/ride/solids';
import { newRoute } from '../src/sim/route-operation';
import { advanceCase, dispatchCase, recallCase } from '../src/sim/split-shipment';

test('the mill dispatcher glances at a nearby rider without turning away from the warehouse', () => {
  const scene = new Scene();
  const position = new Vector3(-250, 0, 18);
  const grainDriver = new Group();
  grainDriver.name = 'DispatcherHead';
  grainDriver.position.y = 1.48;
  const cast = vi.spyOn(faces, 'streetFaces').mockReturnValueOnce({ grainDriver });
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  cast.mockRestore();
  const payroll = newPayroll('mill');
  payroll.load = 'passage';
  draw(payroll, 1, true);
  const merchant = scene.getObjectByName('MerchantWarehouseContact')!;
  const head = merchant.getObjectByName('DispatcherHead')!;
  const post = merchant.position.clone();
  const facing = merchant.rotation.y;
  const rest = head.rotation.y;
  position.copy(post).x -= 2;
  draw(payroll, 1 / 60, true);
  expect(Math.abs(head.rotation.y - rest)).toBeGreaterThan(0.4);
  position.x -= 12;
  draw(payroll, 1 / 60, true);
  expect(head.rotation.y).toBeCloseTo(rest, 1);
  expect(merchant.rotation.y).toBeCloseTo(facing);
  expect(merchant.position).toEqual(post);
});

test('the mill contact checks the binding during the lift and lowers the dispatch on recall', () => {
  const scene = new Scene();
  const position = new Vector3(warehouseApproach.x, 0, warehouseApproach.z);
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const payroll = newPayroll('mill');
  payroll.load = 'passage';
  const route = newRoute(payroll);
  Object.assign(route, {
    loaded: true,
    carrying: true,
    grainCrew: 'mill',
    convoy: { phase: 'waiting' },
    millGuard: { x: -216.1, z: 28, action: 'watch' },
  });
  const frame = (dt: number) => {
    advanceCase(route, position, dt);
    draw(payroll, dt, true, undefined, false, false, false, route.split);
  };
  frame(1);
  const roll = scene.getObjectByName('WarehouseDispatch')!;
  const arm = scene.getObjectByName('MerchantStopArm')!;
  const hand = () => arm.localToWorld(new Vector3(0, -0.319, 0.084));
  const height = () => roll.getWorldPosition(new Vector3()).y;
  const rest = height();
  const merchant = scene.getObjectByName('MerchantWarehouseContact')!;
  const post = merchant.position.clone();
  const facing = merchant.rotation.y;
  dispatchCase(route, 'trees', false);
  expect(route.split?.phase).toBe('loading');
  for (let i = 0; i < 54; i++) frame(1 / 60);
  expect(hand().distanceTo(roll.localToWorld(new Vector3(-0.13, 0, 0)))).toBeLessThan(0.01);
  const held = hand();
  frame(0);
  expect(hand()).toEqual(held);
  const restored = structuredClone(payroll);
  draw(restored, 0, true, undefined, false, false, false, structuredClone(route.split));
  expect(hand().distanceTo(roll.localToWorld(new Vector3(-0.13, 0, 0)))).toBeLessThan(0.01);
  recallCase(route);
  frame(0.6);
  expect(height()).toBeCloseTo(rest, 2);
  dispatchCase(route, 'road', false);
  for (let i = 0; i < 127; i++) frame(1 / 60);
  expect(height()).toBeGreaterThan(rest + 0.7);
  expect(hand().x - post.x).toBeGreaterThan(0.45);
  expect(merchant.rotation.y).toBeCloseTo(Math.PI / 2, 0);
  for (let i = 0; i < 100; i++) frame(1 / 60);
  expect(height()).toBeCloseTo(rest, 2);
  expect(merchant.position).toEqual(post);
  expect(merchant.rotation.y).toBeCloseTo(facing, 2);
});

test('payroll retains world-space grips and transfers the loose purse, guard payment, and case', () => {
  const scene = new Scene(),
    position = new Vector3(-254, 0, 0),
    solids = new Solids({ heightAt: () => 0 });
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0, solids },
  } as unknown as FrontierContext);
  const s = newPayroll();
  const frame = (key?: string) => {
    solids.civilians.length = 0;
    stepPayroll(s, position, 1 / 60, key);
    draw(s, 1 / 60);
    scene.updateMatrixWorld();
  };
  const get = (name: string) => scene.getObjectByName(name)!;
  frame();
  expect(get('WagonPurse0').visible).toBe(true);
  expect(get('SignedOrders').visible).toBe(true);
  expect(solids.civilians).toContain(get('Tomas').position);
  expect(get('PayWagon').position.x).toBe(s.wagon.x);
  frame('KeyE');
  expect(get('WagonPurse0').visible).toBe(false);
  expect(get('WagonPurse1').visible).toBe(true);
  expect(get('WagonPurse2').visible).toBe(true);
  position.set(s.clerk.x, 0, s.clerk.z + 1);
  frame('KeyE');
  expect(get('SignedOrders').visible).toBe(false);
  position.set(s.rook.x, 0, s.rook.z - 1);
  frame('KeyE');
  expect(s.ally).toBe(true);
  for (let i = 0; i < 120; i++) frame();
  const cart = get('PrisonCart'),
    crew = get('PrisonCarrier');
  expect(cart.position.x).toBeGreaterThan(-232);
  const grip = new Vector3();
  for (const side of [-1, 1]) {
    cart.localToWorld(grip.set(side * 0.42, 0.26, 1.16));
    const nearest = Math.min(
      ...crew.children.map((arm) =>
        arm.localToWorld(new Vector3(0, -0.625, 0.084)).distanceTo(grip),
      ),
    );
    expect(nearest).toBeLessThan(0.01);
  }
  scene.traverse((node) =>
    expect(node.matrixWorld.elements.every(Number.isFinite), node.name).toBe(true),
  );
});

test('Rook catches the same purse from the rider and lowers it to his belt', () => {
  const scene = new Scene(),
    position = new Vector3(-254, 0, 0);
  const hand = new Group();
  const body = Object.assign(new Group(), { skeleton: { getBoneByName: () => hand } });
  body.name = 'char1';
  scene.add(body, hand);
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const s = newPayroll();
  draw(s, 0);
  const payment = scene.getObjectByName('RookPayment')!;
  expect(payment.visible).toBe(false);
  stepPayroll(s, position, 0, 'KeyE');
  draw(s, 0.19);
  position.set(s.rook.x, 0, s.rook.z - 1);
  hand.position.copy(position).add(new Vector3(-0.3, 1.95, 0.17));
  stepPayroll(s, position, 0, 'KeyE');
  draw(s, 0);
  expect(payment.visible).toBe(true);
  expect(scene.getObjectByName('LoosePurse')!.visible).toBe(false);
  expect(payment.position.distanceTo(hand.position.clone().setY(1.7))).toBeLessThan(1e-5);
  hand.position.x += 0.28;
  draw(s, 0.14);
  expect(payment.position.distanceTo(hand.position.clone().setY(1.7))).toBeLessThan(1e-5);
  hand.position.x += 3;
  draw(s, 0.07);
  const peak = payment.position.clone();
  expect(draw.syncPurse()).toBe('paying');
  expect(peak.y).toBeLessThan(1.75);
  expect(peak.y).toBeGreaterThan(1.55);
  draw(s, 0);
  expect(payment.position.equals(peak)).toBe(true);
  draw(s, 0.24);
  expect(draw.syncPurse()).toBeUndefined();
  const rook = scene.getObjectByName('Rook')!;
  const neck = payment.position.clone().add(new Vector3(0, 0.25, 0));
  expect(
    Math.min(
      ...rook.children.map((arm) =>
        arm.localToWorld(new Vector3(0, -0.625, 0.084)).distanceTo(neck),
      ),
    ),
  ).toBeLessThan(0.001);
  draw(s, 0.6);
  expect(
    payment.position.distanceTo(rook.localToWorld(new Vector3(0.255, 0.78, 0.15))),
  ).toBeLessThan(1e-5);
  draw(newPayroll(), 0);
  expect(payment.visible).toBe(false);
});

test('warehouse entries show their own contact, without a second convoy or a second Marcus', () => {
  const scene = new Scene(),
    position = new Vector3(warehouseApproach.x, 0, warehouseApproach.z);
  const solids = new Solids({ heightAt: () => 0 });
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0, solids },
  } as unknown as FrontierContext);
  const get = (name: string) => scene.getObjectByName(name)!;
  draw(newPayroll(), 0);
  for (const [entry, faction] of [
    ['watch', 'Watch'],
    ['mill', 'Merchant'],
    ['escort', 'Army'],
    ['trade', 'Merchant'],
    ['barricade', 'Watch'],
    ['expose', 'Watch'],
    ['records', 'Watch'],
  ] as const) {
    const s = newPayroll(entry);
    const frame = (dt: number, key?: string) => {
      solids.civilians.length = 0;
      stepPayroll(s, position, dt, key);
      return draw(s, dt);
    };
    position.set(warehouseApproach.x, 0, warehouseApproach.z);
    frame(0);
    for (const name of ['PayWagon', 'Tomas', 'PrisonCart', 'Rook'])
      expect(get(name), name).toBeUndefined();
    for (const name of ['Marcus', 'PrisonGuard', 'MarcusRestraint'])
      expect(scene.getObjectsByProperty('name', name)).toHaveLength(entry === 'trade' ? 1 : 0);
    const person = get(faction + 'WarehouseContact');
    expect(solids.civilians).toContain(person.position);
    expect(solids.free(position.x, position.z, 0.65, 0)).toBe(true);
    expect(scene.getObjectsByProperty('name', 'WarehouseDispatch')).toHaveLength(1);
    function takeCase() {
      const orders = get('SignedOrders');
      expect(orders.visible).toBe(true);
      expect(
        Math.hypot(orders.position.x - intakeRail.x, orders.position.z - intakeRail.z),
      ).toBeLessThan(0.45);
      position.set(intakeRail.x, 0, intakeRail.z + 0.5);
      frame(0, 'KeyE');
      expect(s.caseOwner).toBe('player');
      const taken = get('RecoveredCase');
      expect(taken.visible).toBe(true);
      expect(taken.position.distanceTo(orders.position)).toBeLessThan(1e-5);
      frame(0.2);
      expect(taken.position.distanceTo(orders.position)).toBeLessThan(0.1);
      frame(0.26);
      expect(taken.position.z).toBeGreaterThan(orders.position.z + 0.2);
      frame(0.76);
      expect(taken.visible).toBe(false);
    }
    if (entry === 'records') {
      takeCase();
      position.set(warehouseApproach.x, 0, warehouseApproach.z);
      frame(0);
    }
    const dispatch = get('WarehouseDispatch'),
      rest = dispatch.getWorldPosition(new Vector3());
    frame(0.35, 'KeyE');
    const raised = dispatch.getWorldPosition(new Vector3());
    expect(raised.distanceTo(rest)).toBeGreaterThan(0.2);
    frame(0);
    expect(dispatch.getWorldPosition(new Vector3()).equals(raised)).toBe(true);
    expect(frame(0.03)).toBe(1);
    expect(frame(0, 'KeyE')).toBe(0);
    expect(frame(0.33)).toBeLessThan(1);
    expect(get('ShippingDocket').visible).toBe(true);
    expect(frame(0.02)).toBeLessThan(1);
    expect(get('ShippingDocket').visible).toBe(true);
    expect(get('ShippingDocket').position.y).toBeGreaterThan(get('WeaponsLid').position.y);
    expect(frame(0.57)).toBeLessThan(1);
    expect(frame(0.03)).toBe(1);
    expect(get('ShippingDocket').visible).toBe(true);
    expect(get('ShippingDocket').parent).toBe(get('WeaponsCrate'));
    expect(get('ShippingDocket').position.y).toBeLessThan(get('WeaponsLid').position.y);
    if (entry === 'records') {
      expect(get('SignedOrders').visible).toBe(false);
      expect(get('RecoveredCase').visible).toBe(false);
      continue;
    }
    if (entry === 'expose') {
      expect(get('SignedOrders')).toBeUndefined();
      continue;
    }
    takeCase();
  }
  draw(newPayroll(), 0);
  expect(get('WarehouseDispatch')).toBeUndefined();
  expect(get('SignedOrders').visible).toBe(true);
  expect(get('PrisonCart')).toBeDefined();
});

test('a street trade holds Marcus at the wagon through the handoff and restores his release', () => {
  const scene = new Scene();
  const position = new Vector3(warehouseApproach.x, 0, warehouseApproach.z);
  const solids = new Solids({ heightAt: () => 0 });
  const ctx = {
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0, solids },
  } as unknown as FrontierContext;
  const captive = new Group(), guard = new Group(), cart = new Group();
  captive.position.set(-224.1, 0, 0.35);
  guard.position.set(-225.13, 0, 0);
  cart.position.set(-223, 0.5, 0);
  for (const rig of [captive, guard, cart]) rig.rotation.y = Math.PI / 2;
  streetCustody.set(ctx, { captive, guard, cart });
  const draw = payrollScene(ctx, 'trade');
  const s = newPayroll('trade');
  const frame = (dt: number, input?: string) => {
    solids.civilians.length = 0;
    stepPayroll(s, position, dt, input);
    draw(s, dt);
  };
  frame(0);
  const get = (name: string) => scene.getObjectByName(name)!;
  const marcus = get('Marcus');
  const jailer = get('PrisonGuard');
  const chain = get('MarcusRestraint');
  const key = get('PrisonKey');
  const detained = () => {
    expect(marcus.position.equals(captive.position)).toBe(true);
    expect(jailer.position.equals(guard.position)).toBe(true);
    expect(chain.visible).toBe(true);
    const anchor = cart.localToWorld(new Vector3(0, 0.787, -0.815));
    expect(chain.localToWorld(new Vector3(0, 0, 1)).distanceTo(anchor)).toBeLessThan(0.001);
  };
  detained();
  // A legacy checkpoint may transfer the escort while it is still moving.
  for (const rig of [captive, guard, cart]) rig.position.x += 0.05;
  frame(0.4, 'KeyE');
  detained();
  frame(0, 'KeyQ');
  expect(s.freed).toBe(true);
  for (let i = 1; i <= 200; i++) {
    frame(1 / 60);
    if (i === 30) {
      const tip = key.localToWorld(new Vector3(0, -0.32, 0));
      expect(tip.distanceTo(chain.position)).toBeLessThan(0.05);
    }
  }
  const end = marcus.position.clone();
  expect(end.distanceTo(captive.position)).toBeGreaterThan(2);
  expect(chain.visible).toBe(false);
  solids.civilians.length = 0;
  draw(structuredClone(s), 0);
  expect(marcus.position.equals(end)).toBe(true);
  expect(chain.visible).toBe(false);
  expect(solids.civilians).toContain(marcus.position);
});

test('trade frees the same Marcus only once the guard turns the key at the resealed crate', () => {
  const scene = new Scene();
  const position = new Vector3(warehouseApproach.x, 0, warehouseApproach.z);
  const solids = new Solids({ heightAt: () => 0 });
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0, solids },
  } as unknown as FrontierContext);
  const get = (name: string) => scene.getObjectByName(name)!;
  draw(newPayroll(), 0);
  const marcus = get('Marcus'),
    guard = get('PrisonGuard'),
    key = get('PrisonKey');
  const cuff = get('MarcusRestraint');
  for (const choice of ['KeyQ', 'KeyE']) {
    const s = newPayroll('trade');
    const frame = (dt: number, input?: string) => {
      solids.civilians.length = 0;
      stepPayroll(s, position, dt, input);
      draw(s, dt);
    };
    frame(0);
    expect(get('Marcus')).toBe(marcus);
    const start = marcus.position.clone();
    const post = guard.position.clone();
    frame(0.4, 'KeyE');
    expect(s.load).toBe('open');
    expect(cuff.visible).toBe(true);
    frame(0, choice);
    const free = choice === 'KeyQ';
    expect(s.freed).toBe(free);
    for (let i = 1; i <= 200; i++) {
      frame(1 / 60);
      expect(solids.free(position.x, position.z, 0.65, 0)).toBe(true);
      expect(marcus.position.distanceTo(guard.position)).toBeGreaterThan(0.78);
      expect(cuff.visible).toBe(!free || i < 54);
      if (free && i === 30) {
        const tip = key.localToWorld(new Vector3(0, -0.32, 0));
        expect(tip.distanceTo(cuff.position)).toBeLessThan(0.05);
        const paused = cuff.position.clone();
        frame(0);
        expect(cuff.position.equals(paused)).toBe(true);
      }
    }
    if (free) {
      expect(guard.position.distanceTo(post)).toBeGreaterThan(0.55);
      expect(marcus.position.distanceTo(start)).toBeGreaterThan(2);
      expect(marcus.position.distanceTo(get('MerchantWarehouseContact').position)).toBeLessThan(
        1.3,
      );
    } else {
      expect(guard.position.equals(post)).toBe(true);
      expect(marcus.position.equals(start)).toBe(true);
    }
  }
  draw(newPayroll(), 0);
  expect(get('Marcus')).toBe(marcus);
  expect(cuff.parent).toBe(get('Convoy'));
});

test('the witness route offers one physical service case until the crate opens, without requiring it', () => {
  const scene = new Scene();
  const position = new Vector3(intakeRail.x, 0, intakeRail.z + 1);
  const solids = new Solids({ heightAt: () => 0 });
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0, solids },
  } as unknown as FrontierContext);
  const evidence = newEvidence();
  discoverEvidence(evidence, 'kitchen', serviceNumber);
  for (const detour of [true, false]) {
    const s = newPayroll('expose', 4, evidence);
    const frame = (dt: number, key?: string) => {
      solids.civilians.length = 0;
      stepPayroll(s, position, dt, key);
      draw(s, dt);
    };
    position.set(intakeRail.x, 0, intakeRail.z + 1);
    frame(0);
    const clerk = scene.getObjectByName('PayClerk')!;
    const orders = scene.getObjectByName('SignedOrders')!;
    const transfer = scene.getObjectByName('RecoveredCase')!;
    expect(solids.civilians).toContain(clerk.position);
    expect(orders.visible).toBe(true);
    expect(transfer.visible).toBe(false);
    const offered = orders.position.clone();
    expect(Math.hypot(offered.x - intakeRail.x, offered.z - intakeRail.z)).toBeLessThan(0.45);
    if (detour) {
      frame(0, 'KeyE');
      expect(orders.visible).toBe(false);
      expect(transfer.visible).toBe(true);
      expect(transfer.position.distanceTo(offered)).toBeLessThan(1e-5);
      frame(0.2);
      expect(transfer.position.distanceTo(offered)).toBeLessThan(0.1);
      frame(0.26);
      expect(transfer.position.z).toBeGreaterThan(offered.z + 0.2);
      frame(0.76);
      expect(transfer.visible).toBe(false);
    }
    position.set(warehouseApproach.x, 0, warehouseApproach.z);
    frame(0, 'KeyE');
    frame(0.45);
    if (!detour) {
      expect(orders.position.y).toBeLessThan(offered.y - 0.15);
      expect(transfer.visible).toBe(false);
    }
    frame(0, 'KeyE');
    expect(payrollOutcome(s)).toBe('verified');
    expect(hasFamilyProof(s.evidence!)).toBe(detour);
    expect(orders.visible).toBe(!detour);
  }
  draw(newPayroll('expose'), 0);
  expect(scene.getObjectByName('PayClerk')).toBeUndefined();
  expect(scene.getObjectByName('SignedOrders')).toBeUndefined();
});

test('on foot after the arrest the line crosses the tailgate and stays in the casting hand', () => {
  const scene = new Scene();
  const state = newPayroll();
  const position = new Vector3(-256.3, 0, 2.05);
  const hand = new Group();
  hand.position.copy(position).add(new Vector3(0.4, 1.14, -0.22));
  hand.scale.setScalar(0.01);
  const body = Object.assign(new Group(), {
    skeleton: { getBoneByName: (name: string) => (name === 'LeftHand' ? hand : undefined) },
  });
  body.name = 'char1';
  scene.add(body, hand);
  const ctx = {
    scene,
    time: 1,
    commander: { position, heading: Math.PI / 2, mounted: false },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext;
  const draw = payrollScene(ctx);
  draw(state, 0);
  stepPayroll(state, position, 0, 'KeyE');
  draw(state, 0.35);
  expect(ctx.handling?.action).toBe('purse-take-left');
  const rim = scene.getObjectByName('PurseLoopOverRim')!;
  const line = scene.getObjectByName('PurseLoop')!;
  const moving = scene.getObjectByName('LoosePurse')!;
  const palm = () => hand.localToWorld(new Vector3(0, 8, 0));
  for (const offset of [0.12, 0, -0.12]) {
    hand.position.z = state.wagon.z + offset;
    draw.syncPurse();
    expect(rim.visible).toBe(true);
    expect(rim.position.x).toBeCloseTo(state.wagon.x - 0.587);
    expect(rim.position.y).toBeCloseTo(1.75);
    expect(line.localToWorld(new Vector3(0, 0, 1)).distanceTo(rim.position)).toBeLessThan(1e-5);
    expect(rim.localToWorld(new Vector3(0, 0, 1)).distanceTo(palm())).toBeLessThan(1e-5);
  }
  draw(state, 0.52);
  expect(moving.localToWorld(new Vector3(0, 0.25, 0)).distanceTo(palm())).toBeLessThan(1e-5);
  expect(rim.visible || line.visible).toBe(false);
});

test.each([-1, 1])('the rider pulls the purse by its loop from wagon side %i', (side) => {
  const scene = new Scene();
  const s = newPayroll();
  const position = new Vector3(s.wagon.x, 0, s.wagon.z + 1.44 * side);
  const solids = new Solids({ heightAt: () => 0 });
  solids.player = position;
  const left = new Group(),
    right = new Group();
  const near = side > 0 ? left : right;
  near.position.copy(position).add(new Vector3(-0.2, 1.63, -0.64 * side));
  near.scale.setScalar(0.01);
  const palm = () => near.localToWorld(new Vector3(0, 8, 0));
  const body = Object.assign(new Group(), {
    skeleton: { getBoneByName: (name: string) => (name === 'LeftHand' ? left : right) },
  });
  body.name = 'char1';
  scene.add(body, left, right);
  const ctx = {
    scene,
    time: 1,
    commander: { position, heading: Math.PI / 2, mounted: true },
    terrain: { heightAt: () => 0, solids },
  } as unknown as FrontierContext;
  const draw = payrollScene(ctx);
  draw(s, 0);
  expect(position.z).toBeCloseTo(s.wagon.z + 1.44 * side);
  expect(solids.free(position.x, position.z, 0.65, 0)).toBe(true);
  const get = (name: string) => scene.getObjectByName(name)!;
  const bag = get('WagonPurse0');
  const from = bag.getWorldPosition(new Vector3());
  const moving = get('LoosePurse');
  const loop = get('PurseLoop'),
    rim = get('PurseLoopOverRim');
  const end = (piece: typeof loop) => piece.localToWorld(new Vector3(0, 0, 1));
  expect(scene.getObjectByName('LooseGold')).toBeUndefined();
  stepPayroll(s, position, 0, 'KeyE');
  draw(s, 0);
  expect(ctx.handling?.action).toBe(side > 0 ? 'purse-take-left' : 'purse-take-right');
  expect(moving.visible && !bag.visible).toBe(true);
  expect(moving.position.distanceTo(from)).toBeLessThan(1e-5);
  expect(loop.visible || rim.visible).toBe(false);
  draw(s, 0.23);
  const cast = rim.visible ? rim : loop;
  expect(cast.visible).toBe(true);
  expect(end(cast).distanceTo(palm())).toBeLessThan(1e-5);
  expect(moving.position.distanceTo(from)).toBeLessThan(1e-5);
  // Check the actual mesh bends below the straight chord while casting.
  const vertices = (cast as Mesh).geometry.getAttribute('position');
  const center = new Vector3();
  for (let i = 0; i < vertices.count; i++)
    center.add(new Vector3().fromBufferAttribute(vertices, i));
  cast.localToWorld(center.divideScalar(vertices.count));
  expect(center.y).toBeLessThan((cast.position.y + palm().y) / 2 - 0.015);
  draw(s, 0.12);
  expect(draw.syncPurse()).toBe('taking');
  expect(moving.position.distanceTo(from)).toBeLessThan(1e-5);
  expect(loop.visible && rim.visible).toBe(true);
  expect(end(loop).distanceTo(rim.position)).toBeLessThan(1e-5);
  expect(end(rim).distanceTo(palm())).toBeLessThan(1e-5);
  const snare = get('PurseSnare');
  expect(snare.visible).toBe(true);
  // The global clock continues through pause. The arm must resume on the same knot.
  const hold = snare.position.clone();
  ctx.time += 4;
  draw(s, 0);
  expect(ctx.time - ctx.handling!.start).toBeCloseTo(0.35);
  expect(snare.position.distanceTo(hold)).toBeLessThan(1e-5);
  let swing = 0;
  for (let i = 0; i < 13; i++) {
    draw(s, 0.035);
    near.position.x += 0.015;
    expect(draw.syncPurse()).toBe('taking');
    const neck = moving.localToWorld(new Vector3(0, 0.25, 0));
    expect(snare.position.distanceTo(neck)).toBeLessThan(1e-5);
    swing = Math.max(swing, Math.hypot(neck.x - moving.position.x, neck.z - moving.position.z));
    expect(loop.visible).toBe(true);
    expect(loop.position.distanceTo(neck)).toBeLessThan(1e-5);
    if (rim.visible) expect(end(loop).distanceTo(rim.position)).toBeLessThan(1e-5);
    expect(end(rim.visible ? rim : loop).distanceTo(palm())).toBeLessThan(1e-5);
  }
  expect(swing).toBeGreaterThan(0.035);
  draw(s, 0.08);
  expect(draw.syncPurse()).toBeUndefined();
  expect(loop.visible || rim.visible).toBe(false);
  near.position.x += 0.3;
  draw.syncPurse();
  expect(moving.position.distanceTo(palm().sub(new Vector3(0, 0.25, 0)))).toBeLessThan(1e-5);
  draw(s, 0.26);
  expect(moving.visible || snare.visible).toBe(false);
  expect(ctx.handling).toBeUndefined();
  const retry = newPayroll();
  draw(retry, 0);
  stepPayroll(retry, position, 0, 'KeyE');
  draw(retry, 0.54);
  expect(snare.visible).toBe(true);
  draw(newPayroll(), 0);
  expect(snare.visible).toBe(false);
  expect(bag.visible && !moving.visible && !loop.visible && !rim.visible).toBe(true);
  expect(ctx.handling).toBeUndefined();
});

test('taking the key frees the wrist tether and slides the latch before lifting the grille', () => {
  const scene = new Scene(),
    position = new Vector3(-233, 0, 0);
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const s = newPayroll();
  draw(s, 0);
  const gate = scene.getObjectByName('PrisonGate')!;
  const latch = scene.getObjectByName('PrisonLatch')!;
  const tether = scene.getObjectByName('MarcusRestraint')!;
  const key = scene.getObjectByName('PrisonKey')!;
  const tip = tether.localToWorld(new Vector3(0, 0, 1));
  expect(tip.distanceTo(latch.getWorldPosition(new Vector3()))).toBeLessThan(1e-5);
  expect(key.visible && tether.visible).toBe(true);
  expect(gate.rotation.x).toBeCloseTo(0);
  const turning = scene.getObjectByName('TurningKey')!;
  stepPayroll(s, position, 0, 'KeyE');
  expect(s.freed).toBe(false);
  for (let i = 0; i < 60 && !s.freed; i++) {
    stepPayroll(s, position, 1 / 60, undefined, true);
    if (!s.freed) draw(s, 1 / 60);
  }
  expect(s.freed).toBe(true);
  const held = gate.worldToLocal(key.getWorldPosition(new Vector3()));
  draw(s, 0);
  expect(turning.position.distanceTo(held)).toBeLessThan(1e-5);
  draw(s, 0.22);
  expect(turning.visible).toBe(true);
  expect(turning.position.distanceTo(new Vector3(0, -0.504, -0.36))).toBeLessThan(1e-5);
  expect(latch.position.x).toBe(0);
  draw(s, 0.17);
  expect(key.visible || tether.visible).toBe(false);
  expect(latch.position.x).toBeGreaterThan(0.15);
  expect(gate.rotation.x).toBeCloseTo(0);
  draw(s, 0.25);
  const mid = gate.rotation.x;
  expect(mid).toBeLessThan(-0.3);
  draw(s, 0);
  expect(gate.rotation.x).toBe(mid);
  draw(s, 0.3);
  expect(turning.visible).toBe(false);
  expect(gate.rotation.x).toBeLessThan(-1.4);
  expect(gate.rotation.x).toBeLessThan(mid);
  expect(draw.handoff()).toBe('grille');
  draw(s, 0.75);
  expect(draw.handoff()).toBeUndefined();
});

test('restoring the saved release keeps the bolt, grille and wrist on the same beat', () => {
  const scene = new Scene();
  const draw = payrollScene({
    scene,
    commander: { position: new Vector3(-233, 0, 0), mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const s = newPayroll();
  draw(s, 0);
  s.freed = true;
  s.unlocking = 4;
  draw(s, 32 / 60);
  const gate = scene.getObjectByName('PrisonGate')!;
  const latch = scene.getObjectByName('PrisonLatch')!;
  const tether = scene.getObjectByName('MarcusRestraint')!;
  const angle = gate.rotation.x;
  expect(angle).toBeLessThan(0);
  draw(structuredClone(s), 0);
  expect(gate.rotation.x).toBeCloseTo(angle);
  expect(latch.position.x).toBeCloseTo(0.22);
  expect(tether.visible).toBe(false);
  draw({ ...s, unlocking: 0 }, 0);
  expect(gate.rotation.x).toBeCloseTo(-1.48);
  expect(scene.getObjectByName('TurningKey')!.visible || tether.visible).toBe(false);
  draw(newPayroll(), 0);
  expect(gate.rotation.x).toBeCloseTo(0);
  expect(tether.visible).toBe(true);
});

test('Marcus reaches from his tether, grips the key and carries it through the lock turn', () => {
  const scene = new Scene();
  const position = new Vector3(-233, 0, 0);
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const s = newPayroll();
  draw(s, 0);
  const wrist = scene.getObjectByName('MarcusRightForearm')!;
  const key = scene.getObjectByName('PrisonKey')!;
  const inserted = scene.getObjectByName('TurningKey')!;
  const grip = () => wrist.localToWorld(new Vector3(0, -0.319, 0.084));
  const target = new Vector3();
  const previous = grip();
  expect(previous.distanceTo(key.getWorldPosition(target))).toBeGreaterThan(0.5);
  let heldFrames = 0;
  for (let i = 0; i < 60 && !s.freed; i++) {
    stepPayroll(s, position, 1 / 60, i ? undefined : 'KeyE', true);
    draw(s, 1 / 60);
    const palm = grip();
    expect(previous.distanceTo(palm)).toBeLessThan(0.06);
    if (key.visible && palm.distanceTo(key.getWorldPosition(target)) < 0.005) heldFrames++;
    previous.copy(palm);
  }
  expect(heldFrames).toBeGreaterThan(2);
  expect(s.freed).toBe(true);
  for (let i = 0; i < 20; i++) {
    expect(grip().distanceTo(inserted.getWorldPosition(target))).toBeLessThan(0.005);
    stepPayroll(s, position, 1 / 60);
    draw(s, 1 / 60);
  }
});

test.each(['Digit1', 'Digit2'])(
  'Tomas takes the physical item before stowing or carrying it (%s)',
  (command) => {
    const scene = new Scene(),
      position = new Vector3(-254, 0, 0);
    const draw = payrollScene({
      scene,
      commander: { position, mounted: true },
      terrain: { heightAt: () => 0 },
    } as unknown as FrontierContext);
    const get = (name: string) => scene.getObjectByName(name)!;
    const s = newPayroll();
    draw(s, 0);
    const purse = command === 'Digit1';
    const start = new Vector3();
    stepPayroll(s, position, 0, command);
    for (let i = 0; i < 360 && !s.tomasGold && s.caseOwner === 'clerk'; i++) {
      get(purse ? 'WagonPurse0' : 'SignedOrders').getWorldPosition(start);
      stepPayroll(s, position, 1 / 60);
      draw(s, 1 / 60);
    }
    expect(s.job).toBe('return');
    const moving = get(purse ? 'LoosePurse' : 'SignedOrders');
    expect(moving.visible).toBe(true);
    expect(moving.position.distanceTo(start)).toBeLessThan(0.08);
    expect(get('TomasPurse').visible).toBe(false);
    draw(s, 0.26);
    const palm = get(purse ? 'TomasLeftForearm' : 'TomasRightForearm').localToWorld(
      new Vector3(0, -0.319, 0.084),
    );
    if (purse) palm.y -= 0.25;
    expect(moving.position.distanceTo(palm)).toBeLessThan(0.01);
    draw(s, 0.25);
    expect(get('TomasPurse').visible).toBe(purse);
    expect(moving.visible).toBe(!purse);
  },
);

test.each([1, 2])(
  'forcing warehouse lot %i opens only that loader’s lid and survives reload',
  (i) => {
    const scene = new Scene();
    const position = new Vector3(yardLots[i].x, 0, warehouseApproach.z);
    const draw = payrollScene({
      scene,
      commander: { position, mounted: true },
      terrain: { heightAt: () => 0 },
    } as unknown as FrontierContext);
    const s = newPayroll('mill');
    draw(s, 0);
    const boxes = scene.getObjectsByProperty('name', 'WarehouseLot');
    const lot = boxes[i - 1];
    const other = boxes[2 - i];
    const lid = lot.getObjectByName('WarehouseLid')!;
    const handle = lot.getObjectByName('WarehouseHandle')!;
    const wrist = scene.getObjectsByProperty('name', 'LoaderForearm')[i - 1];
    const goods = lot.getObjectByName(i === 1 ? 'CanvasRolls' : 'BrassSpools')!;
    const wax = lot.getObjectByName('LotWax')!;
    expect(wax.visible).toBe(true);
    expect(goods.visible).toBe(false);
    stepPayroll(s, position, 0, 'KeyE');
    expect(s.yardAlarm).toBe(true);
    for (let j = 0; j < 25; j++) {
      draw(s, 1 / 60);
      if (j < 7) {
        expect(lid.rotation.x).toBeCloseTo(0);
        expect(wax.visible).toBe(true);
        continue;
      }
      const hand = wrist.localToWorld(new Vector3(0, -0.319, 0.084));
      expect(hand.distanceTo(handle.getWorldPosition(new Vector3()))).toBeLessThan(0.025);
      expect(wax.visible).toBe(false);
      expect(goods.visible).toBe(true);
    }
    expect(other.getObjectByName('WarehouseLid')!.rotation.x).toBeCloseTo(0);
    expect(scene.getObjectByName('WeaponsLid')!.rotation.x).toBeCloseTo(0);
    draw(newPayroll('mill'), 0);
    expect(lid.rotation.x).toBeCloseTo(0);
    draw(structuredClone(s), 0);
    expect(lid.rotation.x).toBeLessThan(-1.5);
    expect(goods.visible).toBe(true);
  },
);

test.each([undefined, 'mill'] as const)(
  'warehouse porter holds the moving lid and steps clear of the hoist (%s)',
  (entry) => {
    const scene = new Scene();
    const position = new Vector3(warehouseApproach.x, 0, warehouseApproach.z);
    const solids = new Solids({ heightAt: () => 0 });
    const draw = payrollScene({
      scene,
      commander: { position, mounted: true },
      terrain: { heightAt: () => 0, solids },
    } as unknown as FrontierContext);
    const s = newPayroll(entry);
    if (!entry) {
      stepPayroll(s, { x: -233, z: 0 }, 8, 'KeyE', true);
      stepPayroll(s, { x: -238, z: 0 }, 0, 'KeyE');
    }
    draw(s, 0);
    const wrist = scene.getObjectByName('PorterForearm')!;
    const handle = scene.getObjectByName('CrateHandle')!;
    const lid = scene.getObjectByName('WeaponsLid')!;
    const worker = scene.getObjectByName('WarehousePorter')!;
    const initialZ = worker.position.z;
    for (const key of ['KeyE', 'KeyQ']) {
      stepPayroll(s, position, 0, key);
      for (let i = 0; i < 30; i++) {
        solids.civilians.length = 0;
        draw(s, 1 / 60);
        const palm = wrist.localToWorld(new Vector3(0, -0.319, 0.084));
        const gap = palm.distanceTo(handle.getWorldPosition(new Vector3()));
        if (key === 'KeyE' && i < 7) {
          if (!i) expect(gap).toBeGreaterThan(0.25);
          expect(lid.rotation.x).toBeCloseTo(0);
        } else expect(gap, key + ' frame ' + i).toBeLessThan(0.025);
        expect(solids.free(position.x, position.z, 0.65, 0)).toBe(true);
      }
    }
    expect(s.load).toBe('passage');
    draw(s, 0.48, true);
    expect(worker.position.z).toBeLessThan(initialZ - 0.5);
    draw(newPayroll(entry), 0);
    expect(worker.position.z).toBe(initialZ);
  },
);

test.each(['KeyE', 'KeyQ'])(
  'the warehouse lid, docket and crest reflect the physical choice %s',
  (action) => {
    const scene = new Scene(),
      position = new Vector3(warehouseApproach.x, 0, warehouseApproach.z),
      solids = new Solids({ heightAt: () => 0 });
    const draw = payrollScene({
      camera: new PerspectiveCamera(),
      scene,
      commander: { position, mounted: true },
      terrain: { heightAt: () => 0, solids },
    } as unknown as FrontierContext);
    const get = (name: string) => scene.getObjectByName(name)!;
    const s = newPayroll();
    stepPayroll(s, { x: -233, z: 0 }, 8, 'KeyE', true);
    expect(s.freed).toBe(true);
    stepPayroll(s, { x: -238, z: 0 }, 0, 'KeyE');
    draw(s, 0);
    expect(solids.free(position.x, position.z, 0.65, 0)).toBe(true);
    expect(solids.free(warehouseLoad.x, warehouseLoad.z, 0.32, 0)).toBe(false);
    const lid = get('WeaponsLid'),
      paper = get('ShippingDocket'),
      ribbon = get('MerchantSeal');
    expect(lid.rotation.x).toBeCloseTo(0);
    expect(paper.visible || ribbon.visible).toBe(false);
    stepPayroll(s, position, 0, 'KeyE');
    expect(draw(s, 0.2)).toBeLessThan(1);
    const angle = lid.rotation.x;
    expect(angle).toBeLessThan(0);
    draw(s, 0);
    expect(lid.rotation.x).toBe(angle);
    expect(draw(s, 0.2)).toBe(1);
    expect(lid.rotation.x).toBeLessThan(-1.5);
    expect(paper.visible).toBe(true);
    const start = paper.position.clone();
    // The paper rests on the packed blades below the lid hinge.
    expect(start.y).toBeLessThan(lid.position.y);
    expect(start.y).toBeGreaterThan(0.76);
    const corner = get('DocketCorner');
    const arm = get('PorterPaperArm');
    const gripError = () =>
      arm
        .localToWorld(new Vector3(0, -0.319, 0.084))
        .distanceTo(corner.getWorldPosition(new Vector3()));
    expect(gripError()).toBeLessThan(0.025);
    stepPayroll(s, position, 0, action);
    const friend = get('Marcus');
    const merchant = get('MerchantWarehouseContact');
    const before = friend.position.clone();
    const post = merchant.position.clone();
    let progress = 0;
    for (let i = 0; i < 10; i++) {
      progress = draw(s, 0.016);
      expect(merchant.position.distanceTo(friend.position)).toBeGreaterThan(0.82);
    }
    const stopArm = get('MerchantStopArm');
    const palm = () => stopArm.localToWorld(new Vector3(0, -0.319, 0.084));
    if (action === 'KeyE') {
      expect(progress).toBeCloseTo(0.16 / 0.93);
      expect(paper.position.y).toBeGreaterThan(start.y + 0.2);
      position.x += 3;
    } else expect(lid.rotation.x).toBeGreaterThan(-1.3);
    const roll = merchant.getObjectByName('WarehouseDispatch')!;
    for (let i = 0; i < 46; i++) {
      expect(merchant.position.distanceTo(friend.position)).toBeGreaterThan(0.82);
      if (action === 'KeyE') {
        expect(paper.visible).toBe(true);
        expect(gripError(), 'frame ' + i).toBeLessThan(0.025);
      }
      // Both routes begin with the same step. Only a broken seal puts
      // the merchant's dispatch across Marcus's path at chest height.
      if (i === 24) {
        expect(friend.position.x).toBeLessThan(before.x - 0.4);
        expect(friend.position.z).toBeCloseTo(before.z);
        if (action === 'KeyE') {
          const stop = palm();
          expect(stop.y).toBeGreaterThan(merchant.position.y + 1.42);
          expect(Math.abs(stop.z - friend.position.z)).toBeGreaterThan(0.27);
          expect(merchant.position.z).toBeCloseTo(friend.position.z);
          const center = roll.getWorldPosition(new Vector3());
          expect(center.x).toBeGreaterThan(merchant.position.x + 0.35);
          expect(center.x).toBeLessThan(friend.position.x - 0.1);
          expect(center.y).toBeGreaterThan(friend.position.y + 1.15);
          const ends = [-0.24, 0.24].map((x) => roll.localToWorld(new Vector3(x, 0, 0)).z);
          expect(Math.min(...ends)).toBeLessThan(friend.position.z);
          expect(Math.max(...ends)).toBeGreaterThan(friend.position.z);
        } else {
          expect(friend.position.z - merchant.position.z).toBeGreaterThan(0.7);
        }
      }
      const phase = draw(s, 1 / 60);
      if (action === 'KeyE') expect(phase, 'early hoist at frame ' + i).toBeLessThan(1);
    }
    if (action === 'KeyE') {
      expect(friend.position.x).toBeGreaterThan(before.x - 0.26);
      expect(friend.getWorldDirection(new Vector3()).x).toBeLessThan(-0.8);
    }
    expect(draw(s, 0.3)).toBe(action === 'KeyE' ? 1 : 0);
    expect(paper.visible).toBe(action === 'KeyE');
    expect(paper.position.distanceTo(start)).toBeLessThan(0.00001);
    expect(ribbon.visible).toBe(action === 'KeyQ');
    expect(lid.rotation.x).toBeCloseTo(action === 'KeyQ' ? 0 : -1.73);
    expect(get('MarcusRestraint').visible).toBe(false);
    if (action === 'KeyE') {
      const raised = palm().y;
      expect(raised).toBeGreaterThan(merchant.position.y + 1.42);
      draw(s, 0);
      expect(palm().y).toBeCloseTo(raised);
    }
    for (let i = 0; i < 240; i++) {
      solids.civilians.length = 0;
      stepPayroll(s, position, 1 / 60);
      draw(s, 1 / 60);
      expect(merchant.position.distanceTo(friend.position)).toBeGreaterThan(0.82);
      expect(friend.position.z).toBeGreaterThan(warehouseApproach.z + 1.25);
      expect(get('MarcusRestraint').visible).toBe(false);
    }
    if (action === 'KeyE') {
      expect(palm().y).toBeLessThan(merchant.position.y + 1.1);
      // Turn back down the lane, clear of the walkers on its outer edge.
      expect(friend.position.x).toBeGreaterThan(before.x + 1.5);
      expect(friend.getWorldDirection(new Vector3()).x).toBeGreaterThan(0.9);
      // Draw back into the recess so the mare can turn without clipping either man.
      expect(friend.position.z).toBeCloseTo(warehouseLoad.z + 5.67, 2);
      expect(
        Math.hypot(friend.position.x - witnessPost.x, friend.position.z - witnessPost.z),
      ).toBeGreaterThan(1);
      expect(friend.position.x).toBeGreaterThan(merchant.position.x);
      Object.assign(s.tomas, witnessPost);
      s.covered = s.readCase = true;
      s.caseOwner = 'tomas';
      s.captured = false;
      const dispatchY = () => roll.getWorldPosition(new Vector3()).y - merchant.position.y;
      const beforeVouch = merchant.position.clone();
      for (let i = 0; i < 60; i++) draw(s, 1 / 60, true, 'tomas');
      const acknowledged = dispatchY();
      expect(draw.handoff()).toBe('dispatch');
      expect(acknowledged).toBeGreaterThan(1.6);
      draw(s, 0, true, 'tomas');
      expect(dispatchY()).toBeCloseTo(acknowledged, 4);
      for (let i = 0; i < 120; i++) draw(s, 1 / 60, true, 'tomas');
      expect(draw.handoff()).toBeUndefined();
      expect(beforeVouch.x - merchant.position.x).toBeGreaterThan(0.97);
      expect(dispatchY()).toBeLessThan(1.2);
      // While the rider signals, Tomas turns to the merchant across the cart.
      // The register and dispatch must still be up when the rider looks back.
      const held = structuredClone(s);
      draw(held, 0, true);
      const witness = get('Tomas');
      const answer = get('MerchantWarehouseContact');
      for (let i = 0; i < 114; i++) {
        const last = witness.rotation.y;
        draw(held, 1 / 60, true, 'tomas', false, false, i < 82);
        expect(Math.abs(witness.rotation.y - last)).toBeLessThanOrEqual(0.084);
      }
      const facing = new Vector3().subVectors(answer.position, witness.position);
      facing.y = 0;
      expect(witness.getWorldDirection(new Vector3()).dot(facing.normalize())).toBeGreaterThan(
        0.99,
      );
      expect(draw.handoff()).toBe('dispatch');
      expect(dispatchY()).toBeGreaterThan(1.6);
      // Keeping the view raised cannot lock the response or reopen a spent order.
      for (let i = 0; i < 180; i++) draw(held, 1 / 60, true, 'tomas', false, false, true);
      expect(draw.handoff()).toBeUndefined();
      expect(dispatchY()).toBeLessThan(1.2);
      const restored = structuredClone(s);
      expect(draw(restored, 0, true, 'tomas')).toBe(1);
      expect(draw.handoff()).toBeUndefined();
      expect(paper.visible).toBe(false);
      expect(dispatchY()).toBeLessThan(1.2);
    } else {
      expect(merchant.position.z).toBeLessThan(post.z - 0.4);
      expect(merchant.position.z - warehouseApproach.z).toBeGreaterThan(1.2);
      expect(palm().y).toBeLessThan(merchant.position.y + 1.1);
      expect(friend.position.x).toBeLessThan(merchant.position.x - 1.65);
    }
    position.x += 20;
    draw(s, 0);
    expect(get('Marcus')).toBe(friend);
    for (let i = 0; i < 2; i++) {
      solids.civilians.length = 0;
      draw(s, 1 / 60);
      expect(get('Marcus')).toBeUndefined();
      expect(solids.civilians).not.toContain(friend.position);
    }
    draw(newPayroll(), 0);
    expect(get('Marcus')).toBe(friend);
  },
);

test('replay restarts the cast pose without rewinding the street or skipping a frame', () => {
  const scene = new Scene();
  const ctx = {
    scene,
    commander: { position: new Vector3(-254, 0, 0), mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext;
  const draw = payrollScene(ctx);
  const run = newPayroll();
  draw(run, 0);
  const arm = scene.getObjectByName('Tomas')!.getObjectByName('TomasLeftForearm')!;
  const start = arm.getWorldPosition(new Vector3());
  for (let i = 0; i < 120; i++) draw(run, 1);
  expect(arm.getWorldPosition(new Vector3()).distanceTo(start)).toBeGreaterThan(0.0001);
  expect(ctx.payrollTime).toBe(120);

  const replay = newPayroll();
  draw(replay, 0);
  expect(ctx.payrollTime).toBe(120);
  expect(arm.getWorldPosition(new Vector3()).distanceTo(start)).toBeLessThan(1e-6);
  draw(replay, 1 / 60);
  expect(ctx.payrollTime).toBeCloseTo(120 + 1 / 60, 9);
  draw(newPayroll(), 1 / 30);
  expect(ctx.payrollTime).toBeCloseTo(120 + 1 / 60 + 1 / 30, 9);
});

test('WebGPU refreshes every wagon matrix on replay even when draw order changes', () => {
  const scene = new Scene();
  const draw = payrollScene({
    scene,
    commander: { position: new Vector3(-254, 0, 0), mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const run = newPayroll();
  draw(run, 0);
  scene.updateMatrixWorld();
  const wagon = scene.getObjectByName('PayWagon')!;
  const pieces: Mesh[] = [];
  wagon.traverse((node) => {
    if (node instanceof Mesh) pieces.push(node);
  });
  expect(pieces.map((mesh) => mesh.name)).toEqual(
    expect.arrayContaining(['PayChest', 'WagonPurse0']),
  );
  const refreshes = pieces.map((object) => {
    const context = {
      scene,
      object,
      geometry: object.geometry,
      material: object.material,
      lightsNode: { getLights: () => [] },
      bundle: null,
      context: {},
    };
    const sibling = { ...context };
    // Three's public types omit the render-loop method.
    const observer = new NodeMaterialObserver(context as never) as NodeMaterialObserver & {
      needsRefresh(item: typeof context, frame: object): boolean;
    };
    return (renderId: number, first = true) => {
      const frame = { renderer: { getMRT: () => null }, renderId };
      if (!first) observer.needsRefresh(sibling, frame);
      return observer.needsRefresh(context, frame);
    };
  });
  // Both objects must be known to the observer before changing draw order.
  for (const refresh of refreshes) expect(refresh(1, false)).toBe(true);
  const coins = [0, 1, 2].map((i) => wagon.getObjectByName('WagonCoins' + i)!);
  const visibleCoins = () => {
    let count = 0;
    wagon.traverseVisible((node) => {
      if (coins.includes(node)) count++;
    });
    return count;
  };
  expect(visibleCoins()).toBe(3);
  run.purses = 0;
  run.wagon.x = -238;
  draw(run, 0);
  scene.updateMatrixWorld();
  expect(visibleCoins()).toBe(0);
  for (const refresh of refreshes) expect(refresh(2)).toBe(true);
  draw(newPayroll(), 0);
  scene.updateMatrixWorld();
  expect(wagon.position.x).toBe(-254);
  expect(visibleCoins()).toBe(3);
  for (const refresh of refreshes) expect(refresh(3, false)).toBe(true);
});

test('Rook clears the escape lane and the guard retreats as Marcus slips his bonds', () => {
  const scene = new Scene();
  const position = new Vector3(-233, 0, 0);
  const jailer = new Group();
  jailer.position.y = 1.48;
  const cast = vi.spyOn(faces, 'streetFaces').mockReturnValueOnce({ jailer });
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  cast.mockRestore();
  const s = newPayroll();
  s.ally = s.counted = s.inspecting = true;
  s.favor = 'prison';
  s.rook = { x: s.prison.x - 2.1, z: s.prison.z + 0.12 };
  s.countLeft = 8;
  draw(s, 0);
  const rook = scene.getObjectByName('Rook')!;
  const guard = scene.getObjectByName('PrisonGuard')!;
  const shoulders = guard.getObjectByName('PrisonGuardShoulders')!;
  const helmet = guard.getObjectByName('StreetHeadwear')!;
  const marcus = scene.getObjectByName('Marcus')!;
  const wrist = marcus.getObjectByName('MarcusRightForearm')!;
  const key = scene.getObjectByName('PrisonKey')!;
  const turning = scene.getObjectByName('TurningKey')!;
  const tether = scene.getObjectByName('MarcusRestraint')!;
  const bound = wrist.rotation.x;
  const post = guard.position.clone();
  stepPayroll(s, position, 0, 'KeyE');
  expect(s.freed).toBe(true);
  let nearest = Infinity;
  for (let i = 0; i < 90; i++) {
    stepPayroll(s, position, 1 / 60);
    draw(s, 1 / 60);
    nearest = Math.min(nearest, rook.position.distanceTo(marcus.position));
    if (i < 23) {
      const grip = key.getWorldPosition(new Vector3());
      const position = turning.getWorldPosition(new Vector3());
      expect(grip.distanceTo(position)).toBeLessThan(0.03);
      if (i >= 9) {
        expect(turning.position.distanceTo(new Vector3(0, -0.504, -0.36))).toBeLessThan(1e-5);
        expect(shoulders.rotation.z).toBeGreaterThan(0.05);
        expect(helmet.getWorldDirection(new Vector3()).z).toBeGreaterThan(0.9);
      }
      draw(s, 0);
      expect(turning.getWorldPosition(new Vector3()).distanceTo(position)).toBeLessThan(1e-5);
    }
    if (i < 20) {
      expect(tether.visible).toBe(true);
      expect(wrist.rotation.x).toBeCloseTo(bound);
    }
    if (i === 25) {
      expect(tether.visible).toBe(false);
      const arm = wrist.rotation.x;
      expect(arm).toBeGreaterThan(bound);
      expect(arm).toBeLessThan(-0.5);
      draw(s, 0);
      expect(wrist.rotation.x).toBe(arm);
    }
  }
  expect(nearest).toBeGreaterThan(0.76);
  expect(guard.position.distanceTo(post)).toBeGreaterThan(0.45);
  expect(marcus.position.x).toBeLessThan(rook.position.x);
  const restart = newPayroll();
  draw(restart, 0);
  expect(rook.position.z).toBe(restart.rook.z);
  expect(guard.position.equals(post)).toBe(true);
  expect(shoulders.rotation.z).toBe(0);
  expect(wrist.rotation.x).toBe(bound);
});

test('the helmet turns back toward Marcus only while the moving guard watches the rear', () => {
  const scene = new Scene();
  const position = new Vector3(-238, 0, 0);
  const jailer = new Group();
  jailer.position.y = 1.48;
  const cast = vi.spyOn(faces, 'streetFaces').mockReturnValueOnce({ jailer });
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  cast.mockRestore();
  const s = newPayroll();
  draw(s, 0);
  const guard = scene.getObjectByName('PrisonGuard')!;
  const helmet = guard.getObjectByName('StreetHeadwear')!;
  const key = guard.getObjectByName('PrisonKey')!;
  const facing = () => helmet.getWorldDirection(new Vector3()).x;
  const road = facing();
  expect(road).toBeGreaterThan(0.95);
  let rear = 1;
  for (let frame = 0; frame < 250; frame++) {
    stepPayroll(s, position, 1 / 60);
    draw(s, 1 / 60);
    const x = facing();
    if (x < -0.7) expect(helmet.getWorldDirection(new Vector3()).z).toBeGreaterThan(0.5);
    expect(key.getWorldPosition(new Vector3()).x).toBeLessThan(s.prison.x - 1);
    expect(guard.rotation.y).toBeCloseTo(Math.PI / 2);
    expect(guard.position.x).toBeCloseTo(s.prison.x - 0.97);
    expect(guard.position.z).toBeCloseTo(s.prison.z - 0.63);
    if (jailerWatching(s)) expect(x).toBeLessThan(0.1);
    else expect(x).toBeGreaterThan(-0.1);
    if (x < rear) {
      rear = x;
      const grip = key.getWorldPosition(new Vector3());
      draw(s, 0);
      expect(facing()).toBe(x);
      expect(key.getWorldPosition(new Vector3()).distanceTo(grip)).toBeLessThan(1e-6);
    }
  }
  expect(rear).toBeLessThan(-0.7);
  expect(facing()).toBeGreaterThan(0.95);
  stepPayroll(s, position, 3);
  draw(s, 3);
  expect(facing()).toBeLessThan(-0.7);
  s.inspecting = true;
  draw(s, 1 / 60);
  expect(facing()).toBeLessThan(-0.6);
  draw(s, 0.3);
  expect(facing()).toBeGreaterThan(0.95);
  draw(newPayroll(), 0);
  expect(facing()).toBeCloseTo(road, 6);
});

test('the moving convoy steps through the sole and bends only the free elbow, then resets on replay', () => {
  const scene = new Scene();
  const position = new Vector3(-238, 0, 0);
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const state = newPayroll();
  draw(state, 0);
  const guard = scene.getObjectByName('PrisonGuard')!;
  const arms = guard
    .getObjectByName('PrisonGuardShoulders')!
    .children.filter((m): m is Mesh => m instanceof Mesh && !!m.morphTargetInfluences);
  expect(arms).toHaveLength(2);
  const keyArm = scene.getObjectByName('PrisonKey')!.parent!;
  const free = arms.find((m) => m !== keyArm)!;
  const boot = guard.getObjectByName('RightBoot')!;
  const shin = boot.parent!;
  const thigh = shin.parent!;
  const initial = boot.getWorldPosition(new Vector3());
  const previous = new Vector3();
  const foot = new Vector3();
  let lowest = 1,
    highest = 0,
    bend = 0,
    roll = 0,
    heel = 0,
    drift = 0,
    planted = false,
    contacts = 0;
  for (let frame = 0; frame < 250; frame++) {
    stepPayroll(state, position, 1 / 60);
    draw(state, 1 / 60);
    const flex = free.morphTargetInfluences![0];
    expect((keyArm as Mesh).morphTargetInfluences![0]).toBe(0);
    highest = Math.max(highest, flex);
    lowest = Math.min(lowest, flex);
    bend = Math.max(bend, shin.rotation.x);
    const pitch = boot.rotation.x + shin.rotation.x + thigh.rotation.x;
    roll = Math.max(roll, pitch);
    heel = Math.min(heel, pitch);
    boot.getWorldPosition(foot);
    const flat = frame > 18 && Math.abs(pitch) < 1e-6 && foot.y < 0.08001;
    if (flat && planted) {
      contacts++;
      drift = Math.max(drift, previous.distanceTo(foot));
    }
    previous.copy(foot);
    planted = flat;
  }
  expect(contacts).toBeGreaterThan(20);
  expect(drift).toBeLessThan(0.001);
  expect(highest - lowest).toBeGreaterThan(0.65);
  expect(bend).toBeGreaterThan(1);
  expect(roll).toBeGreaterThan(0.34);
  expect(heel).toBeLessThan(-0.19);
  draw(newPayroll(), 0);
  expect(boot.getWorldPosition(foot).distanceTo(initial)).toBeLessThan(1e-6);
});

test.each([-1, 1])('the 417 case stays secured from intake rail to palm on side %i', (side) => {
  const scene = new Scene();
  const position = new Vector3(intakeRail.x, 0, intakeRail.z + 2.1);
  const left = new Group(),
    right = new Group();
  const near = side > 0 ? left : right;
  near.position.copy(position).add(new Vector3(0, 1.8, -0.65));
  near.scale.setScalar(0.01);
  const body = Object.assign(new Group(), {
    skeleton: { getBoneByName: (name: string) => (name === 'LeftHand' ? left : right) },
  });
  body.name = 'char1';
  scene.add(body, left, right);
  const ctx = {
    scene,
    time: 1,
    commander: { position, heading: (side * Math.PI) / 2, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext;
  const draw = payrollScene(ctx);
  const evidence = newEvidence();
  discoverEvidence(evidence, 'kitchen', serviceNumber);
  const s = newPayroll(undefined, 4, evidence);
  const behind = { x: s.prison.x - 1, z: 0 };
  stepPayroll(s, behind, 0, 'KeyE');
  stepPayroll(s, behind, 8, undefined, true);
  stepPayroll(s, { x: -238, z: 0 }, 0, 'KeyE');
  stepPayroll(s, warehouseApproach, 24, 'KeyE');
  stepPayroll(s, warehouseApproach, 0, 'KeyE');
  draw(s, 0);
  const original = scene.getObjectByName('SignedOrders')!;
  const lifted = scene.getObjectByName('RecoveredCase')!;
  const strap = scene.getObjectByName('CaseCord')!;
  stepPayroll(s, position, 0, 'KeyE');
  expect(payrollOutcome(s)).toBe('verified');
  expect(hasFamilyProof(s.evidence!)).toBe(true);
  draw(s, 0.24);
  expect(ctx.handling?.action).toBe(side > 0 ? 'purse-left' : 'purse-right');
  expect(ctx.handling?.receiver?.distanceTo(original.position)).toBeLessThan(1e-5);
  expect(lifted.position.distanceTo(original.position)).toBeLessThan(1e-5);
  expect(original.visible).toBe(false);
  const palm = () => near.localToWorld(new Vector3(0, 8, 0));
  draw(s, 0.17);
  near.position.x += 0.12;
  draw.syncPurse();
  expect(strap.visible).toBe(true);
  expect(strap.position.distanceTo(palm())).toBeLessThan(1e-5);
  expect(strap.localToWorld(new Vector3(0, 0, 1)).distanceTo(lifted.position)).toBeLessThan(1e-5);
  const paused = lifted.position.clone();
  ctx.time += 9;
  draw(s, 0);
  expect(lifted.position.equals(paused)).toBe(true);
  expect(ctx.time - ctx.handling!.start).toBeCloseTo(0.41);
  draw(s, 0.33);
  near.position.y += 0.08;
  draw.syncPurse();
  expect(ctx.handling).toBeUndefined();
  expect(strap.visible).toBe(false);
  expect(lifted.visible).toBe(true);
  expect(lifted.position.distanceTo(palm())).toBeLessThan(1e-5);
  draw(newPayroll(), 0);
  expect(lifted.visible).toBe(false);
  expect(strap.visible).toBe(false);
  expect(original.visible).toBe(true);
});

test('arrival at the Hollow retires both street bodies and their colliders until replay', () => {
  const scene = new Scene();
  const solids = new Solids({ heightAt: () => 0 });
  const draw = payrollScene({
    scene,
    commander: { position: new Vector3(-240, 0, 1), mounted: true },
    terrain: { heightAt: () => 0, solids },
  } as unknown as FrontierContext);
  for (const arrived of [false, true, false]) {
    solids.civilians.length = 0;
    draw(newPayroll(), 1 / 60, false, undefined, arrived);
    for (const name of ['Marcus', 'Tomas']) {
      const actor = scene.getObjectByName(name)!;
      expect(actor.visible).toBe(!arrived);
      expect(solids.civilians.includes(actor.position)).toBe(!arrived);
    }
  }
});

test.each(['expose', 'escort', 'watch'] as const)(
  'the physical ledger remains available when %s takes over the warehouse',
  (entry) => {
    const scene = new Scene();
    const position = new Vector3(-228.09, 0, -3.5);
    const draw = payrollScene({
      scene,
      commander: { position, mounted: false, heading: 0 },
      terrain: { heightAt: () => 0, solids: new Solids({ heightAt: () => 0 }) },
    } as unknown as FrontierContext);
    const evidence = newEvidence();
    discoverEvidence(evidence, 'kitchen', serviceNumber);
    const s = newPayroll(entry, 4, evidence);
    s.informed = true;
    draw(s, 1 / 60);
    const paper = scene.getObjectByName('TomasSlip')!;
    for (let node = paper; node !== scene; node = node.parent!) expect(node.visible).toBe(true);
    stepPayroll(s, position, 0, 'KeyG');
    draw(s, 1 / 60);
    expect(s.evidence?.origin).toBe('slip');
  },
);
test('the jailer aims through the lock on an immediate order and keeps his grip on reload', () => {
  const scene = new Scene();
  const position = new Vector3(-233, 0, 0);
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const s = newPayroll();
  s.ally = s.counted = s.inspecting = true;
  s.favor = 'prison';
  s.countLeft = 8;
  draw(s, 0);
  stepPayroll(s, position, 0, 'KeyE');
  expect(s.freed).toBe(true);
  const gate = scene.getObjectByName('PrisonGate')!;
  const hand = scene.getObjectByName('PrisonKey')!;
  const key = scene.getObjectByName('TurningKey')!;
  // Test the shaft at the outer face of the lock before it seats.
  let entered = false;
  for (let i = 0; i < 12; i++) {
    stepPayroll(s, position, 1 / 60);
    draw(s, 1 / 60);
    const tip = gate.worldToLocal(key.localToWorld(new Vector3(0, -0.354, 0)));
    if (tip.z < -0.102) continue;
    entered = true;
    const atLock = key.position
      .clone()
      .lerp(tip, (-0.102 - key.position.z) / (tip.z - key.position.z));
    expect(Math.hypot(atLock.x, atLock.y + 0.504)).toBeLessThan(0.03);
  }
  expect(entered).toBe(true);
  draw(structuredClone(s), 0);
  expect(key.visible).toBe(true);
  const seat = key.getWorldPosition(new Vector3());
  expect(hand.getWorldPosition(new Vector3()).distanceTo(seat)).toBeLessThan(0.03);
});

test('waves only obstructed wagons through before the lane reopens, then resumes walking', () => {
  function direct(across: number, travel = 1.42) {
    const scene = new Scene();
    const position = new Vector3(-256.3, 0, 2.05);
    const draw = payrollScene({
      scene,
      commander: { position, mounted: false },
      terrain: { heightAt: () => 0 },
    } as unknown as FrontierContext);
    const s = newPayroll(undefined, 4, undefined, true, undefined, { travel, across, yaw: 0 });
    draw(s, 0);
    const guard = scene.getObjectByName('PayEscort')!;
    const arm = scene.getObjectByName('PayEscortSignal') as Mesh;
    const point = new Vector3();
    let yaw = guard.rotation.y,
      turn = 0,
      peak = 0,
      forward = 0,
      low = 0;
    for (let f = 1; f <= 180; f++) {
      stepPayroll(s, position, 1 / 60, f === 1 ? 'KeyE' : undefined);
      draw(s, 1 / 60);
      turn = Math.max(turn, Math.abs(guard.rotation.y - yaw));
      yaw = guard.rotation.y;
      if (f % 3 !== 0) continue;
      arm.updateWorldMatrix(true, false);
      const blocked = s.trappedPay || s.trappedPrison;
      let highest = 0;
      for (let i = 0; i < arm.geometry.attributes.position.count; i += 3) {
        arm.getVertexPosition(i, point).applyMatrix4(arm.matrixWorld);
        highest = Math.max(highest, point.y);
        if (blocked && point.y > 1.12 && peak > 1.55)
          forward = Math.max(forward, point.x - s.escort.x);
      }
      if (blocked && highest > 1.55 && peak < 1.55) {
        const pose = arm.rotation.clone();
        draw(s, 0);
        expect(arm.rotation.x).toBeCloseTo(pose.x, 4);
        expect(arm.rotation.z).toBeCloseTo(pose.z, 4);
      }
      if (blocked) peak = Math.max(peak, highest);
      else low = Math.max(low, highest);
    }
    return { peak, forward, low, turn };
  }
  for (const across of [0.88, 0.15, 1.9]) {
    const wave = direct(across);
    expect(wave.turn).toBeLessThanOrEqual(6 / 60 + 1e-6);
    expect(wave.peak).toBeGreaterThan(1.55);
    expect(wave.forward).toBeGreaterThan(0.35);
    expect(wave.low).toBeGreaterThan(1.12);
    expect(wave.low).toBeLessThan(1.55);
  }
  const clear = direct(0, 0);
  expect(clear.peak).toBe(0);
  expect(clear.low).toBeLessThan(1.55);
});

test('the porter wraps four fingers over the docket, supports it with his thumb and eases his hand off', () => {
  const scene = new Scene(),
    position = new Vector3(warehouseApproach.x, 0, warehouseApproach.z);
  const draw = payrollScene({
    scene,
    camera: new PerspectiveCamera(),
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const s = newPayroll();
  stepPayroll(s, { x: -233, z: 0 }, 8, 'KeyE', true);
  stepPayroll(s, { x: -238, z: 0 }, 0, 'KeyE');
  draw(s, 0);
  const arm = scene.getObjectByName('PorterPaperArm') as Mesh;
  const paper = scene.getObjectByName('ShippingDocket')!;
  const rest = arm.geometry.attributes.position.clone();
  const palm = () => arm.localToWorld(new Vector3(0, -0.319, 0.084));
  stepPayroll(s, position, 0, 'KeyE');
  draw(s, 0.4);
  const resting = paper.position.clone();
  stepPayroll(s, position, 0, 'KeyE');
  const v = new Vector3();
  const map = arm.matrixWorld.clone();
  for (let frame = 0; frame <= 55; frame++) {
    draw(s, frame ? 1 / 60 : 0);
    expect(paper.visible).toBe(true);
    arm.updateWorldMatrix(true, false);
    paper.updateWorldMatrix(true, false);
    map.copy(paper.matrixWorld).invert().multiply(arm.matrixWorld);
    // The elbow should clear the edge while the porter shows the number.
    if (frame >= 21 && frame <= 35) expect(map.elements[12]).toBeLessThan(-0.195);
    let front = Infinity,
      back = Infinity,
      over = 0,
      under = 0;
    const thumb = rest.count - 70;
    for (let j = thumb - 224; j < rest.count; j++) {
      arm.getVertexPosition(j, v).applyMatrix4(map);
      if (v.x < -0.195) continue;
      if (j < thumb) {
        over++;
        front = Math.min(front, v.z);
      } else {
        under++;
        back = Math.min(back, -v.z);
      }
    }
    expect(over).toBeGreaterThan(120);
    expect(under).toBeGreaterThan(18);
    for (const depth of [front, back]) {
      expect(depth).toBeGreaterThan(0.00899);
      expect(depth).toBeLessThan(0.0101);
    }
  }
  const last = palm();
  draw(s, 1 / 60);
  expect(paper.visible).toBe(true);
  expect(paper.position.distanceTo(resting)).toBeLessThan(0.00001);
  expect(last.distanceTo(palm())).toBeLessThan(0.05);
  const pause = palm();
  draw(s, 0);
  expect(pause.distanceTo(palm())).toBeLessThan(0.00001);
  // The same sheet stays in the open chest. Withdraw past the edge
  // before lowering the hand, including during the first release frames.
  for (let frame = 0; frame < 15; frame++) {
    arm.updateWorldMatrix(true, false);
    map.copy(paper.matrixWorld).invert().multiply(arm.matrixWorld);
    let inside = 0;
    for (let j = 0; j < rest.count; j++) {
      arm.getVertexPosition(j, v).applyMatrix4(map);
      if (Math.abs(v.x) < 0.195 && Math.abs(v.y) < 0.245 && Math.abs(v.z) < 0.009) inside++;
    }
    expect(inside).toBe(0);
    draw(s, 1 / 60);
  }
  expect(last.distanceTo(palm())).toBeGreaterThan(0.1);
  expect(arm.geometry.attributes.position.array).toEqual(rest.array);
  const saved = structuredClone(s);
  draw(newPayroll(), 0);
  expect(paper.visible).toBe(false);
  expect(draw(saved, 0)).toBe(1);
  expect(paper.visible).toBe(true);
  expect(paper.position.distanceTo(resting)).toBeLessThan(0.00001);
  expect(arm.geometry.attributes.position.array).toEqual(rest.array);
  const chest = scene.getObjectByName('WeaponsCrate')!;
  const world = paper.getWorldPosition(v).y;
  chest.position.y += 0.28;
  draw(saved, 0.1, true);
  expect(paper.getWorldPosition(v).y - world).toBeCloseTo(0.28, 5);
  expect(paper.visible).toBe(true);
  draw(saved, 0.3, true);
  expect(paper.visible).toBe(false);
});

test.each(['expose', 'records', 'escort', 'mill', 'trade', undefined] as const)(
  'only transfer the street portrait when custody moves (%s)',
  (entry) => {
    const scene = new Scene();
    const marcus = new Group(),
      porter = new Group();
    const original = new Group();
    const head = new Group();
    marcus.add(head);
    original.add(marcus, porter);
    scene.add(original);
    const cast = vi.spyOn(faces, 'streetFaces').mockReturnValueOnce({ marcus, porter });
    const draw = payrollScene(
      {
        scene,
        commander: { position: new Vector3(-221, 0, 3), mounted: false },
        terrain: { heightAt: () => 0 },
      } as unknown as FrontierContext,
      entry,
    );
    cast.mockRestore();
    draw(newPayroll(entry), 0);
    if (!entry || entry === 'trade') {
      expect(marcus.parent).not.toBe(original);
      expect(scene.getObjectByName('Marcus')?.getObjectById(head.id)).toBe(head);
    } else {
      expect(marcus.parent).toBe(original);
      expect(original.getObjectById(head.id)).toBe(head);
    }
    if (entry) expect(porter.parent).toBe(original);
  },
);
