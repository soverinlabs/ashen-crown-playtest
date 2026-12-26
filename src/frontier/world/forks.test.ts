import { expect, test } from 'vitest';
import { Mesh, MeshLambertNodeMaterial, Scene, Vector3 } from 'three/webgpu';
import type { Frame } from '../types';
import { crownLight, edges, flinch, joined, procession, reversal } from './flare';
import { deploy, resume } from '../flow/journal';
import { SimBridge } from '../sim';
import { play } from './forks';
import { works } from './craft';
import { ruins } from './ruins';
import { derelict, witness, witnessedClaim } from './witness';

function fair(path: string, tick: number) {
  const sim = new SimBridge();
  deploy(sim, 'Fair');
  play(sim, path, tick);
  return sim;
}

function sky() {
  const sim = new SimBridge();
  let draw: Frame;
  procession(
    {
      sim,
      scene: new Scene(),
      time: 0,
      frame(callback) {
        draw = callback;
        return () => {};
      },
    },
    witness({ sim }),
  );
  return {
    sim,
    view(time = 0) {
      draw(0, time);
      return edges.map((edge) => edge.value);
    },
  };
}

test('the sky reacts to two separate discoveries, never to elapsed wall time', () => {
  const { sim, view } = sky();
  deploy(sim, 'Fair');
  expect(view(180)).toEqual([0, 0, 0]);
  play(sim, 'crown', 86);
  expect(view()).toEqual([1, 1, 0]);
  sim.skip(6);
  expect(view()).toEqual([1, 1, 1]);
  expect(reversal.value).toBe(1);
  expect(joined.value).toBe(0);
  play(sim, 'crown', 970);
  view();
  expect(joined.value).toBeCloseTo(1 / 6);
  sim.skip(50);
  view();
  expect(joined.value).toBe(1);
});

test('a loaded crown is quiet and drops, but a pickup does not restore the rite', () => {
  const { sim, view } = sky();
  resume(sim, fair('drop', 970).year);
  expect(view()).toEqual([1, 1, 1]);
  expect(crownLight.value).toBeCloseTo(1 / 6);
  sim.skip(4);
  expect(view()).toEqual([0.36, 1, 1]);
  expect(flinch.value).toBeGreaterThan(0.8);
  expect(joined.value).toBe(0);
  sim.skip(15);
  expect(view()).toEqual([1, 1, 1]);
  expect(joined.value).toBe(0);
});

test('a journal jump establishes the owner without witnessing a new claim', () => {
  const sim = new SimBridge();
  const state = witness({ sim });
  resume(sim, fair('claim', 100).year);
  expect(state.continuous).toBe(false);
  expect(state.villages.find((site) => site.id === 'fenacre')?.owner).toBe('player');
  expect(witnessedClaim(state, state.villages[4])).toBe(false);
  sim.skip(1);
  expect(state.continuous).toBe(true);
  sim.skip(567);
  expect(derelict(state.villages[4])).toBe(true);
  expect(witnessedClaim(state, state.villages[4])).toBe(false);
});

test('only the nearby moth sees Veyra take the well', () => {
  for (const scout of [true, false]) {
    const sim = new SimBridge();
    const state = witness({ sim });
    if (scout)
      expect(
        sim.order({ type: 'field', ids: ['player1'], stance: 'hold', pos: { x: -15, z: -9 } }),
      ).toBeNull();
    sim.skip(155);
    expect(state.villages[4].owner).toBe('enemy');
    expect(witnessedClaim(state, state.villages[4])).toBe(scout);
  }
});

