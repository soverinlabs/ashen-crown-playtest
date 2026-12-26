import { expect, test } from 'vitest';
import { randomBaselines, score } from '../scripts/story-metrics';

test('random picks weight wars equally and draw three different orders per war', () => {
  const hit = { positive: true };
  const miss = { positive: false };
  const wars = [
    [hit, miss, miss],
    [hit, hit, hit, hit, hit, hit],
  ];
  const results = randomBaselines(wars);
  for (const result of Object.values(results)) {
    expect(result.hits).toBe(4);
    expect(result.precision).toBe(4 / 6);
    expect(result.recall).toBe(4 / 7);
  }
  expect(score(wars, (group) => group.slice(0, 1)).precision).toBe(2 / 6);
});

test('the seeded simulation approximates the per-war expectation reproducibly', () => {
  const wars = [Array.from({ length: 12 }, (_, index) => ({ positive: index < 3 }))];
  const results = randomBaselines(wars);
  expect(results).toEqual(randomBaselines(wars));
  expect(results['Random (expected)'].precision).toBe(0.25);
  expect(Math.abs(results['Random (simulated)'].precision - 0.25)).toBeLessThan(0.01);
});
