import { trial } from '../src/brain/trials';
import { recordYear } from '../src/sim/year';
import {
  compare,
  exclusion,
  orderWindows,
  outcome,
  replayWithout,
} from '../src/brain/story/counterfactual';

const removed = {
  recruit: { beats: 0, hits: 0 },
  opening: { beats: 0, hits: 0 },
  purchase: { beats: 0, hits: 0 },
  unresolved: { beats: 0, hits: 0 },
};
const test = Array.from({ length: 500 }, (_, index) => index)
  .sort(
    (left, right) =>
      (Math.imul(left + 31, 2654435761) >>> 0) - (Math.imul(right + 31, 2654435761) >>> 0),
  )
  .slice(450);
let total = 0;
for (const index of test) {
  const { year } = trial(index);
  const record = recordYear(year);
  const actual = outcome(year);
  for (const beat of orderWindows(record)) {
    total++;
    const reason = exclusion(beat, record.ticks);
    if (!reason) continue;
    const label = compare(actual, beat.side, replayWithout(record, beat.indices));
    removed[reason].beats++;
    if (label.winnerChanged || label.courtChanged || label.weighty) removed[reason].hits++;
  }
}
console.log('Round-one test beats:', total, 'Removed in order:', removed);
