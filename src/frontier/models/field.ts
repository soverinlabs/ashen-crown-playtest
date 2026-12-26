import type { Senses } from '../../brain';
import { distance } from '../../sim/data';
import { captains, keeps, troops, type Squad } from '../../sim/year';
import type { SimBridge } from '../sim';
import type { Speaker } from './provider';
import { banner, kindOf } from './address';
import { siteName } from './relic';

export type Say = (speaker: Speaker, text: string, urgent?: boolean, ids?: string[]) => void;
const waiting = (unit: Squad) => unit.repeat || unit.caution === -1 || !!unit.pending?.length;
const captain = (unit: Squad) => captains[unit.army].name as Speaker;
const arrived = (unit: Squad) => distance(unit, unit.goal) < 0.6;
export const timeOf = (tick: number) =>
  `${Math.floor(tick / 60)}:${String(tick % 60).padStart(2, '0')}`;

export function witness(view: Senses, focus: string) {
  const seat = view.seats.find((item) => item.id === focus);
  if (!seat) return 'Which court? Name her aim first.';
  const here = view.foes.find((unit) => distance(unit, seat) <= 8);
  const sightings = Object.values(view.knowledge?.facts ?? {}).flatMap((fact) =>
    fact.type === 'sighting' &&
    fact.source === 'seen' &&
    !view.foes.some((unit) => unit.id === fact.id)
      ? [{ ...fact.pos, tick: fact.tick, kind: fact.kind }]
      : [],
  );
  const mark = [...view.marks, ...sightings]
    .filter((unit) => distance(unit, seat) <= 8)
    .sort((left, right) => right.tick - left.tick)[0];
  const observer =
    here &&
    view.own.find(
      (unit) =>
        distance(unit, here) <= 3 &&
        view.view.some(
          (eye) => eye.x === unit.x && eye.z === unit.z && distance(eye, here) <= eye.radius,
        ),
    );
  const source = observer
    ? `${captain(observer)}’s ${troops[observer.kind].name} see`
    : 'Ardea sees';
  const evidence = here
    ? `${source} Pharah’s ${troops[here.kind].name} near ${seat.name} now.`
    : mark
      ? `Last sighting near ${seat.name}: her ${troops[mark.kind].name} at ${timeOf(mark.tick)}. Not in sight now.`
      : 'No one has seen her troops there.';
  const oath =
    seat.oath === 'neutral'
      ? 'hasn’t chosen a side'
      : `is sworn to ${seat.oath === 'player' ? 'Ardea' : 'Pharah'}`;
  return `${evidence} ${seat.name} ${oath}. Her plan is still unconfirmed.`;
}

export function departure(view: Senses, unit: Squad) {
  const seat = view.seats.find((site) => site.id === unit.house);
  const news = view.news.filter((item) => item.tick === view.tick);
  if (seat && news.some((item) => item.text === `${seat.name}’s levies march home.`))
    return `${timeOf(view.tick)} · ${banner(unit)} marched home to ${seat.name}.`;
  const loss = news.find(
    (item) =>
      item.side === 'player' &&
      item.text.includes(`${captain(unit)} lost the ${troops[unit.kind].name}`),
  );
  if (loss) return `${timeOf(view.tick)} · ${loss.text}`;
  return `${timeOf(view.tick)} · Contact lost with ${banner(unit)}. Fate unknown.`;
}

