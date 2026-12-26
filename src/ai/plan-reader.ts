import { readSimple } from './plan-simple';
import { infer } from './infer';
import { preview, type Fact, type PlanRule, type PlanStep, type Reading, type Who } from '../sim/plan';
import type { Kind, State } from '../sim/types';

const WHOS = [
  'everyone',
  'commander',
  'except-commander',
  'wardens',
  'kilns',
  'moths',
  'one-warden',
  'one-kiln',
  'one-moth',
  'fighters',
  'garrison',
] as const;
const DOS = [
  'move',
  'attack',
  'hold',
  'capture',
  'recruit',
  'charter',
  'camp',
  'rally',
  'alert',
  'promise',
  'pay',
  'truce',
  'break-truce',
  'ask',
  'sync-moth',
] as const;
const PLACES = new Set([
  'here',
  'east',
  'west',
  'north',
  'south',
  'middle',
  'dawn',
  'dusk',
  'nearest-seat',
  'buy-seat',
  'enemy-kiln',
  'cluster',
  'camp',
  'east-mine',
  'west-mine',
  'glasscourt',
  'saltmere',
  'redreach',
  'highmere',
  'elderfen',
  'salt-pit',
  'chalk-pit',
  'slate-pit',
  'glass-pit',
  'pine-mill',
  'reed-mill',
  'elm-mill',
  'fir-mill',
  'amber-mine',
  'iron-mine',
  'east-forge',
  'west-forge',
]);

function grounded(text: string, place?: string) {
  if (!place) return true;
  if (['here', 'nearest-seat', 'buy-seat', 'enemy-kiln', 'cluster', 'camp', 'middle'].includes(place))
    return true;
  if (place === 'dawn' && /keep|home|back|fall/.test(text)) return true;
  if (place === 'dusk' && /keep|dusk|her army|queen/.test(text)) return true;
  if (place === 'east' && /\beast\b/.test(text)) return true;
  const name = place.replace(/-/g, ' ');
  return text.toLowerCase().includes(name) || text.toLowerCase().includes(place);
}

function asFact(value: unknown): Fact | null {
  if (!value || typeof value !== 'object') return null;
  const fact = value as Fact;
  if (typeof fact.fact !== 'string') return null;
  return fact;
}

/** The letter council proposes a plan. This checks it and will not fill gaps. */
export async function readPlan(text: string, signal: AbortSignal): Promise<Reading> {
  const simple = readSimple(text);
  // A sure pattern reading already decides the meaning. The letter model cannot replace it,
  // so waiting on it only makes the preview slow.
  if (simple.sure || signal.aborted) return simple;
  try {
    const raw = await infer(
      {
        messages: [
          {
            role: 'system',
            content: `Turn the battle plan into JSON. Use only places and acts named in the words. If a part cannot be done, put a code in cannot. If a part is vague, put a code in unclear and do not invent a step. Codes: no-fog, no-feint, trade-first, public-cannot-bind, court-stands, no-local-truce, ban-while-i-hold, no-next-battle, which-mill, which-squad, which-seat, leftover, unknown. who: ${WHOS.join(', ')}. do: ${DOS.join(', ')}.`,
          },
          { role: 'user', content: text.slice(0, 400) },
        ],
        temperature: 0,
        max_tokens: 160,
        response_format: {
          type: 'json_object',
          schema: {
            type: 'object',
            additionalProperties: false,
            required: ['steps', 'rules', 'cannot', 'unclear'],
            properties: {
              steps: { type: 'array', maxItems: 4 },
              rules: { type: 'array', maxItems: 4 },
              cannot: { type: 'array', items: { type: 'string' }, maxItems: 2 },
              unclear: { type: 'array', items: { type: 'string' }, maxItems: 2 },
            },
          },
        },
        stream: false,
      },
      signal,
      'courier',
    );
    const proposed = checkProposal(raw, text);
    // An unsure proposal does not replace the pattern reading, even when that reading is also unsure.
    if (!proposed.sure) return simple;
    return proposed;
  } catch {
    return simple;
  }
}

/** Reject a proposal that names a place the words did not, or a place that is not real. */
export function checkProposal(raw: unknown, text: string): Reading {
  const body = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const steps: PlanStep[] = [];
  const unclear = new Set<string>(
    Array.isArray(body.unclear) ? body.unclear.filter((item) => typeof item === 'string') : [],
  );
  const cannot = Array.isArray(body.cannot)
    ? body.cannot.filter((item): item is string => typeof item === 'string')
    : [];
  const list = Array.isArray(body.steps) ? body.steps.slice(0, 8) : [];
  list.forEach((item, index) => {
    if (!item || typeof item !== 'object') {
      unclear.add('leftover');
      return;
    }
    const row = item as Partial<PlanStep>;
    if (!WHOS.includes(row.who as (typeof WHOS)[number]) || !DOS.includes(row.do as (typeof DOS)[number])) {
      unclear.add('leftover');
      return;
    }
    if (row.place && (!PLACES.has(row.place) || !grounded(text, row.place))) {
      unclear.add('which-seat');
      return;
    }
    const start = asFact(row.start);
    const until = asFact(row.until);
    if (!start || !until) {
      unclear.add('leftover');
      return;
    }
    steps.push({
      id: 'm' + (index + 1),
      who: row.who as Who,
      do: row.do as PlanStep['do'],
      place: row.place,
      kind: row.kind as Kind | undefined,
      count: typeof row.count === 'number' ? row.count : undefined,
      seconds: typeof row.seconds === 'number' ? row.seconds : undefined,
      every: typeof row.every === 'number' ? row.every : undefined,
      times: typeof row.times === 'number' ? row.times : undefined,
      charter: row.charter,
      ruler: row.ruler,
      start,
      until,
      after: row.after,
      ifFail: 'ask',
    });
  });
  const rules: PlanRule[] = [];
  if (Array.isArray(body.rules))
    for (const rule of body.rules.slice(0, 8))
      if (rule && typeof rule === 'object' && typeof (rule as PlanRule).rule === 'string')
        rules.push(rule as PlanRule);
  const reading: Reading = {
    steps,
    rules,
    cannot,
    unclear: [...unclear],
    sure: unclear.size === 0,
    lines: [],
  };
  reading.lines = preview({ sites: [] } as unknown as State, reading);
  return reading;
}
