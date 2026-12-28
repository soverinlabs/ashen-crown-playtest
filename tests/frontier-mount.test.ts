import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Island } from '../src/frontier/world/island';
import { afterEach, expect, test, vi } from 'vitest';
import { Group, PerspectiveCamera, Raycaster, Scene, Vector3 } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { HouseholdOrder } from '../src/sim/household';
import { cartStart } from '../src/sim/route-operation';
import { deploy } from '../src/frontier/flow/journal';
import { rig } from '../src/frontier/flow/camera';
import { permissions } from '../src/frontier/flow/progress';
import { mount } from '../src/frontier/ride';
import { Solids } from '../src/frontier/ride/solids';
import { SimBridge } from '../src/frontier/sim';
import { SCALE, type FrontierContext, type Terrain } from '../src/frontier/types';
import { valleyGrid, windmills, metres } from '../src/frontier/world/valley';
import { handcart } from '../src/frontier/world/handcart';
import { kitchenSolids } from '../src/frontier/world/kitchen';
import { seizure } from '../src/frontier/world/seizure';

vi.mock('../src/frontier/army/effects', () => ({
  veil: () => ({ put() {}, begin() {}, finish() {} }),
}));
vi.mock('../src/frontier/ride/forest', () => ({
  forest: async () => ({ state: {}, restore() {}, fx: { burst() {} } }),
}));
afterEach(() => vi.unstubAllGlobals());

async function street(
  route: 'day-home' | 'day-follow' | 'day-deal',
  flat = false,
  district = false,
  stream = false,
) {
  const sim = new SimBridge(17, true, true);
  const terrain: Terrain = { heightAt: () => 0 };
  if (!flat) {
    const bytes = gunzipSync(readFileSync('src/frontier/world/home.bin'));
    terrain.island = new Island(
      new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2),
    );
    terrain.heightAt = terrain.island.floor.bind(terrain.island);
    if (district)
      terrain.heightAt = valleyGrid(
        terrain.island,
        [...sim.year.seats, ...sim.year.villages].map(metres).concat(windmills),
        sim.year.ashen?.barrows.map(metres) ?? [],
      ).floor;
  }
  const grid = (terrain.solids = new Solids(terrain));
  kitchenSolids(grid, terrain.heightAt(-259, 5));
  const scene = new Scene();
  const kitchen = new Group();
  kitchen.name = 'HelenaKitchen';
  scene.add(kitchen);
  const ctx = {
    time: 0,
    sim,
    scene,
    terrain,
    camera: new PerspectiveCamera(),
    commander: { position: new Vector3(), mounted: false },
    renderer: { compileAsync: async () => {} },
    frame: () => {},
    toWorld(p: { x: number; z: number }, l = 0, out = new Vector3()) {
      const x = p.x * SCALE,
        z = p.z * SCALE;
      return out.set(x, terrain.heightAt(x, z) + l, z);
    },
  } as unknown as FrontierContext;
  if (district) {
    vi.stubGlobal('document', { createElement: () => ({}) });
    const { towns } = await import('../src/frontier/world/towns');
    const { quarter } = await import('../src/frontier/world/ardea');
    const { witness } = await import('../src/frontier/world/witness');
    towns(ctx, witness(ctx), new Group());
    if (stream) {
      const brush = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
      vi.stubGlobal('document', { createElement: () => ({ getContext: () => brush }) });
      const { outlands } = await import('../src/frontier/world/outlands');
      ctx.commander.position.set(-190, 12, -116);
      outlands(ctx);
    } else quarter(ctx);
    vi.unstubAllGlobals();
  }
  handcart(ctx);
  const cast = seizure(ctx);
  // Use the real skeletons and movement clips without decoding browser textures.
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(async (url) => {
    const buffer = readFileSync('public' + url);
    const length = buffer.readUInt32LE(12);
    const gltf = JSON.parse(buffer.toString('utf8', 20, 20 + length));
    gltf.materials = gltf.materials.map(() => ({}));
    buffer.write(JSON.stringify(gltf).padEnd(length), 20, length);
    return new GLTFLoader().parseAsync(Uint8Array.from(buffer).buffer, '');
  });
  const hero = await mount(ctx).finally(() => loader.mockRestore());
  vi.stubGlobal('window', {});
  function step(frames = 1) {
    for (let i = 0; i < frames; i++) {
      ctx.time += 1 / 60;
      hero.update(1 / 60, ctx.time, 0);
    }
  }
  hero.show(false);
  deploy(sim, 'Fair', 16, true);
  expect(sim.order({ type: 'household', action: 'day-begin' })).toBeNull();
  cast.draw(45);
  hero.show(true, false, true);
  if (district) {
    hero.face(-0.95);
    // A pedestrian crosses the approach at frame zero and leaves before the choice.
    grid.civilians.push(new Vector3(-254, 0, 3.25));
    step();
    grid.civilians.pop();
  }
  hero.face(Math.PI / 2);
  step();
  expect(sim.order({ type: 'household', action: route })).toBeNull();
  hero.show(true);
  step(8);
  return { hero, step, ctx, grid, cast };
}

