import { finalCouncil, replayYear } from '../src/sim/year';
import { describe, type Candidate } from '../src/brain/story/features';
import type { Label, War } from '../src/brain/story/counterfactual';

function councilPicks(record: War, candidates: Candidate[]) {
  const year = replayYear(record);
  const council = finalCouncil(year);
  const latest = [...candidates].reverse();
  const picks = new Set<Candidate>();
  function add(candidate?: Candidate) {
    if (candidate && picks.size < 3) picks.add(candidate);
  }
  const moment = council.moment;
  if (moment) {
    const place = year.seats.find((seat) => seat.name === moment.place)?.id;
    add(
      latest.find(
        ({ features }) =>
          features.tick <= moment.tick &&
          features.side === year.winner &&
          (place ? features.court === place : features.kind === 'field'),
      ),
    );
  }
  const realm = year.realms.player;
  if (realm.lied || realm.kept || realm.broken) {
    add(
      latest.find(
        ({ features }) =>
          features.side === 'player' &&
          (realm.lied
            ? features.deal === 'lie'
            : features.deal === 'pledge' && features.remaining >= 30),
      ),
    );
  }
  const loss = year.news.find((item) => item.side === 'player' && item.text.includes(' lost the '));
  if (loss)
    add(
      latest.find(
        ({ features }) =>
          features.side === 'player' && features.kind === 'field' && features.tick < loss.tick,
      ),
    );
  const firstPledge = record.commands.findIndex(
    ({ side, command }) =>
      side === 'enemy' && command.type === 'court' && command.deal === 'pledge',
  );
  add(candidates.find(({ beat }) => beat.indices[0] === firstPledge));
  return picks;
}

export function sample(record: War, labels: Label[]) {
  const candidates = describe(record);
  if (labels.length !== candidates.length) throw Error('One label per beat required.');
  const council = councilPicks(record, candidates);
  return candidates.map((candidate, index) => ({
    seed: record.seed,
    ...candidate,
    council: council.has(candidate),
    label: labels[index],
  }));
}

export type Row = ReturnType<typeof sample>[number];
