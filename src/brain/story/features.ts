import { distance, other } from '../../sim/data';
import { count, issue, leaning, season, stepYear, type Year } from '../../sim/year';
import { beats, council, opening, outcome, type Beat, type War } from './counterfactual';

function observe(year: Year, beat: Beat) {
  const { side, command, tick } = beat;
  const court = year.seats.find((seat) =>
    command.type === 'court'
      ? seat.id === command.place
      : command.type === 'field' && command.pos && distance(command.pos, seat) < 7,
  );
  const realm = year.realms[side];
  const favor = () => (court ? leaning(court, side) || 0 : null);
  const before = favor();
  const player = count(year.seats, 'player');
  const enemy = count(year.seats, 'enemy');
  const proofs = () =>
    year.seats.filter((seat) => (!court || seat === court) && seat.hearings[side].proof).length;
  const proved = proofs();
  const { kept, broken, lost, food, gold } = realm;
  const rival = year.realms[other(side)];
  const rivalLost = rival.lost;
  const expiring =
    command.type === 'court' &&
    command.deal === 'answer' &&
    year.calls[side].some((call) => call.id === command.call && call.expires <= tick + 20);
  if (issue(year, side, command)) throw Error('Invalid recorded beat.');
  const immediate = {
    kind: command.type,
    deal: command.type === 'court' ? command.deal : null,
    stance: command.type === 'field' ? command.stance : null,
    expiring,
    side,
    tick,
    season: season(tick),
    court: court?.id ?? null,
    before,
    after: favor(),
    player,
    enemy,
    lead: side === 'player' ? player - enemy : enemy - player,
    orders: beat.indices.length,
    goldSpent: gold - realm.gold,
    foodSpent: food - realm.food,
  };
  return (lastFight: number) => ({
    ...immediate,
    deed: proofs() > proved,
    kept: realm.kept > kept,
    broken: realm.broken > broken,
    fight: lastFight > tick,
    losses: realm.lost - lost,
    rivalLosses: rival.lost - rivalLost,
  });
}

export function describe(record: War) {
  const year = opening(record);
  const candidates = beats(record);
  const pending: ReturnType<typeof observe>[] = [];
  const observed: ReturnType<ReturnType<typeof observe>>[] = [];
  let lastFight = -1;
  let next = 0;
  function advance(tick: number) {
    while (year.tick < tick) {
      if (year.winner) throw Error('Record extends past the end of the war.');
      stepYear(year);
      if (year.shots.player.length || year.shots.enemy.length) lastFight = year.tick;
      while (observed.length < next && candidates[observed.length].tick + 30 <= year.tick)
        observed.push(pending[observed.length](lastFight));
    }
  }
  record.commands.forEach((row, index) => {
    if (council(record, year, index, advance)) throw Error('Invalid recorded report.');
    advance(row.tick);
    if (candidates[next]?.indices[0] === index) pending.push(observe(year, candidates[next++]));
    else if (issue(year, row.side, row.command)) throw Error('Invalid recorded order.');
  });
  if (council(record, year, record.commands.length, advance)) throw Error('Invalid recorded report.');
  advance(record.ticks);
  const final = outcome(year);
  return candidates.map((beat, index) => ({
    beat,
    features: {
      ...(observed[index] ?? pending[index](lastFight)),
      final,
      remaining: year.tick - beat.tick,
    },
  }));
}

export type Candidate = ReturnType<typeof describe>[number];
export type Features = Candidate['features'];
