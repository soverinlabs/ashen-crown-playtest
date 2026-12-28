import { expect, test, vi } from 'vitest';
import { Scene, Vector3 } from 'three/webgpu';
import type { FrontierContext } from '../src/frontier/types';
import { newStreet, streetDeparture } from '../src/sim/street-turn';
import { streetStart } from '../src/frontier/flow/kitchenCopy';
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

test('the greeting cannot advance the escort or trigger a lift before control returns', () => {
  const { turn, tap } = liveCart();
  const before = turn.snapshot();
  for (const t of [2, 11, 16, 47.45, streetStart - 0.01]) {
    tap();
    turn.update(t, 1 / 30);
  }
  expect(turn.snapshot()).toEqual(before);
  expect(turn.live).toBe(false);
});

function player(fps: number, checkpoint?: unknown) {
  const { turn } = liveCart();
  if (checkpoint) expect(turn.resume(checkpoint)).toBe(true);
  else {
    // These seizure routes begin at the original pre-duty checkpoint.
    const lift = turn.snapshot();
    lift.encounter = newStreet();
    lift.cart.gripped = true;
    expect(turn.resume(lift)).toBe(true);
    expect(turn.encounter?.duty).toBeUndefined();
    turn.update(streetStart, 1 / fps);
  }
  function act(codes: string, frames: number) {
    for (const key of codes) turn.key('Key' + key, true);
    for (let j = 0; j < (frames * fps) / 60; j++) turn.update(streetStart, 1 / fps);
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
    // Keep the same saved approach and change only sight, contact or timing.
    const parked = player(fps, missed.turn.snapshot());
    parked.act('', 240);
    const legacy = JSON.parse(JSON.stringify(parked.turn.snapshot()));
    delete legacy.encounter.rail;
    const denied = player(fps, legacy);
    expect(denied.e.rail).toBe(false);
    denied.act('A', 88);
    denied.act('E', 12);
    expect(denied.e.recoil).toBeGreaterThan(0);
    expect(denied.e.rail).toBe(false);
    parked.act('A', 46);
    parked.act('W', 44);
    const screened = player(fps, parked.turn.snapshot());
    screened.act('A', 32);
    screened.act('E', 10);
    screened.act('', 70);
    expect(screened.e.witness).toBe('near');
    expect(screened.e.lead.z).toBeLessThan(-1);
    parked.act('E', 10);
    parked.act('', 50);
    expect(parked.e.witness).toBe('far');
    expect(parked.e.lead.x).toBeLessThan(parked.e.cage.x - 1.65);
    const slip = player(fps, parked.turn.snapshot());
    expect(slip.e.lead).toEqual(parked.e.lead);
    slip.act('S', 44);
    slip.act('A', 72);
    expect(slip.e.lead.z).toBeGreaterThan(1);
    slip.act('E', 180);
    expect(slip.e.nearWheel).toBe(true);
    expect(slip.e.phase).toBe('done');
    expect(slip.e.custody).toBe('aboard');
    expect(wheel.e.pull).toBe(0);
    expect(wheel.e.witness).toBe('near');
    wheel.act('A', 80);
    expect(wheel.e.phase).toBe('follow');
    wheel.act('D', 80);
    wheel.act('W', 52);
    wheel.act('A', 146);
    expect(wheel.e.phase).toBe('follow');
    expect(wheel.e.rail).toBe(false);
    wheel.act('S', 6);
    const loose = player(fps, wheel.turn.snapshot());
    loose.act('E', 12);
    expect(loose.e.rail).toBe(true);
    const released = player(fps, loose.turn.snapshot());
    expect(released.e.rail).toBe(true);
    released.act('', 2);
    expect(released.e.rail).toBe(false);
    const invalid = JSON.parse(JSON.stringify(loose.turn.snapshot()));
    invalid.encounter.player.z = 3;
    expect(liveCart().turn.resume(invalid)).toBe(false);
    loose.act('', 180);
    expect(loose.e.rail).toBe(false);
    expect(loose.e.phase).toBe('follow');
    expect(streetDeparture(loose.e, loose.turn.cart)).toBeUndefined();
    wheel.act('E', 180);
    expect(wheel.e.rail).toBe(true);
    expect(wheel.e.shield).toBe(1);
    expect(streetDeparture(wheel.e, wheel.turn.cart)).toMatch(/^day-depart-rail-right:lost:/);
    expect(streetDeparture(lane.e, lane.turn.cart)).toMatch(/^day-depart-escaped:flour:/);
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
        expect(streetDeparture(support.e, support.turn.cart)).toMatch(/^day-depart-aboard:flour:/);
        expect(support.e.cart.x - e.cart.x).toBeGreaterThanOrEqual(0.75);
        expect(player(60, support.turn.snapshot()).e.phase).toBe('done');
      }
    }
    const aside = player(60);
    aside.act('E', 1);
    aside.act('', 1000);
    expect(aside.e.stock).toBe('taken');
    expect(aside.e.custody).toBe('aboard');
    expect(streetDeparture(aside.e, aside.turn.cart)).toBeUndefined();
    aside.act('D', 36);
    expect(streetDeparture(aside.e, aside.turn.cart)).toMatch(/^day-depart-aboard:lost:/);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('steering into the wall stalls the wheel until Veyra corrects it', () => {
  vi.stubGlobal('document', { querySelector: () => null });
  try {
    const { turn } = player(60);
    const tick = (frames: number) => {
      for (let i = 0; i < frames; i++) turn.update(streetStart, 1 / 60);
    };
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


test.each([30, 60])('inaction continues after the wagon leaves at %i Hz', (fps) => {
  vi.stubGlobal('document', { querySelector: () => null });
  try {
    const { turn, e, act } = player(fps);
    act('', 360);
    expect(streetDeparture(e, turn.cart)).toBeUndefined();
    const saved = player(fps, turn.snapshot());
    act('', 900);
    saved.act('', 900);
    const result = streetDeparture(e, turn.cart);
    expect(result).toMatch(/^day-depart-aboard:lost:/);
    expect(streetDeparture(saved.e, saved.turn.cart)).toBe(result);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('Continue keeps the shared crate and lets Veyra release it or carry on', () => {
  vi.stubGlobal('document', { querySelector: () => null });
  try {
    const { turn, tap } = liveCart();
    turn.update(streetStart, 1 / 60);
    expect(turn.guard.root.visible).toBe(false);
    tap();
    turn.key('KeyD', true);
    for (let i = 0; i < 25; i++) turn.update(streetStart, 1 / 60);
    turn.key('KeyD', false);
    const save = JSON.parse(JSON.stringify(turn.snapshot()));
    expect(save.encounter.duty.shared).toBe(true);
    expect(save.encounter.duty.progress).toBeGreaterThan(0);
    const carried = player(60, save);
    expect(carried.turn.snapshot()).toEqual(save);
    const dropped = player(60, save);
    dropped.act('E', 1);
    expect(dropped.e.duty).toMatchObject({ shared: false, released: true });
    expect(player(60, dropped.turn.snapshot()).e.duty).toEqual(dropped.e.duty);
    turn.key('KeyD', true);
    for (let i = 0; i < 180; i++) turn.update(streetStart, 1 / 60);
    carried.act('D', 180);
    expect(carried.turn.snapshot()).toEqual(turn.snapshot());
    for (let i = 0; i < 540 && carried.e.duty?.stage !== 'done'; i++) carried.act('', 1);
    expect(carried.e.duty).toMatchObject({ stage: 'done', progress: 1 });
    expect(carried.turn.guard.root.visible).toBe(true);
    expect(player(60, carried.turn.snapshot()).e.duty).toEqual(carried.e.duty);
    for (const bad of [{ progress: 2 }, { stage: 'gone' }, { shared: 'yes' }]) {
      const invalid = structuredClone(save);
      Object.assign(invalid.encounter.duty, bad);
      expect(turn.resume(invalid)).toBe(false);
    }
    save.cart.gripped = true;
    expect(turn.resume(save)).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});

test.each([30, 60])('holding D into the seizure cannot steer until pressed again at %i Hz', (fps) => {
  vi.stubGlobal('document', { querySelector: () => null });
  try {
    const { turn, act } = player(fps, liveCart().turn.snapshot());
    act('E', 2);
    act('D', 270);
    expect(turn.encounter?.duty?.stage).toBe('done');
    expect(turn.cart.gripped).toBe(true);
    expect(turn.cart.yaw).toBe(0);
    act('D', 10);
    expect(turn.cart.yaw).toBeLessThan(0);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('legacy cart-only journals start at contact without a kitchen duty', () => {
  const { turn } = liveCart();
  const save = turn.snapshot();
  delete save.encounter;
  Object.assign(save.cart, { gripped: true, travel: 1.32 });
  save.aid.phase = 'contest';
  expect(turn.resume(save)).toBe(true);
  expect(turn.encounter?.phase).toBe('contest');
  expect(turn.encounter?.duty).toBeUndefined();
  expect(turn.encounter?.worker).toEqual(newStreet().worker);
  expect(turn.guard.root.visible).toBe(true);
});
