import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { InstancedMesh, Matrix4, Scene, Vector3 } from 'three/webgpu';
import { expect, it, vi } from 'vitest';
import { Solids } from '../src/frontier/ride/solids';
import type { Frame, FrontierContext } from '../src/frontier/types';
import * as world from '../src/frontier/world/island';
import { valleyGrid } from '../src/frontier/world/valley';

function samples(name: string) {
  const data = gunzipSync(readFileSync(`src/frontier/world/${name}.bin`));
  return new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2);
}

it('keeps shoulders clear of live fences, walls and active thresholds after streaming a district', async () => {
  const island = new world.Island(samples('island'));
  const terrain = { island, heightAt: valleyGrid(island).floor };
  const solids = new Solids(terrain);
  const position = new Vector3(-190, 4, 19);
  const frames: Frame[] = [];
  const scene = new Scene();
  // A painted lane absent from the island's vector road network.
  let rejected = 0;
  const painted = (x: number, z: number) => x < -218 && x > -265 && z > 12 && z < 50;
  const brush = new Proxy({}, { get: () => () => ({ addColorStop() {} }) });
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => brush }) });
  try {
    const { outlands } = await import('../src/frontier/world/outlands');
    outlands(
      {
        sim: { year: { household: {}, seats: [] }, speed: 1 },
        scene,
        commander: { position },
        terrain: { ...terrain, solids },
        frame: (fn: Frame) => frames.push(fn),
        time: 0,
      } as unknown as FrontierContext,
      undefined,
      (x, z, onlyRoad) => {
        if (!onlyRoad || !painted(x, z)) return 0;
        rejected++;
        return 255;
      },
    );
    const shoulders = scene.getObjectByName('Road shoulders');
    if (!(shoulders instanceof InstancedMesh)) throw Error('Missing batch');
    expect(shoulders.castShadow).toBe(false);
    const pose = new Matrix4();
    const sample = () => {
      for (let i = 0; i < 2; i++) frames.forEach((frame) => frame(1 / 60, 0));
      expect(shoulders.count).toBeGreaterThan(10);
      const thresholds = [...island.doors, ...island.workshops];
      const bend = [];
      let clearance = Infinity;
      for (let i = 0; i < shoulders.count; i++) {
        shoulders.getMatrixAt(i, pose);
        const [x, , z] = pose.elements.slice(12);
        expect(painted(x, z)).toBe(false);
        expect(solids.roofAt(x, z)).toBe(-Infinity);
        expect(solids.nearest(x, z, 0.95, 0, undefined, 0.38, 'mounted')).toBeUndefined();
        for (const door of thresholds)
          clearance = Math.min(clearance, (x - door.x) ** 2 + (z - door.z) ** 2);
        if (x > -211 && x < -184 && z > -45 && z < 6) bend.push([x, z]);
      }
      expect(thresholds.length).toBeGreaterThan(0);
      expect(clearance).toBeGreaterThan(1.4 ** 2);
      return bend;
    };
    const initial = sample();
    expect(rejected).toBeGreaterThan(0);
    expect(initial.length).toBeGreaterThan(8);
    position.z = -19;
    expect(sample()).toEqual(initial);
    const site = world.settlements[3];
    position.set(site.x, 4, site.z);
    sample();
    expect(island.workshops.length).toBeGreaterThan(0);
  } finally {
    vi.unstubAllGlobals();
  }
});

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
