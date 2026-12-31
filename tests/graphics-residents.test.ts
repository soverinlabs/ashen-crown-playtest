import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { identity, jobs } from '../graphics/residents/people.mjs';
import { paths, stalls, workstations, reserve } from '../graphics/rounds.js';
import { dialogue } from '../graphics/dialogue.js';
import { district } from '../graphics/districtVoices.js';
import { doorOffset } from '../graphics/blocks.js';
import { elevation, start, end, clusters } from '../graphics/corridor.js';
import { countryTrips, neighbours, localJob } from '../graphics/neighbours.js';
import { region } from '../graphics/region.js';

test('every district resident has a distinct ID and a shipped rig', () => {
  const layout = region();
  reserve(layout);
  layout.index();
  const ids = [...paths, ...neighbours(layout, paths), ...countryTrips(), ...workstations].map(
    ([id]) => Number(id),
  );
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
  for (const p of layout.plots) {
    const dx = doorOffset(p),
      dz = p.d / 2 + 1.2;
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw);
    expect(
      layout.open(p.x + c * dx + s * dz, p.z - s * dx + c * dz),
      'door at ' + p.x + ',' + p.z,
    ).toBe(true);
  }
  for (const path of [...paths, ...neighbours(layout, paths)]) {
    const [id, x, z, u, v] = path.map(Number);
    const steps = Math.ceil(Math.hypot(u - x, v - z) * 5);
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      if (!layout.open(x + (u - x) * f, z + (v - z) * f))
        throw new Error('Blocked route for resident ' + id);
    }
  }
});

test('every seller has matching goods and every walker can answer', () => {
  const talk = dialogue(22, district);
  for (const { job, stock } of stalls) {
    expect(stalls.find((seller) => seller.id === stock)?.job).toBe(job);
    expect(talk(stock, 'buy', 15, 'day')[1]).toContain('One gold');
  }
  for (const [id] of paths) {
    const exchange = talk(Number(id), 'talk', 90, 'rain');
    expect(exchange.every((line: string) => line?.length > 0)).toBe(true);
  }
});

test('a solid gate tower can hide a walker but the arch stays open', () => {
  const layout = region();
  layout.index();
  const blocked = (x: number) => layout.hiddenByWall({ x, y: 2, z: -34 }, { x, z: -20 }, 14);
  expect(blocked(42)).toBe(false);
  expect(blocked(47)).toBe(true);
});

test('district dialogue follows the visible task and keeps each seller’s own history', () => {
  const talk = dialogue(22, district);
  const porter = { mode: 'carry', z: 84 };
  expect(talk(97, 'ask', 4, 'day', { ...porter, grip: 0 })[0]).toBe('Why stop here?');
  expect(talk(97, 'ask', 5, 'day', { ...porter, grip: 1 })[0]).toContain('hand');
  expect(talk(4, 'ask', 6, 'rain', { job: 3 })[0]).toContain('unloading');
  for (const { id, stock } of stalls) {
    const line = talk(id, 'buy', 6, 'day', { stock });
    expect(line).toEqual(dialogue(22, district)(id, 'buy', 6, 'day', { stock }));
    expect(line[1]).toContain('One gold');
    expect(talk(id, 'buy', 6, 'day', { stock })[1]).not.toBe(line[1]);
  }
});

test('the working district includes all occupations with valid dialogue', () => {
  const layout = region();
  reserve(layout);
  layout.index();
  const roles = new Set<number>();
  for (const trip of [...paths, ...neighbours(layout, paths)]) {
    roles.add(Number(trip[7] ?? localJob(layout, trip)));
  }
  for (const stall of stalls) roles.add(stall.job);
  for (const [id, , , , job] of workstations) roles.add(job ?? Math.floor(id / 3) % jobs.length);
  expect([...roles].sort((a, b) => a - b)).toEqual(jobs.map((_, i) => i));
  expect(district.length).toBe(jobs.length);
});

test('country traffic follows the road bends and stays clear of work areas and slopes', () => {
  const layout = region();
  reserve(layout);
  layout.index();
  const visitors = countryTrips();
  const p = { x: 0, y: 0, z: 0 };
  const stops = [start, ...clusters, end];
  for (let i = 1; i < stops.length; i++) {
    const segment = visitors.filter(
      ([, , z, , v]) => Math.abs(z - stops[i - 1]) < 6 && Math.abs(v - stops[i]) < 6,
    );
    expect(segment.filter((trip) => trip[6] === 'carry').length).toBeGreaterThan(0);
    expect(segment.filter((trip) => trip[6] === 'walk').length).toBeGreaterThan(0);
  }
  for (const [id, x, z, u, v, , , , path] of visitors) {
    path.at(0, p);
    expect(p).toMatchObject({ x, z });
    let yaw = path.start.yaw;
    const n = Math.ceil(path.length * 10);
    for (let i = 1; i <= n; i++) {
      const prevX = p.x,
        prevZ = p.z;
      const heading = path.at((i * path.length) / n, p);
      if (
        !layout.open(p.x, p.z) ||
        elevation(p.x, p.z) > 0.001 ||
        Math.abs(heading - yaw) > 0.08 ||
        Math.hypot(p.x - prevX, p.z - prevZ) > 0.101
      )
        throw new Error('Unsafe or discontinuous path for ' + id + ' at ' + p.x + ',' + p.z);
      yaw = heading;
    }
    expect(p.x).toBeCloseTo(u);
    expect(p.z).toBeCloseTo(v);
  }
});
