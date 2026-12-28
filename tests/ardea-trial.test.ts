import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it.each([
  ['/', false, 'ashen.frontier'],
  ['/?street=1', true, 'ashen.street'],
  ['/link', true, 'ashen.ardea.trial'],
  ['/link?street=1', true, 'ashen.ardea.trial'],
] as const)('keeps the correct save slot for %s', async (path, street, slot) => {
  vi.stubGlobal('location', new URL(path, 'https://example.org'));
  const journal = await import('../src/frontier/flow/journal');
  expect(journal.streetPreview).toBe(street);
  expect(journal.warKey).toBe(`${slot}.war`);
  expect(journal.reportKey).toBe(`${slot}.report`);
});
