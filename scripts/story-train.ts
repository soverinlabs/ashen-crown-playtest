import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { probability, vector } from '../src/brain/story/model';
import { randomBaselines, score } from './story-metrics';
import type { Row } from './story-sample';

type Example = {
  inputs: number[];
  positive: boolean;
  kind: Row['features']['kind'];
  council: boolean;
  raw: boolean;
  weighty: boolean;
};
type Group = Example[];
const groups = new Map<number, Group>();
const input = createReadStream(process.argv[2] ?? 'brain/story/beats.jsonl');
for await (const line of createInterface({ input })) {
  const { seed, features, label, council }: Row = JSON.parse(line);
  if (!groups.has(seed)) groups.set(seed, []);
  groups.get(seed)!.push({
    inputs: vector(features),
    positive: label.decisive,
    kind: features.kind,
    council,
    raw: label.winnerChanged || label.courtChanged,
    weighty: label.weighty,
  });
}
const seeds = [...groups.keys()].sort((left, right) => left - right);
if (seeds.length < 10) throw Error('Need at least ten different wars.');
const wars = seeds.map((seed) => groups.get(seed)!);
const split = Math.floor(wars.length * 0.8);
const holdout = Math.floor(wars.length * 0.9);
const training = wars.slice(0, split);
const validation = wars.slice(split, holdout);
const test = wars.slice(holdout);
console.log(
  `Seeds: train ${seeds[0]}–${seeds[split - 1]}, validation ${seeds[split]}–${seeds[holdout - 1]}, test ${seeds[holdout]}–${seeds.at(-1)}.`,
);
console.log('Wars:', training.length, validation.length, test.length, 'Beats:', wars.flat().length);

function top(group: Group, weights: number[]) {
  return group
    .map((row) => ({ row, score: probability(row.inputs, weights) }))
    .sort((left, right) => right.score - left.score)
    .slice(0, 3)
    .map(({ row }) => row);
}

const weights = Array<number>(training[0][0].inputs.length).fill(0);
let best: number[] = [];
let bestHits = -1;
for (let epoch = 1; epoch <= 8; epoch++) {
  const rate = 0.02 / epoch;
  for (const group of training) {
    for (const { inputs, positive } of group) {
      const error = Number(positive) - probability(inputs, weights);
      for (let index = 0; index < weights.length; index++)
        weights[index] += rate * (error * inputs[index] - 0.0001 * weights[index]);
    }
  }
  if (![1, 3, 8].includes(epoch)) continue;
  const result = score(validation, (group) => top(group, weights));
  console.log(`Validation epoch ${epoch}: ${result.hits}/${result.picks}`);
  if (result.hits > bestHits) {
    bestHits = result.hits;
    best = weights.slice();
  }
}
writeFileSync('src/brain/story/weights.json', JSON.stringify(best, null, 2) + '\n');
const rows = test.flat();
console.log('Test labels:', {
  candidates: rows.length,
  marginOnly: rows.filter((row) => row.weighty && !row.raw).length,
  raw: rows.filter((row) => row.raw).length,
  reversed: rows.filter((row) => row.raw && !row.positive).length,
  robust: rows.filter((row) => row.positive).length,
});
const first = { court: 0, field: 0, bridge: 0 };
console.table({
  'Logistic model trained on replay labels': score(test, (group) => {
    const picks = top(group, best);
    first[picks[0].kind]++;
    return picks;
  }),
  Council: score(test, (group) => group.filter((row) => row.council)),
  'Last three court orders': score(test, (group) =>
    group.filter((row) => row.kind === 'court').slice(-3),
  ),
  ...randomBaselines(test),
});
console.log('First model pick:', first);
