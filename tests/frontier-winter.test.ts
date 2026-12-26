import { permissions, progress } from '../src/frontier/flow/progress';
import { ford } from '../src/frontier/flow/campaign';
import { arrivals } from '../src/frontier/flow/arrival';
import { destination } from '../src/sim/routes';
import { history, frontierReport } from '../src/frontier/flow/history';
import { expect, test } from 'vitest';
import { SimBridge } from '../src/frontier/sim';
import { deploy, resume, unbind } from '../src/frontier/flow/journal';
import { recordYear, replayYear } from '../src/sim/year';
import type { HouseholdOrder } from '../src/sim/household';
function start() {
  const s = new SimBridge(17, true, true);
  deploy(s, 'Fair');
  return s;
}
const act = (s: SimBridge, action: HouseholdOrder['action']) =>
  s.order({ type: 'household', action });
function reload(s: SimBridge) {
  const copy = new SimBridge();
  resume(copy, replayYear(recordYear(s.year)));
  expect(copy.year.household).toEqual(s.year.household);
  return copy;
}
test('Only the fed watch marches and Orra obeys after reload', () => {
  const s = start();
  expect(act(s, 'first')).toBeNull();
  expect(act(s, 'first')).toBeTruthy();
  expect(act(s, 'hold')).toBeNull();
  const march = (id: string) =>
    s.order({ type: 'field', ids: [id], pos: { x: -8, z: -10 }, stance: 'hold' });
  expect(march('player0')).toBeNull();
  expect(march('player3')).toContain('Hire');
  s.skip(285);
  const copy = reload(s);
  expect(copy.year.breakfast).toBe('waiting');
  expect(copy.year.realms.player.gold).toBe(6);
  expect(act(copy, 'second')).toBeNull();
  expect(copy.year.realms.player.gold).toBe(0);
  expect(act(copy, 'seize')).toBeTruthy();
});
test('witness and claim survive, settlement only once', () => {
  const s = start();
  expect(act(s, 'pledge')).toBeTruthy();
  expect(act(s, 'seize')).toBeNull();
  s.skip(10);
  const c = reload(s);
  expect(c.year.household?.witness).toBe(true);
  expect(act(c, 'settle')).toBeNull();
  expect(act(c, 'settle')).toBeTruthy();
});
test('the signed claim buys one breakfast', () => {
  const s = start();
  expect(act(s, 'writ')).toBeNull();
  expect(act(s, 'pledge')).toBeNull();
  expect(reload(s).year.household?.debt).toBe('wages');
});

