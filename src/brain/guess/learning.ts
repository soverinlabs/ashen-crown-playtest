import type { Region } from '../../sim/courts';
import { keeps, SEASON } from '../../sim/year';
import { aims, nearby, targets, type Observation } from './features';
import { softmax, type Weights } from './model';
import weights from './weights.json' with { type: 'json' };

export const clip = 0.04;
const step = 0.008;
type Aim = (typeof aims)[number];
type Target = (typeof targets)[number];
export type Score = { right: number; fooled: number };
export type Profile = Score & {
  wars: number;
  first?: Region;
  counts: Record<Aim, number>;
  adjustment: Weights;
};

export function blankProfile(): Profile {
  const zero = (row: number[]) => row.map(() => 0);
  return {
    wars: 0,
    right: 0,
    fooled: 0,
    counts: { force: 0, friends: 0, keep: 0 },
    adjustment: { aim: weights.aim.map(zero), target: weights.target.map(zero) },
  };
}

export function commonAim({ counts }: Profile) {
  const best = Math.max(...aims.map((aim) => counts[aim]));
  const leaders = aims.filter((aim) => counts[aim] === best);
  return leaders.length === 1 ? leaders[0] : undefined;
}

export function learn(adjustment: Weights, samples: number[][], aim: Aim, target: Target) {
  if (!samples.length) return;
  function update(head: keyof Weights, truth: number) {
    const rows = adjustment[head];
    const probabilities = samples.map((values) => softmax(weights[head], values, rows));
    rows.forEach((row, label) => {
      for (let index = 0; index < row.length; index++) {
        let gradient = 0;
        for (let sample = 0; sample < samples.length; sample++)
          gradient +=
            (probabilities[sample][label] - Number(label === truth)) * samples[sample][index];
        row[index] = Math.max(
          -clip,
          Math.min(clip, row[index] - (step * gradient) / samples.length),
        );
      }
    });
  }
  update('aim', aims.indexOf(aim));
  update('target', targets.indexOf(target));
}

export function learning(previous?: Profile) {
  const profile = previous ? structuredClone(previous) : blankProfile();
  delete profile.first;
  return {
    profile,
    seasons: Array.from({ length: 3 }, (): Score => ({ right: 0, fooled: 0 })),
    samples: [] as { tick: number; values: number[] }[],
    oaths: new Set<Region>(),
    guards: new Set<Region>(),
    atKeep: false,
  };
}

export type Learning = ReturnType<typeof learning>;

export function reveal(info: Observation, state: Learning, watched?: string) {
  const { tick, seats } = info;
  const { profile, oaths, guards } = state;
  state.samples = state.samples.filter((sample) => sample.tick >= tick - 90);
  const outcomes: string[] = [];
  function record(aim: Aim, target: Target) {
    profile.counts[aim]++;
    if (target !== 'none') profile.first ??= target;
    const prior = state.samples.filter((sample) => sample.tick < tick);
    learn(
      profile.adjustment,
      prior.map((sample) => sample.values),
      aim,
      target,
    );
  }
  for (const seat of seats) {
    const sworn = seat.oath === 'player';
    const held = seat.guard === 'player';
    const oath = sworn && !oaths.has(seat.id);
    if (oath || (held && !guards.has(seat.id))) record(held ? 'force' : 'friends', seat.id);
    if (sworn) oaths.add(seat.id);
    else oaths.delete(seat.id);
    if (held) guards.add(seat.id);
    else guards.delete(seat.id);
    if (!oath || !watched) continue;
    const court = seats.find((place) => place.id === watched)!;
    const result = watched === seat.id ? 'right' : 'fooled';
    state.seasons[Math.min(2, Math.floor(tick / SEASON))][result]++;
    profile[result]++;
    outcomes.push(
      result === 'right'
        ? `Veyra saw it coming. ${seat.name} swore to you.`
        : `You fooled Veyra. She was watching ${court.name}; ${seat.name} swore to you.`,
    );
  }
  const atKeep = nearby(info, keeps.enemy) > 0;
  if (atKeep && !state.atKeep) record('keep', 'none');
  state.atKeep = atKeep;
  return outcomes;
}
