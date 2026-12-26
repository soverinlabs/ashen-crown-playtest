import type { Senses } from '../../brain';
import { KINDS } from '../../brain/plan2';
import { captains, troops, type Squad } from '../../sim/year';
import { watchClause } from './provider';
import { groundWords, type Ground } from './relic';

export type Binding = {
  village?: string;
  ground?: Ground;
  kind?: Squad['kind'];
  id?: string;
  words: string;
};
export type Choice = { label: string; words: string };
export const split = (words: string) =>
  words
    .trim()
    .replace(/[.!]$/, '')
    .split(/,?\s+then\s+/i)
    .map((part) =>
      part
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/^(send|move) /i, '')
        .replace(/^the /i, ''),
    );
const kinds = Object.keys(troops) as Squad['kind'][];
export function kindOf(name: string) {
  return kinds.find((kind) => [troops[kind].name.toLowerCase(), kind].includes(name.toLowerCase()));
}
export function banner(unit: Squad) {
  return `${troops[unit.kind].name} ${unit.id.replace(/^player/, '№')}`;
}
export function places(view: Senses) {
  return [...(view.villages ?? []), ...view.seats]
    .map((site) => site.name)
    .concat('North Bridge', 'South Bridge', 'Ardea Keep', 'Pharah Keep', 'our mill');
}

