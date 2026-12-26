import { count, issue, newYear, stepYear, THAW, type recordYear, type Year } from '../../sim/year';
import type { Side } from '../../sim/types';

export type War = ReturnType<typeof recordYear>;
type Row = War['commands'][number];
type OrderWindow = Row & { indices: number[] };
export type Beat = OrderWindow & { command: Exclude<Row['command'], { type: 'raise' }> };

export function exclusion({ command, tick }: OrderWindow, ticks: number) {
  if (command.type === 'raise') return 'recruit';
  if (tick < 60 || (command.type === 'field' && tick === 60)) return 'opening';
  if (command.type === 'court') {
    if (command.deal === 'grain') return 'purchase';
    if (command.deal === 'pledge' && tick + 30 > ticks) return 'unresolved';
  }
  return null;
}

export function orderWindows(record: War) {
  const result: OrderWindow[] = [];
  const fields: Partial<Record<Side, OrderWindow>> = {};
  record.commands.forEach((row, index) => {
    const group = fields[row.side];
    if (row.command.type === 'field' && group && row.tick - group.tick <= 20) {
      group.indices.push(index);
      return;
    }
    const beat = { ...row, indices: [index] };
    if (row.command.type === 'field') fields[row.side] = beat;
    result.push(beat);
  });
  return result;
}

export function beats(record: War) {
  return orderWindows(record).filter((row): row is Beat => !exclusion(row, record.ticks));
}

export function opening(record: War) {
  return newYear(
    record.seed,
    record.options.spoil,
    record.version,
    record.options.demo ? { demo: true } : {},
  );
}

// Plans named to the council sit between battle orders. Each branch replays the ones it hasn't seen yet,
// at their own tick, before the battle order they preceded (a cloned prefix already carries the earlier ones).
export function council(
  record: War,
  year: Year,
  index: number,
  step: (tick: number) => unknown = (tick) => stepYear(year, tick - year.tick),
) {
  let refused = 0;
  const reports = record.reports ?? [];
  for (let next = year.council?.reports.length ?? 0; next < reports.length; next++) {
    const { tick, side, command, plan } = reports[next];
    if (reports[next].index !== index) break;
    step(tick);
    if (issue(year, side, command, plan)) refused++;
  }
  return refused;
}

function finish(record: War, year: Year, start: number, omitted: number[], delay = false) {
  let refused = 0;
  let pending = 0;
  function play(row: Row, tick: number) {
    stepYear(year, tick - year.tick);
    if (issue(year, row.side, row.command)) refused++;
  }
  function insertDelayed(until: number) {
    while (delay && pending < omitted.length) {
      const later = record.commands[omitted[pending]];
      if (later.tick + 20 > until) break;
      play(later, later.tick + 20);
      pending++;
    }
  }
  for (let index = start; index < record.commands.length; index++) {
    refused += council(record, year, index);
    if (omitted.includes(index)) continue;
    const row = record.commands[index];
    insertDelayed(row.tick);
    play(row, row.tick);
  }
  refused += council(record, year, record.commands.length);
  insertDelayed(Infinity);
  stepYear(year, THAW - year.tick);
  return { year, refused };
}

export function replayWithout(record: War, omitted: number[] = []) {
  return finish(record, opening(record), 0, omitted);
}

export function replayDelayed(record: War, indices: number[]) {
  return finish(record, opening(record), 0, indices, true);
}

export function outcome(year: Year) {
  if (!year.winner) throw Error('Expected a finished war.');
  const player = count(year.seats, 'player');
  const enemy = count(year.seats, 'enemy');
  const court =
    year.turning?.side === year.winner && player !== enemy && year.end === 'oaths'
      ? year.turning.place
      : null;
  const oaths = Object.fromEntries(year.seats.map(({ id, oath }) => [id, oath]));
  return { winner: year.winner, end: year.end, player, enemy, court, oaths };
}

export type Outcome = ReturnType<typeof outcome>;

export function compare(
  actual: Outcome,
  side: Side,
  replay: ReturnType<typeof replayWithout>,
  delayed?: Outcome,
) {
  const without = outcome(replay.year);
  const winnerChanged = actual.winner !== without.winner;
  const courtChanged = actual.court !== without.court;
  const margin = (result: Outcome) =>
    side === 'player' ? result.player - result.enemy : result.enemy - result.player;
  const marginChange = margin(without) - margin(actual);
  return {
    side,
    without,
    winnerChanged,
    courtChanged,
    marginChange,
    refused: replay.refused,
    delayed,
    decisive:
      (winnerChanged && delayed?.winner === without.winner) ||
      (courtChanged && delayed?.court === without.court),
    weighty: Math.abs(marginChange) >= 1,
  };
}

export type Label = ReturnType<typeof compare>;

export function checkBeat(record: War, actual: Outcome, beat: Beat, prefix?: Year) {
  const branch = (delay: boolean) =>
    prefix
      ? finish(
          record,
          structuredClone({ ...prefix, journal: [], news: [] }),
          beat.indices[0],
          beat.indices,
          delay,
        )
      : finish(record, opening(record), 0, beat.indices, delay);
  const removed = branch(false);
  const without = outcome(removed.year);
  const delayed =
    actual.winner !== without.winner || actual.court !== without.court
      ? outcome(branch(true).year)
      : undefined;
  return compare(actual, beat.side, removed, delayed);
}

export function labelBeats(record: War) {
  const original = replayWithout(record);
  if (original.refused || original.year.tick !== record.ticks) throw Error('Invalid finished war.');
  const actual = outcome(original.year);
  const prefix = opening(record);
  return beats(record).map((beat) => {
    const start = beat.indices[0];
    while (prefix.journal.length < start) {
      if (council(record, prefix, prefix.journal.length)) throw Error('Invalid report.');
      const row = record.commands[prefix.journal.length];
      stepYear(prefix, row.tick - prefix.tick);
      if (issue(prefix, row.side, row.command)) throw Error('Invalid journal.');
    }
    if (council(record, prefix, start)) throw Error('Invalid report.');
    stepYear(prefix, beat.tick - prefix.tick);
    return checkBeat(record, actual, beat, prefix);
  });
}
