import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { closeStride } from '../src/frontier/ride/stride';

test.each(['veyra', 'mare'])('%s locomotion loops meet in both directions', async (rig) => {
  const buffer = readFileSync('public/ride/' + rig + '.glb');
  const length = buffer.readUInt32LE(12);
  const gltf = JSON.parse(buffer.toString('utf8', 20, 20 + length));
  gltf.materials = gltf.materials.map(() => ({}));
  buffer.write(JSON.stringify(gltf).padEnd(length), 20, length);
  const { animations } = await new GLTFLoader().parseAsync(Uint8Array.from(buffer).buffer, '');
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
