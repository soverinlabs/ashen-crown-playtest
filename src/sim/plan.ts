import { recollection } from './royal-memory';
import { distance, STATS } from './data';
import { emit } from './state';
import type { ActivePlan, Command, Kind, Order, Pos, Side, State, Unit } from './types';

export type Who =
  | 'everyone'
  | 'commander'
  | 'except-commander'
  | 'wardens'
  | 'kilns'
  | 'moths'
  | 'one-warden'
  | 'one-kiln'
  | 'one-moth'
  | 'fighters'
  | 'garrison';
export type Cmp = '>=' | '<';
export type Fact =
  | { fact: 'now' }
  | { fact: 'done' }
  | { fact: 'never' }
  | { fact: 'holds'; side: 'player' | 'enemy' | 'neutral'; place: string }
  | { fact: 'capitals'; side: 'player' | 'enemy'; cmp: Cmp; n: number }
  | { fact: 'time'; seconds: number }
  | { fact: 'gold'; side: 'player' | 'enemy'; cmp: Cmp; n: number }
  | { fact: 'timber'; side: 'player' | 'enemy'; cmp: Cmp; n: number }
  | { fact: 'stone'; side: 'player' | 'enemy'; cmp: Cmp; n: number }
  | { fact: 'health'; who: Who; cmp: Cmp; fraction: number }
  | { fact: 'enemies-near'; place: string; within: number; cmp: Cmp; n: number }
  | { fact: 'treaty'; active: boolean; edge?: boolean }
  | { fact: 'squads'; kind: Kind; cmp: Cmp; n: number }
  | { fact: 'clock' }
  | { fact: 'clock-held'; seconds: number }
  | { fact: 'cache' }
  | { fact: 'cluster'; n: number; within: number }
  | { fact: 'spread' }
  | { fact: 'wounded-home' }
  | { fact: 'afford'; side: 'player' | 'enemy' }
  | { fact: 'army-left' }
  | { fact: 'camp-lost' };
export type PlanStep = {
  id: string;
  who: Who;
  do:
    | 'move'
    | 'attack'
    | 'hold'
    | 'capture'
    | 'recruit'
    | 'charter'
    | 'camp'
    | 'rally'
    | 'alert'
    | 'promise'
    | 'pay'
    | 'truce'
    | 'break-truce'
    | 'ask'
    | 'sync-moth';
  place?: string;
  kind?: Kind;
  /** Recruit-until, pay amount, or promise seconds lives in `seconds` / `count`. */
  count?: number;
  seconds?: number;
  every?: number;
  times?: number;
  charter?: 'market' | 'foundry' | 'if-stone-short';
  ruler?: string;
  start: Fact;
  until: Fact;
  after?: string;
  ifFail: 'ask' | 'home' | 'skip';
};
export type PlanRule =
  | { rule: 'keep-safe'; who: Who }
  | { rule: 'never-near'; place: string; within: number }
  | { rule: 'keep-back'; gold: number; timber: number; stone: number }
  | { rule: 'dont-chase'; who: Who }
  | { rule: 'retreat-hurt'; fraction: number }
  | { rule: 'focus'; kind: Kind }
  | { rule: 'no-seats' }
  | { rule: 'leave-district'; place: string }
  | { rule: 'no-market' }
  | { rule: 'jobs' };
export type Reading = {
  steps: PlanStep[];
  rules: PlanRule[];
  cannot: string[];
  unclear: string[];
  sure: boolean;
  lines: string[];
};
export type Issue = (s: State, side: Side, c: Command, record?: boolean) => string | null;

const NAMES: Record<Kind, string> = {
  warden: 'Stonebinders',
  kiln: 'Kiln crews',
  moth: 'Lantern moths',
  commander: 'the commander',
};
const WHO: Record<Who, string> = {
  everyone: 'Everyone',
  commander: 'The commander',
  'except-commander': 'Everyone but the commander',
  wardens: 'Stonebinders',
  kilns: 'Kiln crews',
  moths: 'Lantern moths',
  'one-warden': 'One Stonebinder squad',
  'one-kiln': 'One kiln crew',
  'one-moth': 'One lantern moth',
  fighters: 'Everyone not holding a capital',
  garrison: 'The squads on the capitals',
};

export function blankPlan(text: string, steps: PlanStep[], rules: PlanRule[]): ActivePlan {
  return {
    text,
    steps,
    rules,
    cancelled: [],
    done: [],
    handed: [],
    warned: [],
    asked: [],
    seen: [],
    garrison: [],
    anchor: {},
    waited: {},
    sawTreaty: false,
    sawKeep: false,
    alerted: [],
    question: null,
    held: [],
  };
}

export function placeName(s: State, place: string) {
  if (place === 'here') return 'where they are';
  if (place === 'east') return 'the east';
  if (place === 'west') return 'the west';
  if (place === 'north') return 'the north';
  if (place === 'south') return 'the south';
  if (place === 'middle') return 'the middle';
  if (place === 'nearest-seat') return 'the nearest free capital';
  if (place === 'buy-seat') return 'the capital she would buy';
  if (place === 'enemy-kiln') return 'her kiln crews';
  if (place === 'cluster') return 'the bunched squads';
  if (place === 'army') return 'our army';
  if (place === 'camp') return 'the camp';
  if (place === 'dawn') return 'Dawn Keep';
  if (place === 'dusk') return 'Dusk Keep';
  const known: Record<string, string> = {
    'east-mine': 'East Mine',
    'west-mine': 'West Mine',
    'amber-mine': 'Amber mine',
    'iron-mine': 'Iron mine',
    'east-forge': 'East Forge',
    'west-forge': 'West Forge',
    glasscourt: 'Glasscourt',
    saltmere: 'Saltmere',
    redreach: 'Redreach',
    highmere: 'Highmere',
    elderfen: 'Elderfen',
    'salt-pit': 'Salt pit',
    'chalk-pit': 'Chalk pit',
    'slate-pit': 'Slate pit',
    'glass-pit': 'Glass pit',
    'pine-mill': 'Pine mill',
    'reed-mill': 'Reed mill',
    'elm-mill': 'Elm mill',
    'fir-mill': 'Fir mill',
  };
  return s.sites.find((t) => t.id === place)?.name ?? known[place] ?? place;
}

