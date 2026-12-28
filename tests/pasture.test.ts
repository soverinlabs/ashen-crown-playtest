import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { InstancedMesh, Matrix4, Vector3 } from 'three/webgpu';
import type { FrontierContext } from '../src/frontier/types';
import { Island, habitat, tile } from '../src/frontier/world/island';
import { safeGround } from '../src/frontier/world/footpaths';
import { pasture } from '../src/frontier/world/pasture';

const data = gunzipSync(readFileSync('src/frontier/world/island.bin'));
const island = new Island(new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2));
const ground = (x: number, z: number) => island.floor(x, z);
function setup(real = false, blocked = '') {
  const hero = new Vector3(8 * tile - 0.0005, 20, 0);
  const meshes: InstancedMesh[] = [];
  let frame!: (dt: number) => void;
  const sim = { speed: 1 };
  const solids = {
    civilians: [] as Vector3[],
    free: (x: number, z: number) => (real ? island.allow(x, z) : blocked !== 'wall' && x > 780),
    roofAt: (x: number, z: number) => (!real && (blocked === 'roof' || z > 125) ? 30 : -Infinity),
  };
  const heightAt = real
    ? ground
    : (x: number, z: number) =>
        blocked === 'water' || z < -130
          ? 0
          : 20 + Math.max(0, x - (blocked === 'cliff' ? 0 : 1060));
  const field = real
    ? island
    : { street: (x: number) => (blocked === 'road' ? 0 : Math.abs(x - 920)) };
  pasture({
    scene: { add: (mesh: InstancedMesh) => meshes.push(mesh) },
    commander: { position: hero },
    frame: (fn: typeof frame) => {
      frame = fn;
    },
    sim,
    terrain: { island: field, heightAt, solids },
  } as unknown as FrontierContext);
  frame(0);
  function draw(dt = 0) {
    solids.civilians.length = 0;
    frame(dt);
    return meshes
      .filter((mesh) => mesh.name)
      .flatMap((mesh) =>
        Array.from({ length: mesh.count }, (_, i) => {
          const p = new Vector3().fromArray(mesh.instanceMatrix.array, i * 16 + 12);
          return { p, desert: mesh.name === 'Desert gazelles' };
        }),
      );
  }
  return { hero, draw, sim, meshes, heightAt, solids, field };
}
it('keeps grazing groups on dry habitat away from roads, cliffs, walls and roofs as they wander', () => {
  const { draw, hero, sim, meshes, field, solids, heightAt } = setup();
  const first = draw();
  expect(first.length).toBeGreaterThanOrEqual(3);
  hero.x += 0.001;
  expect(draw()).toEqual(first);
  let prev = first;
  const speeds = new Set<number>();
  let idle = false;
  for (let i = 0; i < 400; i++) {
    const current = draw(0.05);
    current.forEach(({ p, desert }, k) => {
      const { x, y, z } = p;
      if (
        desert ||
        !solids.free(x, z) ||
        solids.roofAt(x, z) > y ||
        field.street(x, z) < 4.999 ||
        !safeGround(heightAt, x, z, 0.281) ||
        Math.abs(y - heightAt(x, z)) > 0.001
      )
        throw new Error('Unsafe footing ' + p.toArray());
      const speed = p.distanceTo(prev[k].p) / 0.05;
      if (speed < 0.001) idle = true;
      else speeds.add(Math.round(speed * 100));
    });
    prev = current;
  }
  expect(idle).toBe(true);
  expect(speeds.size).toBeGreaterThan(1);
  hero.x -= 0.001;
  expect(draw()).toEqual(prev);
  sim.speed = 0;
  const matrices = () => meshes.map((m) => m.instanceMatrix.array.slice());
  const paused = matrices();
  draw(0.05);
  expect(matrices()).toEqual(paused);
});
it('finds groups on island uplands and desert while leaving the opening market untouched', () => {
  const { hero, draw } = setup(true);
  hero.set(0, 0, 0);
  expect(draw()).toEqual([]);
  const seen = new Set<string>();
  for (let i = -23; i <= 30; i += 2)
    for (let j = -15; j <= 12; j += 2) {
      hero.set((i + 0.5) * tile, 0, (j + 0.5) * tile);
      for (const {
        p: { x, y, z },
        desert,
      } of draw()) {
        const region = habitat(x, z, y);
        if (
          region === 'marsh' ||
          region === 'alpine' ||
          (region === 'desert') !== desert ||
          island.street(x, z) < 4.999 ||
          Math.abs(y - ground(x, z)) > 0.001 ||
          !safeGround(ground, x, z, 0.281)
        )
          throw new Error('Invalid site ' + [x, y, z]);
        seen.add(y > 60 ? 'upland' : region);
      }
    }
  expect([...seen]).toEqual(expect.arrayContaining(['upland', 'desert', 'forest', 'meadow']));
});

it.each(['water', 'cliff', 'road', 'roof', 'wall'])(
  'rejects a whole area obstructed by %s',
  (blocked) => {
    expect(setup(false, blocked).draw()).toEqual([]);
  },
);
it('moves away when the rider approaches', () => {
  const { draw, hero } = setup();
  const first = draw()[0].p;
  hero.copy(first);
  hero.x -= 1;
  for (let i = 0; i < 40; i++) draw(0.05);
  expect(draw().every(({ p }) => p.distanceTo(hero) > 2)).toBe(true);
});

it('keeps hoof contacts on the meadow and lifts alternating legs during recovery', () => {
  const { draw, hero, meshes, heightAt } = setup();
  const first = draw()[0].p;
  hero.copy(first);
  hero.x -= 1;
  const matrix = new Matrix4();
  const toe = new Vector3();
  const lifted = new Set<number>();
  let planted = 0;
  for (let i = 0; i < 80; i++) {
    draw(1 / 60);
    for (let leg = 0; leg < 4; leg++) {
      meshes[2].getMatrixAt(leg, matrix);
      toe.set(0, -0.43, 0).applyMatrix4(matrix);
      const clearance = toe.y - heightAt(toe.x, toe.z);
      expect(clearance).toBeGreaterThan(-0.001);
      if (clearance < 0.001) planted++;
      if (clearance > 0.03) lifted.add(leg);
    }
  }
  expect(lifted.size).toBe(4);
  expect(planted).toBeGreaterThan(80);
  expect(meshes).toHaveLength(6);
});
