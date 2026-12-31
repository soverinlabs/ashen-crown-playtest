import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { identity } from '../graphics/residents/people.mjs';
import { paths, stalls, workstations, reserve } from '../graphics/rounds.js';
import { region } from '../graphics/region.js';

test('every district resident has a distinct ID and a shipped rig', () => {
  const ids = [...paths, ...workstations].map(([id]) => Number(id));
  for (const { id } of stalls) ids.push(Number(id));
  expect(new Set(ids).size).toBe(ids.length);
  for (const id of ids) {
    const rig = String(identity(id).base).padStart(2, '0');
    expect(existsSync('public/graphics-art/rigs/R' + rig + '.gltf'), 'resident ' + id).toBe(true);
  }
});

test('market counters and district delivery paths remain accessible', () => {
  const layout = region();
  reserve(layout);
  layout.index();
  for (const { id, x, z, side } of stalls) {
    expect(layout.open(x + 2 * side, z), 'counter ' + id).toBe(true);
  }
  for (const path of paths) {
    const [id, x, z, u, v] = path.map(Number);
    const steps = Math.ceil(Math.hypot(u - x, v - z) * 5);
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      if (!layout.open(x + (u - x) * f, z + (v - z) * f))
        throw new Error('Blocked route for resident ' + id);
    }
  }
});
