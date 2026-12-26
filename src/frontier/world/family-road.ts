import type { Object3D } from 'three/webgpu';
import { brothers, meeting, rescueTravel, type Signal } from '../../sim/south-hollow';
import type { FrontierContext } from '../types';
import { portraitCopies } from './faces';
import { actor } from './seizure';

export function familyRoad(
  ctx: FrontierContext,
  signer?: ReturnType<typeof actor>,
  site: Object3D = ctx.scene,
) {
  const faces = portraitCopies(ctx.scene);
  const marcus = actor(0x476891, 0xb97448, true, false, 'marcus', faces('marcus'));
  const tomas = signer ?? actor(0x829352, 0xb47451, false, false, 'parent', faces('porter'));
  marcus.root.name = 'CrossroadsMarcus';
  tomas.root.name = 'HollowTomas';
  site.add(marcus.root, tomas.root);
  marcus.root.visible = tomas.root.visible = false;
  let time = 0;
  function place(
    person: typeof marcus,
    x: number,
    z: number,
    yaw: number,
    walking: boolean,
    arm = 0,
  ) {
    person.root.visible = true;
    person.root.position.set(x, ctx.terrain.heightAt(x, z), z);
    person.root.rotation.y = yaw;
    person.pose(time, walking, 0, arm);
    ctx.terrain.solids?.civilians.push(person.root.position);
  }
  return (s: Signal | undefined, dt: number) => {
    time += dt;
    marcus.root.visible = tomas.root.visible = false;
    if (!s || !brothers(s)) return;
    const decision = s.route.evidence!.decision;
    if (!decision && s.alarm === null) {
      const p = ctx.commander.position;
      const dx = p.x - meeting.x,
        dz = p.z - meeting.z;
      place(
        marcus,
        meeting.x,
        meeting.z,
        Math.atan2(dx, dz),
        false,
        Math.hypot(dx, dz) < 10 ? 1.72 + 0.25 * Math.sin(time * 5) : 0,
      );
      return;
    }
    if (decision !== 'reveal' && decision !== 'conceal') return;
    const tell = decision === 'reveal';
    const elapsed = s.departure ?? 0;
    if (!tell && elapsed < rescueTravel) {
      const walk = Math.max(0, elapsed - 0.45) * 2.2;
      const turn = 8.5;
      place(
        marcus,
        meeting.x - Math.min(turn, walk),
        meeting.z - Math.max(0, walk - turn),
        walk < turn ? -Math.PI / 2 : Math.PI,
        walk > 0,
        walk === 0 ? 1.3 : 0,
      );
    }
    if (!tell) return;
    // Marcus can only call his brother from this side of the closed crossbar.
    const run = Math.max(0, (elapsed - 0.45) / (rescueTravel - 0.45)) * 41.15;
    const ready = elapsed >= rescueTravel;
    const reunited = ready && s.alarm === false && s.outcome === 'both';
    const returning = reunited ? (s.returning ?? 0) : 0;
    const marched = reunited ? 0 : (s.returning ?? 0);
    const leave = Math.max(0, returning - 2.55);
    place(
      marcus,
      meeting.x + Math.min(9.95, run),
      meeting.z + Math.max(0, run - 9.95) - 1.45 * leave,
      run < 9.95 ? Math.PI / 2 : leave ? Math.PI : 0,
      (run > 0 && !ready) || (leave > 0 && returning < 7),
      ready && !leave && !marched ? 1.85 + Math.sin(time * 5) * 0.24 : 0,
    );
    place(
      tomas,
      -135.3,
      76.8 + (marched - returning) * 1.55,
      marched ? 0 : Math.PI,
      (returning > 0 && returning < 7) || (marched > 0 && marched < 7),
    );
  };
}