export function address(view: Senses, words: string) {
  const binding: Binding = { words };
  const choices: Choice[] = [];
  const watch = watchClause(words);
  const action = watch?.action ?? words;
  let phrase = action.replaceAll('’', "'").replace(/\b(north|south) bridge\b/gi, '$1 crossing');
  const ask = (question: string) => ({ ask: question, choices, binding, phrase });
  if (watch && !watch.token)
    return ask(
      'Watch for enemies at a court or bridge, a court’s oath, or danger at Ardea. A guess is not a sighting.',
    );
  const ground = groundWords(view, action);
  if (ground) {
    if ('ask' in ground) {
      for (const option of ground.choices)
        choices.push({ ...option, words: option.words + (watch?.suffix ?? '') });
      return ask(ground.ask);
    }
    binding.ground = ground.target;
    phrase = phrase.slice(0, ground.index) + 'our mill' + ground.tail;
  }
  const sites =
    view.villages?.filter((site) =>
      new RegExp(`\\b${site.name.replace(' ', '\\s*')}\\b`, 'i').test(action),
    ) ?? [];
  if (sites.length > 1) return ask('Which village first? Separate the orders with “then”.');
  if (sites.length) {
    binding.village = sites[0].id;
    phrase = phrase.replace(
      new RegExp(`\\b${sites[0].name.replace(' ', '\\s*')}\\b`, 'i'),
      'our mill',
    );
  }
  if (
    /\b(unless|except|if|provided|before|without|not|but|only when|once|after|when)\b/i.test(
      action,
    ) ||
    /\b(until|on my|wait for)\b/i.test(action.replace(/\b(on|until) my word$/i, ''))
  )
    return ask(
      'Which trigger? Write “on my word” to start or “until my word” to end. I can’t keep that condition.',
    );
  if (
    /\b(?:bridge|crossing|ford)\b/i.test(words) &&
    !/\b(?:north|south) (?:bridge|crossing|ford)\b/i.test(words)
  )
    return ask('North Bridge or South Bridge?');
  const leaders = captains.filter((leader) => new RegExp(`\\b${leader.name}\\b`, 'i').test(words));
  if (words.includes('_'))
    return ask('Which living banner? Write the captain and regiment by name.');
  if (leaders.length > 1) return ask('Whose banner? Give each captain a separate step.');
  const unnamed =
    /^(?:the )?([a-z]+)(?=,? (?:hold|take|press|attack|defend|fall back|march|to)\b)/i.exec(words);
  const requested = unnamed && kindOf(unnamed[1]);
  if (requested && unnamed) {
    const title = troops[requested].name;
    for (const unit of view.own.filter((unit) => unit.kind === requested)) {
      const leader = captains[unit.army].name;
      choices.push({
        label: `${leader} · ${banner(unit)}`,
        words: `${leader}’s ${banner(unit)}${words.slice(unnamed[0].length)}`,
      });
    }
    return ask(
      choices.length
        ? `Whose ${title} shall go?`
        : `No ${title} in the field. Which living banner?`,
    );
  }
  const match =
    /^(bran|nessa|tove)(?:'s |,? (?:only |send |take |have )?(?:your |the )?)([a-z]+)(?: [№#](\d+))?(?=,? (?:hold|press|take|attack|defend|fall back|march|to)\b)/i.exec(
      phrase,
    );
  const kind = match && kindOf(match[2]);
  if (match && !kind && /^(bran|nessa|tove)'s /i.test(phrase))
    return ask(`I don’t know the ${match[2]}. Which living banner should go?`);
  if (match && kind) {
    const army = captains.findIndex(
      (leader) => leader.name.toLowerCase() === match[1].toLowerCase(),
    );
    const leader = captains[army].name;
    const title = troops[kind].name;
    binding.kind = kind;
    if (match[3]) binding.id = `player${match[3]}`;
    const company = view.own.filter(
      (unit) => unit.army === army && unit.kind === kind && (!binding.id || binding.id === unit.id),
    );
    if (!company.length)
      return ask(
        `${leader} has no ${title}${match[3] ? ` №${match[3]}` : ''} to send. Which living banner?`,
      );
    if (company.length > 1) {
      for (const unit of company)
        choices.push({
          label: `${banner(unit)} · ${Math.ceil(unit.hp)}%`,
          words: `${leader}’s ${banner(unit)}${words.slice(match[0].length)}`,
        });
      return ask(`Which of ${leader}’s ${title}?`);
    }
    const known = KINDS.some((item) => item === title.toLowerCase());
    phrase = (known ? `${leader}'s ${title}` : leader) + phrase.slice(match[0].length);
  }
  return { ask: undefined, choices, binding, phrase: phrase + (watch?.suffix ?? '') };
}

export const movement = /\b(?:fall back to|march to|take|press|hold|attack|defend|to)\b/i;

export function amend(view: Senses, words: string, answer: string) {
  const watch = watchClause(words);
  let amended = watch?.action ?? words;
  const trigger = answer
    .replace(/[.!?]+$/, '')
    .replace(/^change (?:only )?(?:the )?(?:trigger|watch) to /i, '');
  if (/^(if|when) /i.test(trigger))
    return `${amended.replace(/,? (?:on|until) my word$/i, '')} ${trigger}`;
  const phrases = answer
    .replace(/[.!?]+$/, '')
    .replace(/^change only the place to /i, 'to ')
    .replace(/\s+(?=only (?:the )?\w+|(?:on|until) my word$)/gi, ', ');
  for (const part of phrases.split(/[.,;]+\s*/)) {
    const value = part.trim().replace(/^only (?:the )?/i, '');
    const name = places(view).find(
      (place) =>
        place.toLowerCase() ===
        value.replace(/^(?:to |at |change (?:only )?(?:the )?place to )/i, '').toLowerCase(),
    );
    const kind = kindOf(value);
    if (/^(stay|hold|press|chase(?: them off)?)$/i.test(value))
      amended = amended.replace(movement, /stay|hold/i.test(value) ? 'hold' : 'press');
    else if (name)
      amended = amended.replace(
        /\b(hold|take|press|attack|defend|fall back to|march to|(?:watch)?tower at|to) .+?(?=,? (?:on|until) my word$|$)/i,
        `$1 ${name}`,
      );
    else if (kind)
      amended = amended.replace(
        /^(bran|nessa|tove)(?:[’']s \w+(?: [№#]\d+)?)?/i,
        `$1’s ${troops[kind].name}`,
      );
    else if (/^(bran|nessa|tove)$/i.test(value))
      amended = amended.replace(/^(bran|nessa|tove)/i, value);
    else if (/^(on|until) my word$/i.test(value))
      amended = amended.replace(/(?:,? (?:on|until) my word)?$/i, ` ${value.toLowerCase()}`);
    else return;
  }
  const result = amended + (watch?.suffix ?? '');
  return result === words ? undefined : result;
}
