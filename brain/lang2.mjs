// The plan language for the next war, version 2.0. Frozen on 15 December 2026.
// One source for the grammar (GBNF for forced decoding), the regex used to check answers,
// the parser the game uses, and the plain-English meaning the practice writer paraphrases.
// Change it only by bumping VERSION; practice sets and exams record the version they used.
export const VERSION = '2.0';

export const CAPTAINS = ['bran', 'nessa', 'tove'];
export const KINDS = ['wardens', 'kilns', 'moths', 'lancers'];
export const COURTS = ['redreach', 'highmere', 'elderfen', 'glasscourt', 'saltmere'];
export const SPOTS = ['home', 'her_keep', 'our_mill', 'north_crossing', 'south_crossing', 'our_hill', 'her_hill', 'nearest'];
export const PLACES = [...COURTS, ...SPOTS];
export const STANCES = ['press', 'hold', 'fall_back'];
export const GIFTS = ['bread', 'gold', 'feast'];
export const COURT_DEALS = ['promise_grain', 'lie', 'send_food', 'answer', 'take_aid', 'build_tower'];
export const PLAIN_DEALS = ['buy_grain', 'store_food', 'repair_mill'];
export const CROSSINGS = ['north_crossing', 'south_crossing'];
export const TROOPS = ['everyone', ...CAPTAINS, ...KINDS, ...CAPTAINS.flatMap((c) => KINDS.map((k) => `${c}_${k}`))];
export const SIMPLE_CONDS = ['now', 'done', 'never', 'next', 'my_word', 'home_attacked'];
export const RULES = ['keep_safe', 'never_near', 'keep_gold', 'keep_food', 'dont_chase', 'retreat_hurt'];

const alt = (a) => a.map((w) => `"${w}"`).join(' | ');
export const GBNF = `root ::= (ask | body) "end"
ask ::= "ask " [A-Za-z0-9 ,'?]{5,90} "\\n"
body ::= line line? line? line? line?
line ::= (field | realm | raise | rule) "\\n"
field ::= troop " " stance " " place " start=" cond " until=" cond
realm ::= "we " deal " start=" cond " until=" cond
raise ::= ("we" | captain) " recruit " kind " start=" cond " until=" cond
troop ::= "everyone" | captain | kind | captain "_" kind
captain ::= ${alt(CAPTAINS)}
kind ::= ${alt(KINDS)}
stance ::= ${alt(STANCES)}
place ::= court | ${alt(SPOTS)}
court ::= ${alt(COURTS)}
crossing ::= ${alt(CROSSINGS)}
deal ::= "give " (${alt(GIFTS)}) " " court | (${alt(COURT_DEALS)}) " " court | ${alt(PLAIN_DEALS)} | ("close" | "repair") " " crossing
cond ::= ${alt(SIMPLE_CONDS)} | "time:" num | "gold:" num | "food:" num | "oaths:" [1-5] | "her_oaths:" [1-5] | ("we_hold:" | "she_holds:") court | ("enemies_at:" | "no_enemies_at:") place | "season:" ("summer" | "winter")
num ::= [1-9] [0-9]? [0-9]?
rule ::= "always " ("keep_safe " troop | "never_near " place | "keep_gold " num | "keep_food " num | "dont_chase" | "retreat_hurt")
`;

// The same language as one regex. Python's `regex` module accepts it unchanged (used for forced decoding there).
const g = (a) => `(?:${a.join('|')})`;
const CAP = g(CAPTAINS), KIND = g(KINDS), COURT = g(COURTS), PLACE = g([...COURTS, ...SPOTS]), NUM = '[1-9][0-9]{0,2}';
const TROOP = `(?:everyone|${CAP}(?:_${KIND})?|${KIND})`;
const COND = g([...SIMPLE_CONDS, `time:${NUM}`, `gold:${NUM}`, `food:${NUM}`, 'oaths:[1-5]', 'her_oaths:[1-5]', `(?:we_hold|she_holds):${COURT}`, `(?:enemies_at|no_enemies_at):${PLACE}`, 'season:(?:summer|winter)']);
const WHEN = ` start=${COND} until=${COND}`;
const DEAL = g([`give ${g(GIFTS)} ${COURT}`, `${g(COURT_DEALS)} ${COURT}`, g(PLAIN_DEALS), `(?:close|repair) ${g(CROSSINGS)}`]);
const STEP = g([`${TROOP} ${g(STANCES)} ${PLACE}${WHEN}`, `we ${DEAL}${WHEN}`, `(?:we|${CAP}) recruit ${KIND}${WHEN}`]);
const RULE = `always ${g([`keep_safe ${TROOP}`, `never_near ${PLACE}`, `keep_gold ${NUM}`, `keep_food ${NUM}`, 'dont_chase', 'retreat_hurt'])}`;
export const REGEX = `(?:ask [A-Za-z0-9 ,'?]{5,90}\\n|(?:(?:${STEP}|${RULE})\\n){1,5})end`;
const RE = new RegExp(`^${REGEX}$`);
export const valid = (text) => RE.test(text.trim() + (text.trim().endsWith('end') ? '' : '\nend'));

