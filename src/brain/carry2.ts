import { distance, other } from '../sim/data';
import type { Kind, Pos, Side } from '../sim/types';
import {
  captains,
  count,
  escort,
  gifts,
  hills,
  keeps,
  kinds,
  mills,
  point,
  SEASON,
  troops,
  type Deal,
  type issue,
  type Squad,
  type Year,
  type YearOrder,
} from '../sim/year';
import { senses, type Senses } from './index';
import {
  CAPTAINS,
  dealText,
  names,
  parse,
  troopName,
  type Condition,
  type Place,
  type Rule,
  type Step,
  type Troop,
} from './plan2';

const ENGAGE_REPLIES = {
  Bran: ['My way? Straight at them.', 'No waiting. We charge.', "I'll take the fight to them."],
  Nessa: [
    "I'll hold and make them come to me.",
    'We stand here and shoot.',
    'They can come to us.',
  ],
  Tove: [
    "They'll remember who pushed them back.",
    'I press on and hold the ground.',
    'Watch how we take this.',
  ],
} as const;

type Progress = Step & {
  status: 'waiting' | 'running' | 'retrying' | 'saving' | 'done' | 'failed' | 'skipped';
  started?: number;
  refused?: number;
  reason?: string;
  ids?: string[];
  target?: Pos;
  nearest?: Pos;
  sent?: boolean;
  captain: string;
};
export type PlanState = {
  side: Side;
  given: number;
  word: boolean;
  ask?: string;
  rules: Rule[];
  steps: Progress[];
  reports: string[];
  spoken?: Partial<Record<string, string>>;
};
type Field = Extract<Progress, { kind: 'field' }>;
type Send = typeof issue;
const crossing = (place: string) => (place === 'north_crossing' ? -14 : 14);
const kindOf = (word: string): Kind =>
  kinds.find((kind) => troops[kind].name.toLowerCase() === word)!;

function matches(unit: Squad, troop: Troop) {
  const captain = CAPTAINS[unit.army];
  const kind = troops[unit.kind].name.toLowerCase();
  return (
    troop === 'everyone' || troop === captain || troop === kind || troop === `${captain}_${kind}`
  );
}

function company(view: Senses, step: Progress) {
  if (step.kind !== 'field') return view.own;
  return view.own.filter((unit) =>
    step.ids ? step.ids.includes(unit.id) : matches(unit, step.troop),
  );
}

function locate(view: Senses, place: Place, units: Squad[]): Pos | undefined {
  const { side, seats } = view;
  switch (place) {
    case 'home':
      return keeps[side];
    case 'her_keep':
      return keeps[other(side)];
    case 'our_mill':
      return mills[side];
    case 'our_hill':
      return hills[side === 'player' ? 0 : 1];
    case 'her_hill':
      return hills[side === 'player' ? 1 : 0];
    case 'north_crossing':
    case 'south_crossing':
      return { x: 0, z: crossing(place) };
    case 'nearest': {
      if (!units.length) return;
      const centre = {
        x: units.reduce((sum, unit) => sum + unit.x, 0) / units.length,
        z: units.reduce((sum, unit) => sum + unit.z, 0) / units.length,
      };
      return seats
        .filter((seat) => seat.oath !== side)
        .sort((left, right) => distance(left, centre) - distance(right, centre))[0];
    }
    default:
      return seats.find((seat) => seat.id === place);
  }
}

function blocked(view: Senses, rules: Rule[], step: Field, units: Squad[], target: Pos) {
  for (const rule of rules) {
    if (rule.rule !== 'never_near') continue;
    const forbidden = locate(view, rule.place, units);
    if (
      forbidden &&
      (distance(target, forbidden) <= 8 ||
        (step.stance === 'fall_back' && distance(keeps[view.side], forbidden) <= 8))
    )
      return `Our orders forbid going near ${names[rule.place]}.`;
  }
}

function report(plan: PlanState, step: Progress, text: string) {
  plan.reports.push(`${step.captain}: ${text}`);
  if (plan.reports.length > 30) plan.reports.shift();
}

function fail(plan: PlanState, step: Progress, reason: string) {
  step.status = 'failed';
  step.reason = reason;
  report(plan, step, reason);
}

