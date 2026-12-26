import { expect, test, vi } from 'vitest';
import { Scene, Vector3 } from 'three/webgpu';
import { prepareRouteScenery } from '../src/frontier/flow/payroll';
import { payrollScene, preparePayroll } from '../src/frontier/world/payroll';
import { Solids } from '../src/frontier/ride/solids';
import type { FrontierContext } from '../src/frontier/types';
import { newPayroll } from '../src/sim/payroll';
import { newRoute } from '../src/sim/route-operation';

test('preloaded route scenery stays inert until each part enters play', () => {
  const scene = new Scene();
  const solids = new Solids({ heightAt: () => 0 });
  const add = vi.spyOn(solids, 'add');
  const ctx = {
    scene,
    commander: { position: new Vector3(), mounted: true },
    terrain: { heightAt: () => 0, solids },
  } as unknown as FrontierContext;
  const activate = prepareRouteScenery(ctx);
  const fixtures = add.mock.results.map(({ value }) => value);
  expect(fixtures.length).toBeGreaterThan(0);
  expect(fixtures.every((hit) => !hit.active)).toBe(true);
  expect(solids.civilians).toHaveLength(0);
  expect(scene.children.every((part) => !part.visible)).toBe(true);
  expect(scene.getObjectByName('SouthHollowRoad')).toBeUndefined();

  const site = preparePayroll(ctx);
  for (const name of ['CrossroadsMarcus', 'BellRope', 'CargoHarness']) {
    expect(scene.getObjectByName(name)).toBeUndefined();
    expect(site.getObjectByName(name)).toBeDefined();
  }
  const road = site.getObjectByName('SouthHollowRoad');
  expect(road?.visible).toBe(false);
  expect(site.getObjectByName('WatchWarehouseContact')).toBeDefined();
  payrollScene(ctx);
  expect(scene.getObjectByName('WatchWarehouseContact')).toBeUndefined();
  const { drawGate, drawRoute } = activate();
  for (const name of ['CrossroadsMarcus', 'BellRope', 'CargoHarness'])
    expect(scene.getObjectByName(name)).toBe(site.getObjectByName(name));
  expect(scene.getObjectByName('SouthHollowRoad')).toBe(road);
  expect(road?.visible).toBe(true);
  expect(solids.nearest(-159, -18, 0.2)).toBeDefined();
  drawRoute(undefined, 0);
  expect(scene.getObjectByName('RouteStations')?.visible).toBe(false);
  expect(scene.getObjectByName('HollowGate')?.visible).toBe(false);
  expect(solids.civilians).toHaveLength(0);
  drawGate(0, null, 0);
  drawRoute(newRoute({ ...newPayroll('expose', 4), load: 'evidence' }), 0);
  expect(scene.getObjectByName('RouteStations')?.visible).toBe(true);
  expect(scene.getObjectByName('HollowGate')?.visible).toBe(true);
  expect(solids.civilians).toHaveLength(6);
  expect(solids.civilians).toContain(scene.getObjectByName('RoadInspector')!.position);
  expect(fixtures.every((hit) => hit.active)).toBe(true);
  expect(add).toHaveBeenCalledTimes(fixtures.length);
});
