import { expect, test } from 'vitest';
import { Group, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import type { FrontierContext } from '../src/frontier/types';
import { actor, seizure } from '../src/frontier/world/seizure';

function convoyScene() {
  const scene = new Scene();
  const kitchen = new Group();
  kitchen.name = 'HelenaKitchen';
  scene.add(kitchen);
  const day = { stage: 'lead', began: 0, resolved: 0, acceptedAt: -5, toldHelenaAt: 17 };
  const sim = { year: { tick: 0, household: { day } }, alpha: 0 };
  const cast = seizure({
    sim,
    scene,
    terrain: { heightAt: () => 0 },
    camera: new PerspectiveCamera(),
    commander: { position: new Vector3(-256.3, 0, 2.05) },
  } as unknown as FrontierContext);
  return { scene, sim, cast };
}

test('escorts and carrier flex both knees, transfer weight and roll through planted soles', () => {
  const { scene, sim, cast } = convoyScene();
  const actors = ['PrisonEscort0', 'PrisonEscort1', 'PrisonCarrier'].map((name) => {
    const root = scene.getObjectByName(name)!;
    const feet = ['LeftBoot', 'RightBoot'].map((side) => ({
      foot: root.getObjectByName(side) as Mesh,
      maxBend: 0,
      maxLift: 0,
      minPitch: 0,
      maxPitch: 0,
      planted: false,
      last: new Vector3(),
      drift: 0,
      stance: 0,
    }));
    return { root, feet };
  });
  const v = new Vector3();
  for (let frame = 0; frame < 180; frame++) {
    const t = frame / 60;
    sim.year.tick = Math.floor(t);
    sim.alpha = t % 1;
    cast.draw(45);
    for (const { root, feet } of actors) {
      root.updateMatrixWorld(true);
      let support = Infinity;
      for (const sample of feet) {
        const { foot } = sample;
        const shin = foot.parent!;
        const pitch = shin.parent!.rotation.x + shin.rotation.x + foot.rotation.x;
        sample.minPitch = Math.min(sample.minPitch, pitch);
        sample.maxPitch = Math.max(sample.maxPitch, pitch);
        sample.maxBend = Math.max(sample.maxBend, shin.rotation.x);
        // Measure the actual mesh in world space, including heel and toe.
        const vertices = foot.geometry.getAttribute('position');
        let height = Infinity;
        for (let i = 0; i < vertices.count; i++) {
          v.fromBufferAttribute(vertices, i).applyMatrix4(foot.matrixWorld);
          height = Math.min(height, v.y - root.position.y);
        }
        sample.maxLift = Math.max(sample.maxLift, height);
        support = Math.min(support, height);
        const planted = Math.abs(pitch) < 1e-6 && height < 1e-5;
        v.setFromMatrixPosition(foot.matrixWorld);
        if (frame > 0 && t <= 0.17 && planted && sample.planted)
          expect(v.distanceTo(sample.last), root.name).toBeLessThan(0.085);
        if (planted && sample.planted && t > 0.17) {
          sample.drift = Math.max(sample.drift, v.distanceTo(sample.last));
          sample.stance++;
        }
        sample.planted = planted;
        sample.last.copy(v);
      }
      expect(Math.abs(support), root.name).toBeLessThan(0.001);
    }
  }
  for (const { root, feet } of actors) {
    for (const step of feet) {
      expect(step.maxBend, root.name).toBeGreaterThan(0.94);
      expect(step.maxLift, root.name).toBeGreaterThan(0.06);
      expect(step.minPitch, root.name).toBeLessThan(-0.18);
      expect(step.maxPitch, root.name).toBeGreaterThan(0.35);
      expect(step.stance, root.name).toBeGreaterThan(20);
      expect(step.drift, root.name).toBeLessThan(0.002);
    }
  }
  expect(new Set(actors.map((a) => a.feet[0].maxBend.toFixed(2))).size).toBe(3);
});

test('escorts flex their free elbows without moving plates, signals or arrests', () => {
  const { scene, sim, cast } = convoyScene();
  function arms(name: string) {
    return scene
      .getObjectByName(name)!
      .children.filter((mesh): mesh is Mesh => mesh instanceof Mesh && mesh.position.y === 1.323);
  }
  const escorts = [...arms('PrisonEscort0'), ...arms('PrisonEscort1')];
  expect(escorts).toHaveLength(4);
  for (const arm of arms('PrisonCarrier')) expect(arm.morphTargetInfluences).toBeUndefined();
  const palms = escorts.map((arm) => {
    const p = arm.geometry.getAttribute('position');
    const delta = arm.geometry.morphAttributes.position[0];
    let wrist = -1;
    let plateDrift = 0;
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) > -0.23)
        plateDrift = Math.max(plateDrift, Math.hypot(delta.getY(i), delta.getZ(i)));
      if (Math.abs(p.getY(i) + 0.56) < 0.001) wrist = i;
    }
    expect(wrist).toBeGreaterThanOrEqual(0);
    expect(plateDrift).toBe(0);
    return { arm, wrist, start: p.getZ(wrist), low: Infinity, high: 0 };
  });
  for (let frame = 36 * 60; frame <= 45 * 60; frame++) {
    const t = frame / 60;
    cast.draw(t);
    if ((t >= 36.6 && t <= 42) || t === 45)
      for (const arm of escorts) expect(arm.morphTargetInfluences![0]).toBe(0);
  }
  const position = new Vector3();
  for (let frame = 1; frame <= 180; frame++) {
    sim.year.tick = Math.floor(frame / 60);
    sim.alpha = frame / 60 - sim.year.tick;
    cast.draw(45);
    if (frame < 60) continue;
    for (const palm of palms) {
      palm.arm.getVertexPosition(palm.wrist, position);
      const shift = position.z - palm.start;
      palm.high = Math.max(palm.high, shift);
      palm.low = Math.min(palm.low, shift);
    }
  }
  for (const { low, high } of palms) {
    expect(high - low).toBeGreaterThan(0.06);
    expect(high).toBeLessThan(0.12);
  }
});

