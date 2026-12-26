import { placeId } from '../../sim/valley';
import { COURTS } from '../../brain/plan2';
import { recordedVoice } from './voice';

export type RequestLine = { kind: 'order' | 'she'; words: string };
export type WorkerReply =
  | { type: 'progress'; progress: number }
  | { type: 'ready'; bytes: number; transfer: number }
  | { type: 'failed'; reason: string }
  | { type: 'answer'; text: string; stats: Record<string, number> };
export type Speaker =
  | 'Bran'
  | 'Nessa'
  | 'Tove'
  | 'Veyra'
  | 'Emperor Oran'
  | 'Queen Ilyen'
  | 'Empress Sava'
  | 'King Marek'
  | 'Empress Taren'
  | 'Chronicler'
  | (string & {});

export interface Provider {
  load(progress: (label: string, fraction?: number) => void): Promise<void>;
  read(line: RequestLine): Promise<{ text: string; trained: boolean }>;
  voice: {
    readonly name: string;
    readonly system?: boolean;
    speak(speaker: Speaker, line: string, done?: (result?: string) => void): void;
    stop(): void;
  };
}

const places: Record<string, string> = {
  'north ford': 'north_crossing',
  'north bridge': 'north_crossing',
  'south bridge': 'south_crossing',
  'south ford': 'south_crossing',
  'north crossing': 'north_crossing',
  'south crossing': 'south_crossing',
  'our mill': 'our_mill',
  'our keep': 'home',
  'dusk keep': 'home',
  dusk: 'home',
  dawn: 'her_keep',
  "veyra's keep": 'home',
  home: 'home',
  'her keep': 'her_keep',
  'dawn keep': 'her_keep',
};

// Accept the campaign names alongside the original command vocabulary in saved orders.
function campaignWords(words: string) {
  return words
    .toLowerCase()
    .replace(/[a-z]+/g, placeId)
    .replaceAll('’', "'")
    .replace(/\b(?:ardea|greywall)\b/g, 'dusk')
    .replace(/\bpharah\b/g, 'dawn');
}

export function watchClause(words: string) {
  const match = /,? (?:if|when) (.+)$/i.exec(words);
  if (!match) return;
  const condition = campaignWords(match[1]);
  const sight =
    /^(?:we (?:see|spot)|there are) (?:enemies|enemy troops|dawn's troops) (?:at|near) (?:the )?(.+)$/.exec(
      condition,
    );
  const oath = /^(\w+) (?:swears|pledges|is sworn) to (dusk|us|veyra|dawn)$/.exec(condition);
  const court = COURTS.find((name) => name === (oath?.[1] ?? sight?.[1]));
  const crossing = sight && /^(north|south) (bridge|ford|crossing)$/.exec(sight[1]);
  let token = '';
  if (sight && (court || crossing)) token = `enemies_at:${court ?? places[sight[1]]}`;
  else if (oath && court)
    token = `${['dusk', 'us', 'veyra'].includes(oath[2]) ? 'we_hold' : 'she_holds'}:${court}`;
  else if (
    /^(?:dusk(?: keep)? is (?:in danger|under attack|attacked)|(?:there is )?danger at dusk(?: keep)?)$/.test(
      condition,
    )
  )
    token = 'home_attacked';
  return { token, action: words.slice(0, match.index), suffix: match[0] };
}

