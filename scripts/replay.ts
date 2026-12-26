import { readFileSync } from 'node:fs';
import { replay } from '../src/sim/engine';
import { replayYear, count, YEAR_VERSION } from '../src/sim/year';
const file = process.argv[2];
if (!file) throw new Error('Usage: npm run replay -- path/to/battle.json');
const data = JSON.parse(readFileSync(file, 'utf8'));
if (data.version === 6 || data.version === 7 || data.version === YEAR_VERSION) {
  const year = replayYear(data);
  console.log(
    JSON.stringify({
      tick: year.tick,
      winner: year.winner,
      end: year.end,
      oaths: [count(year.seats, 'player'), count(year.seats, 'enemy')],
    }),
  );
  process.exit(0);
}
const s = replay(data);
console.log(
  JSON.stringify(
    {
      tick: s.tick,
      winner: s.winner,
      scores: s.score,
      squads: s.units.length,
      events: s.events.length,
      trust: s.trust,
    },
    null,
    2,
  ),
);