test('the built district keeps the north road, freight return and register open', async () => {
  const { grid, ctx } = await street('day-follow', false, true, true);
  const ground = ctx.terrain.heightAt;
  const blocked = [];
  for (const [a, b, c, d, r] of [
    [-190, -4, -190, -144, 1.55],
    [-211.6, -120, -211.6, -130.8, 0.39],
    [-175.9, -136.8, -175.9, -145.1, 0.39],
    [-190, -136, -199, -136, 1.3],
    [-197.1, -136, -197.1, -119.6, 1.22],
    [-209.5, -119.6, -190, -119.6, 0.95],
    [-190, -4, -190, 0, 1.22],
    [-190, 0, -221, 0, 1.22],
    [-202, -136.91, -196, -136.91, 0.65],
    [-205, -159.25, -177, -161, 1.58],
    [-204, -178.6, -190, -176, 1.58],
    [-190, -176, -183, -201, 1.58],
  ]) {
    const n = Math.ceil(Math.hypot(c - a, d - b) * 10);
    for (let i = 0; i <= n; i++) {
      const x = a + ((c - a) * i) / n,
        z = b + ((d - b) * i) / n;
      expect(ground(x, z)).toBeGreaterThan(1);
      if (!grid.free(x, z, r, 0)) {
        blocked.push({ x, z, r, hit: grid.nearest(x, z, r) });
        break;
      }
    }
  }
  expect(blocked).toEqual([]);
});

test('older saves inside prison intake resume on a clear side without moving a distant horse', async () => {
  const { hero, grid } = await street('day-follow', false, true);
  const prior = hero.save();
  // The former roadside register is open ground. A save there must stay put.
  const former = { x: -221.016, z: -5.8 };
  expect(grid.free(former.x, former.z, 0.32, 0)).toBe(true);
  expect(grid.free(former.x, former.z, 0.65, 0)).toBe(true);
  hero.restore({ ...prior, ...former });
  expect(hero.save()).toMatchObject({ ...former, hx: prior.hx, hz: prior.hz });
  const riding = { ...former, hx: former.x, hz: former.z, mounted: true };
  hero.restore({ ...prior, ...riding });
  expect(hero.save()).toMatchObject(riding);

  // Keep the same interior offset relative to the new court register.
  const centre = { x: -185.65, z: -148.5 };
  const inside = { x: centre.x + 0.134, z: centre.z - 0.98 };
  expect(grid.roofAt(inside.x, inside.z)).toBeGreaterThan(0);
  hero.restore(prior);
  expect(hero.save()).toMatchObject({ x: prior.x, z: prior.z, hx: prior.hx, hz: prior.hz });
  hero.restore({ ...prior, ...inside });
  const recovered = hero.save();
  expect(recovered).toMatchObject({ hx: prior.hx, hz: prior.hz });
  expect(grid.free(recovered.x, recovered.z, 0.32, 0)).toBe(true);
  expect(
    Math.max(Math.abs(recovered.x - centre.x), Math.abs(recovered.z - centre.z)),
  ).toBeGreaterThan(3.4);
  hero.restore(recovered);
  expect(hero.save()).toMatchObject({ x: recovered.x, z: recovered.z });
  for (const mounted of [false, true]) {
    hero.restore({ ...prior, ...inside, hx: inside.x, hz: inside.z, mounted });
    const { x, z, hx, hz } = hero.save();
    expect(grid.free(hx, hz, 0.65, 0)).toBe(true);
    if (mounted) expect([x, z]).toEqual([hx, hz]);
    else expect(Math.hypot(hx - x, hz - z)).toBeGreaterThan(1);
  }
});

