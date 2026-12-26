import { createReadStream, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { aims, features, nearby, targets, type Observation } from '../src/brain/guess/features';
import { predict, softmax } from '../src/brain/guess/model';
import { keeps } from '../src/sim/year';
import type { Sample } from './guess-data';
import { scriptedWar } from './guess-habits';

function rule(info: Observation) {
  const counts = info.seats.map((seat) => nearby(info, seat));
  const most = Math.max(...counts);
  const target = most ? info.seats[counts.indexOf(most)].id : 'none';
  const aim = nearby(info, keeps.enemy) > most ? 'keep' : most ? 'force' : 'friends';
  return { aim, target } as const;
}

type Row = Pick<Sample, 'seed' | 'aim' | 'target'> & {
  tick: number;
  values: number[];
  rule: ReturnType<typeof rule>;
};

async function readWars() {
  const input = process.argv.includes('--stdin')
    ? process.stdin
    : createReadStream('brain/guess/data.jsonl');
  const wars: Row[][] = [];
  const history: Observation[] = [];
  for await (const line of createInterface({ input })) {
    const { seed, info, aim, target }: Sample = JSON.parse(line);
    const last = wars.at(-1)?.[0].seed;
    if (last !== seed) {
      if (last !== undefined && seed <= last)
        throw Error('Expected wars in increasing seed order.');
      wars.push([]);
      history.length = 0;
    }
    const war = wars.at(-1)!;
    if (info.side !== 'enemy' || info.tick !== war.length * 15) throw Error('Invalid observation.');
    war.push({
      seed,
      tick: info.tick,
      values: features(info, history),
      aim,
      target,
      rule: rule(info),
    });
    history.push(info);
    if (history.length > 3) history.shift();
  }
  if (wars.length !== 600 || wars.some((war, index) => war[0].seed !== 10000 + index))
    throw Error('Generate 600 wars (seeds 10000–10599) for the fixed splits.');
  return wars;
}

function fit(key: 'aim' | 'target', labels: readonly string[], training: Row[], validation: Row[]) {
  function logLoss(model: number[][]) {
    let loss = 0;
    for (const row of validation)
      loss -= Math.log(softmax(model, row.values)[labels.indexOf(row[key])]);
    return loss / validation.length;
  }
  const weights = labels.map(() => Array<number>(training[0].values.length).fill(0));
  const rows = training.slice();
  let state = 12345;
  let bestLoss = Infinity;
  let bestEpoch = 0;
  let best: number[][] = [];
  for (let epoch = 1; epoch <= 24; epoch++) {
    for (let index = rows.length - 1; index > 0; index--) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const swap = Math.floor((state / 2 ** 32) * (index + 1));
      [rows[index], rows[swap]] = [rows[swap], rows[index]];
    }
    const rate = 0.025 / epoch;
    for (const row of rows) {
      const probabilities = softmax(weights, row.values);
      for (const [index, vector] of weights.entries()) {
        const delta = rate * (Number(labels[index] === row[key]) - probabilities[index]);
        for (let column = 0; column < vector.length; column++)
          vector[column] += delta * row.values[column];
      }
    }
    if (![1, 4, 12, 24].includes(epoch)) continue;
    const loss = logLoss(weights);
    console.log(key, epoch, 'validation log loss', loss);
    if (loss < bestLoss) {
      bestLoss = loss;
      bestEpoch = epoch;
      best = weights.map((vector) => vector.slice());
    }
  }
  let temperature = 1;
  const scaled = (scale: number) => best.map((vector) => vector.map((value) => value / scale));
  for (let step = 30; step <= 60; step++) {
    const loss = logLoss(scaled(step / 40));
    if (loss < bestLoss) {
      bestLoss = loss;
      temperature = step / 40;
    }
  }
  console.log(key, 'epoch', bestEpoch, 'temperature', temperature, 'validation loss', bestLoss);
  return scaled(temperature).map((vector) => vector.map((value) => Number(value.toFixed(7))));
}

