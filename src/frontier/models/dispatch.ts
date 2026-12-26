import type { Senses } from '../../brain';
import { startPlan, stepPlan, type PlanState } from '../../brain/carry2';
import {
  CAPTAINS,
  names,
  parse,
  plain,
  valid,
  type Condition,
  type Troop,
} from '../../brain/plan2';
import { captains, keeps, mills, troops } from '../../sim/year';
import { distance } from '../../sim/data';
import type { SimBridge } from '../sim';
import { address, banner, movement, split, type Binding, type Choice } from './address';
import { groundAt } from './relic';
import { timeOf } from './field';
import { written, type Provider } from './provider';

export function recipients(view: Senses, troop: Troop, binding?: Binding) {
  return view.own.filter((unit) => {
    const leader = CAPTAINS[unit.army];
    const kind = troops[unit.kind].name.toLowerCase();
    return (
      (!binding?.id || unit.id === binding.id) &&
      (!binding?.kind || unit.kind === binding.kind) &&
      (troop === 'everyone' || troop === leader || troop === kind || troop === `${leader}_${kind}`)
    );
  });
}

const labels = {
  ...names,
  north_crossing: 'North Bridge',
  south_crossing: 'South Bridge',
  home: 'Ardea Keep',
  her_keep: 'Pharah Keep',
};
function placeName(view: Senses, key: keyof typeof labels) {
  return view.seats.find((site) => site.id === key)?.name ?? labels[key];
}
const fixedPoints: Record<string, { x: number; z: number }> = {
  home: keeps.player,
  her_keep: keeps.enemy,
  our_mill: mills.player,
  north_crossing: { x: 0, z: -14 },
  south_crossing: { x: 0, z: 14 },
};

function watchAt(view: Senses, condition: Condition) {
  if (condition.fact === 'we_hold' || condition.fact === 'she_holds') {
    const seat = view.seats.find((site) => site.id === condition.place);
    const ours = condition.fact === 'we_hold';
    const label = `${placeName(view, condition.place)} sworn to ${ours ? 'Ardea' : 'Pharah'}`;
    return {
      label,
      proof: seat?.oath === (ours ? 'player' : 'enemy') ? `Public oath · ${label}` : '',
    };
  }
  if (condition.fact !== 'enemies_at' && condition.fact !== 'home_attacked') return;
  const home = condition.fact === 'home_attacked';
  const key = 'place' in condition ? condition.place : 'home';
  const spot = fixedPoints[key] ?? view.seats.find((site) => site.id === key);
  const label = `Sight of enemies near ${placeName(view, key)}`;
  const foe = spot && view.foes.find((unit) => distance(unit, spot) <= (home ? 12 : 8));
  const observer =
    foe &&
    view.own.find((unit) =>
      view.view.some(
        (eye) => eye.x === unit.x && eye.z === unit.z && distance(eye, foe) <= eye.radius,
      ),
    );
  const who = observer
    ? `${captains[observer.army].name}’s ${troops[observer.kind].name}`
    : 'Ardea’s watch';
  return {
    label,
    proof: foe ? `${who} sighted enemy ${troops[foe.kind].name} near ${placeName(view, key)}` : '',
  };
}
type Draft = { text: string; bindings?: Binding[] };
type Reading = {
  trained: boolean;
  ask?: string;
  draft?: Draft;
  choices?: Choice[];
  index?: number;
  local?: boolean;
  retryWritten?: boolean;
};

