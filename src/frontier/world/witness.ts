import type { FrontierContext } from '../types';
import { reach } from '../../sim/holdings';

type Observation = ReturnType<FrontierContext['sim']['senses']>;
export type Village = NonNullable<Observation['villages']>[number];
export const derelict = (site: Village) => site.burnedUntil > 0 && site.owner === 'neutral';

export function witnessedClaim(state: Witness, site: Village) {
  return (
    state.continuous &&
    (site.owner === 'player' ||
      (site.owner === 'enemy' &&
        state.info.foes.some((foe) => Math.hypot(foe.x - site.x, foe.z - site.z) <= reach)))
  );
}

export function witness(ctx: Pick<FrontierContext, 'sim'>) {
  const initial = ctx.sim.senses();
  let journal = ctx.sim.year.journal.length;
  const listeners: ((info: Observation) => void)[] = [];
  const state = {
    info: initial,
    villages: initial.villages!,
    continuous: false,
    visible: new Set<string>(),
    changed(listener: (info: Observation) => void) {
      listeners.push(listener);
    },
    refresh() {
      if (journal !== ctx.sim.year.journal.length) observe(ctx.sim.senses());
    },
  };
  function observe(info: Observation) {
    journal = ctx.sim.year.journal.length;
    state.continuous = info.tick === state.info.tick + 1;
    state.info = info;
    state.visible.clear();
    for (const unit of info.own) state.visible.add(unit.id);
    for (const unit of info.foes) state.visible.add(unit.id);
    info.villages!.forEach((site, index) => Object.assign(state.villages[index], site));
    for (const listener of listeners) listener(info);
  }
  observe(initial);
  ctx.sim.onTick(() => observe(ctx.sim.senses()));
  return state;
}

export type Witness = ReturnType<typeof witness>;
