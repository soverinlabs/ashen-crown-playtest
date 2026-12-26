import { expect, test } from 'vitest';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import type { FrontierContext, Terrain } from '../src/frontier/types';
import { Solids } from '../src/frontier/ride/solids';
import { seizure } from '../src/frontier/world/seizure';

function approach(turn: { travel: number; across: number; yaw: number }) {
  const scene = new Scene();
  const kitchen = new Group();
  kitchen.name = 'HelenaKitchen';
  scene.add(kitchen);
  const day = { stage: 'choice', began: 0, turn };
  const sim = { year: { tick: 0, household: { day } }, alpha: 0 };
  const terrain = { heightAt: () => 0 } as unknown as Terrain;
  const solids = new Solids(terrain);
  const hero = new Vector3(-253.19, 0, 0);
  solids.player = hero;
  const cast = seizure({
    sim,
    scene,
    terrain: { ...terrain, solids },
    camera: new PerspectiveCamera(),
    commander: { position: hero },
  } as unknown as FrontierContext);
  function draw(t: number) {
    solids.civilians.length = 0;
    sim.year.tick = Math.floor(t);
    sim.alpha = t % 1;
    cast.draw(t, true);
  }
  const get = (name: string) => scene.getObjectByName(name)!;

  return { get, hero, solids, draw };
}

// Actual paused positions, then skewed cart, early release and a moving player.
test.each([
  [1.58, 0.91, 0, -259.830566, 1.81252, 0],
  [1.53, 0.92, 0, -258.36, 2.76, 0],
  [1.56, 0.96, 0, -262.067, 2.22, 0],
  [1.58, 0.91, 0.86, -260, 2.83, 0],
  [0, 0, 0, -258, 2, 0],
  [1.58, 0.91, 0, -259.83, 1.81, 1],
])(
  'officer clears the cart, Veyra and family on approach %#',
  (travel, across, yaw, x, z, walk) => {
    const { get, hero, solids, draw } = approach({ travel, across, yaw });
    const guard = get('Officer').position;
    const people = ['Marcus', 'Helena', 'PrisonEscort0', 'PrisonEscort1'].map(
      (name) => get(name).position,
    );
    const previous = new Vector3(),
      before = new Vector3();
    hero.set(x, 0, z);
    let speed = 0,
      clearance = Infinity,
      gap = Infinity,
      shove = 0;
    for (let frame = 22 * 60; frame <= 30 * 60; frame++) {
      const t = frame / 60;
      if (walk && t >= 23.4 && t < 24.1) solids.move(hero, Math.PI / 2, 1.6 / 60, 0.32, 0);
      before.copy(hero);
      draw(t);
      shove = Math.max(shove, hero.distanceTo(before));
      if (t > 22) speed = Math.max(speed, previous.distanceTo(guard) * 60);
      previous.copy(guard);
      for (const actor of people) gap = Math.min(gap, actor.distanceTo(guard));
      const dx = guard.x + 260.55 - travel,
        dz = guard.z - 1.85 + across;
      const longitudinal = dx * Math.cos(yaw) - dz * Math.sin(yaw),
        lateral = dz * Math.cos(yaw) + dx * Math.sin(yaw);
      clearance = Math.min(
        clearance,
        Math.hypot(
          Math.max(0, -1.55 - longitudinal, longitudinal - 0.7),
          Math.max(0, Math.abs(lateral) - 0.58),
        ),
      );
    }
    expect(speed).toBeLessThan(1.9);
    expect(shove).toBeLessThan(0.001);
    expect(gap).toBeGreaterThan(0.67);
    expect(clearance).toBeGreaterThan(0.32);
    expect(guard.x).toBeCloseTo(-255, 4);
    expect(guard.z).toBeCloseTo(3.65, 4);
    if (walk) expect(hero.x).toBeGreaterThan(x + 1);
  },
);
