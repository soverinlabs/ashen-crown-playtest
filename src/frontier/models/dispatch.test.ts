import { expect, test, vi } from 'vitest';
import { giveWord } from '../../brain/carry2';
import { keeps } from '../../sim/year';
import { SimBridge } from '../sim';
import { confirm, execute, gates, interpret, preview, remaining } from './dispatch';
import { amend } from './address';
import { departure, fieldReports, progress, whereabouts, witness } from './field';
import { deploy } from '../flow/journal';
import { account } from './relic';
import { localProvider } from './provider';

const written = localProvider({}, { name: 'Captions only', speak: vi.fn(), stop: vi.fn() });
async function read(sim: SimBridge, words: string) {
  const view = sim.senses();
  const { draft, trained } = await interpret(view, words, written);
  expect(trained).toBe(false);
  expect(draft, words).toBeDefined();
  return preview(view, draft!);
}

test.each([false, true])(
  'campaign %s · each village, seat, bridge, ford and keep resolves to the live site, not a grammar alias',
  async (campaign) => {
    const view = new SimBridge(17, campaign, campaign).senses();
    expect(view.villages).toHaveLength(10);
    for (const site of [
      ...view.villages!,
      ...view.seats,
      { name: 'Ardea Keep', ...keeps.player },
      { name: 'Pharah Keep', ...keeps.enemy },
      ...['Bridge', 'Ford'].flatMap((type) => [
        { name: `North ${type}`, x: 0, z: -14 },
        { name: `South ${type}`, x: 0, z: 14 },
      ]),
    ]) {
      const sim = new SimBridge(17, campaign, campaign);
      if (campaign) expect(sim.order({ type: 'household', action: 'first' })).toBeNull();
      const before = sim.year.journal.length;
      const proposed = await read(sim, `Bran, press ${site.name}.`);
      expect(proposed.lines[0]).toContain(site.name.replace('Ford', 'Bridge'));
      expect(proposed.lines[0]).toMatch(/3\sregiments/);
      const dispatch = confirm(sim, proposed);
      expect(sim.year.journal).toHaveLength(before);
      execute(sim, dispatch);
      expect(sim.year.journal).toHaveLength(before + 1);
      expect(sim.year.journal[before].command).toMatchObject({
        type: 'field',
        stance: 'press',
        pos: { x: site.x, z: site.z },
      });
      expect(dispatch.plan.steps[0].target).toEqual({ x: site.x, z: site.z });
    }
  },
);

test('a claim is not an acknowledgement, and a changed company invalidates review', async () => {
  const sim = new SimBridge();
  const proposed = await read(sim, 'Bran, press Fenacre');
  const site = () => sim.senses().villages!.find((item) => item.id === 'fenacre')!;
  execute(sim, confirm(sim, proposed));
  expect(site().owner).not.toBe('player');
  sim.year.units = sim.year.units.filter((unit) => unit.id !== sim.senses().own[0].id);
  expect(() => confirm(sim, proposed)).toThrow('changed');
  expect(sim.year.journal).toHaveLength(1);
});

test('reader troop and stance survive site binding; guesses, lost conditions and uncertain places do not', async () => {
  const sim = new SimBridge();
  const view = sim.senses();
  const trained = (text: string) => ({
    ...written,
    read: async () => ({ text: `${text}\nend`, trained: true }),
  });
  const result = await interpret(
    view,
    'Bran, hold Barley End',
    trained('bran hold our_mill start=now until=done'),
  );
  expect(result.trained).toBe(true);
  execute(sim, confirm(sim, preview(view, result.draft!)));
  expect(sim.year.journal[0].command).toMatchObject({ stance: 'hold', pos: { x: 7, z: 9 } });
  for (const words of [
    'Bran, hold Fenaker',
    'Bran, take Fenacre then Barley End',
    'Bran, take Fenacre if she comes',
    'Bran, hold the north bridge on my word',
    'Bran, hold the north bridge unless they return',
  ]) {
    expect(
      (await interpret(view, words, trained('bran hold north_crossing start=now until=done')))
        .draft,
    ).toBeUndefined();
  }
  expect(
    (
      await interpret(
        view,
        'Bran, take Fenacre',
        trained('we build_tower glasscourt start=now until=done'),
      )
    ).draft,
  ).toBeUndefined();
});

