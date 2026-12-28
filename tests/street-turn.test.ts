import { expect, test, vi } from 'vitest';
import { Scene, Vector3 } from 'three/webgpu';
import type { FrontierContext } from '../src/frontier/types';
import { streetStart } from '../src/frontier/flow/kitchenCopy';
import { contestedTurn } from '../src/frontier/flow/kitchenTurn';
import { kitchenTurn, rollTurn, lanes, escortAt, escortCorner } from '../src/sim/street-turn';
import { marcusApproach } from '../src/frontier/world/seizure';

test('Marcus rounds the pay wagon before the escort closes the same gap', () => {
  for (let frame = 0; frame < 15 * 60; frame++) {
    const t = frame / 60;
    const p = marcusApproach(t);
    const guard = escortAt(escortCorner + Math.max(0, t - 9.8) * 1.35);
    expect(Math.hypot(p.x - guard.x, p.z - guard.z)).toBeGreaterThan(0.8);
    expect(Math.hypot(p.x + 252.65, p.z - 1.8)).toBeGreaterThan(1.2);
    expect(Math.max(Math.abs(p.x + 254), Math.abs(p.z - 1.8))).toBeGreaterThan(1.04);
  }
  expect(marcusApproach(11)).toMatchObject({ x: -255.09, z: 2.05, yaw: -1.57 });
});

function contest(steer: number) {
  const cart = kitchenTurn();
  for (let i = 0; i < 120; i++)
    rollTurn(cart, { steer: i < 24 ? steer : 0, push: true, brace: false, grip: true }, 1 / 60);
  return cart;
}
test('a straight shove catches payroll, a diagonal catches both', () => {
  expect(lanes(contest(0))).toEqual({ pay: true, prison: false });
  expect(lanes(contest(1))).toEqual({ pay: true, prison: true });
});
test('bracing holds the turn, releasing yields it, regripping wins it back', () => {
  const cart = contest(0);
  for (const action of ['brace', 'release', 'push']) {
    for (let i = 0; i < 180; i++)
      rollTurn(
        cart,
        {
          steer: 0,
          push: action === 'push',
          brace: action === 'brace',
          grip: action !== 'release',
        },
        1 / 60,
      );
    expect(lanes(cart).pay).toBe(action !== 'release');
  }
});

