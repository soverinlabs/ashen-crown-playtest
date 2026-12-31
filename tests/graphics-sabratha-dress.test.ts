import { test, vi, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { Color, Texture, TextureLoader, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { islandMarkets } from '../graphics/islandLife.js';
import { identity } from '../graphics/residents/people.mjs';
import { personalize } from '../graphics/residents/identity.js';
import { dress } from '../graphics/residents/dress.js';
import { finish } from '../graphics/residents/final/finish.js';
import { compact } from '../graphics/residents/low.js';

vi.mock('../graphics/residents/model.js', () => ({ loadBase: (base: number) => rig(base) }));

// Use production skinned geometry without browser-only image decoding.
async function rig(base: number) {
  const dir = 'public/graphics-art/rigs/';
  const data = JSON.parse(
    readFileSync(dir + 'R' + String(base).padStart(2, '0') + '.gltf', 'utf8'),
  );
  data.buffers[0].uri =
    'data:application/octet-stream;base64,' +
    readFileSync(dir + data.buffers[0].uri).toString('base64');
  delete data.images;
  delete data.textures;
  data.materials = data.materials.map(({ name }) => ({ name }));
  return (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, '')).scene;
}
beforeAll(() => {
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('ProgressEvent', class {});
  vi.spyOn(TextureLoader.prototype, 'loadAsync').mockResolvedValue(new Texture());
});
afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test('Sabratha staff wear distinct fitted layers, with unobstructed eyes and hats attached through compact zoom', async () => {
  const town = islandMarkets.find((t) => t.id === 'sabratha')!;
  for (const [offset, job, kind] of [
    [0, 11, 'fold'],
    [1, 14, 'straw'],
    [2, 19, undefined],
    [3, 19, 'crest'],
    [10, 3, 'fold'],
    [11, 8, 'cap'],
  ] as const) {
    const id = town.start + offset;
    const { base } = identity(id);
    const actor = await rig(base);
    personalize(actor, id, base);
    dress(actor, id, base, job, { name: town.id, trim: town.trim });
    await finish(actor, id, base, job);
    actor.updateMatrixWorld(true);
    const hat = actor.getObjectByName('Headwear');
    expect(actor.userData.hat?.kind).toBe(kind);
    if (!kind) {
      expect(hat).toBeUndefined();
      expect(actor.getObjectByName('WrapVest')).toBeDefined();
      continue;
    }
    expect(hat.parent.name).toMatch(/Head$/);
    const eyes = actor.getObjectByName('Eyes').geometry.boundingBox;
    const top = hat.geometry.attributes.position;
    let clearance = Infinity;
    for (let i = 0; i < top.count; i++) {
      const point = new Vector3().fromBufferAttribute(top, i).applyMatrix4(hat.matrixWorld);
      clearance = Math.min(clearance, point.y - eyes.max.y);
    }
    expect(clearance, kind).toBeGreaterThan(0);
    const low = await compact(actor);
    for (const far of [true, false]) {
      low(far);
      expect(hat.visible).toBe(true);
    }
  }
});

test('a pooled visitor changes fabric in both rigs then restores exact home colours', async () => {
  const id = 405,
    job = 9,
    { base } = identity(id);
  const actor = await rig(base);
  personalize(actor, id, base);
  dress(actor, id, base, job, { name: 'aulon', trim: 0x954853 });
  const low = await compact(actor, job);
  const dye = new Color(actor.userData.dye),
    home = dye.clone();
  const coat = actor.getObjectByName(base % 2 ? 'male_boho' : 'winter_coat');
  const original = coat.material.color.clone();
  const mesh = actor.getObjectsByProperty('isSkinnedMesh', true).find((m) => !m.visible);
  const colors = mesh.geometry.attributes.color;
  const before = colors.array.slice();
  low.region(true, dye);
  expect(colors.array.some((v, i) => v !== before[i])).toBe(true);
  expect(dye.equals(home)).toBe(false);
  expect(coat.material.color.equals(original)).toBe(false);
  expect(colors.array.every(Number.isFinite)).toBe(true);
  low.region(false, dye);
  expect(dye.equals(home)).toBe(true);
  expect(coat.material.color.equals(original)).toBe(true);
  expect(colors.array.every((v, i) => v === before[i])).toBe(true);
});
