import { candidates, publicWar } from '../src/brain/events/choose';
import { eventKinds, eventLine } from '../src/brain/events/lang';
import { features } from '../src/brain/events/model';
import { advance, beforeWarning, finishRollout, rollout, war } from './events-war';

const size = Number(process.argv[2] ?? 40);
const start = Number(process.argv[3] ?? 10000);
if (!Number.isSafeInteger(size) || size < 1 || !Number.isSafeInteger(start) || start < 0)
  throw Error('Usage: events-train.ts [wars] [starting index] [--rows]');
type Sample = {
  inputs: number[];
  quiet: number;
  swings: number;
  visits: number;
  warn: number;
  loss: boolean | null;
  baseline: boolean | null;
};
const samples = eventKinds.map(() => [] as Sample[]);
let decisions = 0;
for (let index = start; index < start + size; index++) {
  const game = war(index, 'rule');
  while (!game.year.winner) {
    advance(game, 30);
    if (game.year.winner) break;
    const decision = beforeWarning(game);
    const view = publicWar(decision.year);
    const options = candidates(view);
    if (!options.length) continue;
    decisions++;
    const control = rollout(decision);
    const { gap, changes, visited } = control;
    const visits = visited.size;
    const baseline = finishRollout(control);
    for (const event of options) {
      const line = eventLine(event);
      const branch = rollout(decision, line);
      const row = {
        inputs: features(view, event),
        quiet: gap - branch.gap,
        swings: branch.changes - changes,
        visits: branch.visited.size - visits,
        warn: event.warn,
        loss: finishRollout(branch),
        baseline,
      };
      samples[eventKinds.indexOf(event.kind)].push(row);
      if (process.argv.includes('--rows'))
        console.log(JSON.stringify({ seed: game.year.seed, tick: view.tick, line, ...row }));
    }
  }
  if ((index - start + 1) % 5 === 0) console.error(`${index - start + 1}/${size} training wars`);
}

function ridge(rows: (typeof samples)[number]) {
  const width = rows[0].inputs.length;
  const matrix = Array.from({ length: width }, (_, index) => {
    const row = new Float64Array(width + 1);
    row[index] = 10;
    return row;
  });
  for (const { inputs, quiet, swings, visits } of rows) {
    const outcome = quiet / 30 + swings + visits;
    matrix.forEach((row, index) => {
      inputs.forEach((value, column) => (row[column] += inputs[index] * value));
      row[width] += inputs[index] * outcome;
    });
  }
  for (const [pivot, row] of matrix.entries()) {
    const divisor = row[pivot];
    for (let column = pivot; column <= width; column++) row[column] /= divisor;
    for (const other of matrix) {
      if (other === row) continue;
      const factor = other[pivot];
      for (let column = pivot; column <= width; column++) other[column] -= factor * row[column];
    }
  }
  return matrix.map((row) => Number(row[width].toFixed(9)));
}

console.error({ decisions, samples: samples.map((rows) => rows.length) });
function lossRate(rows: Sample[], field: 'loss' | 'baseline') {
  const eligible = rows.filter((row) => row[field] !== null);
  return eligible.length ? eligible.filter((row) => row[field]).length / eligible.length : 0;
}

const fit = samples.map((rows) => ({
  coefficients: ridge(rows),
  risk: [30, 60].map((warn) => {
    const timed = rows.filter((row) => row.warn === warn);
    return { rate: lossRate(timed, 'loss'), baseline: lossRate(timed, 'baseline') };
  }),
}));
if (!process.argv.includes('--rows')) console.log(JSON.stringify(fit));
