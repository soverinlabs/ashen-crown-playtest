import { Group } from 'three/webgpu';
import { part } from '../ride/actor';
import { firePost, registerLane, type RegisterRun } from '../../sim/register-run';
import type { FrontierContext } from '../types';
import type { portraitCopies } from './faces';
import { actor } from './seizure';
import { Carving } from './paint';

export function registerRun(
  ctx: FrontierContext,
  stage: Group,
  portrait: ReturnType<typeof portraitCopies>,
) {
  const man = actor(0x983024, 0xbe8060, true, false, 'escort', portrait('guard'));
  const { root, hand } = man;
  root.name = 'RegistryRunner';
  hand.name = 'RegistryArm';
  const pages = new Carving();
  pages.block(0xffe6ab, 0, 0, 0, 0.36, 0.075, 0.49);
  for (const sign of [-1, 1]) {
    pages.block(0xaa1710, 0, sign * 0.05, 0, 0.4, 0.024, 0.53);
    pages.block(0xffbd4a, 0, sign * 0.065, 0, 0.07, 0.012, 0.54);
  }
  const book = pages.mesh();
  book.name = 'SealedRegister';
  const brazier = new Group();
  part(brazier, (bowl) => {
    bowl.rod(0x42372c, [0, 0, 0], [0, 0.74, 0], 0.31, 0.15, 8);
    bowl.rod(0x332723, [0, 0.68, 0], [0, 0.99, 0], 0.15, 0.45, 12);
    bowl.rod(0xff6214, [0, 0.99, 0], [0, 1.03, 0], 0.41, 0.38, 12);
  });
  const x = registerLane + 0.9;
  brazier.position.set(x, ctx.terrain.heightAt(x, firePost), firePost);
  const solid = ctx.terrain.solids?.add('stone', x, firePost, 0.44, 1.02);
  if (solid)
    Object.defineProperty(solid, 'active', { get: () => stage.visible && brazier.visible });
  const flames = new Group();
  part(flames, (embers) => {
    for (let i = 0; i < 9; i++) {
      const dx = 0.26 * Math.sin(i * 2.4),
        dz = 0.24 * Math.cos(i * 2.4);
      embers.rod(
        i % 2 ? 0xff8e1d : 0xffcc44,
        [dx, 0, dz],
        [dx * 0.55, 0.22 + (i % 4) * 0.07, dz * 0.7],
        0.11,
        0.011,
        5,
      );
    }
  });
  flames.position.y = 1;
  brazier.add(flames);
  stage.add(root, book, brazier);
  let last: RegisterRun | undefined;
  let burn = 0;
  return (run: RegisterRun | undefined, dt: number, time: number) => {
    root.visible = book.visible = !!run;
    if (!run) return;
    const burning = run.phase === 'burned';
    const moving = run.phase === 'running' || run.phase === 'returning';
    const angle = burning ? Math.PI / 2 : run.phase === 'running' ? Math.PI : 0;
    if (last !== run) {
      man.resetStride();
      root.rotation.y = angle;
      burn = burning ? 1 : 0;
      last = run;
    }
    root.rotation.y += (angle - root.rotation.y) * (1 - Math.exp(-dt * 11));
    root.position.set(registerLane, ctx.terrain.heightAt(registerLane, run.z), run.z);
    ctx.terrain.solids?.civilians.push(root.position);
    burn = burning ? Math.min(1, burn + dt * 1.4) : 0;
    man.pose(time, moving, 0.18, 1.5 - burn);
    hand.localToWorld(book.position.set(0, -0.625, 0.084));
    book.rotation.set(0.18, root.rotation.y, 0);
    if (burning) {
      book.position.lerp(brazier.position, Math.min(1, burn * 1.5));
      book.position.y = Math.max(book.position.y, brazier.position.y + 1.04);
    }
    book.scale.setScalar(1 - Math.max(0, burn * 2 - 1));
    book.visible = burn < 1 && run.phase !== 'posted';
    flames.scale.y = 0.8 + 0.14 * Math.sin(time * 13) + 1.5 * burn;
  };
}
