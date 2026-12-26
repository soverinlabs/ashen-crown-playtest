import { describe, expect, it } from 'vitest';
import { Group, Matrix4, PerspectiveCamera, Scene, Vector3 } from 'three/webgpu';
import { SimBridge } from '../sim';
import type { FrontierContext } from '../types';
import { colours, Pennons } from './colours';
import { command } from './command';
import type { Silk } from './standards';
import { lord, veteran } from '../../sim/captains';
import { ford } from '../flow/campaign';
import { muster } from './moments';
import { FieldSight } from './sight';

function stand(seed = 17) {
  const sim = new SimBridge(seed);
  muster({ sim }, 124);
  return sim;
}

function bearers(sim: SimBridge) {
  const { own, realm } = sim.senses();
  return own.flatMap((unit) => {
    const captain = realm.captains![unit.army];
    const silk = captain.banner === unit.id && colours(captain);
    return silk ? [[silk.name, unit.id]] : [];
  });
}

describe('personal colours', () => {
  it('uses field rank and specialty, not a soldier variant', () => {
    const leader = new SimBridge().senses().realm.captains![1];
    expect(colours(leader)?.grade).toBe('Captain');
    expect(colours({ ...leader, xp: veteran, specialty: 'Hunter' })).toMatchObject({
      grade: 'Veteran',
      specialty: 'Hunter',
    });
    expect(colours({ ...leader, xp: lord, wounds: 2 })).toMatchObject({ grade: 'Lord', wounds: 2 });
  });

  it('keeps the original captain on her staff until a transfer actually finishes', () => {
    const sim = new SimBridge();
    expect(bearers(sim)).toEqual([
      ['Bran', 'player2'],
      ['Nessa', 'player5'],
      ['Tove', 'player7'],
    ]);
    expect(sim.order({ type: 'hero', action: 'move', army: 2, id: 'player8' })).toBeNull();
    const transfer = sim.senses().realm.captains![2].moving!;
    sim.skip(transfer.until - 1);
    expect(bearers(sim).at(-1)).toEqual(['Tove', 'player7']);
    sim.skip(1);
    expect(bearers(sim).at(-1)).toEqual(['Tove', 'player8']);
  });

  it('does not promote the target of a failed transfer', () => {
    const sim = new SimBridge();
    muster({ sim }, 85);
    const transfer = (id: string) => sim.order({ type: 'hero', action: 'move', army: 0, id });
    expect(transfer('player0')).toBeNull();
    muster({ sim }, 120);
    expect(transfer('player2')).toBeNull();
    sim.skip(11);
    expect(sim.senses().own.some((unit) => unit.id === 'player2')).toBe(false);
    expect(bearers(sim).filter(([name]) => name === 'Bran')).toEqual([['Bran', 'player0']]);
  });

  it.each([
    [124, 13.9],
    [125, 2],
    [126, 0],
  ])('repeats at %i, leaving %f HP at 128', (tick, hp) => {
    const sim = stand();
    const back = () => sim.order({ type: 'field', ids: ['player7'], stance: 'back' });
    const wardens = () => sim.senses().own.find((unit) => unit.id === 'player7');
    expect(back()).toBeNull();
    expect(wardens()?.repeat).toBe(true);
    sim.skip(tick - 124);
    expect(back()).toBeNull();
    expect(wardens()?.stance).toBe('back');
    sim.skip(128 - tick);
    expect(wardens()?.hp ?? 0).toBeCloseTo(hp);
    expect(bearers(sim).some(([name]) => name === 'Tove')).toBe(!!hp);
  });

  it.each([
    [17, 'wounded'],
    [25, 'captive'],
    [121, 'fallen'],
  ] as const)('observes seed %i: %s', (seed, fate) => {
    const sim = stand(seed);
    sim.skip(4);
    const captain = () => sim.senses().realm.captains![2];
    expect(captain().away?.kind).toBe(fate);
    expect(colours(captain())).toBeUndefined();
    expect(sim.senses().heroes?.litters.some((item) => item.name === 'Tove')).toBe(
      fate === 'wounded',
    );
    if (fate === 'captive') return;
    if (fate === 'fallen') expect(sim.senses().heroes?.cairns[0].name).toBe('Tove');
    sim.skip(fate === 'fallen' ? 60 : 90);
    expect(colours(captain())?.wounds).toBe(fate === 'wounded' ? 1 : 0);
    expect(captain().name).toBe(fate === 'wounded' ? 'Tove' : 'Jora');
  });

  it('separates an absent leader, a refusal and the next real delivery', () => {
    const sim = stand();
    const hold = () => sim.order({ type: 'field', ids: ['player8'], stance: 'hold' });
    const next = () => sim.senses().own.find((unit) => unit.id === 'player8')?.pending?.[0]?.due;
    sim.skip(4);
    expect(hold()).toBeNull();
    expect(next()).toBe(130);
    sim.skip(5);
    expect(hold()).toBeTruthy();
    expect(next()).toBeUndefined();
    sim.skip(15);
    expect(hold()).toBeNull();
    expect(next()).toBe(153);
  });
});

