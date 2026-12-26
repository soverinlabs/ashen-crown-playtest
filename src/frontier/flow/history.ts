import { valleyNames } from '../../sim/valley';
import {
  clock,
  count,
  finalCouncil,
  forced,
  keeps,
  recallYear,
  type Seat,
  type Year,
} from '../../sim/year';
import { troops, type Troop } from '../../sim/troops';
import { location } from '../../sim/relics';
import type { Point } from './camera';
import { houseRules } from '../../sim/houses';

export type Change = {
  tick: number;
  kind: 'oath' | 'loss' | 'promise' | 'wall' | 'crown' | 'end' | 'house' | 'return';
  text: string;
  place?: string;
  point?: Point;
  device?: Troop;
};
// The shared simulation still names the western keep Dawn. Translate its reports once.
export function frontierReport(text: string, campaign = true) {
  return (campaign ? valleyNames(text) : text)
    .replace(/Veyra|Dawn Keep|Dusk Keep/g, (name) =>
      name === 'Veyra' ? 'Pharah' : name === 'Dawn Keep' ? 'Ardea Keep' : 'Pharah Keep',
    )
    .replace(/\boaths\b/gi, 'votes')
    .replace(/\boath\b/gi, 'vote')
    .replace(/\bbanners\b/gi, 'troops')
    .replace(/\bWord\b/g, 'Trust')
    .replace(/\bat (?:the )?thaw\b/gi, 'at the final vote')
    .replace(/\bthe thaw\b/gi, 'the final vote')
    .replace('swears to', 'votes for')
    .replace('swore freely to you', 'chose to support you')
    .replace('The year ended before I could swear.', 'Voting closed before I could decide.')
    .replace('reforged the Ashen Crown', 'won by holding all three crown pieces')
    .replace('took three votes', 'secured three votes')
    .replace('Your word held under strain.', 'You kept your promise despite the shortage.')
    .replace('sealed a marriage pact with', 'signed a marriage agreement with')
    .replace('The crown will be reforged at', 'They win at')
    .replace('The reforging stopped.', 'The countdown stopped.');
}
const names = { player: 'Ardea', enemy: 'Pharah', neutral: 'Neither' };
export function allegianceAt(seat: Seat) {
  return seat.oath === 'neutral'
    ? 'Neither crown'
    : `${names[seat.oath]} by ${forced(seat) ? 'occupation' : 'consent'}`;
}
const balance = (year: Pick<Year, 'seats'>) =>
  `${count(year.seats, 'player')} to ${count(year.seats, 'enemy')}`;
function evidence(year: Year) {
  const { seats, keeps, realms, units, relics } = year;
  return {
    seats,
    keeps,
    word: realms.player.word,
    lost: realms.player.lost,
    promise: realms.player.promise,
    crown: relics?.crown,
    units: units
      .filter((unit) => unit.side === 'player')
      .map(({ id, kind, army, x, z, house }) => ({
        id,
        house,
        kind,
        x,
        z,
        captain: realms.player.captains?.[army]?.name,
      })),
  };
}

