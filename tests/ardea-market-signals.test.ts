import { expect, test } from 'vitest';
import { yardCrew } from '../src/sim/convoy';
import { yardLots } from '../src/sim/payroll';
import { reachGrip } from '../src/frontier/world/reach-grip';
import { Group, Vector3 } from 'three/webgpu';
import { actor } from '../src/frontier/world/seizure';
import {
  callWitness,
  answerMarcus,
  acknowledgeCover,
  loaderPost,
} from '../src/frontier/world/marketSignals';

function palm(person: ReturnType<typeof actor>) {
  return person.root.worldToLocal(person.hand.localToWorld(new Vector3(0, -0.305, 0.084)));
}

test('Marcus signals before the witness answers, then both release without a root or foot shift', () => {
  const m = actor(0x293d5a, 0xb97448, true, false, 'marcus');
  const w = actor(0x127768, 0xb47451, false, false, 'parent');
  m.root.position.set(-221.1, 0, 5.5);
  w.root.position.set(-219.64, 0, 6.1);
  m.root.rotation.y = -1.7;
  w.root.rotation.y = -1.94;
  const boots = [m, w].flatMap((p) =>
    ['LeftBoot', 'RightBoot'].map((name) => p.root.getObjectByName(name)!),
  );
  const feet = () => boots.map((b) => b.getWorldPosition(new Vector3()));
  function pose(t: number, cargo = false) {
    m.pose(t, false);
    w.pose(t, false);
    const before = feet();
    callWitness(m, t, cargo ? { x: -222, z: 6.8 } : w.root.position, cargo);
    answerMarcus(w, t, m.root.position, cargo);
    expect(feet()).toEqual(before);
    return [palm(m), palm(w)];
  }
  const call = pose(0.3);
  expect(call[0].y).toBeGreaterThan(1.58);
  expect(call[1].y).toBeLessThan(0.8);
  expect(pose(0.3)).toEqual(call);
  const reply = pose(0.78);
  expect(reply[0].y).toBeLessThan(0.8);
  expect(reply[1].y).toBeGreaterThan(1.55);
  const attestation = pose(0.78, true);
  expect(attestation[1].y).toBeLessThan(1.5);
  expect(attestation[1].z).toBeGreaterThan(0.25);
  expect(pose(0.78)).toEqual(reply);
  expect(pose(1.15).every((p) => p.y < 0.8)).toBe(true);
});

test('Marcus points down the line to the cargo over the shoulder turn', () => {
  const m = actor(0x293d5a, 0xb97448, true, false, 'marcus');
  for (const angle of [-0.5, 0, 0.5, 1]) {
    m.pose(0.3, false);
    callWitness(m, 0.3, { x: 2 * Math.sin(angle), z: 2 * Math.cos(angle) }, true);
    const p = palm(m);
    expect(Math.abs(Math.atan2(p.x, p.z) - angle)).toBeLessThan(0.1);
    expect(p.y).toBeGreaterThan(1);
    expect(p.y).toBeLessThan(1.4);
  }
});

test.each([1, 2])(
  'moving crew countersigns to loader %i and the loader answers without dropping the lid',
  (lot) => {
    const m = actor(0x293d5a, 0xb97448, true, false, 'marcus');
    const w = actor(0x127768, 0xb47451, false, false, 'parent');
    const worker = actor(0x266060, 0xb68056, false, false, 'parent');
    const post = loaderPost(yardLots[lot]);
    worker.root.position.set(post.x, 0, post.z);
    worker.root.rotation.y = Math.PI / 2;
    const lid = new Group();
    lid.position.set(post.x + 0.45, 1.18, post.z - 0.15);
    const grip = reachGrip(worker.hand);
    const free = (person: typeof m) => person.otherHand.localToWorld(new Vector3(0, -0.305, 0.084));
    const direction = new Vector3(post.x, 0, post.z);
    for (let i = 0; i <= 90; i++) {
      const t = i / 60;
      const { marcus, porter } = yardCrew(661 / 60 + t);
      for (const [p, pos] of [
        [m, marcus],
        [w, porter],
      ] as const) {
        p.root.position.set(pos.x, 0, pos.z);
        p.root.rotation.y = pos.yaw;
        p.pose(t, true);
      }
      callWitness(m, t, post, true);
      answerMarcus(w, t, post, true);
      if (i === 18 || i === 47) {
        const p = i === 18 ? m : w;
        const arm = free(p).sub(p.root.position).setY(0);
        const aim = direction.clone().sub(p.root.position);
        expect(arm.angleTo(aim)).toBeLessThan(i === 18 ? 0.23 : 0.1);
        expect(arm.length()).toBeGreaterThan(0.45);
      }
      worker.pose(t, false, 0, 1.22);
      grip(lid, 1);
      const hold = worker.hand.localToWorld(new Vector3(0, -0.319, 0.084));
      const rest = free(worker);
      acknowledgeCover(worker, t, porter);
      expect(worker.hand.localToWorld(new Vector3(0, -0.319, 0.084))).toEqual(hold);
      if (t <= 0.69 || t === 1.5) expect(free(worker)).toEqual(rest);
      if (i === 66) expect(free(worker).y).toBeGreaterThan(1.65);
    }
  },
);
