export const VERSION = '2.1';

export const CAPTAINS = ['bran', 'nessa', 'tove'] as const;
export const KINDS = ['wardens', 'kilns', 'moths', 'lancers'] as const;
export const COURTS = ['redreach', 'highmere', 'elderfen', 'glasscourt', 'saltmere'] as const;
export const SPOTS = [
  'home',
  'her_keep',
  'our_mill',
  'north_crossing',
  'south_crossing',
  'our_hill',
  'her_hill',
  'nearest',
] as const;
export const PLACES = [...COURTS, ...SPOTS] as const;
export const STANCES = ['press', 'hold', 'fall_back', 'engage'] as const;
export const GIFTS = ['bread', 'gold', 'feast'] as const;
export const COURT_DEALS = [
  'promise_grain',
  'lie',
  'send_food',
  'answer',
  'take_aid',
  'build_tower',
] as const;
export const PLAIN_DEALS = ['buy_grain', 'store_food', 'repair_mill'] as const;
export const CROSSINGS = ['north_crossing', 'south_crossing'] as const;
export const TROOPS = [
  'everyone',
  ...CAPTAINS,
  ...KINDS,
  ...CAPTAINS.flatMap((captain) => KINDS.map((kind) => `${captain}_${kind}`)),
] as const;
export const SIMPLE_CONDS = ['now', 'done', 'never', 'next', 'my_word', 'home_attacked'] as const;
export const RULES = [
  'keep_safe',
  'never_near',
  'keep_gold',
  'keep_food',
  'dont_chase',
  'retreat_hurt',
] as const;

const alt = (items: readonly string[]) => items.map((word) => `"${word}"`).join(' | ');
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

const group = (items: readonly string[]) => `(?:${items.join('|')})`;
const CAP = group(CAPTAINS),
  KIND = group(KINDS),
  COURT = group(COURTS),
  PLACE = group([...COURTS, ...SPOTS]),
  NUM = '[1-9][0-9]{0,2}';
const TROOP = `(?:everyone|${CAP}(?:_${KIND})?|${KIND})`;
const COND = group([
  ...SIMPLE_CONDS,
  `time:${NUM}`,
  `gold:${NUM}`,
  `food:${NUM}`,
  'oaths:[1-5]',
  'her_oaths:[1-5]',
  `(?:we_hold|she_holds):${COURT}`,
  `(?:enemies_at|no_enemies_at):${PLACE}`,
  'season:(?:summer|winter)',
]);
const WHEN = ` start=${COND} until=${COND}`;
const DEAL = group([
  `give ${group(GIFTS)} ${COURT}`,
  `${group(COURT_DEALS)} ${COURT}`,
  group(PLAIN_DEALS),
  `(?:close|repair) ${group(CROSSINGS)}`,
]);
const STEP = group([
  `${TROOP} ${group(STANCES)} ${PLACE}${WHEN}`,
  `we ${DEAL}${WHEN}`,
  `(?:we|${CAP}) recruit ${KIND}${WHEN}`,
]);
const RULE = `always ${group([`keep_safe ${TROOP}`, `never_near ${PLACE}`, `keep_gold ${NUM}`, `keep_food ${NUM}`, 'dont_chase', 'retreat_hurt'])}`;
export const REGEX = `(?:ask [A-Za-z0-9 ,'?]{5,90}\\n|(?:(?:${STEP}|${RULE})\\n){1,5})end`;
const RE = new RegExp(`^${REGEX}$`);

type Captain = (typeof CAPTAINS)[number];
type Kind = (typeof KINDS)[number];
type Court = (typeof COURTS)[number];
export type Place = (typeof PLACES)[number];
export type Troop = 'everyone' | Captain | Kind | `${Captain}_${Kind}`;
export type Condition =
  | { fact: (typeof SIMPLE_CONDS)[number] }
  | { fact: 'time' | 'gold' | 'food' | 'oaths' | 'her_oaths'; n: number }
  | { fact: 'season'; season: 'summer' | 'winter' }
  | { fact: 'we_hold' | 'she_holds'; place: Court }
  | { fact: 'enemies_at' | 'no_enemies_at'; place: Place };
type Deal =
  | { deal: (typeof GIFTS)[number] | (typeof COURT_DEALS)[number]; court: Court }
  | { deal: (typeof PLAIN_DEALS)[number] }
  | { deal: 'close' | 'repair'; crossing: (typeof CROSSINGS)[number] };