export function startPlan(
  year: Year,
  side: Side,
  text: string,
  signals: { word?: boolean } = {},
): PlanState {
  const parsed = parse(text);
  const view = senses(year, side);
  const plan: PlanState = {
    ...parsed,
    side,
    given: year.tick,
    word: !!signals.word,
    reports: [],
    steps: parsed.steps.map((step) => ({ ...step, status: 'waiting', captain: captains[0].name })),
  };
  for (const step of plan.steps) {
    if (step.kind !== 'field') continue;
    const units = company(view, step);
    const named = captains.find((captain) => step.troop.startsWith(captain.name.toLowerCase()));
    step.captain = named?.name ?? captains[units[0]?.army ?? 0].name;
    const target = locate(view, step.place, units);
    const reason = target && blocked(view, plan.rules, step, units, target);
    if (reason) fail(plan, step, reason);
  }
  return plan;
}

export function giveWord(plan: PlanState) {
  plan.word = true;
}

const ended = (step: Progress) => ['done', 'failed', 'skipped'].includes(step.status);
const nearby = (view: Senses, pos: Pos, radius: number) =>
  view.foes.some((foe) => distance(foe, pos) <= radius);

function meets(view: Senses, plan: PlanState, step: Progress, cond: Condition): boolean {
  const { side, tick, seats } = view;
  const starting = step.started === undefined;
  switch (cond.fact) {
    case 'now':
      return true;
    case 'never':
      return false;
    case 'next': {
      const previous = plan.steps[plan.steps.indexOf(step) - 1];
      return !previous || ended(previous);
    }
    case 'done': {
      if (starting) return true;
      if (!step.sent) return false;
      if (step.kind !== 'field') return true;
      const target = step.target!;
      return (
        company(view, step).every(
          (unit) =>
            distance(unit, target) < 0.01 ||
            (distance(unit.goal, target) <= 6 && distance(unit, unit.goal) < 0.01),
        ) && !nearby(view, target, 6)
      );
    }
    case 'my_word':
      return plan.word && (starting || step.start.fact !== 'my_word' || step.started !== tick);
    case 'home_attacked':
      return nearby(view, keeps[side], 12);
    case 'time':
      return tick - (step.started ?? plan.given) >= cond.n;
    case 'food':
    case 'gold':
      return view.realm[cond.fact] >= cond.n;
    case 'oaths':
    case 'her_oaths':
      return count(seats, cond.fact === 'oaths' ? side : other(side)) >= cond.n;
    case 'we_hold':
    case 'she_holds':
      return seats.some(
        (seat) =>
          seat.id === cond.place && seat.oath === (cond.fact === 'we_hold' ? side : other(side)),
      );
    case 'season':
      return tick >= (cond.season === 'summer' ? SEASON : 2 * SEASON);
    case 'enemies_at':
    case 'no_enemies_at': {
      const pos =
        cond.place === 'nearest' && !starting
          ? step.nearest
          : locate(view, cond.place, company(view, step));
      return !!pos && nearby(view, pos, 8) === (cond.fact === 'enemies_at');
    }
  }
}

const deals = {
  bread: 'bread',
  gold: 'gift',
  feast: 'feast',
  promise_grain: 'pledge',
  lie: 'lie',
  send_food: 'relief',
  answer: 'answer',
  take_aid: 'aid',
  build_tower: 'tower',
  buy_grain: 'grain',
  store_food: 'store',
  repair_mill: 'mill',
} satisfies Record<string, Deal>;

function heardStance(step: Field, army: number): 'hold' | 'press' | 'back' {
  if (step.stance === 'engage') return army === 1 ? 'hold' : 'press';
  // The referee's 'back' always goes home, so falling back anywhere else means retreating there and holding.
  return step.stance === 'fall_back' ? (step.place === 'home' ? 'back' : 'hold') : step.stance;
}

function fieldOrders(view: Senses, step: Field, units = company(view, step)): YearOrder[] {
  if (step.stance !== 'engage')
    return [
      {
        type: 'field',
        ids: units.map((unit) => unit.id),
        stance: heardStance(step, units[0]?.army ?? 0),
        pos: step.target,
      },
    ];
  return CAPTAINS.map((_, army) => ({
    type: 'field' as const,
    ids: units.filter((unit) => unit.army === army).map((unit) => unit.id),
    stance: heardStance(step, army),
    pos: step.target,
  })).filter((order) => order.ids.length);
}