it('lets only the checked Moths resume their prior order', () => {
  const sim = new SimBridge();
  const host = sim.senses().own;
  for (const [index, unit] of host.entries()) {
    const pos = { x: -46 + (index % 3) * 2.6, z: (unit.army - 1) * 3.5 };
    sim.order({ type: 'field', ids: [unit.id], stance: 'hold', pos });
  }
  sim.skip(16);
  const wing = (army: number) => host.filter((unit) => unit.army === army).map((unit) => unit.id);
  sim.order({ type: 'field', ids: wing(1), stance: 'press', pos: ford });
  sim.skip(42);
  sim.order({ type: 'field', ids: wing(0), stance: 'hold', pos: sim.senses().seats[0] });
  sim.skip(10);
  const checked = sim.senses().own.filter((unit) => unit.caution === -1);
  expect(checked.map((unit) => unit.id)).toEqual(['player5']);
  const others = () =>
    sim
      .senses()
      .own.filter((unit) => unit.id !== 'player5')
      .map((unit) => [unit.id, unit.stance, unit.goal]);
  const unchanged = others();
  const goal = checked[0].goal;
  expect(sim.order({ type: 'field', ids: ['player5'], stance: 'press' })).toBeNull();
  expect(others()).toEqual(unchanged);
  const resumed = sim.senses().own.find((unit) => unit.id === 'player5')!;
  expect(resumed.goal).toEqual(goal);
  expect(resumed.caution).toBeGreaterThan(sim.year.tick);
});

it('picks the cut silk, not its notch, empty air or its former owner at either zoom', () => {
  const sim = new SimBridge();
  const sight = new FieldSight(sim);
  const camera = new PerspectiveCamera(50, 1.6, 0.1, 600);
  const canvas = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 1440, height: 900 }) };
  let api!: {
    pick(left: number, top: number): string | null;
    center(id: string): Vector3 | undefined;
  };
  const ctx = {
    camera,
    canvas,
    scene: new Scene(),
    terrain: { heightAt: () => 5.23 },
    toWorld: () => new Vector3(-1, 5.23, 0.5),
    sim,
    on() {},
    emit(name: string, detail: typeof api) {
      if (name === 'army-api') api = detail;
    },
  } as unknown as FrontierContext;
  const pennons = new Pennons(ctx);
  const fallen = stand(121);
  fallen.skip(4);
  const cairn = new FieldSight(fallen);
  cairn.refresh();
  expect(cairn.intel.heroes?.cairns[0].name).toBe('Tove');
  const team = (index: number, place: Vector3) => ({
    unit: sim.year.units.find((unit) => unit.id === `player${index}`)!,
    center: place,
    staff: place,
    flag: [new Vector3(), new Vector3(), new Vector3()] as Silk,
    count: 1,
    slots: [place],
    heading: 0,
    layout: 0,
    visible: true,
    squeeze: 0,
    front: 0,
  });
  const moths = team(5, new Vector3(0, 0, 0));
  const friend = team(7, new Vector3(-1, 4.36, -0.5));
  command(
    ctx,
    new Map([
      ['player5', moths],
      ['player7', friend],
    ]),
    pennons,
    sight,
    new Group(),
  );
  const pick = (across: number, height: number) => {
    const cursor = new Vector3(across, height, 0).project(camera);
    return api.pick(720 * (1 + cursor.x), 450 * (1 - cursor.y));
  };
  for (const distance of [12, 75, 12]) {
    camera.position.set(0, 5.4, distance);
    camera.updateMatrixWorld();
    pennons.begin();
    pennons.add(moths.flag, colours(sim.senses().realm.captains![1])!, new Matrix4(), false, 1.5);
    pennons.rest(cairn);
    pennons.finish();
    expect(pick(-1, 5.36)).toBe('player5');
    expect(pick(-2.35, 5.32)).not.toBe('player5');
    pennons.begin();
    pennons.rest(cairn);
    pennons.finish();
    expect(pick(-1, 5.36)).toBe('player7');
    expect(api.center('enemy6')).toBeUndefined();
  }
  friend.unit.guard = true;
  friend.staff = new Vector3();
  expect(api.center('player7')).toEqual(friend.slots[0]);
  friend.slots[0].x -= 12;
  expect(api.center('player7')?.x).toBe(-13);
});