function factLine(s: State, fact: Fact): string {
  switch (fact.fact) {
    case 'now':
      return 'now';
    case 'done':
      return 'it is done';
    case 'never':
      return 'the battle ends';
    case 'holds':
      return `${fact.side === 'player' ? 'you hold' : fact.side === 'enemy' ? 'she holds' : 'nobody holds'} ${placeName(s, fact.place)}`;
    case 'capitals':
      return `${fact.side === 'player' ? 'you' : 'she'} ${fact.cmp === '>=' ? 'hold at least' : 'hold fewer than'} ${fact.n} capitals`;
    case 'time':
      return `${fact.seconds} seconds have passed`;
    case 'gold':
    case 'timber':
    case 'stone':
      return `${fact.side === 'player' ? 'you have' : 'she has'} ${fact.cmp === '>=' ? 'at least' : 'under'} ${fact.n} ${fact.fact}`;
    case 'health':
      return `${WHO[fact.who]} ${fact.cmp === '<' ? 'drop under' : 'are at least'} ${Math.round(fact.fraction * 100)}% health`;
    case 'enemies-near':
      return `${fact.cmp === '<' ? 'fewer than' : 'at least'} ${fact.n} of her squads are within ${fact.within} of ${placeName(s, fact.place)}`;
    case 'treaty':
      return fact.edge
        ? 'the peace ends'
        : fact.active
          ? 'a treaty is in force'
          : 'no treaty is in force';
    case 'squads':
      return `you have ${fact.cmp === '>=' ? 'at least' : 'fewer than'} ${fact.n} ${NAMES[fact.kind]}`;
    case 'clock':
      return 'the 45 second clock is running';
    case 'clock-held':
      return `the clock has run ${fact.seconds} seconds`;
    case 'cache':
      return 'you have claimed the supply cache';
    case 'cluster':
      return `at least ${fact.n} of her squads are bunched`;
    case 'spread':
      return 'her squads are no longer bunched';
    case 'wounded-home':
      return 'her wounded squads have gone home';
    case 'afford':
      return `${fact.side === 'enemy' ? 'she' : 'you'} can pay for a capital`;
    case 'army-left':
      return 'her army has left her keep';
    case 'camp-lost':
      return 'the camp is lost';
    default:
      return 'that happens';
  }
}

const CANNOT: Record<string, string> = {
  'no-fog': 'There is nothing to scout. The map already shows every squad and every place.',
  'no-feint': "I can't make her see an army that isn't there. The map shows every squad.",
  'trade-first': "A trade sends the first living company of that type. I can't pick the wounded one and keep the healthy one.",
  'public-cannot-bind': "A letter to all six rulers can't bind anyone. Only a private letter can.",
  'court-stands': "Redreach's companies don't take orders on the field. They move only if he joins you.",
  'no-local-truce': "I can't stop the fighting in one place and keep it going everywhere else.",
  'ban-while-i-hold': 'A ban on her training can depend on land she holds, not on land you hold.',
  'no-next-battle': "I can't keep a plan for the next battle. I only have this one.",
};
const UNCLEAR: Record<string, string> = {
  'which-mill': 'Which mill? Say its name.',
  'which-squad': 'Which squad? Select it first, or name the company.',
  'which-seat': 'Which capital? Say its name.',
  leftover: "I can't tell what to do with part of that.",
  unknown: "I don't know how to follow that.",
};

/** A sure refusal can still be handed to the captains. An unclear sentence cannot. */
export function canGive(reading: Pick<Reading, 'steps' | 'rules' | 'cannot' | 'unclear' | 'sure'>) {
  if (reading.steps.length + reading.rules.length > 0) return true;
  return reading.sure && reading.unclear.length === 0 && reading.cannot.length > 0;
}

export function preview(s: State, reading: Pick<Reading, 'steps' | 'rules' | 'cannot' | 'unclear'>): string[] {
  const lines: string[] = [];
  for (const rule of reading.rules) {
    if (rule.rule === 'keep-safe')
      lines.push(`${WHO[rule.who]} stays safe. The commander goes home and does not chase.`);
    else if (rule.rule === 'dont-chase')
      lines.push(`${WHO[rule.who]} will shoot, but will not chase anyone who runs.`);
    else if (rule.rule === 'retreat-hurt')
      lines.push(
        `Any squad under ${Math.round(rule.fraction * 100)}% health walks home to Dawn Keep.`,
      );
    else if (rule.rule === 'keep-back')
      lines.push(
        `Keep ${rule.gold} gold and ${rule.timber} timber back. Spend only what is left on troops.`,
      );
    else if (rule.rule === 'focus')
      lines.push(`Shoot ${NAMES[rule.kind]} before any other target.`);
    else if (rule.rule === 'no-seats')
      lines.push('Stay off the capitals so the 45 second clock does not start.');
    else if (rule.rule === 'leave-district')
      lines.push(
        `Take ${placeName(s, rule.place)}, and do not take the mills and pits around it.`,
      );
    else if (rule.rule === 'never-near')
      lines.push(`Stay at least ${rule.within} away from ${placeName(s, rule.place)}.`);
    else if (rule.rule === 'no-market') lines.push('Do not open a market.');
    else if (rule.rule === 'jobs')
      lines.push(
        'Moths take capitals. Kiln crews sit on Dawn Keep. Stonebinders raise camps. Those jobs stay separate.',
      );
  }
  for (const step of reading.steps) {
    const who = WHO[step.who];
    const where = step.place ? placeName(s, step.place) : '';
    const wait = step.start.fact === 'now' ? '' : ` When ${factLine(s, step.start)},`;
    const till = step.until.fact === 'done' || step.until.fact === 'never' ? '' : ` until ${factLine(s, step.until)}`;
    let line = '';
    if (step.do === 'hold' && step.who === 'garrison')
      line = `The squads on the capitals stay there and shoot, and do not chase${till}.`;
    else if (step.do === 'hold')
      line = `${who} holds ${where}, shoots anyone in range, and does not chase${till}.`;
    else if (step.do === 'move') line = `${who} marches to ${where} and does not fight on the way${till}.`;
    else if (step.do === 'attack') line = `${who} attacks ${where}${till}.`;
    else if (step.do === 'capture') line = `${who} takes ${where}${till}.`;
    else if (step.do === 'recruit')
      line = `${step.count ? `Train ${NAMES[step.kind!]} until you have ${step.count}.` : `Train ${NAMES[step.kind!]}.`}`;
    else if (step.do === 'charter')
      line =
        step.charter === 'if-stone-short'
          ? 'On each capital you hold, open a foundry if stone is short. Otherwise open a market.'
          : `Open a ${step.charter} on ${where}.`;
    else if (step.do === 'camp')
      line = 'Raise a camp where the Stonebinders are fighting, then walk that squad clear.';
    else if (step.do === 'rally') line = `New squads go to ${where}.`;
    else if (step.do === 'alert') line = `Tell you when ${factLine(s, step.start)}.`;
    else if (step.do === 'promise')
      line = `Promise to leave ${where} unclaimed for ${step.seconds} seconds.`;
    else if (step.do === 'pay')
      line = `Pay her ${step.count} gold every ${step.every} seconds, ${step.times} times, while you hold ${where}.`;
    else if (step.do === 'truce') line = 'Make a short peace with Veyra.';
    else if (step.do === 'break-truce')
      line = 'When her army leaves Dusk Keep, attack. That attack breaks the peace.';
    else if (step.do === 'ask')
      line = `Ask the ruler of ${where} what he saw you do.`;
    else if (step.do === 'sync-moth')
      line =
        'Start a moth, and take the third capital when that moth is about to arrive, so it shows up as the clock starts.';
    if (step.after) line = 'Then: ' + line.charAt(0).toLowerCase() + line.slice(1);
    else if (wait) line = wait.trim() + ' ' + line.charAt(0).toLowerCase() + line.slice(1);
    if (line) lines.push(line.replace(/\s+/g, ' ').trim());
  }
  for (const code of reading.cannot) lines.push(CANNOT[code] ?? code);
  for (const code of reading.unclear) lines.push(UNCLEAR[code] ?? code);
  return lines;
}

