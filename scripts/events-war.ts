import { memory, resolveTurn, senses, styles, think } from '../src/brain';
import { distance } from '../src/sim/data';
import { scheduleEvent, type EventMode } from '../src/sim/events';
import { count, newYear, sides, stepYear, THAW, YEAR_VERSION } from '../src/sim/year';

export function war(index: number, events?: EventMode) {
  const first = index % styles.length;
  const second =
    (first + 1 + (Math.floor(index / styles.length) % (styles.length - 1))) % styles.length;
  const pair = { player: styles[first], enemy: styles[second] };
  return {
    index,
    pair,
    year: newYear(Math.imul(index + 31, 2654435761), null, YEAR_VERSION, { events }),
    books: { player: memory(pair.player), enemy: memory(pair.enemy) },
    visited: new Set<string>(),
    leader: 0,
    changes: 0,
    lead15: 0,
    proofs: 0,
    quiet: 0,
    gap: 0,
    first: 0,
    majority: 0,
  };
}
export type War = ReturnType<typeof war>;

export function advance(game: War, seconds: number) {
  const { year, books, index } = game;
  for (let elapsed = 0; elapsed < seconds && !year.winner; elapsed++) {
    if (year.tick % 15 === 0) {
      const turns = sides.map((side) => think(senses(year, side), books[side]));
      for (const offset of [0, 1]) {
        const slot = (offset + index + year.tick / 15) % 2;
        const side = sides[slot];
        resolveTurn(year, side, turns[slot], books[side]);
      }
    }
    stepYear(year);
    let proofs = 0;
    for (const seat of year.seats) {
      proofs += Number(!!seat.hearings.player.proof) + Number(!!seat.hearings.enemy.proof);
      if (!game.visited.has(seat.id) && year.units.some((unit) => distance(unit, seat) < 4.5))
        game.visited.add(seat.id);
    }
    const fight =
      year.shots.player.length || year.shots.enemy.length || year.events?.lastAction === year.tick;
    game.quiet = fight || proofs !== game.proofs ? 0 : game.quiet + 1;
    game.proofs = proofs;
    game.gap = Math.max(game.gap, game.quiet);
    const ours = count(year.seats, 'player');
    const theirs = count(year.seats, 'enemy');
    if (!game.first && ours + theirs) game.first = year.tick;
    if (!game.majority && Math.max(ours, theirs) >= 3) game.majority = year.tick;
    const ahead = Math.sign(ours - theirs);
    if (ahead && game.leader && ahead !== game.leader) game.changes++;
    if (ahead) game.leader = ahead;
    if (year.tick === 900) game.lead15 = ahead;
  }
}

export function beforeWarning(game: War): War {
  const { year } = game;
  const event = year.events?.history.at(-1);
  if (!event || event.announced !== year.tick) return game;
  return {
    ...game,
    year: {
      ...year,
      events: { ...year.events!, history: year.events!.history.slice(0, -1) },
      bridge: event.kind === 'flood' ? null : year.bridge,
      news: year.news.slice(0, -1),
    },
  };
}

export function rollout(source: War, line?: string) {
  const game = beforeWarning(source);
  const branch = structuredClone({
    ...game,
    gap: 0,
    changes: 0,
    year: { ...game.year, news: game.year.news.slice(-6), journal: [] },
  });
  if (line) {
    branch.year.events ??= { mode: 'rule', history: [], lastAction: game.year.tick - game.quiet };
    if (!scheduleEvent(branch.year, line)) throw Error(`Invalid rollout: ${line}`);
  } else {
    delete branch.year.events;
  }
  advance(branch, 120);
  return branch;
}

export function summerLoss({ year }: War) {
  if (year.tick <= 960 || year.summer === 'neutral') return null;
  return year.winner !== 'draw' && year.winner !== year.summer;
}

export function finishRollout(branch: War) {
  const game = beforeWarning(branch);
  delete game.year.events;
  advance(game, THAW);
  return summerLoss(game);
}
