import { trial } from '../src/brain/trials';
import { recordYear } from '../src/sim/year';
import { beats, labelBeats, outcome } from '../src/brain/story/counterfactual';
import { line, rank, verify } from '../src/brain/story/story';

const seed = Number(process.argv[2]);
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
  throw Error('Give an unsigned 32-bit war seed.');
const inverseTrialMultiplier = 244002641;
const index = (Math.imul(seed, inverseTrialMultiplier) - 31) >>> 0;
const { year, pair } = trial(index);
if (year.seed !== seed) throw Error('Trial seed mismatch.');
const record = recordYear(year);
console.log({ seed, index, pair, final: outcome(year) });
const labels = labelBeats(record);
const ranked = rank(record);
const positions = new Map(ranked.map(({ beat }, position) => [beat.indices[0], position]));
beats(record).forEach((beat, offset) => {
  const position = positions.get(beat.indices[0])!;
  const pick = ranked[position];
  console.log(
    `${position < 3 ? '*' : ' '} #${position + 1} ${pick.score.toFixed(3)} ${line(pick)} [${beat.indices}] ${JSON.stringify(labels[offset])}`,
  );
});
console.log('Logistic model trained on replay labels: raw top three (*)');
for (const pick of ranked.slice(0, 3)) console.log(line(pick));
console.log('What decided it');
for (const text of verify(record, ranked, () => false).lines) console.log(text);
