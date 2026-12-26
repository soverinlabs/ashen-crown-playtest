import { afterEach, expect, test, vi } from 'vitest';
import { planReader } from '../src/ai/plan-reader2';
import { GBNF } from '../src/brain/plan2';

afterEach(() => vi.unstubAllGlobals());

test('checks the local server and constrains the English reading to plan language', async () => {
  const text = 'bran hold north_crossing start=now until=never\nend';
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response('ready'))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: text } }] }));
  vi.stubGlobal('fetch', request);
  const reader = planReader();
  expect(await reader.healthy()).toBe(true);
  expect(await reader.read('Bran, hold the north crossing')).toBe(text);
  expect(request.mock.calls[0][0]).toBe('http://127.0.0.1:5183/health');
  const [url, options] = request.mock.calls[1];
  expect(url).toBe('http://127.0.0.1:5183/v1/chat/completions');
  expect(options).toMatchObject({ method: 'POST', credentials: 'omit', redirect: 'error' });
  expect(options.headers).toEqual({ 'Content-Type': 'application/json' });
  expect(JSON.parse(options.body)).toMatchObject({
    grammar: GBNF,
    temperature: 0,
    messages: [
      { role: 'system', content: expect.stringContaining('never_near') },
      { role: 'user', content: 'Bran, hold the north crossing' },
    ],
  });
});

test('rejects external hosts and credentials before making a request', () => {
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  for (const url of [
    'http://127.0.0.1.example.org/',
    'https://example.org/',
    'http://user@localhost/',
    'http://127.0.0.1@elsewhere/',
    'file:///etc/',
    'http://localhost/?api_key=123',
  ])
    expect(() => planReader(url)).toThrow();
  expect(request).not.toHaveBeenCalled();
});

test('port override, offline health, HTTP errors, missing and malformed replies', async () => {
  const request = vi
    .fn()
    .mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: 'attack!' } }] }));
  vi.stubGlobal('fetch', request);
  const reader = planReader('http://localhost:6302/v1/chat/completions');
  expect(await reader.healthy()).toBe(false);
  expect(request.mock.calls[0][0]).toBe('http://localhost:6302/health');
  await expect(reader.read('go west')).rejects.toThrow('503');
  await expect(reader.read('go east')).rejects.toThrow('no plan');
  await expect(reader.read('go north')).rejects.toThrow('Not in plan language 2.1');
});
