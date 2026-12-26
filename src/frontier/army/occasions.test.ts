import { describe, expect, it } from 'vitest';
import { deploy, resume } from '../flow/journal';
import { SimBridge } from '../sim';
import { play } from '../world/forks';
import { Occasions } from './occasions';
import { entry, salute, settle, stoppingOffset } from './motion';

describe('animation cues', () => {
  it('assembles a new levy once, leaving the existing host in place', () => {
    const sim = new SimBridge();
    const cues = new Occasions();
    cues.observe(sim, sim.senses());
    expect(cues.arrivals.size).toBe(0);
    expect(sim.order({ type: 'raise', army: 0, kind: 'levy' })).toBeNull();
    const view = sim.senses();
    cues.observe(sim, view);
    expect([...cues.arrivals]).toEqual([view.own.at(-1)!.id]);
    cues.observe(sim, view);
    expect(cues.arrivals.size).toBe(0);
    cues.observe(sim, sim.senses());
    expect(cues.arrivals.size).toBe(0);
  });

  it('salutes a live claim only among the companies at the site', () => {
    const sim = new SimBridge();
    const cues = new Occasions();
    deploy(sim, 'Fair');
    play(sim, 'claim', 45);
    cues.observe(sim, sim.senses());
    const waves: string[][] = [];
    for (let i = 0; i < 45; i++) {
      sim.skip(1);
      cues.observe(sim, sim.senses());
      if (cues.salutes.size) waves.push([...cues.salutes]);
    }
    expect(waves).toHaveLength(1);
    expect(waves[0].length).toBeGreaterThan(0);
    expect(waves[0].every((id) => ['player0', 'player1', 'player2'].includes(id))).toBe(true);
  });

  it('does not stage past claims or arrivals on a jump or journal restore', () => {
    const sim = new SimBridge();
    const cues = new Occasions();
    deploy(sim, 'Fair');
    cues.observe(sim, sim.senses());
    play(sim, 'claim', 100);
    cues.observe(sim, sim.senses());
    expect(cues.salutes.size).toBe(0);
    expect(sim.order({ type: 'raise', army: 0, kind: 'levy' })).toBeNull();
    const restored = new SimBridge();
    cues.observe(restored, restored.senses());
    resume(restored, sim.year);
    cues.observe(restored, restored.senses());
    expect(cues.arrivals.size).toBe(0);
    expect(cues.salutes.size).toBe(0);
  });

  it('brakes without overshooting and staggers the last step', () => {
    let last = 0;
    for (let i = 0; i <= 60; i++) {
      const alpha = i / 60;
      const current = alpha + (1 - alpha) * stoppingOffset(alpha);
      expect(current).toBeGreaterThanOrEqual(last);
      expect(current).toBeLessThanOrEqual(1);
      if (i === 59) expect(1 - current).toBeLessThan(0.002);
      last = current;
    }
    expect(last).toBe(1);
    expect(settle(0.14, 0, 0)).toBe(1);
    expect(settle(0.14, 9, 0.8)).toBe(0);
    expect(settle(1, 9, 0.8)).toBe(0);
  });

  it('brings the centre forward first and lowers weapons after the salute', () => {
    expect(entry(0.3, 0, 0, 0)).toBeGreaterThan(0);
    expect(entry(0.3, 6, 2, 0.8)).toBe(0);
    expect(entry(4, 12, 6, 1)).toBe(1);
    expect(salute(0.41, 0, 0, 0)).toBeGreaterThan(0.7);
    expect(salute(0.41, 10, 5, 1)).toBe(0);
    expect(salute(2.6, 12, 6, 1)).toBe(0);
  });
});