// Text to structure. Throws on anything outside the language.
const condOf = (c) => {
  const [k, v] = c.split(':');
  if (v === undefined) return { fact: k };
  if (['time', 'gold', 'food', 'oaths', 'her_oaths'].includes(k)) return { fact: k, n: +v };
  return k === 'season' ? { fact: k, season: v } : { fact: k, place: v };
};
export function parse(text) {
  const t = text.trim().endsWith('end') ? text.trim() : text.trim() + '\nend';
  if (!RE.test(t)) throw Error('Not in plan language ' + VERSION + ': ' + JSON.stringify(text));
  const lines = t.split('\n').slice(0, -1);
  if (lines[0].startsWith('ask ')) return { ask: lines[0].slice(4), steps: [], rules: [] };
  const steps = [], rules = [];
  for (const l of lines) {
    if (l.startsWith('always ')) {
      const [, rule, arg] = l.split(' ');
      rules.push(arg === undefined ? { rule } : /^\d+$/.test(arg) ? { rule, n: +arg } : rule === 'keep_safe' ? { rule, troop: arg } : { rule, place: arg });
      continue;
    }
    const m = l.match(/^(.+) start=(\S+) until=(\S+)$/), body = m[1].split(' '), start = condOf(m[2]), until = condOf(m[3]);
    if (body[1] === 'recruit') steps.push({ kind: 'raise', who: body[0], troops: body[2], start, until });
    else if (body[0] === 'we') {
      const [verb, a, b] = body.slice(1);
      if (verb === 'give') steps.push({ kind: 'realm', deal: a, court: b, start, until });
      else if (verb === 'close' || verb === 'repair') steps.push({ kind: 'realm', deal: verb, crossing: a, start, until });
      else steps.push({ kind: 'realm', deal: verb, ...(a ? { court: a } : {}), start, until });
    } else steps.push({ kind: 'field', troop: body[0], stance: body[1], place: body[2], start, until });
  }
  return { steps, rules };
}

