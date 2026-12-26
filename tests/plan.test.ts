import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readSimple } from '../src/ai/plan-simple';
import { command, exportReplay, replay, step } from '../src/sim/engine';
import { canGive, meaning } from '../src/sim/plan';
import { checkProposal } from '../src/ai/plan-reader';
import { createState } from '../src/sim/state';
import { actions, grade } from '../scripts/plan-exam';
import type { State } from '../src/sim/types';

const quiet = (seed = 3) => createState(seed, { ai: false, director: false });
function follow(s: State, text: string) {
  const reading = readSimple(text);
  expect(command(s, 'player', { type: 'plan', text, steps: reading.steps, rules: reading.rules })).toBeNull();
  return reading;
}

describe('spoken plans', () => {
  it('reads the forty sentences the way the exam file says, and carries out 30', async () => {
    const result = await grade('plan/forty.json');
    expect(result.right).toBe(40);
    expect(result.wrongSure).toBe(0);
    expect(result.did).toBe(30);
    expect(result.asked).toBe(result.askDue);
    expect(result.covered).toBeLessThan(result.did);
    const work = actions('plan/forty.json');
    expect(work.presses).toBe(10);
    expect(work.follow).toBeGreaterThan(10);
  });

  it('reads the Glasscourt plan as hold, then Redreach, and keep the commander safe', () => {
    const reading = readSimple(
      "Hold Glasscourt until we've got Saltmere, then everyone go to Redreach. Don't risk the commander.",
    );
    expect(meaning(reading)).toBe(
      meaning({
        steps: [
          {
            id: 's1',
            who: 'everyone',
            do: 'hold',
            place: 'glasscourt',
            start: { fact: 'now' },
            until: { fact: 'holds', side: 'player', place: 'saltmere' },
            ifFail: 'ask',
          },
          {
            id: 's2',
            who: 'everyone',
            do: 'move',
            place: 'redreach',
            start: { fact: 'now' },
            until: { fact: 'done' },
            after: 's1',
            ifFail: 'ask',
          },
        ],
        rules: [{ rule: 'keep-safe', who: 'commander' }],
        cannot: [],
        unclear: [],
      }),
    );
    expect(reading.sure).toBe(true);
    expect(reading.lines.join(' ')).toMatch(/Glasscourt/);
    expect(reading.lines.join(' ')).toMatch(/commander/i);
  });

  it('replays 100 wars that include a plan', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const s = createState(seed);
      const reading = readSimple('Hold this ground. Shoot, and do not chase.');
      command(s, 'player', {
        type: 'plan',
        text: 'Hold this ground. Shoot, and do not chase.',
        steps: reading.steps,
        rules: reading.rules,
      });
      step(s, 25);
      if (seed % 2 === 0) {
        const id = s.units.find((u) => u.side === 'player' && u.kind === 'warden')!.id;
        command(s, 'player', { type: 'order', ids: [id], pos: { x: -18, z: 4 } });
        step(s, 10);
      }
      expect(replay(exportReplay(s))).toEqual(s);
    }
  });

  it('still chases when there is no plan, and holds still when the plan says so', () => {
    const open = quiet();
    const hunter = open.units.find((u) => u.side === 'player' && u.kind === 'warden')!;
    const foe = open.units.find((u) => u.side === 'enemy' && u.kind === 'warden')!;
    hunter.x = 0;
    hunter.z = 0;
    foe.x = 6;
    foe.z = 0;
    for (const u of open.units) if (u !== hunter && u !== foe) u.x = u.side === 'player' ? -40 : 40;
    step(open, 10);
    expect(hunter.orders.some((o) => o.target === foe.id)).toBe(true);

    const held = quiet();
    follow(held, 'Hold this ground. Shoot, and do not chase.');
    const parked = held.units.find((u) => u.side === 'player' && u.kind === 'warden')!;
    const rival = held.units.find((u) => u.side === 'enemy' && u.kind === 'warden')!;
    const spot = { x: parked.x, z: parked.z };
    rival.x = parked.x + 6;
    rival.z = parked.z;
    step(held, 20);
    expect(Math.hypot(parked.x - spot.x, parked.z - spot.z)).toBeLessThan(1);
    expect(parked.orders[0]?.stance).toBe('hold');
    expect(parked.orders.some((o) => o.target === rival.id)).toBe(false);
  });

  it('asks about her purse when the sentence itself cannot be followed', () => {
    const s = quiet();
    follow(s, 'See the east before I send the army');
    s.gold.enemy = 240;
    s.timber.enemy = 35;
    step(s, 3);
    expect(s.events.some((e) => e.type === 'captain' && /pay for a capital/.test(e.text ?? ''))).toBe(
      true,
    );
  });

  it('asks when a surprise breaks the plan, and stays quiet when the plan already covers it', () => {
    const cases: { ask: boolean; run: () => State }[] = [
      {
        ask: true,
        run: () => {
          const s = quiet();
          follow(s, 'Take Glasscourt.');
          const foes = s.units.filter((u) => u.side === 'enemy').slice(0, 2);
          foes.forEach((u, i) => {
            u.x = -35;
            u.z = 12 + i;
          });
          step(s, 2);
          return s;
        },
      },
      {
        ask: true,
        run: () => {
          const s = quiet();
          follow(s, 'Hold Glasscourt.');
          const seat = s.sites.find((t) => t.id === 'glasscourt')!;
          seat.owner = 'player';
          step(s);
          seat.owner = 'enemy';
          step(s);
          return s;
        },
      },
      {
        ask: true,
        run: () => {
          const s = quiet();
          follow(s, 'Have the moths hold Glasscourt.');
          step(s, 2);
          return s;
        },
      },
      {
        ask: true,
        run: () => {
          const s = quiet();
          s.gold.player = 0;
          follow(s, 'Raise a camp where the fight is then walk the Stonebinder out');
          step(s, 30);
          return s;
        },
      },
      {
        ask: true,
        run: () => {
          const s = quiet();
          follow(s, 'Hold this ground. Shoot, and do not chase.');
          s.gold.enemy = 240;
          s.timber.enemy = 35;
          step(s, 2);
          return s;
        },
      },
      {
        ask: false,
        run: () => {
          const s = quiet();
          follow(s, 'Take Glasscourt.');
          step(s, 5);
          return s;
        },
      },
      {
        ask: false,
        run: () => {
          const s = quiet();
          follow(s, 'Tell me before she can afford a capital');
          s.gold.enemy = 240;
          s.timber.enemy = 35;
          step(s, 2);
          return s;
        },
      },
      {
        ask: false,
        run: () => {
          const s = quiet();
          follow(s, 'Leave one squad on a capital so she cannot buy it');
          s.gold.enemy = 240;
          s.timber.enemy = 35;
          step(s, 2);
          expect(
            s.events.some((e) => e.text === 'She can pay for a capital. One squad will hold the one she would buy.'),
          ).toBe(true);
          return s;
        },
      },
      {
        ask: false,
        run: () => {
          const s = quiet();
          follow(s, 'Take Glasscourt.');
          const foe = s.units.find((u) => u.side === 'enemy')!;
          foe.x = -35;
          foe.z = 12;
          step(s, 2);
          return s;
        },
      },
      {
        ask: false,
        run: () => {
          const s = quiet();
          follow(s, 'The commander must survive whatever else happens.');
          s.units.filter((u) => u.side === 'enemy').slice(0, 2).forEach((u, i) => {
            u.x = -35;
            u.z = 12 + i;
          });
          step(s, 3);
          return s;
        },
      },
      {
        ask: false,
        run: () => {
          const s = quiet();
          follow(s, 'Fall back to the keep when her army shows up');
          s.units.filter((u) => u.side === 'enemy').slice(0, 2).forEach((u, i) => {
            u.x = -35;
            u.z = 12 + i;
          });
          step(s, 3);
          return s;
        },
      },
      {
        ask: false,
        run: () => {
          const s = quiet();
          follow(s, 'Moths take seats kilns sit on our keep Stonebinders build camps and those jobs never mix');
          step(s, 5);
          return s;
        },
      },
      {
        ask: false,
        run: () => {
          const s = quiet();
          follow(s, 'Have the moths hold Glasscourt.');
          step(s, 2);
          command(s, 'player', { type: 'plan-answer', choice: 'b' });
          step(s, 5);
          return s;
        },
      },
    ];
    const asked = cases.filter((item) => item.ask);
    const quietOnes = cases.filter((item) => !item.ask);
    const hits = asked.filter((item) => item.run().plan?.question).length;
    const alarms = quietOnes.filter((item) => item.run().plan?.question).length;
    expect(hits / asked.length).toBeGreaterThanOrEqual(0.9);
    expect(alarms / quietOnes.length).toBeLessThanOrEqual(0.1);
  });

  it('warns once when an order breaks a standing rule, and a hand order is not overwritten', () => {
    const s = quiet();
    follow(s, 'The commander must survive whatever else happens.');
    const hero = s.units.find((u) => u.side === 'player' && u.kind === 'commander')!;
    command(s, 'player', { type: 'order', ids: [hero.id], pos: { x: 20, z: 20 } });
    command(s, 'player', { type: 'order', ids: [hero.id], pos: { x: 22, z: 18 } });
    const warnings = s.events.filter((e) => e.text?.includes('risks the commander'));
    expect(warnings).toHaveLength(1);
    step(s, 15);
    expect(hero.x).toBeGreaterThan(-28);

    const held = quiet();
    follow(held, 'Hold this ground. Shoot, and do not chase.');
    const warden = held.units.find((u) => u.side === 'player' && u.kind === 'warden')!;
    command(held, 'player', { type: 'order', ids: [warden.id], pos: { x: 10, z: 10 } });
    step(held, 12);
    expect(warden.orders[0]?.pos.x).toBeGreaterThan(5);
    expect(warden.orders[0]?.stance).not.toBe('hold');
    const others = held.units.filter((u) => u.side === 'player' && u.id !== warden.id);
    expect(others.every((u) => u.orders[0]?.stance === 'hold')).toBe(true);
  });

  it('asks when a step names a place that is not on the map, and a new plan says it replaced the old one', () => {
    const s = quiet();
    expect(
      command(s, 'player', {
        type: 'plan',
        text: 'Go to Atlantis.',
        steps: [
          {
            id: 's1',
            who: 'everyone',
            do: 'move',
            place: 'atlantis',
            start: { fact: 'now' },
            until: { fact: 'done' },
            ifFail: 'ask',
          },
        ],
        rules: [],
      }),
    ).toBeNull();
    step(s, 29);
    expect(s.plan?.question).toBeNull();
    step(s, 1);
    expect(s.plan?.question?.text).toBe('That place is not on this map.');
    follow(s, 'Hold this ground. Shoot, and do not chase.');
    expect(s.events.some((e) => e.text === "We'll follow that, and drop the plan we had.")).toBe(true);
    expect(s.plan?.question).toBeNull();
  });

  it('waits for the capital she would buy instead of calling it a missing place', () => {
    const s = quiet();
    command(s, 'player', {
      type: 'plan',
      text: 'Hold the capital she would buy.',
      steps: [
        {
          id: 's1',
          who: 'one-warden',
          do: 'hold',
          place: 'buy-seat',
          start: { fact: 'now' },
          until: { fact: 'never' },
          ifFail: 'ask',
        },
      ],
      rules: [],
    });
    step(s, 40);
    expect(s.plan?.question).toBeNull();
  });

  it('lets the captains take a sentence they cannot follow, and not one that is unclear', () => {
    expect(canGive(readSimple('See the east before I send the army'))).toBe(true);
    expect(canGive(readSimple('Let her take this mill so her army clumps then hit the clump'))).toBe(false);
    expect(canGive(readSimple('Hold this ground. Shoot, and do not chase.'))).toBe(true);
  });

  it('keeps a real mill or pit when the letter proposal names it', () => {
    const named = (place: string, words: string) =>
      checkProposal(
        {
          steps: [
            {
              who: 'everyone',
              do: 'move',
              place,
              start: { fact: 'now' },
              until: { fact: 'done' },
            },
          ],
          rules: [],
          cannot: [],
          unclear: [],
        },
        words,
      );
    expect(named('fir-mill', 'march to the fir mill').steps[0]?.place).toBe('fir-mill');
    expect(named('chalk-pit', 'hold the chalk pit').unclear).toEqual([]);
    expect(named('glass-pit', 'take the glass pit').sure).toBe(true);
    expect(named('atlantis', 'go to atlantis').unclear).toContain('which-seat');
    expect(named('fir-mill', 'march east').steps).toEqual([]);
  });

  it('stores an honest exam file for all forty sentences', () => {
    const rows = JSON.parse(readFileSync('plan/forty.json', 'utf8')) as {
      id: number;
      text: string;
      expect: { steps: unknown[]; rules: unknown[]; cannot: string[]; unclear: string[] };
    }[];
    expect(rows).toHaveLength(40);
    expect(rows.filter((row) => row.expect.cannot.length || row.expect.unclear.length)).toHaveLength(10);
    for (const row of rows) expect(meaning(readSimple(row.text))).toBe(meaning(row.expect));
  });
});
