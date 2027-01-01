import { describe, it, expect } from 'vitest';
import { dockSim } from '../graphics/dockSim.js';
import { region } from '../graphics/region.js';
const map = region();
map.index();

describe('Cassian at South Docks', () => {
  it('A: keeps the unpaid company local even after food arrives and counts only arrivals', () => {
    const { state: s, order, step } = dockSim(map, false);
    order('grain');
    order('escort', 2);
    order('march', 2);
    expect(s.two.status).toBe('ready');
    order('hold', 2);
    order('escort', 1);
    for (let i = 0; i < 200 && !s.safe; i++) step(1);
    expect(s.grain).toBe('delivered');
    expect(s.two.status).toBe('holding');
    expect(s.paid).toBe(false);
    order('withdraw');
    step(15);
    expect(s.safe).toBe(1);
    expect(s.ended).toBe(true);
  });
  for (const contested of [true, false]) {
    it('B: releases marching orders only after the purse arrives, patrol ' + contested, () => {
      const { state: s, order, step } = dockSim(map, contested);
      order('crown');
      order('admit');
      step(4);
      expect(s.paid).toBe(false);
      step(16);
      expect(s.paid).toBe(true);
      expect(s.guards).toBe('town');
      order('escort', 2);
      step(120);
      expect(s.safe).toBe(3);
      expect(s.strength[1]).toBe(contested ? 2 : 3);
      expect(!!s.lastSeen).toBe(contested);
      expect(s.patrol.visible).toBe(false);
      expect(order('sail')).toContain('refuses');
      order('march', 2);
      step(5);
      expect(s.two.status).toBe('inland');
    });
  }
  it('C: requires local consent and waits for road guards to travel', () => {
    const { state: s, order, step } = dockSim(map);
    order('both');
    order('admit');
    step(25);
    expect(s.admitted).toBe(false);
    order('town');
    order('admit');
    step(20);
    expect(s.guards).toBe('none');
    order('iria');
    order('escort', 1, 'long');
    order('march', 2);
    expect(s.covered).toBe(false);
    step(5);
    expect(s.guards).toBe('none');
    step(30);
    expect(s.guards).toBe('Iria');
    expect(s.covered).toBe(true);
  });
  it('D: interrupted handoff can be retried without double payment', () => {
    const { state: s, order, step } = dockSim(map);
    order('crown');
    order('admit');
    for (let i = 0; i < 200 && !s.handoff; i++) step(0.1);
    expect(s.handoff).toBeGreaterThan(0);
    order('close');
    order('grain');
    step(60);
    expect(s.paid).toBe(false);
    expect(s.grain).toBe('delivered');
    order('admit');
    step(20);
    expect(s.paid).toBe(true);
    order('close');
    order('admit');
    expect(s.handoff).toBe(1);
    expect(s.paid).toBe(true);
  });
  it('D: an expired offer cannot release funds', () => {
    const { state: s, order, step } = dockSim(map);
    order('crown');
    step(389);
    order('admit');
    step(30);
    expect(s.paid).toBe(false);
    expect(s.ended).toBe(true);
  });
  it('allows a retreat during contact, then a protected detour', () => {
    const { state: s, order, step } = dockSim(map);
    order('escort');
    step(27);
    expect(s.clash).toBe(1);
    const x = s.one.x,
      z = s.one.z;
    order('retreat');
    expect([s.one.x, s.one.z]).toEqual([x, z]);
    step(25);
    expect(s.clash).toBe(0);
    order('escort', 1, 'long');
    step(100);
    expect(s.strength[0]).toBe(3);
    expect(s.safe).toBe(3);
  });
  it('lets an escort peel away before the patrol inflicts a loss', () => {
    const { state: s, step, order } = dockSim(map);
    order('escort');
    step(27);
    expect(s.clash).toBe(1);
    order('escort', 1, 'long');
    step(90);
    expect(s.safe).toBe(3);
    expect(s.strength[0]).toBe(3);
    expect(s.families.every((f: { moving: boolean }) => !f.moving)).toBe(true);
  });
  it('replays identically across frame rates', () => {
    function run(fps: number) {
      const { state, order, step } = dockSim(map);
      order('escort');
      order('crown');
      order('admit');
      for (let i = 0; i < 40 * fps; i++) step(1 / fps);
      return state;
    }
    expect(run(25)).toEqual(run(60));
  });
});
