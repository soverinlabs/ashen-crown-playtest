import { expect, test, vi } from 'vitest';
import {
  DirectionalLight,
  Group,
  Mesh,
  PerspectiveCamera,
  Scene,
  Texture,
  Vector3,
} from 'three/webgpu';
import { loadingPass, warmBeforeRelief } from '../src/frontier/ride/loading-pass';
import { Solids } from '../src/frontier/ride/solids';
import type { Frame, FrontierContext } from '../src/frontier/types';
import * as faces from '../src/frontier/world/faces';
import { harborOperation, prepareHarbor } from '../src/frontier/world/harbor-operation';
import {
  payWagon,
  payrollScene,
  preparePayroll,
  streetLedger,
  streetPayroll,
} from '../src/frontier/world/payroll';
import { atmosphere } from '../src/frontier/world/light';
import { relief } from '../src/frontier/world/relief';
import { harborSites, newHarbor } from '../src/sim/harbor-operation';
import { newEvidence, serviceNumber, discoverEvidence } from '../src/sim/ardea-evidence';
import { newPayroll, serviceSlip, yardLots } from '../src/sim/payroll';
import { newRoute } from '../src/sim/route-operation';
import { newSignal } from '../src/sim/south-hollow';

test('loading leaves the street intact until the convoy and command each take over', () => {
  const scene = new Scene();
  const opening = new Group(),
    jailer = new Group(),
    oldHelmet = new Group();
  oldHelmet.name = 'StreetHeadwear';
  jailer.position.y = 1.48;
  jailer.add(oldHelmet);
  opening.add(jailer);
  scene.add(opening);
  const solids = new Solids({ heightAt: () => 0 });
  const add = vi.spyOn(solids, 'add');
  const portraits = vi.spyOn(faces, 'streetFaces').mockReturnValue({ jailer });
  const ctx = {
    scene,
    commander: { position: new Vector3(-254, 0, 0), mounted: true },
    terrain: { heightAt: () => 0, solids },
  } as unknown as FrontierContext;
  try {
    const payroll = preparePayroll(ctx);
    const harbor = prepareHarbor(ctx);
    const pass = loadingPass(scene);
    pass.queue(payroll, harbor);
    pass.draw(() => {
      expect(scene.getObjectByName('Payroll')).toBe(payroll);
      expect(scene.getObjectByName('HarborBerth')).toBe(harbor);
      for (const stage of [payroll, harbor]) {
        let meshes = 0,
          submitted = 0;
        stage.traverse((part) => {
          if (part instanceof Mesh) meshes++;
        });
        stage.traverseVisible((part) => {
          if (part instanceof Mesh && !part.frustumCulled) submitted++;
        });
        expect(meshes).toBeGreaterThan(0);
        expect(submitted).toBe(meshes);
      }
    });
    pass.draw(() => expect(scene.children).toEqual([opening]));
    expect(scene.children).toEqual([opening]);
    expect(jailer.parent).toBe(opening);
    expect(oldHelmet.parent).toBe(jailer);
    expect(ctx.payrollTime).toBeUndefined();
    expect(add).not.toHaveBeenCalled();

    opening.removeFromParent();
    const convoy = payrollScene(ctx);
    expect(scene.getObjectByName('Payroll')).toBe(payroll);
    const state = newPayroll();
    convoy(state, 0);
    const guard = scene.getObjectByName('PrisonGuard')!;
    expect(guard.getObjectById(jailer.id)).toBe(jailer);
    expect(oldHelmet.parent).toBeNull();
    expect(jailer.children.filter((m) => m.name === 'StreetHeadwear')).toHaveLength(1);
    expect(add.mock.calls.filter(([kind]) => kind === 'crate')).toEqual(
      yardLots.map(({ x, z }) => ['crate', x - 0.32, z, 0.42, 0.93, x + 0.32, z]),
    );

    const draw = harborOperation(ctx);
    expect(scene.getObjectByName('HarborBerth')).toBeUndefined();
    const route = newRoute({ ...newPayroll('expose', 4), load: 'evidence' });
    route.result = 'watch';
    route.pass = 'escort';
    const battle = newHarbor({ ...newSignal(route), outcome: 'both' }, true);
    draw(battle, 0);
    const berth = scene.getObjectByName('HarborBerth')!;
    expect(berth).toBe(harbor);
    expect(berth.visible).toBe(true);
    expect(berth.getObjectById(jailer.id)).toBeUndefined();
    draw(undefined, 0);
    expect(berth.visible).toBe(false);
    draw(battle, 0);
    expect(scene.getObjectByName('HarborBerth')).toBe(berth);
    expect(berth.visible).toBe(true);
  } finally {
    portraits.mockRestore();
    add.mockRestore();
  }
});