export function whereabouts(
  view: Senses,
  words: string,
  seen: Map<string, Squad>,
  departures = new Map<string, string>(),
) {
  const match = /^(bran|nessa|tove)[, ]+where (?:are|is) (?:the |your |my )?([a-z]+)[?.!]?$/i.exec(
    words,
  );
  if (!match) return;
  const army = captains.findIndex((leader) => leader.name.toLowerCase() === match[1].toLowerCase());
  const speaker = captains[army].name as Speaker;
  const kind = kindOf(match[2]);
  if (!kind) return { speaker, text: 'Which banner? I don’t know that name.' };
  const sites = [
    ...view.seats,
    ...(view.villages ?? []),
    { ...keeps.player, name: 'Ardea Keep' },
    { ...keeps.enemy, name: 'Pharah Keep' },
    { x: 0, z: -14, name: 'North Bridge' },
    { x: 0, z: 14, name: 'South Bridge' },
  ];
  function where(point: { x: number; z: number }) {
    const site = sites.reduce((best, item) =>
      distance(item, point) < distance(best, point) ? item : best,
    );
    const range = distance(site, point);
    if (range < 4) return site.name;
    const bearing =
      Math.abs(point.x - site.x) > Math.abs(point.z - site.z)
        ? point.x > site.x
          ? 'east'
          : 'west'
        : point.z > site.z
          ? 'south'
          : 'north';
    return `${Math.round(range * 5)} m ${bearing} of ${site.name}`;
  }
  const name = troops[kind].name;
  const units = view.own.filter((unit) => unit.army === army && unit.kind === kind);
  const lost = [...seen.values()].filter(
    (unit) =>
      unit.army === army && unit.kind === kind && !view.own.some((item) => item.id === unit.id),
  );
  const lines = units.map((unit) => {
    const destination = where(unit.goal);
    const state = unit.repeat
      ? 'awaiting confirmation of withdrawal'
      : unit.caution === -1
        ? 'outnumbered, awaiting confirmation'
        : unit.pending?.length
          ? 'awaiting orders'
          : arrived(unit)
            ? `arrived${/^\d/.test(destination) ? ' ·' : ' at'} ${destination}`
            : `${unit.stance === 'back' ? 'falling back' : 'marching'} to ${destination}`;
    return `${units.length > 1 ? banner(unit) : name}, ${Math.ceil(unit.hp)}% strength: ${state}${arrived(unit) && !waiting(unit) ? '' : ` · near ${where(unit)}`}.`;
  });
  for (const unit of lost)
    lines.push(
      `${departures.get(unit.id) ?? departure(view, unit)} Last seen near ${where(unit)}.`,
    );
  const news = view.news.find(
    (item) => item.side === 'player' && item.text.includes(name) && item.text.includes(speaker),
  );
  if (news && !lines.some((line) => line.includes(news.text)))
    lines.push(`${timeOf(news.tick)} · ${news.text}`);
  return {
    speaker,
    ids: units.map((unit) => unit.id),
    text: `${timeOf(view.tick)} · ${lines.join(' ') || `No ${name} under my banner. No loss confirmed.`}`,
    draft: units.length ? `${speaker}’s ${name}, ` : undefined,
  };
}

export function progress(
  view: Senses,
  ids: string[],
  target: { x: number; z: number },
  departures?: Map<string, string>,
) {
  const units = view.own.filter((unit) => ids.includes(unit.id));
  if (units.length < ids.length) {
    const missing = ids.filter((id) => !units.some((unit) => unit.id === id));
    if (departures) return missing.map((id) => departures.get(id) ?? 'Contact lost').join(' ');
    return `${missing.length} lost contact`;
  }
  if (units.some(waiting)) return 'Waiting for orders';
  if (units.some((unit) => distance(unit.goal, target) > 6)) return 'Redirected';
  return units.every(arrived) ? 'Arrived' : 'On the march';
}