import { span, stepYear, season } from '../src/sim/year';
import { relicTick, shards } from '../src/sim/relics';
import { canStrikeKeep } from '../src/sim/siege';
import { choices } from '../src/frontier/flow/watch';
test('the long calendar is campaign only and survives replay', () => {
  const s = start();
  expect(span(s.year)).toBe(960);
  expect(span(s.senses())).toBe(960);
  expect(span(new SimBridge(17, true).year)).toBe(480);
  expect(season(1919, s.year)).not.toBe('Winter');
  expect(season(1920, s.year)).toBe('Winter');
  expect(span(reload(s).year)).toBe(960);
});
test('courier can leave before breakfast, change jobs and keep a debt across reload', () => {
  const s = start();
  expect(act(s, 'courier')).toBeNull();
  expect(choices(s.year, 'north').some((c) => c.key === 'J')).toBe(false);
  expect(choices(s.year, 'fenacre').some((c) => c.key === 'J')).toBe(true);
  expect(act(s, 'deliver')).toBeNull();
  expect(act(s, 'buyer')).toBeNull();
  const copy = reload(s);
  expect(act(copy, 'collector')).toBeTruthy();
  expect(act(copy, 'deliver')).toBeNull();
  expect(copy.year.realms.player.gold).toBe(30);
  expect(copy.year.household?.report).toContain('earned a horse');
  expect(reload(copy).year.household?.done).toEqual(['courier']);
  expect(act(copy, 'deliver')).toBeTruthy();
  expect(act(copy, 'carrier')).toBeNull();
  expect(act(copy, 'deliver')).toBeNull();
  copy.skip(240);
  expect(copy.year.household?.cargo).toBeUndefined();
  expect(reload(copy).year.household?.debt).toBe('buyer');
});
test('a team refuses to overspend and a funded trip succeeds only at the mill', () => {
  const s = start();
  expect(s.order({ type: 'breakfast', choice: 'sell' })).toBeNull();
  expect(act(s, 'fund')).toBeTruthy();
  expect(act(s, 'send')).toBeNull();
  s.skip(5);
  const c = reload(s);
  const y = c.year;
  expect(y.household!.delivery?.budget).toBe(8);
  const unit = y.units.find((u) => u.id === 'player0')!;
  Object.assign(unit, { x: -7, z: -9, goal: { x: -7, z: -9 } });
  stepYear(y);
  expect(y.household!.report).toContain('refused');
  expect(y.household!.supplied).toBeFalsy();
  y.realms.player.gold = 20;
  expect(act(c, 'fund')).toBeNull();
  stepYear(y);
  expect(y.household!.supplied).toBe(true);
  expect(act(c, 'send')).toBeTruthy();
});
test.each(['access', 'secure', 'intercept'] as const)(
  '%s requires troops at Nysa and resolves once',
  (action) => {
    const s = start(),
      y = s.year;
    s.order({ type: 'breakfast', choice: 'sell' });
    expect(act(s, action)).toBeNull();
    expect(act(s, 'finish')).toBeTruthy();
    Object.assign(
      y.units.find((u) => u.id === 'player0')!,
      { x: -7, z: -9 },
    );
    y.realms.player.gold = 25;
    y.realms.enemy.gold = 50;
    y.villages!.find((v) => v.id === 'fenacre')!.owner = 'player';
    expect(act(s, 'finish')).toBeNull();
    expect(y.household!.result).toBe(action);
    expect(act(s, 'finish')).toBeTruthy();
  },
);
test('a camp requires a working village on the opposite bank', () => {
  const y = start().year,
    fort = y.siege!.forts.enemy;
  const unit = y.units.find((u) => u.id === 'player0')!;
  fort.gate.hp = 0;
  fort.camp = { since: 1, clear: 0 };
  expect(canStrikeKeep(y, unit, 'enemy')).toBe(false);
  const v = y.villages!.find((v) => v.x > 0)!;
  v.owner = 'player';
  v.burnedUntil = 0;
  expect(canStrikeKeep(y, unit, 'enemy')).toBe(true);
  v.burnedUntil = 300;
  expect(canStrikeKeep(y, unit, 'enemy')).toBe(false);
});
test('losing a shard at 59 seconds resets the winter win', () => {
  const y = start().year,
    r = y.relics!;
  const holder = { side: 'player' as const, army: 0, name: y.realms.player.captains![0].name };
  for (const id of shards) {
    const item = r.items[id];
    r.sites[item.site].found = true;
    item.holder = holder;
    item.since = 1;
  }
  const tick = (t: number) => {
    y.tick = t;
    relicTick(y, () => {});
  };
  tick(1920);
  expect(r.crown?.start).toBe(1920);
  delete r.items[shards[0]].holder;
  tick(1979);
  expect(r.crown).toBeUndefined();
  r.items[shards[0]].holder = holder;
  tick(1980);
  tick(2039);
  expect(y.winner).toBeNull();
  tick(2040);
  expect(y.winner).toBe('player');
});

test('Plain campaign reports keep the interrupted shard countdown and identify Pharah', () => {
  const y = start().year;
  y.winner = 'player';
  y.end = 'oaths';
  y.news.push({ tick: 0, relic: true, text: 'A shard fell. The reforging stopped.' });
  expect(history(y).changes.find((row) => row.kind === 'crown')?.text).toContain(
    'countdown stopped',
  );
  expect(frontierReport('Argos swears to Veyra under siege terms.')).toBe(
    'Argos votes for Pharah under siege terms.',
  );
});

test('the stall only offers food trips the player can fund', () => {
  const s = start();
  expect(s.order({ type: 'breakfast', choice: 'pay' })).toBeNull();
  const keys = () => choices(s.year, 'fish').map((c) => c.key);
  expect(keys()).toEqual([]);
  expect(choices(s.year, 'office').some((c) => c.key === 'J')).toBe(true);
  s.year.realms.player.gold = 8;
  expect(keys()).toEqual([]);
  s.year.realms.player.gold = 20;
  expect(keys()).toEqual(['Y']);
  expect(choices(s.year, 'fish')[0].label).toContain('20 gold');
  s.year.household!.result = 'access';
  expect(choices(s.year, 'fish')[0].label).toContain('8 gold');
});

