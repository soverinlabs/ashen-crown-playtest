import type { Senses } from '../brain';
import { campInSight, type Events } from '../sim/events';
import { SEASON, title, type Year } from '../sim/year';

type Occurrence = Events['history'][number];

function location(year: Year, place: Occurrence['place']) {
  if (place === 'everywhere') return 'everywhere';
  if (place === 'west' || place === 'east') return `${place} hill`;
  if (place === 'north' || place === 'south') return `${place} crossing`;
  return year.seats.find((seat) => seat.id === place)!.name;
}

export function eventView(year: Year, info: Senses) {
  const event = year.events?.history.at(-1);
  if (!event || event.ended || info.winner || info.tick >= event.end) return;
  const { kind, place, start, end } = event;
  const running = info.tick >= start;
  const [action, compact] = {
    bandits: ['Send a squad to clear the camp for 2 favor.', 'Clear the camp.'],
    fair: ['Give a gift during the fair for 50% more favor.', 'Give a gift (+50%).'],
    famine: ['Send 80 food first for 2 extra favor.', 'Send 80 food first.'],
    flood: !running
      ? ['Bring a squad to repair the bridge once it floods.', 'Bring a squad.']
      : info.tick < SEASON - 10
        ? ['Bring a squad and repair in Supplies for 25 gold.', 'Mend in Supplies.']
        : ['Use the other crossing.', 'Go around.'],
    fog: ['Scout closer. Both armies lose 4 sight.', 'Scout closer.'],
    deserters: [
      'Reach them first with fewer than 12 squads to recruit them.',
      'Arrive first (under 12).',
    ],
  }[kind];
  const camp = running && campInSight(year, info.view);
  return {
    kind,
    place,
    running,
    label: `${kind[0].toUpperCase() + kind.slice(1)} · ${location(year, place)}`,
    countdown: running ? `Ends in ${end - info.tick}s` : `Starts in ${start - info.tick}s`,
    action,
    compact,
    neutral: camp ? { id: camp.id, kind: camp.kind, hp: camp.hp, x: camp.x, z: camp.z } : undefined,
  };
}

export type EventView = NonNullable<ReturnType<typeof eventView>>;

export function eventNews(year: Year, info: Senses, event?: EventView) {
  if (!year.events) return { notice: info.news.at(-1) };
  const remark = info.news.filter((item) => item.text.startsWith('Veyra:')).at(-1);
  const notice = info.news.at(-1);
  const duplicate = notice === remark || (event && notice?.text.startsWith(event.label));
  return { remark, notice: duplicate ? undefined : notice };
}

export function eventResult(year: Year) {
  const event = year.events?.history.at(-1);
  if (!event?.ended) return;
  const where = location(year, event.place);
  const who = event.helped.map(title).join(' and ');
  switch (event.kind) {
    case 'flood':
      return `Flood ended · The ${where} is open to both armies.`;
    case 'fog':
      return 'Fog lifted · Both armies have normal sight again.';
    case 'deserters':
      return `${who || 'Nobody'} recruited the deserters at the ${where}.`;
    case 'bandits':
      return `${where} · ${who || 'Nobody'} earned the bandit bounty (up to 2 favor).`;
    case 'famine':
      return `${where} · ${who || 'Nobody'} earned extra favor for famine relief (up to 2).`;
    case 'fair':
      return `${where} · ${who || 'Nobody'} earned extra favor at the fair.`;
  }
}
