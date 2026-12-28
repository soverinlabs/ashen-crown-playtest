import { afterEach, expect, test, vi } from 'vitest';
import {
  Group,
  PerspectiveCamera,
  Scene,
  Vector3,
  type Object3D,
  type Mesh,
  Triangle,
} from 'three/webgpu';
import { crateDrop, newStreet } from '../src/sim/street-turn';
import type { FrontierContext } from '../src/frontier/types';
import { actor, seizure } from '../src/frontier/world/seizure';
import { flourSeat, wagon } from '../src/frontier/world/handcart';
import { flourDelivery } from '../src/frontier/flow/flourDelivery';

afterEach(() => vi.unstubAllGlobals());

function kitchen(traded = false, seconds = 0) {
  const scene = new Scene(),
    shop = new Group();
  shop.name = 'HelenaKitchen';
  scene.add(shop);
  const day = {
    stage: traded ? 'safe' : 'choice',
    began: 0,
    arrestSeen: true,
    turn: { travel: 2, yaw: 0, across: 0 },
    street: { flour: !traded, free: true, traded, cageX: -252 },
    resolved: traded ? 25 : undefined,
  };
  const sim = { year: { tick: 25 + seconds, household: { day } }, alpha: 0, speed: 1 };
  const ctx = {
    scene,
    sim,
    terrain: { heightAt: () => 0 },
    camera: new PerspectiveCamera(49, 1.6, 0.75, 3000),
    commander: { position: new Vector3(-258.2, 0, 2.1) },
    time: 0,
  } as unknown as FrontierContext;
  const cast = seizure(ctx);
  const collector = actor(0x653447, 0x97512d, true, false, 'escort');
  const { body } = wagon(false, false, true);
  body.position.set(-258.55, 0.5, 1.85);
  body.rotation.y = Math.PI / 2;
  cast.group.add(body, collector.root);
  const draw = () => cast.draw(45, true, undefined, body, undefined, collector);
  draw();
  const sack = body.getObjectByName('KitchenExposedStock')!;
  const point = () => sack.getWorldPosition(new Vector3());
  return { cast, day, sim, draw, sack, scene, point, ctx, body, collector };
}

test('Marcus carries the recovered sack over the rim and seats it before barter', () => {
  const { cast, draw, point, ctx, body, collector, sack, scene } = kitchen();
  const street = newStreet(true);
  street.duty!.stage = 'done';
  street.phase = 'done';
  street.follow = 'cross';
  street.custody = 'escaped';
  street.stock = 'safe';
  street.stockAge = 9;
  street.crossing = 1;
  Object.assign(street.marcus, { x: -256.25, z: 3 });
  Object.assign(street.thief, { x: -255.4, z: 3.25 });
  body.position.set(-260.55, 0.5, 0.546);
  const seat = point();
  const render = (age: number) => {
    ctx.time = age;
    cast.draw(45, true, undefined, body, street, collector, age);
    return point();
  };
  let previous = render(0);
  expect(previous.distanceTo(seat)).toBeGreaterThan(4);
  for (let frame = 1; frame <= 96; frame++) {
    const at = render(frame / 15);
    expect(at.distanceTo(previous)).toBeLessThan(0.4);
    if (frame === 30) {
      const m = cast.marcusPosition;
      expect(Math.hypot(at.x - m.x, at.z - m.z)).toBeCloseTo(0.5);
      expect(at.distanceTo(seat)).toBeGreaterThan(1);
      expect(at.distanceTo(seat)).toBeLessThan(3);
    }
    if (frame === 49) expect(at.y).toBeGreaterThan(seat.y + 0.35);
    if (frame >= 61) expect(at.distanceTo(seat)).toBeLessThan(0.001);
    previous = at;
  }
  expect(street.marcus).toMatchObject({ x: -256.25, z: 3 });
  draw();
  expect(point().distanceTo(previous)).toBeLessThan(0.001);
  expect(scene.getObjectsByProperty('name', 'KitchenExposedStock')).toEqual([sack]);
  street.stock = 'taken';
  street.crossing = 0;
  expect(render(4.5).distanceTo(seat)).toBeGreaterThan(4);
});

