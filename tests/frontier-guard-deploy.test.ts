import { expect, it, vi } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { SimBridge } from '../src/frontier/sim';
import { Solids } from '../src/frontier/ride/solids';
import { deploy } from '../src/frontier/flow/journal';
import { newPayroll } from '../src/sim/payroll';

// Keep the formation and collision code live, replacing GPU and UI only.
let ranks: Map<string, { slots: Vector3[] }>;
const { draw } = vi.hoisted(() => {
  class Sink {
    begin() {}
    finish() {}
    draw() {}
    ready() {}
  }
  return { draw: Sink };
});
vi.mock('../src/frontier/army/ranks', () => ({ Ranks: draw }));
vi.mock('../src/frontier/army/effects', async (load) => ({
  ...(await load()),
  Effects: draw,
}));
vi.mock('../src/frontier/army/litter', () => ({ Litters: draw }));
vi.mock('../src/frontier/army/remains', () => ({ Remains: draw }));
vi.mock('../src/frontier/army/standards', () => ({ Standards: draw }));
vi.mock('../src/frontier/army/shade', () => ({ Shade: draw }));
vi.mock('../src/frontier/army/siege', () => ({
  Siege: class extends draw {
    approach() {}
  },
}));
vi.mock('../src/frontier/army/moments', () => ({ moments() {} }));
vi.mock('../src/frontier/army/command', () => ({
  command: (_ctx, companies) => {
    ranks = companies;
    return { pointed() {}, draw() {} };
  },
}));

it('places the whole Watch at the market before either wagon lane becomes playable', async () => {
  vi.stubGlobal('location', { search: '' });
  const { mount } = await import('../src/frontier/army').finally(() => vi.unstubAllGlobals());
  const sim = new SimBridge(17, true, true);
  sim.speed = 0;
  const floor = { heightAt: () => 14.1 };
  const solids = new Solids(floor);
  solids.add('stone', -260, 4.13, 0.38, 1.6, -258.65, 4.13);
  // A skipped march must not sweep through obstacles between title and market.
  solids.add('stone', -258, -11, 0.38, 1.6, -258, 0.8);
  let update;
  await mount({
    sim,
    terrain: { ...floor, solids },
    camera: new PerspectiveCamera(),
    commander: { position: new Vector3(-262, 14.1, 1.85) },
    frame: (fn) => (update = fn),
    renderer: { compileAsync: async () => {} },
    toWorld: ({ x, z }, _, p) => p.set(x * 5, 14.1, z * 5),
  });
  update(1 / 60, 0);
  const feet = (id: string) => ranks.get(id)!.slots[0];
  expect(feet('player4').x).toBeLessThan(-259);
  deploy(sim, 'Fair', 16, true);
  expect(sim.order({ type: 'household', action: 'day-begin' })).toBeNull();
  update(1 / 60, 1);
  const actors = sim.senses().own.map((unit) => feet(unit.id));
  const street = newPayroll(undefined, 4, undefined, true);
  expect(actors).toHaveLength(6);
  for (const [i, foot] of actors.entries()) {
    const gap = ({ x, z }: { x: number; z: number }) => Math.hypot(x - foot.x, z - foot.z);
    expect(Math.min(...actors.slice(i + 1).map(gap))).toBeGreaterThan(1.4);
    expect(gap(street.clerk)).toBeGreaterThan(0.9);
    expect(gap(street.wagon)).toBeGreaterThan(1.5);
    expect(gap(street.prison)).toBeGreaterThan(1.5);
    // Keep the mouth of the turn free even at maximum steer.
    expect(foot.x).toBeGreaterThan(-256);
    expect(foot.z).toBeLessThan(-3);
  }
  const still = actors.map((p) => p.toArray());
  update(1 / 60, 2);
  expect(actors.map((p) => p.toArray())).toEqual(still);
});