test.each(['day-home', 'day-follow', 'day-deal'] as const)(
  '%s starts with an accessible mare and retains her on resume',
  async (route) => {
    const { hero, step, ctx, grid } = await street(route);
    const initial = hero.save();
    expect(permissions(ctx.sim.year).horse).toBe(true);
    expect(initial).toMatchObject({
      mounted: false,
      hasHorse: true,
      x: -256.3,
      z: 2.05,
      hx: -252.25,
      hz: 4.65,
    });
    expect(grid.free(initial.hx, initial.hz, 0.65, 0)).toBe(true);
    expect(ctx.commander.horseHint).toBe('Ride');
    hero.press('KeyE');
    const previous = ctx.commander.position.clone();
    let peak = 0;
    for (let i = 0; i < 151; i++) {
      step();
      peak = Math.max(peak, previous.distanceTo(ctx.commander.position) * 60);
      previous.copy(ctx.commander.position);
      // Include the rider's radius and the rear wheel in the wagon footprint.
      expect(previous.x < -255.05 || previous.z > 2.85).toBe(true);
    }
    expect(peak).toBeLessThan(4.2);
    expect(ctx.commander.horseHint).toBe('Dismount');
    const mounted = hero.save();
    expect(mounted).toMatchObject({
      mounted: true,
      loanMounted: false,
      x: initial.hx,
      z: initial.hz,
    });
    hero.restore(mounted);
    hero.press('KeyE');
    for (let i = 0; i < 56; i++) {
      step();
      expect(ctx.commander.heading).toBeCloseTo(mounted.horseHeading, 5);
    }
    expect(hero.save().mounted).toBe(false);
    expect(ctx.commander.horseHint).toBe('Ride');
    hero.press('KeyE');
    step(60);
    expect(hero.save().mounted).toBe(true);
  },
);

test('warehouse awnings and hoist clear rider and wagon through the tactical lift and departure', async () => {
  const { ctx } = await street('day-follow', false, true);
  const canvas = { addEventListener() {}, clientHeight: 900 };
  vi.stubGlobal('window', canvas);
  Object.assign(ctx, { canvas, on() {}, emit() {} });
  ctx.camera.aspect = 16 / 9;
  Object.assign(ctx.commander, { heading: Math.PI / 2, speed: 0, mounted: true, saddleRise: 1 });
  // Home delivery, measured at the hitch before entering tactical view.
  const x = -230.97545;
  const z = cartStart.z;
  const floor = ctx.terrain.heightAt(x, z);
  ctx.commander.position.set(x, floor, z);
  const camera = rig(ctx);
  camera.center(true);
  camera.scale(0);
  camera.update(2, 0);
  ctx.scene.updateMatrixWorld(true);
  const origin = ctx.camera.position;
  for (let i = 0; i <= 210; i++) {
    if (i === 1) camera.scale(1);
    if (i === 61) camera.scale(0);
    const travel = Math.max(0, i - 120) / 20;
    ctx.commander.position.x = x + travel;
    ctx.commander.speed = travel ? 3 : 0;
    camera.update(1 / 60, i / 60);
    if (i % 30) continue;
    expect(camera.yaw()).toBeCloseTo(0);
    for (const point of [
      new Vector3(x + travel, floor + 2.3, z - 0.22),
      new Vector3(cartStart.x + travel, floor + 0.54, z - 0.65),
    ]) {
      const projected = point.clone().project(ctx.camera);
      expect(Math.abs(projected.x)).toBeLessThan(0.55);
      expect(Math.abs(projected.y)).toBeLessThan(0.85);
      const dir = point.clone().sub(origin);
      const ray = new Raycaster(origin, dir.clone().normalize(), 0, dir.length() - 0.1);
      const hit = ray.intersectObject(ctx.scene, true);
      expect(hit[0]?.point, `frame ${i}, target ${point.toArray()}`).toBeUndefined();
    }
  }
});