export type Step = { start: Condition; until: Condition } & (
  | { kind: 'field'; troop: Troop; stance: (typeof STANCES)[number]; place: Place }
  | { kind: 'raise'; who: Captain | 'we'; troops: Kind }
  | ({ kind: 'realm' } & Deal)
);
export type Rule =
  | { rule: 'keep_safe'; troop: Troop }
  | { rule: 'never_near'; place: Place }
  | { rule: 'keep_gold' | 'keep_food'; n: number }
  | { rule: 'dont_chase' | 'retreat_hurt' };
type Plan = { ask?: string; steps: Step[]; rules: Rule[] };

const complete = (text: string) => text.trim() + (text.trim().endsWith('end') ? '' : '\nend');
export const valid = (text: string) => RE.test(complete(text));

function condition(text: string): Condition {
  const [fact, value] = text.split(':');
  if (!value) return { fact } as Condition;
  if (fact === 'season') return { fact, season: value } as Condition;
  if (/^\d+$/.test(value)) return { fact, n: Number(value) } as Condition;
  return { fact, place: value } as Condition;
}

export function parse(text: string): Plan {
  const body = complete(text);
  if (!RE.test(body)) throw Error('Not in plan language ' + VERSION + ': ' + JSON.stringify(text));
  const lines = body.split('\n').slice(0, -1);
  const steps: Step[] = [],
    rules: Rule[] = [];
  if (lines[0].startsWith('ask ')) return { ask: lines[0].slice(4), steps, rules };
  for (const line of lines) {
    const [action, from, to] = line.split(/ start=| until=/);
    const [who, verb, target, court] = action.split(' ');
    if (who === 'always') {
      const rule = verb;
      rules.push(
        (!target
          ? { rule }
          : rule === 'keep_safe'
            ? { rule, troop: target }
            : rule === 'never_near'
              ? { rule, place: target }
              : { rule, n: Number(target) }) as Rule,
      );
      continue;
    }
    const when = { start: condition(from), until: condition(to) };
    if (verb === 'recruit') steps.push({ kind: 'raise', who, troops: target, ...when } as Step);
    else if (who !== 'we')
      steps.push({ kind: 'field', troop: who, stance: verb, place: target, ...when } as Step);
    else {
      const deal =
        verb === 'give'
          ? { deal: target, court }
          : verb === 'close' || verb === 'repair'
            ? { deal: verb, crossing: target }
            : target
              ? { deal: verb, court: target }
              : { deal: verb };
      steps.push({ kind: 'realm', ...deal, ...when } as Step);
    }
  }
  return { steps, rules };
}

export const names = {
  redreach: 'Redreach',
  highmere: 'Highmere',
  elderfen: 'Elderfen',
  glasscourt: 'Glasscourt',
  saltmere: 'Saltmere',
  home: 'our keep',
  her_keep: "Veyra's keep",
  our_mill: 'our mill',
  north_crossing: 'the north crossing',
  south_crossing: 'the south crossing',
  our_hill: 'the hill on our side',
  her_hill: "the hill on Veyra's side",
  nearest: 'the nearest town that is not ours',
};
const rulers = {
  redreach: 'Oran of Redreach',
  elderfen: 'Ilyen of Elderfen',
  glasscourt: 'Sava of Glasscourt',
  saltmere: 'Marek of Saltmere',
  highmere: 'Taren of Highmere',
};
const cap = (word: string) => word[0].toUpperCase() + word.slice(1);
export function troopName(troop: Troop) {
  if (troop === 'everyone') return 'Everyone';
  const [first, kind] = troop.split('_');
  if (kind) return `${cap(first)}'s ${cap(kind)}`;
  if (troop === 'bran' || troop === 'nessa' || troop === 'tove')
    return `${cap(troop)} and ${troop === 'bran' ? 'his' : 'her'} company`;
  return `All the ${cap(troop)}`;
}

