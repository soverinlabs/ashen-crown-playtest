import { rulers } from '../../sim/courts';
import { clock, type Deal } from '../../sim/year';
import { checkBeat, type Label, type War } from './counterfactual';
import { describe, type Candidate } from './features';
import { probability, vector } from './model';
import weights from './weights.json' with { type: 'json' };

export function rank(record: War) {
  return describe(record)
    .map((candidate) => ({ ...candidate, score: probability(vector(candidate.features), weights) }))
    .sort((left, right) => right.score - left.score);
}

function action({ beat, features }: Candidate) {
  const { command, side, indices } = beat;
  const who = side === 'player' ? 'You' : 'Veyra';
  const town = features.court ? rulers[features.court].realm : '';
  if (command.type === 'bridge')
    return `${who} ordered the ${command.crossing < 0 ? 'north' : 'south'} bridge ${command.repair ? 'repaired' : 'burned'}`;
  if (command.type === 'field') {
    const order =
      command.stance === 'back' ? 'a retreat' : command.stance === 'press' ? 'a push' : 'a stand';
    const first = `${order}${town && command.stance !== 'back' ? ` at ${town}` : ''}`;
    const rest = indices.length - 1;
    return `${who} ordered ${first}${rest ? ` and gave ${rest} more ${rest === 1 ? 'order' : 'orders'}` : ''}`;
  }
  const deals: Record<Deal | 'send_food', string> = {
    gift: `sent gold to ${town}`,
    bread: `sent bread to ${town}`,
    feast: `held a feast for ${town}`,
    pledge: `promised grain to ${town} and ${features.kept ? 'kept' : 'broke'} the promise`,
    lie: `lied to ${town}`,
    aid: `accepted aid from ${town}`,
    answer: `answered ${town}’s request`,
    grain: 'bought grain',
    tower: `built a tower at ${town}`,
    store: 'set aside winter food',
    mill: 'repaired the mill',
    relief: `sent grain to ${town}`,
    send_food: `sent 80 food to ${town}`,
    // houses
    join_feud: `joined ${town} in a feud`,
    call_banners: `called the banners of ${town}`,
    marriage: `sealed a marriage pact with ${town}`,
    assassinate: `sent an assassin to ${town}`,
  };
  return `${who} ${deals[command.deal]}`;
}

function changedWinner(label: Label) {
  return label.winnerChanged && label.delayed?.winner === label.without.winner;
}

function difference({ features }: Candidate, label: Label) {
  const { without } = label;
  if (changedWinner(label)) {
    if (without.winner === 'draw') return 'the crown lies empty';
    const winner = without.winner === 'player' ? 'you win' : 'Veyra wins';
    if (without.end === 'keep') return `${winner} after a keep falls`;
    if (without.player === without.enemy) return `${winner} on a tiebreak`;
    const court = features.court;
    const oath =
      court &&
      without.oaths[court] === without.winner &&
      features.final.oaths[court] !== without.winner
        ? `${rulers[court].name} swears to ${without.winner === 'player' ? 'you' : 'Veyra'} and `
        : '';
    return `${oath}${winner} ${Math.max(without.player, without.enemy)}–${Math.min(without.player, without.enemy)} on oaths`;
  }
  if (without.court)
    return `${without.winner === 'player' ? 'you pull' : 'Veyra pulls'} ahead at ${rulers[without.court].realm} instead`;
  if (without.end === 'keep') return 'the war ends with a fallen keep';
  return `oaths end level at ${without.player} each`;
}

export function line(candidate: Candidate, label?: Label) {
  const fact = `${clock(candidate.beat.tick)} · ${action(candidate)}.`;
  if (!label?.decisive) return fact;
  const omitted = candidate.beat.indices.length > 1 ? 'those orders' : 'it';
  return `${fact} Without ${omitted}, ${difference(candidate, label)}.`;
}

export type Ending = { lines: string[]; verified: boolean };

type Pick = { candidate: Candidate; label?: Label };

export function distinct(picks: Pick[]) {
  const chosen: Pick[] = [];
  const consequences = new Set<string>();
  for (const pick of picks) {
    const { candidate, label } = pick;
    const { side, court } = candidate.features;
    if (
      chosen.some(
        ({ candidate: other }) =>
          other.features.side === side || (court && other.features.court === court),
      )
    )
      continue;
    if (label) {
      if (!label.decisive) continue;
      const key = changedWinner(label)
        ? `winner:${label.without.winner}`
        : `court:${label.without.court}`;
      if (consequences.has(key)) continue;
      consequences.add(key);
    }
    chosen.push(pick);
    if (chosen.length === 3) break;
  }
  return chosen;
}

export function preview(ranked: Candidate[]): Ending {
  const picks = distinct(ranked.map((candidate) => ({ candidate })));
  return { lines: picks.map(({ candidate }) => line(candidate)), verified: false };
}

export function verify(record: War, ranked: Candidate[], expired: () => boolean): Ending {
  const checked = [];
  for (const candidate of ranked.slice(0, 5)) {
    const { beat, features } = candidate;
    const label = checkBeat(record, features.final, beat);
    if (expired()) return preview(ranked);
    if (label.decisive) checked.push({ candidate, label });
  }
  checked.sort(
    (left, right) => Number(changedWinner(right.label)) - Number(changedWinner(left.label)),
  );
  const lines = distinct(checked).map(({ candidate, label }) => line(candidate, label));
  return { lines, verified: true };
}
