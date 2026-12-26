import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Scene, Vector3 } from 'three/webgpu';
import { expect, it, vi } from 'vitest';
import { Solids } from '../src/frontier/ride/solids';
import type { Frame, FrontierContext } from '../src/frontier/types';
import * as world from '../src/frontier/world/island';

function samples(name: string) {
  const data = gunzipSync(readFileSync(`src/frontier/world/${name}.bin`));
  return new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2);
}

it('prepares the mill crossing after expansion without replacing the live street', async () => {
  const island = new world.Island(samples('home'));
  const terrain = { island, heightAt: island.floor.bind(island) };
  const solids = new Solids(terrain);
  const position = new Vector3(-255, 4, 48.3);
  const frames: Frame[] = [];
  const step = () => frames.forEach((frame) => frame(1 / 60, 0));
  const brush = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => brush }) });
  const lots = vi.spyOn(world, 'lots');
  try {
    const { outlands } = await import('../src/frontier/world/outlands');
    outlands({
      sim: { year: { household: {}, seats: [] }, speed: 1 },
      scene: new Scene(),
      commander: { position },
      terrain: { ...terrain, solids },
      frame: (fn: Frame) => frames.push(fn),
      time: 0,
    } as unknown as FrontierContext);
    const initial = solids.outside;
    const doors = [...island.doors];
    lots.mockClear();
    step();
    step();
    expect(lots).not.toHaveBeenCalled();
    island.expand(samples('island'));
    const nearby = world.settlements.filter(
      ({ x, z }) => Math.abs(x / world.tile + 2.5) <= 6 && Math.abs(z / world.tile - 0.5) <= 6,
    );
    for (let i = 0; i < nearby.length; i++) {
      step();
      expect(lots).toHaveBeenCalledTimes(i + 1);
      expect(solids.outside).toBe(initial);
    }
    expect(lots.mock.calls.map(([, site]) => site.id)).toEqual(nearby.map((site) => site.id));
    expect(island.doors).toEqual(doors);
    lots.mockClear();
    position.x = -215.9;
    step();
    expect(lots).not.toHaveBeenCalled();
    expect(solids.outside).not.toBe(initial);
    expect(island.doors.length).toBeGreaterThan(0);
  } finally {
    lots.mockRestore();
    vi.unstubAllGlobals();
  }
});
