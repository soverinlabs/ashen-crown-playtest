import { expect, test } from 'vitest';
import { SimBridge } from '../sim';
import { campaign, fen } from './campaign';
import { almanac, crownPage, holding, reckoning, shards, source, winterCrown } from './reckoning';
import { farmCredit } from './tithe';
import { bind, deploy, resume, unbind, writeWar, type Binding } from './journal';
import { recordYear, THAW } from '../../sim/year';
import { allegianceAt, history } from './history';
import { household, returnDate } from './house';
import { shoreside } from './stitch';
import { business, received, ration } from './calendar';
import { confirm, execute, interpret, preview } from '../models/dispatch';
import { localProvider } from '../models/provider';

function dawn() {
  const sim = new SimBridge();
  deploy(sim, 'Fair');
  return sim;
}

for (const pace of ['Fair', 'Patient'] as const) {
  test(`${pace} · confirmed dispatch, farm bell, patrol, diversion, loss, save and recovery`, async () => {
    const sim = new SimBridge();
    deploy(sim, pace);
    const guide = campaign();
    let last = sim.senses();
    expect(guide.read(last, sim.year)).toBe(false);
    const reader = localProvider({}, { name: 'Captions only', speak: () => {}, stop: () => {} });
    const question = await interpret(last, 'Bran, take Fenacre', reader);
    expect(question.ask).toContain('Stay at the farm');
    const { draft } = await interpret(last, question.choices![0].words, reader);
    const order = confirm(sim, preview(last, draft!));
    expect(guide.read(last, sim.year)).toBe(false);
    execute(sim, order);
    const info = sim.senses();
    expect(guide.read(info, sim.year)).toBe(true);
    expect(guide.lesson(info, [], true)).toContain('Bran');
    expect(guide.read(info, sim.year)).toBe(false);
    const ids = info.own.filter((unit) => unit.army === 0).map((unit) => unit.id);
    expect(guide.lesson(info, [], true)).toContain('hold Nysa');
    expect(sim.order({ type: 'field', ids, stance: 'hold', pos: { x: -7, z: -9 } })).toBeNull();
    guide.read(sim.senses(), sim.year);
    const advance = (tick: number) => {
      sim.skip(tick - sim.year.tick);
      const now = sim.senses();
      guide.advance(last, now);
      guide.receipt(now, sim.year);
      last = now;
    };
    advance(70);
    expect(guide.save().paid).toBe('');
    advance(75);
    expect(guide.save().paid).toContain('+6 food');
    const gate = last.seats[0];
    expect(
      sim.order({ type: 'field', ids, stance: 'hold', pos: { x: gate.x, z: gate.z } }),
    ).toBeNull();
    guide.read(sim.senses(), sim.year);
    for (const tick of [75, 107]) {
      advance(tick);
      expect(sim.order({ type: 'court', place: 'redreach', deal: 'gift' })).toBeNull();
    }
    advance(230);
    expect(last.seats[0].oath).toBe('player');
    guide.choose();
    advance(301);
    expect(fen(last).owner).not.toBe('player');
    expect(sim.order({ type: 'field', ids, stance: 'hold', pos: { x: -41, z: -12 } })).toBeNull();
    guide.read(sim.senses(), sim.year);
    const saved = unbind(bind(sim.year, { ...settings(sim), lesson: guide.save(), selected: ids }));
    const copy = new SimBridge();
    resume(copy, saved.year);
    const returned = campaign();
    returned.restore(copy.senses(), saved.settings!.lesson);
    returned.seen(copy.year);
    expect(returned.objective(copy.senses()).title).toContain('Hazelwick');
    expect(returned.read(copy.senses(), copy.year)).toBe(false);
    for (const bridge of [copy, sim]) {
      expect(
        bridge.order({
          type: 'field',
          ids: bridge.senses().own.map((unit) => unit.id),
          stance: 'hold',
          pos: { x: -7, z: -9 },
        }),
      ).toBeNull();
      bridge.skip(100);
      expect(fen(bridge.senses()).owner).toBe('player');
    }
    compare(sim, copy);
  });
  test(`${pace} · Hazelwick first, a real Fletcher, then Nessa’s Archers`, () => {
    const sim = new SimBridge();
    deploy(sim, pace);
    const guide = campaign();
    const ids = sim.senses().own.map((unit) => unit.id);
    expect(sim.order({ type: 'field', ids, stance: 'hold', pos: { x: -41, z: -12 } })).toBeNull();
    guide.read(sim.senses(), sim.year);
    sim.skip(44);
    expect(sim.order({ type: 'build', place: 'keep', work: 'fletcher' })).toBeNull();
    sim.skip(45);
    expect(sim.order({ type: 'raise', army: 1, kind: 'archer' })).toBeNull();
    const info = sim.senses();
    expect(guide.objective(info).point).toEqual(fen(info));
    expect(info.own.filter((unit) => unit.army === 1)).toHaveLength(4);
    expect(guide.lesson(info, [info.own.at(-1)!], true)).toContain('Nysa');
  });
}

