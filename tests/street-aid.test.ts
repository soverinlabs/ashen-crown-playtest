import { expect, test, vi } from 'vitest';
import { Scene, Vector3 } from 'three/webgpu';
import type { FrontierContext } from '../src/frontier/types';
import { contestedTurn } from '../src/frontier/flow/kitchenTurn';
function liveCart() {
  const scene = new Scene();
  const position = new Vector3(-256, 0, 1.5);
  const day = { turn: '' };
  const turn = contestedTurn(
    {
      scene,
      commander: { position },
      terrain: { heightAt: () => 0 },
      sim: {
        year: { household: { day } },
        order(o: { action: string }) {
          day.turn = o.action;
        },
      },
    } as unknown as FrontierContext,
    scene,
    true,
  );
  const tap = () => {
    turn.key('KeyE', true);
    turn.key('KeyE', false);
  };
  return { turn, position, tap, scene };
}

function player(fps: number, checkpoint?: unknown) {
  const { turn } = liveCart();
  if (checkpoint) expect(turn.resume(checkpoint)).toBe(true);
  else turn.update(2, 1 / fps);
  function act(codes: string, frames: number) {
    for (const key of codes) turn.key('Key' + key, true);
    for (let j = 0; j < (frames * fps) / 60; j++) turn.update(2, 1 / fps);
    for (const key of codes) turn.key('Key' + key, false);
  }
  return { turn, e: turn.encounter, act };
}

test.each([30, 60])('same angled cart, one stride changes custody at %i Hz', (fps) => {
  vi.stubGlobal('document', { querySelector: () => null });
  try {
    const { turn, e, act } = player(fps);
    act('WA', 110);
    act('S', 20);
    expect(e.blocked).toEqual({ pay: false, prison: true });
    act('E', 2);
    act('D', 18);
    act('S', 54);
    act('A', 72);
    act('W', 8);
    expect(e.custody).toBe('held');
    const hand = turn.snapshot();
    expect(liveCart().turn.resume({ ...hand, cart: {} })).toBe(false);
    const resumed = player(fps, hand);
    resumed.act('E', 22);
    resumed.act('', 18);
    expect(resumed.e.custody).toBe('held');
    expect(resumed.e.pull).toBe(0);
    act('E', 46);
    expect(e.phase).toBe('run');
    const mid = JSON.parse(JSON.stringify(turn.snapshot()));
    const missed = player(fps, mid);
    const blocked = player(fps, mid);
    missed.act('A', 14);
    missed.act('', 420);
    blocked.act('', 360);
    expect(blocked.e.custody).toBe('escaped');
    expect(missed.e.custody).toBe('aboard');
    expect(blocked.e.stock).toBe('taken');
    expect(blocked.e.follow).toBe('cross');
    expect(missed.e.follow).toBe('wheel');
    const lane = player(fps, blocked.turn.snapshot());
    lane.act('W', 74);
    lane.act('D', 22);
    lane.act('', 90);
    const wheel = player(fps, missed.turn.snapshot());
    expect(
      Math.hypot(blocked.e.holder.x - blocked.e.marcus.x, blocked.e.holder.z - blocked.e.marcus.z),
    ).toBeGreaterThan(1.7);
    expect(wheel.e.pull).toBe(0);
    expect(wheel.e.witness).toBe('near');
    wheel.act('A', 80);
    expect(wheel.e.phase).toBe('follow');
    wheel.act('D', 80);
    wheel.act('W', 52);
    wheel.act('A', 146);
    expect(wheel.e.nearWheel).toBe(false);
    expect(Math.abs(wheel.e.player.x - wheel.e.cage.x)).toBeLessThan(0.43);
    expect(wheel.e.speed).toBe(0);
    for (const run of [lane, wheel]) {
      expect(run.e.phase).toBe('done');
      const finish = player(fps, run.turn.snapshot());
      finish.act('W', 60);
      expect(finish.e.custody).toBe(run.e.custody);
      expect(finish.e.phase).toBe('done');
      if (finish.e.follow === 'wheel') {
        expect(finish.e.player.z).toBe(run.e.player.z);
        expect(finish.e.player.x).toBe(run.e.player.x);
        expect(finish.e.speed).toBe(0);
      }
    }
  } finally {
    vi.unstubAllGlobals();
  }
});
test('the same brace saves the kitchen on the near line but cuts off the worker broadside', () => {
  vi.stubGlobal('document', { querySelector: () => null });
  try {
    for (const angle of [0, 24]) {
      const { act, e, turn } = player(60);
      act('WA', angle);
      act('W', 110 - angle);
      act('S', 20);
      act('E', 2);
      act('E', 2);
      act('S', 750);
      expect(e.blocked).toEqual({ pay: true, prison: !!angle });
      expect(e.workerSafe).toBe(!angle);
      expect(e.custody).toBe('aboard');
      if (!angle) {
        expect(e.stock).toBe('safe');
        const support = player(60, turn.snapshot());
        support.act('W', 128);
        expect(support.e.phase).toBe('done');
        expect(support.e.cart.x - e.cart.x).toBeGreaterThanOrEqual(0.75);
        expect(player(60, support.turn.snapshot()).e.phase).toBe('done');
      }
    }
    const aside = player(60);
    aside.act('E', 1);
    aside.act('', 1000);
    expect(aside.e.stock).toBe('taken');
    expect(aside.e.custody).toBe('aboard');
  } finally {
    vi.unstubAllGlobals();
  }
});

test('steering into the wall stalls the wheel until Veyra corrects it', () => {
  vi.stubGlobal('document', { querySelector: () => null });
  try {
    const { turn } = liveCart();
    const tick = (frames: number) => {
      for (let i = 0; i < frames; i++) turn.update(2, 1 / 60);
    };
    tick(1);
    turn.key('KeyW', true);
    turn.key('KeyD', true);
    tick(180);
    expect(turn.label()).toContain('A · Turn away');
    turn.key('KeyD', false);
    turn.key('KeyA', true);
    tick(20);
    turn.key('KeyA', false);
    tick(180);
    expect(turn.aid.phase).toBe('contest');
  } finally {
    vi.unstubAllGlobals();
  }
});
