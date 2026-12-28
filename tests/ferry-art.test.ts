import { expect, it } from 'vitest';
import { Mesh, Scene } from 'three/webgpu';
import type { FrontierContext } from '../src/frontier/types';
import { Solids } from '../src/frontier/ride/solids';
import { docks, landings, moorings, vessel } from '../src/frontier/world/ferries';
import { Carving } from '../src/frontier/world/paint';

it('keeps a single static batch and two moving parts per ferry at every landing', () => {
  const scene = new Scene();
  const frames: (() => void)[] = [];
  const ctx = {
    scene,
    quality: 'high',
    sim: { year: { seats: [{ id: 'glasscourt', x: 5, z: 0 }] } },
    toWorld: ({ x, z }: { x: number; z: number }) => ({ x: x * 5, z: z * 5 }),
    terrain: {
      solids: new Solids({ heightAt: () => 0 } as ConstructorParameters<typeof Solids>[0]),
    },
    time: 0,
    frame: (tick: () => void) => frames.push(tick),
  };
  docks(ctx as unknown as FrontierContext, new Carving());
  expect(frames.length).toBe(landings.length * 2 + 1);
  for (const [index, { x, z, yaw }] of landings.entries()) {
    const frame = new Carving();
    frame.at([x, 0, z], -yaw);
    const [u, , v] = frame.point([index % 2 ? -1.43 : 1.43, 0, 6.4]);
    expect(ctx.terrain.solids.nearest(u, v, 0.15)).toBeDefined();
    for (let i = 0; i <= 60; i++) {
      const [a, , b] = frame.point([0, 0, i / 4]);
      expect(ctx.terrain.solids.floor(a, b)).toBeGreaterThanOrEqual(0.5);
      expect(ctx.terrain.solids.nearest(a, b, 0.8)).toBeUndefined();
    }
  }
  const meshes: Mesh[] = [];
  scene.traverse((node) => {
    if (node instanceof Mesh) meshes.push(node);
  });
  expect(meshes.length).toBe(1 + 2 * frames.length);
  const deck = meshes.find((m) => m.geometry.hasAttribute('dockBoard'))!.geometry;
  const grain = deck.getAttribute('dockBoard'),
    vertices = deck.getAttribute('position');
  for (const { x, z, yaw } of landings) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    let ends = 0;
    for (let i = 0; i < vertices.count; i++) {
      const dx = vertices.getX(i) - x,
        dz = vertices.getZ(i) - z;
      if (grain.getZ(i) !== 1 || Math.hypot(dx, dz) > 17) continue;
      expect(grain.getX(i)).toBeCloseTo(dx * c - dz * s, 3);
      if (dx * s + dz * c > 11 && Math.abs(vertices.getY(i) - 0.504) < 0.0001) ends++;
    }
    expect(ends).toBeGreaterThan(80);
  }
  const hulls = meshes.filter((m) => m.children.length);
  expect(hulls).toHaveLength(moorings.flat().length + 1);
  const pilot = hulls.at(-1)!;
  expect(pilot.position.x).toBeCloseTo(2.6);
  expect(pilot.position.z).toBeCloseTo(-12.7);
  expect(ctx.terrain.solids.nearest(2.6, -12.7, 0.2)).toBeDefined();
  expect(ctx.terrain.solids.nearest(0, -12.7, 0.65)).toBeUndefined();
  for (const [i, { length }] of [...moorings.flat(), { length: 4.15 }].entries()) {
    const opening = vessel(length, 0xb82d1c);
    expect(hulls[i].geometry.index!.count).toBe(opening.boat.geometry.index!.count);
    expect(hulls[i].material).toBe(hulls[0].material);
  }
  for (const mesh of meshes) {
    const { geometry } = mesh;
    if (mesh.children.length || mesh.parent instanceof Mesh) {
      const surface = geometry.getAttribute('shipSurface');
      expect(surface.count).toBe(geometry.getAttribute('position').count);
    }
    for (const { array } of Object.values(geometry.attributes))
      expect(array.every(Number.isFinite)).toBe(true);
  }
  for (const time of [0, 0.7, 1.9, 3.4]) {
    ctx.time = time;
    frames.forEach((tick) => tick());
    scene.updateMatrixWorld();
    for (const mesh of meshes) expect(mesh.matrixWorld.elements.every(Number.isFinite)).toBe(true);
  }
});
