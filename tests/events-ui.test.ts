import { expect, test } from 'vitest';
import { memory, playTurn, senses } from '../src/brain';
import { scheduleEvent } from '../src/sim/events';
import { issue, newYear, point, stepYear, type Year } from '../src/sim/year';
import { audience, supplies } from '../src/ui/year-cards';
import { eventNews, eventResult, eventView } from '../src/ui/year-events';

function warning(event: string) {
  const year = newYear(17, null, 8, { events: 'rule' });
  year.tick = 180;
  expect(scheduleEvent(year, `event ${event} warn=20 last=30`)).toBe(true);
  return year;
}

const view = (year: Year) => eventView(year, senses(year, 'player'));

test('a default war has no strip, map effects, result or changed court actions', () => {
  const year = newYear(17);
  stepYear(year, 210);
  const info = senses(year, 'player');
  expect(view(year)).toBeUndefined();
  expect(eventResult(year)).toBeUndefined();
  expect(eventNews(year, info)).toEqual({ notice: info.news.at(-1) });
  expect(supplies(info, '', view(year))).toBe(supplies(info, ''));
  for (const seat of info.seats) {
    const card = audience(info, seat, [], view(year));
    expect(card).toBe(audience(info, seat, []));
    expect(card).not.toContain('send_food');
  }
});

test('a spoken guess belongs to Veyra even if another notice arrives that tick', () => {
  const year = newYear(17, null, 8, { events: 'trained' });
  playTurn(year, 'enemy', memory(undefined, true));
  const before = eventNews(year, senses(year, 'player'));
  expect(before.remark?.text).toMatch(/^Veyra: You want /);
  expect(before.notice).toBeUndefined();
  stepYear(year);
  year.news.push({ tick: year.tick, text: 'Another notice.' });
  const after = eventNews(year, senses(year, 'player'));
  expect(after.remark).toEqual(before.remark);
  expect(after.notice?.text).toBe('Another notice.');
});

test.each(['bandits elderfen', 'deserters north'])('%s only appears in player sight', (event) => {
  const year = warning(event);
  expect(view(year)).toMatchObject({ countdown: 'Starts in 20s', neutral: undefined });
  stepYear(year, 20);
  const camp = year.events!.neutral!;
  expect(camp).toBeDefined();
  expect(view(year)).toMatchObject({ countdown: 'Ends in 30s', neutral: undefined });
  const scout = year.units.find((unit) => unit.side === 'player')!;
  const origin = point(scout);
  Object.assign(scout, point(camp));
  expect(view(year)?.neutral).toEqual({
    ...point(camp),
    id: camp.id,
    hp: camp.hp,
    kind: camp.kind,
  });
  Object.assign(scout, origin);
  expect(view(year)?.neutral).toBeUndefined();
  stepYear(year, 30);
  expect(view(year)).toBeUndefined();
  expect(eventResult(year)).toContain('Nobody');
});

test('only the starving court offers food during the famine and the first shipment ends it', () => {
  const year = warning('famine saltmere');
  function cards() {
    const info = senses(year, 'player');
    return info.seats.map((seat) => audience(info, seat, [], eventView(year, info))).join('');
  }
  expect(cards()).not.toContain('send_food');
  stepYear(year, 20);
  year.realms.player.food = 79;
  expect(cards()).toContain('data-deal="send_food" data-post="saltmere" disabled');
  year.realms.player.food = 80;
  expect(cards().match(/Send 80 food/g)).toHaveLength(1);
  expect(issue(year, 'player', { type: 'court', place: 'saltmere', deal: 'send_food' })).toBeNull();
  expect(year.realms.player.food).toBe(0);
  expect(cards()).not.toContain('send_food');
  expect(view(year)).toBeUndefined();
  expect(eventResult(year)).toMatch(/Saltmere.*You earned extra favor/);
});

test('a shared fair shows the gift bonus and credits both sides', () => {
  const year = warning('fair elderfen');
  stepYear(year, 20);
  const info = senses(year, 'player');
  expect(audience(info, info.seats[1], [], view(year))).toContain('+6 favor');
  for (const side of ['player', 'enemy'] as const)
    expect(issue(year, side, { type: 'court', place: 'elderfen', deal: 'gift' })).toBeNull();
  stepYear(year, 30);
  expect(eventResult(year)).toContain('You and Veyra earned extra favor');
});

test.each(['fog everywhere', 'flood south'])(
  '%s is marked as running only between start and end',
  (event) => {
    const year = warning(event);
    expect(view(year)?.running).toBe(false);
    stepYear(year, 20);
    expect(view(year)?.running).toBe(true);
    stepYear(year, 30);
    expect(view(year)).toBeUndefined();
    expect(eventResult(year)).toMatch(/both armies/i);
  },
);

test('a warned crossing cannot be mended until the flood arrives', () => {
  const year = warning('flood south');
  const card = () => supplies(senses(year, 'player'), '', view(year));
  expect(card()).toContain('data-bridge="14" disabled');
  stepYear(year, 20);
  expect(card()).toContain('data-bridge="14">Mend south bridge');
});
