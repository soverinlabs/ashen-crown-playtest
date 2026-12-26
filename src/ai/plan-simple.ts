import { preview, type Fact, type PlanRule, type PlanStep, type Reading, type Who } from '../sim/plan';
import type { Kind, State } from '../sim/types';

const NUM: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
};
const now = (): Fact => ({ fact: 'now' });
const done = (): Fact => ({ fact: 'done' });
const never = (): Fact => ({ fact: 'never' });

function amount(word: string | undefined) {
  if (!word) return;
  if (NUM[word] != null) return NUM[word];
  const n = Number(word);
  return Number.isFinite(n) ? n : undefined;
}
function norm(text: string) {
  return text
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/[^a-z0-9'% ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PLACES: [RegExp, string][] = [
  [/\beast mine\b/, 'east-mine'],
  [/\bwest mine\b/, 'west-mine'],
  [/\bpine mill\b/, 'pine-mill'],
  [/\breed mill\b/, 'reed-mill'],
  [/\belm mill\b/, 'elm-mill'],
  [/\bfir mill\b/, 'fir-mill'],
  [/\bsalt pit\b/, 'salt-pit'],
  [/\bchalk pit\b/, 'chalk-pit'],
  [/\bslate pit\b/, 'slate-pit'],
  [/\bglass pit\b/, 'glass-pit'],
  [/\bdusk keep\b|\bher keep\b|\bthe enemy keep\b/, 'dusk'],
  [/\bdawn keep\b|\bour keep\b|\bmy keep\b|\bthe keep\b|\bhome\b/, 'dawn'],
  [/\bglasscourt\b/, 'glasscourt'],
  [/\bsaltmere\b/, 'saltmere'],
  [/\bredreach\b/, 'redreach'],
  [/\bhighmere\b/, 'highmere'],
  [/\belderfen\b/, 'elderfen'],
  [/\bthe middle\b|\bmiddle\b/, 'middle'],
  [/\bthe east\b|\beast\b/, 'east'],
  [/\bthe west\b|\bwest\b/, 'west'],
  [/\bthe north\b|\bnorth\b/, 'north'],
  [/\bthe south\b|\bsouth\b/, 'south'],
];
function findPlace(text: string) {
  if (/\bthis ground\b|\bhere\b|\bthis spot\b/.test(text)) return 'here';
  for (const [re, id] of PLACES) if (re.test(text)) return id;
  if (/\bthe seat\b|\bthe capital\b/.test(text)) return 'nearest-seat';
  return undefined;
}
function kindOf(text: string): Kind | undefined {
  if (/\bstonebinder/.test(text) || /\bwardens?\b/.test(text)) return 'warden';
  if (/\bkiln/.test(text)) return 'kiln';
  if (/\bmoths?\b/.test(text) || /\blantern/.test(text)) return 'moth';
  if (/\bcommander\b/.test(text)) return 'commander';
  return undefined;
}
function whoFor(text: string, kind?: Kind): Who {
  if (/\bone moth\b|\ba moth\b|\bthe moth\b/.test(text)) return 'one-moth';
  if (/\bone stonebinder\b|\bone squad\b/.test(text)) return 'one-warden';
  if (/\beveryone else\b|\beveryone not\b/.test(text)) return 'fighters';
  if (/\bthe garrison\b|\bsome squads\b/.test(text)) return 'garrison';
  if (kind === 'moth' && /\bmoths\b/.test(text)) return 'moths';
  if (kind === 'kiln' || /\bkilns\b|\bkiln crews\b/.test(text)) return 'kilns';
  if (kind === 'warden' || /\bstonebinders\b/.test(text)) return 'wardens';
  if (/\bcommander\b/.test(text) && !/\beveryone\b/.test(text)) return 'commander';
  if (/\beveryone but the commander\b|\bexcept the commander\b/.test(text)) return 'except-commander';
  return 'everyone';
}
function untilFact(text: string): Fact {
  const capitals = text.match(/(\d+|one|two|three|four|five) capitals/);
  if (capitals) return { fact: 'capitals', side: 'player', cmp: '>=', n: amount(capitals[1]) ?? 3 };
  if (/three kingdoms|3 kingdoms|own three|hold three|we've got three|we have three/.test(text))
    return { fact: 'capitals', side: 'player', cmp: '>=', n: 3 };
  const got = text.match(/(?:until|once|when) (?:we |we've |i )?(?:own|have|got|hold) ([a-z]+)/);
  if (got) {
    const place = findPlace(got[1]);
    if (place && place !== 'here') return { fact: 'holds', side: 'player', place };
  }
  if (/full 45|45 seconds/.test(text) && /clock|kingdoms|hold/.test(text))
    return { fact: 'clock-held', seconds: 45 };
  if (/peace ends|truce ends/.test(text)) return { fact: 'treaty', active: false, edge: true };
  if (/wounded/.test(text) && /home|gone home|fallen back/.test(text)) return { fact: 'wounded-home' };
  if (/bunched|clump|clumped/.test(text)) return { fact: 'cluster', n: 2, within: 4 };
  if (/army shows|shows up|arrives|her army/.test(text))
    return { fact: 'enemies-near', place: 'army', within: 14, cmp: '>=', n: 3 };
  if (/can afford a capital/.test(text)) return { fact: 'afford', side: 'enemy' };
  const count = text.match(/until (?:i |we )?(?:have|got) (\d+|one|two|three|four|five)/);
  if (count) {
    const kind = kindOf(text);
    if (kind && kind !== 'commander')
      return { fact: 'squads', kind, cmp: '>=', n: amount(count[1]) ?? 1 };
  }
  if (/camp falls|camp is lost|if the camp falls/.test(text)) return { fact: 'camp-lost' };
  return done();
}

let seq = 0;
function step(partial: Omit<PlanStep, 'id' | 'ifFail'> & { ifFail?: PlanStep['ifFail'] }): PlanStep {
  seq += 1;
  return { ifFail: 'ask', ...partial, id: 's' + seq };
}

function finish(steps: PlanStep[], rules: PlanRule[], cannot: string[] = [], unclear: string[] = []): Reading {
  const reading = {
    steps,
    rules: dedupe(rules),
    cannot,
    unclear,
    sure: unclear.length === 0,
    lines: [] as string[],
  };
  reading.lines = preview({ sites: [] } as unknown as State, reading);
  return reading;
}

function pullRules(text: string, rules: PlanRule[]) {
  if (/don't chase|do not chase|without a fight|don't get dragged|do not get dragged|not get dragged/.test(text))
    rules.push({ rule: 'dont-chase', who: 'everyone' });
  if (
    /don't risk the commander|do not risk the commander|commander must survive|protect the commander|keep the commander safe|commander has to survive/.test(
      text,
    )
  )
    rules.push({ rule: 'keep-safe', who: 'commander' });
  if (/under half|below half|half health/.test(text)) rules.push({ rule: 'retreat-hurt', fraction: 0.5 });
  if (/win by the keep|stay off the 45|off the clock|stay off the capitals/.test(text))
    rules.push({ rule: 'no-seats' });
  if (/leave the mills|leave the pits|mills and pits/.test(text)) {
    const place = findPlace(text);
    if (place && !['east', 'west', 'north', 'south', 'here', 'middle'].includes(place))
      rules.push({ rule: 'leave-district', place });
  }
  if (/kiln crews before|kilns first|kiln crews first|kill her kiln/.test(text))
    rules.push({ rule: 'focus', kind: 'kiln' });
  if (/not on a market|not a market|don't build a market|do not open a market/.test(text))
    rules.push({ rule: 'no-market' });
  const gold = text.match(/(?:lock|keep|save|reserve|hold back) (\d+) gold(?: and (\d+) timber)?/);
  if (gold)
    rules.push({
      rule: 'keep-back',
      gold: Number(gold[1]),
      timber: gold[2] ? Number(gold[2]) : 0,
      stone: 0,
    });
}

/** Fixed patterns for when the letter council is not running. Not a learned reader. */
export function readSimple(text: string): Reading {
  seq = 0;
  const raw = norm(text);
  if (!raw) return finish([], [], [], ['unknown']);
  if (/\bsee the east\b|\bscout the\b|\blook before\b/.test(raw) || (/before i send/.test(raw) && /\bsee\b/.test(raw)))
    return finish([], [], ['no-fog']);
  if (/make her think|feint|coming from the north|pretend the army/.test(raw))
    return finish([], [], ['no-feint']);
  if (/wounded/.test(raw) && /healthy/.test(raw)) return finish([], [], ['trade-first']);
  if (/all six|in front of all/.test(raw)) return finish([], [], ['public-cannot-bind']);
  if (/redreach's|his stonebinders|have redreach/.test(raw)) return finish([], [], ['court-stands']);
  if (/stop the fighting/.test(raw) && /everywhere else/.test(raw)) return finish([], [], ['no-local-truce']);
  if (/she stops/.test(raw) || (/while i hold/.test(raw) && /stops training|stop training/.test(raw)))
    return finish([], [], ['ban-while-i-hold']);
  if (/next battle/.test(raw)) return finish([], [], ['no-next-battle']);
  if (/this mill/.test(raw)) return finish([], [], [], ['which-mill']);
  if (/this squad/.test(raw)) return finish([], [], [], ['which-squad']);

  const rules: PlanRule[] = [];
  pullRules(raw, rules);

  if (/moths? take/.test(raw) && /kiln/.test(raw) && /stonebinder/.test(raw) && /camp/.test(raw))
    return finish([], [...rules, { rule: 'jobs' }]);

  const promise = raw.match(/leave ([a-z0-9 ]+?) unclaimed for (\d+) seconds?/);
  if (promise) {
    const place = findPlace(promise[1]);
    if (!place) return finish([], rules, [], ['which-seat']);
    return finish(
      [step({ who: 'everyone', do: 'promise', place, seconds: Number(promise[2]), start: now(), until: done() })],
      rules,
    );
  }
  const pay = raw.match(
    /pay her (\d+) gold every (\d+) seconds? (\d+|one|two|three|four|five|six) times?(?: but only)? while i (?:still )?hold ([a-z]+)/,
  );
  if (pay) {
    const place = findPlace(pay[4]);
    if (!place) return finish([], rules, [], ['which-seat']);
    return finish(
      [
        step({
          who: 'everyone',
          do: 'pay',
          place,
          count: Number(pay[1]),
          every: Number(pay[2]),
          times: amount(pay[3]) ?? 1,
          start: now(),
          until: done(),
        }),
      ],
      rules,
    );
  }
  if (/ask the ruler|what he saw|what she saw|what did he see/.test(raw)) {
    const place = findPlace(raw) ?? 'redreach';
    return finish(
      [step({ who: 'everyone', do: 'ask', place, ruler: place, start: now(), until: done() })],
      rules,
    );
  }
  if (/tell me before/.test(raw) && /afford/.test(raw))
    return finish(
      [step({ who: 'everyone', do: 'alert', start: { fact: 'afford', side: 'enemy' }, until: done() })],
      rules,
    );
  if (/moth/.test(raw) && /clock/.test(raw) && /arrive|arrives|as the/.test(raw))
    return finish([step({ who: 'everyone', do: 'sync-moth', start: now(), until: done() })], rules);
  if (/make peace|a peace|the peace/.test(raw) && /break it|break the/.test(raw))
    return finish(
      [
        step({ who: 'everyone', do: 'truce', start: now(), until: { fact: 'treaty', active: true } }),
        step({
          who: 'wardens',
          do: 'break-truce',
          place: 'dusk',
          start: { fact: 'army-left' },
          until: done(),
          after: 's1',
        }),
      ],
      rules,
    );

  if (/foundry if stone|if stone is short otherwise a market|stone is short otherwise/.test(raw))
    return finish(
      [
        step({
          who: 'everyone',
          do: 'charter',
          charter: 'if-stone-short',
          start: now(),
          until: never(),
        }),
      ],
      rules,
    );
  if (/raise a camp|build a camp|field camp/.test(raw))
    return finish(
      [step({ who: 'wardens', do: 'camp', start: now(), until: done() })],
      rules,
    );
  if (/supply drop|supply cache|the drop/.test(raw) && /kiln/.test(raw))
    return finish(
      [
        step({
          who: 'everyone',
          do: 'recruit',
          kind: 'kiln',
          start: { fact: 'cache' },
          until: { fact: 'squads', kind: 'kiln', cmp: '>=', n: 2 },
        }),
      ],
      [...rules, { rule: 'no-market' }],
    );
  if (/new squads/.test(raw) && /camp/.test(raw))
    return finish(
      [
        step({
          who: 'everyone',
          do: 'rally',
          place: 'camp',
          start: now(),
          until: never(),
        }),
      ],
      rules,
    );
  if (/leave one squad|one squad on a capital|so she cannot buy|so she can't buy/.test(raw))
    return finish(
      [
        step({
          who: 'one-warden',
          do: 'hold',
          place: 'buy-seat',
          start: now(),
          until: never(),
        }),
      ],
      [...rules, { rule: 'dont-chase', who: 'one-warden' }],
    );
  if (/one moth|a moth/.test(raw) && /bring it home|bring them home/.test(raw)) {
    const place = findPlace(raw.replace(/\bhome\b/g, '')) ?? 'east-mine';
    const recruit = step({
      who: 'everyone',
      do: 'recruit',
      kind: 'moth',
      count: 1,
      start: now(),
      until: { fact: 'squads', kind: 'moth', cmp: '>=', n: 1 },
    });
    const go = step({
      who: 'one-moth',
      do: 'move',
      place,
      start: now(),
      until: done(),
      after: recruit.id,
    });
    const back = step({
      who: 'one-moth',
      do: 'move',
      place: 'dawn',
      start: now(),
      until: done(),
      after: go.id,
    });
    return finish([recruit, go, back], rules);
  }
  if (/hold the three|three kingdoms for/.test(raw))
    return finish(
      [
        step({
          who: 'garrison',
          do: 'hold',
          place: 'here',
          start: { fact: 'clock' },
          until: { fact: 'clock-held', seconds: 45 },
        }),
        step({
          who: 'fighters',
          do: 'attack',
          place: 'dusk',
          start: { fact: 'clock' },
          until: { fact: 'clock-held', seconds: 45 },
        }),
      ],
      [...rules, { rule: 'dont-chase', who: 'garrison' }],
    );

  const train = raw.match(
    /train (\w+).*until (?:i |we )?(?:have|got) (\d+|one|two|three|four|five).*then train (\w+)/,
  );
  if (train) {
    const first = kindOf(train[1]);
    const second = kindOf(train[3]);
    const n = amount(train[2]) ?? 3;
    if (first && second)
      return finish(
        [
          step({
            who: 'everyone',
            do: 'recruit',
            kind: first,
            count: n,
            start: now(),
            until: { fact: 'squads', kind: first, cmp: '>=', n },
          }),
          step({
            who: 'everyone',
            do: 'recruit',
            kind: second,
            start: now(),
            until: never(),
            after: 's1',
          }),
        ],
        rules,
      );
  }

  if (rules.some((rule) => rule.rule === 'keep-back') && /spend the rest|on troops|on soldiers/.test(raw))
    return finish(
      [step({ who: 'everyone', do: 'recruit', kind: 'warden', start: now(), until: never() })],
      rules,
    );
  if (rules.some((rule) => rule.rule === 'retreat-hurt') && !/hold|attack|send|take|train/.test(raw.replace(/send it home|send them home/g, '')))
    return finish([], rules);

  const clauses = raw
    .split(/\bthen\b|\band then\b/)
    .map((part) => part.trim())
    .filter(Boolean);
  const steps: PlanStep[] = [];
  let previous: string | undefined;
  for (const [index, clause] of clauses.entries()) {
    const built = clauseStep(clause, index > 0);
    if (!built) continue;
    if (previous) built.after = previous;
    steps.push(built);
    previous = built.id;
  }
  if (!steps.length && !rules.length) return finish([], [], [], ['unknown']);
  return finish(steps, dedupe(rules));
}

function dedupe(rules: PlanRule[]) {
  const seen = new Set<string>();
  return rules.filter((rule) => {
    const key = JSON.stringify(rule);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function clauseStep(clause: string, follow: boolean): PlanStep | null {
  const place = findPlace(clause);
  const kind = kindOf(clause);
  const who = whoFor(clause, kind);
  const start: Fact = /when |as soon as |the moment /.test(clause) ? untilFact(clause) : now();
  const until = /until |for the full |for \d+ seconds/.test(clause) ? untilFact(clause) : done();
  if (/hold this ground|hold here|hold and shoot|shoot and do not chase|shoot, and do not/.test(clause) || (/hold/.test(clause) && /this ground|shoot/.test(clause) && !place))
    return step({ who: 'everyone', do: 'hold', place: 'here', start: now(), until: until.fact === 'done' ? never() : until });
  if (/^hold\b|\bhold the\b|\bhold /.test(clause) && (place || /ground/.test(clause)))
    return step({
      who,
      do: 'hold',
      place: place ?? 'here',
      start: now(),
      until: until.fact === 'done' ? never() : until,
    });
  if (/fall back|pull back|come home|go home|send them home|retreat/.test(clause))
    return step({
      who,
      do: 'move',
      place: 'dawn',
      start: start.fact === 'now' && /when /.test(clause) ? untilFact(clause) : start,
      until: done(),
    });
  if (/step off/.test(clause))
    return step({
      who: 'everyone',
      do: 'attack',
      place: 'dusk',
      start: { fact: 'wounded-home' },
      until: done(),
    });
  if (/push through|push on|move out/.test(clause))
    return step({
      who,
      do: 'attack',
      place: place === 'dawn' ? 'middle' : place ?? 'middle',
      start: now(),
      until: done(),
    });
  if (/break |destroy |siege /.test(clause) && (place === 'dusk' || /keep/.test(clause)))
    return step({ who: 'wardens', do: 'attack', place: place === 'dawn' ? 'dusk' : place ?? 'dusk', start: now(), until: never() });
  if (/win by the keep/.test(clause))
    return step({ who: 'wardens', do: 'attack', place: 'dusk', start: now(), until: never() });
  if (/take |capture |claim /.test(clause) && place)
    return step({ who, do: 'capture', place, start: /peace ends|when /.test(clause) ? untilFact(clause) : now(), until: { fact: 'holds', side: 'player', place: place === 'middle' ? 'glasscourt' : place } });
  if (/kill her kiln|kiln crews before|focus/.test(clause))
    return step({ who: 'everyone', do: 'attack', place: 'enemy-kiln', start: now(), until: never() });
  if (/only when/.test(clause) && /kiln/.test(clause))
    return step({
      who: 'kilns',
      do: 'attack',
      place: 'cluster',
      start: { fact: 'cluster', n: 2, within: 4 },
      until: { fact: 'spread' },
    });
  if (/send |bring it home|bring them home|and home|march /.test(clause)) {
    const home = /bring it home|bring them home|and home|then home|back home/.test(clause);
    if (home && /moth/.test(clause)) {
      const target = findPlace(clause.replace(/home/g, '')) ?? 'east-mine';
      const first = step({
        who: 'one-moth',
        do: 'move',
        place: target,
        start: { fact: 'squads', kind: 'moth', cmp: '>=', n: 1 },
        until: done(),
      });
      return first;
    }
    if (place)
      return step({
        who,
        do: /without a fight|don't fight|do not fight/.test(clause) ? 'move' : 'attack',
        place,
        start: now(),
        until: done(),
      });
  }
  if (/walk |go to |go east|move /.test(clause) && (place || /\beast\b|\bwest\b/.test(clause)))
    return step({
      who,
      do: /count as an attack|isn't an attack|not an attack|don't let that walk/.test(clause) ? 'move' : /attack/.test(clause) ? 'attack' : 'move',
      place: place ?? 'east',
      start: now(),
      until: done(),
    });
  if (/train |recruit /.test(clause) && kind && kind !== 'commander') {
    const n = amount(clause.match(/(\d+|one|two|three|four|five)/)?.[1]);
    return step({
      who: 'everyone',
      do: 'recruit',
      kind,
      ...(n ? { count: n } : {}),
      start: now(),
      until: n ? { fact: 'squads', kind, cmp: '>=', n } : never(),
    });
  }
  if (follow && (place || /fight|attack|home|keep/.test(clause)))
    return step({
      who,
      do: /home|keep|fall|back/.test(clause) ? 'move' : 'attack',
      place: /home|our keep|the keep|back/.test(clause) ? 'dawn' : place ?? 'dusk',
      start: now(),
      until: /clock|45/.test(clause) ? untilFact(clause) : done(),
    });
  return null;
}

