import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  type Group,
  Mesh,
  MeshBasicNodeMaterial,
  Vector3,
} from 'three/webgpu';
import type { Squad } from '../../sim/year';
import type { FrontierContext } from '../types';
import { mounted } from './sculpt';
import type { Silk, Standards } from './standards';
import type { FieldSight } from './sight';

type Target = {
  unit: Squad;
  center: Vector3;
  flag: Silk;
  staff: Vector3;
  captain?: Vector3;
  heading: number;
  withdrawal?: number;
  layout: number;
  slots: (Vector3 & { entry?: number })[];
  count: number;
  visible: boolean;
  squeeze: number;
  front: number;
};
type World = { fadeAround(point: Vector3, radius: number): void };

function ids(detail: unknown): string[] {
  if (typeof detail === 'string') return [detail];
  if (Array.isArray(detail) || detail instanceof Set) return Array.from(detail).flatMap(ids);
  if (detail && typeof detail === 'object') {
    if ('ids' in detail) return ids(detail.ids);
    if ('id' in detail) return ids(detail.id);
  }
  return [];
}

export function command(
  ctx: FrontierContext,
  companies: ReadonlyMap<string, Target>,
  standards: Pick<Standards, 'pick'>,
  sight: FieldSight,
  effects: Group,
) {
  let selected = new Set<string>(),
    hovered: string | undefined;
  const point = new Vector3();
  function pick(clientX: number, clientY: number) {
    sight.refresh();
    const { camera, canvas } = ctx;
    const rect = canvas.getBoundingClientRect();
    const focal = (rect.height * camera.projectionMatrix.elements[5]) / 2;
    let winner: string | null = null,
      least = Infinity;
    function test(id: string, world: Vector3, lift: number, radius: number) {
      point.copy(world);
      point.y += lift;
      point.project(camera);
      if (point.z < -1 || point.z > 1) return;
      const east = rect.left + (rect.width * (point.x + 1)) / 2 - clientX;
      const north = rect.top + (rect.height * (1 - point.y)) / 2 - clientY;
      const distance = camera.position.distanceTo(world);
      const limit = Math.max(8, (radius * focal) / distance);
      const error = (east * east + north * north) / (limit * limit);
      const score = error + distance * 0.0003;
      if (error <= 1 && score < least) {
        winner = id;
        least = score;
      }
    }
    const hit = standards.pick(clientX, clientY);
    if (hit)
      for (const [id, company] of companies)
        if (company.flag === hit && sight.known.has(id)) return id;
    for (const [id, company] of companies) {
      if (!company.visible || !sight.known.has(id)) continue;
      if (company.captain)
        test(id, company.captain, mounted(company.unit.kind) ? 2.17 : 1.57, 0.52);
    }
    if (winner) return winner;
    for (const [id, company] of companies) {
      if (!company.visible || !sight.known.has(id)) continue;
      const rider = mounted(company.unit.kind);
      for (let slot = 0; slot < company.count; slot++)
        if (company.slots[slot].entry !== 0)
          test(id, company.slots[slot], rider ? 1.35 : 1, rider ? 1.19 : 0.91);
    }
    return winner;
  }
  const api = {
    pick,
    center: (id: string) => {
      sight.refresh();
      if (!sight.known.has(id)) return;
      const company = companies.get(id);
      // Hired guards march without a standard. Their unused staff stays at the river origin.
      if (company?.unit.guard) return new Vector3().copy(company.slots[0] ?? company.center);
      return company?.staff.clone();
    },
  };
  let world: World | undefined;
  ctx.on('world-api', (detail) => {
    world = detail as World;
  });
  ctx.emit('world-api-request');
  const publish = () => ctx.emit('army-api', api);
  ctx.on('army-api-request', publish);
  ctx.on('select', (detail) => {
    selected = new Set(ids(detail));
  });
  ctx.on('hover', (detail) => {
    hovered = ids(detail)[0];
  });
  publish();
  const shape = new BufferGeometry();
  const positions = new Float32BufferAttribute(new Float32Array(128 * 24 * 3), 3);
  const colors = new Float32BufferAttribute(new Float32Array(positions.array.length), 3);
  shape.setAttribute('position', positions);
  shape.setAttribute('color', colors);
  const material = new MeshBasicNodeMaterial({
    vertexColors: true,
    side: DoubleSide,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const seal = new Mesh(shape, material);
  seal.frustumCulled = false;
  seal.renderOrder = 2;
  // Compile the first selection with the other battle effects at startup.
  effects.add(seal);
  const amber = new Color(0xffce7d).multiplyScalar(1.75),
    ice = new Color(0xb4e3ff).multiplyScalar(1.5);
  let first = true;
  const state = (id: string) => Number(selected.has(id)) + Number(hovered === id) * 2;
  function draw() {
    if (first) {
      first = false;
      publish();
    }
    let index = 0;
    for (const [id, company] of companies) {
      const { center, layout, unit, front, squeeze, visible } = company;
      const heading = company.withdrawal ?? company.heading;
      if (!visible || !sight.known.has(id)) continue;
      const active = selected.has(id);
      if (unit.kind !== 'ram' && (active || ctx.sim.year.tick - Math.max(unit.fired, unit.hit) < 3))
        world?.fadeAround(center, mounted(unit.kind) ? 7.5 : 6.8);
      if (!active && hovered !== id) continue;
      if (squeeze > 0.12 || Math.abs(center.x) < 21) continue;
      const width = Math.min(0.38, Math.max(0.12, center.distanceTo(ctx.camera.position) / 460));
      const depth = front + 1.06;
      const breadth = unit.kind === 'ram' ? 7.5 : 5.64;
      // Brackets stay beside the ranks. The arrow points where they are going.
      const length =
        depth * Math.abs(Math.cos(heading - layout)) +
        breadth * Math.abs(Math.sin(heading - layout));
      const forward = Math.sin(layout),
        right = Math.cos(layout);
      const accent = hovered === id ? ice : amber;
      function vertex(ahead: number, across: number, arrow = false) {
        const sin = arrow ? Math.sin(heading) : forward;
        const cos = arrow ? Math.cos(heading) : right;
        const east = center.x + sin * ahead + cos * across;
        const north = center.z + cos * ahead - sin * across;
        const ground = ctx.terrain.heightAt(east, north);
        if (ground <= 0 || Math.abs(east) < 17) return false;
        positions.setXYZ(index, east, ground + 0.19, north);
        colors.setXYZ(index++, accent.r, accent.g, accent.b);
        return true;
      }
      for (const side of [-1, 1]) {
        const flank = side * breadth;
        const start = index;
        if (!(
          vertex(-1.95, flank) &&
          vertex(0, flank - width) &&
          vertex(0, flank + width) &&
          vertex(1.95, flank) &&
          vertex(0, flank - width) &&
          vertex(0, flank + width)
        ))
          index = start;
        const tip = index;
        if (!(
          vertex(length, side * 0.87, true) &&
          vertex(length + 0.54, 0, true) &&
          vertex(length + 0.54 - width * 2, 0, true)
        ))
          index = tip;
      }
    }
    seal.visible = index > 0;
    shape.setDrawRange(0, index);
    if (index)
      for (const buffer of [positions, colors]) {
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0, index * 3);
        buffer.needsUpdate = true;
      }
  }
  return {
    draw,
    state,
    pointed: () => hovered,
    forget(id: string) {
      if (hovered === id) hovered = undefined;
    },
  };
}