test('refusal leaves the apron empty and paid work is visible on the order tick', () => {
  const sim = new SimBridge();
  const state = witness({ sim });
  const scene = new Scene();
  works(
    { scene, terrain: { heightAt: () => 0 }, frame: () => () => {} },
    state,
    new MeshLambertNodeMaterial(),
  );
  const visible = () => scene.children.filter((mesh) => mesh.visible) as Mesh[];
  for (const mesh of scene.children as Mesh[])
    expect(mesh.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
  deploy(sim, 'Fair');
  expect(sim.order({ type: 'build', place: 'keep', work: 'fletcher' })).toBeTruthy();
  state.refresh();
  expect(state.info.realm.keep?.work).toBeNull();
  expect(visible()).toHaveLength(0);
  play(sim, 'fletcher', 60);
  state.refresh();
  expect(state.info.realm.keep?.work).toMatchObject({ id: 'fletcher', finish: 85 });
  expect(visible()).toHaveLength(1);
  const trestles = visible()[0].geometry.drawRange.count;
  sim.skip(24);
  expect(state.info.realm.keep?.built).toEqual([]);
  expect(visible()).toHaveLength(1);
  expect(visible()[0].geometry.drawRange.count).toBeGreaterThan(trestles);
  sim.skip(1);
  expect(state.info.realm.keep?.built).toEqual(['fletcher']);
  expect(visible()).toHaveLength(2);
  expect(fair('works', 766).senses().realm.keep?.built).toHaveLength(6);
  const trade = fair('trade', 345).senses();
  expect(trade.realm.keep?.built).toEqual(['walls']);
  expect(
    trade.villages
      ?.filter((site) => site.owner === 'player' && site.level === 2)
      .map((site) => site.kind),
  ).toEqual(['wood', 'quarry']);
});

test('ruin courses and axial timber trims have finite bounds on both banks', () => {
  const sim = new SimBridge();
  const scene = new Scene();
  ruins({ sim, scene, toWorld: ({ x, z }) => new Vector3(x * 5, 0, z * 5) }, witness({ sim }));
  const banks = scene.children.filter((piece) => piece.visible);
  expect(banks).toHaveLength(2);
  for (const bank of banks) {
    const { geometry } = bank as Mesh;
    expect(geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
    expect(geometry.attributes.normal.array.every(Number.isFinite)).toBe(true);
  }
});

test('the abandoned stair goes quiet after twelve steps, without disclosing the item', () => {
  const sim = fair('abandon', 80);
  const ruins = () => sim.senses().relics!;
  expect(ruins().sites[0].search?.progress).toBe(12);
  sim.skip(1);
  expect(ruins().sites[0].search).toBeUndefined();
  expect(ruins().items.every((item) => item.origin === undefined)).toBe(true);
});

test('the simultaneous discoveries are not a rite, and a drop ends it even after Continue', () => {
  const sim = fair('crown', 82);
  const found = () =>
    sim
      .senses()
      .relics!.items.filter((item) => item.holder)
      .map((item) => item.id);
  expect(found()).toEqual(['map', 'dawn', 'night']);
  sim.skip(6);
  expect(found()).toContain('dusk');
  play(sim, 'crown', 959);
  expect(sim.senses().relics?.crown).toBeUndefined();
  sim.skip(1);
  expect(sim.senses().relics?.crown).toEqual({ start: 960, side: 'player' });
  sim.skip(60);
  expect(sim.senses()).toMatchObject({ tick: 1020, winner: 'player', end: 'crown' });
  const branch = fair('drop', 970);
  const loaded = new SimBridge();
  resume(loaded, branch.year);
  for (const next of [branch, loaded]) {
    const dawn = () => next.senses().relics!.items.find((item) => item.id === 'dawn')!;
    next.skip(3);
    expect(dawn().drop?.z).toBeCloseTo(14.824);
    expect(next.senses().relics?.crown).toBeUndefined();
    next.skip(12);
    expect(dawn().pickup?.progress).toBe(6);
    next.skip(4);
    expect(dawn().holder?.side).toBe('enemy');
    expect(next.senses().relics?.crown).toBeUndefined();
  }
  expect(loaded.senses().relics).toEqual(branch.senses().relics);
});

test('a watching moth distinguishes a raid from the unexpected burn in fog', () => {
  const near = fair('raid', 179);
  expect(near.senses().villages![4]).toMatchObject({
    owner: 'player',
    raidSeconds: 8,
    raidLimit: 10,
  });
  expect(fair('return', 179).senses().villages![4].raidSeconds).toBe(0);
  near.skip(2);
  expect(derelict(near.senses().villages![4])).toBe(true);
});

test('the open frame outlasts the burn and only a claim reopens the gallery', () => {
  const sim = fair('return', 181);
  const village = () => sim.senses().villages!.find((site) => site.id === 'fenacre')!;
  expect(village()).toMatchObject({ level: 2, owner: 'neutral', burnedUntil: 241 });
  sim.skip(60);
  expect(derelict(village())).toBe(true);
  sim.skip(1);
  expect(village().taking).toBe('player');
  expect(derelict(village())).toBe(true);
  sim.skip(14);
  expect(village()).toMatchObject({ owner: 'player', level: 2 });
  expect(derelict(village())).toBe(false);
  expect(derelict(fair('away', 256).senses().villages![4])).toBe(true);
});

test('a flood outlasts the first deadline on either bridge, but a mend holds', () => {
  for (const path of ['burn', 'south']) {
    const sim = fair(path, 665);
    expect(sim.senses().bridge).toMatchObject({
      closes: 665,
      opens: 725,
      crossing: path === 'south' ? 14 : -14,
    });
    sim.skip(74);
    expect(sim.senses().bridge?.opens).toBeGreaterThan(739);
  }
  expect(fair('mend', 679).senses().bridge).toBeNull();
  expect(fair('reopen', 325).senses().bridge).toBeNull();
});

test('a five-second strain survives late escape but not early dispersal', () => {
  expect(fair('disperse', 1028).senses().land?.crack).toBeNull();
  const sim = fair('escape', 1025);
  expect(sim.senses().land?.crack).toMatchObject({ start: 1030, end: 1090 });
  sim.skip(6);
  expect(sim.senses().land?.crack).not.toBeNull();
  sim.skip(59);
  expect(sim.senses().land?.crack).toBeNull();
});