function married() {
  const sim = new SimBridge();
  deploy(sim, 'Patient');
  const visit = (deal: 'gift' | 'marriage' | 'call_banners') =>
    sim.order({ type: 'court', place: 'saltmere', deal });
  const before = sim.year.journal.length;
  expect(visit('marriage')).toBeTruthy();
  expect(visit('call_banners')).toBeTruthy();
  expect(sim.year.journal).toHaveLength(before);
  expect(visit('gift')).toBeNull();
  sim.skip(15);
  expect(visit('gift')).toBeNull();
  const info = sim.senses();
  expect(info.seats[0].favor).toBe(-2);
  expect(info.seats[3].favor).toBe(8);
  expect(info.realm).toMatchObject({ gold: 82, word: 2 });
  expect(household(info, info.seats[3])).toMatchObject({
    pactGold: 25,
    pactWord: 2,
    need: 8,
    obstacle: '',
  });
  expect(visit('marriage')).toBeNull();
  expect(sim.senses().realm).toMatchObject({ gold: 57, word: 0 });
  return { sim, visit };
}

test('living loans survive reload, go home at 151, leave the knot to 391 and rest until 480', () => {
  const { sim, visit } = married();
  expect(visit('call_banners')).toBeNull();
  const info = sim.senses();
  expect(info.own).toHaveLength(11);
  const loans = info.own.filter((unit) => unit.house === 'saltmere');
  expect(shoreside(info)).toBe(0);
  expect(loans.map((unit) => [unit.army, unit.hp])).toEqual([
    [0, 70],
    [0, 70],
  ]);
  expect(returnDate(sim.year, 'saltmere')).toBe(151);
  expect(business(info, sim.year).filter((event) => [151, 391].includes(event.tick))).toHaveLength(
    2,
  );
  sim.skip(44);
  const copy = restore(sim);
  for (const tick of [150, 151, 391]) {
    for (const bridge of [sim, copy]) bridge.skip(tick - bridge.year.tick);
    compare(sim, copy);
    const now = sim.senses();
    expect(now.own.length).toBe(tick < 151 ? 11 : 9);
    expect(shoreside(now)).toBe(tick < 151 ? 0 : 2);
    expect(!!now.houses!.pacts.player).toBe(tick < 391);
    expect(now.seats[3].oath).toBe('player');
    expect(household(now, now.seats[3])?.ready).toBe(480);
  }
  sim.skip(THAW - sim.year.tick);
  const report = history(sim.year);
  expect(report.changes.find((change) => change.kind === 'return')?.tick).toBe(151);
  expect(report.changes.some((change) => change.kind === 'loss' && change.tick === 151)).toBe(
    false,
  );
  const incomplete = structuredClone(sim.year);
  incomplete.news = incomplete.news.filter((row) => row.tick !== 151);
  expect(history(incomplete).changes.some((change) => change.kind === 'return')).toBe(false);
});

