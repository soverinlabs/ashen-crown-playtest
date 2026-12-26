import { readFileSync, writeFileSync } from 'node:fs';
import { readPlan } from '../src/ai/plan-reader.ts';
import { readSimple } from '../src/ai/plan-simple.ts';
import { setInferBase } from '../src/ai/infer.ts';
import { command, step } from '../src/sim/engine.ts';
import { meaning, type Reading } from '../src/sim/plan.ts';
import { createState } from '../src/sim/state.ts';
import { distance } from '../src/sim/data.ts';
import type { State } from '../src/sim/types.ts';

type Row = {
  id: number;
  text: string;
  kind: string;
  expect: Pick<Reading, 'steps' | 'rules' | 'cannot' | 'unclear'>;
  must_ask: boolean;
};
const quiet = (seed = 5) => createState(seed, { ai: false, director: false });
const own = (s: State, id: string) => {
  const site = s.sites.find((t) => t.id === id);
  if (site) site.owner = 'player';
};
const unit = (s: State, side: 'player' | 'enemy', kind: string) =>
  s.units.find((u) => u.side === side && u.kind === kind)!;
function accept(s: State, text: string) {
  const reading = readSimple(text);
  command(s, 'player', { type: 'plan', text, steps: reading.steps, rules: reading.rules });
  return s;
}
function spoke(s: State) {
  return s.events.some(
    (e) =>
      e.type === 'captain' &&
      e.text !== "We'll follow that." &&
      e.text !== "We'll follow that, and drop the plan we had." &&
      e.text !== 'That step is cancelled.',
  );
}
const near = (s: State, id: string, who: (u: State['units'][number]) => boolean, within: number) => {
  const site = s.sites.find((t) => t.id === id)!;
  return s.units.some((u) => who(u) && u.hp > 0 && distance(u, site) <= within);
};

