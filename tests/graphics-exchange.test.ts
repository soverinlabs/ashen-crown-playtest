import { Group } from 'three';
import { expect, test, vi } from 'vitest';
import { exchange } from '../graphics/exchange.js';

vi.mock('../graphics/itemPose.js', () => ({ itemPose: vi.fn() }));

test('collecting in a market aisle approaches the sender and stays on the same street', () => {
  vi.stubGlobal('document', { querySelector: () => ({}) });
  try {
    const player = { root: new Group() };
    const sender = { root: new Group(), visitId: 42, motion: {} };
    player.root.position.set(2337, 0, -295);
    sender.root.position.set(2337, 0, -293.5);
    const talk = exchange(player, {}, () => false);
    talk.begin(sender, 0, 'Where?', 'The stable.', '', new Group(), 'a jug', true);
    const step = talk.approach(1, false);
    expect(step.x).toBe(0);
    expect(step.z).toBeCloseTo(0.44);
  } finally {
    vi.unstubAllGlobals();
  }
});
