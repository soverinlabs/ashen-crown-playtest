import { Box3, Frustum, Matrix4, type Mesh, Uint32BufferAttribute, Vector3 } from 'three/webgpu';

export function bands(mesh: Mesh, count: number, region: (vertex: number) => number) {
  const { geometry } = mesh;
  const positions = geometry.attributes.position;
  const indices = geometry.index!;
  const point = new Vector3();
  const cells = Array.from({ length: count }, () => ({ bounds: new Box3(), start: 0, size: 0 }));
  for (let offset = 0; offset < indices.count; offset += 3)
    cells[region(indices.getX(offset))].size += 3;
  let start = 0;
  for (const cell of cells) {
    cell.start = start;
    start += cell.size;
    cell.size = 0;
  }
  const strip = new Uint32Array(indices.count * 2);
  for (let offset = 0; offset < indices.count; offset += 3) {
    const cell = cells[region(indices.getX(offset))];
    for (let corner = 0; corner < 3; corner++) {
      const vertex = indices.getX(offset + corner);
      strip[cell.start + cell.size++] = vertex;
      cell.bounds.expandByPoint(point.fromBufferAttribute(positions, vertex));
    }
  }
  strip.copyWithin(indices.count, 0, indices.count);
  geometry.setIndex(new Uint32BufferAttribute(strip, 1));
  geometry.setDrawRange(0, indices.count);
  const projection = new Matrix4(),
    previous = new Matrix4(),
    view = new Frustum();
  mesh.onBeforeRender = (_, __, camera) => {
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (previous.equals(projection)) return;
    previous.copy(projection);
    view.setFromProjectionMatrix(projection, camera.coordinateSystem);
    let longest = 0,
      run = 0,
      begin = 0,
      prefix = 0;
    for (const cell of cells) {
      if (!cell.size) continue;
      if (view.intersectsBox(cell.bounds)) run = 0;
      else {
        if (run === cell.start) prefix += cell.size;
        run += cell.size;
        if (run > longest) {
          longest = run;
          begin = cell.start + cell.size;
        }
      }
    }
    if (run + prefix > longest) {
      longest = Math.min(indices.count, run + prefix);
      begin = prefix;
    }
    // WebGPU skips zero instances, but still submits a zero-length index range.
    mesh.count = longest === indices.count ? 0 : 1;
    geometry.setDrawRange(begin, indices.count - longest);
  };
}
