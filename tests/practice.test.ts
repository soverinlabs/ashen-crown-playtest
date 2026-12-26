import { expect, it, vi } from 'vitest';
import { createState } from '../src/sim/state';
import { step } from '../src/sim/engine';
import { LIMIT } from '../src/sim/data';
import { SoftwareFrames } from '../src/view/renderer';

it('polls software draws without blocking and yields to controls after a slow frame', () => {
  const fence = {};
  const context = {
    SYNC_GPU_COMMANDS_COMPLETE: 1,
    TIMEOUT_EXPIRED: 2,
    fenceSync: vi.fn(() => fence),
    clientWaitSync: vi.fn().mockReturnValueOnce(2).mockReturnValue(3),
    deleteSync: vi.fn(),
  };
  const frames = new SoftwareFrames(context as unknown as WebGL2RenderingContext);
  expect(frames.ready(0)).toBe(true);
  frames.submitted();
  expect(frames.ready(16)).toBe(false);
  expect(context.clientWaitSync).toHaveBeenCalledWith(fence, 0, 0);
  expect(context.deleteSync).not.toHaveBeenCalled();
  expect(frames.ready(350)).toBe(false);
  expect(context.deleteSync).toHaveBeenCalledOnce();
  expect(frames.ready(400)).toBe(false);
  expect(frames.ready(416)).toBe(true);
  frames.submitted();
  expect(frames.ready(432)).toBe(true);
  frames.submitted();
  frames.dispose();
  expect(context.deleteSync).toHaveBeenCalledTimes(3);
});

it('keeps both armies and keeps from attacking throughout practice, beyond the battle deadline', () => {
  const s = createState(17, { practice: true, ai: false, director: false });
  const keep = s.sites.find((site) => site.id === 'dusk')!;
  for (const u of s.units) {
    u.x = keep.x;
    u.z = keep.z;
  }
  for (const site of s.sites.filter((site) => site.kind === 'seat')) site.owner = 'player';
  const health = s.units.map((u) => u.hp);
  step(s, LIMIT + 10);
  expect(s.winner).toBeNull();
  expect(s.units.map((u) => u.hp)).toEqual(health);
  expect(keep.hp).toBe(keep.maxHp);
  expect(s.events.some((e) => ['arrow', 'hit', 'death'].includes(e.type))).toBe(false);
  expect(s.gold.player).toBeGreaterThan(150);
});
