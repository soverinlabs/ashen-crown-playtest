import type { Point } from './payroll';

// An army runner carries the register down the east side of the road to the fire.
export const registerLane = -133.42;
export const firePost = 51;
export const registry = 70;
export type RegisterRun = {
  z: number;
  phase: 'running' | 'returning' | 'secured' | 'burned' | 'posted';
};

export function validRegister(run: RegisterRun) {
  if (!run || !Number.isFinite(run.z) || run.z < firePost || run.z > registry) return false;
  switch (run.phase) {
    case 'running':
      return run.z > firePost;
    case 'returning':
      return run.z > firePost && run.z < registry;
    case 'burned':
      return run.z === firePost;
    case 'secured':
    case 'posted':
      return run.z === registry;
    default:
      return false;
  }
}

export function canTurnRunner(run: RegisterRun, p: Point) {
  return run.phase === 'running' && p.z < run.z && Math.hypot(registerLane - p.x, run.z - p.z) <= 3;
}

export function advanceRegister(run: RegisterRun, dt: number) {
  if (run.phase === 'running') {
    run.z = Math.max(firePost, run.z - 2.55 * dt);
    if (run.z === firePost) {
      run.phase = 'burned';
      return 'The register burned. You can still open the barrier.';
    }
  } else if (run.phase === 'returning') {
    run.z = Math.min(registry, run.z + 2.75 * dt);
    if (run.z === registry) {
      run.phase = 'secured';
      return 'The register is back. Post it at the barrier to turn a guard.';
    }
  }
}