test('the signal releases only the actual Moths, once; retries are executor state, not a second word', async () => {
  const sim = new SimBridge();
  const dispatch = confirm(
    sim,
    await read(sim, 'Nessa’s Moths, hold the North Bridge on my word.'),
  );
  execute(sim, dispatch);
  expect(gates(dispatch)[0].label).toContain('Start 1');
  expect(sim.year.journal).toHaveLength(0);
  giveWord(dispatch.plan);
  execute(sim, dispatch);
  execute(sim, dispatch);
  expect(gates(dispatch)).toEqual([]);
  const ids = sim
    .senses()
    .own.filter((unit) => unit.army === 1 && unit.kind === 'moth')
    .map((unit) => unit.id);
  expect(ids).toHaveLength(1);
  expect(sim.year.journal).toHaveLength(1);
  expect(sim.year.journal[0].command).toMatchObject({ ids, stance: 'hold', pos: { x: 0, z: -14 } });
  const tower = confirm(sim, await read(sim, 'Build a tower at Redreach on my word'));
  execute(sim, tower);
  giveWord(tower.plan);
  execute(sim, tower);
  expect(tower.plan.steps[0]).toMatchObject({
    status: 'retrying',
    reason: 'Bring a squad within 7 of town.',
  });
  expect(gates(tower)).toHaveLength(0);
  sim.skip(30);
  execute(sim, tower);
  expect(tower.plan.steps[0].status).toBe('skipped');
  expect(sim.year.journal.filter((entry) => entry.side === 'player')).toHaveLength(1);
});

test('one signal can end and start multiple steps without recalling earlier orders', () => {
  const sim = new SimBridge();
  const proposal = preview(sim.senses(), {
    text: 'bran hold north_crossing start=now until=my_word\nnessa hold redreach start=my_word until=done\ntove hold elderfen start=my_word until=done\nend',
  });
  const dispatch = confirm(sim, proposal);
  execute(sim, dispatch);
  expect(gates(dispatch).map((item) => item.label.split(' · ')[0])).toEqual([
    'End 1',
    'Start 2',
    'Start 3',
  ]);
  expect(sim.year.journal).toHaveLength(1);
  giveWord(dispatch.plan);
  execute(sim, dispatch);
  expect(sim.year.journal).toHaveLength(3);
  expect(gates(dispatch)).toHaveLength(0);
});

test('the word ends the first written instruction and starts its successor', async () => {
  const sim = new SimBridge();
  const dispatch = confirm(
    sim,
    await read(
      sim,
      'Bran, hold Redreach until my word, then Nessa’s Moths, hold North Bridge, then Tove, fall back to Ardea Keep',
    ),
  );
  execute(sim, dispatch);
  expect(gates(dispatch).map((gate) => gate.label.split(' · ')[0])).toEqual(['End 1', 'Start 2']);
  giveWord(dispatch.plan);
  execute(sim, dispatch);
  expect(sim.year.journal).toHaveLength(2);
  expect(sim.year.journal[1].command).toMatchObject({ ids: ['player5'], pos: { x: 0, z: -14 } });
  expect(dispatch.plan.steps.map((step) => step.status)).toEqual(['done', 'running', 'waiting']);
});

