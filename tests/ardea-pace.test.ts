import { expect, test } from 'vitest';
import { Group, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import { storyTime } from '../src/frontier/flow/harbor';
import type { FrontierContext } from '../src/frontier/types';
import { beyond, seizure } from '../src/frontier/world/seizure';

const names = [
  'Helena',
  'Officer',
  'Collector',
  'Porter0',
  'Porter1',
  'StreetParent',
  'StreetChild',
  'PrisonEscort0',
  'PrisonEscort1',
  'PrisonCarrier',
  'SupplyDriver',
  'GrainCarrier',
  'Marcus',
];

// Sample rendered roots, including the extra distance each driver walks on a turn.
test.each(['choice', 'lead', 'passage', 'safe', 'move'] as const)(
  'Ardea %s walking pace',
  (stage) => {
    const scene = new Scene(),
      kitchen = new Group();
    kitchen.name = 'HelenaKitchen';
    scene.add(kitchen);
    const day = {
      stage,
      began: 0,
      resolved: 0,
      acceptedAt: stage === 'move' ? 0 : -5,
      wagonCm: stage === 'passage' ? 300 : undefined,
      toldHelenaAt: stage === 'lead' ? 17 : undefined,
      bread: stage === 'safe' ? 'take' : undefined,
      servedAt: stage === 'safe' ? 5 : undefined,
    };
    const sim = { year: { tick: 0, household: { day } }, alpha: 0 };
    const cast = seizure({
      sim,
      scene,
      terrain: { heightAt: () => 0 },
      camera: new PerspectiveCamera(),
      commander: { position: new Vector3(-256.3, 0, 2.05) },
    } as unknown as FrontierContext);
    const actors = names.map((name) => ({
      root: scene.getObjectByName(name)!,
      prev: new Vector3(),
      active: false,
      speed: 0,
      peakAt: 0,
    }));
    const fps = 60;
    const duration = { choice: 55, lead: 37, passage: 32, safe: 11, move: 5 }[stage];
    for (let frame = 0; frame <= fps * duration; frame++) {
      const t = frame / fps;
      sim.year.tick = Math.floor(t);
      sim.alpha = t % 1;
      cast.draw(stage === 'choice' ? storyTime(t) : 45);
      for (const a of actors) {
        if (a.root.visible && a.active) {
          const v = fps * a.root.position.distanceTo(a.prev);
          if (v > a.speed) {
            a.speed = v;
            a.peakAt = t;
          }
        }
        a.prev.copy(a.root.position);
        a.active = a.root.visible;
      }
    }
    for (const { root, speed, peakAt } of actors) {
      const label = root.name + ' at ' + peakAt.toFixed(2) + 's';
      if (root.name !== 'Marcus') expect(speed, label).toBeLessThan(1.9);
      else if (stage === 'choice') expect(speed, label).toBeGreaterThan(2.4);
      if (stage !== 'choice' && root.name.startsWith('Prison'))
        expect(speed, label).toBeCloseTo(1.76);
    }
    if (stage === 'passage' || stage === 'lead') {
      expect(cast.helena.x).toBeCloseTo(stage === 'passage' ? beyond.x : -234);
      expect(cast.helena.z).toBeCloseTo(stage === 'passage' ? beyond.z : 2.8);
    }
  },
);

test.each([9, 22])(
  'Helena keeps her stride when Veyra clears the wagon after %i seconds',
  (finish) => {
    const scene = new Scene(),
      kitchen = new Group();
    kitchen.name = 'HelenaKitchen';
    scene.add(kitchen);
    const day: {
      stage: string;
      began: number;
      acceptedAt: number;
      resolved?: number;
      wagonCm?: number;
    } = { stage: 'move', began: 0, acceptedAt: 0 };
    const sim = { year: { tick: 0, household: { day } }, alpha: 0 };
    const cast = seizure({
      sim,
      scene,
      terrain: { heightAt: () => 0 },
      camera: new PerspectiveCamera(),
      commander: { position: new Vector3(-256.3, 0, 2.05) },
    } as unknown as FrontierContext);
    const prev = new Vector3();
    let maxSpeed = 0;
    for (let frame = 0; frame <= 30 * (Math.max(finish, 18) + 5); frame++) {
      const t = frame / 30;
      if (t === finish) {
        expect(cast.helena.x).toBeGreaterThan(-251);
        expect(cast.helena.x).toBeLessThan(-230);
        day.stage = 'passage';
        day.resolved = t;
        day.wagonCm = 300;
      }
      sim.year.tick = Math.floor(t);
      sim.alpha = t % 1;
      cast.draw(45);
      if (frame) maxSpeed = Math.max(maxSpeed, prev.distanceTo(cast.helena) * 30);
      prev.copy(cast.helena);
    }
    expect(maxSpeed).toBeLessThan(1.9);
    expect(cast.helena.x).toBeCloseTo(beyond.x);
    expect(cast.helena.z).toBeCloseTo(beyond.z);
  },
);