export function meaning(reading: Pick<Reading, 'steps' | 'rules' | 'cannot' | 'unclear'>) {
  let n = 0;
  const ids = new Map(reading.steps.map((step) => [step.id, 's' + ++n]));
  const steps = reading.steps.map((step) => ({
    ...step,
    id: ids.get(step.id),
    after: step.after ? ids.get(step.after) : undefined,
  }));
  const sort = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(sort);
    if (value && typeof value === 'object')
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>)
          .filter(([, item]) => item !== undefined)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, item]) => [key, sort(item)]),
      );
    return value;
  };
  return JSON.stringify(
    sort({
      cannot: [...reading.cannot].sort(),
      rules: [...reading.rules].map((rule) => sort(rule)).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
      steps,
      unclear: [...reading.unclear].sort(),
    }),
  );
}

const kindOf = (who: Who): Kind | undefined =>
  who === 'commander'
    ? 'commander'
    : who === 'wardens' || who === 'one-warden'
      ? 'warden'
      : who === 'kilns' || who === 'one-kiln'
        ? 'kiln'
        : who === 'moths' || who === 'one-moth'
          ? 'moth'
          : undefined;

function living(s: State, side: Side) {
  return s.units.filter((u) => u.side === side && u.hp > 0);
}
function handed(s: State, id: string) {
  return !!s.plan?.handed.includes(id);
}
export function pick(s: State, who: Who, includeHanded = false): Unit[] {
  let units = living(s, 'player').filter((u) => includeHanded || !handed(s, u.id));
  const kind = kindOf(who);
  if (kind) units = units.filter((u) => u.kind === kind);
  if (who === 'except-commander' || who === 'fighters')
    units = units.filter((u) => u.kind !== 'commander');
  if (who === 'fighters') units = units.filter((u) => !s.plan?.garrison.includes(u.id));
  if (who === 'garrison') units = units.filter((u) => s.plan?.garrison.includes(u.id));
  if (who === 'one-warden' || who === 'one-kiln' || who === 'one-moth') units = units.slice(0, 1);
  return units;
}

function treatyOn(s: State) {
  return (
    s.pact != null ||
    s.agreements.some((a) =>
      a.terms.some((t) => t.op === 'peace' || t.op === 'protect'),
    )
  );
}
function nearCount(s: State, place: string, within: number, side: Side) {
  const at = resolvePlace(s, place);
  if (!at) return 0;
  return living(s, side).filter((u) => distance(u, at) <= within).length;
}
function clustered(s: State, n: number, within: number) {
  const enemies = living(s, 'enemy');
  return enemies.some((u) => enemies.filter((v) => distance(u, v) <= within).length >= n);
}
function woundedHome(s: State) {
  const keep = s.sites.find((t) => t.id === 'dusk');
  if (!keep) return false;
  const hurt = living(s, 'enemy').filter((u) => u.hp < u.maxHp * 0.5);
  return hurt.length > 0 && hurt.every((u) => distance(u, keep) <= 12);
}
function canAffordCapital(s: State, side: Side) {
  return s.gold[side] >= 240 && s.timber[side] >= 35;
}
export function seatSheWouldBuy(s: State) {
  const keep = s.sites.find((t) => t.kind === 'keep' && t.owner === 'enemy');
  if (!keep) return;
  return s.sites
    .filter(
      (t) =>
        t.kind === 'seat' &&
        t.owner === 'neutral' &&
        !t.capture &&
        !living(s, 'player').some((u) => distance(u, t) < 10),
    )
    .sort((a, b) => distance(keep, a) - distance(keep, b) || a.id.localeCompare(b.id))[0];
}
function nearestSeat(s: State) {
  const from = living(s, 'player')[0] ?? s.sites.find((t) => t.id === 'dawn')!;
  return s.sites
    .filter((t) => t.kind === 'seat' && t.owner !== 'player')
    .sort((a, b) => distance(from, a) - distance(from, b) || a.id.localeCompare(b.id))[0];
}
function resolvePlace(s: State, place: string, unit?: Unit): Pos | undefined {
  if (place === 'here') return unit ? { x: unit.x, z: unit.z } : undefined;
  if (place === 'east') return { x: 32, z: unit?.z ?? 0 };
  if (place === 'west') return { x: -32, z: unit?.z ?? 0 };
  if (place === 'north') return { x: unit?.x ?? 0, z: -24 };
  if (place === 'south') return { x: unit?.x ?? 0, z: 24 };
  if (place === 'middle') return { x: 3, z: -2 };
  if (place === 'buy-seat') {
    const saved = s.plan?.anchor['buy-seat'];
    if (saved) return saved;
    const seat = seatSheWouldBuy(s);
    if (!seat) return;
    const pos = { x: seat.x, z: seat.z };
    if (s.plan) s.plan.anchor['buy-seat'] = pos;
    return pos;
  }
  if (place === 'nearest-seat') {
    const seat = nearestSeat(s);
    return seat ? { x: seat.x, z: seat.z } : undefined;
  }
  if (place === 'enemy-kiln') {
    const kiln = living(s, 'enemy')
      .filter((u) => u.kind === 'kiln')
      .sort((a, b) => a.id.localeCompare(b.id))[0];
    return kiln ? { x: kiln.x, z: kiln.z } : { x: 31, z: 0 };
  }
  if (place === 'cluster') {
    const enemies = living(s, 'enemy');
    const bunch = enemies.find(
      (u) => enemies.filter((v) => distance(u, v) <= 4).length >= 2,
    );
    return bunch ? { x: bunch.x, z: bunch.z } : undefined;
  }
  if (place === 'army') {
    const ours = living(s, 'player');
    if (!ours.length) return { x: -31, z: 0 };
    return {
      x: ours.reduce((n, u) => n + u.x, 0) / ours.length,
      z: ours.reduce((n, u) => n + u.z, 0) / ours.length,
    };
  }
  const site = s.sites.find((t) => t.id === place);
  return site ? { x: site.x, z: site.z } : undefined;
}
const TRANSIENT_PLACE = new Set([
  'here',
  'east',
  'west',
  'north',
  'south',
  'middle',
  'buy-seat',
  'nearest-seat',
  'enemy-kiln',
  'cluster',
  'army',
  'camp',
]);
function missingPlace(s: State, place: string) {
  if (TRANSIENT_PLACE.has(place)) return false;
  return !s.sites.some((t) => t.id === place);
}
function siteOf(s: State, place?: string) {
  if (!place) return;
  if (place === 'buy-seat') return seatSheWouldBuy(s);
  if (place === 'nearest-seat') return nearestSeat(s);
  if (place === 'middle') return s.sites.find((t) => t.id === 'glasscourt');
  return s.sites.find((t) => t.id === place);
}

