import { Matrix4, Raycaster, Triangle, Vector2, Vector3, type InstancedMesh } from 'three/webgpu';
import type { FrontierContext } from '../types';
import type { Silk } from './standards';

export const divisions = [46, 24] as const;
export const frays = Array.from({ length: 92 }, (_, index) => ({
  up: index * 5.63,
  depth: 43 - Math.sin(index * 47) * 40,
  drop: index % 5,
}));

function torn(reach: number, height: number) {
  if (reach < 0.89) return false;
  const row = (1 - height) * 512;
  const across = (1 - reach) * 768;
  return frays.some(({ up, depth, drop }) => {
    const along = across / depth;
    const rise = row - up + 3 * along;
    return rise >= 0 && rise < drop * (1 - along);
  });
}

export class ClothPick {
  private raycaster = new Raycaster();
  private cursor = new Vector2();
  private transform = new Matrix4();
  private hit = new Vector3();
  private weights = new Vector3();
  private vertices = Array.from(
    { length: (divisions[0] + 1) * (divisions[1] + 1) },
    () => new Vector3(),
  );

  find(
    ctx: FrontierContext,
    left: number,
    top: number,
    mesh: InstancedMesh,
    picks: (Silk | undefined)[],
    time: number,
  ) {
    const rect = ctx.canvas.getBoundingClientRect();
    this.cursor.set(
      ((left - rect.left) * 2) / rect.width - 1,
      1 - ((top - rect.top) * 2) / rect.height,
    );
    this.raycaster.setFromCamera(this.cursor, ctx.camera);
    const { ray } = this.raycaster;
    const vertices = this.vertices;
    const { index, attributes } = mesh.geometry;
    const { uv, cut, span, signal } = attributes;
    let best = Infinity,
      winner: Silk | undefined;
    for (let slot = 0; slot < mesh.count; slot++) {
      const pick = picks[slot];
      if (!pick) continue;
      mesh.getMatrixAt(slot, this.transform);
      if (ray.distanceSqToPoint(pick[0]) > (this.transform.getMaxScaleOnAxis() * 5 + 1) ** 2)
        continue;
      const horse = cut.getX(slot) > 0,
        moth = cut.getX(slot) < 0,
        bow = cut.getY(slot);
      const stretch = horse ? 4.2 : bow * 1.38;
      const fly = stretch - (stretch + 3.57) * span.getW(slot);
      for (let vertex = 0; vertex < uv.count; vertex++) {
        const reach = uv.getX(vertex),
          height = uv.getY(vertex);
        const phase = reach * 11 - time * 5.4 + signal.getX(slot) + height * 1.93;
        const folds = Math.cos(phase * 1.4 + height * 2.1);
        const snap = Math.sin(phase * 2.6 - time * 4.4) * reach ** 3 * 0.125;
        const billow =
          (Math.sin(phase) * 0.215 +
            Math.sin(phase * 2.13) * 0.054 +
            Math.sin(phase * 0.41) * 0.208) *
            Math.sqrt(reach) +
          snap;
        const tail = Math.max(0, reach - 0.53) * fly;
        const point = vertices[vertex].fromBufferAttribute(attributes.position, vertex);
        point.x += tail;
        point.applyMatrix4(this.transform);
        point.x -= billow * 0.54;
        point.y += snap - reach * (0.41 - Math.sin(phase) * 0.17 - folds * 0.056);
        point.z += billow + tail * folds * 0.091;
      }
      const indices = index!.array;
      for (let face = 0; face < indices.length; face += 3) {
        const first = indices[face],
          second = indices[face + 1],
          third = indices[face + 2];
        const start = vertices[first],
          end = vertices[second],
          tip = vertices[third];
        if (!ray.intersectTriangle(start, end, tip, false, this.hit)) continue;
        const depth = this.hit.distanceToSquared(ray.origin);
        if (depth >= best) continue;
        Triangle.getBarycoord(this.hit, start, end, tip, this.weights);
        const { x, y, z } = this.weights;
        const reach = x * uv.getX(first) + y * uv.getX(second) + z * uv.getX(third);
        const height = x * uv.getY(first) + y * uv.getY(second) + z * uv.getY(third);
        const rim = Math.abs(height - 0.5) * 2;
        const fork = Math.max(0, 1 - rim * 1.12) * (horse ? 0.42 : bow * 0.33);
        const wing = moth
          ? 0.24 - Math.abs(Math.sin(rim * 7.6)) * 0.18 + Math.exp(-8 * rim) * 0.15
          : 0;
        if (
          rim > 0.89 ||
          reach > 0.9905 - fork - wing - Math.max(0, rim - 0.72) * bow * 0.46 ||
          torn(reach, height)
        )
          continue;
        best = depth;
        winner = pick;
      }
    }
    return winner;
  }
}