test('reports distinguish travel, real hesitation, arrival, redirection and loss', async () => {
  const sim = new SimBridge();
  const say = vi.fn();
  const inspect = fieldReports(sim, say);
  const dispatch = confirm(sim, await read(sim, 'Bran, hold North Bridge'));
  execute(sim, dispatch);
  inspect(sim.senses());
  expect(say).toHaveBeenCalledWith('Bran', 'Understood. Marching to North Bridge.', false, [
    'player0',
    'player1',
    'player2',
  ]);
  const step = dispatch.plan.steps[0];
  const state = () => progress(sim.senses(), step.ids!, step.target!);
  const units = sim.year.units.filter((unit) => step.ids!.includes(unit.id));
  expect(state()).toBe('On the march');
  units[0].caution = -1;
  inspect(sim.senses());
  expect(state()).toContain('Waiting');
  expect(say.mock.lastCall?.[1]).toContain('outnumbered');
  delete units[0].caution;
  for (const unit of units) Object.assign(unit, unit.goal);
  inspect(sim.senses());
  expect(state()).toBe('Arrived');
  expect(say.mock.lastCall?.[1]).toContain('reached');
  sim.order({ type: 'field', ids: [units[0].id], stance: 'back' });
  inspect(sim.senses());
  expect(state()).toBe('Redirected');
  sim.year.units = sim.year.units.filter((unit) => unit.id !== units[1].id);
  inspect(sim.senses());
  expect(state()).toBe('1 lost contact');
  expect(say.mock.lastCall?.[1]).toContain('lost');
});

test('a sealed word cannot conscript a new Scout or replay a spent clause', async () => {
  const sim = new SimBridge();
  const dispatch = confirm(
    sim,
    await read(sim, 'Bran, hold Fenacre until my word, then Nessa, hold Barley End'),
  );
  execute(sim, dispatch);
  expect(sim.year.journal[0].command).toMatchObject({
    ids: ['player0', 'player1', 'player2'],
    pos: { x: -7, z: -9 },
  });
  const before = sim.senses().realm;
  expect(sim.order({ type: 'raise', army: 1, kind: 'scout' })).toBeNull();
  const after = sim.senses().realm;
  expect(after.gold).toBeLessThan(before.gold);
  giveWord(dispatch.plan);
  execute(sim, dispatch);
  expect(sim.year.journal).toHaveLength(2);
  expect(sim.senses().realm).toEqual(after);
  expect(dispatch.plan.word).toBe(false);
  expect(dispatch.plan.steps[0].status).toBe('running');
});

test('death, reassignment or a moved target pauses a sealed step before any order', async () => {
  for (const change of ['death', 'reassignment', 'target']) {
    const sim = new SimBridge();
    const dispatch = confirm(sim, await read(sim, 'Nessa, hold Fenacre on my word'));
    if (change === 'target') sim.year.villages!.find((site) => site.id === 'fenacre')!.x++;
    else if (change === 'death')
      sim.year.units = sim.year.units.filter((unit) => unit.id !== 'player5');
    else sim.year.units.find((unit) => unit.id === 'player5')!.army = 2;
    giveWord(dispatch.plan);
    execute(sim, dispatch);
    expect(sim.year.journal).toHaveLength(0);
    expect(dispatch.plan.steps[0].status).toBe('waiting');
    expect(dispatch.plan.word).toBe(false);
  }
});

test('take needs an answer on either path, and an amendment changes only the named part', async () => {
  const sim = new SimBridge();
  const view = sim.senses();
  for (const provider of [
    written,
    {
      ...written,
      read: async () => ({ trained: true, text: 'bran hold our_mill start=now until=done\nend' }),
    },
  ]) {
    const result = await interpret(view, 'Bran, take Fenacre', provider);
    expect(result.draft).toBeUndefined();
    expect(result.ask).toContain('Stay at the farm');
    expect(result.choices).toHaveLength(2);
  }
  const stay = amend(view, 'Bran, take Fenacre', 'Stay. Only the Moths. On my word.');
  expect(amend(view, 'Bran, take Fenacre', 'stay only the moths on my word')).toBe(stay);
  expect(amend(view, stay!, 'Change only the place to Barley End.')).toBe(
    amend(view, stay!, 'Barley End'),
  );
  const amended = await read(sim, amend(view, stay!, 'Barley End')!);
  expect(amended.lines[0]).toContain('Bran’s Moths: hold Barley End, on your word');
  expect(amended.seals[0].ids).toEqual(['player1']);
  expect(sim.year.journal).toHaveLength(0);
  const skeptical = {
    ...written,
    read: async () => ({ trained: true, text: 'bran press our_mill start=now until=done\nend' }),
  };
  expect((await interpret(view, 'Bran, hold Fenacre', skeptical)).retryWritten).toBe(true);
  expect((await interpret(view, 'Bran, hold Fenacre', skeptical, true)).trained).toBe(false);
  for (const phrase of [
    'Bran, hold Fenacre',
    'Bran, press Fenacre if winter comes',
    'Bran’s Moths, press Fenacre',
    'Bran’s Archers, press Fenacre',
    'Bran, press Fenacre until my word',
  ])
    expect((await interpret(view, phrase, skeptical)).draft, phrase).toBeUndefined();
});