test('one place and no places limit the real call', () => {
  for (const amount of [2, 3]) {
    const { sim, visit } = married();
    sim.skip(30);
    for (let index = 0; index < amount; index++)
      expect(sim.order({ type: 'raise', army: 0, kind: 'levy' })).toBeNull();
    const info = sim.senses();
    const seat = info.seats[3];
    expect(household(info, seat)?.waiting).toBe(amount === 2 ? '' : 'Host full');
    expect(!!visit('call_banners')).toBe(amount === 3);
    expect(sim.senses().own.filter((unit) => unit.house)).toHaveLength(3 - amount);
    expect(shoreside(sim.senses())).toBe(amount - 1);
  }
});

test('a succession closes the levy roll during mourning', () => {
  const sim = new SimBridge(1);
  deploy(sim, 'Fair', 960);
  const info = sim.senses();
  const seat = info.seats.find((site) => site.id === 'glasscourt')!;
  expect(household(info, seat)?.waiting).toBe('In mourning');
  const before = sim.year.journal.length;
  expect(sim.order({ type: 'court', deal: 'call_banners', place: seat.id })).toBeTruthy();
  expect(sim.year.journal).toHaveLength(before);
});

test('unwed Redreach lends, turns away and can be won back by a guard', () => {
  const sim = dawn(),
    guide = campaign();
  let last = sim.senses();
  const ids = last.own.filter((unit) => unit.army === 0).map((unit) => unit.id);
  const advance = (tick: number) => {
    sim.skip(tick - sim.year.tick);
    const now = sim.senses();
    guide.advance(last, now);
    last = now;
  };
  const hold = (x: number, z: number, wing = ids) => {
    expect(sim.order({ type: 'field', ids: wing, stance: 'hold', pos: { x, z } })).toBeNull();
    guide.read(sim.senses(), sim.year);
  };
  hold(-31, -18);
  for (const tick of [53, 76]) {
    advance(tick);
    expect(sim.order({ type: 'court', place: 'redreach', deal: 'gift' })).toBeNull();
  }
  advance(230);
  expect(last.houses!.pacts.player).toBeNull();
  expect(household(last, last.seats[0])?.waiting).toBe('');
  expect(sim.order({ type: 'court', place: 'redreach', deal: 'call_banners' })).toBeNull();
  expect(sim.senses().own.some((unit) => unit.house === 'redreach')).toBe(true);
  hold(-44, 0);
  advance(620);
  expect(last.seats[0].oath).toBe('enemy');
  expect(guide.lesson(last, [], true)).toContain('slipped away');
  hold(
    -31,
    -18,
    last.own.map((unit) => unit.id),
  );
  advance(960);
  expect(last.seats[0].guard).toBe('player');
  expect(last.seats[0].oath).toBe('player');
});

test('stores refuse a short purse and a full reserve without a charge', () => {
  for (const full of [false, true]) {
    const sim = dawn();
    if (full) sim.skip(934);
    else
      for (let index = 0; index < 3; index++)
        expect(sim.order({ type: 'raise', army: 0, kind: 'levy' })).toBeNull();
    const store = () => sim.order({ type: 'court', place: 'highmere', deal: 'store' });
    for (let index = 0; index < (full ? 3 : 2); index++) expect(store()).toBeNull();
    const before = bind(sim.year);
    expect(store()).toBeTruthy();
    expect(bind(sim.year)).toBe(before);
    expect(sim.senses().realm).toMatchObject(
      full ? { food: 280, reserve: 180 } : { food: 3, reserve: 120 },
    );
  }
});

test('dead levies do not march home just because the court prints a return notice', () => {
  const { sim, visit } = married();
  visit('call_banners');
  const ids = sim
    .senses()
    .own.filter((unit) => unit.house)
    .map((unit) => unit.id);
  expect(sim.order({ type: 'field', ids, stance: 'press', pos: { x: 50, z: 0 } })).toBeNull();
  sim.skip(THAW);
  const report = history(sim.year);
  expect(report.changes.filter((change) => change.kind === 'return')).toHaveLength(0);
  expect(
    report.changes
      .filter((change) => change.kind === 'loss' && change.tick <= 151)
      .map((change) => change.tick),
  ).toEqual([104, 133]);
});

