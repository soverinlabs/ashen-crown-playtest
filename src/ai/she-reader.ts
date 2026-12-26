import { validIntent, type Intent } from '../sim/year';

export type Reading = Intent | { ask: string };

export function parseShe(content: unknown): Reading | undefined {
  if (typeof content !== 'string' || content.length > 200) return;
  const question = /^ask ([\p{L}\p{N}][\p{L}\p{M}\p{N} ,.'’“”"–—:-]*\?)\nend$/u.exec(content);
  if (question) return { ask: question[1] };
  const match = /^she ([a-z]+)(?: ([a-z]+))?\nend$/.exec(content);
  if (!match) return;
  const result = { aim: match[1], ...(match[2] && { focus: match[2] }) };
  if (validIntent(result)) return result;
}

export async function readShe(words: string, cancel: AbortSignal): Promise<Reading | undefined> {
  try {
    const response = await fetch('http://127.0.0.1:5183/v1/she', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: words }] }),
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: AbortSignal.any([cancel, AbortSignal.timeout(6000)]),
    });
    if (!response.ok) return;
    const data = await response.json();
    if (Array.isArray(data?.choices)) return parseShe(data.choices[0]?.message?.content);
  } catch {
    return;
  }
}