test('each captain receives the same sealed destination for an explicit whole-host order', async () => {
  const sim = new SimBridge();
  const order = confirm(sim, await read(sim, 'Everyone, hold Fenacre'));
  execute(sim, order);
  expect(sim.year.journal).toHaveLength(1);
  expect(sim.year.journal[0].command).toMatchObject({
    type: 'field',
    ids: sim.senses().own.map((unit) => unit.id),
    pos: { x: -7, z: -9 },
  });
});

test('all eight kinds bind to actual banners, never to the grammar proxy or another namesake', async () => {
  const sim = new SimBridge();
  const original = sim.year.units[0];
  for (const [index, kind] of (
    ['warden', 'scout', 'archer', 'ram', 'levy', 'levy'] as const
  ).entries()) {
    sim.year.units.push({ ...original, id: `player${index + 9}`, kind });
  }
  for (const [index, title] of [
    'Kilns',
    'Moths',
    'Lancers',
    'Wardens',
    'Scouts',
    'Archers',
    'Rams',
    'Levies №14',
  ].entries()) {
    const draft = await read(sim, `Bran’s ${title}, hold Fenacre`);
    const id = `player${[0, 1, 2, 9, 10, 11, 12, 14][index]}`;
    expect(draft.seals[0].ids).toEqual([id]);
    execute(sim, confirm(sim, draft));
    expect(sim.year.journal.at(-1)?.command).toMatchObject({ ids: [id] });
  }
  const ambiguous = await interpret(sim.senses(), 'Bran’s Levies, hold Fenacre', written);
  expect(ambiguous.draft).toBeUndefined();
  expect(ambiguous.choices).toHaveLength(2);
  expect((await read(sim, ambiguous.choices![0].words)).seals[0].ids).toEqual(['player13']);
  for (const command of [
    'Send the Moths to Fenacre',
    'Move Bran’s Levies to Fenacre',
    'Bran’s   Levies, hold Fenacre',
  ]) {
    const question = await interpret(sim.senses(), command, written);
    expect(question.draft).toBeUndefined();
    expect(question.choices!.length).toBeGreaterThan(1);
    const clarified = await interpret(sim.senses(), question.choices![0].words, written);
    const words = clarified.choices?.[0].words ?? question.choices![0].words;
    expect((await read(sim, words)).seals[0].ids).toHaveLength(1);
  }
});

test('separate villages survive the shared mill token; stopped steps never bring back the sent prefix', async () => {
  const sim = new SimBridge();
  const order = confirm(
    sim,
    await read(sim, 'Bran, hold Fenacre until my word, then Nessa’s Moths, hold Barley End'),
  );
  execute(sim, order);
  expect(remaining(order)).toBe('Nessa’s Moths, hold Barley End');
  giveWord(order.plan);
  execute(sim, order);
  expect(sim.year.journal.map((entry) => entry.command)).toMatchObject([
    { pos: { x: -7, z: -9 } },
    { ids: ['player5'], pos: { x: 7, z: 9 } },
  ]);
  expect(remaining(order)).toBe('');
});