export function holds(s: State, fact: Fact): boolean {
  const plan = s.plan;
  switch (fact.fact) {
    case 'now':
      return true;
    case 'done':
      return false;
    case 'never':
      return false;
    case 'holds': {
      const site = siteOf(s, fact.place);
      return !!site && site.owner === fact.side;
    }
    case 'capitals': {
      const n = s.sites.filter((t) => t.kind === 'seat' && t.owner === fact.side).length;
      return fact.cmp === '>=' ? n >= fact.n : n < fact.n;
    }
    case 'time':
      return s.tick / 10 >= fact.seconds;
    case 'gold':
    case 'timber':
    case 'stone': {
      const n = s[fact.fact][fact.side];
      return fact.cmp === '>=' ? n >= fact.n : n < fact.n;
    }
    case 'health': {
      const units = pick(s, fact.who, true);
      if (!units.length) return false;
      const worst = Math.min(...units.map((u) => u.hp / u.maxHp));
      return fact.cmp === '<' ? worst < fact.fraction : worst >= fact.fraction;
    }
    case 'enemies-near': {
      const n =
        fact.place === 'army'
          ? living(s, 'player').some((u) =>
              living(s, 'enemy').some((e) => distance(e, u) <= fact.within),
            )
            ? living(s, 'enemy').filter((e) =>
                living(s, 'player').some((u) => distance(e, u) <= fact.within),
              ).length
            : 0
          : nearCount(s, fact.place, fact.within, 'enemy');
      return fact.cmp === '>=' ? n >= fact.n : n < fact.n;
    }
    case 'treaty': {
      const on = treatyOn(s);
      if (fact.edge) return !!plan?.sawTreaty && (fact.active ? on : !on);
      return fact.active ? on : !on;
    }
    case 'squads': {
      const keep = s.sites.find((t) => t.id === 'dawn');
      const n =
        living(s, 'player').filter((u) => u.kind === fact.kind).length +
        (keep?.queue.filter((k) => k === fact.kind).length ?? 0);
      return fact.cmp === '>=' ? n >= fact.n : n < fact.n;
    }
    case 'clock':
      return s.score.player > 0 || s.score.enemy > 0;
    case 'clock-held':
      return s.score.player >= fact.seconds;
    case 'cache':
      return s.director.events.some((e) => e.status === 'claimed' && e.claimant === 'player');
    case 'cluster':
      return clustered(s, fact.n, fact.within);
    case 'spread':
      return !clustered(s, 2, 4);
    case 'wounded-home':
      return woundedHome(s);
    case 'afford':
      return canAffordCapital(s, fact.side);
    case 'army-left':
      return !!plan?.sawKeep && nearCount(s, 'dusk', 14, 'enemy') < 1;
    case 'camp-lost': {
      const camps = s.sites.filter((t) => t.id.startsWith('camp-'));
      return camps.length > 0 && camps.every((t) => t.owner !== 'player');
    }
    default:
      return false;
  }
}

export function blocksChase(s: State, u: Unit) {
  if (!s.plan || u.side !== 'player' || handed(s, u.id)) return false;
  return s.plan.rules.some(
    (rule) =>
      (rule.rule === 'dont-chase' && covers(s, rule.who, u)) ||
      (rule.rule === 'keep-safe' && covers(s, rule.who, u)) ||
      rule.rule === 'jobs',
  );
}
function covers(s: State, who: Who, u: Unit) {
  return pick(s, who, true).some((v) => v.id === u.id) || (who === 'everyone' && u.side === 'player');
}
export function focusKind(s: State, u: Unit): Kind | undefined {
  if (!s.plan || u.side !== 'player' || handed(s, u.id)) return;
  const rule = s.plan.rules.find((r) => r.rule === 'focus');
  return rule && rule.rule === 'focus' ? rule.kind : undefined;
}
export function leavesDistrict(s: State, place: string) {
  return !!s.plan?.rules.some((rule) => rule.rule === 'leave-district' && rule.place === place);
}
export function overReserve(s: State, side: Side, gold: number, timber: number, stone: number) {
  if (side !== 'player' || !s.plan) return null;
  const rule = s.plan.rules.find((r) => r.rule === 'keep-back');
  if (!rule || rule.rule !== 'keep-back') return null;
  if (s.gold.player - gold < rule.gold - 1e-6)
    return `Your captains are holding ${rule.gold} gold back.`;
  if (s.timber.player - timber < rule.timber - 1e-6)
    return `Your captains are holding ${rule.timber} timber back.`;
  if (s.stone.player - stone < rule.stone - 1e-6)
    return `Your captains are holding ${rule.stone} stone back.`;
  return null;
}

