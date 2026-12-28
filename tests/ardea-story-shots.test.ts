import { afterEach, expect, test, vi } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three/webgpu';
import { streetDirector, riversideReaction } from '../src/frontier/flow/director';
import { newStreet } from '../src/sim/street-turn';
import { district } from '../src/sim/intake-road';

function stage(reduced = false) {
  const element = () => ({ append() {}, replaceChildren() {}, setAttribute() {}, dataset: {} });
  vi.stubGlobal('document', { createElement: element, querySelector: () => null });
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
  return element() as unknown as HTMLElement;
}

afterEach(() => vi.unstubAllGlobals());

test.each([1.6, 19 / 9, 9 / 16, 390 / 844])(
  'street frames both workers, escort and cost at aspect %f',
  (aspect) => {
    const street = newStreet(true);
    const camera = new PerspectiveCamera(49, aspect, 0.1, 500);
    let director = streetDirector(stage(), camera);
    function watch(leaving: boolean, first: { x: number; z: number }[], last = first) {
      const before = structuredClone(street);
      const end = leaving ? 6.4 : 4.2;
      for (let i = 0; i < end * 60 + 2; i++) {
        const t = i / 60;
        camera.position.set(-252, 10, -7);
        camera.lookAt(-256, 1, 0);
        director.frame(street, leaving, t, 0);
        if (i !== 60 && i !== (leaving ? 300 : 195)) continue;
        camera.updateMatrixWorld();
        for (const p of i === 60 ? first : last) {
          for (const h of [0.95, 1.7]) {
            const v = new Vector3(p.x, h, p.z).project(camera);
            expect(Math.abs(v.x)).toBeLessThan(0.95);
            expect(v.y).toBeGreaterThan(-0.5);
            expect(v.y).toBeLessThan(0.95);
            expect(Math.abs(v.z)).toBeLessThan(1);
          }
        }
      }
      expect(director.blocking).toBe(false);
      expect(street).toEqual(before);
    }
    watch(false, [street.worker, street.player]);
    street.duty!.stage = 'done';
    watch(false, [street.marcus], [street.marcus, street.holder]);
    street.custody = 'aboard';
    street.stock = 'safe';
    watch(true, [street.cage], [street.cart]);
    director = streetDirector(stage(), camera);
    street.custody = 'escaped';
    street.stock = 'taken';
    watch(true, [street.marcus], [street.thief]);
    director = streetDirector(stage(), camera);
    street.follow = 'cross';
    street.stock = 'safe';
    street.marcus.x = -256.25;
    street.marcus.z = 3;
    watch(true, [street.marcus]);
  },
);

test.each([false, true])(
  'intake keeps the grille in view and honors reduced motion (%s)',
  (reduce) => {
    const camera = new PerspectiveCamera(49, 1.6);
    const view = riversideReaction(stage(reduce), camera);
    const grille = district(-212.48, -15.58);
    view.start(false, true);
    view.frame(0, 0);
    const facing = camera.quaternion.clone();
    view.frame(7, 0);
    const p = new Vector3(grille.x, 1.04, grille.z).project(camera);
    expect(Math.abs(p.y)).toBeLessThan(0.5);
    expect(Math.abs(p.x)).toBeLessThan(0.5);
    expect(camera.quaternion.angleTo(facing) < 1e-6).toBe(reduce);
    view.frame(1.21, 0);
    expect(view.active).toBe(false);
  },
);

test.each([false, true])('custody reaction follows release (%s) and returns on time', (free) => {
  const camera = new PerspectiveCamera(49, 1.6);
  const view = riversideReaction(stage(), camera);
  const duration = free ? 5.6 : 4.4;
  view.start(free);
  view.frame(0, 0);
  const startZ = camera.position.z;
  view.frame(duration - 0.1, 0);
  expect(view.active).toBe(true);
  expect(camera.position.z > startZ).toBe(free);
  const target = free ? district(-212.7, -7.2) : district(-213.7, -11.8);
  const p = new Vector3(target.x, 1.7, target.z).project(camera);
  expect(Math.abs(p.y)).toBeLessThan(0.5);
  expect(Math.abs(p.x)).toBeLessThan(0.5);
  view.frame(0.11, 0);
  expect(view.active).toBe(false);
});