test('new town names keep the same delivery targets after reload', () => {
  const s = start();
  expect(act(s, 'courier')).toBeNull();
  const copy = reload(s);
  expect(copy.senses().villages?.find((v) => v.id === destination(copy.year))?.name).toBe('Nysa');
  expect(act(copy, 'deliver')).toBeNull();
  expect(copy.year.seats.find((v) => v.id === destination(copy.year))?.name).toBe('Kyrene');
  expect(frontierReport('Highmere and Barley End')).toBe('Larisa and Enna');
});

test('practice uses the same map names without campaign restrictions', () => {
  const practice = new SimBridge(17, false, true);
  expect(practice.year.household).toBeUndefined();
  expect(practice.senses().villages?.find((site) => site.id === 'fenacre')?.name).toBe('Nysa');
  expect(practice.senses().seats.map((seat) => seat.name)).toEqual(
    start()
      .senses()
      .seats.map((seat) => seat.name),
  );
});

import { standing, authorityReason } from '../src/sim/authority';

test('a commoner cannot move guards locally or change their stance, even in a mixed order', () => {
  const s = start(),
    y = s.year;
  const hold = (...ids: string[]) => s.order({ type: 'field', ids, stance: 'hold' });
  expect(standing(y).title).toBe('Ardea resident');
  expect(hold('player0')).toContain('Hire');
  expect(
    s.order({ type: 'field', ids: ['player0'], pos: { x: -46, z: 0 }, stance: 'back' }),
  ).toContain('Hire');
  expect(act(s, 'first')).toBeNull();
  const before = y.journal.length;
  expect(hold('player0', 'player3')).toContain('Hire');
  expect(y.journal.length).toBe(before);
  expect(hold('player0')).toBeNull();
  expect(standing(reload(s).year).title).toBe('Guard leader');
});

test('the guards selling iron do not join Veyra until he pays them', () => {
  const s = start();
  s.skip(300);
  const c = reload(s);
  expect(c.year.household!.fed).toEqual([false, false]);
  expect(act(c, 'send')).toContain('Hire');
  expect(act(c, 'secure')).toContain('Recruit');
  expect(choices(c.year, 'fish').some((o) => o.label.includes('Hire'))).toBe(false);
  expect(choices(c.year, 'guards').filter((o) => o.label.includes('Hire'))).toHaveLength(1);
  const gold = c.year.realms.player.gold;
  expect(act(c, 'first')).toBeNull();
  expect(act(c, 'first')).toBeTruthy();
  expect(c.year.realms.player.gold).toBe(gold - 6);
  expect(reload(c).year.household!.fed).toEqual([true, false]);
});

test('work unlocks construction, local support permits towers, votes and trust govern command', () => {
  const s = start(),
    y = s.year;
  const build = { type: 'build', place: 'keep', work: 'walls' } as const;
  const tower = { type: 'court', place: 'glasscourt', deal: 'tower' } as const;
  const bridge = { type: 'bridge', crossing: 14, repair: false } as const;
  expect(s.order(build)).toContain('Finish a job');
  expect(act(s, 'first')).toBeNull();
  expect(s.order(tower)).toContain('support');
  for (const a of ['courier', 'deliver', 'deliver'] as const) expect(act(s, a)).toBeNull();
  expect(authorityReason(y, build)).toBeNull();
  expect(authorityReason(y, tower)).toBeNull();
  expect(s.order(bridge)).toContain('vote');
  y.seats[0].oath = 'player';
  expect(standing(y).title).toBe('Commander');
  expect(authorityReason(y, bridge)).toBeNull();
  const raise = { type: 'raise', army: 2, kind: 'levy' } as const;
  expect(authorityReason(y, raise)).toBeNull();
  y.realms.player.word = 1;
  expect(s.order(raise)).toContain('trust');
  expect(s.order(bridge)).toContain('trust');
  y.realms.player.word = 2;
  y.seats[0].oath = 'enemy';
  expect(s.order(raise)).toContain('vote');
});

