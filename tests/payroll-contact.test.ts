import { afterEach, expect, test, vi } from 'vitest';
import {
  Bone,
  Group,
  PerspectiveCamera,
  Scene,
  Skeleton,
  SkinnedMesh,
  Vector3,
  type Object3D,
} from 'three/webgpu';
import { payrollScene } from '../src/frontier/world/payroll';
import type { FrontierContext } from '../src/frontier/types';
import { payrollContact, strokeAmount } from '../src/frontier/flow/payrollContact';
import {
  startBooking,
  payrollYard,
  focusedPayrollActions,
  intakeCase,
  newPayroll,
  stepPayroll,
  warehouseLoad,
  yardLots,
} from '../src/sim/payroll';

afterEach(() => vi.unstubAllGlobals());

// The only stand-ins are the DOM and the physical endpoints. Run the same
// camera projection, input controller and action graph as a live journey.
function scene(entry: 'records' | 'trade' = 'trade', elapsed?: number) {
  const nodes: HTMLButtonElement[] = [];
  vi.stubGlobal('innerHeight', 720);
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('document', {
    createElement: () => ({
      style: { setProperty() {} },
      dataset: {},
      classList: { add() {}, remove() {}, toggle() {} },
      append() {},
      firstElementChild: {},
      setPointerCapture() {},
      hasPointerCapture() {
        return false;
      },
    }),
  });
  const camera = new PerspectiveCamera(55, 1280 / 720, 0.1, 100);
  camera.position.z = 6;
  camera.updateMatrixWorld();
  const s = newPayroll(entry, 4, undefined, false, 'guard');
  if (elapsed !== undefined) startBooking(s, elapsed);
  let position = intakeCase(s);
  const hands = {};
  const draw = {
    hands,
    anchor(_: string, _lot: number, a: Vector3, b: Vector3) {
      a.set(0, 0, 0);
      b.set(1, 0, 0);
    },
  };
  const commit = vi.fn(({ key }) => stepPayroll(s, position, 0, key));
  const panel = { append: (node: HTMLButtonElement) => nodes.push(node) };
  const control = payrollContact(
    panel as unknown as HTMLElement,
    camera,
    draw as unknown as Parameters<typeof payrollContact>[2],
    commit,
    () => {},
  );
  function update(p = position) {
    position = p;
    control.update(s, focusedPayrollActions(s, p), 1 / 60);
  }
  update();
  function grip(work: string) {
    const node = nodes.find((n) => !n.hidden && n.dataset.work === work)!;
    const event = (amount: number) =>
      ({
        button: 0,
        pointerId: 3,
        isPrimary: true,
        clientX: amount * Number(node.dataset.dx),
        clientY: amount * Number(node.dataset.dy),
        preventDefault() {},
        stopPropagation() {},
      }) as PointerEvent;
    node.onpointerdown!(event(0));
    return {
      move(amount: number) {
        node.onpointermove!(event(amount));
        update();
      },
      release(amount: number) {
        node.onpointerup!(event(amount));
        update();
      },
      lose() {
        node.onlostpointercapture!(event(1));
      },
    };
  }
  function pull(work: string) {
    const g = grip(work);
    g.move(1);
    g.release(1);
  }
  return { control, hands, s, commit, grip, pull, update };
}

test('a click, wrong direction, short stroke, reversal, capture loss or walking away leaves custody untouched', () => {
  const { grip, s, commit, hands, update } = scene();
  for (const amount of [0, -1, 0.72, 1]) grip('take').release(amount);
  let g = grip('take');
  g.move(1);
  expect(hands).toMatchObject({ stroke: { work: 'take', amount: 1 } });
  g.move(0.2);
  g.release(0.2);
  g = grip('take');
  g.move(1);
  g.lose();
  g.release(1);
  g = grip('take');
  g.move(1);
  update(warehouseLoad);
  g.release(1);
  expect(commit).not.toHaveBeenCalled();
  expect(s.caseOwner).toBe('intake');
  expect(hands).toMatchObject({ stroke: undefined });
  expect(strokeAmount(120, 96, 120, 0)).toBe(0);
});

test('quiet checks and a cancelled reseal cost nothing, releasing the seal pays once', () => {
  const { pull, grip, s, update, control } = scene();
  pull('take');
  expect(s.caseOwner).toBe('player');
  update(yardLots[1]);
  pull('read');
  expect(s.brokenLots ?? 0).toBe(0);
  expect(s.inspectedLots).toBe(2);
  update(warehouseLoad);
  pull('read');
  pull('lift');
  const g = grip('seal');
  g.move(1);
  control.cancel();
  g.release(1);
  expect(s.load).toBe('open');
  expect(s.gold).toBe(4);
  pull('seal');
  expect(s.load).toBe('passage');
  expect(s.freed).toBe(true);
  expect(s.gold).toBe(2);
});

