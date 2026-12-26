import type { Harbor } from './harbor-operation';

// Distance from Veyra’s final boarding position. The port rail clears the mast and passengers.
// Ashore, the same control follows the cleared strip north of the prison lane.
export function walkLimit(h: Harbor) {
  return h.sail ? 3.35 : h.flee ? 4.2 : 2.45;
}

export function walkHarbor(h: Harbor, dt: number, direction: number) {
  if (h.phase !== 'done' || !Number.isFinite(dt) || dt <= 0 || !direction) return;
  const next = (h.walk ?? 0) + Math.sign(direction) * Math.min(dt, 0.1) * 1.55;
  h.walk = Math.max(0, Math.min(walkLimit(h), next));
}