for (const [store, raise, food, reserve, later, left] of [
  [950, 0, 372, 56, 373, 52],
  [950, 1, 359, 56, 358, 52],
  [920, 0, 397, 60, 397, 57],
]) {
  test(`winter · store ${store}, raise ${raise}, cap before upkeep`, () => {
    const sim = dawn();
    sim.skip(store - 16);
    expect(sim.order({ type: 'court', place: 'highmere', deal: 'store' })).toBeNull();
    expect(sim.senses().realm).toMatchObject({ food: 360, reserve: 60 });
    expect(ration(sim.senses(), raise, raise * 10)).toMatchObject({
      food,
      reserve,
      later,
      following: reserve - left,
    });
    if (raise) expect(sim.order({ type: 'raise', army: 0, kind: 'levy' })).toBeNull();
    sim.skip(959 - store);
    const copy = restore(sim);
    expect(ration(sim.senses()).draw).toBe(60 - reserve);
    for (const bridge of [sim, copy]) {
      bridge.skip(1);
      expect(bridge.senses().realm).toMatchObject({ food, reserve });
      expect(bridge.order({ type: 'court', place: 'highmere', deal: 'store' })).toBeTruthy();
      bridge.skip(5);
      expect(bridge.senses().realm).toMatchObject({ food: later, reserve: left });
      expect(received(bridge.year, 965)).toBe(
        `Mill 10 · Drew ${reserve - left} · Ate ${raise ? 15 : 13}`,
      );
    }
    compare(sim, copy);
  });
}

test('requests are not promises; paid and missed deliveries replace projections', () => {
  for (const broken of [false, true]) {
    const sim = dawn();
    expect(
      business(sim.senses(), sim.year).find((event) => event.act === 'court:redreach')?.detail,
    ).toContain('15 food now');
    if (broken) {
      sim.skip(934);
      for (let index = 0; index < 3; index++) sim.order({ type: 'raise', army: 0, kind: 'levy' });
      sim.skip(240);
    }
    const due = sim.year.tick + 30;
    expect(sim.order({ type: 'court', place: 'glasscourt', deal: 'pledge' })).toBeNull();
    expect(
      business(sim.senses(), sim.year).some(
        (event) => event.tick === due && event.detail.includes('30 food'),
      ),
    ).toBe(true);
    sim.skip(30);
    expect(
      business(sim.senses(), sim.year).some(
        (event) => event.tick === due && event.title.includes(broken ? 'No grain' : 'Promise kept'),
      ),
    ).toBe(true);
  }
});

test('talks and wood teach the current destination, not a spent march', () => {
  const sim = dawn();
  const info = sim.senses();
  const arc = campaign();
  arc.choose(info.seats[0]);
  expect(arc.lesson(info, [], false)).toContain('blue');
  expect(arc.lesson(info, info.own, false)).toContain('Redreach');
  arc.resume(info);
  expect(arc.lesson(info, info.own, false)).toContain('Nysa');
  const wood = info.villages![0];
  arc.marched(info, wood);
  expect(arc.objective(info).title).toContain('Hazelwick');
  expect(source(info, { timber: 40 })).toContain(wood.id);
  expect(reckoning(info)).toContain('Pharah unseen');
});