test('a keyboard grip requires steering, escape cancels, proof preserves the purse', () => {
  const { control, update, s, commit } = scene('records');
  const steer = () => {
    control.press('KeyE');
    control.press('ArrowRight');
    for (let i = 0; i < 50; i++) update();
    control.release('ArrowRight');
  };
  control.press('KeyE');
  control.release('KeyE');
  steer();
  control.press('Escape');
  control.release('KeyE');
  expect(commit).not.toHaveBeenCalled();
  steer();
  control.release('KeyE');
  update(warehouseLoad);
  steer();
  control.release('KeyE');
  update();
  steer();
  control.release('KeyE');
  expect(s.load).toBe('evidence');
  expect(s.gold).toBe(4);
  expect(s.freed).toBe(false);
});

test('real grip previews move the held case, lid and docket and unwind without changing the outcome', () => {
  const scene = new Scene();
  const s = newPayroll('trade', 4, undefined, false, 'guard');
  const desk = intakeCase(s);
  const position = new Vector3(desk.x, 0, desk.z + 0.9);
  const draw = payrollScene({
    scene,
    commander: { position, mounted: true },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const settle = () => {
    for (let i = 0; i < 30; i++) draw(s, 1 / 60);
  };
  const a = new Vector3(),
    b = new Vector3();
  draw(s, 0);
  draw.anchor('take', -1, a, b);
  const from = a.clone();
  expect(a.distanceTo(position)).toBeLessThan(2);
  draw.hands.stroke = { work: 'take', lot: -1, amount: 1 };
  settle();
  draw.anchor('take', -1, a, b);
  expect(a.distanceTo(from)).toBeGreaterThan(0.09);
  expect(s.caseOwner).toBe('intake');
  draw.hands.stroke = undefined;
  stepPayroll(s, desk, 0, 'KeyE');
  position.set(warehouseLoad.x, 0, warehouseLoad.z + 1);
  settle();
  const lid = scene.getObjectByName('WeaponsLid')!;
  draw.hands.stroke = { work: 'lift', lot: 0, amount: 0.89 };
  settle();
  expect(lid.rotation.x).toBeLessThan(-0.4);
  expect(s.load).toBe('sealed');
  draw.hands.stroke = undefined;
  settle();
  expect(lid.rotation.x).toBeCloseTo(0);
  stepPayroll(s, warehouseLoad, 0, 'KeyE');
  settle();
  draw.anchor('match', 0, a, b);
  const gap = a.distanceTo(b);
  expect(scene.getObjectByName('PrisonList')!.visible).toBe(true);
  draw.hands.stroke = { work: 'match', lot: 0, amount: 1 };
  settle();
  draw.anchor('match', 0, a, b);
  expect(a.distanceTo(b)).toBeLessThan(gap - 0.28);
  draw.hands.stroke = { work: 'seal', lot: 0, amount: 1 };
  settle();
  expect(lid.rotation.x).toBeGreaterThan(-0.5);
  expect(s.load).toBe('open');
  expect(s.gold).toBe(4);
  draw.hands.stroke = undefined;
  settle();
  expect(lid.rotation.x).toBeLessThan(-1.6);
});

test('each loader keeps the wiper in the palm, even on the back of a broken lid', () => {
  const scene = new Scene();
  const s = newPayroll('trade', 4, undefined, false, 'guard');
  const position = new Vector3();
  const draw = payrollScene({
    scene,
    commander: { position, mounted: false },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  const palm = (arm: Object3D) => arm.localToWorld(new Vector3(0, -0.319, 0.084));
  const arms = [
    scene.getObjectByName('PorterPaperArm')!,
    ...scene.getObjectsByProperty('name', 'LoaderClothArm'),
  ];
  const lids = [
    scene.getObjectByName('WeaponsLid')!,
    ...scene.getObjectsByProperty('name', 'WarehouseLid'),
  ];
  draw(s, 0);
  for (const lot of [0, 1, 2, 1, 2]) {
    const point = yardLots[lot];
    position.set(point.x, 0, point.z + 1);
    const open = !!((s.brokenLots ?? 0) & (1 << lot));
    draw(s, 0.45);
    const handle = lids[lot].getObjectByName('WarehouseHandle');
    const wrist = arms[lot].parent!.parent!.parent!.getObjectByName('LoaderForearm');
    for (const amount of [0, 0.5, 1, 0.32, 1]) {
      draw.hands.stroke = { work: 'read', lot, amount };
      for (let i = 0; i < 26; i++) {
        draw(s, 1 / 60);
        if (open)
          expect(palm(wrist!).distanceTo(handle!.getWorldPosition(new Vector3()))).toBeLessThan(
            0.025,
          );
        expect(
          palm(arms[lot]).distanceTo(
            scene.getObjectByName('ClothGrip')!.getWorldPosition(new Vector3()),
          ),
        ).toBeLessThan(0.001);
      }
      const cloth = scene.getObjectByName('StampCloth')!;
      const pad = lids[lot].worldToLocal(cloth.getWorldPosition(new Vector3()));
      const mark = new Vector3(-0.24 + 0.48 * amount, open ? -0.064 : 0.064, 0.34);
      expect(pad.distanceTo(mark), JSON.stringify({ lot, open, amount, pad })).toBeLessThan(0.012);
    }
    const cloth = scene.getObjectByName('StampCloth')!;
    draw.hands.stroke = undefined;
    for (let i = 0; i < 16; i++) {
      draw(s, 1 / 60);
      if (cloth.visible)
        expect(
          palm(arms[lot]).distanceTo(
            scene.getObjectByName('ClothGrip')!.getWorldPosition(new Vector3()),
          ),
        ).toBeLessThan(0.001);
    }
    expect(cloth.visible).toBe(false);
    if (lot === 2) s.brokenLots = 6;
  }
});

test('comparison keeps both arms seated through reversal and return while only Veyra’s body turns', () => {
  const scene = new Scene();
  const body = new Group(),
    model = new SkinnedMesh(),
    hand = new Bone();
  hand.name = 'RightHand';
  model.name = 'char1';
  model.skeleton = new Skeleton([hand]);
  body.add(model, hand);
  const s = newPayroll('trade', 4, undefined, false, 'guard');
  const desk = intakeCase(s);
  const position = new Vector3(desk.x, 0, desk.z + 1);
  const commander = { position, mounted: false, heading: -1.5 };
  const draw = payrollScene({
    scene,
    commander,
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext);
  scene.add(body);
  const get = (name: string) => scene.getObjectByName(name)!;
  const frame = () => {
    draw(s, 1 / 60);
    body.rotation.y = commander.heading;
    draw.syncPurse();
  };
  const gap = (arm: string, handle: string) =>
    get(arm)
      .localToWorld(new Vector3(0, -0.319, 0.084))
      .distanceTo(get(handle).getWorldPosition(new Vector3()));
  frame();
  draw.hands.stroke = { work: 'take', lot: -1, amount: 1 };
  for (let i = 0; i < 26; i++) frame();
  expect(body.rotation.y).not.toBe(commander.heading);
  draw.hands.stroke = undefined;
  stepPayroll(s, desk, 0, 'KeyE');
  position.set(warehouseLoad.x, 0, warehouseLoad.z + 1);
  const at = position.clone();
  for (let i = 0; i < 48; i++) frame();
  expect(body.rotation.y).toBe(commander.heading);
  stepPayroll(s, warehouseLoad, 0, 'KeyE');
  for (let i = 0; i < 28; i++) frame();
  for (const amount of [0, 0.52, 1, 0.18, 1, undefined, 1]) {
    draw.hands.stroke = amount === undefined ? undefined : { work: 'match', lot: 0, amount };
    for (let i = 0; i < 32; i++) {
      frame();
      expect(gap('PorterPaperArm', 'DocketCorner'), JSON.stringify({ amount, i })).toBeLessThan(
        0.025,
      );
      expect(gap('PorterForearm', 'CrateHandle')).toBeLessThan(0.025);
    }
    expect(Math.abs(body.rotation.y)).toBeCloseTo(amount === undefined ? 1.5 : Math.PI);
    expect(commander.heading).toBe(-1.5);
    expect(position).toEqual(at);
  }

  draw.hands.stroke = undefined;
  stepPayroll(s, warehouseLoad, 0, 'KeyE');
  expect(s.load).toBe('evidence');
  for (let i = 0; i < 55; i++) {
    frame();
    expect(gap('PorterPaperArm', 'DocketCorner'), 'present ' + i).toBeLessThan(0.025);
    expect(gap('PorterForearm', 'CrateHandle')).toBeLessThan(0.025);
  }
  for (let i = 0; i < 16; i++) frame();
  expect(gap('PorterPaperArm', 'DocketCorner')).toBeGreaterThan(0.25);
});

test('a release requires the escort to receive the entire claim before booking', () => {
  for (const late of [false, true]) {
    const { pull, grip, s, update, control, hands } = scene('trade', 90);
    pull('take');
    update(payrollYard(s).warehouseLoad);
    pull('read');
    pull('lift');
    pull('seal');
    expect(s).toMatchObject({ freed: false, intakeGold: 0, gold: 4 });
    const guard = s.booking!.guard;
    update(guard);
    const cancelled = grip('present');
    cancelled.move(1);
    control.cancel();
    cancelled.release(1);
    expect(s.freed).toBe(false);
    const passing = grip('present');
    passing.move(1);
    expect(hands).toMatchObject({ stroke: { work: 'present', amount: 1 } });
    if (late) {
      stepPayroll(s, guard, 10);
      update();
    }
    passing.release(1);
    expect(s.freed).toBe(!late);
    expect(s.gold).toBe(late ? 4 : 2);
  }
});
