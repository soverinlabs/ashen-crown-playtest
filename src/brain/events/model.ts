import { THAW, WALL } from '../../sim/year';
import { bestEvent, situation, type PublicWar } from './choose';
import { courts, eventKinds, type EventSpec } from './lang';
import weights from './weights.json' with { type: 'json' };

export function features(war: PublicWar, event: EventSpec) {
  const { lead, neglected, disputed, leaderSeat, margin, deeds } = situation(war, event);
  return [
    1,
    war.tick / THAW,
    Number(war.tick >= 900),
    Math.min(war.quiet / 60, 2),
    lead / 5,
    Math.min(war.keeps.player, war.keeps.enemy) / WALL,
    Number(neglected),
    Number(disputed),
    Number(leaderSeat),
    margin / 16,
    deeds / 2,
    Number(event.place === 'north' || event.place === 'south'),
    Number(event.place === 'redreach' || event.place === 'highmere'),
    Number(event.place === 'glasscourt'),
    Number(event.warn === 60),
    event.last / 60,
  ];
}

function estimate(war: PublicWar, event: EventSpec, coefficients: number[]) {
  return features(war, event).reduce((sum, value, index) => sum + value * coefficients[index], 0);
}

export function rolloutScore(change: number, unseen: boolean, lossRate: number) {
  if (lossRate > 0.38) return -Infinity;
  return change + (unseen ? 20 / 30 : 0);
}

export function predictedChange(war: PublicWar, event: EventSpec) {
  const { coefficients, risk } = weights[eventKinds.indexOf(event.kind)];
  let change = estimate(war, event, coefficients);
  if (event.kind === 'bandits') {
    const index = courts.findIndex((court) => court === event.place);
    const opposite = courts[courts.length - 1 - index];
    change = (change + estimate(war, { ...event, place: opposite }, coefficients)) / 2;
  }
  const loss = risk[event.warn === 60 ? 1 : 0];
  return rolloutScore(change, !war.kinds.includes(event.kind), loss.rate);
}

// A linear model trained on simulated rollouts. Pool mirrored camp scores so local deeds cannot favor a bank.
export function chooseTrained(war: PublicWar) {
  return bestEvent(war, (event) => predictedChange(war, event));
}