test('same dawn, same three: hold claims the farm after arrival while press diverts and loses riders', async () => {
  for (const stance of ['hold', 'press']) {
    const sim = new SimBridge();
    for (const [index, unit] of sim.senses().own.entries())
      sim.order({
        type: 'field',
        ids: [unit.id],
        stance: 'hold',
        pos: { x: -46 + (index % 3) * 2.6, z: (unit.army - 1) * 3.5 },
      });
    sim.skip(16);
    const order = confirm(sim, await read(sim, `Bran, ${stance} Fenacre`));
    execute(sim, order);
    expect(order.claims).toEqual([]);
    expect(order.seals[0].ids).toEqual(['player0', 'player1', 'player2']);
    sim.skip(126);
    execute(sim, order);
    const living = sim.senses().own.filter((unit) => order.seals[0].ids.includes(unit.id));
    expect(living).toHaveLength(stance === 'hold' ? 3 : 1);
    expect(order.claims).toEqual(stance === 'hold' ? ['Claimed by Ardea'] : []);
  }
});

test('reports use the named captain, visible rivals, stale marks and public oath only', () => {
  const view = new SimBridge().senses();
  const unit = view.own.find((item) => item.id === 'player5')!;
  const records = new Map([[unit.id, unit]]);
  const ask = () => whereabouts(view, 'Nessa, where are the Moths?', records)!;
  unit.caution = -1;
  expect(ask().text).toContain('awaiting confirmation');
  delete unit.caution;
  unit.stance = 'back';
  unit.goal = { ...keeps.player };
  unit.x = 0;
  expect(ask().text).toContain('falling back');
  Object.assign(unit, unit.goal);
  expect(ask().text).toContain('arrived');
  view.own = view.own.filter((item) => item.id !== unit.id);
  expect(ask().text).toContain('lost');
  expect(ask().draft).toBeUndefined();
  const seat = view.seats.find((item) => item.id === 'highmere')!;
  const report = () => witness(view, 'highmere');
  expect(report()).toContain('No one');
  const foe = {
    id: 'seen',
    kind: unit.kind,
    hp: 100,
    x: seat.x,
    z: seat.z,
    army: 0,
    moving: false,
  };
  view.foes.push(foe);
  expect(report()).toContain('now');
  view.foes = [];
  view.marks.push({ ...foe, tick: 66 });
  seat.oath = 'enemy';
  expect(report()).toContain('1:06');
  expect(report()).toContain('sworn to Pharah');
});

test('a farm taken while the step waited is not announced as a new capture on release', async () => {
  const sim = new SimBridge();
  const order = confirm(sim, await read(sim, 'Bran, hold Fenacre on my word'));
  sim.year.villages!.find((site) => site.id === 'fenacre')!.owner = 'player';
  giveWord(order.plan);
  execute(sim, order);
  execute(sim, order);
  expect(order.claims).toEqual([]);
  expect(sim.year.journal).toHaveLength(1);
});

const watch = 'Tove’s Wardens, hold North Bridge when we see enemies at Highmere';
test('a watch compares the entire condition and never mistakes a mill proxy for observed ground', async () => {
  const sim = new SimBridge();
  for (const token of [
    'enemies_at:redreach',
    'enemies_at:our_mill',
    'she_holds:highmere',
    'no_enemies_at:highmere',
  ]) {
    const reading = await interpret(sim.senses(), watch, {
      ...written,
      read: async () => ({
        trained: true,
        text: `tove_wardens hold north_crossing start=${token} until=done\nend`,
      }),
    });
    expect(reading.draft).toBeUndefined();
  }
  for (const trigger of [
    'when we see enemies at Fenacre',
    'if we see enemies at our mill',
    'if Highmere swears to no one',
    'if we lose sight of Highmere',
  ])
    expect(
      (await interpret(sim.senses(), `Tove, hold Fenacre ${trigger}`, written)).draft,
    ).toBeUndefined();
  for (const [trigger, condition] of [
    ['when we see enemies at South Bridge', 'enemies_at:south_crossing'],
    ['if Highmere swears to Ardea', 'we_hold:highmere'],
    ['if Highmere swears to Pharah', 'she_holds:highmere'],
    ['if Ardea is in danger', 'home_attacked'],
  ]) {
    const proposal = await read(sim, amend(sim.senses(), watch, trigger)!);
    expect(proposal.text).toContain(`start=${condition}`);
    expect(proposal.seals[0].ids).toEqual(['player7']);
  }
  sim.year.seats.find((seat) => seat.id === 'highmere')!.oath = 'enemy';
  expect(
    (await read(sim, amend(sim.senses(), watch, 'if Highmere swears to Pharah')!)).lines[0],
  ).toContain('Already true');
});