function orderFor(view: Senses, step: Progress): YearOrder {
  if (step.kind === 'field')
    return (
      fieldOrders(view, step)[0] ?? {
        type: 'field',
        ids: [],
        stance: 'hold',
        pos: step.target,
      }
    );
  if (step.kind === 'raise') {
    const sizes = captains.map((_, index) => view.own.filter((unit) => unit.army === index).length);
    const army = step.who === 'we' ? sizes.indexOf(Math.min(...sizes)) : CAPTAINS.indexOf(step.who);
    step.captain = captains[army].name;
    return { type: 'raise', kind: kindOf(step.troops), army };
  }
  if ('crossing' in step)
    return { type: 'bridge', crossing: crossing(step.crossing), repair: step.deal === 'repair' };
  const place =
    'court' in step
      ? step.court
      : step.deal === 'store_food'
        ? 'highmere'
        : step.deal === 'repair_mill'
          ? 'elderfen'
          : view.seats[0].id;
  const call = step.deal === 'answer' && view.calls.find((item) => item.place === place);
  return { type: 'court', place, deal: deals[step.deal], ...(call ? { call: call.id } : {}) };
}

function cost(view: Senses, order: YearOrder): { gold?: number; food?: number } {
  if (order.type === 'raise') return { gold: 40, food: 20 };
  if (order.type === 'bridge') return { gold: order.repair ? 25 : 45 };
  if (order.type !== 'court') return {};
  switch (order.deal) {
    case 'bread':
    case 'gift':
    case 'feast':
      return { gold: gifts[order.deal].gold };
    case 'grain':
      return { gold: 25 };
    case 'tower':
      return { gold: 60 };
    case 'mill':
      return { gold: 45 };
    case 'store':
      return { food: 40 };
    case 'relief':
      return { food: 80 };
    case 'pledge':
      return { food: 30 };
    case 'answer': {
      const need = view.calls.find((call) => call.id === order.call)?.need;
      if (!need) return {};
      if (need === 'escort')
        return escort(
          view.own,
          view.seats.find((seat) => seat.id === order.place)!,
        )
          ? {}
          : { gold: 20 };
      return need === 'gold' ? { gold: 15 } : { food: 15 };
    }
    default:
      return {};
  }
}

function saving(view: Senses, rules: Rule[], order: YearOrder) {
  const expense = cost(view, order);
  for (const rule of rules) {
    if (rule.rule !== 'keep_food' && rule.rule !== 'keep_gold') continue;
    const resource = rule.rule === 'keep_gold' ? 'gold' : 'food';
    const amount = expense[resource];
    const pledged =
      resource === 'food' &&
      view.realm.promise &&
      !(order.type === 'court' && order.deal === 'pledge')
        ? 30
        : 0;
    if (amount && view.realm[resource] - amount - pledged < rule.n)
      return `Keeping ${rule.n} ${resource} in reserve.`;
  }
}

function engageReply(plan: PlanState, captain: string, tick: number, index: number) {
  const lines = ENGAGE_REPLIES[captain as keyof typeof ENGAGE_REPLIES];
  if (!lines) return 'Dealing with it my own way.';
  let pick = (tick + index + captain.charCodeAt(0)) % lines.length;
  if (plan.spoken?.[captain] === lines[pick]) pick = (pick + 1) % lines.length;
  const line = lines[pick];
  plan.spoken = { ...plan.spoken, [captain]: line };
  return line;
}

function announceStart(plan: PlanState, step: Progress, view?: Senses) {
  if (step.kind === 'realm') report(plan, step, `We'll ${dealText(step)}.`);
  else if (step.kind === 'raise') report(plan, step, `Recruiting ${step.troops}.`);
  else if (step.stance === 'engage' && view) {
    const seen = new Set<number>();
    for (const unit of company(view, step)) {
      if (seen.has(unit.army)) continue;
      seen.add(unit.army);
      const captain = captains[unit.army].name;
      report(
        plan,
        { ...step, captain },
        engageReply(plan, captain, view.tick, plan.steps.indexOf(step)),
      );
    }
  } else if (step.kind === 'field' && step.stance !== 'engage') {
    const action = { hold: 'Holding', press: 'Pressing on to', fall_back: 'Falling back to' };
    report(plan, step, `${action[step.stance]} ${names[step.place]}.`);
  }
}

function finish(plan: PlanState, step: Progress) {
  step.status = 'done';
  delete step.reason;
  report(plan, step, `Step ${plan.steps.indexOf(step) + 1} complete.`);
}

