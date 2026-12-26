import { describe, expect, it } from 'vitest';
import { capacity, enlist, mend, ruleFor, settle, wound } from '../../sim/soldiers';
import { recordYear } from '../../sim/year';
import type { Troop } from '../../sim/troops';
import { SimBridge } from '../sim';
import { deploy, resume } from '../flow/journal';

const company = (kind: Troop, hp = 100) => {
  const unit: { id: string; kind: Troop; hp: number; men?: number[]; mend?: number } = {
    id: 'player3',
    kind,
    hp,
  };
  enlist(unit);
  return unit;
};

describe('soldier health', () => {
  it('musters every man at his kind’s health', () => {
    for (const kind of ['levy', 'warden', 'commander'] as const) {
      const unit = company(kind);
      expect(unit.men).toHaveLength(ruleFor(kind)!.men);
      expect(unit.men!.every((man) => man === ruleFor(kind)!.hp)).toBe(true);
      expect(unit.hp).toBe(100);
    }
    expect(ruleFor('levy')!.hp).toBeLessThan(ruleFor('warden')!.hp);
    expect(ruleFor('warden')!.hp).toBeLessThan(ruleFor('commander')!.hp);
    expect(company('warden', 50).men).toHaveLength(24);
  });

  it('splits blows across the front rank, spills onto the next man and keeps the total', () => {
    const unit = company('warden');
    const total = capacity(ruleFor('warden')!);
    wound(unit, 7, 40, true);
    expect(unit.men!.reduce((a, b) => a + b, 0)).toBeCloseTo(total - 7);
    expect(48 - unit.men!.length).toBeLessThanOrEqual(2);
    expect(unit.men!.filter((man) => man < 2.7).length).toBeGreaterThanOrEqual(1);
    wound(unit, 30, 41, true);
    expect(unit.men!.reduce((a, b) => a + b, 0)).toBeCloseTo(total - 37);
    expect(unit.men!.filter((man) => man < 2.7).length).toBeLessThanOrEqual(6);
  });

  it('makes the same blow cost a levy more men and more of its strength than a lancer', () => {
    const levy = company('levy'),
      lancers = company('commander');
    for (const unit of [levy, lancers]) {
      unit.hp -= 7; // the rules' blow, already in each company's percent
      settle(unit, 10, true, false);
    }
    expect(54 - levy.men!.length).toBeGreaterThan(24 - lancers.men!.length);
  });

  it('binds wounds in the field but only the home keep sends replacements', () => {
    const unit = company('kiln');
    wound(unit, 12, 5, true);
    const living = unit.men!.length;
    mend(unit, 50, false);
    expect(unit.men).toHaveLength(living);
    expect(unit.men!.every((man) => man === 3)).toBe(true);
    mend(unit, 9, true);
    expect(unit.men).toHaveLength(living + 3);
  });

  it('keeps the last man standing until the company itself falls', () => {
    const unit = company('archer', 0.3);
    unit.hp = 0.05;
    settle(unit, 9, false, false);
    expect(unit.men!.length).toBeGreaterThan(0);
    expect(unit.hp).toBeCloseTo(0.05);
  });
});

describe('a war with soldier health', () => {
  function battle() {
    const sim = new SimBridge(17, false, false, true);
    deploy(sim, 'Fair');
    const ids = sim.senses().own.map((unit) => unit.id);
    expect(sim.order({ type: 'field', ids, stance: 'press', pos: { x: 30, z: 0 } })).toBeNull();
    sim.skip(140);
    return sim;
  }

  it('loses men in battle and keeps hp equal to the men left', () => {
    const sim = battle();
    expect(sim.year.soldiers).toBe(true);
    const hurt = sim.year.units.filter(
      (unit) => unit.men && unit.men.length < ruleFor(unit.kind)!.men,
    );
    expect(hurt.length).toBeGreaterThan(0);
    for (const unit of sim.year.units) {
      const rule = ruleFor(unit.kind);
      if (!rule) continue;
      const sum = unit.men!.reduce((a, b) => a + b, 0);
      expect(unit.hp).toBeCloseTo(Math.min(100, (100 * sum) / capacity(rule)), 6);
    }
  });

  it('resumes a saved war man for man, and an older save keeps its rules', () => {
    const sim = battle();
    const copy = new SimBridge(17, false, false, true);
    resume(copy, structuredClone(sim.year));
    sim.skip(1);
    copy.skip(1);
    expect(JSON.stringify(recordYear(copy.year))).toBe(JSON.stringify(recordYear(sim.year)));
    expect(copy.year.units.map((unit) => unit.men)).toEqual(sim.year.units.map((unit) => unit.men));

    const old = new SimBridge(17, false, false, false);
    deploy(old, 'Fair');
    old.skip(20);
    const loaded = new SimBridge(17, false, false, true);
    resume(loaded, structuredClone(old.year));
    expect(loaded.year.soldiers).toBeUndefined();
    expect(loaded.year.units.every((unit) => !unit.men)).toBe(true);
  });
});

describe('wounded pace', () => {
  it('slows a company by the wounds of the men still standing, up to 15%', async () => {
    const { hobble } = await import('../../sim/soldiers');
    const unit = company('warden');
    expect(hobble(unit)).toBe(1);
    wound(unit, 2.7 * 6, 3, true); // six men die cleanly: the rest are whole
    expect(hobble(unit)).toBeCloseTo(1);
    unit.men = unit.men!.map((man) => man / 2);
    expect(hobble(unit)).toBeCloseTo(0.925);
    unit.men = unit.men.map(() => 0.001);
    expect(hobble(unit)).toBeGreaterThan(0.85);
    expect(hobble({ kind: 'scout' })).toBe(1);
  });
});