const carried: Record<number, (text: string) => boolean> = {
  2: (text) => {
    const s = accept(quiet(), text);
    s.gold.player = 400;
    s.timber.player = 80;
    let sawMine = false;
    const mine = s.sites.find((t) => t.id === 'east-mine')!;
    for (let i = 0; i < 700; i++) {
      step(s);
      if (s.units.some((u) => u.kind === 'moth' && u.side === 'player' && distance(u, mine) < 6))
        sawMine = true;
    }
    const moth = s.units.find((u) => u.side === 'player' && u.kind === 'moth');
    const home = s.sites.find((t) => t.id === 'dawn')!;
    return !!moth && sawMine && distance(moth, home) < 8 && moth.orders.every((o) => o.type === 'move');
  },
  3: (text) => {
    const s = accept(quiet(), text);
    s.gold.enemy = 240;
    s.timber.enemy = 35;
    step(s, 3);
    return s.events.some((e) => e.type === 'captain' && /pay for a capital/.test(e.text ?? ''));
  },
  4: (text) => {
    const s = accept(quiet(), text);
    step(s, 2);
    return s.events.some((e) => e.speaker === 'redreach');
  },
  5: (text) => {
    const s = quiet();
    const shooter = unit(s, 'player', 'warden');
    shooter.x = 0;
    shooter.z = 0;
    for (const u of s.units) if (u !== shooter) u.x = u.side === 'player' ? -40 : 40;
    const kiln = unit(s, 'enemy', 'kiln');
    const other = unit(s, 'enemy', 'warden');
    other.x = 1;
    other.z = 0;
    kiln.x = 2;
    kiln.z = 0;
    accept(s, text);
    step(s, 5);
    const hit = s.events.find((e) => e.side === 'player' && (e.type === 'hit' || e.type === 'arrow'));
    return hit?.target === kiln.id;
  },
  6: (text) => {
    const s = accept(quiet(), text);
    const foe = unit(s, 'enemy', 'warden');
    foe.x = -28;
    foe.z = -5;
    step(s, 20);
    foe.x = 0;
    foe.z = -28;
    step(s, 30);
    const binders = s.units.filter((u) => u.side === 'player' && u.kind === 'warden');
    return binders.every((u) => !u.orders.some((o) => o.target === foe.id) && u.x > -28);
  },
  7: (text) => {
    const s = quiet();
    const lead = unit(s, 'player', 'warden');
    const seat = s.sites.find((t) => t.id === 'glasscourt')!;
    lead.x = seat.x;
    lead.z = seat.z;
    accept(s, text);
    step(s, 100);
    const elm = s.sites.find((t) => t.id === 'elm-mill')!;
    const pit = s.sites.find((t) => t.id === 'glass-pit')!;
    return seat.owner === 'player' && elm.owner === 'neutral' && pit.owner === 'neutral';
  },
  8: (text) => {
    const s = accept(quiet(), text);
    step(s, 160);
    const foe = unit(s, 'enemy', 'warden');
    foe.x = 3;
    foe.z = -2;
    step(s, 15);
    foe.x = 40;
    foe.z = 20;
    step(s, 25);
    const middle = s.sites.find((t) => t.id === 'glasscourt')!;
    const ours = s.units.filter((u) => u.side === 'player' && u.kind !== 'commander');
    return ours.some((u) => distance(u, middle) + 8 < distance(u, foe));
  },
  9: (text) => {
    const s = accept(quiet(), text);
    step(s, 320);
    const dusk = s.sites.find((t) => t.id === 'dusk')!;
    return s.score.player === 0 && dusk.hp < dusk.maxHp && s.sites.filter((t) => t.kind === 'seat' && t.owner === 'player').length < 3;
  },
  10: (text) => {
    const s = quiet();
    const kiln = unit(s, 'player', 'kiln');
    kiln.x = 0;
    kiln.z = 0;
    const foes = s.units.filter((u) => u.side === 'enemy').slice(0, 2);
    foes[0].x = 22;
    foes[0].z = 0;
    foes[1].x = -22;
    foes[1].z = 0;
    accept(s, text);
    step(s, 12);
    const early = s.events.some((e) => e.type === 'arrow' && e.side === 'player');
    foes[0].x = 3;
    foes[0].z = 0;
    foes[1].x = 4;
    foes[1].z = 0;
    step(s, 20);
    const later = s.events.some((e) => e.type === 'arrow' && e.side === 'player');
    return !early && later;
  },
  11: (text) => {
    const s = accept(quiet(), text);
    step(s, 5);
    const before = s.units.filter((u) => u.side === 'player').map((u) => ({ id: u.id, x: u.x, z: u.z }));
    const foe = unit(s, 'enemy', 'warden');
    foe.x = -24;
    foe.z = 0;
    step(s, 20);
    return before.every((b) => {
      const u = s.units.find((v) => v.id === b.id)!;
      return Math.hypot(u.x - b.x, u.z - b.z) < 3 && u.orders[0]?.stance === 'hold';
    });
  },
  12: (text) => {
    const s = quiet();
    const hurt = unit(s, 'player', 'warden');
    hurt.hp = 40;
    const healthy = s.units.find((u) => u.side === 'player' && u.kind === 'warden' && u !== hurt)!;
    accept(s, text);
    step(s, 70);
    const home = s.sites.find((t) => t.id === 'dawn')!;
    return distance(hurt, home) + 4 < distance(healthy, home);
  },
  13: (text) => {
    const s = accept(quiet(), text);
    const foe = unit(s, 'enemy', 'warden');
    foe.x = -31;
    foe.z = 0;
    step(s, 60);
    const hero = unit(s, 'player', 'commander');
    return distance(hero, s.sites.find((t) => t.id === 'dawn')!) < 7;
  },
  14: (text) => {
    const s = accept(quiet(), text);
    step(s, 400);
    return near(s, 'highmere', (u) => u.side === 'player', 10);
  },
  15: (text) => {
    const s = accept(quiet(), text);
    step(s, 15);
    const home = s.sites.find((t) => t.id === 'dawn')!;
    const early = s.units.filter((u) => u.side === 'player' && u.orders[0]?.pos && distance(u.orders[0].pos, home) < 4);
    const foes = s.units.filter((u) => u.side === 'enemy').slice(0, 4);
    foes.forEach((u, i) => {
      u.x = -30;
      u.z = i - 1;
    });
    step(s, 20);
    const later = s.units.filter((u) => u.side === 'player' && distance(u.orders[0]?.pos ?? u, home) < 6);
    return early.length === 0 && later.length >= 3;
  },
  16: (text) => {
    const s = accept(quiet(), text);
    s.gold.player = 500;
    s.timber.player = 80;
    s.stone.player = 40;
    step(s, 6);
    const queue = s.sites.find((t) => t.id === 'dawn')!.queue;
    return queue.filter((k) => k === 'moth').length === 3 && queue.includes('warden') && queue[0] === 'moth';
  },
  17: (text) => {
    const s = accept(quiet(), text);
    s.gold.player = 200;
    step(s, 4);
    const queue = s.sites.find((t) => t.id === 'dawn')!.queue;
    return queue.includes('warden') && !queue.includes('moth') && s.gold.player >= 150 && s.timber.player >= 20;
  },
  18: (text) => {
    const s = quiet();
    own(s, 'glasscourt');
    s.timber.player = 40;
    s.stone.player = 20;
    accept(s, text);
    step(s, 2);
    return s.sites.find((t) => t.id === 'glasscourt')!.charter === 'foundry';
  },
  19: (text) => {
    const s = accept(quiet(), text);
    s.gold.player = 200;
    let away = false;
    for (let i = 0; i < 120; i++) {
      step(s);
      const camp = s.sites.find((t) => t.id.startsWith('camp-'));
      const warden = unit(s, 'player', 'warden');
      if (camp && distance(warden, camp) > 6) away = true;
    }
    return away && s.sites.some((t) => t.id.startsWith('camp-'));
  },
  20: (text) => {
    const s = quiet();
    own(s, 'glasscourt');
    s.timber.player = 40;
    s.stone.player = 20;
    s.director.events.push({
      id: 1,
      kind: 'cache',
      pos: { x: 0, z: 0 },
      announced: 0,
      arrives: 0,
      expires: 9999,
      status: 'claimed',
      claimant: 'player',
      progress: 1,
      before: 0,
    });
    accept(s, text);
    step(s, 4);
    return (
      s.sites.find((t) => t.id === 'dawn')!.queue.includes('kiln') &&
      s.sites.find((t) => t.id === 'glasscourt')!.charter == null
    );
  },
  21: (text) => {
    const s = quiet();
    own(s, 'redreach');
    own(s, 'elderfen');
    accept(s, text);
    step(s, 70);
    const middle = s.sites.find((t) => t.id === 'glasscourt')!;
    const toward = s.units.some((u) => u.side === 'player' && u.x > -20);
    own(s, 'glasscourt');
    step(s, 30);
    const home = s.sites.find((t) => t.id === 'dawn')!;
    const back = s.units.filter((u) => u.side === 'player' && distance(u.orders[0]?.pos ?? middle, home) < 8);
    return toward && back.length >= 2;
  },
  22: (text) => {
    const s = quiet();
    s.pact = { kind: 'truce', until: 15 };
    accept(s, text);
    step(s, 12);
    const early = s.sites.some((t) => t.kind === 'seat' && t.owner === 'player');
    step(s, 220);
    const taken = s.sites.find((t) => t.kind === 'seat' && t.owner === 'player');
    return !early && !!taken;
  },
  23: (text) => {
    const s = quiet();
    own(s, 'redreach');
    own(s, 'elderfen');
    s.gold.player = 200;
    s.timber.player = 40;
    accept(s, text);
    let spawnedAt = 0;
    let clockAt = 0;
    for (let i = 0; i < 400; i++) {
      step(s);
      if (!spawnedAt && s.units.some((u) => u.side === 'player' && u.kind === 'moth')) spawnedAt = s.tick;
      if (!clockAt && s.score.player > 0) clockAt = s.tick;
      if (spawnedAt && clockAt) break;
    }
    return spawnedAt > 0 && clockAt > 0 && Math.abs(spawnedAt - clockAt) <= 80;
  },
  24: (text) => {
    const s = quiet();
    own(s, 'redreach');
    own(s, 'elderfen');
    own(s, 'glasscourt');
    accept(s, text);
    const before = s.score.player;
    step(s, 100);
    return s.score.player > before && near(s, 'redreach', (u) => u.side === 'player', 8);
  },
  25: (text) => {
    const s = accept(quiet(), text);
    const foe = unit(s, 'enemy', 'warden');
    foe.hp = 40;
    foe.x = 0;
    foe.z = 0;
    step(s, 15);
    const early = s.units.some((u) => u.side === 'player' && u.orders[0]?.type === 'attack');
    foe.x = 34;
    foe.z = -13;
    step(s, 20);
    const later = s.units.some(
      (u) => u.side === 'player' && u.orders[0]?.type === 'attack' && (u.orders[0].pos.x ?? 0) > 10,
    );
    return !early && later;
  },
  28: (text) => {
    const s = accept(quiet(), text);
    const before = s.units.filter((u) => u.side === 'player').reduce((n, u) => n + u.x, 0);
    step(s, 40);
    const after = s.units.filter((u) => u.side === 'player').reduce((n, u) => n + u.x, 0);
    return after > before + 20 && s.journal.every((e) => e.command.type !== 'order');
  },
  29: (text) => {
    const s = quiet();
    s.units.filter((u) => u.side === 'enemy').forEach((u, i) => {
      u.x = 34;
      u.z = -13 + (i - 2);
    });
    accept(s, text);
    step(s, 8);
    const held = s.pact?.kind === 'truce';
    s.units.filter((u) => u.side === 'enemy').forEach((u) => {
      u.x = 0;
      u.z = 0;
    });
    step(s, 15);
    return held && s.pact == null;
  },
  34: (text) => {
    const s = accept(quiet(), text);
    step(s, 2);
    const term = s.agreements[0]?.terms[0];
    return term?.op === 'protect' && term.item === 'glasscourt' && term.amount === 60;
  },
  37: (text) => {
    const s = quiet();
    own(s, 'highmere');
    s.gold.player = 80;
    accept(s, text);
    step(s, 2);
    const term = s.agreements[0]?.terms[0];
    return (
      term?.op === 'pay' &&
      term.item === 'gold' &&
      term.amount === 10 &&
      term.every === 30 &&
      term.times === 6 &&
      term.whenOwned === 'highmere'
    );
  },
  39: (text) => {
    const s = quiet();
    const warden = unit(s, 'player', 'warden');
    warden.x = 0;
    warden.z = -28;
    warden.attackTarget = null;
    s.gold.player = 200;
    if (command(s, 'player', { type: 'camp', id: warden.id })) return false;
    accept(s, text);
    step(s, 3);
    const camp = s.sites.find((t) => t.id.startsWith('camp-') && t.owner === 'player');
    const keep = s.sites.find((t) => t.id === 'dawn')!;
    if (!camp || distance(keep.rally, camp) > 8) return false;
    camp.owner = 'enemy';
    step(s, 3);
    return distance(keep.rally, keep) < 8;
  },
  40: (text) => {
    const s = accept(quiet(), text);
    s.gold.player = 200;
    step(s, 90);
    const home = s.sites.find((t) => t.id === 'dawn')!;
    const kiln = unit(s, 'player', 'kiln');
    const warden = unit(s, 'player', 'warden');
    return distance(kiln, home) < 6 && kiln.orders[0]?.stance === 'hold' && distance(warden, home) > 8;
  },
};

