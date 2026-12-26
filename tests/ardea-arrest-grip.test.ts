import { expect, test } from 'vitest';
import { Group, Matrix4, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import type { FrontierContext } from '../src/frontier/types';
import { seizure } from '../src/frontier/world/seizure';

test('escorts take opposite sleeves, walk together and release before boarding', () => {
  const scene = new Scene();
  const kitchen = new Group();
  kitchen.name = 'HelenaKitchen';
  scene.add(kitchen);
  const day = { stage: 'choice', began: 0, turn: { across: 0, yaw: 0 } };
  const sim = { year: { tick: 0, household: { day } }, alpha: 0 };
  const cast = seizure({
    sim,
    scene,
    terrain: { heightAt: () => 0 },
    camera: new PerspectiveCamera(),
    commander: { position: new Vector3(-256.3, 0, 2.05) },
  } as unknown as FrontierContext);
  const marcus = scene.getObjectByName('Marcus')!;
  const p = new Vector3();
  const toSleeve = new Matrix4();
  const escorts = ['Right', 'Left'].map((side, i) => {
    const guard = scene.getObjectByName('PrisonEscort' + i)!;
    const arm = guard.children.filter(
      (mesh): mesh is Mesh => mesh instanceof Mesh && mesh.position.y === 1.323,
    )[i];
    const sleeve = marcus.getObjectByName('Marcus' + side + 'Forearm')!.parent!;
    return {
      guard,
      arm,
      sleeve,
      min: Infinity,
      max: 0,
      space: Infinity,
      separation: Infinity,
      missed: 0,
    };
  });
  for (let frame = 35 * 60; frame <= 42 * 60; frame++) {
    const t = frame / 60;
    sim.year.tick = Math.floor(t);
    sim.alpha = t % 1;
    cast.draw(t);
    marcus.updateMatrixWorld(true);
    for (const sample of escorts) {
      const { guard, arm, sleeve } = sample;
      guard.updateMatrixWorld(true);
      sample.space = Math.min(sample.space, guard.position.distanceTo(marcus.position));
      toSleeve.copy(sleeve.matrixWorld).invert().multiply(arm.matrixWorld);
      if (t >= 40)
        sample.separation = Math.min(
          sample.separation,
          p.set(0, -0.625, 0.084).applyMatrix4(toSleeve).length(),
        );
      if (t < 37.5 || t > 39.65) continue;
      expect(arm.scale.toArray()).toEqual([1, 1, 1]);
      // Distance of the actual glove to the axis of the 9–10 cm sleeve.
      const verts = arm.geometry.getAttribute('position');
      let near = Infinity;
      for (let j = 0; j < verts.count; j++) {
        if (verts.getY(j) > -0.55) continue;
        p.fromBufferAttribute(verts, j).applyMatrix4(toSleeve);
        near = Math.min(near, Math.hypot(p.x, p.z, Math.max(0, p.y, -0.3 - p.y)));
      }
      sample.min = Math.min(sample.min, near);
      if (t >= 37.97 && t <= 39.1) {
        sample.max = Math.max(sample.max, near);
        p.set(0, -0.625, 0.084).applyMatrix4(toSleeve);
        sample.missed = Math.max(sample.missed, Math.hypot(p.x, p.z, Math.max(0, p.y, -0.3 - p.y)));
      }
    }
  }
  for (const { space, min, max, separation, missed } of escorts) {
    expect(space).toBeGreaterThan(0.69);
    expect(min).toBeGreaterThan(0.08);
    expect(max).toBeLessThan(0.108);
    expect(missed).toBeLessThan(0.15);
    expect(separation).toBeGreaterThan(0.38);
  }
});
