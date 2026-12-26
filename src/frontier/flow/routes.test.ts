import { expect, test } from 'vitest';
import { SimBridge } from '../sim';
import { deploy, resume } from './journal';
import { recordYear, replayYear } from '../../sim/year';
import { buildingAt, waypoint } from '../../sim/paths';

const start = { x: -44, z: -2 };
const behind = { x: -55, z: -14 };

function crosses(from: { x: number; z: number }, to: { x: number; z: number }) {
  for (let t = 0; t <= 1; t += 0.01)
    if (buildingAt({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t }))
      return true;
  return false;
}

test('open ground keeps the straight line', () => {
  const to = { x: -30, z: 4 };
  expect(crosses(start, to)).toBe(false);
  expect(waypoint(start, to)).toBe(to);
});

test('a company ordered across the keep wall walks around it', () => {
  expect(crosses(start, behind)).toBe(true);
  const sim = new SimBridge(17, false, false, true);
  deploy(sim, 'Fair');
  const company = sim.year.units.filter((unit) => unit.side === 'player' && unit.army === 0);
  expect(
    sim.order({ type: 'field', ids: company.map((u) => u.id), stance: 'hold', pos: behind }),
  ).toBeNull();
  const left = new Set<string>();
  for (let tick = 0; tick < 60; tick++) {
    sim.skip(1);
    for (const unit of company) {
      if (!buildingAt(unit)) left.add(unit.id);
      else expect(left.has(unit.id), `${unit.id} walked into a building`).toBe(false);
    }
  }
  for (const unit of company)
    expect(Math.hypot(unit.x - unit.goal.x, unit.z - unit.goal.z)).toBeLessThan(0.5);
});

test('routing is part of the save and replays exactly', () => {
  const sim = new SimBridge(17, false, false, true);
  deploy(sim, 'Fair');
  const ids = sim.year.units.filter((u) => u.side === 'player' && u.army === 0).map((u) => u.id);
  sim.order({ type: 'field', ids, stance: 'hold', pos: behind });
  sim.skip(20);
  expect(recordYear(sim.year).options.solid).toBe(true);
  const saved = replayYear(recordYear(sim.year));
  const copy = new SimBridge(saved.seed, false, false, !!saved.soldiers, !!saved.solid);
  resume(copy, saved);
  expect(recordYear(copy.year)).toEqual(recordYear(sim.year));
  copy.skip(30);
  sim.skip(30);
  expect(copy.year.units).toEqual(sim.year.units);
  const old = new SimBridge(17, false, false, true, false);
  expect(recordYear(old.year).options.solid).toBeUndefined();
});
