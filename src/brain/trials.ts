import { answerAlarm, decisionDue, memory, resolveTurn, senses, styles, think } from './index';
import {
  BASE_VERSION,
  count,
  escort,
  issue,
  keeps,
  kinds,
  leaning,
  march,
  newYear,
  sides,
  stepYear,
  type Year,
} from '../sim/year';
import { distance, other } from '../sim/data';
import { capacity } from '../sim/keep';
import type { Memory, Senses } from './index';

export function marchTimes() {
  const town: number[] = [],
    across: number[] = [];
  for (const side of sides)
    for (const seed of kinds.keys()) {
      for (const route of [town, across]) {
        const year = newYear(seed);
        const army = year.units.filter((unit) => unit.side === side && unit.army === 0);
        const pos = route === town ? year.seats[side === 'player' ? 0 : 4] : keeps[other(side)];
        const error = issue(year, side, {
          type: 'field',
          ids: army.map((unit) => unit.id),
          stance: 'hold',
          pos,
        });
        if (error) throw Error(error);
        for (const unit of army) {
          let seconds = 0;
          while (distance(unit, unit.goal) > 0.001) {
            if (++seconds >= 480) throw Error('Spring route did not finish.');
            Object.assign(unit, march(unit, unit.goal, seconds));
          }
          route.push(seconds);
        }
      }
    }
  return { town, across };
}

function canAnswer(info: Senses) {
  return info.calls.some((call) => {
    if (call.id * 15 !== info.tick) return false;
    const seat = info.seats.find((item) => item.id === call.place)!;
    if (call.need !== 'trade' && leaning(seat, info.side) >= 16) return false;
    if (call.need === 'escort') return escort(info.own, seat) || info.realm.gold >= 20;
    return (call.need === 'gold' ? info.realm.gold : info.realm.food) >= 15;
  });
}

export function trial(index: number) {
  const first = index % styles.length;
  const second = (first + 1 + (Math.floor(index / 5) % 4)) % 5;
  const pair = { player: styles[first], enemy: styles[second] };
  const books = { player: memory(pair.player), enemy: memory(pair.enemy) };
  const year = newYear(Math.imul(index + 31, 2654435761));
  return { ...runTrial(index, year, books), pair };
}

type Prices = NonNullable<Year['prices']>;
export function baseTrial(
  index: number,
  onTick?: (year: Year) => void,
  onPrices?: (prices: Prices) => void,
  legacy?: Year['legacy'],
  pace?: Year['pace'],
) {
  const player = styles[index % styles.length];
  const books = { player: memory(player, false), enemy: memory(undefined, false) };
  const year = newYear(Math.imul(index + 31, 2654435761), null, BASE_VERSION, { legacy, pace });
  return {
    ...runTrial(index, year, books, onTick, onPrices),
    pair: { player, enemy: 'Veyra' },
    rivalDecisions: books.enemy.turn,
    swayAttempts: { player: books.player.swayAttempts ?? 0, enemy: books.enemy.swayAttempts ?? 0 },
  };
}

function runTrial(
  index: number,
  year: Year,
  books: Record<'player' | 'enemy', Memory>,
  onTick?: (year: Year) => void,
  onPrices?: (prices: Prices) => void,
) {
  const last = { player: 0, enemy: 0 };
  const lastChoice = { player: 0, enemy: 0 };
  const full = { player: { gold: 0, food: 0 }, enemy: { gold: 0, food: 0 } };
  let firstOath = 0,
    majority = 0,
    leader = 0,
    changes = 0;
  let decisions = 0,
    gap = 0,
    opportunities = 0,
    quiet = 0;
  while (!year.winner) {
    const views = sides.map((side) => senses(year, side));
    const turns = views.map((info) =>
      decisionDue(year, info.side) ? think(info, books[info.side]) : undefined,
    );
    for (const offset of [0, 1]) {
      const slot = (offset + index + year.tick / 15) % 2;
      const side = sides[slot];
      const turn = turns[slot];
      if (!turn) continue;
      const start = year.journal.length;
      resolveTurn(year, side, turn, books[side]);
      if (year.prices) onPrices?.(year.prices);
      if (start < year.journal.length) {
        decisions++;
        gap = Math.max(gap, year.tick - last[side]);
        last[side] = year.tick;
      }
      if (start < year.journal.length || canAnswer(views[slot])) {
        quiet = Math.max(quiet, year.tick - lastChoice[side]);
        lastChoice[side] = year.tick;
      }
    }
    for (let second = 0; second < 15 && !year.winner; second++) {
      stepYear(year);
      if (year.politics) for (const side of sides) answerAlarm(year, side, books[side]);
      onTick?.(year);
      for (const side of sides) {
        if (year.realms[side].gold >= 500) full[side].gold++;
        if (year.realms[side].food >= capacity(year.realms[side], 'food')) full[side].food++;
      }
      const ours = count(year.seats, 'player'),
        theirs = count(year.seats, 'enemy');
      if (!firstOath && ours + theirs) firstOath = year.tick;
      if (!majority && Math.max(ours, theirs) >= 3) majority = year.tick;
      const ahead = Math.sign(ours - theirs);
      if (ahead && leader && ahead !== leader) changes++;
      if (ahead) leader = ahead;
    }
    for (const side of sides)
      opportunities += year.calls[side].filter((call) => call.id * 15 === year.tick).length;
  }
  return {
    year,
    full,
    firstOath,
    majority,
    changes,
    decisions,
    opportunities,
    gap: Math.max(gap, year.tick - last.enemy, year.tick - last.player),
    quiet: Math.max(quiet, year.tick - lastChoice.player, year.tick - lastChoice.enemy),
  };
}
