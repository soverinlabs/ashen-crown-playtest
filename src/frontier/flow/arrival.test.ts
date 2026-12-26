import { expect, test } from 'vitest';
import { SimBridge } from '../sim';
import { deploy, resume } from './journal';
import { recordYear, replayYear } from '../../sim/year';
import { arrivals, places } from './arrival';

test.each(['credit', 'sell', 'pay'] as const)(
  'first watch · %s changes a different resource and survives replay',
  (choice) => {
    const sim = new SimBridge(17, true);
    deploy(sim, 'Fair');
    const y = sim.year,
      r = y.realms.player,
      gate = y.siege!.forts.player.gate;
    const start = sim.senses().own;
    expect(start.map((u) => u.army)).toEqual([0, 0, 0, 1, 1, 1]);
    expect([r.gold, r.food]).toEqual([12, 0]);
    const command = {
      type: 'field' as const,
      ids: [start[0].id],
      stance: 'hold' as const,
      pos: { x: -7, z: -9 },
    };
    expect(sim.order(command)).toContain('Feed');
    const word = r.word;
    expect(sim.order({ type: 'breakfast', choice })).toBeNull();
    expect(sim.order({ type: 'breakfast', choice })).toBeTruthy();
    expect(r.food).toBe(6);
    expect(r.gold).toBe(choice === 'pay' ? 0 : 12);
    expect(gate.hp).toBe(choice === 'sell' ? Math.floor(gate.max / 2) : gate.max);
    expect(r.word).toBe(word - Number(choice === 'credit'));
    expect(sim.order(command)).toBeNull();
    sim.skip(4);
    const save = replayYear(recordYear(y));
    const copy = new SimBridge();
    resume(copy, save);
    expect(recordYear(copy.year)).toEqual(recordYear(y));
    expect(copy.year.breakfast).toBe(choice);
  },
);
test('Orra feeds the guard at the watch without a duplicate replay order', () => {
  const sim = new SimBridge(17, true);
  deploy(sim, 'Patient');
  sim.skip(284);
  expect(sim.year.breakfast).toBe('sell');
  expect(replayYear(recordYear(sim.year)).breakfast).toBe('sell');
});
test('arrival requires movement and rest, rearms after leaving and ignores map travel', () => {
  const sim = new SimBridge();
  const sites = places(sim.senses()),
    bell = sites.find((p) => p.id === 'fenacre')!;
  const check = arrivals(sites);
  const stop = () =>
    Array.from({ length: 20 }, () => check(bell, 0.07, true, false, true, false)).filter(
      (x) => x?.ready,
    ).length;
  expect(stop()).toBe(0);
  check(bell, 0.05, true, true, false, false);
  check(bell, 0.05, false, false, false, false);
  expect(stop()).toBe(0);
  for (let j = 0; j < 2; j++) {
    check(bell, 0.05, true, true, false, false);
    expect(stop()).toBe(1);
    expect(stop()).toBe(0);
    check({ x: 30, z: 2 }, 0.05, true, true, false, false);
  }
});
