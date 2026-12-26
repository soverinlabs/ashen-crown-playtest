import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Mesh, Raycaster, Scene, Vector3 } from 'three/webgpu';
import { expect, test, vi } from 'vitest';
import { Solids } from '../src/frontier/ride/solids';
import { Carving } from '../src/frontier/world/paint';
import { loadKitchen, placeKitchen } from '../src/frontier/world/kitchen';
import type { FrontierContext } from '../src/frontier/types';

async function kitchen(missing = false) {
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(async (path) => {
    if (missing && path.endsWith('relief.glb')) throw Error('test unavailable detail');
    const bytes = readFileSync('public' + path);
    const length = bytes.readUInt32LE(12);
    const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + length));
    // Use the shipped geometry with image-dependent parameters omitted in Node.
    if (gltf.materials) {
      gltf.materials = gltf.materials.map(({ name }: { name: string }) => ({ name }));
      bytes.write(JSON.stringify(gltf).padEnd(length), 20, length);
    }
    return new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  });
  const model = (await loadKitchen().finally(() => loader.mockRestore()))!;
  const scene = new Scene();
  const solids = new Solids({ heightAt: () => 0 });
  placeKitchen({ scene, terrain: { solids } } as FrontierContext, model, 0);
  scene.updateMatrixWorld();
  return { model, solids };
}

test('kitchen relief keeps both copies exposed and matches both standing surfaces', async () => {
  const { model, solids } = await kitchen();
  const detail = model.getObjectByName('HelenaRelief') as Mesh;
  const lime = model.getObjectByName('Lime') as Mesh;
  expect(detail.material).toBe(lime.material);
  // The shared WebGPU pipeline must read both normalized color buffers with the same stride.
  expect(detail.geometry.getAttribute('color').array.constructor).toBe(
    lime.geometry.getAttribute('color').array.constructor,
  );
  expect(detail.geometry.index!.count / 3).toBeLessThan(3000);
  const position = detail.geometry.getAttribute('position');
  for (const key of ['normal', 'uv', 'color']) {
    const data = detail.geometry.getAttribute(key);
    expect(data.count).toBe(position.count);
    expect(data.array.every(Number.isFinite)).toBe(true);
  }
  // The normal map needs two independent UV directions, even on diagonal bevels.
  const uv = detail.geometry.getAttribute('uv');
  const index = detail.geometry.index!;
  let smallest = Infinity;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2);
    const area =
      (uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a)) -
      (uv.getY(b) - uv.getY(a)) * (uv.getX(c) - uv.getX(a));
    smallest = Math.min(smallest, Math.abs(area));
  }
  expect(smallest).toBeGreaterThan(1e-9);
  expect(detail.geometry.boundingBox!.max.z).toBeLessThan(8.5 - 4.3);
  for (const z of [5.2, 5.58]) {
    for (const x of [-256.11, -256.54, -257.05]) {
      const down = new Raycaster(new Vector3(x, 0.4, z), new Vector3(0, -1, 0));
      const [underfoot] = down.intersectObject(detail);
      expect(Math.abs(underfoot.point.y - solids.floor(x, z))).toBeLessThan(0.016);
    }
  }
  for (const side of [-1, 1]) {
    const eye = new Vector3(-256.85, 1.64, 4.59);
    const target = new Vector3(-257.383 - side * 0.073, 1.544 + side * 0.023, 5.746 - side * 0.004);
    const ray = new Raycaster(eye, target.clone().sub(eye).normalize(), 0, eye.distanceTo(target));
    expect(ray.intersectObject(detail)).toEqual([]);
  }
  model.getObjectByName('Bread')!.visible = false;
  expect(detail.parent).toBe(model);
  expect(solids.free(-257, 3.6, 0.65, 0)).toBe(true);
});

test('bright folds in the ochre awning stay warm after normalized vertex color storage', async () => {
  const { model } = await kitchen();
  const cloth = model.getObjectByName('Awning') as Mesh;
  const color = cloth.geometry.getAttribute('color');
  const cool = [];
  for (let i = 0; i < color.count; i++) {
    if (color.getX(i) < color.getY(i) || color.getY(i) < color.getZ(i)) cool.push(i);
  }
  expect(cool).toEqual([]);
});

test('counter loaves rest on the slab with each score seated in its own crust', async () => {
  const { model } = await kitchen();
  const stock = model.getObjectByName('Bread') as Mesh;
  const position = stock.geometry.getAttribute('position');
  const normal = stock.geometry.getAttribute('normal');
  const crust = new Mesh(stock.geometry.clone(), stock.material);
  const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  const point = new Vector3();
  expect(position.count).toBe(9 * 352);
  for (let loaf = 0; loaf < 9; loaf++) {
    const base = loaf * 352;
    let bottom = Infinity;
    for (let i = base; i < base + 280; i++) {
      bottom = Math.min(bottom, position.getY(i));
      expect(point.fromBufferAttribute(normal, i).length()).toBeCloseTo(1, 4);
    }
    expect(bottom).toBeCloseTo(1.024, 4);
    crust.geometry.setDrawRange(loaf * 156 * 3, 120 * 3);
    for (const start of [280, 304, 328]) {
      const offsets = [];
      for (let i = base + start; i < base + start + 8; i++) {
        point.fromBufferAttribute(position, i);
        down.ray.origin.copy(point).y = 1.5;
        const [surface] = down.intersectObject(crust);
        offsets.push(point.y - surface.point.y);
      }
      expect(Math.min(...offsets)).toBeLessThan(0);
      expect(Math.max(...offsets)).toBeGreaterThan(0);
      expect(Math.max(...offsets)).toBeLessThan(0.014);
    }
  }
});

test('a missing relief leaves the original kitchen, stock and single step intact', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { model, solids } = await kitchen(true).finally(() => warn.mockRestore());
  expect(model.getObjectByName('HelenaRelief')).toBeUndefined();
  expect(model.getObjectByName('Bread')).toBeDefined();
  expect(solids.floor(-256.54, 5.2)).toBe(0);
  expect(solids.floor(-256.54, 5.58)).toBe(0.2);
});

test('bevelled table and wagon planks keep their contact bounds and face outwards', () => {
  for (const [w, h, d] of [
    [1.74, 0.08, 0.184],
    [0.08, 0.16, 1.42],
    [0.95, 0.16, 0.085],
  ]) {
    const batch = new Carving();
    batch.plank(0x895033, 0, 0, 0, w, h, d);
    const { geometry } = batch.mesh();
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new Vector3());
    expect(size.distanceTo(new Vector3(w, h, d))).toBeLessThan(1e-6);
    const p = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    let nearest = Infinity;
    for (let i = 0; i < p.count; i++) {
      const v = new Vector3().fromBufferAttribute(p, i);
      nearest = Math.min(nearest, v.dot(new Vector3().fromBufferAttribute(normal, i)));
    }
    expect(nearest).toBeGreaterThan(0);
  }
});
