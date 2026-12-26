import { reach } from '../../sim/holdings';
import type { SimBridge } from '../sim';

type View = ReturnType<SimBridge['senses']>;

// Observe consecutive rendered views only. Loading a save, skipping ahead or
// spotting an existing enemy must never stage a new arrival or an old victory.
export class Occasions {
  private previous?: View;
  private year?: SimBridge['year'];
  readonly arrivals = new Set<string>();
  readonly salutes = new Set<string>();

  observe(sim: SimBridge, view: View) {
    this.arrivals.clear();
    this.salutes.clear();
    const last = this.previous;
    if (last === view) return;
    const continuous =
      this.year === sim.year && last && view.tick >= last.tick && view.tick <= last.tick + 1;
    this.previous = view;
    this.year = sim.year;
    if (!continuous || !sim.speed) return;

    for (const unit of view.own)
      if (!last.own.some((prior) => prior.id === unit.id)) this.arrivals.add(unit.id);

    if (last.tick === view.tick) return;
    const gather = (site: { x: number; z: number }) => {
      for (const unit of view.own)
        if (unit.stance !== 'back' && Math.hypot(unit.x - site.x, unit.z - site.z) <= reach)
          this.salutes.add(unit.id);
    };
    for (const site of view.villages ?? [])
      if (
        site.owner === 'player' &&
        last.villages?.some((v) => v.id === site.id && v.owner !== 'player')
      )
        gather(site);
    for (const seat of view.seats)
      if (
        seat.guard === 'player' &&
        last.seats.some((s) => s.id === seat.id && s.guard !== 'player')
      )
        gather(seat);
  }
}