test('a guard outside your command cannot complete an escort for you', () => {
  const s = start();
  expect(act(s, 'first')).toBeNull();
  expect(act(s, 'protector')).toBeNull();
  const atPetra = { x: -26, z: 20 };
  Object.assign(
    s.year.units.find((u) => u.id === 'player3')!,
    atPetra,
  );
  expect(act(s, 'deliver')).toContain('Bring a squad');
  Object.assign(
    s.year.units.find((u) => u.id === 'player0')!,
    atPetra,
  );
  expect(act(s, 'deliver')).toBeNull();
});

test('older campaign records reload with their original deployment and enforce new orders', () => {
  const s = start();
  const data = recordYear(s.year);
  delete data.options.priorOrders;
  delete data.options.priorSale;
  const copy = new SimBridge();
  const text = JSON.stringify({
    journal: data,
    binding: { lesson: { hunt: {} }, groups: [], assigned: [], selected: [], unpaid: [] },
  });
  const check = [...text].reduce((sum, c) => (Math.imul(sum, 31) + c.charCodeAt(0)) | 0, 0);
  const saved = unbind(JSON.stringify({ edition: 1, text, check }));
  resume(copy, saved.year);
  expect(copy.order({ type: 'field', ids: ['player0'], stance: 'hold' })).toContain('Hire');
  expect(act(copy, 'first')).toBeNull();
  expect(reload(copy).year.household!.fed).toEqual([true, false]);
});

test('life in Ardea stays local until Veyra earns command and town support', () => {
  const s = new SimBridge(17, true, true);
  deploy(s, 'Fair', 16, true);
  const y = s.year;
  expect(act(s, 'store-gold')).toBeNull();
  expect(y.realms.player.gold).toBe(7);
  expect(act(s, 'awning')).toBeNull();
  expect(act(s, 'awning')).toBeTruthy();
  s.skip(600);
  expect(y.breakfast).toBe('waiting');
  expect(y.calls.player).toEqual([]);
  expect(y.calls.enemy).toEqual([]);
  expect(y.villages!.every((v) => v.owner === 'neutral')).toBe(true);
  expect(y.journal.some((r) => r.side === 'enemy')).toBe(false);
  const copy = reload(s);
  expect(act(copy, 'take-gold')).toBeNull();
  expect(copy.year.realms.player.gold).toBe(12);
  expect(act(copy, 'first')).toBeNull();
  copy.skip(1);
  expect(copy.year.household?.atWar).toBeFalsy();
  copy.year.seats[0].oath = 'player';
  copy.year.realms.player.word = 2;
  copy.skip(1);
  expect(copy.year.household?.atWar).toBe(true);
});

test.each(['first', 'second'] as const)(
  'food run uses the hired %s squad after reload',
  (group) => {
    const s = new SimBridge(17, true, true);
    deploy(s, 'Fair', 16, true);
    for (const job of ['courier', 'deliver', 'deliver', group] as const)
      expect(act(s, job)).toBeNull();
    const copy = reload(s);
    expect(progress(copy.year).target).toBe('fish');
    expect(act(copy, 'fund')).toBeNull();
    const team = copy.year.household!.delivery!.ids;
    expect(team).toEqual(
      group === 'first' ? ['player0', 'player1', 'player2'] : ['player3', 'player4', 'player5'],
    );
    expect(act(copy, 'send')).toBeTruthy();
    expect(
      copy.order({ type: 'field', ids: team, stance: 'hold', pos: { x: -7, z: -9 } }),
    ).toBeNull();
    copy.skip(165);
    expect(copy.year.household?.supplied).toBe(true);
    expect(progress(copy.year).target).toBe('highmere');
    expect(copy.order({ type: 'court', place: 'highmere', deal: 'pledge' })).toBeNull();
    copy.skip(135);
    expect(copy.year.seats.find((t) => t.id === 'highmere')?.oath).toBe('player');
    expect(reload(copy).year.household?.atWar).toBe(true);
    copy.year.realms.player.gold = 4;
    expect(progress(copy.year).target).toBe('office');
    expect(progress(copy.year).detail).toContain('2 more gold');
    for (const action of ['courier', 'deliver', 'deliver'] as const)
      expect(act(copy, action)).toBeNull();
    expect(progress(copy.year).target).toBe('guards');
  },
);