function runStep(
  view: Senses,
  plan: PlanState,
  step: Progress,
  send: (order: YearOrder) => string | null,
) {
  const starting = step.started === undefined;
  if (starting) {
    if (!meets(view, plan, step, step.start)) return;
    step.started = view.tick;
    if ('place' in step.until && step.until.place === 'nearest') {
      const nearest = locate(view, 'nearest', company(view, step));
      if (!nearest) return fail(plan, step, 'No court remains outside our realm.');
      step.nearest = point(nearest);
    }
    if (step.kind === 'field') {
      const units = company(view, step);
      if (!units.length) return fail(plan, step, `No squads left for ${troopName(step.troop)}.`);
      const target = locate(view, step.place, units);
      if (!target) return fail(plan, step, 'No court remains outside our realm.');
      step.captain = captains[units[0].army].name;
      const reason = blocked(view, plan.rules, step, units, target);
      if (reason) return fail(plan, step, reason);
      step.target = point(target);
      step.ids = units.map((unit) => unit.id);
    }
  }
  const orders = step.kind === 'field' ? fieldOrders(view, step) : [orderFor(view, step)];
  if (starting) announceStart(plan, step, view);
  if (step.kind === 'field' && !orders.some((order) => order.type === 'field' && order.ids.length))
    return fail(plan, step, 'We lost the last squad.');
  if (meets(view, plan, step, step.until)) return finish(plan, step);
  if (step.kind === 'field' && step.sent) {
    const stalled = company(view, step).filter((unit) => {
      const stance = heardStance(step, unit.army);
      return (
        unit.stance === stance &&
        (unit.caution === -1 ||
          (plan.rules.some((rule) => rule.rule === 'dont_chase') &&
            unit.stance === 'hold' &&
            distance(unit.goal, step.target!) > 6 &&
            distance(unit, step.target!) > 6))
      );
    });
    if (!stalled.length) return;
    orders.splice(0, orders.length, ...fieldOrders(view, step, stalled));
  }
  for (const order of orders) {
    const reserve = saving(view, plan.rules, order);
    if (reserve) {
      step.status = 'saving';
      step.reason = reserve;
      delete step.refused;
      return;
    }
    const error = send(order);
    if (error) {
      step.status = 'retrying';
      step.reason = error.replace(/^You need /, 'We need ');
      if (step.refused === undefined) {
        step.refused = view.tick;
        report(plan, step, step.reason);
      } else if (view.tick - step.refused >= 30) {
        step.status = 'skipped';
        report(plan, step, `Giving up after 30 seconds. ${step.reason}`);
      }
      return;
    }
  }
  step.status = 'running';
  step.sent = true;
  delete step.refused;
  delete step.reason;
}

export function stepPlan(year: Year, side: Side, plan: PlanState, issue: Send) {
  if (year.winner || plan.ask || plan.side !== side) return;
  let view = senses(year, side);
  const send = (order: YearOrder) => {
    const error = issue(year, side, order);
    if (error) return error;
    if (order.type === 'field' && order.stance === 'back') {
      const ids = year.units
        .filter((unit) => unit.side === side && order.ids.includes(unit.id) && unit.repeat)
        .map((unit) => unit.id);
      if (ids.length) {
        const confirmation = issue(year, side, { ...order, ids });
        if (confirmation) return confirmation;
      }
    }
    view = senses(year, side);
    return null;
  };
  for (const step of plan.steps) {
    if (ended(step)) continue;
    runStep(view, plan, step, send);
    if (step.status === 'running' && meets(view, plan, step, step.until)) finish(plan, step);
  }
  plan.word = false;
  if (!plan.rules.some((rule) => rule.rule === 'keep_safe' || rule.rule === 'retreat_hurt')) return;
  const ids = view.own
    .filter(
      (unit) =>
        unit.stance !== 'back' &&
        plan.rules.some(
          (rule) =>
            (rule.rule === 'retreat_hurt' && unit.hp < 100 / 3) ||
            (rule.rule === 'keep_safe' &&
              matches(unit, rule.troop) &&
              unit.hp < 50 &&
              nearby(view, unit, 6)),
        ),
    )
    .map((unit) => unit.id);
  if (ids.length) send({ type: 'field', ids, stance: 'back', pos: keeps[side] });
}
