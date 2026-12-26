import { think, type Memory, type Senses } from '../src/brain';
import { keeps, point, SEASON, type YearPlan } from '../src/sim/year';

export function scriptedWar(seed: number) {
  return (seed < 10300 && Math.floor(seed / 20) % 5 < 3) || seed >= 10500;
}

export function schedule(seed: number) {
  let state = Math.imul(seed, 2654435761);
  function pick(size: number) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * size);
  }
  const rush = (1 + (seed % 2)) * SEASON;
  const slots = [240, 480, 720, 960, 1200].filter((slot) => slot !== rush);
  function slot() {
    return slots.splice(pick(slots.length), 1)[0] + 15 * pick(9);
  }
  const first = pick(5);
  return {
    split: 60 + 15 * pick(7),
    feint: slot(),
    withdraw: slot(),
    idle: slot(),
    rush: rush + 15 * pick(5),
    first,
    second: (first + 1 + pick(4)) % 5,
  };
}

export function scriptedTurn(info: Senses, book: Memory, script: ReturnType<typeof schedule>) {
  const { tick, seats, own } = info;
  const active = (start: number, duration: number) => tick >= start && tick < start + duration;
  if (active(script.idle, 60)) {
    for (const id of Object.keys(book.routes))
      if (!own.some((unit) => unit.id === id)) delete book.routes[id];
    return [];
  }
  const split = active(script.split, 75);
  const feint = active(script.feint, 90);
  const withdraw = active(script.withdraw, 60);
  const rush = active(script.rush, 180);
  const normal = think(info, book);
  if (!split && !feint && !withdraw && !rush) return normal;

  const plans = normal.filter(
    (plan) =>
      plan.do === 'recruit' || (plan.deal && ['mill', 'grain', 'store'].includes(plan.deal)),
  );
  book.aim = rush ? 'keep' : 'force';
  book.since = tick - 120;
  book.routes = {};
  const captains = [...new Set(own.map((unit) => unit.army))];
  for (const [index, army] of captains.entries()) {
    const switchCourt = (feint && tick - script.feint >= 30) || (split && index === 1);
    const court = seats[switchCourt ? script.second : script.first];
    const place = rush ? 'keep' : withdraw ? 'home' : court.id;
    const pos = point(rush ? keeps.enemy : withdraw ? keeps.player : court);
    const action = withdraw ? 'move' : 'attack';
    const ids = own.filter((unit) => unit.army === army).map((unit) => unit.id);
    for (const id of ids) book.routes[id] = `${action}:${place}:${pos.x}`;
    const plan: YearPlan = {
      id: `${tick}:script:${army}`,
      who: 'everyone',
      do: action,
      army,
      ids,
      pos,
      place,
      start: { fact: 'now' },
      until: { fact: 'done' },
      ifFail: 'skip',
    };
    plans.push(plan);
    if (withdraw && army === 2 && tick === script.withdraw)
      plans.push({ ...plan, id: `${plan.id}:repeat` });
  }
  return plans;
}