test.each([
  { riding: true, close: false, wide: true },
  { riding: true, close: false, wide: false },
  { riding: true, close: true, wide: true },
  { riding: true, close: true, wide: false },
  { riding: false, close: false, wide: false },
])(
  'no one-frame kick on the kitchen approach and turn ($riding, $close, wide=$wide)',
  async ({ riding, close, wide }) => {
    const { hero, ctx, grid, cast } = await street('day-follow', false, true);
    const canvas = { addEventListener() {}, clientHeight: 900 };
    vi.stubGlobal('window', canvas);
    Object.assign(ctx, { canvas, on() {}, emit() {} });
    ctx.camera.aspect = 16 / 9;
    const camera = rig(ctx);
    camera.center(true, close);
    camera.update(2, 0);
    const eye = ctx.camera.position;
    const previous = eye.clone();
    const velocity = new Vector3();
    const dt = 1 / 60;
    if (riding) hero.press('KeyE');
    let worst = 0;
    for (let frame = 0; frame < 300; frame++) {
      ctx.time += dt;
      ctx.sim.advance(dt);
      grid.civilians.length = 0;
      cast.draw(45);
      if (frame === (riding ? 150 : 25)) {
        hero.press('ShiftLeft');
        hero.press('KeyW');
      }
      if (wide && frame === 150) hero.press('KeyD');
      if (wide && frame === 162) hero.keys.release('KeyD');
      if (frame === (wide ? 190 : 200)) hero.press('KeyA');
      if (frame === (wide ? 240 : 235)) hero.keys.release('KeyA');
      hero.update(dt, ctx.time, camera.yaw(), true);
      camera.update(dt, ctx.time);
      const step = eye.clone().sub(previous);
      worst = Math.max(worst, step.distanceTo(velocity));
      velocity.copy(step);
      previous.copy(eye);
      if (frame === 0) expect(step.length()).toBeLessThan(0.1);
    }
    expect(worst).toBeLessThan(0.22);
    if (riding && !wide) {
      // The direct line now meets the moving wagon. Its wheels must stop the mare.
      expect(ctx.commander.position.z).toBeGreaterThan(0);
      expect(ctx.commander.position.x).toBeGreaterThan(-246);
      return;
    }
    // Taking the wider turn still reaches the same roofs.
    expect(ctx.commander.position.x).toBeGreaterThan(-241);
    expect(ctx.commander.position.z).toBeLessThan(riding ? -10 : -3);
  },
);

test('after backing away from the payroll wheel, mount around its edge without crossing it', async () => {
  const { hero, step, ctx, grid } = await street('day-deal', false, true);
  const contacts = Array.from({ length: 8 }, () => new Vector3());
  hero.restore({ ...hero.save(), x: -256.15952, z: 1.82994, facing: 1.61 });
  grid.civilians.length = 0;
  grid.wagon(new Vector3(-254, 0, 1.8), contacts, false);
  step();
  expect(ctx.commander.horseHint).toBe('Ride');
  hero.toggleMount();
  let closest = Infinity;
  for (let frame = 0; frame < 160; frame++) {
    step();
    const p = ctx.commander.position;
    for (const c of contacts) closest = Math.min(closest, Math.hypot(p.x - c.x, p.z - c.z));
  }
  expect(hero.save().mounted).toBe(true);
  expect(closest).toBeGreaterThanOrEqual(0.67);
});

test('a blocked stirrup and blocked landing cannot teleport either traveller', async () => {
  const { hero, step, grid } = await street('day-home');
  const initial = hero.save();
  const dx = Math.cos(initial.horseHeading) * 0.76,
    dz = -Math.sin(initial.horseHeading) * 0.76;
  const gate = grid.add('stone', initial.hx + dx, initial.hz + dz, 0.09, 2);
  hero.press('KeyE');
  step(151);
  expect(hero.save()).toEqual(initial);
  gate.active = false;
  hero.press('KeyE');
  step(151);
  const mounted = hero.save();
  expect(mounted.mounted).toBe(true);
  gate.active = true;
  grid.add('stone', initial.hx - dx, initial.hz - dz, 0.09, 2);
  hero.press('KeyE');
  step(60);
  expect(hero.save()).toEqual(mounted);
});