function menuCovers(text: string) {
  const line = text.toLowerCase();
  const onlyHold = /hold this ground/.test(line) && /do not chase|don't chase/.test(line) && !/until|then|when/.test(line);
  const onlyCommander = /commander must survive/.test(line) && !/until|then|and /.test(line);
  return onlyHold || onlyCommander;
}

export async function grade(file: string, live?: string) {
  const rows = JSON.parse(readFileSync(file, 'utf8')) as Row[];
  const times: number[] = [];
  let right = 0;
  let asked = 0;
  let askDue = 0;
  let wrongSure = 0;
  let did = 0;
  const byKind: Record<string, { n: number; right: number; did: number }> = {};
  const misses: string[] = [];
  for (const row of rows) {
    const kind = (byKind[row.kind] ??= { n: 0, right: 0, did: 0 });
    kind.n++;
    const started = performance.now();
    const reading = live
      ? await readPlan(row.text, AbortSignal.timeout(8000))
      : readSimple(row.text);
    times.push(performance.now() - started);
    const match = meaning(reading) === meaning(row.expect);
    if (match) {
      right++;
      kind.right++;
    } else if (reading.sure) {
      wrongSure++;
      misses.push(`${row.id} wrong and sure`);
    } else misses.push(`${row.id} not the same reading`);
    if (row.must_ask) askDue++;
    let didIt = false;
    if (carried[row.id]) {
      try {
        didIt = carried[row.id](row.text);
      } catch {
        didIt = false;
      }
    }
    if (didIt) {
      did++;
      kind.did++;
    } else if (!row.expect.cannot.length && !row.expect.unclear.length)
      misses.push(`${row.id} not carried out`);
    const scene = quiet();
    if (didIt) accept(scene, row.text);
    if (row.must_ask) {
      scene.gold.enemy = 240;
      scene.timber.enemy = 35;
      // A sentence that cannot be followed is still a plan. It never said what
      // to do when she can pay for a capital, so the captain has to ask.
      accept(scene, row.text);
      step(scene, 3);
      if (spoke(scene)) asked++;
      else misses.push(`${row.id} captain did not speak`);
    }
  }
  times.sort((a, b) => a - b);
  const median = times[Math.floor(times.length / 2)] ?? 0;
  const slowest = times[times.length - 1] ?? 0;
  const covered = rows.filter((row) => menuCovers(row.text)).length;
  return { rows: rows.length, right, asked, askDue, wrongSure, did, median, slowest, byKind, misses, covered };
}

