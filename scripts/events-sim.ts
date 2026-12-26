import { styles } from '../src/brain';
import { eventKinds, type EventKind } from '../src/brain/events/lang';
import { clock, count, forced, SEASON, sides, type Year } from '../src/sim/year';
import { advance, rollout, summerLoss, war } from './events-war';

const size = Number(process.argv[2]);
if (!Number.isSafeInteger(size) || size < 1) throw Error('Usage: events-sim.ts N');
const rate = (part: number, total: number) =>
  total ? `${((100 * part) / total).toFixed(1)}% (${part}/${total})` : 'n/a';
function median(values: number[]) {
  values.sort((left, right) => left - right);
  return (values[Math.floor((size - 1) / 2)] + values[Math.floor(size / 2)]) / 2;
}
const lead = (year: Year) => count(year.seats, 'player') - count(year.seats, 'enemy');
const army = (year: Year) =>
  year.units.reduce((sum, unit) => sum + (unit.side === 'player' ? 1 : -1), 0);

console.log(
  'next/REPORT.md, 200 wars: 0 draws, mean 1417.8s, 87.4% free, 12.5 median lead changes, 33.9% summer reversals.',
);
console.log(
  'Help = extra favor or recruit. Weather: better oath margin vs no event at +120s, then squad margin. Shared help counts once per side. Last three columns: totals vs paired 120s controls.',
);

for (const mode of [undefined, 'rule', 'trained'] as const) {
  const rates = Object.fromEntries(styles.map((style) => [style, { wins: 0, games: 0 }]));
  const events = Object.fromEntries(
    eventKinds.map((kind) => [
      kind,
      {
        fired: 0,
        wars: 0,
        player: 0,
        enemy: 0,
        both: 0,
        neither: 0,
        quietSaved: 0,
        extraSwings: 0,
        extraVisits: 0,
      },
    ]),
  );
  const gaps: number[] = [],
    variety: number[] = [],
    swings: number[] = [];
  let draws = 0,
    seconds = 0,
    sworn = 0,
    free = 0,
    early = 0,
    comebacks = 0,
    behind = 0;
  let visits = 0,
    first = 0,
    majority = 0,
    reversals = 0,
    leaders = 0;
  for (let index = 0; index < size; index++) {
    const game = war(index, mode);
    const { year, pair } = game;
    const samples: string[] = [];
    const kinds = new Set<EventKind>();
    while (!year.winner) {
      const event = year.events?.history.at(-1);
      if (!event || event.announced !== year.tick) {
        advance(game, 30);
        continue;
      }
      const control = rollout(game);
      const previous = { gap: game.gap, changes: game.changes };
      game.gap = 0;
      advance(game, 120);
      const gap = game.gap;
      game.gap = Math.max(gap, previous.gap);
      if (year.tick < event.start) continue;
      const stats = events[event.kind];
      stats.fired++;
      kinds.add(event.kind);
      stats.quietSaved += control.gap - gap;
      stats.extraSwings += game.changes - previous.changes - control.changes;
      stats.extraVisits += game.visited.size - control.visited.size;
      const delta = lead(year) - lead(control.year) || army(year) - army(control.year);
      const weather = event.kind === 'fog' || event.kind === 'flood';
      const helped = weather
        ? delta > 0
          ? 'player'
          : delta < 0
            ? 'enemy'
            : 'neither'
        : event.helped.length === 2
          ? 'both'
          : (event.helped[0] ?? 'neither');
      if (helped === 'both') {
        stats.player++;
        stats.enemy++;
      }
      stats[helped]++;
      samples.push(`${clock(event.start)} ${event.kind} ${event.place}:${helped}`);
    }
    if (index < 5 && mode)
      console.log(
        `${mode} #${index} seed ${year.seed}, ${pair.player}/${pair.enemy}: ${samples.join(', ')}. 15m lead ${game.lead15}; ${year.winner} by ${year.end} at ${clock(year.tick)}, ${count(year.seats, 'player')}-${count(year.seats, 'enemy')}, ${game.changes} swings, gap ${game.gap}s.`,
      );
    for (const kind of kinds) events[kind].wars++;
    variety.push(kinds.size);
    gaps.push(game.gap);
    swings.push(game.changes);
    seconds += year.tick;
    visits += game.visited.size;
    if (game.first >= 120 && game.first <= 210) first++;
    if (!game.majority || game.majority >= SEASON) majority++;
    if (year.winner === 'draw') draws++;
    if (year.tick < SEASON && year.end === 'keep') early++;
    for (const seat of year.seats)
      if (seat.oath !== 'neutral') {
        sworn++;
        if (!forced(seat)) free++;
      }
    if (game.lead15 && year.tick > 900) {
      behind++;
      if (year.winner === (game.lead15 > 0 ? 'enemy' : 'player')) comebacks++;
    }
    const loss = summerLoss(game);
    if (loss !== null) {
      leaders++;
      if (loss) reversals++;
    }
    for (const side of sides) {
      rates[pair[side]].games++;
      if (year.winner === side) rates[pair[side]].wins++;
    }
  }
  const player = Object.values(events).reduce((sum, stats) => sum + stats.player, 0);
  const enemy = Object.values(events).reduce((sum, stats) => sum + stats.enemy, 0);
  console.log(mode ?? 'off', {
    wars: size,
    draws,
    meanSeconds: (seconds / size).toFixed(1),
    'free (>1/3)': rate(free, sworn),
    'quiet median/worst (fight or deed, not the 15s order gap)': [median(gaps), Math.max(...gaps)],
    'median lead changes (>=3)': median(swings),
    'comebacks at 15m': rate(comebacks, behind),
    'summer leader lost at 16m (25-40%)': rate(reversals, leaders),
    'first oath 2:00-3:30 (>=90%)': rate(first, size),
    'no majority before summer (>=90%)': rate(majority, size),
    'early keep losses (0)': early,
    courtsVisited: rate(visits, 5 * size),
    'kinds per war, median/min': [median(variety), Math.min(...variety)],
    'wars with fog (rules >=10%)': rate(events.fog.wars, size),
    'help player/Veyra (<=55% each)': [rate(player, player + enemy), rate(enemy, player + enemy)],
    'style wins (<=65%)': Object.fromEntries(
      styles.map((style) => [style, rate(rates[style].wins, rates[style].games)]),
    ),
  });
  console.table(events);
}
