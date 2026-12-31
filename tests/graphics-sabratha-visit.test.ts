import { expect, test, vi } from 'vitest';
import { visits } from '../graphics/visits.js';
import { workFor, workplaces } from '../graphics/districtWork.js';
import { islandMarkets } from '../graphics/islandLife.js';
import { reserve } from '../graphics/rounds.js';
import { height, outer } from '../graphics/islandGround.js';
import { region } from '../graphics/region.js';
import { district } from '../graphics/districtVoices.js';
import { browse } from '../src/frontier/flow/counter.ts';

vi.mock('../src/frontier/flow/counter.ts', () => ({ browse: vi.fn() }));

test('accepting and completing the caravan errand requires both handoffs', () => {
  const town = islandMarkets.find((t) => t.id === 'sabratha')!;
  const layout = Object.assign(region(), {
    height,
    outer,
    markets: [{ site: town, x: town.x, z: town.z }],
  });
  reserve(layout);
  layout.index();
  const player = { position: { x: 0, z: 0 } };
  const work = workFor(player);
  work.nearest = workplaces(layout);
  work.guide = vi.fn();
  work.arrived = vi.fn();
  const index = town.queue.findIndex((c) => c.localWork);
  const customer = town.queue[index];
  const { goal, item } = work.offer(customer);
  const [, x, z, turn, job] = layout.workstations.find(([id]) => id === goal.id);
  expect(job).toBe(14);
  const aisle = Math.sign(town.x - x);
  expect(Math.sin(turn * Math.PI * 2)).toBe(-aisle);
  expect(layout.open(x + aisle * 1.43, z)).toBe(true);
  const sender = {
    mode: 'walk',
    m: { visitId: town.start + 16 + index, job: 13, motion: {}, root: { position: customer } },
  };
  const recipient = {
    mode: 'work',
    m: {
      visitId: goal.id,
      job: customer.localWork[0][0],
      motion: {},
      root: { position: goal.worker },
    },
  };
  const action = { textContent: '', onclick: vi.fn() };
  vi.stubGlobal('document', {
    querySelector: (q: string) =>
      q === '#action' ? action : { style: {}, addEventListener: vi.fn() },
  });
  vi.stubGlobal('addEventListener', vi.fn());
  try {
    const transfer = { start: vi.fn() };
    const talk = { begin: vi.fn(() => 0) };
    const update = visits(player, [sender, recipient], [], false, talk, transfer, 14, district);
    function approach(p: { x: number; z: number }, time: number) {
      player.position = { x: p.x, z: p.z - 1 };
      update(time, { x: 0, z: 1 }, 'day');
      action.onclick();
    }
    approach(customer, 1);
    expect(action.textContent).toContain('Help with a delivery');
    vi.mocked(browse).mock.calls.at(-1)![2][0].confirm();
    expect(work.active).toBeNull();
    expect(transfer.start.mock.calls[0][3]).toBe(true);
    transfer.start.mock.calls[0][2]({});
    expect(work.active.item).toBe(item);
    approach(goal.worker, 20);
    expect(action.textContent).toContain('Deliver ' + item);
    vi.mocked(browse).mock.calls.at(-1)![2][0].confirm();
    expect(work.coins).toBe(5);
    transfer.start.mock.calls[1][2]({});
    expect(work.coins).toBe(6);
    approach(customer, 40);
    expect(talk.begin.mock.calls.at(-1)![3]).toBe(customer.thanks);
    expect(vi.mocked(browse)).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