test('same load reverses to its seat, stays in the collector’s hands on release and restores at his post', () => {
  const { cast, day, sim, draw, sack, scene, point } = kitchen();
  const initial = point();
  expect(cast.flourPreview(1)).toBe(true);
  draw();
  const lifted = point();
  expect(lifted.y).toBeGreaterThan(initial.y + 0.3);
  expect(lifted.x).toBeGreaterThan(initial.x + 0.16);
  expect(day.street.flour).toBe(true);
  cast.flourPreview(0);
  draw();
  expect(sack.position).toMatchObject(flourSeat);
  expect(point().distanceTo(initial)).toBeLessThan(0.001);
  cast.flourPreview(1);
  draw();
  day.street.flour = false;
  day.street.traded = true;
  day.stage = 'safe';
  day.resolved = 25;
  draw();
  expect(point().distanceTo(lifted)).toBeLessThan(0.01);
  expect(cast.flourPreview(1)).toBe(false);
  sim.year.tick += 9;
  draw();
  expect(point().x).toBeGreaterThan(lifted.x + 1);
  expect(scene.getObjectsByProperty('name', 'KitchenExposedStock')).toEqual([sack]);
  const restored = kitchen(true, 9);
  expect(restored.point().distanceTo(point())).toBeLessThan(0.001);
  expect(restored.cast.flourPreview(1)).toBe(false);
});

function field() {
  const { ctx, cast, draw, day } = kitchen();
  const events = new Map<string, (e: KeyboardEvent) => void>();
  vi.stubGlobal('window', {
    addEventListener: (k: string, fn: (e: KeyboardEvent) => void) => events.set(k, fn),
    removeEventListener: (k: string) => events.delete(k),
  });
  vi.stubGlobal('document', {
    hidden: false,
    createElement: () => ({
      append() {},
      setAttribute() {},
      dataset: {},
      style: { setProperty() {} },
      classList: { toggle() {} },
      setPointerCapture() {},
      hasPointerCapture() {
        return false;
      },
    }),
  });
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 800);
  let grip: HTMLButtonElement;
  const panel = {
    append: (g: HTMLButtonElement) => {
      grip = g;
    },
  };
  let near = true;
  const paid = vi.fn(() => {
    day.street.flour = false;
    return true;
  });
  const delivery = flourDelivery(ctx, cast, panel as unknown as HTMLElement, () => near, paid);
  const advance = (frames = 56) => {
    for (let i = 0; i < frames; i++) {
      ctx.time += 1 / 60;
      draw();
      delivery.show();
    }
  };
  advance(1);
  const event = (p: number) =>
    ({
      button: 0,
      isPrimary: true,
      pointerId: 4,
      clientX: Number(grip.dataset.dx) * p,
      clientY: Number(grip.dataset.dy) * p,
      preventDefault() {},
      stopPropagation() {},
    }) as PointerEvent;
  const key = (code: string, type = 'keydown') =>
    events.get(type)?.({
      code,
      type,
      preventDefault() {},
      stopImmediatePropagation() {},
    } as KeyboardEvent);
  return {
    advance,
    paid,
    events,
    key,
    leave: () => {
      near = false;
    },
    delivery,
    grip: grip!,
    event,
  };
}

test('tap, partial handoff, reverse, capture loss, stale range and hiding do not trade', () => {
  const { advance, paid, events, leave, delivery, grip, event } = field();
  const down = () => grip.onpointerdown!(event(0));
  const move = (p: number) => grip.onpointermove!(event(p));
  const up = (p: number) => grip.onpointerup!(event(p));
  down();
  up(0);
  down();
  move(0.56);
  advance();
  up(0.56);
  down();
  move(1);
  advance();
  up(0);
  down();
  move(1);
  advance();
  grip.onlostpointercapture!(event(1));
  up(1);
  down();
  move(1);
  advance();
  leave();
  up(1);
  delivery.hide();
  expect(events.size).toBe(0);
  expect(paid).not.toHaveBeenCalled();
});

test('a complete drag and release commits only once', () => {
  const { advance, paid, grip, event } = field();
  grip.onpointerdown!(event(0));
  grip.onpointermove!(event(1));
  advance();
  expect(paid).not.toHaveBeenCalled();
  grip.onpointerup!(event(1));
  grip.onpointerup!(event(1));
  expect(paid).toHaveBeenCalledTimes(1);
});