function settings(sim: SimBridge): Binding {
  const info = sim.senses();
  const ids = info.own.filter((unit) => unit.army === 0).map((unit) => unit.id);
  const arc = campaign();
  arc.choose(info.seats[2]);
  arc.search.choose(info, 0);
  return {
    groups: [
      ['1', ids],
      ['4', [...ids, 'lost']],
    ],
    assigned: ['4'],
    selected: [...ids, 'lost'],
    ordered: true,
    lesson: arc.save(),
    unpaid: [{ type: 'raise', kind: 'archer', army: 1 }],
  };
}
function compare(original: SimBridge, copy: SimBridge) {
  expect(recordYear(copy.year)).toEqual(recordYear(original.year));
  expect(copy.book).toEqual(original.book);
  expect(copy.senses()).toEqual(original.senses());
  expect(copy.year.facts).toEqual(original.year.facts);
  expect(copy.year.news).toEqual(original.year.news);
}
function restore(original: SimBridge) {
  const saved = unbind(bind(original.year, settings(original)));
  const copy = new SimBridge();
  const village = copy.year.villages![0];
  resume(copy, saved.year);
  expect(copy.year.villages![0]).toBe(village);
  expect(saved.settings!.groups[1][1]).not.toContain('lost');
  expect(saved.settings!.selected).not.toContain('lost');
  const arc = campaign();
  arc.restore(copy.senses(), saved.settings!.lesson);
  expect(arc.search.index()).toBe(0);
  arc.search.release();
  expect(arc.save().chosen).toBe('glasscourt');
  compare(original, copy);
  return copy;
}

for (const pace of ['Fair', 'Patient'] as const) {
  test(`${pace} · Bran, a contested road, a new order, and later rival decisions`, () => {
    const sim = new SimBridge();
    deploy(sim, pace);
    const arc = campaign();
    const info = sim.senses();
    const index = info.relics!.sites.findIndex((site) => site.z > 0 && site.kind === 0);
    const { x, z } = info.relics!.sites[index];
    const ids = settings(sim).groups[0][1];
    arc.search.choose(info, index);
    expect(arc.search.cloth(info, [])).not.toContain('Dawn shard');
    expect(sim.order({ type: 'field', stance: 'hold', pos: { x, z }, ids })).toBeNull();
    sim.skip(21);
    expect(sim.senses().relics!.sites[index].guards).toHaveLength(2);
    sim.skip(43);
    expect(sim.senses().relics!.sites[index].search?.progress).toBe(12);
    const copy = restore(sim);
    for (const bridge of [sim, copy]) {
      bridge.skip(8);
      expect(shards(bridge.senses()).find((item) => item.id === 'dusk')?.holder?.name).toBe('Bran');
      bridge.skip(110);
    }
    compare(sim, copy);
    const second = restore(sim);
    for (const bridge of [sim, copy, second]) {
      expect(
        bridge.order({ type: 'field', ids, stance: 'hold', pos: { x: -31, z: -18 } }),
      ).toBeNull();
      bridge.skip(150);
    }
    compare(sim, copy);
    compare(sim, second);
  });
  test(`${pace} · yard, unpaid list and promised food settle once`, () => {
    const sim = new SimBridge();
    deploy(sim, pace);
    const { x, z } = sim.senses().villages![0];
    sim.order({ type: 'field', ids: settings(sim).groups[0][1], stance: 'hold', pos: { x, z } });
    sim.skip(44);
    expect(sim.order({ type: 'build', place: 'keep', work: 'fletcher' })).toBeNull();
    expect(sim.order({ type: 'court', place: 'glasscourt', deal: 'pledge' })).toBeNull();
    const copy = restore(sim);
    const request = unbind(bind(sim.year, settings(sim))).settings!.unpaid[0];
    for (const bridge of [sim, copy]) {
      expect(bridge.senses().realm.keep?.work?.id).toBe('fletcher');
      bridge.skip(45);
      expect(bridge.senses().realm.kept).toBe(1);
      expect(bridge.senses().own).toHaveLength(9);
      expect(bridge.order(request)).toBeNull();
      expect(bridge.senses().own).toHaveLength(10);
      bridge.skip(243);
    }
    compare(sim, copy);
  });
  test(`${pace} · winter continues with the same book and reserve`, () => {
    const sim = new SimBridge();
    deploy(sim, pace, 950);
    expect(sim.order({ type: 'court', place: 'highmere', deal: 'store' })).toBeNull();
    sim.skip(10);
    const copy = restore(sim);
    for (const bridge of [sim, copy]) {
      expect(
        bridge.order({
          type: 'field',
          ids: settings(sim).groups[0][1],
          stance: 'hold',
          pos: { x: -41, z: -10 },
        }),
      ).toBeNull();
      bridge.skip(150);
    }
    compare(sim, copy);
  });
}