function needsBodies(step: PlanStep) {
  return ['move', 'attack', 'hold', 'capture', 'camp', 'break-truce'].includes(step.do);
}
function shielded(s: State, u: Unit) {
  return !!s.plan?.rules.some((rule) => {
    if (rule.rule !== 'keep-safe') return false;
    if (rule.who === 'everyone') return true;
    if (rule.who === 'commander') return u.kind === 'commander';
    return kindOf(rule.who) === u.kind;
  });
}
function ensureGarrison(s: State) {
  const plan = s.plan!;
  if (!plan.steps.some((step) => step.who === 'garrison' || step.who === 'fighters')) return;
  const seats = s.sites.filter((t) => t.kind === 'seat' && t.owner === 'player');
  const pool = pick(s, 'except-commander').filter((u) => !plan.garrison.includes(u.id));
  for (const seat of seats) {
    const held = plan.garrison.some((id) => {
      const u = s.units.find((v) => v.id === id);
      return !!u && distance(u, seat) < 8;
    });
    if (held) continue;
    const unit = pool.shift();
    if (unit) plan.garrison.push(unit.id);
  }
}
function aboutHerPurse(step: PlanStep) {
  if (step.do !== 'alert') return false;
  const start = step.start;
  if (start.fact === 'afford') return start.side === 'enemy';
  if (start.fact === 'gold' || start.fact === 'timber') return start.side === 'enemy';
  return false;
}
function coversAfford(s: State, plan: ActivePlan) {
  return plan.steps.some((step) => {
    const watching = step.place === 'buy-seat' && (!step.after || plan.done.includes(step.after)) && holds(s, step.start);
    return watching || (aboutHerPurse(step) && holds(s, step.start));
  });
}
function coversKeep(plan: ActivePlan) {
  if (
    plan.rules.some(
      (rule) =>
        rule.rule === 'keep-safe' ||
        rule.rule === 'retreat-hurt' ||
        rule.rule === 'jobs' ||
        (rule.rule === 'never-near' && rule.place === 'dawn'),
    )
  )
    return true;
  return plan.steps.some(
    (step) =>
      step.place === 'dawn' ||
      (step.do === 'rally' && step.place === 'dawn') ||
      step.do === 'sync-moth',
  );
}
function ask(
  s: State,
  kind: NonNullable<ActivePlan['question']>['kind'],
  step: PlanStep | undefined,
  text: string,
  a: string,
  b: string,
) {
  const plan = s.plan;
  if (!plan || plan.question) return;
  const key = kind + ':' + (step?.id ?? 'keep');
  if (plan.asked.includes(key)) return;
  plan.question = { key, step: step?.id, kind, text, a, b };
  emit(s, { type: 'captain', side: 'player', text });
}
function orderWant(s: State, u: Unit, step: PlanStep): Order | null {
  const place = step.place ?? 'here';
  const anchor =
    place === 'here'
      ? (s.plan!.anchor[u.id] ??= { x: u.x, z: u.z })
      : resolvePlace(s, place, u);
  if (!anchor) return null;
  if (step.do === 'hold') {
    if (place !== 'here' && distance(u, anchor) > 4) return { type: 'move', pos: anchor };
    return {
      type: 'attack',
      pos: place === 'here' ? anchor : { x: u.x, z: u.z },
      stance: 'hold',
    };
  }
  if (step.do === 'move') return { type: 'move', pos: anchor };
  if (step.do === 'attack' || step.do === 'capture' || step.do === 'break-truce') {
    const site = siteOf(s, place);
    const target =
      step.do === 'break-truce'
        ? 'dusk'
        : site?.kind === 'keep' && site.owner === 'enemy'
          ? site.id
          : undefined;
    return {
      type: step.do === 'capture' ? 'move' : 'attack',
      pos: anchor,
      ...(target ? { target } : {}),
    };
  }
  return null;
}
function sameOrder(u: Unit, want: Order) {
  const order = u.orders[0];
  if (!order || u.orders.length !== 1) return false;
  return (
    order.type === want.type &&
    order.stance === want.stance &&
    order.target === want.target &&
    Math.hypot(order.pos.x - want.pos.x, order.pos.z - want.pos.z) < 1.2
  );
}
function issueOrder(s: State, units: Unit[], wantFor: (u: Unit) => Order | null, issue: Issue) {
  const ids = units.filter((u) => {
    const want = wantFor(u);
    return want && !sameOrder(u, want);
  });
  if (!ids.length) return null;
  const first = wantFor(ids[0]);
  if (!first) return null;
  if (ids.length === 1 || ids.every((u) => {
    const want = wantFor(u);
    return want && Math.hypot(want.pos.x - first.pos.x, want.pos.z - first.pos.z) < 1.2;
  }))
    return issue(
      s,
      'player',
      {
        type: 'order',
        ids: ids.map((u) => u.id),
        pos: first.pos,
        attack: first.type === 'attack',
        ...(first.target ? { target: first.target } : {}),
        ...(first.stance ? { stance: first.stance } : {}),
        by: 'plan',
      },
      false,
    );
  let error: string | null = null;
  for (const u of ids) {
    const want = wantFor(u)!;
    error =
      issue(
        s,
        'player',
        {
          type: 'order',
          ids: [u.id],
          pos: want.pos,
          attack: want.type === 'attack',
          ...(want.target ? { target: want.target } : {}),
          ...(want.stance ? { stance: want.stance } : {}),
          by: 'plan',
        },
        false,
      ) ?? error;
  }
  return error;
}
function arrived(s: State, units: Unit[], place: string) {
  return (
    units.length > 0 &&
    units.every((u) => {
      const at = resolvePlace(s, place, u);
      return !!at && distance(u, at) <= (place === 'here' ? 2.5 : 4.5);
    })
  );
}
function trainLeft(s: State) {
  const keep = s.sites.find((t) => t.id === 'dawn');
  if (!keep) return null;
  const idx = keep.queue.indexOf('moth');
  if (idx < 0) return null;
  let seconds = idx === 0 ? keep.training : 0;
  for (let i = 0; i < idx; i++) seconds += i === 0 ? keep.training : STATS[keep.queue[i]].train;
  if (idx > 0) seconds += STATS.moth.train;
  const mult =
    (s.sites.some((t) => t.id === 'highmere' && t.owner === 'player') ? 1.2 : 1) *
    (s.sites.some((t) => t.kind === 'forge' && t.owner === 'player') ? 1.25 : 1);
  return seconds / mult;
}
function park(s: State, units: Unit[], issue: Issue) {
  issueOrder(s, units, (u) => {
    const pos = (s.plan!.anchor[u.id] ??= { x: u.x, z: u.z });
    return { type: 'move', pos, stance: 'hold' };
  }, issue);
}
function doStep(s: State, step: PlanStep, units: Unit[], issue: Issue) {
  const plan = s.plan!;
  // A name that is not on this map never resolves. Leave it as a failure so the captain can ask.
  if (
    step.who !== 'garrison' &&
    (step.do === 'hold' || step.do === 'move' || step.do === 'attack' || step.do === 'capture') &&
    step.place &&
    missingPlace(s, step.place)
  )
    return 'That place is not on this map.';
  if (step.who === 'garrison' && (step.do === 'hold' || step.do === 'move')) {
    const seats = s.sites.filter((t) => t.kind === 'seat' && t.owner === 'player');
    return issueOrder(s, units, (u) => {
      const seat = seats[Math.max(0, plan.garrison.indexOf(u.id))] ?? seats[0];
      if (!seat) return null;
      return distance(u, seat) > 4
        ? { type: 'move', pos: { x: seat.x, z: seat.z } }
        : { type: 'attack', pos: { x: u.x, z: u.z }, stance: 'hold' };
    }, issue);
  }
  if (step.do === 'hold' || step.do === 'move' || step.do === 'attack' || step.do === 'capture') {
    if ((step.do === 'hold' || step.do === 'capture') && step.place && step.place !== 'here') {
      const site = siteOf(s, step.place);
      if (site && units[0] && !plan.garrison.includes(units[0].id) && step.who.startsWith('one'))
        plan.garrison.push(units[0].id);
    }
    return issueOrder(s, units, (u) => orderWant(s, u, step), issue);
  }
  if (step.do === 'recruit' && step.kind) {
    const keep = s.sites.find((t) => t.id === 'dawn');
    const have =
      living(s, 'player').filter((u) => u.kind === step.kind).length +
      (keep?.queue.filter((k) => k === step.kind).length ?? 0);
    if (step.count && have >= step.count) return null;
    if ((keep?.queue.length ?? 0) >= 4) return null;
    return issue(s, 'player', { type: 'recruit', kind: step.kind }, false);
  }
  if (step.do === 'charter') {
    for (const seat of s.sites.filter((t) => t.kind === 'seat' && t.owner === 'player' && !t.charter)) {
      if (plan.rules.some((rule) => rule.rule === 'no-market') && s.stone.player >= s.timber.player)
        continue;
      const kind =
        step.charter === 'market' || step.charter === 'foundry'
          ? step.charter
          : s.stone.player < s.timber.player
            ? 'foundry'
            : 'market';
      if (kind === 'market' && plan.rules.some((rule) => rule.rule === 'no-market')) continue;
      const error = issue(s, 'player', { type: 'charter', site: seat.id, kind }, false);
      if (error) return error;
    }
    return null;
  }
  if (step.do === 'camp') {
    const warden =
      units.find((u) => u.kind === 'warden' && !u.attackTarget) ??
      pick(s, 'wardens').find((u) => !u.attackTarget);
    if (!warden) return null;
    if (!plan.alerted.includes('camp-built')) {
      const error = issue(s, 'player', { type: 'camp', id: warden.id }, false);
      if (!error) plan.alerted.push('camp-built');
      return error;
    }
    const camp = s.sites.filter((t) => t.id.startsWith('camp-') && t.owner === 'player').at(-1);
    if (!camp) return null;
    return issueOrder(
      s,
      [warden],
      () => ({ type: 'move', pos: { x: camp.x - 9, z: camp.z } }),
      issue,
    );
  }
  if (step.do === 'rally') {
    const camp = s.sites.find((t) => t.id.startsWith('camp-') && t.owner === 'player');
    const lost = holds(s, { fact: 'camp-lost' });
    const pos = !lost && camp ? { x: camp.x, z: camp.z } : resolvePlace(s, 'dawn');
    if (!pos) return null;
    const keep = s.sites.find((t) => t.id === 'dawn');
    if (keep && Math.hypot(keep.rally.x - pos.x, keep.rally.z - pos.z) < 1.2) return null;
    return issue(s, 'player', { type: 'rally', pos }, false);
  }
  if (step.do === 'alert') {
    if (plan.alerted.includes(step.id)) return null;
    plan.alerted.push(step.id);
    const text =
      step.start.fact === 'afford'
        ? 'She can pay for a capital now.'
        : `It is time. ${factLine(s, step.start)}.`;
    emit(s, { type: 'captain', side: 'player', text });
    return null;
  }
  if (step.do === 'promise' && step.place && step.seconds) {
    if (plan.alerted.includes(step.id)) return null;
    const error = issue(
      s,
      'enemy',
      {
        type: 'letter',
        message: plan.text,
        reply: 'Put your seal to that promise.',
        terms: [{ op: 'protect', from: 'player', item: step.place, amount: step.seconds }],
        withdraw: false,
      },
      false,
    );
    if (!error && s.draft)
      issue(s, 'player', { type: 'sign', id: s.draft.id }, false);
    plan.alerted.push(step.id);
    return error;
  }
  if (step.do === 'pay' && step.place && step.count && step.every && step.times) {
    if (plan.alerted.includes(step.id)) return null;
    const error = issue(
      s,
      'enemy',
      {
        type: 'letter',
        message: plan.text,
        reply: 'I will take those payments while you hold that ground.',
        terms: [
          {
            op: 'pay',
            from: 'player',
            item: 'gold',
            amount: step.count,
            every: step.every,
            times: step.times,
            whenOwned: step.place,
          },
        ],
        withdraw: false,
      },
      false,
    );
    if (!error && s.draft) issue(s, 'player', { type: 'sign', id: s.draft.id }, false);
    plan.alerted.push(step.id);
    return error;
  }
  if (step.do === 'truce') {
    if (treatyOn(s) || plan.alerted.includes(step.id)) return null;
    issue(s, 'player', { type: 'chat', text: 'truce' }, false);
    if (s.proposal?.type === 'truce')
      issue(s, 'player', { type: 'accept', proposal: s.proposal.id }, false);
    plan.alerted.push(step.id);
    return null;
  }
  if (step.do === 'break-truce') {
    return issueOrder(s, units.length ? units : pick(s, 'wardens'), (u) => orderWant(s, u, { ...step, place: 'dusk', do: 'break-truce' }), issue);
  }
  if (step.do === 'ask') {
    if (plan.alerted.includes(step.id)) return null;
    const ruler = (step.ruler ?? 'redreach') as 'redreach';
    const memory = recollection(s, ruler, 'What did you see me do?');
    const reply = memory.evidence.length
      ? memory.evidence.map((e) => e.text).join(' ')
      : 'I have not seen you do anything in this war yet.';
    const error = issue(
      s,
      'enemy',
      {
        type: 'court-letter',
        audience: ruler,
        message: plan.text,
        replies: [{ speaker: ruler, reply: reply.slice(0, 460) }],
        terms: [],
        withdraw: false,
      },
      false,
    );
    if (!error) {
      const heard = reply.length > 140 ? reply.slice(0, 137).trimEnd() + '...' : reply;
      emit(s, {
        type: 'captain',
        side: 'player',
        text: `The ruler of ${placeName(s, step.place ?? ruler)} says: ${heard}`,
      });
    }
    plan.alerted.push(step.id);
    return error;
  }
  if (step.do === 'sync-moth') {
    const keep = s.sites.find((t) => t.id === 'dawn');
    const have =
      living(s, 'player').filter((u) => u.kind === 'moth').length +
      (keep?.queue.includes('moth') ? 1 : 0);
    if (have < 1) return issue(s, 'player', { type: 'recruit', kind: 'moth' }, false);
    const capitals = s.sites.filter((t) => t.kind === 'seat' && t.owner === 'player').length;
    const left = trainLeft(s);
    if (capitals >= 3 || left == null) return null;
    const seat = nearestSeat(s);
    if (capitals >= 2 && seat) {
      const walker = pick(s, 'wardens')[0];
      const travel = walker ? distance(walker, seat) / STATS.warden.speed : 8;
      const need = travel + 8;
      if (left <= need + 0.4)
        return issueOrder(
          s,
          pick(s, 'everyone').slice(0, 2),
          () => ({ type: 'move', pos: { x: seat.x, z: seat.z } }),
          issue,
        );
      const seats = s.sites.filter((t) => t.kind === 'seat' && t.owner !== 'player');
      const tooClose = pick(s, 'everyone').filter((u) => seats.some((t) => distance(u, t) < 5));
      return issueOrder(s, tooClose, () => ({ type: 'move', pos: { x: -31, z: 0 } }), issue);
    }
    return null;
  }
  return null;
}
function finished(s: State, step: PlanStep, units: Unit[]) {
  if (step.do === 'move' || step.do === 'attack' || step.do === 'hold' || step.do === 'capture') {
    if (step.until.fact !== 'done') return false;
    if (step.do === 'capture') {
      const site = siteOf(s, step.place);
      return !!site && site.owner === 'player';
    }
    return !!step.place && arrived(s, units, step.place);
  }
  if (step.do === 'recruit')
    return step.count ? holds(s, { fact: 'squads', kind: step.kind!, cmp: '>=', n: step.count }) : false;
  if (step.do === 'charter' || step.do === 'rally') return false;
  if (step.do === 'camp') {
    const camp = s.sites.filter((t) => t.id.startsWith('camp-') && t.owner === 'player').at(-1);
    const warden = pick(s, 'one-warden')[0];
    return !!camp && !!warden && distance(warden, camp) > 6;
  }
  if (step.do === 'alert' || step.do === 'promise' || step.do === 'pay' || step.do === 'ask' || step.do === 'truce')
    return s.plan!.alerted.includes(step.id) && (step.do !== 'truce' || treatyOn(s));
  if (step.do === 'break-truce') return s.plan!.alerted.includes('broke') || (s.pact?.kind !== 'truce' && s.plan!.sawTreaty);
  if (step.do === 'sync-moth') {
    const capitals = s.sites.filter((t) => t.kind === 'seat' && t.owner === 'player').length;
    const born = living(s, 'player').some((u) => u.kind === 'moth');
    return capitals >= 3 && born;
  }
  return false;
}

