import { DoubleSide, Raycaster, Vector3 } from 'three/webgpu';
import { expect, it } from 'vitest';
import { Solids } from '../src/frontier/ride/solids';
import { kitchenSolids, kitchenWindows } from '../src/frontier/world/kitchen';
import { Carving } from '../src/frontier/world/paint';

it('leaves the kitchen step clear with both cancellations visible from the entrance', () => {
  const grid = new Solids({ heightAt: () => 0 });
  kitchenSolids(grid, 0);
  const batch = new Carving();
  batch.at([-259, 0, 8.5], Math.PI);
  kitchenWindows(batch);
  const mesh = batch.mesh();
  mesh.material.side = DoubleSide;
  grid.walls(mesh);
  const eye = new Vector3(-256.85, 1.64, 4.59);
  expect(grid.free(eye.x, eye.z, 0.32, 0)).toBe(true);
  expect(grid.free(-256.54, 5.25, 0.32, 0)).toBe(true);
  for (const side of [-1, 1]) {
    const line = new Vector3(-257.383 - side * 0.073, 1.544 + side * 0.023, 5.746 - side * 0.004);
    const sight = new Raycaster(eye, line.clone().sub(eye).normalize());
    const [front] = sight.intersectObject(mesh);
    expect(front.point.distanceTo(line)).toBeLessThan(0.002);
    const color = mesh.geometry.getAttribute('color');
    const vertex = front.face!.a;
    expect(color.getX(vertex)).toBeGreaterThan(5 * color.getY(vertex));
  }
});
