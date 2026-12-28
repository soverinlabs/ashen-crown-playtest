import {
  DirectionalLight,
  Frustum,
  Matrix4,
  Sphere,
  type Camera,
  type InstancedBufferAttribute,
  type InstancedMesh,
  type Scene,
} from 'three/webgpu';

// A tile can span multiple towns. Keep its full bounds and collision data,
// but only submit houses in the camera or the sun's shadow volume.
export function houseView(scene: Scene, camera: Camera, meshes: InstancedMesh[]) {
  const sun = scene.children.find(
    (o): o is DirectionalLight => o instanceof DirectionalLight && o.castShadow,
  );
  const view = new Frustum(),
    shade = new Frustum(),
    matrix = new Matrix4();
  const batches = meshes.map((mesh) => {
    const bounds: Sphere[] = [],
      order: number[] = [];
    let total = 0;
    const streams: { attribute: InstancedBufferAttribute; source: Float32Array }[] = [];
    return {
      refresh() {
        total = mesh.count;
        for (const { attribute } of streams) attribute.clearUpdateRanges();
        if (total < 3) return;
        const { geometry } = mesh;
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        if (!streams.length) {
          for (const attribute of [
            mesh.instanceMatrix,
            mesh.instanceColor,
            geometry.getAttribute('roofFinish') as InstancedBufferAttribute,
          ]) {
            if (attribute)
              streams.push({ attribute, source: new Float32Array(attribute.array.length) });
          }
        }
        for (const { attribute, source } of streams) {
          source.set(attribute.array.subarray(0, total * attribute.itemSize));
        }
        for (let i = 0; i < total; i++) {
          mesh.getMatrixAt(i, matrix);
          (bounds[i] ??= new Sphere()).copy(geometry.boundingSphere!).applyMatrix4(matrix);
          order[i] = i;
        }
      },
      draw() {
        if (total < 3) return;
        let count = 0,
          dirty = false;
        for (let i = 0; i < total; i++) {
          if (!view.intersectsSphere(bounds[i]) && !(sun && shade.intersectsSphere(bounds[i])))
            continue;
          if (order[count] !== i) {
            dirty = true;
            order[count] = i;
            for (const { attribute, source } of streams) {
              const n = attribute.itemSize;
              for (let j = 0; j < n; j++) attribute.array[count * n + j] = source[i * n + j];
            }
          }
          count++;
        }
        if (count > mesh.count) dirty = true;
        mesh.visible = count > 0;
        mesh.count = count;
        if (dirty)
          for (const { attribute } of streams) {
            attribute.clearUpdateRanges();
            attribute.addUpdateRange(0, count * attribute.itemSize);
            attribute.needsUpdate = true;
          }
      },
    };
  });
  scene.onBeforeRender = (_, __, active) => {
    if (active !== camera) return;
    view.setFromProjectionMatrix(
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem,
      camera.reversedDepth,
    );
    if (sun) {
      // ShadowNode updates later. Do not move the cached shadow between refreshes.
      const lens = sun.shadow.camera;
      matrix
        .identity()
        .lookAt(sun.position, sun.target.position, lens.up)
        .setPosition(sun.position)
        .invert();
      shade.setFromProjectionMatrix(
        matrix.premultiply(lens.projectionMatrix),
        lens.coordinateSystem,
        lens.reversedDepth,
      );
    }
    for (const batch of batches) batch.draw();
  };
  return () => {
    for (const batch of batches) batch.refresh();
  };
}