test('reusing a portrait during the raid or cloning it for a receiver never stacks helmets or hair', () => {
  for (const role of ['marcus', 'escort']) {
    const head = new Group();
    head.position.y = 1.48;
    const face = new Group();
    head.add(face);
    const fit = (pivot: Group) => actor(0x293d5a, 0xb97448, true, false, role, pivot);
    fit(head);
    const first = head.getObjectByName('StreetHeadwear')!;
    expect(first).toBeDefined();
    fit(head);
    expect(head.children).toHaveLength(2);
    expect(head.children).toContain(face);
    expect(first.parent).toBeNull();
    const copy = head.clone();
    fit(copy);
    expect(copy.children).toHaveLength(2);
    expect(head.children).toHaveLength(2);
  }
});

test('both escorts and Marcus plant each boot while holding and releasing the sleeve', () => {
  const { scene, sim, cast } = convoyScene();
  Object.assign(sim.year.household.day, {
    stage: 'choice',
    turn: { travel: 1.56, across: 0.95, yaw: 0 },
  });
  const feet = ['PrisonEscort0', 'PrisonEscort1', 'Marcus'].flatMap((actor) =>
    ['LeftBoot', 'RightBoot'].map((name) => ({
      foot: scene.getObjectByName(actor)!.getObjectByName(name)!,
      last: new Vector3(),
      planted: false,
      stance: 0,
    })),
  );
  const v = new Vector3();
  for (let frame = 22 * 60; frame <= 39.64 * 60; frame++) {
    const t = frame / 60;
    sim.year.tick = Math.floor(t);
    sim.alpha = t % 1;
    cast.draw(t, true);
    if (t < 38) continue;
    for (const step of feet) {
      step.foot.getWorldPosition(v);
      const planted = Math.abs(v.y - 0.08) < 1e-6;
      if (planted && step.planted) {
        expect(v.distanceTo(step.last), step.foot.name).toBeLessThan(0.002);
        step.stance++;
      }
      step.planted = planted;
      step.last.copy(v);
    }
  }
  for (const step of feet) expect(step.stance).toBeGreaterThan(10);
});
