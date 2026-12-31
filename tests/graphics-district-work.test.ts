import { expect, test, vi } from 'vitest';
import { move } from '../graphics/corridor.js';
import { senderKind, workFor, workplaces } from '../graphics/districtWork.js';
import { entrance, navigation } from '../graphics/districtMenu.js';
import { reserve, workstations } from '../graphics/rounds.js';
import { region } from '../graphics/region.js';

const layout = region();
reserve(layout);
layout.index();
const nearest = workplaces(layout);
const doors = layout.plots.map(entrance);
const board = (seed: number) =>
  Object.assign(workFor({}), { seed, nearest, guide: vi.fn(), arrived: vi.fn() });

test('deliveries pay exactly once after a matching handoff, and use the same money as sail purchases', () => {
  const work = board(33);
  const sender = doors.find((d) => d.kind === 'church');
  const task = work.offer(sender);
  expect(work.take(task)).toBe(true);
  expect(work.guide).toHaveBeenCalledWith(task.goal);
  expect(work.offer(sender)).toBeUndefined();
  expect(work.deliver(task, -1)).toBe(false);
  expect(work.coins).toBe(5);
  expect(work.deliver(task, task.goal.id)).toBe(true);
  expect(work.arrived).toHaveBeenCalledWith(task.goal);
  expect(work.take(task)).toBe(false);
  expect(work.deliver(task, task.goal.id)).toBe(false);
  expect(work.coins).toBe(6);
  work.fitSail = vi.fn();
  expect(work.buySail()).toBe(true);
  expect(work.buySail()).toBe(false);
  expect(work.fitSail).toHaveBeenCalledTimes(1);
  expect(work.guide).toHaveBeenLastCalledWith(
    expect.objectContaining({
      name: 'Deep pier gangway',
      x: move(-16, 84)[0],
      z: move(-16, 84)[1],
    }),
  );
  expect(work.sail).toBe(true);
  expect(work.coins).toBe(3);
  const poor = board(33);
  poor.coins = 2;
  expect(poor.buySail()).toBe(false);
  expect(poor.sail).toBe(false);
  expect(poor.coins).toBe(2);
});

test('a cancelled trip leaves the parcel with its sender and the reward unpaid', () => {
  const work = board(41);
  const sender = doors.find((d) => d.kind === 'customs');
  const offer = work.offer(sender);
  work.take(offer);
  work.active = null;
  expect(work.deliver(offer, offer.goal.id)).toBe(false);
  expect(work.offer(sender)).toEqual(offer);
  expect(work.coins).toBe(5);
});

test('both seeded requests from every sender lead to a reachable worker within speaking distance', () => {
  const senders = doors.filter((d) =>
    ['church', 'gate', 'hall', 'customs', 'warehouse', 'inn', 'timber'].includes(d.kind),
  );
  for (const [id, x, z, , job] of workstations)
    if ((job ?? Math.floor(id / 3)) === 6) senders.push({ kind: 'fisher', x, z });
  const nav = navigation(layout);
  const grouped = new Map();
  for (const sender of senders) {
    const tasks = new Map();
    for (let seed = 0; seed < 40; seed++) {
      const offer = board(seed).offer(sender);
      expect(offer).toBeDefined();
      tasks.set(offer.reason, offer.goal);
    }
    expect(tasks.size).toBe(2);
    for (const goal of tasks.values()) {
      const [, x, z] = workstations.find(([id]) => id === goal.id)!;
      expect(Math.hypot(x - goal.x, z - goal.z)).toBeLessThan(2.05);
      expect(layout.open(goal.x, goal.z)).toBe(true);
      const key = goal.x + ',' + goal.z;
      if (!grouped.has(key)) grouped.set(key, { goal, sources: [] });
      grouped.get(key).sources.push(sender);
    }
  }
  for (const { goal, sources } of grouped.values()) {
    nav.mark(goal);
    for (const sender of sources) {
      const path = nav.path(sender);
      expect(path.at(-1), JSON.stringify({ sender, goal })).toEqual({ x: goal.x, z: goal.z });
    }
  }
});

test('each rural workplace offers two local jobs with reachable recipients', () => {
  const kinds = new Set();
  const nav = navigation(layout);
  for (const [, x, z, , job] of workstations) {
    const kind = senderKind(job, z);
    if (!kind || kind === 'fisher') continue;
    kinds.add(kind);
    const sender = { x, z, kind };
    const recipients = new Set();
    const approach = nearest(sender, job);
    for (let seed = 0; seed < 40; seed++) {
      const work = board(seed);
      const offer = work.offer(sender);
      expect(work.take(offer)).toBe(true);
      const goal = offer.goal;
      expect(Math.hypot(goal.x - x, goal.z - z)).toBeLessThan(33);
      expect(work.deliver(offer, goal.id)).toBe(true);
      expect(work.coins).toBe(6);
      if (recipients.has(goal.id)) continue;
      recipients.add(goal.id);
      nav.mark(goal);
      expect(nav.path(approach).at(-1)).toEqual({ x: goal.x, z: goal.z });
    }
    expect(recipients.size).toBe(2);
  }
  expect(kinds).toEqual(new Set(['orchard', 'timber', 'grain']));
});