test('reverse walks keep the facing, brake through zero and slow down in the same direction', async () => {
  const { hero, step, ctx } = await street('day-follow', true);
  const start = hero.save();
  hero.restore({ ...start, hasHorse: false });
  hero.show(true);
  step(8);
  expect(hero.save().hasHorse).toBe(true);
  hero.press('ShiftLeft');
  hero.press('KeyS');
  step(45);
  expect(ctx.commander.speed).toBeCloseTo(1.22);
  expect(ctx.commander.reversing).toBe(true);
  expect(ctx.commander.heading).toBeCloseTo(start.facing);
  const x = ctx.commander.position.x;
  hero.keys.release('KeyS');
  step();
  expect(ctx.commander.position.x).toBeLessThan(x);
  expect(ctx.commander.reversing).toBe(true);
  step(30);
  expect(ctx.commander.speed).toBe(0);
  hero.press('KeyE');
  step(120);
  expect(ctx.commander.horseHint).toBe('Ride');
  hero.press('KeyE');
  step(151);
  expect(ctx.commander.mounted).toBe(true);
  hero.press('KeyW');
  step(30);
  const origin = ctx.commander.position.clone();
  const forward = new Vector3(Math.sin(ctx.commander.heading), 0, Math.cos(ctx.commander.heading));
  hero.keys.release('KeyW');
  hero.press('KeyS');
  step();
  expect(ctx.commander.position.clone().sub(origin).dot(forward)).toBeGreaterThan(0);
  expect(ctx.commander.reversing).toBe(false);
  step(60);
  expect(ctx.commander.reversing).toBe(true);
  expect(ctx.commander.speed).toBeCloseTo(1.85, 1);
});

test('a grounded boot or hoof never releases a full 17 cm pin in one reverse frame', async () => {
  const { hero, step, ctx } = await street('day-follow', true);
  for (const mounted of [false, true]) {
    const joint = ctx.scene.getObjectByName(mounted ? 'frontToeL' : 'LeftToeBase')!;
    hero.restore({
      ...hero.save(),
      mounted,
      x: 30,
      z: 12,
      hx: mounted ? 30 : 34,
      hz: mounted ? 12 : 18,
      facing: Math.PI / 2,
      horseHeading: Math.PI / 2,
    });
    hero.press('KeyS');
    step(30);
    const p = joint.getWorldPosition(new Vector3()),
      next = new Vector3();
    const contact = mounted ? 0.05 : 0.065;
    let peak = 0,
      planted = 0;
    for (let i = 0; i < 160; i++) {
      step();
      joint.getWorldPosition(next);
      if (next.y < contact && p.y < contact) {
        peak = Math.max(peak, next.distanceTo(p));
        planted++;
      }
      p.copy(next);
    }
    expect(planted).toBeGreaterThan(80);
    expect(peak).toBeLessThan(0.15);
    hero.stop();
    step(80);
  }
});

test('a galloping mare stops at a wall, backs off and turns inside the alley', async () => {
  const { hero, step, ctx, grid } = await street('day-follow', true);
  grid.add('stone', 24, 20, 0.05, 6, 36, 20);
  for (const x of [28.8, 31.2]) grid.add('stone', x, -20, 0.05, 6, x, 20);
  hero.restore({
    ...hero.save(),
    mounted: true,
    x: 30,
    z: 0,
    hx: 30,
    hz: 0,
    facing: 0,
    horseHeading: 0,
  });
  step(100);
  hero.press('KeyW');
  hero.press('ShiftLeft');
  step(200);
  const z = ctx.commander.position.z;
  expect(z).toBeGreaterThan(18);
  expect(z).toBeLessThan(18.38);
  hero.keys.release('KeyW');
  hero.keys.release('ShiftLeft');
  hero.press('KeyS');
  step(120);
  expect(ctx.commander.position.z).toBeLessThan(z - 3);
  hero.keys.release('KeyS');
  hero.press('KeyD');
  step(50);
  const angle = ctx.commander.heading;
  const projection = Math.abs(Math.sin(angle)) * 1.13 + 0.5;
  expect(Math.abs(ctx.commander.position.x - 30) + projection).toBeLessThanOrEqual(1.15);
});