// Structure to plain English, for the practice writer. Kept literal on purpose; the open model rewrites it.
const NAME = { redreach: 'Redreach', highmere: 'Highmere', elderfen: 'Elderfen', glasscourt: 'Glasscourt', saltmere: 'Saltmere', home: 'our keep', her_keep: "Veyra's keep", our_mill: 'our mill', north_crossing: 'the north crossing', south_crossing: 'the south crossing', our_hill: 'the hill on our side', her_hill: "the hill on Veyra's side", nearest: 'the nearest town that is not ours' };
const RULER = { redreach: 'Oran of Redreach', elderfen: 'Ilyen of Elderfen', glasscourt: 'Sava of Glasscourt', saltmere: 'Marek of Saltmere', highmere: 'Taren of Highmere' };
const cap = (w) => w[0].toUpperCase() + w.slice(1);
export const troopName = (t) => t === 'everyone' ? 'Everyone' : t.includes('_') ? `${cap(t.split('_')[0])}'s ${cap(t.split('_')[1])}` : CAPTAINS.includes(t) ? `${cap(t)} and his company`.replace('Nessa and his', 'Nessa and her').replace('Tove and his', 'Tove and her') : `All the ${cap(t)}`;
const startText = (c) => ({ now: 'straight away', next: 'after the step above', my_word: 'when the player gives the word', home_attacked: 'when our keep is attacked', never: 'never', done: 'straight away' })[c.fact] ?? ({ time: `after waiting ${c.n} seconds`, gold: `when we have ${c.n} gold`, food: `when we have ${c.n} food`, oaths: `once ${c.n} rulers have sworn to us`, her_oaths: `if ${c.n} rulers swear to Veyra`, we_hold: `once ${NAME[c.place]} swears to us`, she_holds: `if ${NAME[c.place]} swears to Veyra`, enemies_at: `when enemies come near ${NAME[c.place]}`, no_enemies_at: `only if no enemies are near ${NAME[c.place]}`, season: `when ${c.season} comes` })[c.fact];
const untilText = (c) => ({ done: '', never: 'and keep doing it all war', my_word: 'until the player says otherwise', home_attacked: 'unless our keep is attacked', next: '', now: '' })[c.fact] ?? ({ time: `for ${c.n} seconds`, gold: `until we have ${c.n} gold`, food: `until we have ${c.n} food`, oaths: `until ${c.n} rulers have sworn to us`, her_oaths: `until ${c.n} rulers swear to Veyra`, we_hold: `until ${NAME[c.place]} swears to us`, she_holds: `until ${NAME[c.place]} swears to Veyra`, enemies_at: `until enemies come near ${NAME[c.place]}`, no_enemies_at: `until no enemies are near ${NAME[c.place]}`, season: `until ${c.season} comes` })[c.fact];
const dealText = (s) => ({ give: '', promise_grain: `promise grain to ${RULER[s.court]}`, lie: `tell ${RULER[s.court]} a lie about a secret pact (spends all our Word)`, send_food: `send 80 food to feed ${NAME[s.court]}`, answer: `answer the request from ${NAME[s.court]}`, take_aid: `accept the aid ${NAME[s.court]} offers`, build_tower: `build a watchtower at ${NAME[s.court]}`, buy_grain: 'buy grain with 25 gold', store_food: 'store food for winter', repair_mill: 'repair our mill', close: `close ${NAME[s.crossing]} to cut the road`, repair: `repair ${NAME[s.crossing]}` })[s.deal] || `give ${{ bread: 'bread', gold: 'gold', feast: 'a feast' }[s.deal]} to ${RULER[s.court]}`;
const STANCE = { press: 'press on to', hold: 'hold', fall_back: 'fall back to' };
export function plain(text) {
  const { ask, steps, rules } = parse(text);
  if (ask) return 'Ask the player: ' + ask;
  const out = steps.map((s) => {
    const u = untilText(s.until), when = startText(s.start) + (u ? ', ' + u : '');
    if (s.kind === 'field') return `${troopName(s.troop)}: ${STANCE[s.stance]} ${NAME[s.place]}, ${when}`;
    if (s.kind === 'raise') return `${s.who === 'we' ? 'Any captain' : cap(s.who)}: recruit more ${cap(s.troops)}, ${when}`;
    return `We: ${dealText(s)}, ${when}`;
  });
  for (const r of rules) out.push('All war long: ' + ({ keep_safe: () => `do not lose ${troopName(r.troop).replace(/^All the /, 'the ')}`, never_near: () => `never go near ${NAME[r.place]}`, keep_gold: () => `never spend below ${r.n} gold`, keep_food: () => `never let food fall below ${r.n}`, dont_chase: () => "don't chase enemies", retreat_hurt: () => 'badly hurt squads fall back home' })[r.rule]());
  return out.join('\n');
}

// Every word a plan can use, so practice sets can prove they cover all of it.
export function words(text) {
  const { ask, steps, rules } = parse(text);
  if (ask) return ['ask'];
  const w = [];
  for (const s of steps) {
    w.push('kind:' + s.kind, 'start:' + s.start.fact, 'until:' + s.until.fact);
    if (s.kind === 'field') w.push('troop:' + s.troop, 'troop-shape:' + (s.troop.includes('_') ? 'captain_kind' : CAPTAINS.includes(s.troop) ? 'captain' : s.troop === 'everyone' ? 'everyone' : 'kind'), 'stance:' + s.stance, 'place:' + s.place);
    if (s.kind === 'raise') w.push('raise-by:' + (s.who === 'we' ? 'we' : 'captain'), 'recruit:' + s.troops);
    if (s.kind === 'realm') w.push('deal:' + s.deal, ...(s.court ? ['deal-court:' + s.court] : []), ...(s.crossing ? ['crossing:' + s.crossing] : []));
    for (const c of [s.start, s.until]) if (c.place) w.push('cond-place:' + c.place);
  }
  for (const r of rules) w.push('rule:' + r.rule);
  w.push('lines:' + (steps.length + rules.length));
  return w;
}