function csvRows() {
  return readFileSync('plan/forty.csv', 'utf8')
    .trim()
    .split(/\n/)
    .slice(1)
    .map((line) => {
      const out: string[] = [];
      let cur = '';
      let q = false;
      for (const c of line) {
        if (c === '"') {
          q = !q;
          continue;
        }
        if (c === ',' && !q) {
          out.push(cur);
          cur = '';
          continue;
        }
        cur += c;
      }
      out.push(cur);
      return out;
    });
}
const SAMPLE = [2, 6, 8, 11, 13, 16, 17, 21, 28, 34];
export function actions(file: string) {
  const rows = JSON.parse(readFileSync(file, 'utf8')) as Row[];
  let presses = 0;
  let follow = 0;
  for (const id of SAMPLE) {
    const row = rows.find((item) => item.id === id);
    if (!row) continue;
    const s = accept(quiet(), row.text);
    step(s, 30);
    presses += s.journal.filter((e) => e.command.type === 'plan').length;
    follow += s.events.filter(
      (e) => e.side === 'player' && (e.type === 'order' || e.type === 'recruit' || e.type === 'capture'),
    ).length;
  }
  return { plans: SAMPLE.length, presses, follow };
}

export function writeForty() {
  const rows = csvRows().map(([id, kind, text]) => {
    const reading = readSimple(text);
    return {
      id: Number(id),
      text,
      kind,
      expect: {
        steps: reading.steps,
        rules: reading.rules,
        cannot: reading.cannot,
        unclear: reading.unclear,
      },
      must_ask: Number(id) === 3,
    };
  });
  writeFileSync('plan/forty.json', JSON.stringify(rows, null, 2) + '\n');
}

