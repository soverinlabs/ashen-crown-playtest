import { SEASON, THAW, season, type Year } from '../../sim/year';
import { eventKinds, eventLine, places, type EventKind, type EventSpec } from './lang';

const weather = (kind: EventKind) => kind === 'fog' || kind === 'flood';

export function publicWar(year: Year, quiet = year.tick - (year.events?.lastAction ?? 0)) {
  const history = year.events?.history ?? [];
  const last = history.at(-1);
  return {
    tick: year.tick,
    quiet,
    bridgeBusy: !!year.bridge,
    kinds: history.map((event) => event.kind),
    weatherSeasons: history
      .filter((event) => weather(event.kind))
      .map((event) => season(event.start)),
    keeps: { ...year.keeps },
    seats: year.seats.map(({ id, oath, favor, deed }) => ({
      id,
      oath,
      favor,
      deeds: Number(!!deed.player) + Number(!!deed.enemy),
    })),
    last: last && {
      kind: last.kind,
      place: last.place,
      announced: last.announced,
      start: last.start,
      end: last.ended ?? last.end,
    },
  };
}
export type PublicWar = ReturnType<typeof publicWar>;

export function allowed(war: PublicWar, event: EventSpec) {
  const { tick, last } = war;
  const start = tick + event.warn;
  const end = start + event.last;
  return (
    tick >= 180 &&
    end <= THAW - 120 &&
    (event.kind !== 'flood' || (!war.bridgeBusy && end <= SEASON)) &&
    (!weather(event.kind) || !war.weatherSeasons.includes(season(start))) &&
    war.kinds.filter((kind) => kind === event.kind).length < 2 &&
    (!last ||
      (event.kind !== last.kind &&
        tick >= last.end + 90 &&
        tick - last.announced >= 120 &&
        start - last.start >= 120))
  );
}

export function candidates(war: PublicWar) {
  const options: EventSpec[] = [];
  for (const warn of [30, 60]) {
    const last = Math.min(60, THAW - 120 - war.tick - warn);
    if (last < 30) break;
    for (const kind of eventKinds) {
      for (const place of places[kind]) {
        const event = { kind, place, warn, last };
        if (allowed(war, event)) options.push(event);
      }
    }
  }
  return options;
}

export function bestEvent(war: PublicWar, score: (event: EventSpec) => number) {
  let best = 0;
  const tied: EventSpec[] = [];
  for (const event of candidates(war)) {
    const value = score(event);
    if (value <= 0 || value < best) continue;
    if (value > best) tied.length = 0;
    best = value;
    tied.push(event);
  }
  if (!tied.length) return;
  const salt = war.seats.reduce((sum, seat) => sum + Math.abs(seat.favor), war.tick);
  const pick = Math.imul(salt, 2654435761) >>> 8;
  return eventLine(tied[pick % tied.length]);
}

export function situation(war: PublicWar, event: EventSpec) {
  const lead = war.seats.reduce(
    (sum, seat) => sum + Number(seat.oath === 'player') - Number(seat.oath === 'enemy'),
    0,
  );
  const court = war.seats.find((seat) => seat.id === event.place);
  const margin = Math.abs(court?.favor ?? 0);
  return {
    lead: Math.abs(lead),
    neglected: !!court && !court.deeds && court.oath === 'neutral',
    disputed: !!court && margin <= 6,
    leaderSeat:
      !!court && (lead > 0 ? court.oath === 'player' : lead < 0 && court.oath === 'enemy'),
    margin,
    deeds: court?.deeds ?? 0,
  };
}

// Rule-based chooser: invite a fight during a lull or reopen a close vote, never award the loser a bonus.
export function chooseEvent(war: PublicWar) {
  return bestEvent(war, (event) => {
    const { neglected, disputed, leaderSeat, lead, deeds } = situation(war, event);
    const lull = Math.min(3, war.quiet / 20);
    const pressure = Number(lead > 0) * (war.tick >= 780 ? 3 : 1);
    const scores = {
      bandits: 1 + 2 * lull + Number(disputed),
      deserters: 2 + lull + pressure,
      fair: Number(disputed) * (2 + pressure) + deeds,
      famine: 2 + Number(disputed) + pressure,
      fog: war.tick >= SEASON && war.quiet < 10 && lead <= 1 ? 10 : 1,
      flood: 3 + Number(war.quiet < 10),
    };
    return (
      scores[event.kind] +
      Number(neglected) * 5 +
      Number(leaderSeat && disputed) * pressure -
      Number(war.kinds.includes(event.kind)) * 3 -
      Number(war.last?.place === event.place) * 3 -
      Number(event.warn > 30)
    );
  });
}