export async function interpret(
  view: Senses,
  words: string,
  reader: Provider,
  byHand = false,
): Promise<Reading> {
  const clauses = split(words);
  const parts = clauses.map((clause) => address(view, clause));
  for (const [index, part] of parts.entries()) {
    if (part.ask) return { trained: false, ask: part.ask, choices: part.choices, index };
  }
  const line = { kind: 'order' as const, words: parts.map((part) => part.phrase).join(', then ') };
  const exact = written(line);
  const { text, trained } = byHand ? { text: exact, trained: false } : await reader.read(line);
  const reject = (ask: string): Reading => ({ trained, ask });
  const uncertain = 'No order sent. Name a captain, action and place. Try “Bran, hold Nysa”.';
  if (!exact) {
    if (valid(text) && parse(text).ask) return reject(parse(text).ask!);
    if (/\b(hold|take|press|march|attack)\b/i.test(words))
      return reject(
        'No order sent. Name a captain and place for each step. Try “Bran, hold Nysa, then Bran, hold North Bridge”.',
      );
    return reject(uncertain);
  }
  const expected = parse(exact).steps;
  const actual = valid(text) && text.endsWith('\nend') ? parse(text) : undefined;
  const agree =
    actual &&
    !actual.rules.length &&
    expected.length === actual.steps.length &&
    expected.every((step, index) => {
      const got = actual.steps[index];
      if (step.kind !== 'field' || got.kind !== 'field')
        return JSON.stringify(got) === JSON.stringify(step);
      return (
        got.troop === step.troop &&
        got.place === step.place &&
        JSON.stringify(got.start) === JSON.stringify(step.start) &&
        JSON.stringify(got.until) === JSON.stringify(step.until) &&
        (got.stance === step.stance ||
          /^(take|march to|to)$/i.test(clauses[index].match(movement)?.[0] ?? ''))
      );
    });
  if (!agree)
    return {
      trained,
      retryWritten: trained,
      ask: 'The reading changed your instructions. Check the captain, stance and trigger.',
    };
  const index = parts.findIndex((part) =>
    /^(take|march to|to)$/i.test(part.phrase.match(movement)?.[0] ?? ''),
  );
  if (index !== -1) {
    const place = parts[index].binding.village ? 'the farm' : 'there';
    return {
      trained,
      local: true,
      index,
      ask: `Stay at ${place}, or chase them off?`,
      choices: [
        { label: 'Hold · stand there', words: clauses[index].replace(movement, 'hold') },
        { label: 'Press · may pursue', words: clauses[index].replace(movement, 'press') },
      ],
    };
  }
  const bindings = parts.map((part) => part.binding);
  return {
    trained,
    local: bindings.some((item) => item.village || item.kind || item.ground),
    draft: { text, bindings },
  };
}

export function preview(view: Senses, draft: Draft) {
  const { steps } = parse(draft.text);
  const lines = plain(draft.text)
    .replaceAll(', straight away', '')
    .replaceAll('when the player gives the word', 'on your word')
    .replaceAll('until the player says otherwise', 'until your word')
    .replaceAll(', after the step above', '')
    .split('\n');
  const seals = steps.map((step, index) => {
    const binding = draft.bindings?.[index];
    const village = view.villages?.find((site) => site.id === binding?.village);
    const key = step.kind === 'field' ? step.place : 'court' in step ? step.court : undefined;
    const watch = watchAt(view, step.start);
    const ground = binding?.ground && groundAt(view, binding.ground);
    const target = binding?.ground
      ? ground
      : binding?.village
        ? village
        : key
          ? (fixedPoints[key] ?? view.seats.find((site) => site.id === key))
          : undefined;
    const place = ground?.name ?? village?.name ?? (key ? placeName(view, key) : '');
    const units = step.kind === 'field' ? recipients(view, step.troop, binding) : [];
    const ids = units.map((unit) => unit.id);
    const company = units.map((unit) => `${unit.army}:${banner(unit)}`);
    const pos = target && { x: target.x, z: target.z };
    const missing = (!!binding?.village && !village) || (!!binding?.ground && !ground);
    const commitment =
      watch && units.map((unit) => [unit.stance, unit.goal, unit.pending, unit.repeat]);
    if (step.kind === 'field') {
      const who = binding?.kind
        ? `${step.troop.split('_')[0]}’s ${binding.id && units[0] ? banner(units[0]) : troops[binding.kind].name}`
        : '';
      if (watch) lines[index] = lines[index].split(', ')[0];
      lines[index] = lines[index]
        .replaceAll(names[step.place], place)
        .replace(/ and (his|her) company:/, ':');
      if (who) lines[index] = lines[index].replace(/^[^:]+/, who[0].toUpperCase() + who.slice(1));
      lines[index] += ` · ${ids.length}\u00a0regiment${ids.length === 1 ? '' : 's'}`;
      if (watch)
        lines[index] +=
          `\nWatch · ${watch.label}${watch.proof ? ' · Already true. Send acts now.' : ''}`;
    } else if (step.kind === 'realm' && step.deal === 'build_tower') {
      lines[index] = lines[index].replace(/^[^,]+/, `Watchtower · ${place}`);
    }
    if (step.start.fact === 'next') lines[index] = 'Then ' + lines[index];
    return {
      ids,
      watch,
      company,
      pos,
      place,
      owner: village?.owner,
      empty: missing || (!!key && !pos) || (step.kind === 'field' && !ids.length),
      signature: JSON.stringify([company, pos, place, ground, commitment]),
    };
  });
  return {
    text: draft.text,
    bindings: draft.bindings,
    lines,
    seals,
    destinations: seals.map((seal) => seal.place),
    signature: JSON.stringify(seals.map((seal) => seal.signature)),
    empty: seals.some((seal) => seal.empty),
  };
}

export type Proposal = ReturnType<typeof preview>;
export type Dispatch = Proposal & {
  plan: PlanState;
  changed?: { index: number; message: string };
  claims: string[];
  receipts: string[];
  cursor: number;
};