it('forgets sight without inventing a death and starts fresh on reacquisition', () => {
  const sim = new SimBridge();
  const sight = new FieldSight(sim);
  sim.order({ type: 'raise', army: 0, kind: 'scout' });
  const go = (x: number, z: number) =>
    sim.order({ type: 'field', ids: ['player9'], stance: 'hold', pos: { x, z } });
  go(9, -14);
  sim.skip(59);
  sight.refresh();
  expect(sight.foes.size).toBe(0);
  sim.skip(1);
  sight.refresh();
  expect(sight.known.has('enemy6')).toBe(true);
  const observed = sight.units.find((unit) => unit.id === 'enemy6');
  expect(observed).toBeDefined();
  expect(observed).not.toBe(sim.year.units.find((unit) => unit.id === 'enemy6'));
  const snapshot = sight.intel;
  sight.refresh();
  expect(sight.intel).toBe(snapshot);
  go(-42, -19);
  for (let step = 0; step < 9; step++) {
    sim.skip(1);
    sight.refresh();
  }
  expect(sight.known.has('enemy6')).toBe(false);
  expect(sight.fell('enemy6')).toBeFalsy();
  go(9, -14);
  sim.skip(12);
  sight.refresh();
  expect(sight.foes.size).toBeGreaterThan(0);
  expect(sight.last.size).toBe(0);
});

it('discards old enemy poses across a skip, even for IDs visible at both ends', () => {
  const sim = stand();
  const sight = new FieldSight(sim);
  const before = sight.units.filter((unit) => unit.side === 'enemy');
  sim.skip(3);
  sight.refresh();
  const retained = before.filter((unit) => sight.known.has(unit.id));
  expect(retained.length).toBeGreaterThan(0);
  for (const unit of retained) {
    const current = sight.units.find((item) => item.id === unit.id);
    expect(current).not.toBe(unit);
    expect(current?.moving).toBe(false);
    expect(sight.last.has(unit.id)).toBe(false);
  }
});

it('keeps the live player reference through a same-tick repeat and the loss of a banner', () => {
  const sim = stand();
  const sight = new FieldSight(sim);
  sight.refresh();
  const wardens = sight.units.find((unit) => unit.id === 'player7')!;
  expect(wardens).toBe(sim.year.units.find((unit) => unit.id === 'player7'));
  expect(sim.order({ type: 'field', ids: [wardens.id], stance: 'back' })).toBeNull();
  expect(wardens.repeat).toBe(true);
  sim.skip(4);
  sight.refresh();
  expect(wardens.hp).toBeLessThanOrEqual(0);
  expect(sight.known.has(wardens.id)).toBe(false);
  expect(sight.intel.heroes?.litters.some((item) => item.name === 'Tove')).toBe(true);
});