test.each(['day-follow', 'day-deal'] as const)(
  'the parked mare clears the escort and Helena on %s',
  async (route) => {
    const { hero, ctx, grid, cast } = await street(route);
    const { hx, hz, horseHeading } = hero.save();
    const east = Math.sin(horseHeading),
      north = Math.cos(horseHeading);
    const castGroup = ctx.scene.getObjectByName('Marcus')!.parent!;
    let closest = Infinity;
    function check(time: number) {
      grid.civilians.length = 0;
      cast.draw(time);
      for (const actor of castGroup.children) {
        if (!actor.visible) continue;
        const x = actor.position.x - hx,
          z = actor.position.z - hz;
        const reach = Math.max(-1.13, Math.min(1.13, x * east + z * north));
        closest = Math.min(closest, Math.hypot(x - east * reach, z - north * reach));
      }
    }
    for (let i = 0; i <= 450; i++) check(i / 10);
    const { sim } = ctx;
    if (route === 'day-deal') {
      sim.order({ type: 'household', action: 'day-accept' });
      sim.advance(4);
      sim.order({ type: 'household', action: 'day-grip' });
      for (let cm = 30; cm <= 300; cm += 30)
        sim.order({ type: 'household', action: `day-push-${cm}` });
      expect(sim.year.household!.day!.stage).toBe('passage');
    }
    for (let i = 0; i < 250; i++) {
      sim.advance(0.1);
      check(45);
    }
    expect(closest).toBeGreaterThan(1.1);
  },
);

test('a summoned mare stops before turning her nose or tail through a wall', async () => {
  const { hero, step, ctx, grid } = await street('day-follow', true);
  for (const x of [28.8, 31.2]) grid.add('stone', x, -20, 0.05, 6, x, 20);
  hero.restore({ ...hero.save(), x: 30, z: -10, hx: 30, hz: 0, horseHeading: 0 });
  step(10);
  hero.press('KeyE');
  let sweep = 0;
  for (let i = 0; i < 60; i++) {
    step();
    const { hx, horseHeading } = hero.save();
    sweep = Math.max(sweep, Math.abs(hx - 30) + Math.abs(Math.sin(horseHeading)) * 1.13 + 0.5);
  }
  expect(sweep).toBeLessThanOrEqual(1.15);
  expect(ctx.commander.horseHint).toBe('Call horse');
});

test('a sprint from the cinematic handoff stays clear of the hitch on the way to the lever', async () => {
  const { hero, grid, cast, ctx } = await street('day-follow', false, true);
  expect(hero.save()).toMatchObject({ hx: -252.25, hz: 4.65 });
  hero.press('ShiftLeft');
  hero.press('ArrowUp');
  for (let frame = 0; frame < 8 * 60 && ctx.commander.position.x < -231; frame++) {
    ctx.time += 1 / 60;
    ctx.sim.advance(1 / 60);
    grid.civilians.length = 0;
    cast.draw(45);
    hero.update(1 / 60, ctx.time, 0);
  }
  const { x, z } = ctx.commander.position;
  expect(Math.hypot(x + 230, z - 2.25)).toBeLessThan(2.35);
  expect(ctx.sim.order({ type: 'household', action: 'day-block' })).toBeNull();
});

