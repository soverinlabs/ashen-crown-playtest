// The only door between Frontier and the rules. It runs the same sim and the same Veyra as the old front end.
import { answerAlarm, memory, playTurn, senses } from '../brain';
import {
  BASE_VERSION,
  issue,
  newYear,
  stepYear,
  localLife,
  type Squad,
  type Year,
  type YearOrder,
} from '../sim/year';

type Point = { x: number; z: number };

export class SimBridge {
  year: Year;
  book: ReturnType<typeof memory>;
  /** Sim seconds per real second. 0 holds the war. */
  speed = 1;
  private carry = 0;
  private before = new Map<string, Point>();
  private listeners = new Set<(year: Year) => void>();

  constructor(
    seed = 17,
    heir = false,
    winter = false,
    soldiers = winter && heir,
    solid = soldiers,
  ) {
    this.year = newYear(seed, null, BASE_VERSION, { pace: 'Fair', heir, winter, soldiers, solid });
    this.book = memory(undefined, false, undefined);
  }

  /** Advance by real seconds. Ticks happen at one per sim second. */
  advance(dt: number) {
    this.carry += Math.max(0, dt) * this.speed;
    while (this.carry >= 1 && !this.year.winner) {
      this.carry -= 1;
      this.tick();
    }
  }

  /** Jump forward whole sim seconds at once, for moments and tests. */
  skip(seconds: number) {
    for (let i = 0; i < seconds && !this.year.winner; i++) this.tick();
    this.carry = 0;
  }

  private tick() {
    const { year, book } = this;
    this.before.clear();
    for (const unit of year.units) this.before.set(unit.id, { x: unit.x, z: unit.z });
    if (!localLife(year) && year.tick % 15 === 0 && (year.tick || !book.turn))
      playTurn(year, 'enemy', book);
    stepYear(year);
    if (!localLife(year) && year.politics) answerAlarm(year, 'enemy', book);
    for (const fn of this.listeners) fn(year);
  }

  /** Fraction of the way to the next tick, for smooth motion between ticks. */
  get alpha() {
    return Math.min(1, this.carry);
  }

  /** Where a unit is drawn now: between its last and current tick positions. */
  at(unit: Squad, out: Point = { x: 0, z: 0 }) {
    const from = this.before.get(unit.id) ?? unit;
    const a = this.alpha;
    out.x = from.x + (unit.x - from.x) * a;
    out.z = from.z + (unit.z - from.z) * a;
    return out;
  }

  /** The player's orders go through the same referee as everyone else's. Returns a refusal, or null. */
  order(order: YearOrder) {
    return issue(this.year, 'player', order);
  }

  /** What the player's side can know right now. */
  senses() {
    return senses(this.year, 'player');
  }

  onTick(fn: (year: Year) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