export function fieldReports(sim: SimBridge, say: Say) {
  let cursor = sim.year.journal.length;
  const { seats, villages, relics } = sim.senses();
  const sites = [
    ...seats,
    ...(villages ?? []),
    ...(relics?.sites.map((site) => ({ ...site, name: siteName(site) })) ?? []),
    { ...keeps.player, name: 'Ardea' },
    { ...keeps.enemy, name: 'Pharah' },
    { x: 0, z: -14, name: 'North Bridge' },
    { x: 0, z: 14, name: 'South Bridge' },
  ];
  const watched = new Map<
    string,
    {
      unit: Squad;
      state: string;
      place: string;
      goal: { x: number; z: number };
      ids: string[];
      nearest: number;
      diverted?: boolean;
    }
  >();
  const destination = (point: { x: number; z: number }) =>
    sites.find((site) => distance(site, point) < 4)?.name ?? 'marked ground';
  function inspect(view: Senses = sim.senses()) {
    const lines = new Map<string, [Speaker, string, string[]]>();
    function tell(unit: Squad, text: string, departed = false) {
      const key = `${unit.army}:${text}`;
      if (!lines.has(key)) lines.set(key, [captain(unit), text, []]);
      if (!departed) lines.get(key)![2].push(unit.id);
    }
    const issued = sim.year.journal.slice(cursor);
    for (const [index, { side, command }] of issued.entries()) {
      if (side !== 'player' || command.type !== 'field') continue;
      for (const unit of view.own) {
        if (!command.ids.includes(unit.id)) continue;
        if (
          issued
            .slice(index + 1)
            .some(
              (entry) =>
                entry.side === 'player' &&
                entry.command.type === 'field' &&
                entry.command.ids.includes(unit.id),
            )
        )
          continue;
        const ids = view.own
          .filter((item) => item.army === unit.army && command.ids.includes(item.id))
          .map((item) => item.id);
        const place = destination(
          command.stance === 'back' ? keeps.player : (command.pos ?? unit.goal),
        );
        const previous = watched.get(unit.id);
        const motion = command.stance === 'back' ? 'Falling back' : 'Marching';
        const subject =
          ids.length === 1 ? `${troops[unit.kind].name} ${motion.toLowerCase()}` : motion;
        if (!waiting(unit) && previous?.place !== place)
          tell(unit, arrived(unit) ? `At ${place}.` : `Understood. ${subject} to ${place}.`);
        watched.set(unit.id, {
          unit,
          ids,
          place,
          goal: { ...unit.goal },
          nearest: distance(unit, unit.goal),
          state: arrived(unit) ? 'there' : 'moving',
        });
      }
    }
    cursor = sim.year.journal.length;
    for (const unit of view.own) {
      if (!watched.has(unit.id) && (waiting(unit) || !arrived(unit)))
        watched.set(unit.id, {
          unit,
          ids: view.own
            .filter(
              (peer) =>
                peer.army === unit.army &&
                destination(peer.goal) === destination(unit.goal) &&
                (waiting(peer) || !arrived(peer)),
            )
            .map((peer) => peer.id),
          place: destination(unit.goal),
          goal: { ...unit.goal },
          nearest: distance(unit, unit.goal),
          state: 'moving',
        });
    }
    for (const [id, record] of watched) {
      const unit = view.own.find((item) => item.id === id);
      if (!unit) {
        tell(record.unit, departure(view, record.unit), true);
        watched.delete(id);
        continue;
      }
      const state = unit.repeat
        ? 'repeat'
        : unit.caution === -1
          ? 'caution'
          : unit.pending?.length
            ? 'queued'
            : arrived(unit)
              ? 'there'
              : 'moving';
      if (record.state === 'queued' && state !== 'queued') {
        record.goal = { ...unit.goal };
        record.nearest = distance(unit, unit.goal);
      }
      if (distance(record.goal, unit.goal) > 0.1 && !waiting(unit)) {
        watched.delete(id);
        continue;
      }
      const range = distance(unit, record.goal);
      record.nearest = Math.min(record.nearest, range);
      if (
        unit.stance === 'press' &&
        !record.diverted &&
        range > record.nearest + 3 &&
        state === 'moving'
      ) {
        record.diverted = true;
        tell(unit, `${troops[unit.kind].name} pressing away from ${record.place}.`);
      }
      if (state === record.state) continue;
      if (state === 'there') {
        const together = record.ids.every((other) => {
          const peer = view.own.find((item) => item.id === other);
          return (
            peer && arrived(peer) && !waiting(peer) && watched.get(other)?.place === record.place
          );
        });
        if (together) tell(unit, `We’ve reached ${record.place}.`);
        else if (
          record.ids.some(
            (other) =>
              !view.own.some((item) => item.id === other) ||
              watched.get(other)?.place !== record.place,
          )
        )
          tell(unit, `${troops[unit.kind].name} at ${record.place}.`);
      }
      if (state === 'moving' && record.state !== 'there') tell(unit, `Moving to ${record.place}.`);
      if (waiting(unit)) {
        const who = troops[unit.kind].name;
        tell(
          unit,
          state === 'repeat'
            ? `${who} waiting. Repeat the withdrawal.`
            : state === 'caution'
              ? `${who} outnumbered. We’re waiting for confirmation.`
              : `${who} waiting for the order to reach them.`,
        );
      }
      record.state = state;
    }
    for (const [speaker, text, ids] of lines.values()) say(speaker, text, false, ids);
  }
  return inspect;
}
