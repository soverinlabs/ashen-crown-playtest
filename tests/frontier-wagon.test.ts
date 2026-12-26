import { expect, test } from 'vitest';
import { Vector3 } from 'three/webgpu';
import { SimBridge } from '../src/frontier/sim';
import { deploy, resume } from '../src/frontier/flow/journal';
import { wagonControl } from '../src/frontier/flow/wagon';
import type { FrontierContext } from '../src/frontier/types';
import { recordYear, replayYear } from '../src/sim/year';

function passage(previous?: SimBridge) {
  const sim = new SimBridge(17, true, true);
  if (previous) resume(sim, replayYear(recordYear(previous.year)));
  else {
    deploy(sim, 'Fair', 16, true);
    for (const action of ['day-begin', 'day-deal', 'day-accept'] as const)
      expect(sim.order({ type: 'household', action })).toBeNull();
  }
  const day = sim.year.household!.day!;
  const position = new Vector3(-236.35 + (day.wagonCm ?? 0) / 100, 0, -1.55);
  const ctx: Pick<FrontierContext, 'sim' | 'commander' | 'wagonPush'> = {
    sim,
    commander: { position, heading: Math.PI / 2, mounted: false, speed: 0 },
  };
  const saves: number[] = [];
  const ctrl = wagonControl(ctx, { x: -235, z: -1.55 }, () => saves.push(day.wagonCm!));
  function hold(frames: number) {
    for (let i = 0; i < frames && ctx.wagonPush; i++) {
      const push = ctx.wagonPush;
      push.ready = true;
      push.advance(1 / 60);
      position.x = push.x;
      ctrl.update(true);
    }
  }
  return { sim, day, position, ctx, ctrl, saves, hold };
}

test('grip requires contact on foot, release stops the load, and a mid-push save can finish once', () => {
  const a = passage();
  a.ctx.commander.mounted = true;
  a.ctrl.take();
  expect(a.ctx.wagonPush).toBeUndefined();
  a.ctx.commander.mounted = false;
  a.position.x -= 5;
  a.ctrl.take();
  expect(a.ctx.wagonPush).toBeUndefined();
  a.position.x += 5;
  a.ctrl.take();
  const grip = a.ctx.wagonPush!;
  grip.advance(1);
  expect(grip.x).toBeCloseTo(-236.35);
  a.hold(6);
  expect(grip.x + 236.35).toBeCloseTo(0.021875);
  a.hold(54);
  a.ctrl.flush();
  expect(a.day.wagonCm).toBe(92);
  expect(a.saves.at(-1)).toBe(92);
  a.sim.skip(4);
  a.ctrl.update(true);
  expect(a.day.wagonCm).toBe(92);
  a.hold(8);
  a.ctrl.update(false);
  expect(a.ctx.wagonPush).toBeUndefined();
  const stopped = grip.x;
  grip.advance(1);
  expect(grip.x).toBe(stopped);
  const b = passage(a.sim);
  expect(b.day.wagonCm).toBe(96);
  expect(b.day.stage).toBe('move');
  b.ctrl.take();
  b.hold(188);
  expect(b.day.stage).toBe('passage');
  expect(b.saves.at(-1)).toBe(300);
  expect(b.ctx.wagonPush).toBeUndefined();
  const c = passage(b.sim);
  c.ctrl.take();
  expect(c.ctx.wagonPush).toBeUndefined();
  expect(c.day).toEqual(b.day);
  expect(c.sim.order({ type: 'household', action: 'day-push-300' })).toBeTruthy();
  expect(c.sim.year.realms.player.gold).toBe(b.sim.year.realms.player.gold);
});

test('invalid distances, stale increments and legacy shortcuts cannot bypass a gripped wagon', () => {
  const { sim, ctrl, day } = passage();
  expect(sim.order({ type: 'household', action: 'day-push-20' })).toBeTruthy();
  ctrl.take();
  expect(sim.order({ type: 'household', action: 'day-push-25' })).toBeNull();
  for (const action of [
    'day-grip',
    'day-clear',
    'day-push-25',
    'day-push-24',
    'day-push-25.1',
    'day-push-66',
    'day-push-301',
  ] as const)
    expect(sim.order({ type: 'household', action })).toBeTruthy();
  expect(day.wagonCm).toBe(25);
  expect(day.stage).toBe('move');
});

test('the same stopped wheel can be jammed or forced, and releasing never commits a side', () => {
  const a = passage();
  a.ctrl.take();
  a.hold(130);
  expect(a.ctrl.atBrake()).toBe(true);
  expect(a.day.wagonCm).toBe(160);
  expect(a.saves.at(-1)).toBe(160);
  expect(a.sim.order({ type: 'household', action: 'day-push-161' })).toBeTruthy();
  a.ctrl.flush(true);
  expect(a.ctrl.brake()).toBe(false);
  expect(a.day.wagonBrake).toBeUndefined();
  const b = passage(a.sim);
  const c = passage(a.sim);
  b.ctrl.take();
  b.hold(40);
  b.ctrl.flush();
  b.hold(59);
  expect(b.ctrl.atBrake()).toBe(true);
  b.hold(1);
  expect(b.day.wagonBrake).toBe('clear');
  expect(b.ctrl.brake()).toBe(false);
  c.ctrl.take();
  c.hold(1);
  expect(c.ctrl.brake()).toBe(true);
  expect(c.ctx.wagonPush).toBeUndefined();
  expect(c.day.wagonBrake).toBe('jam');
  for (const route of [b, c]) {
    const d = passage(route.sim);
    expect(d.day).toEqual(route.day);
    expect(d.sim.order({ type: 'household', action: 'day-brake-clear' })).toBeTruthy();
    d.ctrl.take();
    d.hold(100);
    expect(d.day.stage).toBe('passage');
    expect(d.day.wagonBrake).toBe(route.day.wagonBrake);
  }
});
