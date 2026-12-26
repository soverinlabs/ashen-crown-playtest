import { ruleFor } from '../../sim/soldiers';
import type { Squad } from '../../sim/year';
import type { SimBridge } from '../sim';

type Intel = ReturnType<SimBridge['senses']>;
type Foe = Intel['foes'][number];

export class FieldSight {
  intel: Intel;
  readonly known = new Set<string>();
  readonly foes = new Map<string, Foe>();
  readonly last = new Map<string, Foe>();
  readonly units: Squad[] = [];
  private observed = new Map<string, Squad>();
  private count = -1;
  private orders = -1;

  constructor(private sim: SimBridge) {
    this.intel = sim.senses();
    this.collect();
  }

  refresh() {
    const { year } = this.sim;
    if (
      this.intel.tick === year.tick &&
      this.count === year.units.length &&
      this.orders === year.journal.length
    )
      return;
    if (this.intel.tick !== year.tick) {
      this.last.clear();
      if (this.intel.tick + 1 === year.tick) {
        for (const [id, foe] of this.foes) this.last.set(id, foe);
      } else this.observed.clear();
    }
    this.intel = this.sim.senses();
    this.collect();
  }

  private collect() {
    const { year } = this.sim;
    this.count = year.units.length;
    this.orders = year.journal.length;
    this.known.clear();
    this.foes.clear();
    this.units.length = 0;
    for (const own of this.intel.own) this.known.add(own.id);
    for (const unit of year.units) if (this.known.has(unit.id)) this.units.push(unit);
    for (const foe of this.intel.foes) {
      this.known.add(foe.id);
      this.foes.set(foe.id, foe);
      const unit = this.observe(foe, this.observed.get(foe.id));
      this.observed.set(foe.id, unit);
      this.units.push(unit);
    }
    for (const id of this.observed.keys()) if (!this.foes.has(id)) this.observed.delete(id);
  }

  private observe(foe: Foe, prior?: Squad): Squad {
    const from = this.last.get(foe.id) ?? foe;
    const unit: Squad = prior ?? {
      id: foe.id,
      kind: foe.kind,
      side: 'enemy',
      army: foe.captain?.army ?? 0,
      x: foe.x,
      z: foe.z,
      hp: foe.hp,
      goal: from,
      stance: 'hold',
      moving: false,
      fired: -10,
      hit: -10,
    };
    if (this.last.has(foe.id) && foe.hp < unit.hp) unit.hit = this.intel.tick;
    unit.x = foe.x;
    unit.z = foe.z;
    unit.hp = foe.hp;
    // Seen men are counted at full health; their wounds are not visible.
    const rule = ruleFor(foe.kind);
    unit.men = foe.standing !== undefined && rule ? Array(foe.standing).fill(rule.hp) : undefined;
    unit.moving = from.x !== foe.x || from.z !== foe.z;
    unit.goal = foe;
    for (const shot of this.intel.shots) {
      if (shot.side === 'enemy' && shot.from.x === from.x && shot.from.z === from.z)
        unit.fired = this.intel.tick;
      if (shot.side === 'player' && shot.to.x === from.x && shot.to.z === from.z)
        unit.hit = this.intel.tick;
    }
    return unit;
  }

  fell(id: string) {
    const foe = this.last.get(id);
    return (
      foe &&
      this.intel.shots.some(
        (shot) => shot.fell && shot.side === 'player' && shot.to.x === foe.x && shot.to.z === foe.z,
      )
    );
  }
}