function applyRules(s: State, issue: Issue) {
  const plan = s.plan!;
  for (const rule of plan.rules) {
    if (rule.rule === 'keep-safe') {
      const units = pick(s, rule.who);
      issueOrder(
        s,
        units.filter((u) => distance(u, resolvePlace(s, 'dawn')!) > 6),
        () => ({ type: 'move', pos: resolvePlace(s, 'dawn')! }),
        issue,
      );
      issueOrder(
        s,
        units.filter((u) => distance(u, resolvePlace(s, 'dawn')!) <= 6),
        (u) => ({ type: 'attack', pos: { x: u.x, z: u.z }, stance: 'hold' }),
        issue,
      );
    } else if (rule.rule === 'retreat-hurt') {
      const hurt = living(s, 'player').filter(
        (u) => !handed(s, u.id) && u.hp < u.maxHp * rule.fraction && u.kind !== 'commander',
      );
      issueOrder(s, hurt, () => ({ type: 'move', pos: resolvePlace(s, 'dawn')! }), issue);
    } else if (rule.rule === 'never-near') {
      const at = resolvePlace(s, rule.place);
      if (!at) continue;
      const close = pick(s, 'everyone').filter((u) => distance(u, at) < rule.within);
      issueOrder(
        s,
        close,
        (u) => {
          const d = Math.max(0.01, distance(u, at));
          return {
            type: 'move',
            pos: {
              x: Math.max(-47, Math.min(47, u.x + ((u.x - at.x) / d) * (rule.within + 2))),
              z: Math.max(-32, Math.min(32, u.z + ((u.z - at.z) / d) * (rule.within + 2))),
            },
          };
        },
        issue,
      );
    } else if (rule.rule === 'no-seats') {
      const seats = s.sites.filter((t) => t.kind === 'seat');
      const close = pick(s, 'everyone').filter((u) => seats.some((t) => distance(u, t) < 5.2));
      issueOrder(s, close, () => ({ type: 'move', pos: { x: 34, z: -13 } }), issue);
    } else if (rule.rule === 'jobs') applyJobs(s, issue);
  }
}
function applyJobs(s: State, issue: Issue) {
  const kilns = pick(s, 'kilns');
  const far = kilns.filter((u) => distance(u, resolvePlace(s, 'dawn')!) > 5);
  const home = kilns.filter((u) => distance(u, resolvePlace(s, 'dawn')!) <= 5);
  issueOrder(s, far, () => ({ type: 'move', pos: resolvePlace(s, 'dawn')! }), issue);
  issueOrder(s, home, (u) => ({ type: 'attack', pos: { x: u.x, z: u.z }, stance: 'hold' }), issue);
  const moths = pick(s, 'moths');
  const seat = nearestSeat(s);
  if (seat) issueOrder(s, moths, () => ({ type: 'move', pos: { x: seat.x, z: seat.z } }), issue);
  const warden = pick(s, 'wardens').find((u) => !u.attackTarget);
  const camp = s.sites.find((t) => t.id.startsWith('camp-') && t.owner === 'player');
  if (warden && !camp && !s.plan!.alerted.includes('job-camp')) {
    const error = issue(s, 'player', { type: 'camp', id: warden.id }, false);
    if (!error) s.plan!.alerted.push('job-camp');
  } else if (warden && camp && distance(warden, camp) < 6)
    issueOrder(s, [warden], () => ({ type: 'move', pos: { x: camp.x - 9, z: camp.z } }), issue);
}

