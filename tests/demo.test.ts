import { expect, test } from 'vitest';
import { startPlan, stepPlan } from '../src/brain/carry2';
import { issue, newYear } from '../src/sim/year';
import { captainReading, starters } from '../src/ui/demo';

test('a captain question has no giveable order, and malformed readings fail closed', () => {
  expect(captainReading('ask Which crossing should we hold?\nend')).toEqual({
    meaning: 'The captains ask: Which crossing should we hold?',
    order: '',
  });
  expect(() => captainReading('take the moon')).toThrow();
});

test('offline starters preview each step and issue the corresponding legal orders', () => {
  const plans = starters.map(([, language]) => {
    const year = newYear(17, null, undefined, { events: 'trained' });
    const { meaning, order } = captainReading(language);
    const plan = startPlan(year, 'player', order);
    expect(meaning.split('\n')).toHaveLength(plan.steps.length);
    stepPlan(year, 'player', plan, issue);
    return { meaning, orders: year.journal.map((row) => row.command) };
  });
  expect(plans).toMatchObject([
    {
      meaning: 'Bran and his company: press on to Redreach',
      orders: [{ type: 'field', stance: 'press' }],
    },
    {
      meaning:
        'We’ll give gold to Ilyen of Elderfen\nWe’ll promise grain to Ilyen of Elderfen next',
      orders: [
        { type: 'court', place: 'elderfen', deal: 'gift' },
        { type: 'court', place: 'elderfen', deal: 'pledge' },
      ],
    },
    {
      meaning: 'Nessa and her company: hold our mill until winter comes',
      orders: [{ type: 'field', stance: 'hold' }],
    },
  ]);
});