test('obsolete, corrupt, changed and unwritable records do not destroy a war', () => {
  const sim = dawn(),
    data = settings(sim),
    raw = bind(sim.year, data);
  expect(() => unbind('{')).toThrow('Damaged');
  expect(() => unbind('{"edition":0,"version":6}')).toThrow('Obsolete');
  expect(() => unbind(raw.replace('Fair', 'fair'))).toThrow('Damaged');
  const store = {
    getItem: () => raw,
    setItem: () => {
      throw Error('Quota');
    },
  };
  expect(() => writeWar(store, sim.year, data, null)).toThrow('changed');
  expect(() => writeWar(store, sim.year, data, raw)).toThrow('Quota');
  expect(bind(sim.year, data)).toBe(raw);
  const incompatible = structuredClone(sim.year);
  incompatible.journal = incompatible.journal.filter((row) => row.side === 'player');
  expect(() => writeWar(store, incompatible, data, raw)).toThrow('Damaged');
});

test('the river has no invented graves or deciding march in a bloodless tie or crown finish', () => {
  const year = dawn().year;
  year.winner = 'player';
  year.end = 'oaths';
  year.realms.player.word = year.realms.enemy.word + 1;
  const tie = history(year);
  expect(tie.changes.at(-1)?.text).toContain('Trust broke the tie');
  expect(tie.impression(tie.changes.at(-1)!, year.tick).fallen).toEqual([]);
  year.end = 'crown';
  year.tick = 1020;
  year.relics!.crown = { side: 'player', start: 960 };
  const crown = history(year),
    end = crown.changes.at(-1)!;
  expect(end.point).toBeUndefined();
  expect(end.text).toContain('three crown pieces');
  expect(crown.impression(end, 1020).consequence).toContain('16:00');
});

test('a position without player testimony never names a unit', () => {
  const year = dawn().year;
  year.winner = 'enemy';
  year.end = 'keep';
  year.keeps.player = 0;
  year.facts!.losses.push({ side: 'player', tick: 10, x: -40, z: 5 });
  const report = history(year);
  const impression = report.impression(report.changes.at(-1)!, year.tick);
  expect(impression.fallen[0].device).toBeUndefined();
  expect(impression.fallen[0].text).toContain('not recorded');
  expect(report.changes.at(-1)?.text).toContain('not recorded');
});

test('the minute is not inferred from the number of holders; a drop follows pickup', () => {
  const info = dawn().senses(),
    arc = campaign();
  const holder = { side: 'player' as const, army: 0, name: 'Bran' };
  for (const item of shards(info)) {
    item.holder = holder;
    item.origin = 0;
  }
  expect(winterCrown(info)).toContain('first minute of winter');
  expect(reckoning(info)).not.toContain('60s');
  info.tick = 960;
  info.relics!.crown = { side: 'player', start: 960 };
  expect(reckoning(info)).toContain('60s');
  const shard = shards(info)[0];
  info.relics!.crown = undefined;
  shard.holder = undefined;
  shard.drop = { x: 4, z: -8 };
  shard.pickup = { ...holder, progress: 6 };
  arc.search.choose(info, 0, shard.id);
  expect(arc.objective(info).progress).toContain('6/10');
  expect(arc.objective(info).point).toBe(shard.drop);
  shard.holder = holder;
  shard.drop = undefined;
  expect(arc.objective(info).progress).toContain('Bran');
});

