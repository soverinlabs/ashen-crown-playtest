import { rulers, type Ruler } from '../sim/courts';
import { captains } from '../sim/year';
import { userContent, type Moment, type Speaker } from './speech-moments';

const names = new Set([
  ...Object.keys(rulers),
  ...Object.values(rulers).map((ruler) => ruler.name.toLowerCase().split(' ').at(-1)),
  ...captains.map((captain) => captain.name.toLowerCase()),
]);
const openings = new Set(
  (
    'a an the my our your his her this that these those we he she they you it me us all one two three ' +
    'no not now still again at in for from on to by with without before after as if when while what ' +
    'why who how where here there today tonight once twice so and but yet then even every another ' +
    'do did can could will would may let keep give take hold stand press march send tell leave make ' +
    'go fall look hear remember bring order thank thanks enough good well yes better too never only ' +
    'first second gold grain bread food gifts hunger frost winter spring summer word promises oaths'
  ).split(' '),
);

export function checkedLine(answer: unknown, moment: Moment) {
  if (typeof answer !== 'string') return;
  const line = answer.trim();
  const words = line.split(/\s+/);
  if (words.length < 6 || words.length > 30) return;
  if (/[\r\n"“”‘«»`<>]|(?<!\p{L})['’]|['’](?!\p{L})/u.test(line)) return;
  if (/\d+\s*:\s*\d+|\d+\s*[ap]\.?m\b/i.test(line)) return;
  const own = rulers[moment.speaker as Ruler]?.name ?? moment.speaker;
  const allowed = new Set(
    `${own} ${Object.values(moment.facts).join(' ')}`.toLowerCase().match(/\p{L}+/gu),
  );
  for (const match of line.matchAll(/\p{L}+/gu)) {
    const word = match[0];
    const lower = word.toLowerCase();
    if (allowed.has(lower)) continue;
    if (names.has(lower)) return;
    if (word === lower || word === 'I' || word === 'Word') continue;
    const start = line.slice(0, match.index).trimEnd();
    if (!openings.has(lower) || (start && !/[.!?]$/.test(start))) return;
  }
  return line;
}

export function speechClient(endpoint = 'http://127.0.0.1:5184') {
  const url = new URL(endpoint);
  if (
    url.protocol !== 'http:' ||
    !['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/'
  )
    throw Error('Choose a local speech server without credentials.');

  const next = new Map<Speaker, number>();
  let queue = Promise.resolve();

  async function complete(moment: Moment, signal: AbortSignal) {
    const options = {
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal,
    } as const;
    const health = await fetch(`${url.origin}/health`, options);
    if (!health.ok || signal.aborted) return;
    const response = await fetch(`${url.origin}/v1/chat/completions`, {
      ...options,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', content: userContent(moment) }],
        max_tokens: 60,
      }),
    });
    if (!response.ok) return;
    const data = await response.json();
    return checkedLine(data.choices?.[0]?.message?.content, moment);
  }

  async function request(moment: Moment, deadline: number) {
    const remaining = deadline - performance.now();
    if (remaining <= 0 || performance.now() < (next.get(moment.speaker) ?? 0)) return;
    const controller = new AbortController();
    const expired = new Promise<undefined>((resolve) => {
      controller.signal.addEventListener('abort', () => resolve(undefined), { once: true });
    });
    const timeout = setTimeout(() => controller.abort(), remaining);
    try {
      const line = await Promise.race([complete(moment, controller.signal), expired]);
      if (performance.now() >= deadline) return;
      if (line) next.set(moment.speaker, performance.now() + 20_000);
      return line;
    } catch {
      return undefined;
    } finally {
      clearTimeout(timeout);
    }
  }

  return (moment: Moment) => {
    const deadline = performance.now() + 1500;
    const answer = queue.then(() => request(moment, deadline));
    queue = answer.then(() => undefined);
    return answer;
  };
}
