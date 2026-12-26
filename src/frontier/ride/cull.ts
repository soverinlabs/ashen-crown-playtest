import {
  DynamicDrawUsage,
  Frustum,
  Matrix4,
  Sphere,
  Vector3,
  type InstancedMesh,
  type BufferAttribute,
} from 'three/webgpu';
import type { FrontierContext } from '../types';

// Keep stable source slots for persistence and collision. Only compact the GPU-facing prefix.
export function culling(ctx: FrontierContext, batches: InstancedMesh[]) {
  const frustum = new Frustum(),
    matrix = new Matrix4(),
    eye = new Vector3(Infinity, 0, 0),
    direction = new Vector3(),
    last = new Vector3();
  const data = batches.map((mesh) => {
    // Upload transforms and tints with the repacked roof data in the same frame.
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.instanceColor?.setUsage(DynamicDrawUsage);
    const fields = [
      mesh.instanceMatrix,
      mesh.instanceColor,
      mesh.geometry.getAttribute('roof'),
      mesh.geometry.getAttribute('root'),
    ].filter(Boolean) as BufferAttribute[];
    const buffers = fields.map((attr) => ({
      attr,
      source: attr.array.slice(),
      range: { start: 0, count: 0 },
    }));
    mesh.frustumCulled = false;
    const bounds = Array.from({ length: mesh.count }, (_, i) => {
      mesh.getMatrixAt(i, matrix);
      const p = new Vector3().setFromMatrixPosition(matrix);
      const h = Math.hypot(matrix.elements[4], matrix.elements[5], matrix.elements[6]);
      const tree = !!mesh.geometry.attributes.roof;
      if (tree) p.y += h * 0.48;
      // Include a margin for shadows and camera travel between refreshes.
      return new Sphere(p, tree ? h * 0.78 + 8 : Math.max(4, matrix.getMaxScaleOnAxis() * 1.5 + 3));
    });
    return { mesh, bounds, buffers, hidden: new Set<number>() };
  });
  let dirty = true,
    lastAspect = 0;
  function hide(mesh: InstancedMesh, i: number) {
    data.find((b) => b.mesh === mesh)!.hidden.add(i);
    dirty = true;
  }
  function update() {
    const camera = ctx.camera;
    camera.getWorldDirection(direction);
    if (
      !dirty &&
      lastAspect === camera.aspect &&
      eye.distanceToSquared(camera.position) < 0.36 &&
      last.dot(direction) > 0.99996
    )
      return;
    dirty = false;
    eye.copy(camera.position);
    last.copy(direction);
    lastAspect = camera.aspect;
    frustum.setFromProjectionMatrix(
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem,
    );
    for (const { mesh, bounds, buffers, hidden } of data) {
      let count = 0;
      for (let i = 0; i < bounds.length; i++) {
        if (hidden.has(i) || !frustum.intersectsSphere(bounds[i])) continue;
        for (const { attr, source } of buffers) {
          const size = attr.itemSize;
          for (let k = 0; k < size; k++) attr.array[count * size + k] = source[i * size + k];
        }
        count++;
      }
      mesh.count = count;
      mesh.visible = count > 0;
      for (const { attr, range } of buffers) {
        attr.clearUpdateRanges();
        if (!count) continue;
        // Three's instance wrappers can retain the previous frame's range by reference.
        // Resize it in place so newly visible slots upload on the very first turn.
        range.count = count * attr.itemSize;
        attr.updateRanges.push(range);
        attr.needsUpdate = true;
      }
    }
  }
  return { hide, update };
}
