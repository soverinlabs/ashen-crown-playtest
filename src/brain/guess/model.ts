import { aims, targets } from './features';

export type Weights = { aim: number[][]; target: number[][] };

export function softmax(weights: number[][], values: number[], adjustment?: number[][]) {
  const scores = weights.map((row, label) => {
    let score = 0;
    for (let index = 0; index < values.length; index++)
      score += (row[index] + (adjustment?.[label][index] ?? 0)) * values[index];
    return score;
  });
  const peak = Math.max(...scores);
  const exp = scores.map((score) => Math.exp(score - peak));
  const sum = exp.reduce((total, value) => total + value, 0);
  return exp.map((value) => value / sum);
}

export function classify<Label extends string>(labels: readonly Label[], probabilities: number[]) {
  const confidence = Math.max(...probabilities);
  return { label: labels[probabilities.indexOf(confidence)], confidence };
}

export function predict(weights: Weights, values: number[], adjustment?: Weights) {
  return {
    aim: classify(aims, softmax(weights.aim, values, adjustment?.aim)),
    target: classify(targets, softmax(weights.target, values, adjustment?.target)),
  };
}
