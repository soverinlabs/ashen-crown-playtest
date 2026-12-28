import { districtX, districtZ } from '../src/sim/intake-road';
import { Box3, DoubleSide, MeshBasicMaterial, Raycaster, Triangle, Vector3 } from 'three/webgpu';
import { expect, test } from 'vitest';
import { Carving } from '../src/frontier/world/paint';
import { routeStructures, routeSurfaces } from '../src/frontier/world/routeCraft';
import { valleyGrid } from '../src/frontier/world/valley';
import { intakeDesk, warehouseGate, yardLots } from '../src/sim/payroll';

const ground = valleyGrid(undefined).heightAt;
function route(build: typeof routeStructures) {
  const c = new Carving();
  build(c, ground);
  return c.mesh(new MeshBasicMaterial({ side: DoubleSide }));
}
const overhead = route(routeStructures);
const underfoot = route(routeSurfaces);

function headroom(x: number, z: number) {
  const origin = new Vector3(x, ground(x, z) + 0.27, z);
  const hit = new Raycaster(origin, new Vector3(0, 1, 0), 0, 9).intersectObject(overhead)[0];
  return hit ? hit.distance + 0.27 : Infinity;
}

test('a deep vault ties the towers together above the full wagon path', () => {
  const samples: number[] = [];
  for (const z of [-145.91, -145.1, -144.26]) {
    for (let i = -11; i <= 11; i++) samples.push(headroom(-190 + i * 0.21, z));
  }
  expect(Math.max(...samples)).toBeLessThan(5.3);
  expect(Math.min(...samples)).toBeGreaterThan(3.1);
  // Sight from either approach under the winch to the prisoner.
  for (const side of [-1, 1]) {
    const from = new Vector3(-190, ground(-190, -145.1) + 1.75, -145.1 + 8 * side);
    expect(
      new Raycaster(from, new Vector3(0, 0, -side), 0, 16).intersectObject(overhead),
    ).toHaveLength(0);
  }
  if (process.env.RIVERSIDE_AUDIT)
    console.log('Vault min and max', Math.min(...samples), Math.max(...samples));
});

test('the freight lintel and drying shade have mounted clearance', () => {
  const samples: number[] = [];
  for (let i = -7; i <= 7; i++) {
    samples.push(headroom(warehouseGate.x + i * 0.22, warehouseGate.z + 0.118));
    samples.push(
      headroom(districtX + warehouseGate.x + i * 0.22, districtZ + warehouseGate.z + 0.118),
    );
    samples.push(headroom(-199.05, 9.375 + i * 0.19));
  }
  expect(samples.filter(Number.isFinite).length).toBeGreaterThanOrEqual(42);
  expect(Math.min(...samples)).toBeGreaterThan(3.17);
  if (process.env.RIVERSIDE_AUDIT) console.log('Yard and rows min', Math.min(...samples));
});

test('hands, movable cargo and clerk retain their own clear work areas', () => {
  for (const mesh of [underfoot, overhead]) {
    const points = mesh.geometry.getAttribute('position');
    const index = mesh.geometry.index!;
    const triangle = new Triangle();
    const bounds = new Box3();
    const anchors = [intakeDesk, ...yardLots].flatMap(({ x, z }) => [
      new Vector3(x, 0, z),
      new Vector3(x + districtX, 0, z + districtZ),
    ]);
    const min = anchors.map(() => Infinity);
    // Bound each projected face. Long planks can cross a reserved circle
    // even if none of their corners fall inside it.
    for (let i = 0; i < index.count; i += 3) {
      triangle.setFromAttributeAndIndices(
        points,
        index.getX(i),
        index.getX(i + 1),
        index.getX(i + 2),
      );
      triangle.a.y = triangle.b.y = triangle.c.y = 0;
      bounds.setFromPoints([triangle.a, triangle.b, triangle.c]);
      for (const [j, anchor] of anchors.entries()) {
        min[j] = Math.min(min[j], bounds.distanceToPoint(anchor));
      }
    }
    expect(Math.min(...min)).toBeGreaterThanOrEqual(1.5);
    if (process.env.RIVERSIDE_AUDIT) console.log('Desk and lots min', min);
  }
});

test('the register threshold, freight frontage and lane end follow the ground', () => {
  for (const [x, z] of [
    [-201.17, -140.91],
    [-207, -133.52],
    [-211.32, -136.02],
  ]) {
    const hit = new Raycaster(
      new Vector3(x, ground(x, z) + 0.25, z),
      new Vector3(0, -1, 0),
      0,
      0.4,
    ).intersectObject(underfoot)[0];
    expect(hit?.distance).toBeCloseTo(0.223, 2);
  }
});

test('the worn surfaces follow the valley, with stable cutaway sections on reload', () => {
  const points = underfoot.geometry.getAttribute('position');
  let worst = 0;
  for (let i = 0; i < points.count; i++) {
    worst = Math.max(worst, Math.abs(points.getY(i) - ground(points.getX(i), points.getZ(i))));
  }
  expect(worst).toBeLessThan(0.06);
  let bytes = 0;
  for (const [mesh, build] of [
    [underfoot, routeSurfaces],
    [overhead, routeStructures],
  ] as const) {
    const next = route(build);
    for (const key of ['position', 'color', 'roof', 'normal']) {
      const a = mesh.geometry.getAttribute(key).array;
      bytes += a.byteLength;
      expect(a).toEqual(next.geometry.getAttribute(key).array);
    }
    bytes += mesh.geometry.index!.array.byteLength;
  }
  if (process.env.RIVERSIDE_AUDIT) console.log('Isolated route geometry bytes', bytes);
});
