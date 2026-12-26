// Every soldier in a company has his own health. The company's hp stays the
// percentage of its full strength, so the rival, courts and panels read it as
// before. Blows land on a front-rank man and spill onto the next. The dead are
// gone; field fires bind wounds and only the home keep sends replacements.
// Deterministic: victims are picked from the tick and the company id.
import type { Troop } from './troops';

type Rule = { men: number; hp: number; front: number };
export const soldierRules: Partial<Record<Troop, Rule>> = {
  levy: { men: 54, hp: 1.6, front: 9 },
  archer: { men: 40, hp: 2, front: 8 },
  kiln: { men: 32, hp: 3, front: 8 },
  moth: { men: 40, hp: 2.8, front: 8 },
  warden: { men: 48, hp: 2.7, front: 8 },
  commander: { men: 24, hp: 5, front: 6 },
  ram: { men: 24, hp: 5, front: 4 },
};

type Company = {
  guard?: boolean;
  id: string;
  kind: Troop;
  hp: number;
  men?: number[];
  mend?: number;
};

export const ruleFor = (kind: Troop) => soldierRules[kind];
export const capacity = (rule: Rule) => rule.men * rule.hp;
const sum = (men: number[]) => men.reduce((total, man) => total + man, 0);
// A full company reads exactly 100 despite float sums.
const percent = (rule: Rule, men: number[]) => {
  const value = (100 * sum(men)) / capacity(rule);
  return value > 100 - 1e-9 ? 100 : value;
};

function hash(text: string, tick: number) {
  let h = tick * 2654435761;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/** Combat damage in rule points becomes this much company hp. */
export function scaleDamage(kind: Troop, points: number) {
  const rule = ruleFor(kind);
  return rule ? (points * 100) / capacity(rule) : points;
}

/** Share of the company still standing, for its striking power. */
export function standing(unit: Company) {
  const rule = ruleFor(unit.kind);
  return rule && unit.men ? unit.men.length / rule.men : 1;
}

export function enlist(unit: Company) {
  const rule = ruleFor(unit.kind);
  if (unit.guard || !rule || unit.men) return;
  const share = (Math.max(0, Math.min(100, unit.hp)) / 100) * rule.men;
  const whole = Math.min(rule.men, Math.floor(share + 1e-9));
  unit.men = Array.from({ length: whole }, () => rule.hp);
  if (share - whole > 1e-9) unit.men.push((share - whole) * rule.hp);
  unit.hp = percent(rule, unit.men);
}

export function wound(unit: Company, points: number, tick: number, focused: boolean) {
  const men = unit.men!;
  const rule = ruleFor(unit.kind)!;
  if (!focused) {
    // Frost and hunger wear on everyone; the weakest fall first and the rest
    // carry what they could not.
    let left = points;
    while (left > 1e-9 && men.length) {
      const each = left / men.length;
      for (let i = men.length - 1; i >= 0; i--) {
        const taken = Math.min(each, men[i]);
        men[i] -= taken;
        left -= taken;
        if (men[i] <= 1e-9) men.splice(i, 1);
      }
    }
  } else {
    // A tick's blows fall on up to three front-rank men; what kills one
    // spills onto his neighbour. Survivors carry their wounds.
    for (let strike = 0; strike < 3 && men.length; strike++) {
      let i = Math.floor(hash(unit.id, tick * 3 + strike) * Math.min(rule.front, men.length));
      let left = points / 3;
      while (left > 1e-9 && men.length) {
        const taken = Math.min(left, men[i]);
        men[i] -= taken;
        left -= taken;
        if (men[i] <= 1e-9) men.splice(i, 1);
        if (i >= men.length) i = 0;
      }
    }
  }
  for (let i = men.length - 1; i >= 0; i--) if (men[i] <= 1e-9) men.splice(i, 1);
}

export function mend(unit: Company, points: number, home: boolean) {
  const men = unit.men!;
  const rule = ruleFor(unit.kind)!;
  let left = points;
  // Most wounded first; ties keep their order.
  const order = men.map((_, i) => i).sort((a, b) => men[a] - men[b] || a - b);
  for (const i of order) {
    if (left <= 1e-9) break;
    const given = Math.min(left, rule.hp - men[i]);
    men[i] += given;
    left -= given;
  }
  if (!home || men.length >= rule.men) return;
  unit.mend = (unit.mend ?? 0) + left;
  while ((unit.mend ?? 0) >= rule.hp && men.length < rule.men) {
    men.push(rule.hp);
    unit.mend! -= rule.hp;
  }
}

/** Fold this tick's hp changes into the men, then restate hp from them. */
export function settle(unit: Company, tick: number, hit: boolean, home: boolean) {
  const rule = ruleFor(unit.kind);
  if (!rule || unit.guard) return;
  if (!unit.men) return enlist(unit);
  const before = percent(rule, unit.men);
  const change = ((unit.hp - before) * capacity(rule)) / 100;
  if (change < -1e-9) wound(unit, -change, tick, hit);
  else if (change > 1e-9) mend(unit, change, home);
  if (!home && unit.mend) unit.mend = 0;
  // The company's hp still decides when it falls; the last man holds on until then.
  if (!unit.men.length && unit.hp > 0) unit.men.push((unit.hp * capacity(rule)) / 100);
  unit.hp = percent(rule, unit.men);
}

/** Wounded men slow the march: up to this share of pace when all are near death. */
export const woundedPace = 0.15;

/** Pace multiplier from the average health of the men still standing. */
export function hobble(unit: { kind: Troop; men?: number[] }) {
  const rule = ruleFor(unit.kind);
  if (!rule || !unit.men?.length) return 1;
  const health = sum(unit.men) / (unit.men.length * rule.hp);
  return 1 - woundedPace * (1 - Math.min(1, health));
}