function timing(cond: Condition, until: boolean): string {
  switch (cond.fact) {
    case 'now':
    case 'done':
      return until ? '' : 'straight away';
    case 'next':
      return until ? '' : 'after the step above';
    case 'never':
      return until ? 'and keep doing it all war' : 'never';
    case 'my_word':
      return until ? 'until the player says otherwise' : 'when the player gives the word';
    case 'home_attacked':
      return `${until ? 'unless' : 'when'} our keep is attacked`;
    case 'time':
      return `${until ? 'for' : 'after waiting'} ${cond.n} seconds`;
    case 'gold':
    case 'food':
      return `${until ? 'until' : 'when'} we have ${cond.n} ${cond.fact}`;
    case 'oaths':
      return `${until ? 'until' : 'once'} ${cond.n} rulers have sworn to us`;
    case 'her_oaths':
      return `${until ? 'until' : 'if'} ${cond.n} rulers swear to Veyra`;
    case 'we_hold':
      return `${until ? 'until' : 'once'} ${names[cond.place]} swears to us`;
    case 'she_holds':
      return `${until ? 'until' : 'if'} ${names[cond.place]} swears to Veyra`;
    case 'enemies_at':
      return `${until ? 'until' : 'when'} enemies come near ${names[cond.place]}`;
    case 'no_enemies_at':
      return `${until ? 'until' : 'only if'} no enemies are near ${names[cond.place]}`;
    case 'season':
      return `${until ? 'until' : 'when'} ${cond.season} comes`;
  }
}

export function dealText(step: Deal): string {
  switch (step.deal) {
    case 'bread':
    case 'gold':
    case 'feast':
      return `give ${step.deal === 'feast' ? 'a feast' : step.deal} to ${rulers[step.court]}`;
    case 'promise_grain':
      return `promise grain to ${rulers[step.court]}`;
    case 'lie':
      return `tell ${rulers[step.court]} a lie about a secret pact (spends all our Word)`;
    case 'send_food':
      return `send 80 food to feed ${names[step.court]}`;
    case 'answer':
      return `answer the request from ${names[step.court]}`;
    case 'take_aid':
      return `accept the aid ${names[step.court]} offers`;
    case 'build_tower':
      return `build a watchtower at ${names[step.court]}`;
    case 'buy_grain':
      return 'buy grain with 25 gold';
    case 'store_food':
      return 'store food for winter';
    case 'repair_mill':
      return 'repair our mill';
    case 'close':
      return `close ${names[step.crossing]} to cut the road`;
    case 'repair':
      return `repair ${names[step.crossing]}`;
  }
}

function ruleText(rule: Rule): string {
  switch (rule.rule) {
    case 'keep_safe':
      return `do not lose ${troopName(rule.troop).replace(/^All the /, 'the ')}`;
    case 'never_near':
      return `never go near ${names[rule.place]}`;
    case 'keep_gold':
      return `never spend below ${rule.n} gold`;
    case 'keep_food':
      return `never let food fall below ${rule.n}`;
    case 'dont_chase':
      return "don't chase enemies";
    case 'retreat_hurt':
      return 'badly hurt squads fall back home';
  }
}

const stanceText = { press: 'press on to', hold: 'hold', fall_back: 'fall back to' };
const engageReading = {
  bran: (place: string) => `Bran, his own way: charge ${place}`,
  nessa: (place: string) => `Nessa, her own way: hold ${place}`,
  tove: (place: string) => `Tove, his own way: press on to ${place}`,
};
export function engageMeaning(troop: Troop, place: Place) {
  const captains =
    troop === 'everyone' || (KINDS as readonly string[]).includes(troop)
      ? CAPTAINS
      : ([troop.split('_')[0]] as (typeof CAPTAINS)[number][]);
  return captains.map((captain) => engageReading[captain](names[place])).join(' · ');
}
export function plain(text: string) {
  const { ask, steps, rules } = parse(text);
  if (ask) return 'Ask the player: ' + ask;
  const out = steps.map((step) => {
    const until = timing(step.until, true);
    const when = timing(step.start, false) + (until ? ', ' + until : '');
    if (step.kind === 'field')
      return step.stance === 'engage'
        ? `${engageMeaning(step.troop, step.place)}, ${when}`
        : `${troopName(step.troop)}: ${stanceText[step.stance]} ${names[step.place]}, ${when}`;
    if (step.kind === 'raise')
      return `${step.who === 'we' ? 'Any captain' : cap(step.who)}: recruit more ${cap(step.troops)}, ${when}`;
    return `We: ${dealText(step)}, ${when}`;
  });
  for (const rule of rules) out.push('All war long: ' + ruleText(rule));
  return out.join('\n');
}