export function confirm(sim: SimBridge, proposal: Proposal): Dispatch {
  const fresh = preview(sim.senses(), proposal);
  if (
    fresh.seals.some((seal, index) => !!seal.watch?.proof !== !!proposal.seals[index].watch?.proof)
  )
    throw Error('The watch changed. Read it again before sending.');
  if (fresh.empty || fresh.signature !== proposal.signature)
    throw Error('The company or destination changed. Read the order again.');
  const plan = startPlan(sim.year, 'player', fresh.text);
  for (const [index, step] of plan.steps.entries())
    if (step.kind === 'field') step.ids = fresh.seals[index].ids;
  return { ...fresh, plan, claims: [], receipts: [], cursor: sim.year.journal.length };
}

export function remaining(dispatch: Dispatch) {
  return (
    dispatch.bindings
      ?.filter((_, index) => {
        const step = dispatch.plan.steps[index];
        return !step.sent && ['waiting', 'retrying', 'saving'].includes(step.status);
      })
      .map((item) => item.words)
      .join(', then ') ?? ''
  );
}

export function execute(sim: SimBridge, dispatch: Dispatch, view = sim.senses()) {
  const { plan, seals } = dispatch;
  if (dispatch.changed) {
    plan.word = false;
    return;
  }
  const fresh = preview(view, dispatch);
  for (const [index, step] of plan.steps.entries()) {
    const old = seals[index];
    const next = fresh.seals[index];
    if (!step.sent) old.owner = next.owner;
    if (step.sent && old.owner !== next.owner && next.owner !== undefined) {
      old.owner = next.owner;
      dispatch.claims[index] =
        next.owner === 'player'
          ? 'Claimed by Ardea'
          : next.owner === 'enemy'
            ? 'Taken by Pharah'
            : 'Free again';
    }
    const redirected =
      old.watch &&
      sim.year.journal
        .slice(dispatch.cursor)
        .some(
          ({ side, command }) =>
            side === 'player' &&
            command.type === 'field' &&
            command.ids.some((id) => old.ids.includes(id)),
        );
    if (
      step.sent ||
      !['waiting', 'saving', 'retrying'].includes(step.status) ||
      (old.signature === next.signature && !redirected)
    )
      continue;
    const difference = (left: string[], right: string[]) =>
      left
        .filter((item) => !right.includes(item))
        .map((item) => item.slice(2))
        .join(', ');
    const added = difference(next.company, old.company);
    const lost = difference(old.company, next.company);
    const change = [added && `joined: ${added}`, lost && `left: ${lost}`]
      .filter(Boolean)
      .join('; ');
    dispatch.changed = {
      index,
      message: `Step ${index + 1} paused · ${old.place}\n${change ? `${old.ids.length} → ${next.ids.length} · ${change}` : old.watch ? 'The route or commitment changed.' : 'The destination changed.'}`,
    };
    plan.word = false;
    return;
  }
  if (plan.steps.every((step) => ['done', 'skipped', 'failed'].includes(step.status))) return;
  stepPlan(sim.year, 'player', plan, (_year, _side, order) => {
    if (order.type === 'field') {
      const index = plan.steps.findIndex((step) => step.target === order.pos);
      const step = plan.steps[index];
      const seal = seals[index];
      if (!step || !seal || order.ids.some((id) => !seal.ids.includes(id)))
        return 'The sealed banner changed.';
      if (seal.pos && step.target) Object.assign(step.target, seal.pos);
    }
    return sim.order(order);
  });
  dispatch.cursor = sim.year.journal.length;
  for (const [index, step] of plan.steps.entries()) {
    const proof = fresh.seals[index].watch?.proof;
    if (step.started === view.tick && proof && !dispatch.receipts[index])
      dispatch.receipts[index] = `${timeOf(view.tick)} · ${proof}`;
  }
}

export function gates({ plan, lines }: Dispatch, tick = plan.given) {
  let previousEnds = false;
  return plan.steps.flatMap((step, index) => {
    const start =
      step.status === 'waiting' &&
      (step.start.fact === 'my_word' || (previousEnds && step.start.fact === 'next'));
    const end =
      ['running', 'retrying', 'saving'].includes(step.status) &&
      step.until.fact === 'my_word' &&
      !(step.start.fact === 'my_word' && step.started === tick);
    previousEnds = end;
    if (!start && !end) return [];
    const action = lines[index]
      .replace(/^Then /, '')
      .replace(/, ((on|until) your word|after the step above)/g, '');
    return [{ index, label: `${start ? 'Start' : 'End'} ${index + 1} · ${action}` }];
  });
}