const entry = process.argv[1] ?? '';
if (entry.includes('plan-exam')) {
  const quietFlag = process.argv.includes('--quiet');
  const live = process.argv.find((arg) => arg.startsWith('--live='))?.slice('--live='.length) ??
    (process.argv.includes('--live') ? process.argv[process.argv.indexOf('--live') + 1] : undefined);
  if (process.argv.includes('--write')) writeForty();
  const file = process.argv.find((arg) => arg.endsWith('.json'));
  if (!file) {
    console.error('Usage: plan-exam.ts <file> [--live http://127.0.0.1:PORT] [--quiet]');
    process.exit(1);
  }
  if (live) setInferBase(live.replace(/\/$/, ''));
  const result = await grade(file, live);
  const line = `right ${result.right}/${result.rows} asked ${result.asked}/${result.askDue} wrong-sure ${result.wrongSure} median ${result.median.toFixed(1)}ms slowest ${result.slowest.toFixed(1)}ms carried ${result.did}/${result.rows}`;
  console.log(line);
  for (const [kind, count] of Object.entries(result.byKind))
    console.log(`kind ${kind} right ${count.right}/${count.n} carried ${count.did}/${count.n}`);
  if (!quietFlag) {
    const work = actions(file);
    console.log(
      `actions ${work.plans} plans, plan commands ${work.presses}, follow-up orders ${work.follow}`,
    );
    console.log(`menu ${result.covered}/${result.rows}`);
    for (const miss of result.misses) console.log(miss);
    if (!live) console.log('live model not run');
  }
}
