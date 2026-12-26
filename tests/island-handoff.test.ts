import { readFileSync } from 'node:fs';
import { vi } from 'vitest';
import { Group } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { rider } from '../src/frontier/ride/actor';
import { loadout } from '../src/frontier/ride/gear';
import { transfer } from '../src/frontier/ride/transfer';
import type { Exchange } from '../src/frontier/ride/handoff';

import { expect, it } from 'vitest';
import { Vector3 } from 'three/webgpu';
import { Sculpt } from '../src/frontier/army/sculpt';
import { bread, timber, masonry, handoff } from '../src/frontier/ride/handoff';

it('moves the bundle between reachable palms in opposite directions for purchases and sales', () => {
  const seller = new Vector3(0, 1.2, 0.15);
  for (const buying of [true, false]) {
    const hand = () => new Vector3(0, 1.2, 0);
    const early = hand(),
      late = hand(),
      middle = hand();
    handoff(early, seller, buying, 0.39);
    handoff(late, seller, buying, 0.59);
    expect(handoff(middle, seller, buying, 0.49)).toBe(1);
    expect(middle.z).toBeCloseTo(0.075);
    expect(early.z).toBeCloseTo(buying ? 0.15 : 0);
    expect(late.z).toBeCloseTo(buying ? 0 : 0.15);
    expect(handoff(hand(), seller, buying, 0)).toBe(0);
    expect(handoff(hand(), seller, buying, 0.98)).toBe(0);
  }
});
it('never throws cargo to a distant, absent or elevated merchant', () => {
  const player = new Vector3(-53, 1.3, 36);
  for (const seller of [undefined, new Vector3(-53, 2, 36), new Vector3(-54, 1.3, 37)]) {
    const position = player.clone();
    for (let i = 0; i < 60; i++) handoff(position, seller, i < 30, i / 60);
    expect(position).toEqual(player);
  }
});
it('keeps every load finite and hand sized', () => {
  for (const draw of [
    bread,
    timber,
    (s: Sculpt) => masonry(s, true),
    (s: Sculpt) => masonry(s, false),
  ]) {
    const s = new Sculpt();
    draw(s);
    const geo = s.finish();
    geo.computeBoundingSphere();
    expect(geo.boundingSphere!.radius).toBeLessThan(0.4);
    expect(geo.boundingSphere!.radius).toBeGreaterThan(0.14);
  }
});

it('reaches a nearby attendant and restores the fruit basket after interrupted trade', async () => {
  // Load the shipped rig without decoding browser textures under Node.
  const buffer = readFileSync('public/ride/veyra.glb');
  const length = buffer.readUInt32LE(12);
  const gltf = JSON.parse(buffer.toString('utf8', 20, 20 + length));
  gltf.materials = gltf.materials.map(() => ({}));
  buffer.write(JSON.stringify(gltf).padEnd(length), 20, length);
  const rig = await new GLTFLoader().parseAsync(
    buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
    '',
  );
  const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(rig);
  const root = new Group();
  const pose = await rider(root).finally(() => loader.mockRestore());
  const exchange: Exchange = { id: 36, x: 0, z: 1, kind: 'workshop' };
  const seller = new Vector3(0, 1.17, 0.64);
  const frame = (t: number, active?: Exchange) =>
    pose(
      1 / 60,
      0,
      0,
      0,
      1,
      0,
      t,
      transfer(0),
      1,
      'cut',
      0,
      loadout(),
      0,
      0,
      0,
      false,
      0,
      active ? 'workshop' : 'trade-60',
      t,
      false,
      false,
      active,
      seller,
    );
  frame(0.49, exchange);
  expect(exchange.grip!.distanceTo(seller)).toBeLessThan(0.32);
  frame(0.82, exchange);
  const goods = root.children.find(
    (o) => o.visible && o.scale.x < 0.99 && o.scale.x > 0.1 && o.position.z > 0.1,
  )!;
  expect(goods).toBeDefined();
  frame(0.62);
  expect(goods.visible).toBe(true);
  expect(goods.scale.x).toBeCloseTo(1);
});