export function written({ kind, words }: RequestLine): string {
  let line = campaignWords(words)
    .trim()
    .replace(/[.!]$/, '')
    .replace(/\s+/g, ' ')
    .replaceAll('’', "'");
  const place = (name: string) =>
    COURTS.find((court) => court === name) ??
    (Object.hasOwn(places, name) ? places[name] : undefined);
  if (kind === 'she') {
    const match =
      /^(?:she(?:'s| is)|dawn(?:'s| is)) (buying off|courting|attacking|taking|marching on|coming for) (.+)$/.exec(
        line,
      );
    if (!match) return '';
    const target = place(match[2]);
    const friends = ['buying off', 'courting'].includes(match[1]);
    if (target === 'home' && !friends) return 'she keep\nend';
    if (!COURTS.some((court) => court === target)) return '';
    return `she ${friends ? 'friends' : 'force'} ${target}\nend`;
  }
  const sequence = line.split(/,? then /);
  if (sequence.length > 1) {
    if (sequence.length > 5) return '';
    const steps = sequence.map((words) => written({ kind, words }));
    if (steps.some((step, index) => !step || (index > 0 && !step.includes('start=now')))) return '';
    return (
      steps
        .map((step, index) => (index ? step.replace('start=now', 'start=next') : step).slice(0, -3))
        .join('') + 'end'
    );
  }
  const watch = watchClause(line);
  if (watch) {
    if (!watch.token) return '';
    line = watch.action;
  }
  const gate = /,? (on|until) my word$/.exec(line);
  if (watch && gate) return '';
  if (gate) line = line.slice(0, gate.index);
  const when = `start=${watch?.token ?? (gate?.[1] === 'on' ? 'my_word' : 'now')} until=${gate?.[1] === 'until' ? 'my_word' : 'done'}\nend`;
  const tower = /^build a (?:watch)?tower at (\w+)$/.exec(line);
  if (tower && COURTS.some((court) => court === tower[1]))
    return `we build_tower ${tower[1]} ${when}`;
  line = line.replace(
    /^(?:(send|move) )?(bran|nessa|tove)(?:'s|,? (?:send |take |have )?(?:your|the)) (lancers|moths|wardens|kilns)\b/,
    (_, verb, name, kind) => `${verb ? verb + ' ' : ''}${name}_${kind}`,
  );
  const match =
    /^(?:(send|move) )?(?:the )?((?:bran|nessa|tove)(?:_(?:lancers|moths|wardens|kilns))?|everyone|lancers|moths|wardens|kilns),? (hold|defend|take|press|attack|to|fall back to|march to) (?:the )?(.+)$/.exec(
      line,
    );
  if (!match || !place(match[4])) return '';
  const stance = ['hold', 'defend'].includes(match[3])
    ? 'hold'
    : match[3] === 'fall back to'
      ? 'fall_back'
      : 'press';
  return `${match[2]} ${stance} ${place(match[4])} ${when}`;
}

export function localProvider(
  measurements: Record<string, unknown>,
  voice = recordedVoice(),
): Provider {
  let worker: Worker | undefined;
  let ready = false;
  let pending: ((text?: string) => void) | undefined;
  let resume: ((latest: boolean) => void) | undefined;
  let timer = 0;
  let status: Parameters<Provider['load']>[0];
  let loaded: () => void;

  function fallback(reason: string) {
    clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
    ready = false;
    measurements.fallback = reason;
    status('Preset phrases');
    pending?.();
    pending = undefined;
    resume?.(true);
    resume = undefined;
    loaded();
  }

  return {
    voice,
    load(progress) {
      const began = performance.now();
      status = progress;
      return new Promise<void>((resolve) => {
        loaded = resolve;
        const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
        measurements.memoryGiB = memory;
        if (!__READER_STAGED__ || !navigator.gpu || !memory || memory < 12 || !globalThis.caches)
          return fallback(
            'The trained reader needs local weights, WebGPU, browser storage and 12 GB of memory.',
          );
        status('Waking reader', 0);
        try {
          worker = new Worker(new URL('./reader.worker.ts', import.meta.url), { type: 'module' });
        } catch (error) {
          return fallback(String(error));
        }
        timer = window.setTimeout(() => fallback('Reader timed out'), 180_000);
        worker.onerror = (event) => fallback(event.message || 'Reader worker unavailable');
        worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
          switch (data.type) {
            case 'progress':
              status('Trained reader', data.progress);
              break;
            case 'ready':
              clearTimeout(timer);
              ready = true;
              Object.assign(measurements, {
                coldMs: Math.round(performance.now() - began),
                bytes: data.bytes,
                transfer: data.transfer,
              });
              status('Trained reader');
              resolve();
              break;
            case 'failed':
              fallback(data.reason);
              break;
            case 'answer':
              clearTimeout(timer);
              measurements.reuse = data.stats;
              pending?.(data.text);
              pending = undefined;
              resume?.(true);
              resume = undefined;
          }
        };
      });
    },
    async read(line) {
      if (pending) {
        const latest = new Promise<boolean>((resolve) => {
          resume?.(false);
          resume = resolve;
        });
        if (!(await latest)) throw Error('Replaced by a newer reading.');
      }
      if (!ready || !worker) return { text: written(line), trained: false };
      const text = await new Promise<string | undefined>((resolve) => {
        pending = resolve;
        timer = window.setTimeout(() => fallback('Reading timed out'), 35_000);
        worker!.postMessage(line);
      });
      return { text: text ?? written(line), trained: text !== undefined };
    },
  };
}