test('R alone, Escape and blur cancel, R steered toward the collector commits', () => {
  const { advance, paid, key, events, grip } = field();
  const forward =
    Math.abs(Number(grip.dataset.dx)) >= Math.abs(Number(grip.dataset.dy))
      ? Number(grip.dataset.dx) < 0
        ? 'ArrowLeft'
        : 'ArrowRight'
      : Number(grip.dataset.dy) < 0
        ? 'ArrowUp'
        : 'ArrowDown';
  key('KeyR');
  key('KeyR', 'keyup');
  key('KeyR');
  key(forward);
  advance();
  key('Escape');
  key('KeyR', 'keyup');
  key('KeyR');
  key(forward);
  advance();
  events.get('blur')!({} as KeyboardEvent);
  key('KeyR', 'keyup');
  expect(paid).not.toHaveBeenCalled();
  key('KeyR');
  key(forward);
  advance();
  key('KeyR', 'keyup');
  expect(paid).toHaveBeenCalledTimes(1);
});

// Measure actual finger vertices against the load in its local space.
// A palm marker alone can sit near a sideboard while the mesh floats.
function fingerGap(arm: Object3D, load: Object3D) {
  arm.updateWorldMatrix(true, false);
  load.updateWorldMatrix(true, false);
  const m = load.matrixWorld.clone().invert().multiply(arm.matrixWorld);
  const fingers = (arm as Mesh).geometry.attributes.position;
  const {
    attributes: { position },
    index,
  } = (load as Mesh).geometry;
  const tri = new Triangle();
  const finger = new Vector3(),
    near = new Vector3();
  let best = Infinity;
  for (let j = 0; j < fingers.count; j++) {
    if (fingers.getY(j) > -0.58) continue;
    finger.fromBufferAttribute(fingers, j).applyMatrix4(m);
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      tri.a.fromBufferAttribute(position, index?.getX(i) ?? i);
      tri.b.fromBufferAttribute(position, index?.getX(i + 1) ?? i + 1);
      tri.c.fromBufferAttribute(position, index?.getX(i + 2) ?? i + 2);
      best = Math.min(best, tri.closestPointToPoint(finger, near).distanceTo(finger));
      if (best < 0.001) return best;
    }
  }
  return best;
}

test('only the signalling hand leaves the load for the two lid taps, then both hands lower it', () => {
  const { cast, ctx, scene, body } = kitchen();
  const street = newStreet(true);
  const load = scene.getObjectByName('KitchenPorterCrate')!;
  const tap = scene.getObjectByName('KitchenPorterTapArm')!;
  const support = scene.getObjectByName('KitchenPorterSupportArm')!;
  const draw = () => cast.draw(45, true, undefined, body, street);
  for (const time of [0, 0.74, 1.06, 1.51, 1.83, 2.41, 2.72, 3.54]) {
    ctx.time = time;
    draw();
    const palm = load.worldToLocal(support.localToWorld(new Vector3(0, -0.625, 0.084)));
    expect(palm.distanceTo(new Vector3(-0.417, -0.045, -0.048))).toBeLessThan(0.01);
    expect(fingerGap(support, load)).toBeLessThan(0.005);
    if (time === 1.51 || time === 2.41) expect(fingerGap(tap, load)).toBeGreaterThan(0.07);
    else if (time !== 0.74) expect(fingerGap(tap, load)).toBeLessThan(0.005);
  }
  street.duty!.shared = true;
  for (const progress of [0.5, crateDrop.progress, 0.93, 0.94, 0.95, 0.98, 0.999]) {
    street.duty!.progress = progress;
    street.worker.x = crateDrop.x + 3.2 * Math.max(0, 1 - progress / crateDrop.progress);
    ctx.time += 0.1;
    draw();
    for (const arm of [tap, support]) expect(fingerGap(arm, load)).toBeLessThan(0.006);
  }
});

test('the guard cradles both folds of the flour sack at the lift and at his post', () => {
  for (const time of [0, 9]) {
    const { collector, sack } = kitchen(true, time);
    for (const arm of [collector.hand, collector.otherHand])
      expect(fingerGap(arm, sack)).toBeLessThan(0.005);
  }
});