test.each(['fenacre', 'glasscourt'])('mail at %s requires approaching the worker', (id) => {
  const check = arrivals([
    { kind: id === 'fenacre' ? 'village' : 'court', id, x: 0, z: 0, name: id },
  ]);
  const approach = (x: number) => check({ x, z: 0 }, 0.07, true, true, true, true, true)?.close;
  expect(approach(1)).toBe(false);
  expect(approach(0.4)).toBe(true);
});

test.each(['first', 'second'] as const)(
  'local campaign can win a majority with %s hired first',
  (group) => {
    const s = new SimBridge(17, true, true);
    deploy(s, 'Fair', 16, true);
    const y = s.year;
    for (const action of ['courier', 'deliver', 'deliver', group, 'fund'] as const) {
      s.skip({ courier: 12, deliver: 61, first: 65, second: 65, fund: 5 }[action]);
      expect(act(s, action)).toBeNull();
    }
    expect(
      s.order({
        type: 'field',
        ids: y.household!.delivery!.ids,
        stance: 'hold',
        pos: { x: -7, z: -9 },
      }),
    ).toBeNull();
    s.skip(165);
    expect(s.order({ type: 'court', place: progress(y).target!, deal: 'pledge' })).toBeNull();
    expect(progress(y).title).toBe('Keep your food promise');
    s.skip(135);
    expect(progress(y).target).toBe('guards');
    expect(act(s, group === 'first' ? 'second' : 'first')).toBeNull();
    // Hold the west and contest the crossing. Replenish losses and use
    // spare food and gold for the least supportive of those three towns.
    const towns = ['redreach', 'glasscourt', 'elderfen'];
    for (let i = 0; i < 79 && !y.winner; i++) {
      for (const [army, id] of towns.entries()) {
        const { x, z } = y.seats.find((t) => t.id === id)!;
        const units = y.units.filter((u) => u.side === 'player' && u.army === army);
        if (units.length < 6) s.order({ type: 'raise', army, kind: 'levy' });
        if (units.length)
          s.order({ type: 'field', ids: units.map((u) => u.id), stance: 'hold', pos: { x, z } });
      }
      const { id: place } = y.seats
        .filter((t) => towns.includes(t.id))
        .sort((a, b) => a.favor - b.favor)[0];
      if (y.realms.player.food > 40) s.order({ type: 'court', place, deal: 'pledge' });
      if (y.realms.player.gold > 100) s.order({ type: 'court', place, deal: 'feast' });
      s.skip(30);
    }
    expect(y.end).toBe('oaths');
    expect(y.seats.filter((s) => s.oath === 'player').length).toBeGreaterThanOrEqual(3);
    expect(y.winner).toBe('player');
    expect(replayYear(recordYear(y)).winner).toBe('player');
  },
);

test('working independently can earn a reputation without a horse or an army', () => {
  const s = new SimBridge(17, true, true);
  deploy(s, 'Fair', 16, true);
  expect(act(s, 'invest')).toBeNull();
  expect(progress(s.year).title).toContain('share');
  s.skip(166);
  expect(s.year.household!.freight?.earned).toBe(20);
  expect(s.year.realms.player.gold).toBe(24);
  expect(s.year.household!.done).toBeUndefined();
  expect(s.year.household!.fed.some(Boolean)).toBe(false);
  expect(progress(s.year).target).toBe('guards');
  s.skip(2750);
  expect(s.year.winner).toBeFalsy();
  expect(progress(s.year).title).not.toContain('vote');
  expect(replayYear(recordYear(s.year)).tick).toBe(s.year.tick);
  expect(act(s, 'courier')).toBeNull();
});