function scores(key: 'aim' | 'target', labels: readonly string[], training: Row[]) {
  const counts = labels.map((label) => training.filter((row) => row[key] === label).length);
  const majority = counts.indexOf(Math.max(...counts));
  const bins = [50, 60, 70, 80, 90].map((low) => ({ low, total: 0, hits: 0, confidence: 0 }));
  const confident = { hits: 0, total: 0 };
  const methods = ['majority', 'rule', 'model'].map((name) => ({
    name,
    matrix: labels.map(() => labels.map(() => 0)),
    hits: 0,
  }));
  return {
    add(row: Row, prediction: { label: string; confidence: number }) {
      const actual = labels.indexOf(row[key]);
      const guesses = [majority, labels.indexOf(row.rule[key]), labels.indexOf(prediction.label)];
      const hit = Number(prediction.label === row[key]);
      const bin = bins.findLast(({ low }) => prediction.confidence >= low / 100);
      if (bin) {
        bin.total++;
        bin.hits += hit;
        bin.confidence += prediction.confidence;
      }
      if (prediction.confidence >= 0.7 && prediction.label === (key === 'aim' ? 'keep' : 'none')) {
        confident.total++;
        confident.hits += hit;
      }
      methods.forEach((method, index) => {
        method.matrix[actual][guesses[index]]++;
        if (guesses[index] === actual) method.hits++;
      });
    },
    report(size: number) {
      for (const method of methods) {
        console.log(key, labels.join(' '), method.name, method.hits, '/', size, method.hits / size);
        console.log(method.matrix.map((row) => row.join(' ')).join('\n'));
      }
      for (const bin of bins)
        console.log(
          key,
          bin.low,
          bin.hits,
          '/',
          bin.total,
          'mean',
          bin.confidence / bin.total,
          'accuracy',
          bin.hits / bin.total,
        );
      console.log(key, 'keep/none at 70% or higher', confident);
    },
  };
}

const wars = await readWars();
const training = wars.slice(0, 300).flat();
const validation = wars.slice(300, 400).flat();
const original = wars.slice(400, 500).flat();
const scripted = wars.slice(500).flat();
console.log(
  'Scripted training wars:',
  wars.slice(0, 300).filter((war) => scriptedWar(war[0].seed)).length,
);
for (const part of [training, validation, original, scripted])
  console.log('seeds', part[0].seed, 'to', part.at(-1)!.seed, part.length, 'observations');
const weights = {
  aim: fit('aim', aims, training, validation),
  target: fit('target', targets, training, validation),
};
writeFileSync('src/brain/guess/weights.json', JSON.stringify(weights) + '\n');
for (const heldOut of [original, scripted]) {
  console.log('Held out:', heldOut[0].seed);
  const aimScores = scores('aim', aims, training);
  const targetScores = scores('target', targets, training);
  const examples = new Set<string>();
  let confident = 0;
  let correct = 0;
  for (const row of heldOut) {
    const { aim, target } = predict(weights, row.values);
    aimScores.add(row, aim);
    targetScores.add(row, target);
    if (aim.label === 'keep' && aim.confidence >= 0.7 && !examples.has(`keep:${row.aim}`)) {
      examples.add(`keep:${row.aim}`);
      console.log(row.seed, row.tick, 'actual', row.aim, row.target, {
        aim,
        target,
        rule: row.rule,
      });
    }
    if (target.label === 'none' || target.confidence < 0.7) continue;
    confident++;
    const hit = target.label === row.target;
    if (hit) correct++;
    const example = `${hit}:${target.label}`;
    if (row.tick >= 60 && !examples.has(example) && aim.label === row.aim) {
      examples.add(example);
      console.log(row.seed, row.tick, 'actual', row.aim, row.target, {
        aim,
        target,
        rule: row.rule,
      });
    }
  }
  aimScores.report(heldOut.length);
  targetScores.report(heldOut.length);
  console.log('Named courts at 70% or higher:', correct, '/', confident);
}