export function carry(s: State, issue: Issue) {
  const plan = s.plan;
  if (!plan || s.winner) return;
  if (treatyOn(s)) plan.sawTreaty = true;
  if (nearCount(s, 'dusk', 14, 'enemy') >= 1) plan.sawKeep = true;
  ensureGarrison(s);
  applyRules(s, issue);
  for (const step of plan.steps) {
    if (plan.cancelled.includes(step.id) || plan.done.includes(step.id)) continue;
    // A warning that is already true cannot wait behind an unfinished march.
    if (step.after && !plan.done.includes(step.after) && !(step.do === 'alert' && holds(s, step.start)))
      continue;
    if (!holds(s, step.start)) {
      if (step.who === 'kilns' && step.start.fact === 'cluster') park(s, pick(s, 'kilns'), issue);
      continue;
    }
    // An alert whose time has already come still has to be said once.
    // Ending it first would swallow the warning.
    if (step.do !== 'alert' && holds(s, step.until)) {
      plan.done.push(step.id);
      continue;
    }
    const units = pick(s, step.who).filter((u) => !shielded(s, u));
    const any = pick(s, step.who, true);
    if (any.length && !plan.seen.includes(step.who)) plan.seen.push(step.who);
    if (needsBodies(step) && units.length === 0) {
      if (step.who === 'fighters' || step.who === 'garrison') continue;
      const kind = kindOf(step.who);
      const keep = s.sites.find((t) => t.id === 'dawn');
      const queued = !!kind && !!keep?.queue.includes(kind);
      const waitingOnRecruit = plan.steps.some(
        (other) =>
          other.do === 'recruit' &&
          other.kind === kind &&
          !plan.done.includes(other.id) &&
          !plan.cancelled.includes(other.id),
      );
      const safe = any.length > 0 && any.every((u) => shielded(s, u) || handed(s, u.id));
      if (!safe && !any.length && !queued && !waitingOnRecruit)
        ask(
          s,
          'gone',
          step,
          kind ? `You have no ${NAMES[kind]} for that.` : 'Those squads are gone.',
          'Train a replacement',
          'Drop that step',
        );
      continue;
    }
    const site = siteOf(s, step.place);
    if (site && site.owner === 'player' && !plan.held.includes(step.id)) plan.held.push(step.id);
    if (site && plan.held.includes(step.id) && site.owner === 'enemy') {
      ask(s, 'lost', step, `${site.name} is lost.`, 'Take it back', 'Drop that step');
      continue;
    }
    if (step.do === 'break-truce' && s.pact?.kind !== 'truce') {
      plan.done.push(step.id);
      continue;
    }
    const error = doStep(s, step, units, issue);
    if (step.do === 'break-truce' && s.pact == null) plan.alerted.push('broke');
    plan.waited[step.id] = (plan.waited[step.id] ?? 0) + (error ? 1 : 0);
    if (error && plan.waited[step.id] >= 30 && step.ifFail === 'ask')
      ask(
        s,
        'fail',
        step,
        error === 'That place is not on this map.'
          ? 'That place is not on this map.'
          : "They can't finish that step.",
        'Send them home',
        'Drop that step',
      );
    if (finished(s, step, units.length ? units : any)) plan.done.push(step.id);
  }
  if (
    !plan.question &&
    !coversKeep(plan) &&
    nearCount(s, 'dawn', 12, 'enemy') >= 2
  )
    ask(
      s,
      'keep',
      undefined,
      'Dawn Keep is in danger, and the plan never said what to do.',
      'Fall back to the keep',
      'Stick to the plan',
    );
  if (!plan.question && canAffordCapital(s, 'enemy') && !coversAfford(s, plan))
    ask(
      s,
      'afford',
      undefined,
      'She can pay for a capital, and the plan never said what to do.',
      'Hold the one she would buy',
      'Stick to the plan',
    );
  else if (
    canAffordCapital(s, 'enemy') &&
    !plan.alerted.includes('afford-held') &&
    plan.steps.some(
      (step) =>
        step.place === 'buy-seat' && (!step.after || plan.done.includes(step.after)) && holds(s, step.start),
    ) &&
    !plan.steps.some((step) => aboutHerPurse(step) && holds(s, step.start))
  ) {
    plan.alerted.push('afford-held');
    emit(s, {
      type: 'captain',
      side: 'player',
      text: 'She can pay for a capital. One squad will hold the one she would buy.',
    });
  }
}