import { newPayroll, stepPayroll } from '../src/sim/payroll';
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
  );
  const tap = () => {
    turn.key('KeyE', true);
    turn.key('KeyE', false);
  };
  return { turn, position, tap, scene };
}
test.each([30, 60])(
  'walks round the stopped cart without snapping the return heading at %i Hz',
  (fps) => {
    vi.stubGlobal('document', { querySelector: () => null });
    try {
      const { turn, position } = liveCart();
      expect(turn.encounter).toBeUndefined();
      const start = new Vector3(-256, 0, 1.5);
      const dt = 1 / fps;
      turn.update(streetStart, dt);
      turn.key('KeyW', true);
      turn.key('KeyA', true);
      for (let i = 0; i < 2 * fps; i++) {
        if (i === fps * 0.4) turn.key('KeyA', false);
        turn.update(streetStart, dt);
      }
      turn.key('KeyW', false);
      turn.key('KeyS', true);
      let heading = turn.update(streetStart, dt);
      for (let i = 0; i < fps && !turn.returning; i++) heading = turn.update(streetStart, dt);
      expect(turn.returning).toBe(true);
      let peak = 0;
      for (let i = 0; i < 12 * fps && turn.returning; i++) {
        const next = turn.update(streetStart, dt) ?? -0.95;
        const arc = next - heading!;
        peak = Math.max(peak, Math.abs(Math.atan2(Math.sin(arc), Math.cos(arc))));
        heading = next;
      }
      expect(peak).toBeLessThanOrEqual(4.81 * dt);
      expect(turn.returning).toBe(false);
      expect(position.distanceTo(start)).toBeLessThan(0.02);
    } finally {
      vi.unstubAllGlobals();
    }
  },
);
test.each([30, 60])(
  'a released cart cannot be wedged by a player off the handles at %i Hz',
  (fps) => {
    vi.stubGlobal('document', { querySelector: () => null });
    try {
      const { turn, position, tap } = liveCart();
      const tick = () => turn.update(streetStart, 1 / fps);
      tick();
      turn.key('KeyW', true);
      for (let i = 0; i < 2 * fps; i++) tick();
      tap();
      turn.key('KeyS', true);
      for (let i = 0; i < fps * 0.7; i++) tick();
      expect(turn.live).toBe(true);
      expect(position.z).toBeLessThan(1.6);
      expect(turn.cart.gripped).toBe(false);
      turn.key('KeyS', false);
      tap();
      for (let i = 0; i < fps * 2.3 && !turn.cart.gripped; i++) tick();
      expect(turn.cart.gripped).toBe(true);
      expect(turn.live).toBe(true);
      expect(position.z).toBeCloseTo(1.85, 2);
      for (let i = 0; i < fps * 2; i++) tick();
      expect(lanes(turn.cart).pay).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  },
);

test.each([30, 60])(
  'slipping past either side leaves the guard to clear the road at %i Hz',
  (fps) => {
    vi.stubGlobal('document', { querySelector: () => null });
    try {
      for (const steer of ['KeyA', 'KeyD', '']) {
        const { turn, position, tap } = liveCart();
        const tick = () => turn.update(streetStart, 1 / fps);
        tick();
        turn.key('KeyW', true);
        if (steer) turn.key(steer, true);
        for (let i = 0; i < 2 * fps; i++) {
          if (i === fps * 0.4 && steer) turn.key(steer, false);
          tick();
        }
        tap();
        const stopped = position.clone();
        let closest = Infinity;
        let fastest = 0;
        for (let i = 0; i < fps * 14 && (turn.live || turn.returning); i++) {
          const before = position.clone();
          tick();
          const dx = position.x - (-260.55 + turn.cart.travel);
          const dz = position.z - (1.85 - turn.cart.across);
          closest = Math.min(closest, Math.hypot(dx, dz));
          fastest = Math.max(fastest, position.distanceTo(before) * fps);
          if (i === fps) expect(stopped.distanceTo(position)).toBeGreaterThan(0.45);
        }
        expect(closest, steer).toBeGreaterThan(1.05);
        expect(fastest, steer).toBeLessThan(2.4);
        expect(turn.returning).toBe(false);
        expect(position.x).toBeCloseTo(-256, 2);
        expect(lanes(turn.cart)).toEqual({ pay: false, prison: false });
      }
    } finally {
      vi.unstubAllGlobals();
    }
  },
);

test.each([30, 60, 120])(
  'releasing a sharp turn never jerks Veyra through a handle at %i Hz',
  (fps) => {
    vi.stubGlobal('document', { querySelector: () => null });
    try {
      const { turn, position, tap } = liveCart();
      const tick = () => turn.update(streetStart, 1 / fps);
      tick();
      turn.key('KeyW', true);
      turn.key('KeyA', true);
      for (let i = 0; i < fps * 2.5; i++) {
        if (i === Math.round(fps * 0.74)) turn.key('KeyA', false);
        tick();
      }
      expect(turn.cart.yaw).toBeCloseTo(0.86);
      tap();
      let peak = 0;
      for (let i = 0; i < fps; i++) {
        const before = position.clone();
        tick();
        peak = Math.max(peak, position.distanceTo(before) * fps);
      }
      expect(peak).toBeLessThan(2.4);
    } finally {
      vi.unstubAllGlobals();
    }
  },
);

test('the wide block holds Marcus until the escort clears the bend', () => {
  const p = { x: -258, z: 3 };
  const narrow = newPayroll(undefined, 4, undefined, true, undefined, contest(0));
  const wide = newPayroll(undefined, 4, undefined, true, undefined, contest(1));
  const initial = wide.prison.x;
  for (const s of [narrow, wide]) stepPayroll(s, p, 2);
  expect(narrow.prison.x).toBeGreaterThan(initial);
  expect(wide.prison.x).toBe(initial);
  const reload = structuredClone(wide);
  stepPayroll(reload, p, 6);
  expect(reload.prison.x).toBeGreaterThan(initial);
  expect(reload.trappedPay).toBeUndefined();
});

test('the guard clears abandoned carts against either curb', () => {
  for (const steer of [-1, 0, 1]) {
    const cart = contest(steer);
    for (let i = 0; i < 600; i++)
      rollTurn(cart, { grip: false, steer: 0, push: false, brace: false }, 1 / 60);
    expect(cart.travel).toBeLessThan(0.02);
    expect(lanes(cart)).toEqual({ pay: false, prison: false });
  }
});

test('braking too early cannot hold the guard in place indefinitely', () => {
  const c = kitchenTurn();
  for (let i = 0; i < 300; i++)
    rollTurn(c, { grip: true, push: false, steer: 0, brace: true }, 1 / 60);
  expect(c.guard - c.travel).toBeLessThan(1.2);
  expect(c.travel).toBeLessThan(0.02);
});

test('blocking only the cage still draws the escort back, leaving payroll free', () => {
  const c = { travel: 1.85, across: 1.86, yaw: 0.65 };
  const s = newPayroll(undefined, 4, undefined, true, undefined, c);
  const x = s.prison.x;
  stepPayroll(s, { x: -258, z: 3 }, 2);
  expect(s.prison.x).toBe(x);
  expect(s.trappedPay).toBeUndefined();
  expect(s.trappedPrison).toBe(true);
});

test('the loose cord transfers wages once after contact, including after reload', () => {
  const p = { x: -256.3, z: 2.05 };
  const s = newPayroll(undefined, 4, undefined, true, undefined, contest(0));
  stepPayroll(s, p, 51 / 60, 'KeyE');
  expect([s.gold, s.purses, s.reachTicks]).toEqual([4, 3, 51]);
  const reload = structuredClone(s);
  stepPayroll(s, { ...p, x: p.x - 0.35 }, 1 / 60);
  expect([s.gold, s.purses, s.reachTicks]).toEqual([4, 3, undefined]);
  stepPayroll(reload, p, 1 / 60);
  stepPayroll(reload, p, 1, 'KeyE');
  expect([reload.gold, reload.purses, reload.taken]).toEqual([12, 2, true]);
});

test('the lid blocks a frontal theft and the unoccupied escort investigates', () => {
  const s = newPayroll(undefined, 4, undefined, true, undefined, kitchenTurn());
  const front = { x: -252.6, z: 1.9 };
  const before = s.escort.x;
  stepPayroll(s, front, 1, 'KeyE');
  expect(s.gold).toBe(4);
  expect(s.escort.x).toBeLessThan(before);
  expect(s.pursuit).toBeGreaterThan(0);
});

test('Tomas waits for the occupied cord before taking another purse', () => {
  const s = newPayroll(undefined, 4, undefined, true, undefined, contest(0));
  const p = { x: -256.3, z: 2.05 };
  s.job = 'purse';
  s.tomas = { x: s.wagon.x - 0.75, z: 0.7 };
  stepPayroll(s, p, 52 / 60, 'KeyE');
  expect([s.gold, s.tomasGold, s.purses]).toEqual([12, 0, 2]);
  stepPayroll(s, p, 1 / 60);
  expect([s.gold, s.tomasGold, s.purses]).toEqual([12, 8, 1]);
});
test.each([30, 60, 120])(
  'the guard releases and clears the wheel and player after a wedge at %i Hz',
  (fps) => {
    vi.stubGlobal('document', { querySelector: () => null });
    try {
      for (const steer of [false, true]) {
        const { turn, position, scene } = liveCart();
        const guard = scene.getObjectByName('TurnGuard')!;
        const tick = () => turn.update(streetStart, 1 / fps);
        tick();
        turn.key('KeyW', true);
        if (steer) turn.key('KeyA', true);
        for (let i = 0; i < fps * 2; i++) {
          if (i === Math.round(fps * 0.4)) turn.key('KeyA', false);
          tick();
        }
        turn.key('KeyW', false);
        turn.key('KeyS', true);
        for (let i = 0; i < fps && !turn.returning; i++) tick();
        expect(turn.returning).toBe(true);
        const prev = guard.position.clone();
        let closest = Infinity,
          peak = 0;
        for (let i = 0; i < fps * 10; i++) {
          tick();
          closest = Math.min(closest, guard.position.distanceTo(position));
          peak = Math.max(peak, prev.distanceTo(guard.position) * fps);
          prev.copy(guard.position);
        }
        expect(closest).toBeGreaterThan(0.8);
        expect(peak).toBeLessThan(1.95);
        expect(guard.position.z).toBeLessThan(-5);
        turn.restore();
        expect(guard.position.distanceTo(prev)).toBeLessThan(0.01);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  },
);

test.each([30, 60])(
  'leaving the handles cancels the return without moving Veyra or the wedged cart at %i Hz',
  (fps) => {
    vi.stubGlobal('document', { querySelector: () => null });
    try {
      const { turn, position } = liveCart();
      const dt = 1 / fps;
      turn.update(streetStart, dt);
      expect(turn.leaveHandles()).toBe(false);
      turn.key('KeyW', true);
      for (let i = 0; i < fps * 2; i++) turn.update(streetStart, dt);
      turn.key('KeyW', false);
      turn.key('KeyS', true);
      for (let i = 0; i < fps && !turn.returning; i++) turn.update(streetStart, dt);
      expect(turn.returning).toBe(true);
      const here = position.clone();
      const travelled = turn.cart.travel;
      expect(turn.leaveHandles()).toBe(true);
      expect(turn.returning).toBe(false);
      for (let i = 0; i < 3 * fps; i++) expect(turn.update(streetStart + i * dt, dt)).toBeUndefined();
      expect(position.distanceTo(here)).toBe(0);
      expect(turn.cart.travel).toBe(travelled);
      expect(lanes(turn.cart).pay).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  },
);
test('holding forward at the rear wheel leaves Marcus at the shoulder, clear of the cart', () => {
  for (const fps of [30, 60, 120]) {
    const player = { x: -255.119, z: 2.1 };
    let at = 9.64;
    while (at < 11) {
      const p = marcusApproach(at);
      if (Math.hypot(player.x - p.x, player.z - p.z) < 0.76) break;
      at += 1 / fps;
    }
    expect(at).toBeLessThan(11);
    const stop = { at, ...player };
    let prev = marcusApproach(at);
    for (let t = at; t < 12; t += 1 / fps) {
      const p = marcusApproach(t, stop);
      expect(Math.hypot(p.x - player.x, p.z - player.z)).toBeGreaterThan(0.68);
      expect(Math.hypot(p.x - prev.x, p.z - prev.z) * fps).toBeLessThan(2.3);
      expect(p.x).toBeLessThan(-255.1);
      prev = p;
    }
    expect(prev.x).toBeLessThan(player.x - 0.61);
    expect(Math.cos(prev.yaw)).toBeLessThan(-0.5);
  }
});

test('the axle and push grip travel together between simulation ticks', () => {
  vi.stubGlobal('document', { querySelector: () => null });
  try {
    const { turn, scene, position } = liveCart();
    const axle = scene.getObjectByName('KitchenHandcart')!;
    turn.update(streetStart, 1 / 60);
    turn.key('KeyW', true);
    const cart = { ...turn.cart };
    const start = position.clone();
    const x = axle.position.x;
    turn.update(streetStart, 1 / 120);
    const half = axle.position.x - x;
    expect(half).toBeGreaterThan(0);
    expect(turn.cartOffset?.x).toBeCloseTo(half, 8);
    expect(turn.cart).toEqual(cart);
    expect(position).toEqual(start);
    turn.update(streetStart, 1 / 120);
    expect(axle.position.x - x).toBeCloseTo(2 * half, 8);
    expect(turn.cartOffset).toBeUndefined();
    expect(position.x - start.x).toBeCloseTo(2 * half, 8);
  } finally {
    vi.unstubAllGlobals();
  }
});
