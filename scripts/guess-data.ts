import { once } from 'node:events';
import { createWriteStream, mkdirSync } from 'node:fs';
import { memory, resolveTurn, senses, styles, think, type Memory, type Senses } from '../src/brain';
import { targets } from '../src/brain/guess/features';
import { newYear, sides, stepYear, type YearPlan } from '../src/sim/year';
import { schedule, scriptedTurn, scriptedWar } from './guess-habits';

export type Sample = {
  seed: number;
  style: Memory['style'];
  info: Senses;
  aim: NonNullable<Memory['aim']>;
  target: (typeof targets)[number];
};

function targetOf(book: Memory, plans: YearPlan[]) {
  const routes = Object.values(book.routes).map((route) => route.split(':')[1]);
  const deals = plans.filter(
    (plan) => plan.deal && !['grain', 'mill', 'store', 'aid'].includes(plan.deal),
  );
  let target: Sample['target'] = 'none';
  let best = 0;
  for (const court of targets) {
    const votes =
      routes.filter((place) => place === court).length +
      deals.filter((plan) => plan.place === court).length;
    if (votes > best) {
      target = court;
      best = votes;
    }
  }
  return target;
}

function* samples(index: number): Generator<Sample> {
  const year = newYear(10000 + index);
  const script = scriptedWar(year.seed) ? schedule(year.seed) : undefined;
  const first = (index + Math.floor(index / 20)) % styles.length;
  const second = (first + 1 + (Math.floor(index / 5) % 4)) % styles.length;
  const books = { player: memory(styles[first], false), enemy: memory(styles[second], false) };
  while (!year.winner) {
    const info = senses(year, 'enemy');
    const view = senses(year, 'player');
    const player = script ? scriptedTurn(view, books.player, script) : think(view, books.player);
    const turns = { player, enemy: think(info, books.enemy) };
    yield {
      seed: year.seed,
      style: books.player.style,
      info,
      aim: books.player.aim!,
      target: targetOf(books.player, player),
    };
    for (const offset of [0, 1]) {
      const side = sides[(offset + index + year.tick / 15) % 2];
      resolveTurn(year, side, turns[side], books[side]);
    }
    stepYear(year, 15);
  }
}

const wars = Number(process.argv[2]);
if (!Number.isSafeInteger(wars) || wars < 1) throw Error('Give a positive number of wars.');
const stream = process.argv.includes('--stdout');
if (!stream) mkdirSync('brain/guess', { recursive: true });
const output = stream ? process.stdout : createWriteStream('brain/guess/data.jsonl');
for (let index = 0; index < wars; index++) {
  for (const sample of samples(index)) {
    if (!output.write(JSON.stringify(sample) + '\n')) await once(output, 'drain');
  }
}
if (!stream) output.end();