export function answerPlan(s: State, choice: 'a' | 'b', issue: Issue) {
  const plan = s.plan;
  const question = plan?.question;
  if (!plan || !question) return 'Your captains have no question.';
  plan.question = null;
  plan.asked.push(question.key);
  if (choice === 'b') {
    if (question.step) plan.cancelled.push(question.step);
    return null;
  }
  if (question.kind === 'gone') {
    const step = plan.steps.find((item) => item.id === question.step);
    const kind = (step && kindOf(step.who)) || 'warden';
    return issue(s, 'player', { type: 'recruit', kind }, false);
  }
  if (question.kind === 'lost' && question.step) {
    plan.held = plan.held.filter((id) => id !== question.step);
    const step = plan.steps.find((item) => item.id === question.step);
    if (step) step.do = 'capture';
    return null;
  }
  if (question.kind === 'fail' || question.kind === 'keep') {
    issueOrder(s, pick(s, 'everyone'), () => ({ type: 'move', pos: resolvePlace(s, 'dawn')! }), issue);
    return null;
  }
  if (question.kind === 'afford') {
    const seat = seatSheWouldBuy(s);
    const unit = pick(s, 'one-warden')[0];
    if (!seat || !unit) return null;
    const error = issueOrder(
      s,
      [unit],
      () => ({ type: 'attack', pos: { x: seat.x, z: seat.z }, stance: 'hold' }),
      issue,
    );
    if (!error && !plan.handed.includes(unit.id)) plan.handed.push(unit.id);
    return error;
  }
  return null;
}

export function noteHand(s: State, ids: string[], pos: Pos, attack: boolean) {
  const plan = s.plan;
  if (!plan) return;
  for (const id of ids) if (!plan.handed.includes(id)) plan.handed.push(id);
  const commander = ids.find((id) =>
    s.units.some((u) => u.id === id && u.kind === 'commander'),
  );
  const home = resolvePlace(s, 'dawn')!;
  if (
    commander &&
    plan.rules.some((rule) => rule.rule === 'keep-safe') &&
    distance(pos, home) > 15 &&
    !plan.warned.includes('keep-safe')
  ) {
    plan.warned.push('keep-safe');
    emit(s, {
      type: 'captain',
      side: 'player',
      text: 'That order risks the commander. You said she has to survive. I will follow this order.',
    });
    return;
  }
  const seats = s.sites.filter((t) => t.kind === 'seat');
  if (
    plan.rules.some((rule) => rule.rule === 'no-seats') &&
    seats.some((t) => distance(t, pos) < 5) &&
    !plan.warned.includes('no-seats')
  ) {
    plan.warned.push('no-seats');
    emit(s, {
      type: 'captain',
      side: 'player',
      text: 'That order stands on a capital. You said to stay off the victory clock. I will follow this order.',
    });
    return;
  }
  for (const rule of plan.rules)
    if (
      rule.rule === 'never-near' &&
      !plan.warned.includes('near:' + rule.place) &&
      distance(pos, resolvePlace(s, rule.place) ?? pos) < rule.within
    ) {
      plan.warned.push('near:' + rule.place);
      emit(s, {
        type: 'captain',
        side: 'player',
        text: `That order goes near ${placeName(s, rule.place)}. You said to stay away. I will follow this order.`,
      });
      return;
    }
  void attack;
}

export function stepLine(s: State) {
  const plan = s.plan;
  if (!plan) return '';
  const current = plan.steps.find(
    (step) => !plan.done.includes(step.id) && !plan.cancelled.includes(step.id),
  );
  if (!current) return plan.steps.length ? 'The plan is finished.' : 'Standing orders only.';
  if (!holds(s, current.start)) return `Waiting until ${factLine(s, current.start)}.`;
  return preview(s, { steps: [current], rules: [], cannot: [], unclear: [] })[0] ?? 'Following the plan.';
}
