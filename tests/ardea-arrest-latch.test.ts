import { expect, test } from 'vitest';
import { Group, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import type { FrontierContext, Terrain } from '../src/frontier/types';
import { Solids } from '../src/frontier/ride/solids';
import { seizure } from '../src/frontier/world/seizure';

function arrest(turn?: { across: number; yaw: number }) {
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
  const guard = get('PrisonEscort0');
  const arm = guard.children.find((m): m is Mesh => m instanceof Mesh && m.position.y === 1.323)!;
  return { get, guard, arm, hero, solids, draw };
}

test.each([0, 1.42])(
  'the escort plants, grips and turns the actual rear bolt with cart offset %s',
  (across) => {
    const { get, guard, arm, hero, solids, draw } = arrest({ across, yaw: across ? 0.88 : 0 });
    const marcus = get('Marcus'),
      bolt = get('PrisonLatch'),
      chain = get('MarcusRestraint');
    const boots = ['LeftBoot', 'RightBoot'].map((name) => guard.getObjectByName(name)!);
    const feet = boots.map(() => new Vector3());
    const previous = new Vector3(),
      priorHand = new Vector3(),
      priorHero = new Vector3();
    const knob = new Vector3(),
      palm = new Vector3(),
      shoulder = new Vector3();
    let joined = 0;
    for (let frame = 40 * 60; frame <= 45 * 60; frame++) {
      const t = frame / 60;
      if (t >= 41 && t <= 43) solids.move(hero, Math.PI / 2, 3.2 / 60, 0.32, 0);
      draw(t);
      arm.getWorldPosition(shoulder);
      arm.localToWorld(palm.set(0, -0.625, 0.084));
      bolt.localToWorld(knob.set(0.21, 0.08, 0));
      if (t >= 41) {
        expect(previous.distanceTo(guard.position) * 60).toBeLessThan(1.9);
        expect(priorHand.distanceTo(palm)).toBeLessThan(0.12);
        expect(priorHero.distanceTo(hero)).toBeLessThan(0.12);
        expect(guard.position.distanceTo(marcus.position)).toBeGreaterThan(0.69);
        const axis = palm.clone().sub(shoulder).setY(0);
        const offset = hero.clone().sub(shoulder).setY(0);
        const u = Math.min(1, Math.max(0, axis.dot(offset) / axis.lengthSq()));
        expect(offset.addScaledVector(axis, -u).length()).toBeGreaterThan(0.32);
      }
      if (t >= 42 && t <= 42.34) {
        expect(chain.visible).toBe(true);
        expect(
          chain.localToWorld(new Vector3(0, 0, 1)).distanceTo(bolt.getWorldPosition(new Vector3())),
        ).toBeLessThan(0.001);
        expect(palm.distanceTo(knob)).toBeLessThan(0.001);
        expect(arm.scale.toArray()).toEqual([1, 1, 1]);
        boots.forEach((boot, i) => {
          const p = boot.getWorldPosition(new Vector3());
          if (!joined) feet[i].copy(p);
          expect(p.distanceTo(feet[i])).toBeLessThan(0.002);
        });
        if (t === 42.15) expect(bolt.rotation.x).toBeLessThan(-0.45);
        joined++;
      }
      previous.copy(guard.position);
      priorHand.copy(palm);
      priorHero.copy(hero);
    }
    expect(joined).toBe(21);
    expect(palm.distanceTo(knob)).toBeGreaterThan(0.6);
    expect(bolt.rotation.x).toBeCloseTo(0, 12);
  },
);

test('the seated arrest in older saves has no active bolt or chain', () => {
  const { draw, get } = arrest();
  draw(42.15);
  expect(get('MarcusRestraint').visible).toBe(false);
  expect(get('PrisonLatch').rotation.x).toBe(0);
});