test('a failed warm-up restores visibility and culling and leaves live stages alone', () => {
  const scene = new Scene();
  const pass = loadingPass(scene);
  const stage = new Group(),
    live = new Group();
  const hidden = new Mesh(),
    alwaysDrawn = new Mesh();
  hidden.visible = false;
  alwaysDrawn.frustumCulled = false;
  stage.position.set(7, 2, -86);
  stage.add(hidden, alwaysDrawn);
  pass.queue(stage, live);
  scene.add(live);
  live.visible = false;
  expect(() =>
    pass.draw(() => {
      expect(hidden.visible).toBe(true);
      expect(hidden.frustumCulled).toBe(false);
      expect(live.visible).toBe(false);
      throw Error('failed render');
    }),
  ).toThrow('failed render');
  expect(scene.children).toEqual([live]);
  expect(stage.parent).toBeNull();
  expect(stage.position.toArray()).toEqual([7, 2, -86]);
  expect(hidden.visible).toBe(false);
  expect(hidden.frustumCulled).toBe(true);
  expect(alwaysDrawn.frustumCulled).toBe(false);
  pass.draw(() => expect(scene.children).toEqual([live]));
});

test('the covered quay gets the first shadow update before relief renders either preview', async () => {
  const scene = new Scene(),
    camera = new PerspectiveCamera();
  const position = new Vector3(-255, 4, 0);
  const frames = new Set<Frame>();
  const stage = new Group();
  const previews: boolean[] = [];
  const ctx = {
    scene,
    camera,
    quality: 'high',
    commander: { position },
    terrain: { island: { altitude: 5, local: true }, heightAt: () => 4 },
    sim: { year: { tick: 0, household: {}, seasonSeconds: 480 }, alpha: 0, speed: 1, onTick() {} },
    on() {},
    frame(fn: Frame) {
      frames.add(fn);
      return () => frames.delete(fn);
    },
    renderer: {
      render() {
        previews.push(!!stage.parent);
        expect(ctx.shadowFocus).toBeUndefined();
      },
    },
  } as unknown as FrontierContext;
  atmosphere(ctx);
  const sun = scene.children.find((o) => o instanceof DirectionalLight)!;
  const pass = loadingPass(scene);
  pass.queue(stage);
  warmBeforeRelief(ctx, () =>
    pass.draw(() => {
      expect(previews).toHaveLength(0);
      expect(stage.parent).toBe(scene);
      expect(sun.shadow.needsUpdate).toBe(true);
      scene.updateMatrixWorld(true);
      sun.shadow.updateMatrices(sun);
      for (const { x, z } of Object.values(harborSites)) {
        expect(sun.shadow.getFrustum().containsPoint(new Vector3(x, 2, z))).toBe(true);
      }
      sun.shadow.needsUpdate = false;
    }),
  );
  const map = Promise.resolve(new Texture());
  relief(ctx, map);
  await map;
  for (const fn of frames) fn(0, 0);
  expect(previews).toEqual([false, false]);
  expect(camera.layers.mask).toBe(1);
  expect(camera.position.toArray()).toEqual([0, 0, 0]);
  for (const fn of frames) fn(1 / 60, 1 / 60);
  expect(sun.shadow.needsUpdate).toBe(true);
  expect(sun.target.position.distanceTo(position.clone().setY(7))).toBeLessThan(0.04);
});

test('the crew are the same people in the same places before and after a purse grab', () => {
  const scene = new Scene();
  const opening = new Group();
  const ctx = {
    scene,
    commander: { position: new Vector3(-255, 0, 2), mounted: false },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext;
  scene.add(opening);
  const s = newPayroll(undefined, 4, undefined, true, undefined, {
    travel: 1.2,
    across: 1.14,
    yaw: 0,
  });
  const wages = payWagon().body;
  wages.position.set(s.wagon.x, 0.5, s.wagon.z);
  wages.rotation.y = Math.PI / 2;
  opening.add(wages);
  const place = streetPayroll(ctx, opening, s, wages);
  place(45);
  const crew = ['Tomas', 'PayDriver', 'PayClerk', 'PayEscort'].map((name) => {
    const root = opening.getObjectByName(name)!;
    return { root, position: root.getWorldPosition(new Vector3()) };
  });
  opening.removeFromParent();
  payrollScene(ctx)(s, 0);
  for (const { root, position } of crew) {
    expect(scene.getObjectByName(root.name)).toBe(root);
    expect(root.getWorldPosition(new Vector3()).distanceTo(position)).toBeLessThan(0.001);
  }
});
test('the intake desk stays in the street with its original collision when command begins', () => {
  const scene = new Scene();
  const opening = new Group();
  const ctx = {
    scene,
    commander: { position: new Vector3(-230, 0, 1), mounted: false },
    terrain: { heightAt: () => 0 },
  } as unknown as FrontierContext;
  const grid = (ctx.terrain.solids = new Solids(ctx.terrain));
  scene.add(opening);
  const evidence = newEvidence();
  discoverEvidence(evidence, 'kitchen', serviceNumber);
  const state = newPayroll('expose', 4, evidence);
  streetLedger(ctx, opening, evidence);
  const desk = opening.getObjectByName('IntakeLedger')!;
  const position = desk.getWorldPosition(new Vector3());
  const obstacle = grid.nearest(serviceSlip.x, serviceSlip.z, 0.32);
  expect(obstacle?.kind).toBe('crate');
  opening.removeFromParent();
  payrollScene(ctx)(state, 0);
  expect(scene.getObjectByName('IntakeLedger')).toBe(desk);
  expect(desk.getWorldPosition(new Vector3())).toEqual(position);
  expect(grid.nearest(serviceSlip.x, serviceSlip.z, 0.32)).toBe(obstacle);
});