test('the two frost losses have distinct positions and Saltmere turns only on its date', () => {
  const sim = new SimBridge();
  deploy(sim, 'Fair', 1310);
  const info = sim.senses();
  for (const [army, site] of [info.seats[0], info.seats[1], info.seats[3]].entries())
    sim.order({
      type: 'field',
      ids: info.own.filter((unit) => unit.army === army).map((unit) => unit.id),
      stance: 'hold',
      pos: { x: site.x, z: site.z },
    });
  sim.skip(THAW - 1310);
  const raw = bind(sim.year);
  const { year, settings: finished } = unbind(raw);
  expect(finished).toBeUndefined();
  expect(() => resume(new SimBridge(), year)).toThrow();
  const report = history(year);
  const frost = report.changes.find((change) => change.text.includes('Tove lost the Kilns'))!;
  expect(frost.tick).toBe(1359);
  expect(report.impression(frost, 1358).fallen).toHaveLength(1);
  expect(report.impression(frost, 1359).fallen.map((loss) => loss.device)).toEqual([
    'moth',
    'commander',
    'kiln',
  ]);
  const lead = report.changes.find((change) => change.tick === 1427)!;
  expect(report.impression(lead, 1426).seats[3].oath).toBe('enemy');
  expect(allegianceAt(report.impression(lead, 1427).seats[3])).toContain('Ardea');
  expect(bind(year)).toBe(raw);
});

test('a reported crown runs its minute without pointing to a hidden bearer', () => {
  const info = dawn().senses();
  const relics = info.relics!;
  const report = {
    ...info,
    foes: [],
    relics: {
      ...relics,
      crown: { side: 'enemy' as const, start: info.tick - 11 },
      items: shards(info).map((item) => ({
        ...item,
        holder: { side: 'enemy' as const, army: 0, name: 'Unseen' },
      })),
    },
  };
  expect(reckoning(report)).toContain('Pharah · 49s');
  expect(crownPage(report)).not.toContain('Look');
  expect(campaign().objective(report).title).toContain('Find Pharah’s captains');
});

test('a claim is not a payment; a real payment is not the net purse change', () => {
  const sim = dawn();
  const info = sim.senses();
  const { x, z } = fen(info);
  expect(
    sim.order({
      type: 'field',
      ids: info.own.map((unit) => unit.id),
      stance: 'hold',
      pos: { x, z },
    }),
  ).toBeNull();
  sim.skip(54);
  expect(fen(sim.senses()).owner).toBe('player');
  const income = sim.year.facts!.income;
  expect(farmCredit(sim.senses(), income)).toBeUndefined();
  const before = sim.senses().realm.food;
  sim.skip(5);
  const paid = sim.senses();
  expect(paid.realm.food - before).toBe(7);
  expect(farmCredit(paid, income)?.text).toContain('+6 food');
  expect(holding(paid, fen(paid))).toContain('9 food per yield');
  expect(
    farmCredit(
      paid,
      income.filter((row) => row.source !== 'farm'),
    ),
  ).toBeUndefined();
});

test('a full store yields no farm receipt and two farms share one credit', () => {
  const sim = dawn();
  const info = sim.senses();
  for (const [army, site] of [fen(info), info.villages![1]].entries()) {
    const ids = info.own.filter((unit) => unit.army === army).map((unit) => unit.id);
    expect(
      sim.order({ type: 'field', ids, stance: 'hold', pos: { x: site.x, z: site.z } }),
    ).toBeNull();
  }
  sim.skip(59);
  expect(farmCredit(sim.senses(), sim.year.facts!.income)?.text).toBe('Ardea’s farms  +12 food');
  sim.skip(405);
  expect(sim.senses().realm.food).toBe(400);
  expect(farmCredit(sim.senses(), sim.year.facts!.income)).toBeUndefined();
});

test('the same nine mouths need thirteen in winter and only actual draws are reported', () => {
  const sim = dawn();
  sim.skip(934);
  expect(almanac({ sim }, sim.senses())).toContain('Winter: 13 upkeep');
  expect(sim.order({ type: 'court', place: 'highmere', deal: 'store' })).toBeNull();
  sim.skip(10);
  const card = almanac({ sim }, sim.senses());
  expect(card).toContain('Who will rule the valley?');
  for (const seat of sim.senses().seats) expect(card).toContain(seat.name + ' · ');
  expect(card).toContain('<details class="fr-supplies"><summary>Ardea’s supplies');
  expect(card).toContain('Reserve 56 · Drew 4');
  expect(card).toContain('13 food every 5s');
  expect(card).not.toContain('40 food for 60');
});
