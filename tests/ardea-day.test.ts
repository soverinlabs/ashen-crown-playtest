import { expect, it } from 'vitest';
import { advanceDay, dayReading } from '../src/sim/ardea-day';

it('counts active play through settlement, freezing on pause and ending at 40', () => {
  expect(advanceDay(1799, 30, true)).toBe(1799);
  expect(dayReading(advanceDay(1799, 1, false))).toBe('Last call · 7:00');
  expect(dayReading(2219.9)).toBe('Last call · 0:01');
  expect(dayReading(2220)).toBe('Return · 3:00');
  expect(advanceDay(2399, 10, false)).toBe(2400);
  expect(dayReading(2400)).toBe('Day ended');
});

import { dayNotice, dayAccount } from '../src/frontier/flow/day-account';

it('keeps routine travel clear and warns before closure, even with the map folded', () => {
  expect(dayNotice(800, false, false)).toBe('');
  expect(dayNotice(800, true, false)).toContain('23:40');
  expect(dayNotice(1800, false, false)).toContain('Reach the port');
  expect(dayNotice(2200, false, true)).toContain('Hold your ground');
  expect(dayNotice(2220, false, false)).toContain('Enter');
  expect(dayAccount()).toContain('Marcus remains in custody');
});
