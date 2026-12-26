import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { trial } from '../src/brain/trials';
import { recordYear } from '../src/sim/year';
import { labelBeats } from '../src/brain/story/counterfactual';
import { sample } from './story-sample';

const wars = Number(process.argv[2]);
if (!Number.isSafeInteger(wars) || wars < 1) throw Error('Give a positive number of wars.');
const output = process.argv[3] ?? 'brain/story/beats.jsonl';
const offset = Number(process.argv[4] ?? 0);
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, '');
let elapsed = 0;
let total = 0;
for (let index = 0; index < wars; index++) {
  const record = recordYear(trial(index + offset).year);
  const start = performance.now();
  const labels = labelBeats(record);
  elapsed += performance.now() - start;
  total += labels.length;
  const lines = sample(record, labels).map((row) => JSON.stringify(row));
  appendFileSync(output, lines.join('\n') + '\n');
  if ((index + 1) % 10 === 0 || index + 1 === wars)
    console.log(
      `${index + 1} wars, ${total} beats: ${(elapsed / (index + 1)).toFixed(1)} ms/war labelling.`,
    );
}