export function history(year: Year) {
  const council = finalCouncil(year);
  const changes: Change[] = [];
  const news = year.news
    .filter((item) => !item.side || item.side === 'player')
    .map((row) => ({
      ...row,
      original: row.text,
      text: frontierReport(row.text, !!year.household),
    }));
  const keep = year.keeps.player === 0 ? 'player' : 'enemy';
  const keepName = keep === 'player' ? 'Ardea Keep' : 'Pharah Keep';
  const keepFalls = year.end === 'keep' && year.keeps.player !== year.keeps.enemy;
  const memories = new Map<number, ReturnType<typeof evidence> | undefined>([
    [year.tick, evidence(year)],
  ]);
  function at(tick: number) {
    if (!memories.has(tick)) {
      try {
        memories.set(tick, evidence(recallYear(year, tick)));
      } catch {
        memories.set(tick, undefined);
      }
    }
    return memories.get(tick);
  }
  const byName = (text: string) => year.seats.find((seat) => text.includes(seat.name));
  const bindings: { place: string; start: number; until: number }[] = [];
  for (const row of news) {
    if (!row.text.includes('signed a marriage agreement with')) continue;
    const site = byName(row.text);
    if (!site) continue;
    const end = news.find(
      (later) =>
        later.tick > row.tick &&
        later.text.includes(site.name) &&
        /broke the marriage pact|takes the seat of|marriage pact with .* ended/.test(later.text),
    );
    bindings.push({
      place: site.name,
      start: row.tick,
      until: Math.min(end?.tick ?? Infinity, row.tick + houseRules.pact.duration),
    });
  }
  for (const { side, command, tick } of year.journal) {
    if (side !== 'player' || command.type !== 'court') continue;
    const seat = year.seats.find((site) => site.id === command.place);
    if (seat && (command.deal === 'marriage' || command.deal === 'call_banners')) {
      const married = command.deal === 'marriage';
      changes.push({
        kind: 'house',
        tick,
        place: seat.name,
        point: seat,
        text: married ? `Ardea married into ${seat.name}.` : `${seat.name} sent troops to Ardea.`,
      });
      if (!married) {
        const due = tick + houseRules.banners.seconds;
        if (
          due > year.tick ||
          !news.some((row) => row.tick === due && row.text === `${seat.name}’s levies march home.`)
        )
          continue;
        const before = at(due - 1),
          after = at(due);
        const left = before?.units.filter(
          (unit) => unit.house === seat.id && !after?.units.some((live) => live.id === unit.id),
        );
        if (after && left?.length && before?.lost === after.lost)
          changes.push({
            kind: 'return',
            tick: due,
            place: seat.name,
            point: seat,
            text: `${left.length} ${seat.name} ${left.length === 1 ? 'Levy went' : 'Levies went'} home alive.`,
          });
      }
    }
    if (command.deal !== 'pledge') continue;
    if (seat)
      changes.push({
        kind: 'promise',
        tick,
        text: `You promised grain to ${seat.name}.`,
        point: seat,
        place: seat.name,
      });
  }
  for (const row of year.facts?.oaths ?? []) {
    const seat = byName(row.text);
    if (
      bindings.some(
        (bond) => bond.place === seat?.name && row.tick > bond.start && row.tick < bond.until,
      )
    )
      continue;
    changes.push({
      kind: 'oath',
      tick: row.tick,
      text: frontierReport(row.text).replace('→', 'to'),
      point: seat,
      place: seat?.name,
    });
  }
  for (const row of news) {
    const { tick, text } = row;
    if (row.side === 'player' && text.startsWith('The marriage pact with')) {
      const seat = byName(text);
      changes.push({ kind: 'house', tick, text, place: seat?.name, point: seat });
    } else if (row.side === 'player' && text.includes(' lost the '))
      changes.push({ kind: 'loss', tick, text });
    else if (/Promise kept at|No grain for|broke a grain promise/.test(text)) {
      const seat = byName(text);
      changes.push({ kind: 'promise', tick, text, point: seat, place: seat?.name });
    } else if (/climbed the wall|gate at .* is broken|Siege camp at/.test(text)) {
      const side = text.includes('Ardea Keep') ? 'player' : 'enemy';
      changes.push({
        kind: 'wall',
        tick,
        text,
        place: `${side === 'player' ? 'Ardea' : 'Pharah'} Keep`,
        point: keeps[side],
      });
    } else if (row.relic && /hold all three shards|reforging stopped/.test(row.original))
      changes.push({ kind: 'crown', tick, text });
  }
  for (const row of year.facts?.losses ?? []) {
    if (
      row.side !== 'player' ||
      changes.some((change) => change.kind === 'loss' && change.tick === row.tick)
    )
      continue;
    changes.push({
      kind: 'loss',
      tick: row.tick,
      text: 'Ardea lost a squad. Its name was not recorded.',
      point: row,
      place: location(row),
    });
  }
  const moment = council.moment;
  if (moment && year.end === 'oaths') {
    const lead = changes.find(
      (change) =>
        change.kind === 'oath' && change.tick === moment.tick && change.place === moment.place,
    );
    const text = frontierReport(moment.text).split(' · ').slice(1).join(' · ');
    if (lead) lead.text = text;
    else
      changes.push({
        kind: 'oath',
        tick: moment.tick,
        place: moment.place,
        text,
        point: moment.pos,
      });
  }
  const gate = news.filter((item) => item.text.includes(`gate at ${keepName} is broken`)).at(-1);
  const damage = gate?.text.match(/takes (\d+) damage/)?.[1];
  const finale = keepFalls
    ? `${keepName} fell. ${gate ? `The gate broke at ${clock(gate.tick)}${damage ? `, costing ${damage} strength` : ''}.` : 'The last blow is not recorded.'}`
    : year.end === 'crown'
      ? `${year.winner === 'player' ? 'Your' : 'Pharah’s'} captains held all three crown pieces for 60 seconds in winter.`
      : year.openCampaign && year.end === 'oaths'
        ? `${year.winner === 'player' ? 'Veyra' : 'Pharah'} won the backing of three towns.`
        : council.cause === 'The thaw'
          ? `${year.winner === 'player' ? 'Ardea' : 'Pharah'} won the final vote.`
          : frontierReport(council.cause);
  changes.push({
    tick: year.tick,
    kind: 'end',
    text: finale,
    place: keepFalls ? keepName : year.end === 'crown' ? 'The Ashen Crown' : 'Final vote',
    point: keepFalls ? keeps[keep] : moment?.pos,
  });
  changes.sort(
    (left, right) =>
      left.tick - right.tick || Number(left.kind === 'return') - Number(right.kind === 'return'),
  );
  const losses = changes.filter((change) => change.kind === 'loss');
  function locate(change: Change) {
    if (change.point) return;
    const before = at(change.tick - 1),
      after = at(change.tick);
    if (!before || !after) return;
    const matches = before.units.filter(
      (unit) =>
        !after.units.some((survivor) => survivor.id === unit.id) &&
        change.text.startsWith(`${unit.captain} lost the ${troops[unit.kind].name}`),
    );
    if (matches.length !== 1) return;
    const [unit] = matches;
    const position =
      year.facts?.losses.find(
        (row) =>
          row.side === 'player' && row.tick === change.tick && row.x === unit.x && row.z === unit.z,
      ) ?? unit;
    change.point = { x: position.x, z: position.z };
    change.device = unit.kind;
    const closest = [...year.seats, ...(year.villages ?? [])].find(
      (site) => Math.hypot(site.x - position.x, site.z - position.z) < 5,
    );
    change.place = closest ? `Near ${closest.name}` : location(position);
  }
  function impression(change: Change, tick: number) {
    const past = at(tick);
    const before = at(Math.max(0, change.tick - 1)),
      after = at(change.tick);
    const fallen = losses.filter((loss) => loss.tick <= tick);
    fallen.forEach(locate);
    if (change.kind === 'loss') locate(change);
    let consequence = 'No earlier account survives.';
    if (before && after) {
      const compare = (value: (state: ReturnType<typeof evidence>) => string | number) =>
        `${value(before)}  to  ${value(after)}`;
      if (change.kind === 'house') {
        const seat = after.seats.find((site) => site.name === change.place);
        consequence =
          change.text.endsWith('ended.') && seat
            ? `At expiry · ${allegianceAt(seat)}`
            : change.text.includes('married')
              ? `The agreement protects their vote for ${clock(houseRules.pact.duration)}.`
              : `Due home at ${clock(change.tick + houseRules.banners.seconds)}, if they survive.`;
      } else if (change.kind === 'return') {
        const bound = bindings.some(
          (bond) => bond.place === change.place && bond.start <= tick && tick < bond.until,
        );
        consequence = `Ardea’s troops · ${compare((state) => state.units.length)}${bound ? ' · The marriage agreement still applies.' : ''}`;
      } else if (change.kind === 'loss')
        consequence = `Ardea’s troops · ${compare((state) => state.units.length)}`;
      else if (change.kind === 'wall' || (keepFalls && change.kind === 'end')) {
        const side = change.place === 'Ardea Keep' ? 'player' : 'enemy';
        consequence = `Keep strength · ${compare((state) => Math.ceil(state.keeps[side]))}`;
      } else if (change.kind === 'promise' && change.text.startsWith('You promised')) {
        const promise = at(change.tick + 1)?.promise;
        consequence = promise
          ? `30 food due by ${clock(promise.due)} · Your reputation was at stake.`
          : 'The delivery date was not recorded.';
      } else if (change.kind === 'promise')
        consequence = `Your reputation · ${compare((state) => state.word)}`;
      else if (change.kind === 'oath') {
        const seat = after.seats.find((site) => site.name === change.place);
        consequence = `Votes · ${balance(before)} became ${balance(after)}${seat ? ' · ' + allegianceAt(seat) : ''}`;
      } else if (change.kind === 'crown' || year.end === 'crown')
        consequence = after.crown
          ? `Unbroken since ${clock(after.crown.start)}`
          : change.kind === 'end'
            ? 'The start was not recorded.'
            : 'The minute stopped.';
      else consequence = `Final votes · ${balance(after)}`;
    }
    return {
      seats: past?.seats ?? [],
      fallen,
      consequence,
      balance: past ? balance(past) : 'No record',
    };
  }
  return { changes, impression, council };
}