test.each([
  { z: 0, reroute: 'none', expected: [-1, -1, -1] },
  { z: 1, reroute: 'none', expected: [1, 1, 1] },
  { z: 1, reroute: 'closure', expected: [-1, -1, -1] },
  { z: 1, reroute: 'split', expected: [1, 1, -1] },
])(
  'guards share a bridge after reload, destination z=$z, reroute=$reroute',
  ({ z, reroute, expected }) => {
    const s = new SimBridge(17, true, true);
    deploy(s, 'Fair', 16, true);
    for (const action of [
      'day-begin',
      'day-home',
      'day-lift',
      'day-pay',
      'day-baker',
      'unload',
      'first',
    ] as const)
      expect(act(s, action)).toBeNull();
    const ids = s.year.units.filter((u) => u.side === 'player' && u.army === 0).map((u) => u.id);
    expect(s.order({ type: 'field', ids, stance: 'hold', pos: { x: 26, z } })).toBeNull();
    s.skip(25);
    const copy = reload(s);
    if (reroute === 'closure')
      copy.year.bridge = { crossing: 14, closes: copy.year.tick, opens: copy.year.tick + 160 };
    if (reroute === 'split')
      expect(
        copy.order({ type: 'field', ids: [ids[2]], stance: 'hold', pos: { x: 26, z: -30 } }),
      ).toBeNull();
    const bridges = new Map<string, number>();
    for (let i = 0; i < 135; i++) {
      copy.skip(1);
      for (const unit of copy.year.units) {
        if (ids.includes(unit.id) && Math.abs(unit.x) < 2.5)
          bridges.set(unit.id, Math.sign(unit.z));
      }
    }
    expect(bridges.size).toBe(3);
    expect(ids.map((id) => bridges.get(id))).toEqual(expected);
  },
);

test('the baker pays for three guards who escort Petra workers to North Bridge exactly once', () => {
  let s = new SimBridge(17, true, true);
  deploy(s, 'Fair', 16, true);
  const press = (place: string, key: string) => {
    const choice = choices(s.year, place).find((c) => c.key === key);
    expect(choice, place + ' / ' + key).toBeDefined();
    return s.order(choice!.order);
  };
  for (const action of ['day-begin', 'day-home', 'day-lift', 'day-pay', 'day-baker'] as const)
    expect(act(s, action)).toBeNull();
  s.skip(80);
  expect(act(s, 'unload')).toBeNull();
  expect(s.year.realms.player.gold).toBe(8);
  expect(press('guards', 'Y')).toBeNull();
  expect(press('office', 'U')).toBeNull();
  expect(destination(s.year)).toBe('greycut');
  expect(press('greycut', 'J')).toMatch(/squad/);
  expect(s.year.realms.player.gold).toBe(2);
  const ids = s
    .senses()
    .own.filter((u) => u.army === 0)
    .map((u) => u.id);
  expect(ids).toHaveLength(3);
  const { x, z } = s.year.villages!.find((v) => v.id === 'greycut')!;
  expect(s.order({ type: 'field', ids, stance: 'hold', pos: { x, z } })).toBeNull();
  s.skip(64);
  expect(press('greycut', 'J')).toBeNull();
  expect(destination(s.year)).toBe('north');
  expect(press('north', 'J')).toMatch(/squad/);

  const missed = reload(s);
  missed.skip(missed.year.household!.cargo!.due - missed.year.tick);
  expect(act(missed, 'deliver')).toMatch(/No delivery/);
  expect(act(missed, 'day-supper')).toBeTruthy();
  expect(missed.year.realms.player.gold).toBe(2);
  expect(missed.year.household!.done ?? []).toEqual([]);
  expect(permissions(missed.year).horse).toBe(true);

  expect(s.order({ type: 'field', ids, stance: 'press', pos: ford })).toBeNull();
  s.skip(29);
  s = reload(s);
  s.skip(65);
  const support = () => s.year.seats.find((t) => t.id === 'redreach')!.favor;
  const before = support();
  expect(press('north', 'J')).toBeNull();
  expect(act(s, 'deliver')).toMatch(/No delivery/);
  s = reload(s);
  expect(act(s, 'deliver')).toMatch(/No delivery/);
  expect(s.year.realms.player.gold).toBe(38);
  expect(support()).toBe(before + 2);
  expect(s.year.household!.done).toEqual(['protector']);
  expect(s.year.household!.report).toContain('Helena’s kitchen');
  expect(s.year.household!.report).not.toContain('earned a horse');
  const trust = s.year.realms.player.word;
  expect(act(s, 'day-supper')).toBeNull();
  const served = s.year.tick;
  s = reload(s);
  expect(s.year.household!.day!.workersFedAt).toBe(served);
  expect(act(s, 'day-supper')).toBeTruthy();
  expect(s.year.realms.player.gold).toBe(34);
  expect(s.year.realms.player.word).toBe(Math.min(10, trust + 1));
  expect(permissions(s.year)).toMatchObject({ horse: true, lead: true, train: true });
});