test.each([1.65, 3.6, 6.4])('mare carries her weight without dragging at %s m/s', async (limit) => {
  const { hero, ctx } = await street('day-follow', true);
  hero.restore({
    ...hero.save(),
    mounted: true,
    x: 30,
    z: 12,
    hx: 30,
    hz: 12,
    facing: Math.PI / 2,
    horseHeading: Math.PI / 2,
  });
  const bones = [
    'frontToeL',
    'frontToeR',
    'rearToeL',
    'rearToeR',
    'spine_03',
    'frontLegL_04',
    'rearHorselinkL',
  ].map((name) => ctx.scene.getObjectByName(name)!);
  hero.press('KeyW');
  let previous: Vector3[] = [];
  const landed = new Set<number>();
  let lastHoof: number | undefined;
  let slide = 0,
    heave = 0,
    bend = 0;
  for (let i = 0; i < 240; i++) {
    ctx.time += 1 / 60;
    hero.update(1 / 60, ctx.time, 0, true, limit);
    if (i < 60) continue;
    const pose = bones.map((b) => b.getWorldPosition(new Vector3()));
    const planted = pose.slice(0, 4).filter((v) => v.y < 0.045);
    expect(planted.length).toBeLessThan(4);
    if (limit === 1.65) expect(planted.length).toBeGreaterThan(0);
    if (previous.length) {
      heave = Math.max(heave, Math.abs(pose[4].y - previous[4].y));
      bend = Math.max(bend, pose[5].distanceTo(previous[5]), pose[6].distanceTo(previous[6]));
      for (let j = 0; j < 4; j++) {
        if (pose[j].y >= 0.045) continue;
        if (previous[j].y >= 0.045) {
          // A walk lands hind then fore on the same side before changing sides.
          if (limit === 1.65 && lastHoof !== undefined) expect(j).toBe([3, 2, 0, 1][lastHoof]);
          lastHoof = j;
          landed.add(j);
        } else
          slide = Math.max(slide, Math.hypot(pose[j].x - previous[j].x, pose[j].z - previous[j].z));
      }
    }
    previous = pose;
  }
  expect(landed.size).toBe(4);
  expect(heave).toBeLessThan(limit === 1.65 ? 0.023 : 0.04);
  expect(bend).toBeLessThan(limit === 1.65 ? 0.16 : 0.23);
  expect(slide).toBeLessThan(limit === 1.65 ? 0.04 : 0.06);
});

test('turning the mare in place lifts all four hooves in turn', async () => {
  const { hero, ctx } = await street('day-follow', true);
  ctx.payrollTime = 0;
  hero.restore({
    ...hero.save(),
    mounted: true,
    x: 30,
    z: 12,
    hx: 30,
    hz: 12,
    facing: 0,
    horseHeading: 0,
  });
  const toes = ['frontToeL', 'frontToeR', 'rearToeL', 'rearToeR'].map((name) =>
    ctx.scene.getObjectByName(name)!,
  );
  const lifted = new Set<number>();
  hero.press('KeyD');
  for (let i = 0; i < 100; i++) {
    ctx.time += 1 / 60;
    hero.update(1 / 60, ctx.time, 0, true);
    toes.forEach((toe, j) => {
      if (toe.getWorldPosition(new Vector3()).y > 0.115) lifted.add(j);
    });
  }
  expect(lifted.size).toBe(4);
  expect(hero.save().horseHeading).not.toBe(0);
  expect(ctx.commander.position).toMatchObject({ x: 30, z: 12 });
});

test('holding forward during the hoist leaves the mare facing out along the shafts', async () => {
  const { hero, ctx } = await street('day-follow', true);
  ctx.payrollTime = 0;
  hero.restore({
    ...hero.save(),
    mounted: true,
    x: 30,
    z: 12,
    hx: 30,
    hz: 12,
    facing: -Math.PI / 2,
    horseHeading: -Math.PI / 2,
  });
  hero.press('KeyW');
  for (let i = 1; i <= 51; i++) {
    const t = i / 51;
    hero.face(-Math.PI / 2 + Math.PI * t * t * (3 - 2 * t));
    ctx.time += 1 / 60;
    hero.update(1 / 60, ctx.time, 0, true, 0);
  }
  expect(ctx.commander.position).toMatchObject({ x: 30, z: 12 });
  for (let i = 0; i < 30; i++) {
    ctx.time += 1 / 60;
    hero.update(1 / 60, ctx.time, 0, true, 4.5);
  }
  expect(ctx.commander.heading).toBeCloseTo(Math.PI / 2);
  expect(ctx.commander.position.x).toBeGreaterThan(31);
  expect(ctx.commander.position.z).toBeCloseTo(12);
});