test('a ruling during preview needs a new read; a later step cannot trade then for a watch', async () => {
  const sim = new SimBridge();
  const words = amend(sim.senses(), watch, 'if Highmere swears to Pharah')!;
  const draft = await read(sim, words);
  sim.year.seats.find((seat) => seat.id === 'highmere')!.oath = 'enemy';
  expect(() => confirm(sim, draft)).toThrow('changed');
  expect(
    (await interpret(sim.senses(), `Bran, hold Fenacre, then ${words}`, written)).draft,
  ).toBeUndefined();
  const sealed = confirm(sim, await read(sim, `${words}, then Bran, hold Fenacre`));
  execute(sim, sealed);
  expect(sealed.receipts[0]).toContain('Public oath');
  expect(sim.year.journal.map((entry) => entry.command)).toMatchObject([{ ids: ['player7'] }]);
  expect(sealed.plan.steps[1].status).toBe('waiting');
});

test.each(['sight', 'oath', 'stop', 'redreach', 'divert'])(
  'Fair 17: wait for fresh testimony, %s',
  async (mode) => {
    const sim = new SimBridge();
    deploy(sim, 'Fair');
    const focus = sim.senses().seats.find((seat) => seat.id === 'highmere')!;
    const ids = () => sim.senses().own.map((unit) => unit.id);
    if (mode !== 'redreach') {
      sim.order({ type: 'field', ids: ids(), stance: 'hold', pos: { x: focus.x, z: focus.z } });
      sim.skip(120);
      sim.order({ type: 'field', ids: ids(), stance: 'back' });
    }
    const text =
      mode === 'oath'
        ? amend(sim.senses(), watch, 'if Highmere swears to Pharah')!
        : mode === 'redreach'
          ? watch.replace('Highmere', 'Redreach')
          : watch;
    const sealed = confirm(sim, await read(sim, text));
    execute(sim, sealed);
    expect(sealed.plan.steps[0].sent).toBeUndefined();
    if (mode === 'divert')
      sim.order({ type: 'field', ids: ['player7'], stance: 'hold', pos: { x: -30, z: 3 } });
    const initial = sim.year.journal.length;
    const stop = sim.onTick(() => execute(sim, sealed));
    sim.skip(219 - sim.year.tick);
    if (mode === 'stop') stop();
    sim.skip(54);
    const issued = sim.year.journal.slice(initial).filter((entry) => entry.side === 'player');
    if (mode === 'sight' || mode === 'oath') {
      expect(issued).toMatchObject([
        {
          tick: mode === 'sight' ? 220 : 261,
          command: { type: 'field', ids: ['player7'], stance: 'hold', pos: { x: 0, z: -14 } },
        },
      ]);
      expect(sealed.receipts[0]).toContain(mode === 'sight' ? 'sighted' : 'Public oath');
    } else expect(issued).toEqual([]);
    if (mode === 'divert') expect(sealed.changed).toBeDefined();
  },
);

test('stance edits replace the selected verb, leaving the trigger, place and recipients intact', async () => {
  const sim = new SimBridge();
  for (const [verb, answer, expected] of [
    ['march to', 'Stay', 'hold'],
    ['attack', 'Hold', 'hold'],
    ['defend', 'Press', 'press'],
    ['fall back to', 'Press', 'press'],
  ]) {
    const words = watch.replace('hold', verb);
    if (verb === 'march to')
      expect((await interpret(sim.senses(), words, written)).choices).toHaveLength(2);
    expect(amend(sim.senses(), words, answer)).toBe(watch.replace('hold', expected));
  }
  expect(amend(sim.senses(), watch, 'charge silently')).toBeUndefined();
});

