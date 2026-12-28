import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';
import { Group } from 'three/webgpu';
import { MareGait } from '../src/frontier/ride/gait';
import { mare } from '../src/frontier/ride/actor';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { closeStride } from '../src/frontier/ride/stride';

test.each(['veyra', 'mare'])('%s locomotion loops meet in both directions', async (rig) => {
  const buffer = readFileSync('public/ride/' + rig + '.glb');
  const length = buffer.readUInt32LE(12);
  const gltf = JSON.parse(buffer.toString('utf8', 20, 20 + length));
  gltf.materials = gltf.materials.map(() => ({}));
  buffer.write(JSON.stringify(gltf).padEnd(length), 20, length);
  const model = await new GLTFLoader().parseAsync(Uint8Array.from(buffer).buffer, '');
  const animations = model.animations.map((clip) => clip.clone());
  if (rig === 'mare') {
    const loader = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue(model);
    const root = new Group();
    const pose = await mare(root, new MareGait()).finally(() => loader.mockRestore());
    for (let i = 0; i < 60; i++) pose(1 / 60, 1.5, 0, false, 1.4);
    const neck = root.getObjectByName('neck_01')!;
    const poll = root.getObjectByName('neck_06')!;
    const before = [neck.quaternion.clone(), poll.quaternion.clone()];
    for (let i = 0; i < 120; i++) pose(0, 1.5, 0, false, 1.4);
    expect(neck.quaternion.toArray()).toEqual(before[0].toArray());
    expect(poll.quaternion.toArray()).toEqual(before[1].toArray());
  }
  const strides = animations.filter((c) => ['walk', 'run', 'canter'].includes(c.name));
  expect(strides).toHaveLength(rig === 'mare' ? 3 : 2);
  for (const clip of strides) {
    const before = clip.duration;
    closeStride(clip, rig);
    expect(clip.duration - before).toBeLessThan(0.042);
    for (const track of clip.tracks) {
      const n = track.getValueSize();
      expect(track.times.at(-1)).toBe(clip.duration);
      expect(track.values.slice(-n)).toEqual(track.values.slice(0, n));
    }
  }
});