async function blockedCrossing() {
  const { hero, ctx, grid, cast, step } = await street('day-deal', false, true);
  const { sim } = ctx;
  const order = (action: HouseholdOrder['action']) => {
    expect(sim.order({ type: 'household', action })).toBeNull();
  };
  order('day-accept');
  sim.advance(22);
  order('day-grip-brake');
  for (let cm = 40; cm <= 160; cm += 40) order(`day-push-${cm}`);
  order('day-brake-jam');
  for (let cm = 180; cm <= 300; cm += 30) order(`day-push-${cm}`);
  sim.advance(8.2);
  cast.draw(45);
  expect(cast.armyBlocked).toBe(true);
  cast.retire();
  function advance(n: number) {
    for (let i = 0; i < n; i++) {
      grid.civilians.length = 0;
      cast.crossing(1 / 60);
      step();
    }
  }
  return { hero, ctx, advance };
}

test.each([false, true])(
  'the retained gate accepts real movement after handoff, mounted %s',
  async (mounted) => {
    const { hero, advance } = await blockedCrossing();
    const start = hero.save();
    hero.restore({
      ...start,
      mounted,
      x: -235,
      z: 0.27,
      facing: Math.PI / 2,
      hx: mounted ? -235 : start.hx,
      hz: mounted ? 0.27 : start.hz,
      horseHeading: Math.PI / 2,
    });
    const retained = hero.save();
    hero.stop();
    hero.restore(retained);
    hero.show(true);
    hero.press('KeyW');
    advance(190);
    expect(hero.save().mounted).toBe(mounted);
    expect(hero.save().x).toBeGreaterThan(-229);
  },
);

test('walking around the jam leaves enough room to summon and mount the original mare', async () => {
  const { hero, ctx, advance } = await blockedCrossing();
  hero.restore({ ...hero.save(), mounted: false, x: -234.45, z: 0.32, facing: Math.PI / 2 });
  hero.toggleMount();
  advance(480);
  expect(ctx.commander.horseHint).toBe('Ride');
  hero.toggleMount();
  advance(140);
  expect(hero.save().mounted).toBe(true);
});

test('a blocked dismount explains the refusal briefly and leaves the rider in control', async () => {
  const { hero, step, grid } = await street('day-home');
  hero.toggleMount();
  step(151);
  const { x, z, horseHeading } = hero.save();
  for (const side of [-1, 1])
    grid.civilians.push(
      new Vector3(
        x + side * Math.cos(horseHeading) * 1.38,
        0,
        z - side * Math.sin(horseHeading) * 1.38,
      ),
    );
  hero.toggleMount();
  step();
  expect(hero.notice()).toMatch(/open ground/);
  step(75);
  expect(hero.notice()).toBeUndefined();
  expect(hero.save().mounted).toBe(true);
  grid.civilians.splice(-2);
  hero.toggleMount();
  step(80);
  expect(hero.save().mounted).toBe(false);
});

test('the Home rider can call the kitchen mare from the street beyond the grain crossing', async () => {
  const { hero, step, ctx, cast, grid } = await street('day-home', false, true);
  for (const action of ['day-lift', 'day-pay'] as const)
    expect(ctx.sim.order({ type: 'household', action })).toBeNull();
  ctx.sim.skip(12);
  ctx.sim.year.household!.day!.arrestSeen = true;
  expect(ctx.sim.order({ type: 'household', action: 'day-grain-watch' })).toBeNull();
  ctx.sim.skip(14);
  cast.draw(45);
  for (const [x, z] of [
    [-243.6, 3.3],
    [-246.65, 4.65],
    [-248.18, 5.24],
    [-248.37, 0.32],
    [-248.82, -0.36],
    [-249.27, 0.32],
  ])
    grid.civilians.push(new Vector3(x, 0, z));
  const start = hero.save();
  for (const z of [-0.034, 0.82, 0.4, 1.2]) {
    hero.restore({ ...start, x: -221.93, z, facing: Math.PI / 2 });
    hero.toggleMount();
    step(600);
    const { hx, hz, horseHeading } = hero.save();
    expect.soft(ctx.commander.horseHint, JSON.stringify({ z, hx, hz, horseHeading })).toBe('Ride');
  }
});
