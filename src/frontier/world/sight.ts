import { Vector3, Vector4, type BufferAttribute, type Node } from 'three/webgpu';
import { Fn, Loop, attribute, float, positionWorld, uniform, uniformArray, vec4 } from 'three/tsl';
import type { FrontierContext } from '../types';

type Target = { x: number; y?: number; z: number };

const targets = Array.from({ length: 16 }, () => new Vector4());
const points = uniformArray<'vec4'>(targets, 'vec4');
const count = uniform(0, 'int');
const eye = uniform(new Vector3());
export type Bound = [number, number, number, number];
export const fixed: Bound = [0, 0, 0, 0];
export const fittings = new WeakMap<number[], Bound>();
const sections = new WeakMap<Bound, ((hidden: boolean) => void)[]>();
export function movable(bound: Bound) {
  const changes: ((hidden: boolean) => void)[] = [];
  sections.set(bound, changes);
  return (hidden: boolean) => changes.forEach((change) => change(hidden));
}
export function connect(bound: Bound, attribute: BufferAttribute, start: number, end: number) {
  if (end <= start) return;
  sections.get(bound)?.push((hidden) => {
    for (let vertex = start; vertex < end; vertex++) attribute.setW(vertex, hidden ? -1 : bound[3]);
    attribute.addUpdateRange(start * 4, (end - start) * 4);
    attribute.needsUpdate = true;
  });
}
const exposed = (roof: Node<'vec4'>) =>
  Fn((builder) => {
    const coverage = float(roof.w.greaterThanEqual(0).select(1, 0)).toVar();
    // Cutaways belong to the player's camera. Only removed sections stop casting shadows.
    if ('isShadowPassMaterial' in builder.material && builder.material.isShadowPassMaterial)
      return coverage;
    const offset = roof.xz.sub(eye.xz);
    Loop({ start: 0, end: count, type: 'int' }, ({ i: index }) => {
      const target = points.element(index);
      const ray = target.xyz.sub(eye);
      const reach = ray.xz.length().max(0.001);
      const along = offset.dot(ray.xz).div(reach);
      const fraction = along.div(reach).clamp();
      const distance = offset.sub(ray.xz.mul(fraction)).length();
      const radius = target.w.min(3.6).mul(fraction.mul(0.76).add(0.24));
      const level = eye.y.add(ray.y.mul(fraction));
      const blocks = roof.w
        .greaterThan(0)
        .and(along.greaterThan(roof.w.negate()))
        .and(along.lessThan(reach.add(roof.w.mul(0.35))))
        .and(distance.lessThan(radius.add(roof.w)))
        .and(
          roof.y.greaterThan(
            level.sub(radius.mul(0.48), eye.y.sub(target.y).max(0).mul(roof.w.div(reach).min(0.8))),
          ),
        );
      coverage.assign(blocks.select(0, coverage));
    });
    return coverage;
  })();

export const archRadius = 4.6;
const roof = attribute<'vec4'>('roof', 'vec4');
export const standing = exposed(roof);
const side = positionWorld.x.sign();
const curtain = vec4(side.mul(299), 26.1, positionWorld.z.sign().mul(27), 18);
const arch = vec4(side.mul(293), 32.1, 0, 9);
export const sight = exposed(
  positionWorld.z.abs().greaterThan(9).select(curtain, arch),
).greaterThan(0);

export function visibility(ctx: FrontierContext) {
  eye.value = ctx.camera.position;
  let frame = -1;
  let pinned = false;
  let selection: string[] = [];
  let army: { center?(id: string): Target | undefined } | undefined;
  count.value = 0;
  const add = (point: Target, radius: number) => {
    if (count.value === targets.length) return;
    targets[count.value++].set(
      point.x,
      point.y ?? ctx.terrain.heightAt(point.x, point.z) + 1.5,
      point.z,
      radius,
    );
  };
  ctx.on('army-api', (detail) => {
    army = detail as typeof army;
  });
  ctx.on('select', (detail) => {
    selection = Array.isArray(detail) ? detail.filter((id) => typeof id === 'string') : [];
  });
  ctx.frame(() => {
    if (pinned && !selection.length) return;
    count.value = 0;
    frame = ctx.time;
    for (const id of selection) {
      const point = army?.center?.(id);
      if (point) add(point, 2.1);
    }
  });
  const api = {
    fadeAround(point: Target | null, radius = 0) {
      pinned = !!point && ctx.time === 0;
      if (!point || !(radius > 0) || !Number.isFinite(radius)) {
        if (frame !== ctx.time) count.value = 0;
        return;
      }
      if (frame !== ctx.time) count.value = 0;
      frame = ctx.time;
      add(point, radius);
    },
  };
  const publish = () => ctx.emit('world-api', api);
  ctx.on('world-api-request', publish);
  publish();
  return api;
}
