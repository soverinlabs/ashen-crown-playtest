import { expect, test } from 'vitest';
import * as frozen from '../brain/lang2.mjs';
import * as port from '../src/brain/plan2';

test('2.0 grammar, vocabulary, parser and readings match the frozen writer', () => {
  for (const [key, value] of Object.entries(frozen)) {
    if (typeof value !== 'function') {
      if (key === 'VERSION') {
        expect(port.VERSION).toBe('2.1');
        continue;
      }
      if (key === 'STANCES') {
        expect(port.STANCES).toEqual(['press', 'hold', 'fall_back', 'engage']);
        continue;
      }
      if (key === 'GBNF' || key === 'REGEX') continue;
      expect(port[key as keyof typeof port], key).toEqual(value);
    }
  }
  const conditions = [
    ...frozen.SIMPLE_CONDS,
    'time:999',
    'food:1',
    'gold:20',
    'oaths:5',
    'her_oaths:3',
    'season:summer',
    'season:winter',
    'she_holds:elderfen',
    'we_hold:glasscourt',
    'enemies_at:her_keep',
    'no_enemies_at:nearest',
  ];
  const actions = [
    ...frozen.TROOPS.flatMap((troop: string, index: number) =>
      frozen.STANCES.map(
        (stance: string) => `${troop} ${stance} ${frozen.PLACES[index % frozen.PLACES.length]}`,
      ),
    ),
    ...frozen.KINDS.map(
      (kind: string, index: number) => `${frozen.CAPTAINS[index] ?? 'we'} recruit ${kind}`,
    ),
    ...frozen.GIFTS.map((gift: string) => `we give ${gift} saltmere`),
    ...frozen.COURT_DEALS.map(
      (deal: string, index: number) => `we ${deal} ${frozen.COURTS[index % 5]}`,
    ),
    ...frozen.PLAIN_DEALS.map((deal: string) => `we ${deal}`),
    ...frozen.CROSSINGS.flatMap((place: string) => [`we close ${place}`, `we repair ${place}`]),
  ];
  const plans = actions.map(
    (action, index) =>
      `${action} start=${conditions[index % conditions.length]} until=${conditions[(index + 1) % conditions.length]}`,
  );
  plans.push(
    'ask Which captain should go?\nend',
    'always keep_safe bran_kilns\nalways never_near redreach',
    `${plans[0]}\nalways dont_chase\nalways retreat_hurt\nalways keep_food 22\nalways keep_gold 99\nend`,
  );
  expect(plans.length).toBeGreaterThanOrEqual(60);
  for (const plan of plans) {
    const text = plan.endsWith('\nend') ? plan : `${plan}\nend`;
    expect(port.parse(plan)).toStrictEqual(frozen.parse(plan));
    expect(port.valid(text)).toBe(true);
    expect(port.parse(text)).toStrictEqual(frozen.parse(text));
    expect(port.plain(text)).toBe(frozen.plain(text));
  }
  for (const text of [
    '',
    'ask why',
    'always keep_food 0',
    plans.slice(0, 6).join('\n'),
    'we recruit frogs start=now until=done',
  ]) {
    expect(port.valid(text)).toBe(false);
    expect(() => port.parse(text)).toThrow(`Not in plan language 2.1: ${JSON.stringify(text)}`);
  }
});
