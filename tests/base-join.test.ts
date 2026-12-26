import { expect, test } from 'vitest';
import { senses } from '../src/brain';
import { baseTrial } from '../src/brain/trials';
import { payCourts, reportCall } from '../src/sim/politics';
import { issue, newYear, recallYear, type Year } from '../src/sim/year';
import { fightReport, headlines } from '../src/ui/year-advice';
import { audience, roster, villageCard } from '../src/ui/year-cards';
import { ledgerPage } from '../src/ui/year-ledgers';
import { relicPanel } from '../src/ui/year-relics';
import { siegePanel } from '../src/ui/year-siege';

test('only real deposits make the tribute news, with no zero parts', () => {
  const year = newYear(17, null, 9);
  year.tick = 480;
  year.seats[0].oath = year.seats[1].oath = 'player';
  Object.assign(year.realms.player, { gold: 500, food: 390, timber: 300 });
  payCourts(year, 480);
  expect(year.news.map((item) => item.text)).toEqual(['Redreach tribute to you: 10 food.']);
  const call = { id: 32, need: 'trade', place: 'glasscourt', expires: 509 } as const;
  reportCall(year, 'player', call, 'opened');
  reportCall(year, 'player', call, 'expired');
  expect(year.news.slice(-2).map((item) => item.text)).toEqual([
    'Glasscourt asks you for a trade within 29s.',
    'Glasscourt’s request for a trade lapsed.',
  ]);
});

test('a threat to our village leads two headlines without deleting or leaking dispatches', () => {
  const year = newYear(17, null, 9);
  year.villages![0].owner = 'player';
  const news: Year['news'] = [
    { tick: 0, world: true, text: 'Bandit raid on Hazelwick in 30s.' },
    { tick: 0, world: true, text: 'Rain cleared.' },
    { tick: 0, world: true, text: 'Bandits ride for Thornwood.' },
    { tick: 0, world: true, text: 'Caravan set out.' },
    { tick: 0, world: true, side: 'enemy', text: 'Private orders.' },
  ];
  const view = senses(year, 'player');
  expect(headlines(view, news)).toEqual([news[0], news[2]]);
  const ledger = ledgerPage('Realm', view, year.facts!, undefined, news);
  for (const item of news.slice(0, 4)) expect(ledger).toContain(item.text);
  expect(ledger).not.toContain('Private orders.');
  expect(siegePanel(view, [])).toContain('Walls of Dawn Keep');
  expect(siegePanel(senses(year, 'enemy'), [])).toContain('Walls of Dusk Keep');
});

test('Dawn Keep reports the first camp, climb, rams, sally and breach of war 206', () => {
  const { year } = baseTrial(206);
  const view = (tick: number) => senses(recallYear(year, tick), 'player');
  const panel = (tick: number) => siegePanel(view(tick), []);
  expect(panel(946)).toContain('Walls of Dawn Keep');
  expect(panel(947)).toContain('Veyra’s camp since 15:47');
  expect(panel(1033)).toContain('Enemy Levies climbing · 9/10s');
  expect(panel(1034)).not.toContain('Enemy Levies climbing');
  expect(panel(1263)).toContain('A ram is at the gate.');
  const siege = recallYear(year, 1275);
  expect(siegePanel(senses(siege, 'player'), [])).toContain('2 rams are at the gate.');
  expect(issue(siege, 'player', { type: 'siege', action: 'sally' })).toBeNull();
  expect(headlines(senses(siege, 'player'), siege.news)[0].text).toContain(
    'sallies from Dawn Keep',
  );
  expect(panel(1276)).toContain('Gate 21 / 110 · Open');
  expect(panel(1278)).toContain('Gate 0 / 110 · Broken');
  expect(fightReport(view(1278), [])?.text).toContain('gate at Dawn Keep');
});

test.each([0, 1, 2, 29])('news and live cards in joined war %i read cleanly', (index) => {
  const pages: string[] = [];
  const { year } = baseTrial(index, (state) => {
    if (state.tick % 60 && !state.winner) return;
    const view = senses(state, 'player');
    pages.push(
      roster(view, 0, []),
      siegePanel(view, []),
      relicPanel(view.relics!, view.tick, false),
    );
    for (const page of ['Realm', 'Army', 'Courts'])
      pages.push(ledgerPage(page, view, state.facts!));
    for (const seat of view.seats) pages.push(audience(view, seat, []));
    for (const site of view.villages!) pages.push(villageCard(view, site, [], 0));
  });
  pages.push(...year.news.map((item) => item.text));
  if (index === 29)
    expect(year.facts!.deeds.filter((item) => item.text.startsWith('Won a feud'))).toEqual([
      { tick: 777, name: 'Rusk', points: 2, text: 'Won a feud with Elderfen' },
      { tick: 1051, name: 'Rusk', points: 2, text: 'Won a feud with Redreach' },
    ]);
  const broken =
    /\b(?:undefined|NaN|You (?:takes|loses|has|is|sallies)|Veyra lose|1 bands|1 tomb guards)\b|\b(the|a|to|you|your|of) \1\b/i;
  expect(pages.flatMap((page) => page.match(broken)?.[0] ?? [])).toEqual([]);
});
