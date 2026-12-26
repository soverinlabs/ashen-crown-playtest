import { marchTimes, trial } from '../src/brain/trials';
import { styles } from '../src/brain';
import { forced, sides } from '../src/sim/year';

const wars = Number(process.argv[2] ?? 100);
if (!Number.isInteger(wars) || wars < 1) throw Error('Give a positive number of wars.');
const stats = Object.fromEntries(styles.map((style) => [style, { games: 0, wins: 0 }]));
const total = {
  oaths: 0,
  keep: 0,
  draws: 0,
  seconds: 0,
  leads: 0,
  reversals: 0,
  sworn: 0,
  free: 0,
  decisions: 0,
  calls: 0,
  gap: 0,
  quiet: 0,
};
const lengths: number[] = [];
const swings: number[] = [];
const stores = { player: { gold: 0, food: 0 }, enemy: { gold: 0, food: 0 } };
let earlyKeeps = 0;
let worst = 0;
let onTime = 0,
  lateMajority = 0;
for (let index = 0; index < wars; index++) {
  const { year, full, pair, decisions, gap, opportunities, quiet, firstOath, majority, changes } =
    trial(index);
  if (year.end === 'keep' && year.tick < 480) earlyKeeps++;
  for (const side of sides)
    for (const resource of ['gold', 'food'] as const) {
      stores[side][resource] += full[side][resource];
      worst = Math.max(worst, full[side][resource] / year.tick);
    }
  if (firstOath >= 120 && firstOath <= 210) onTime++;
  if (!majority || majority >= 480) lateMajority++;
  swings.push(changes);
  if (year.winner === 'draw') total.draws++;
  else total[year.end!]++;
  total.seconds += year.tick;
  lengths.push(year.tick);
  if (year.summer !== 'neutral' && year.tick > 960) {
    total.leads++;
    if (year.winner !== 'draw' && year.summer !== year.winner) total.reversals++;
  }
  for (const seat of year.seats)
    if (seat.oath !== 'neutral') {
      total.sworn++;
      if (!forced(seat)) total.free++;
    }
  for (const side of sides) {
    stats[pair[side]].games++;
    if (year.winner === side) stats[pair[side]].wins++;
  }
  total.decisions += decisions;
  total.calls += opportunities;
  total.gap = Math.max(gap, total.gap);
  total.quiet = Math.max(quiet, total.quiet);
}
const percent = (part: number, whole: number, digits = 1) =>
  whole ? ((100 * part) / whole).toFixed(digits) + '%' : 'n/a';
lengths.sort((first, second) => first - second);
swings.sort((first, second) => first - second);
const { town, across } = marchTimes();
console.log(
  `First oath 2:00 to 3:30: ${onTime}/${wars} (${percent(onTime, wars)}). No three before 8:00: ${lateMajority}/${wars} (${percent(lateMajority, wars)}).`,
);
console.log(
  `Lead changes, median: ${(swings[Math.floor((wars - 1) / 2)] + swings[Math.floor(wars / 2)]) / 2}. Spring march, both sides and all opening formations: nearest town ${Math.min(...town)} to ${Math.max(...town)}s, across the valley ${Math.min(...across)} to ${Math.max(...across)}s.`,
);
console.log(`${wars} wars: ${total.oaths} by oaths, ${total.keep} by keep. ${total.draws} draws.`);
console.log(
  `Keeps lost before summer: ${earlyKeeps}. Worst full store in one war: ${percent(worst, 1)}.`,
);
for (const side of sides) {
  const { gold, food } = stores[side];
  console.log(
    `${side} at capacity: gold ${gold}s (${percent(gold, total.seconds, 4)}), food ${food}s (${percent(food, total.seconds, 4)}).`,
  );
}
console.log(
  `Seconds: mean ${(total.seconds / wars).toFixed(1)}, median ${lengths[Math.floor(wars / 2)]}, range ${lengths[0]} to ${lengths.at(-1)}.`,
);
console.log(
  `Summer leaders lost: ${total.reversals}/${total.leads} (${percent(total.reversals, total.leads)}). Free oaths: ${total.free}/${total.sworn} (${percent(total.free, total.sworn)}).`,
);
console.log(
  `Changed orders at ${((total.decisions * 30) / total.seconds).toFixed(2)} decision points per side per minute. Longest gap ${total.gap}s. New requests: ${((total.calls * 30) / total.seconds).toFixed(2)}/min.`,
);
console.log(`Longest gap without a changed order or a new request payable now: ${total.quiet}s.`);
for (const [style, { wins, games }] of Object.entries(stats))
  console.log(`${style}: ${wins}/${games} (${percent(wins, games)})`);
