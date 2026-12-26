import { controls } from '../src/frontier/ride/controls';
import { expect, it, vi } from 'vitest';
import { BoxGeometry, Mesh, Object3D, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import { rig } from '../src/frontier/flow/camera';
import type { FrontierContext, Terrain } from '../src/frontier/types';
import { footing } from '../src/frontier/ride/footing';
import { Solids } from '../src/frontier/ride/solids';
import { blade, technique, slash, transfer } from '../src/frontier/ride/transfer';

it('keeps taps between frames and cancels them on blur or a direction change', () => {
  const keys = controls();
  keys.press('ArrowUp');
  keys.release('ArrowUp');
  expect(keys.down('ArrowUp')).toBe(true);
  keys.advance(1 / 60);
  keys.press('KeyS');
  expect(keys.down('ArrowUp')).toBe(false);
  keys.advance(0.3);
  expect(keys.down('KeyS')).toBe(true);
  keys.release('KeyS');
  expect(keys.down('KeyS')).toBe(false);
  keys.press('ArrowRight');
  keys.clear();
  expect(keys.down('ArrowRight')).toBe(false);
});

it('sweeps the blade across the target in the damage window and recovers', () => {
  expect(slash(0.44).yaw).toBeLessThan(0);
  expect(slash(0.51).swing).toBe(1);
  expect(slash(0.68).yaw).toBeGreaterThan(0);
  expect(slash(1)).toEqual(slash(0));
});

it('plants the near boot before crossing the saddle and settling into the seat', () => {
  expect(transfer(0)).toMatchObject({ step: 0, rise: 0, reach: 0, cross: 0, swing: 0, lift: 0 });
  expect(transfer(0.36)).toMatchObject({ step: 1, cross: 0, swing: 0 });
  expect(transfer(0.65)).toMatchObject({ reach: 1, swing: 1 });
  expect(transfer(0.7).lift).toBeGreaterThan(transfer(1).lift);
  expect(transfer(1)).toMatchObject({ cross: 1, swing: 0, reach: 0 });
  expect(transfer(1).lift).toBeCloseTo(0.64);
  for (let i = 1; i <= 60; i++) {
    expect(Math.abs(transfer(i / 60).lift - transfer((i - 1) / 60).lift)).toBeLessThan(0.06);
  }
});

it('plants both boots on a cross slope, preserves bone lengths and releases on jump', () => {
  const root = new Object3D();
  const ground = (x: number) => x * 0.5;
  const toes = [-1, 1].map((side) => {
    const hip = new Object3D(),
      knee = new Object3D(),
      ankle = new Object3D(),
      toe = new Object3D();
    hip.position.set(0.15 * side, 0.88, 0);
    knee.position.set(0, -0.37, 0.06);
    ankle.position.set(0, -0.37, -0.06);
    toe.position.set(0, -0.1, 0.09);
    root.add(hip);
    hip.add(knee);
    knee.add(ankle);
    ankle.add(toe);
    return toe;
  });
  const boots = footing(root, toes, ground);
  for (let i = 0; i < 4; i++) {
    boots.reset();
    root.position.x = i * 0.01;
    boots.plant(1 / 60, true, 0.085);
    for (const [index, toe] of toes.entries()) {
      const v = toe.getWorldPosition(new Vector3());
      expect(v.x).toBeCloseTo(index ? 0.15 : -0.15, 5);
      expect(v.y).toBeCloseTo(ground(v.x) + 0.04, 5);
      expect(toe.parent!.position.length()).toBeCloseTo(Math.hypot(0.37, 0.06), 6);
    }
  }
  boots.reset();
  boots.plant(1 / 60, false, 0.085);
  expect(root.position.y).toBeCloseTo(0);
  expect(toes[0].getWorldPosition(new Vector3()).y).toBeCloseTo(0.04);
});

it('keeps a fallen log solid in each grid cell until cut', () => {
  const grid = new Solids({ heightAt: () => 0 } as Terrain);
  const log = grid.add('log', -8, 2, 0.32, 0.6, 8, 2);
  for (const x of [-7, 1, 7]) expect(grid.free(x, 2, 0.32, 0)).toBe(false);
  log.active = false;
  expect(grid.free(7, 2, 0.32, 0)).toBe(true);
});

it('reacquires Veyra after panning away and opening the world map', () => {
  vi.stubGlobal('window', new EventTarget());
  try {
    const camera = new PerspectiveCamera(42, 16 / 9, 0.1, 3000);
    const position = new Vector3(-120, 0, 30);
    const solids = new Solids({ heightAt: () => 0 } as Terrain);
    const controls = rig({
      camera,
      canvas: Object.assign(new EventTarget(), { clientHeight: 800 }),
      terrain: { solids, heightAt: () => 0 },
      sim: { year: { seats: [], villages: [] } },
      commander: { position, speed: 0, heading: 0, mounted: false },
      scene: new Scene(),
      on() {},
      emit() {},
      toWorld: () => new Vector3(),
    } as unknown as FrontierContext);
    controls.center(true);
    controls.scale(0);
    controls.update(2, 0);
    expect(camera.position.y).toBeCloseTo(14);
    expect(controls.wide()).toBe(false);
    expect(camera.position.z).toBeLessThan(position.z);
    expect(camera.position.x).toBeCloseTo(position.x);
    const mid = position.clone().lerp(camera.position, 0.5);
    solids.roof(new Mesh(new BoxGeometry(2, 1, 2).translate(mid.x, 12, mid.z)));
    controls.update(1 / 60, 1 / 60);
    expect(camera.position.y).toBeGreaterThan(14);
    expect(camera.position.y).toBeLessThan(15);
    controls.scale(3);
    controls.update(2, 0.5);
    expect(controls.wide()).toBe(true);
    controls.scale(4);
    controls.update(2, 1);
    expect(controls.ink()).toBe(1);
    controls.trackMovement();
    controls.update(2, 2);
    expect(controls.ink()).toBe(0);
    controls.pan(70, 20);
    expect(controls.followingQueen()).toBe(false);
    controls.scale(4);
    controls.update(2, 1);
    expect(controls.ink()).toBe(1);
    position.x += 35;
    controls.trackMovement();
    controls.update(2, 2);
    expect(controls.ink()).toBe(0);
    expect(position.clone().project(camera).x).toBeCloseTo(0);
  } finally {
    vi.unstubAllGlobals();
  }
});

it('maps directional strikes and gives guard priority over a combo', () => {
  expect([0, 1, 2, 3].map((i) => technique(0, 0, false, i))).toEqual([
    'cut',
    'reverse',
    'overhead',
    'cut',
  ]);
  expect(technique(1, 0, false, 0)).toBe('thrust');
  expect(technique(-1, 0, false, 0)).toBe('retreat');
  expect(technique(0, 1, false, 0)).toBe('reverse');
  expect(technique(0, -1, false, 0)).toBe('cut');
  expect(technique(1, 0, true, 0)).toBe('bash');
  expect(blade('reverse', 0.57).twist).toBeLessThan(0);
  expect(blade('cut', 0.57).twist).toBeGreaterThan(0);
});
