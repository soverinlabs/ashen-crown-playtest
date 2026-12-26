import { regions } from '../../sim/courts';
import { THAW, type Deal } from '../../sim/year';
import type { Features } from './features';

const deals: Deal[] = [
  'bread',
  'gift',
  'feast',
  'pledge',
  'lie',
  'aid',
  'answer',
  'tower',
  'store',
  'mill',
  'relief',
];

export function vector(features: Features) {
  const { kind, court, side, final, tick, remaining } = features;
  const before = features.before ?? 0;
  const after = features.after ?? 0;
  const time = tick / THAW;
  return [
    1,
    Number(side === 'player'),
    time,
    time * time,
    Number(features.season === 'Summer'),
    Number(features.season === 'Winter'),
    Number(remaining <= 30),
    Number(remaining <= 90),
    ...(['field', 'bridge', 'court'] as const).flatMap((type) =>
      kind === type ? [1, time] : [0, 0],
    ),
    ...deals.map((deal) => Number(features.deal === deal)),
    Number(features.expiring),
    Number(features.stance === 'press'),
    Number(features.stance === 'back'),
    ...regions.map((region) => Number(court === region)),
    before / 16,
    after / 16,
    (after - before) / 8,
    Number(before < 4 && after >= 4),
    Number(before <= -4 && after > -4),
    features.player / 5,
    features.enemy / 5,
    features.lead / 5,
    Number(features.deed),
    Number(features.kept),
    Number(features.broken),
    Number(features.fight),
    features.losses / 5,
    features.rivalLosses / 5,
    Math.min(features.orders, 8) / 8,
    features.goldSpent / 60,
    features.foodSpent / 80,
    Number(final.winner === side),
    Number(final.end === 'keep'),
    Number(court !== null && court === final.court),
    Math.abs(final.player - final.enemy) / 5,
  ];
}

export function probability(inputs: number[], weights: number[]) {
  let logit = 0;
  for (let index = 0; index < inputs.length; index++) logit += inputs[index] * weights[index];
  return 1 / (1 + Math.exp(-logit));
}
