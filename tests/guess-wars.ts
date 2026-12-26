import { advance, summerLoss, war } from '../scripts/events-war';
import { memory, senses } from '../src/brain';
import type { Profile } from '../src/brain/guess/learning';
import { completedProfile, witness } from '../src/brain/guess/policy';

let profile: Profile | undefined;
for (const carry of [false, true]) {
  const scores = Array.from({ length: 3 }, () => ({ right: 0, total: 0 }));
  let lost = 0;
  let leads = 0;
  for (let index = 0; index < 100; index++) {
    const game = war(index);
    game.books.enemy = memory(game.pair.enemy, true, carry ? profile : undefined);
    const guess = game.books.enemy.guess!;
    while (!game.year.winner) {
      advance(game, 1);
      witness(senses(game.year, 'enemy'), guess);
    }
    profile = completedProfile(guess);
    guess.learning.seasons.forEach(({ right, fooled }, season) => {
      scores[season].right += right;
      scores[season].total += right + fooled;
    });
    const loss = summerLoss(game);
    if (loss !== null) leads++;
    if (loss) lost++;
  }
  console.log({ carry, scores, lost, leads });
}
