import { DoubleSide, MeshLambertNodeMaterial } from 'three/webgpu';
import {
  cameraPosition,
  mix,
  normalWorld,
  positionGeometry,
  positionWorld,
  smoothstep,
  vec2,
  vec3,
} from 'three/tsl';
import { paint } from './paint';

export function masonry(local = false) {
  const surface = new MeshLambertNodeMaterial({ side: DoubleSide, vertexColors: true });
  const point = positionWorld;
  const upright = vec2(
    point.x.mul(normalWorld.z.abs()).add(point.z.mul(normalWorld.x.abs())),
    point.y,
  );
  const projection = mix(upright, point.xz, smoothstep(0.8, 0.99, normalWorld.y.abs()));
  const fleck = paint.sample(point.xz.add(point.y).mul(0.19));
  const row = projection.y.mul(2.4).add(fleck.g.mul(0.089));
  const bond = projection.x.mul(1.21).add(row.floor().mul(0.5), fleck.g.mul(0.1));
  const mortar = smoothstep(0, 0.092, row.fract().min(bond.fract())).mul(0.45).add(0.55);
  const block = paint.sample(vec2(bond.floor(), row.floor()).mul(0.126)).r;
  const wash = paint.sample(point.xz.add(point.y.mul(0.054)).mul(0.046)).r;
  const soot = paint.sample(point.xz.mul(0.041).add(point.y.mul(0.006))).g;
  const scorch = smoothstep(0.59, 0.98, soot.add(fleck.r.mul(0.21)))
    .mul(-0.62)
    .add(1);
  const pools = smoothstep(0, 1.5, local ? positionGeometry.y : point.y)
    .mul(0.6)
    .add(0.4);
  surface.colorNode = mix(vec3(0.38, 0.46, 0.39), vec3(1.23, 1.11, 0.96), wash).mul(
    mortar,
    pools,
    scorch,
    block.mul(0.69).add(0.69),
    fleck.r.mul(0.84).add(0.63),
  );
  // Keep stone joints below pixel size from flickering in the island view.
  if (local) {
    const fade = smoothstep(48, 108, cameraPosition.distance(point));
    surface.colorNode = mix(surface.colorNode, vec3(0.87), fade);
  }
  return surface;
}
