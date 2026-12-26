import {
  CAPTAINS,
  COURTS,
  COURT_DEALS,
  CROSSINGS,
  GBNF,
  GIFTS,
  KINDS,
  parse,
  PLAIN_DEALS,
  SPOTS,
  STANCES,
} from '../brain/plan2';

const instruction = `Translate the player's orders into plan language 2.0. Output only 1-5 lines then end. If unclear, unsupported or off-map, output ask <question> then end. Do not invent orders.
Each action ends in start=CONDITION until=CONDITION. Default start=now until=done; next waits for the preceding step. Use never to repeat all war.
Field: WHO ${STANCES.join('|')} PLACE. WHO: everyone, ${CAPTAINS.join('|')}, ${KINDS.join('|')} or captain_kind.
PLACE: COURT (${COURTS.join('|')}) or ${SPOTS.join('|')}. Her means Veyra.
Recruit: we or a captain, then recruit KIND.
Realm: we give ${GIFTS.join('|')} COURT; we ${COURT_DEALS.join('|')} COURT; we ${PLAIN_DEALS.join('|')}; we close|repair ${CROSSINGS.join('|')}.
Other conditions: my_word, home_attacked, time:N (seconds), gold:N, food:N, oaths:N, her_oaths:N, we_hold:COURT, she_holds:COURT, enemies_at:PLACE, no_enemies_at:PLACE, season:summer|winter.
Rules have no timing: always keep_safe WHO, always never_near PLACE, always keep_gold N, always keep_food N, always dont_chase, always retreat_hurt.`;

const options = { redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer' } as const;

export function planReader(endpoint = 'http://127.0.0.1:5183/v1/chat/completions') {
  const url = new URL(endpoint);
  if (
    url.protocol !== 'http:' ||
    !['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw Error('Choose a local plan reader without credentials.');
  return {
    async healthy() {
      try {
        const response = await fetch(`${url.origin}/health`, {
          ...options,
          signal: AbortSignal.timeout(2000),
        });
        return response.ok;
      } catch {
        return false;
      }
    },
    async read(message: string, signal?: AbortSignal): Promise<string> {
      if (!message.trim()) throw Error('Write an order first.');
      const timeout = AbortSignal.timeout(30000);
      const response = await fetch(url.href, {
        ...options,
        method: 'POST',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: instruction },
            { role: 'user', content: message },
          ],
          grammar: GBNF,
          temperature: 0,
          max_tokens: 512,
        }),
      });
      if (!response.ok) throw Error(`Local plan reader returned ${response.status}.`);
      const text = (await response.json()).choices?.[0]?.message?.content;
      if (typeof text !== 'string') throw Error('The local reader returned no plan.');
      parse(text);
      return text.trim();
    },
  };
}
