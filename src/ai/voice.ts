import type { Speaker } from './speech-moments';

export type VoiceLine = {
  speaker: Speaker | 'narrator';
  text: string;
  modelMs?: number;
};

const local = {
  credentials: 'omit',
  redirect: 'error',
  referrerPolicy: 'no-referrer',
  cache: 'no-store',
} as const;

export function voiceClient(endpoint = 'http://127.0.0.1:5185') {
  const url = new URL(endpoint);
  if (
    url.protocol !== 'http:' ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== '/'
  )
    throw Error('Choose a local voice server without credentials.');

  // Which local voice model answered last: 'kokoro-82m', or the Mac's own voices when the server does not say.
  let engine = '';

  async function healthy(signal = AbortSignal.timeout(6000)) {
    try {
      const response = await fetch(`${url.origin}/health`, { ...local, signal });
      if (!response.ok) return false;
      const health = await response.json();
      engine = typeof health.engine === 'string' ? health.engine.slice(0, 40) : 'mac';
      return health.status === 'ok' && !!health.voices && typeof health.voices === 'object';
    } catch {
      return false;
    }
  }

  async function speak({ speaker, text }: VoiceLine, cancel?: AbortSignal) {
    const timeout = AbortSignal.timeout(6000);
    const signal = cancel ? AbortSignal.any([cancel, timeout]) : timeout;
    try {
      if (!(await healthy(signal)) || signal.aborted) return;
      const response = await fetch(`${url.origin}/speak`, {
        ...local,
        signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speaker, text }),
      });
      if (response.ok && response.headers.get('content-type')?.split(';')[0] === 'audio/wav')
        return await response.arrayBuffer();
    } catch {
      return;
    }
  }

  return { healthy, speak, engine: () => engine };
}

type Start = () => Promise<void>;
type Prepare = (line: VoiceLine, signal: AbortSignal) => Promise<Start | undefined>;
const captain = (line: VoiceLine) => ['bran', 'nessa', 'tove'].includes(line.speaker);

export class VoiceQueue {
  private pending: { line: VoiceLine; at: number }[] = [];
  private recent = new Map<string, number>();
  private active?: AbortController;

  constructor(
    private prepare: Prepare,
    private ready = true,
  ) {}

  enqueue(line: VoiceLine) {
    this.pending.push({ line, at: performance.now() });
    if (this.ready && !this.active) void this.drain();
  }

  unlock() {
    this.ready = true;
    if (!this.active) void this.drain();
  }

  clear() {
    this.pending.length = 0;
    this.active?.abort();
  }

  private async drain() {
    while (this.pending.length) {
      const priority = this.pending.findIndex(({ line }) => !captain(line));
      const [{ line, at }] = this.pending.splice(Math.max(priority, 0), 1);
      const key = `${line.speaker}:${line.text}`;
      const now = performance.now();
      for (const [reply, until] of this.recent) if (now >= until) this.recent.delete(reply);
      if (now - at > 8000 || this.recent.has(key)) continue;
      this.active = new AbortController();
      const { signal } = this.active;
      try {
        const start = await this.prepare(line, signal);
        if (!start || signal.aborted || performance.now() - at > 8000) continue;
        const ended = start();
        if (captain(line)) this.recent.set(key, performance.now() + 20_000);
        await ended;
      } catch {
        continue;
      } finally {
        this.active = undefined;
      }
    }
  }
}
