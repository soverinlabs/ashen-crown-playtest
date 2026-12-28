import { canScreen, prisonGate } from '../src/sim/convoy';
import { district, intakeRoad } from '../src/sim/intake-road';
import { intakeCase, newPayroll, stepPayroll, payrollYard, startBooking } from '../src/sim/payroll';
import { payrollScene } from '../src/frontier/world/payroll';
import { streetKey } from '../src/frontier/flow/streetKey';
import type { Hero } from '../src/frontier/ride';
import { expect, test, vi } from 'vitest';
import { PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import { gateHalf, guardTrail, Solids } from '../src/frontier/ride/solids';
import { seizure } from '../src/frontier/world/seizure';
import type { FrontierContext, Terrain } from '../src/frontier/types';
import { shaftGrip } from '../src/frontier/world/handcart';
import { kitchenSolids } from '../src/frontier/world/kitchen';

// Drive the actual meshes and collision registration, including a fresh scene on reload.
function stage(blockedAt?: number, clearedAt?: number, mounted = false) {
  const terrain = { heightAt: () => 0 } as Terrain;
  const grid = (terrain.solids = new Solids(terrain));
  kitchenSolids(grid, 0);
  const scene = new Scene();
  const day = { stage: 'follow', began: 20, blockedAt, clearedAt };
  const sim = { year: { tick: 20, household: { day } }, alpha: 0 };
  const player = new Vector3(-231, 0, 2);
  const ctx = {
    sim,
    scene,
    terrain,
    camera: new PerspectiveCamera(),
    commander: { position: player, mounted },
    renderer: { compileAsync: async () => {} },
  } as unknown as FrontierContext;
  const cast = seizure(ctx);
  const named = (name: string) => scene.getObjectByName(name)!;
  const cart = named('PrisonCart');
  const carrier = named('PrisonCarrier');
  const guards = [named('PrisonEscort0'), named('PrisonEscort1')];
  const marcus = named('Marcus');
  const grain = named('KitchenGrainCart');
  const porter = named('GrainCarrier');
  const gate = named('CrossingBarrier');
  function draw(age: number, live = false) {
    sim.year.tick = 20 + Math.floor(age);
    sim.alpha = age % 1;
    if (!live) grid.civilians.length = 0;
    cast.draw(45);
  }
  return {
    ctx,
    cast,
    sim,
    scene,
    day,
    player,
    draw,
    cart,
    carrier,
    guards,
    marcus,
    grain,
    porter,
    gate,
    grid,
  };
}

test('intake encloses the register but leaves the clerk and wagon approach clear', () => {
  const s = stage();
  s.draw(18);
  const intake = s.scene.getObjectByName('PrisonIntake')!;
  const { x, z } = intake.position;
  for (const [dx, dz] of [[0, 0], [3, 0], [1.5, 1.5], [1.5, -1.5]]) {
    expect(s.grid.free(x + dx, z + dz, 0.3, 0)).toBe(false);
  }
  expect(s.grid.cameraFloor(x + 1.5, z, 1)).toBeGreaterThan(4);
  for (let i = 0; i <= 20; i++) {
    expect(s.grid.nearest(-225 + i * 0.1, -4.45 + i * 0.09, 0.32)).toBeUndefined();
  }
  expect(s.cart.position.x).toBeCloseTo(prisonGate.x);
  expect(s.cart.position.z).toBeCloseTo(0);
  s.cast.retire();
  expect(intake.parent).toBe(s.scene);
  expect(s.grid.free(x, z, 0.3, 0)).toBe(false);
});

test('the speaker follows Marcus’s seated head across the stop and release', () => {
  const s = stage(27, 69);
  for (const age of [10, 49.9, 50.3, 51.4, 53]) {
    s.draw(age);
    const head = s.cast.marcusHead;
    expect(head.x).toBeLessThan(s.cart.position.x - 0.7);
    expect(head.x).toBeCloseTo(s.marcus.position.x - 0.12, 1);
    expect(head.y).toBeCloseTo(s.marcus.position.y + 1.81, 1);
    expect(head.z).toBeCloseTo(s.marcus.position.z, 1);
    // The UI projects in-place. The next getter must restore world coordinates.
    const world = head.clone();
    head.project(new PerspectiveCamera());
    expect(s.cast.marcusHead).toEqual(world);
  }
});

test('the entire escort waits with Marcus on board across reload and clears the crossing without jumping', () => {
  const a = stage(27);
  a.draw(9.99);
  expect(a.cart.position.x).toBeCloseTo(-234.4176, 4);
  a.draw(10);
  const b = stage(27);
  for (const s of [a, b]) {
    s.draw(49.75);
    expect(s.cart.position.x).toBeCloseTo(-234.4);
    expect(s.carrier.position.x).toBeCloseTo(-233.05);
    expect(s.marcus.position.x).toBeCloseTo(-235.08);
    s.guards.forEach((g, i) => expect(g.position.x).toBeCloseTo(-234.4 - guardTrail[i]));
    expect(s.grain.position.x).toBe(-226);
    expect(s.gate.rotation.x).toBe(0);
    expect(s.grid.free(-230, 0, 0.32, 0)).toBe(false);
    s.day.clearedAt = 69;
    s.draw(49.99);
    expect(s.cart.position.x).toBeCloseTo(-234.4);
    s.draw(50.01);
    expect(s.cart.position.x).toBeCloseTo(-234.3824, 4);
    s.draw(51);
    expect(s.grid.free(-230, 0, 0.32, 0)).toBe(true);
    s.draw(75.99);
    expect(s.marcus.visible).toBe(true);
    s.draw(76);
    for (const actor of [s.cart, s.carrier, s.marcus, ...s.guards])
      expect(actor.visible).toBe(true);
    expect(s.cart.position.x).toBeCloseTo(prisonGate.x);
  }
});

test('early release keeps both teams moving through open passage without colliding', () => {
  const s = stage(24, 28);
  let clearance = Infinity;
  let handError = 0;
  const palm = new Vector3();
  const grip = new Vector3();
  const arms = s.porter.children.filter((p) => Math.abs(p.position.y - 1.323) < 0.001);
  expect(arms).toHaveLength(2);
  for (let frame = 480; frame <= 2160; frame++) {
    const t = frame / 60;
    s.draw(t);
    for (const arm of arms) {
      arm.localToWorld(palm.set(0, -0.625, 0.084));
      s.grain.localToWorld(
        grip.set(Math.sign(arm.position.x) * shaftGrip.x, shaftGrip.y, shaftGrip.z),
      );
      handError = Math.max(handError, palm.distanceTo(grip));
    }
    expect(s.grid.nearest(s.porter.position.x, s.porter.position.z, 0.26)).toBeUndefined();
    expect(s.cart.position.x).toBeCloseTo(Math.min(prisonGate.x, -252 + 1.76 * t));
    for (const actor of [s.carrier, s.cart, ...s.guards, s.grain, s.porter]) {
      if (actor.visible && Math.abs(actor.position.x + 230) < 0.4) {
        expect(s.gate.rotation.x).toBeGreaterThan(1.15);
        expect(Math.abs(actor.position.z)).toBeLessThan(gateHalf - 0.7);
      }
    }
    for (const actor of [s.carrier, s.cart, ...s.guards]) {
      for (const other of [s.grain, s.porter]) {
        const a = actor.position,
          b = other.position;
        const margin = (actor === s.cart ? 0.68 : 0.3) + (other === s.grain ? 0.68 : 0.3);
        clearance = Math.min(clearance, Math.hypot(a.x - b.x, a.z - b.z) - margin);
      }
    }
  }
  expect(clearance).toBeGreaterThan(0);
  expect(handError).toBeLessThan(0.01);
  expect(s.grain.position.x).toBeCloseTo(-259);
  expect(s.porter.position.x).toBeCloseTo(-260.35);
});

test.each([false, true])(
  'the westbound carrier guides Veyra clear without teleporting (mounted %s)',
  (mounted) => {
    const s = stage(undefined, undefined, mounted);
    s.grid.player = s.player;
    s.player.set(-244, 0, 0);
    const radius = mounted ? 0.65 : 0.32;
    let largestStep = 0;
    let closest = Infinity;
    for (let f = 21 * 60; f <= 30 * 60; f++) {
      const oldZ = s.player.z;
      s.draw(f / 60);
      largestStep = Math.max(largestStep, Math.abs(s.player.z - oldZ));
      for (const p of s.grid.civilians) {
        closest = Math.min(closest, Math.hypot(p.x - s.player.x, p.z - s.player.z));
      }
    }
    expect(largestStep).toBeLessThan(0.08);
    expect(closest).toBeGreaterThanOrEqual(radius + 0.35);
    expect(s.player.x).toBe(-244);
    expect(s.grid.move(s.player, s.player.z > 0 ? Math.PI : 0, 1, radius, 0)).toBeCloseTo(1);
  },
);

test('the rear escort signals before moving off while the front escort keeps the prisoner in view', () => {
  const s = stage();
  s.draw(0);
  const [front, rear] = s.guards;
  const left = rear.children.find((m) => m.position.y === 1.323 && m.position.x < 0)!;
  const palm = new Vector3();
  left.localToWorld(palm.set(0, -0.625, 0.084));
  expect(palm.x).toBeLessThan(rear.position.x - 0.4);
  expect(palm.z).toBeGreaterThan(rear.position.z + 0.4);
  expect(front.children[0].rotation.y).toBeGreaterThan(0);
  expect(rear.children[0].rotation.y).toBeLessThan(-0.25);
  for (let i = 1; i <= 60; i++) {
    const previous = palm.clone();
    s.draw(i / 60);
    left.localToWorld(palm.set(0, -0.625, 0.084));
    expect(previous.distanceTo(palm)).toBeLessThan(0.09);
  }
  expect(Math.abs(left.rotation.z)).toBeLessThan(0.08);
});

test.each(['share', 'take'])(
  'family rolls reach the lips on %s even when resuming mid-bite',
  (bread) => {
    function setup() {
      const s = stage();
      Object.assign(s.day, {
        stage: 'safe',
        bread,
        resolved: 5,
        servedAt: bread === 'share' ? 20 : 12,
        familyAt: bread === 'share' ? undefined : 20,
      });
      return s;
    }
    const s = setup();
    const start = bread === 'share' ? 1.2 : 0;
    for (const [who, age] of [
      ['Child', 0.79],
      ['Parent', 1.19],
      ['Parent', 2.14],
      ['Child', 2.38],
    ] as const) {
      for (const view of [s, setup()]) {
        view.draw(start + age);
        const roll = view.scene.getObjectByName(who + 'Bread')!;
        const person = view.scene.getObjectByName('Street' + who)!;
        const point = person.worldToLocal(roll.getWorldPosition(new Vector3()));
        expect(roll.visible).toBe(true);

        expect(point.distanceTo(new Vector3(0, 1.54, 0.14))).toBeLessThan(0.13);
      }
    }
    s.draw(start + 3);
    for (const name of ['ChildBread', 'ParentBread'])
      expect(s.scene.getObjectByName(name)!.visible).toBe(false);
  },
);

test.each(['mill', 'watch'])(
  'Home grain goes to %s with the gate and carrier in contact',
  (grainOrder) => {
    const s = stage();
    Object.assign(s.day, { stage: 'safe', arrestSeen: true, resolved: 32 });
    s.draw(12.5);
    expect(s.gate.rotation.x).toBeGreaterThan(1.5);
    s.draw(21.9);
    expect(s.gate.rotation.x).toBe(0);
    Object.assign(s.day, { grainOrder, grainReleasedAt: 42 });
    const arm = s.scene.getObjectByName('GateSignalArm')!;
    const arms = s.porter.children.filter((p) => Math.abs(p.position.y - 1.323) < 0.001);
    const palm = new Vector3();
    const grip = new Vector3();
    let gateError = 0,
      shaftError = 0;
    for (let f = 0; f <= 360; f++) {
      s.draw(22 + f / 60);
      for (const hand of arms) {
        hand.localToWorld(palm.set(0, -0.625, 0.084));
        s.grain.localToWorld(
          grip.set(Math.sign(hand.position.x) * shaftGrip.x, shaftGrip.y, shaftGrip.z),
        );
        shaftError = Math.max(shaftError, palm.distanceTo(grip));
      }
      if (s.gate.rotation.x > 0.01 && s.gate.rotation.x < 1.5) {
        arm.localToWorld(palm.set(0, -0.625, 0.084));
        s.gate.localToWorld(grip.set(0.315, 0, -0.34));
        gateError = Math.max(gateError, palm.distanceTo(grip));
      }
      expect(s.grid.nearest(s.porter.position.x, s.porter.position.z, 0.26)).toBeUndefined();
      expect(s.grid.nearest(s.grain.position.x, s.grain.position.z, 0.68)).toBeUndefined();
      if (f === 165) {
        const reload = stage();
        Object.assign(reload.day, s.day);
        reload.draw(24.75);
        expect(reload.grain.position).toEqual(s.grain.position);
        expect(reload.grain.rotation.y).toEqual(s.grain.rotation.y);
        if (grainOrder === 'mill') {
          expect(s.porter.position.z).toBeLessThan(-2.8);
          expect(s.grain.children[0].rotation.x).toBeCloseTo(-s.grain.children[1].rotation.x);
        }
      }
    }
    expect(gateError).toBeLessThan(0.025);
    expect(shaftError).toBeLessThan(0.01);
    if (grainOrder === 'mill') {
      expect(s.gate.rotation.x).toBe(0);
      expect(s.grid.free(-230, 0, 0.32, 0)).toBe(false);
      expect(s.grain.position.x).toBeCloseTo(-223.7);
      expect(s.porter.position.x).toBeGreaterThan(s.grain.position.x);
    } else {
      expect(s.grain.position.x).toBeLessThan(-232);
      expect(s.gate.rotation.x).toBeGreaterThan(1.5);
    }
  },
);

test('taking the list leaves one working grain cart and no duplicate Marcus or escort', () => {
  const s = stage(27, 34);
  Object.assign(s.day, { stage: 'lead', resolved: 33, leadSource: 'marcus' });
  s.draw(17);
  const start = s.grain.position.clone();
  const convoy = [s.cart, s.marcus, s.gate, s.carrier, ...s.guards, s.grain, s.porter];
  const before = convoy.map((node) => node.position.clone());
  s.cast.retire();
  s.cast.crossing(1 / 60);
  for (const [i, body] of convoy.entries()) {
    expect(s.scene.getObjectsByProperty('name', body.name).length, body.name).toBe(1);
    expect(s.scene.getObjectByName(body.name) === body, body.name).toBe(true);
    expect(body.visible, body.name).toBe(true);
    expect(body.position.distanceTo(before[i]), body.name).toBeLessThan(0.045);
  }
  expect(s.grid.civilians).toContain(s.carrier.position);
  expect(s.cart.position.x).toBeGreaterThan(before[0].x);
  const justStarted = stage();
  Object.assign(justStarted.day, s.day);
  justStarted.cast.retire(s.cast.streetElapsed());
  for (const body of convoy) {
    const restored = justStarted.scene.getObjectByName(body.name)!;
    expect(restored?.position.distanceTo(body.position), body.name).toBeLessThan(0.01);
    expect(restored.rotation.x, body.name).toBeCloseTo(body.rotation.x, 2);
  }
  s.cast.crossing(10);
  expect(s.grain.position.x).toBeLessThan(start.x - 3);
  const reload = stage();
  Object.assign(reload.day, s.day);
  reload.cast.retire(s.cast.streetElapsed());
  expect(reload.grain.position.distanceTo(s.grain.position)).toBeLessThan(0.01);
  expect(reload.porter.position.distanceTo(s.porter.position)).toBeLessThan(0.01);
  for (const r of [s, reload]) {
    r.grid.civilians.length = 0;
    r.cast.crossing(20);
    expect(r.grain.position.x).toBeCloseTo(-259);
    expect(r.scene.getObjectByName('KitchenGrainCart')).toBe(r.grain);
    expect(r.scene.getObjectByName('GrainCarrier')).toBe(r.porter);
    expect(r.grid.civilians).toContain(r.porter.position);
  }
});

test('Helena finishes her own walk after an early list handoff, including a reload', () => {
  const s = stage();
  Object.assign(s.day, { stage: 'lead', resolved: 27, leadSource: 'marcus' });
  s.draw(8.5);
  const mother = s.scene.getObjectByName('Helena')!;
  const before = mother.position.clone();
  s.cast.retire();
  expect(mother.position.distanceTo(before)).toBeLessThan(0.001);
  expect(s.scene.getObjectByName('Helena')).toBe(mother);
  s.cast.crossing(2);
  expect(mother.position.x).toBeGreaterThan(before.x + 2);
  const reload = stage();
  Object.assign(reload.day, s.day);
  reload.cast.retire(s.cast.streetElapsed());
  expect(reload.scene.getObjectByName('Helena')!.position.distanceTo(mother.position)).toBeLessThan(
    0.001,
  );
  for (const r of [s, reload]) {
    r.grid.civilians.length = 0;
    r.cast.crossing(10);
    const at = r.scene.getObjectByName('Helena')!.position;
    expect(at.x).toBeCloseTo(-234);
    expect(at.z).toBeCloseTo(2.8);
    expect(r.grid.civilians).toContain(at);
  }
});

test.each(['mill', 'watch'])(
  'Home %s porter receives the actual sack across handoff and reload',
  (grainOrder) => {
    const s = stage();
    Object.assign(s.day, {
      stage: 'safe',
      arrestSeen: true,
      resolved: 32,
      grainOrder,
      grainReleasedAt: 42,
    });
    const receiver = s.scene.getObjectByName(
      grainOrder === 'mill' ? 'MillPorter' : 'WatchQuartermaster',
    )!;
    const sack = s.scene.getObjectByName('GrainIssue')!;
    const point = new Vector3();
    s.draw(28);
    s.cast.retire();
    expect(s.cast.retained).toBe(true);
    const last = sack.getWorldPosition(new Vector3());
    for (let i = 0; i < 240; i++) {
      s.grid.civilians.length = 0;
      s.cast.crossing(1 / 60);
      sack.getWorldPosition(point);
      expect(last.distanceTo(point)).toBeLessThan(0.065);
      expect(s.grid.nearest(receiver.position.x, receiver.position.z, 0.26)).toBeUndefined();
      expect(receiver.position.distanceTo(s.grain.position)).toBeGreaterThan(0.88);
      expect(receiver.position.distanceTo(s.porter.position)).toBeGreaterThan(0.7);
      last.copy(point);
    }
    expect(receiver.visible).toBe(true);
    expect(point.distanceTo(s.grain.position)).toBeGreaterThan(2.5);
    for (const hand of receiver.children.filter((p) => Math.abs(p.position.y - 1.323) < 0.001)) {
      expect(hand.localToWorld(new Vector3(0, -0.625, 0.084)).distanceTo(point)).toBeLessThan(0.27);
    }
    const reload = stage();
    Object.assign(reload.day, s.day);
    reload.cast.retire(s.cast.streetElapsed());
    reload.cast.crossing(0);
    const restored = reload.scene.getObjectByName('GrainIssue')!;
    expect(restored.getWorldPosition(new Vector3()).distanceTo(point)).toBeLessThan(0.01);
  },
);

test.each([-1, 1])(
  'the escort screens side %i without cutting through the load or the gate',
  (side) => {
    const s = stage();
    Object.assign(s.day, { trailedAt: 25, guardedSide: side });
    const guard = s.guards[0];
    const supply = s.scene.getObjectByName('SupplyWagon')!;
    const prev = guard.position.clone();
    for (let frame = 300; frame <= 1020; frame++) {
      s.draw(frame / 60);
      if (frame > 300) expect(guard.position.distanceTo(prev)).toBeLessThan(0.06);
      prev.copy(guard.position);
      for (const other of [s.cart, supply, s.grain]) {
        const { x, z } = other.position;
        expect(Math.hypot(guard.position.x - x, guard.position.z - z)).toBeGreaterThan(0.98);
      }
      expect(s.grid.nearest(guard.position.x, guard.position.z, 0.32)).toBeUndefined();
      if (frame === 480 || frame === 792) {
        expect(guard.position.z * side).toBeGreaterThan(1);
        expect(guard.position.x).toBeGreaterThan(s.cart.position.x - 1.5);
      }
    }
    expect(guard.position.z).toBeCloseTo(0);
  },
);

test.each([false, true])(
  'an escort plants short of a player on the spotted side, mounted %s',
  (mounted) => {
    const s = stage(undefined, undefined, mounted);
    s.grid.player = s.player;
    const keep = mounted ? 1 : 0.67;
    for (const side of [-1, 1]) {
      Object.assign(s.day, { trailedAt: 25, guardedSide: side });
      for (let frame = 300; frame < 480; frame++) {
        const age = frame / 60;
        s.player.set(-252 + 1.76 * age - guardTrail[0] + 0.36, 0, side * (keep + 0.36));
        s.draw(age);
        const guard = s.guards[0].position;
        expect(Math.hypot(guard.x - s.player.x, guard.z - s.player.z)).toBeGreaterThanOrEqual(
          keep - 1e-6,
        );
        if (age > 7.5) expect(side * guard.z).toBeGreaterThan(0.32);
      }
    }
  },
);

test.each([30, 60, 120])(
  'Marcus stops beside a player waiting at the payroll axle at %i Hz',
  (hz) => {
    const s = stage();
    s.grid.player = s.player;
    Object.assign(s.day, { stage: 'choice' });
    const center = new Vector3(-254, 0, 1.8);
    for (const [x, z] of [
      [-255.09902, 2.310196],
      [-255.11, 2.022],
    ]) {
      const contacts = Array.from({ length: 8 }, () => new Vector3());
      const start = s.player.set(x, 0, z).clone();
      for (let frame = 0; frame <= 2 * hz; frame++) {
        s.grid.civilians.length = 0;
        s.cast.draw(9.5 + frame / hz, true);
        s.grid.wagon(center, contacts, false);
        expect(start.distanceTo(s.player)).toBeLessThan(0.005);
        expect(
          Math.hypot(s.player.x - s.marcus.position.x, s.player.z - s.marcus.position.z),
        ).toBeGreaterThanOrEqual(0.67);
        for (const wheel of contacts)
          expect(s.player.distanceTo(wheel)).toBeGreaterThanOrEqual(0.67);
      }
      expect(s.marcus.position.z).toBeLessThan(3.15);
    }
  },
);

test('the warehouse trade takes only the prisoner and key guard on both start and restore', () => {
  const s = stage(27, 34);
  Object.assign(s.day, { stage: 'lead', resolved: 33, leadSource: 'marcus' });
  s.draw(17);
  s.cast.retire(undefined, true);
  const reload = stage();
  Object.assign(reload.day, s.day);
  reload.cast.retire(s.cast.streetElapsed(), true);
  for (const r of [s, reload]) {
    r.grid.civilians.length = 0;
    r.cast.crossing(1 / 60);
    expect(r.marcus.visible).toBe(false);
    expect(r.guards[0].visible).toBe(false);
    expect(r.grid.civilians).not.toContain(r.guards[0].position);
    expect(r.grid.civilians).toContain(r.guards[1].position);
    for (const body of [r.cart, r.carrier, r.guards[1], r.gate, r.grain])
      expect(body.visible).toBe(true);
  }
});

for (const [x, z] of [
  [-235.36, 1.43],
  [-236.1, 1.23],
  [-236.45, -0.9],
  [-237.25, 0.45],
]) {
  test(
    'reach the escort, recover an interrupted grab and turn the actual cage lock from ' + [x, z],
    () => {
      const s = stage(28);
      const d = Object.assign(s.day, {
        stage: 'lead',
        leadSource: 'marcus',
        turn: { travel: 1.2, across: 0.8, yaw: 0.45 },
        keyTakenAt: undefined as number | undefined,
        unlockedAt: undefined as number | undefined,
      });
      s.player.set(x, 0, z);
      s.grid.player = s.player;
      const ctx = {
        time: 0,
        sim: s.sim,
        commander: { position: s.player, mounted: false, heading: 0 },
      } as unknown as FrontierContext;
      let pressing = true;
      const hero = {
        keys: { down: (key: string) => pressing && key === 'KeyR' },
        resting: () => true,
        face: (yaw: number) => {
          ctx.commander.heading = yaw;
        },
        stepOnFoot: (angle: number, amount: number) =>
          s.grid.move(s.player, angle, amount, 0.32, 0),
      } as unknown as Hero;
      const changes: string[] = [];
      const key = streetKey(
        ctx,
        s.cast,
        () => hero,
        (action) => {
          changes.push(action.split('-')[1]);
          const t = s.sim.year.tick + s.sim.alpha;
          if (action.startsWith('day-key')) d.keyTakenAt = t;
          if (action.startsWith('day-unlock')) d.unlockedAt = t;
          return true;
        },
      );
      function advance(frames: number) {
        for (let i = 0; i < frames; i++) {
          ctx.time += 1 / 60;
          s.draw(12 + ctx.time);
          key.update(true);
        }
      }
      advance(1);
      const target = key.stance(false).clone();
      const refused = vi.spyOn(s.cast, 'refuseGrab');
      if (x > s.cast.keyGuard.position.x) {
        expect(key.watched).toBe(true);
        key.take(false);
        expect(refused).toHaveBeenCalledOnce();
        expect(key.active).toBeUndefined();
        expect(changes).toEqual([]);
      }
      // Walk around the guard on the open side, respecting the wagon and escort.
      function walkTo(tx: number, tz: number) {
        for (let i = 0; i < 180; i++) {
          const dx = tx - s.player.x,
            dz = tz - s.player.z;
          if (Math.hypot(dx, dz) < 0.04) return;
          hero.stepOnFoot(Math.atan2(dx, dz), 0.035);
          advance(1);
        }
        throw Error('Blocked at ' + s.player.toArray());
      }
      if (x > s.cast.keyGuard.position.x) {
        if (z < 0) walkTo(-237.13, -0.82);
        else {
          walkTo(-237.25, 1.25);
          expect(key.watched).toBe(false);
          expect(key.inReach).toBe(false);
          key.take(false);
          expect(key.active).toBeUndefined();
        }
        walkTo(-237.25, 0.45);
      }
      expect(key.inReach).toBe(true);
      key.take(false);
      expect(key.active, 'stance ' + target.toArray()).toBe('snatch-key');
      advance(10);
      if (x < s.cast.keyGuard.position.x) {
        // The guard turns toward a reach that began behind him.
        s.cast.keyGuard.rotation.y += Math.PI;
        ctx.time += 1 / 60;
        key.update(true);
        expect(refused).toHaveBeenCalledOnce();
        advance(1);
      } else {
        pressing = false;
        advance(1);
      }
      expect(key.active).toBeUndefined();
      expect(changes).toEqual([]);
      pressing = true;
      key.take(false);
      advance(260);
      expect(changes, 'grab at ' + s.player.toArray() + ' stance ' + target.toArray()).toEqual([
        'key',
      ]);
      const lock = key.stance(true).clone();
      key.take(true);
      advance(260);
      expect(
        changes.slice(0, 2),
        'unlock at ' + s.player.toArray() + ' stance ' + lock.toArray(),
      ).toEqual(['key', 'unlock']);
    },
  );
}

for (const hz of [30, 60, 120])
  test('street contacts survive repopulation during the escape at ' + hz, () => {
    const s = stage(28);
    const d = Object.assign(s.day, {
      stage: 'lead',
      leadSource: 'marcus',
      turn: { travel: 1.2, across: 0.8, yaw: 0.45 },
      keyTakenAt: 30,
      unlockedAt: 32,
      coveredAt: undefined as number | undefined,
    });
    s.grid.player = s.player;
    s.player.set(-235.75, 0, -0.12);
    s.grid.beginScene();
    s.draw(12, true);
    let gap = 10,
      minGuard = 10;
    for (let f = 1; f < 5 * hz; f++) {
      const a = f / hz;
      s.grid.beginCrowd();
      expect(s.grid.civilians).toContain(s.marcus.position);
      s.grid.beginScene();
      if (a > 0.53 && a < 2.21) s.grid.move(s.player, a < 0.9 ? 1.4 : 0, 2.1 / hz, 0.32, 0);
      s.draw(12 + a, true);
      const { x, z } = s.player;
      if (canScreen(d, 32 + a, x, z)) d.coveredAt = 32 + a;
      gap = Math.min(gap, Math.hypot(x - s.marcus.position.x, z - s.marcus.position.z));
      minGuard = Math.min(
        minGuard,
        Math.hypot(x - s.guards[0].position.x, z - s.guards[0].position.z),
      );
    }
    expect(d.coveredAt).toBeDefined();
    s.grid.beginCrowd();
    expect(s.grid.civilians.filter((p) => p === s.marcus.position)).toHaveLength(1);
    s.grid.beginScene();
    s.grid.beginCrowd();
    expect(s.grid.civilians).not.toContain(s.marcus.position);
    expect(gap).toBeGreaterThan(0.61);
    expect(minGuard).toBeGreaterThan(0.61);
  });


function riverside(entry: 'records' | 'trade') {
  const s = stage();
  Object.assign(s.day, {
    stage: 'lead',
    resolved: 50,
    leadSource: 'guard',
    turn: { travel: 1.2, across: 0.8, yaw: 0.45 },
    street: { free: false, flour: false, cageX: -252 },
  });
  const point = district(-214, -9);
  s.player.set(point.x, 0, point.z);
  s.draw((intakeRoad(Infinity).rolled + 252) / 1.76 + 1);
  const post = s.marcus.position.clone();
  const stop = district(-213.65, -11.9);
  expect(post.x).toBeCloseTo(stop.x);
  expect(post.z).toBeCloseTo(stop.z);
  s.cast.retire(undefined, entry === 'trade');
  const draw = payrollScene(s.ctx, entry);
  const deal = newPayroll(entry, 4, undefined, false, 'guard');
  startBooking(deal, 1);
  function frame(dt: number) {
    s.grid.civilians.length = 0;
    s.cast.crossing(dt, deal);
    draw(deal, dt);
  }
  frame(0);
  return { ...s, frame, draw, deal, post, site: s.scene.getObjectByName('Payroll')! };
}

test('records leaves the original prisoner and escort in the yard', () => {
  const s = riverside('records');
  s.frame(1);
  expect(s.marcus.visible).toBe(true);
  expect(s.marcus.position.equals(s.post)).toBe(true);
  expect(s.guards[0].visible).toBe(true);
  expect(s.site.getObjectByName('Marcus')).toBeUndefined();
});

test.each(['KeyE', 'KeyQ'])(
  'Riverside keeps the warehouse choice at the real wagon (%s)',
  (choice) => {
    const s = riverside('trade');
    const { deal, post, site, frame } = s;
    const marcus = site.getObjectByName('Marcus')!;
    const guard = site.getObjectByName('PrisonGuard')!;
    const chain = site.getObjectByName('MarcusRestraint')!;
    const key = site.getObjectByName('PrisonKey')!;
    expect(s.marcus.visible).toBe(false);
    expect(marcus.position.equals(post)).toBe(true);
    expect(chain.visible).toBe(true);
    const anchor = s.cart.localToWorld(new Vector3(0, 0.787, -0.815));
    expect(chain.localToWorld(new Vector3(0, 0, 1)).distanceTo(anchor)).toBeLessThan(0.001);
    const { warehouseLoad } = payrollYard(deal);
    stepPayroll(deal, intakeCase(deal), 0, 'KeyE');
    stepPayroll(deal, warehouseLoad, 0, 'KeyQ');
    stepPayroll(deal, warehouseLoad, 0, 'KeyE');
    expect(deal.load).toBe('open');
    stepPayroll(deal, warehouseLoad, 0, choice);
    const free = choice === 'KeyQ';
    expect(deal.freed).toBe(false);
    if (free) stepPayroll(deal, deal.booking!.guard, 0, 'KeyE');
    const queue = [0, 1, 2].map(i => s.scene.getObjectByName('IntakeWorker' + i)!);
    expect(deal.freed).toBe(free);
    expect(deal.intakeGold).toBe(free ? 2 : 0);
    const previous = marcus.position.clone();
    for (let i = 1; i <= 168; i++) {
      frame(1 / 30);
      expect(marcus.position.distanceTo(previous)).toBeLessThan(0.09);
      expect(s.grid.nearest(marcus.position.x, marcus.position.z, 0.32, 0)).toBeUndefined();
      previous.copy(marcus.position);
      expect(marcus.position.distanceTo(guard.position)).toBeGreaterThan(0.78);
      expect(marcus.position.distanceTo(s.guards[1].position)).toBeGreaterThan(0.78);
      for (const w of queue) expect(marcus.position.distanceTo(w.position)).toBeGreaterThan(0.61);
      if (free && i === 15) {
        const tip = key.localToWorld(new Vector3(0, -0.32, 0));
        expect(tip.distanceTo(chain.position)).toBeLessThan(0.05);
      }
      expect(chain.visible).toBe(!free || i < 27);
    }
    expect(marcus.position.x).toBeCloseTo(free ? post.x + 0.48 : post.x);
    expect(marcus.position.z).toBeCloseTo(free ? post.z + 5 : post.z);
    s.grid.civilians.length = 0;
    s.draw(structuredClone(deal), 0);
    expect(marcus.position.equals(previous)).toBe(true);
    expect(chain.visible).toBe(!free);
    expect(s.grid.civilians).toContain(marcus.position);
  },
);