test('ruin routes use the real patch and reveal only the observed search, then all finds', async () => {
  for (const [index, place] of [
    [0, 'fallen watchtower'],
    [2, 'drowned chapel'],
  ] as const) {
    const sim = new SimBridge();
    deploy(sim, 'Fair');
    const ask = await interpret(sim.senses(), `Bran, hold the ${place}`, written);
    expect(ask.ask).toBe('North or south?');
    const route = await read(sim, `Bran, hold the southern ${place}`);
    const report = () => account(sim.senses(), index)!;
    expect(report().text).toContain('No eyes');
    expect(route.seals[0].pos).toMatchObject(index ? { x: -30, z: 39 } : { x: -51, z: 34 });
    execute(sim, confirm(sim, route));
    sim.skip(21);
    if (!index) expect(report().text).toContain('2 sentries');
    sim.skip(43);
    if (!index) expect(report().text).toContain('12/20');
    expect(report().text).not.toContain('shard');
    sim.skip(8);
    expect(report().text).toContain(index ? 'Dawn shard' : 'Dusk shard');
    if (index) expect(report().text).toContain('Road Map');
    expect(report().bearer?.name).toBe('Bran');
  }
});

test('no enemy tracking; a lifted drop or moving bearer stops even a sealed step', async () => {
  const sim = new SimBridge();
  deploy(sim, 'Fair');
  sim.skip(314);
  const lost = sim.senses();
  const ring = lost.relics!.items.find((item) => item.id === 'ring')!;
  expect(account(lost, ring.origin!)!.text).toContain('trail lost');
  expect(
    (await interpret(sim.senses(), 'Bran, hold where the Oath Ring is', written)).draft,
  ).toBeUndefined();
  sim.skip(78);
  const command = await read(sim, 'Nessa’s Moths, hold where the Ember Banner fell on my word');
  expect(command.seals[0].pos).toEqual({ x: 30, z: 39 });
  const sealed = confirm(sim, command);
  delete sim.year.relics!.items.ember.drop;
  expect(() => confirm(sim, command)).toThrow('changed');
  giveWord(sealed.plan);
  execute(sim, sealed);
  expect(sealed.changed).toBeDefined();
  sim.year.relics!.items.ember.holder = { name: 'Bran', army: 0, side: 'player' };
  const position = await read(sim, 'Nessa’s Moths, hold where the Ember Banner is');
  sim.year.units.find((unit) => unit.army === 0 && unit.side === 'player')!.x++;
  expect(() => confirm(sim, position)).toThrow('changed');
});

test('Patient 17: two borrowed banners march home, not two losses', () => {
  const sim = new SimBridge();
  deploy(sim, 'Patient');
  for (const deal of ['gift', 'gift', 'marriage', 'call_banners'] as const) {
    expect(sim.order({ type: 'court', place: 'saltmere', deal })).toBeNull();
    if (sim.year.tick === 16) sim.skip(15);
  }
  const units = sim.senses().own.filter((unit) => unit.house === 'saltmere');
  const seen = new Map(units.map((unit) => [unit.id, unit]));
  expect([...seen.keys()]).toEqual(['player9', 'player10']);
  const say = vi.fn();
  const inspect = fieldReports(sim, say);
  sim.order({ type: 'field', ids: [...seen.keys()], stance: 'back' });
  sim.onTick(() => inspect());
  sim.skip(119);
  expect(whereabouts(sim.senses(), 'Bran, where are the Levies?', seen)?.text).toContain('№10');
  sim.skip(1);
  const reports = new Map(units.map((unit) => [unit.id, departure(sim.senses(), unit)]));
  sim.skip(10);
  const text = whereabouts(sim.senses(), 'Bran, where are the Levies?', seen, reports)!.text;
  expect(text.match(/marched home/g)).toHaveLength(2);
  expect(text).not.toContain('lost');
  expect(say.mock.calls.filter((call) => call[1].includes('marched home'))).toHaveLength(2);
});
