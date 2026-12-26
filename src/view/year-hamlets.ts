import * as Three from 'three';
import type { Village } from '../sim/holdings';
import { cottage } from './settlements';
import { COLORS, material, piece } from './world';
import { height } from './year-camera';

// Villages as small places in the valley, built from the same cottages as the court towns.
const box = new Three.BoxGeometry(1, 1, 1),
  log = new Three.CylinderGeometry(1, 1, 1, 8),
  stack = new Three.ConeGeometry(1, 1, 7);
const wheat = material(0xd6ad4c, 0.95, 0),
  soil = material(0x6f4d27, 1, 0),
  bark = material(0x6a4127, 0.9, 0),
  cut = material(0xe2b878, 0.9, 0),
  rock = material(0x98a1a3, 0.85, 0.05),
  pale = material(0xc9ccc4, 0.8, 0.05),
  ash = material(0x2b2523, 1, 0),
  char = material(0x161211, 1, 0);

export type Hamlet = {
  id: string;
  group: Three.Group;
  team: Three.MeshStandardMaterial;
  homes: Three.Group;
  extra: Three.Group;
  work: Three.Group;
  ruin: Three.Group;
  state: string;
};

function worksite(work: Three.Group, kind: Village['kind']) {
  if (kind === 'farm') {
    for (const z of [-1.2, 0, 1.2]) {
      piece(work, box, soil, 0, 0.05, z, 3.2, 0.1, 0.95);
      for (const x of [-1.1, -0.35, 0.4, 1.15]) piece(work, box, wheat, x, 0.22, z, 0.55, 0.3, 0.7);
    }
    piece(work, stack, wheat, 2.2, 0.55, -0.6, 0.55, 1.1, 0.55);
  } else if (kind === 'wood') {
    for (let row = 0; row < 3; row++)
      for (let index = 0; index < 3 - row; index++) {
        const z = (index - (2 - row) / 2) * 0.48;
        piece(work, log, bark, 0, 0.24 + row * 0.42, z, 0.22, 2.2, 0.22).rotation.z = Math.PI / 2;
        piece(work, log, cut, 1.11, 0.24 + row * 0.42, z, 0.18, 0.03, 0.18).rotation.z =
          Math.PI / 2;
      }
    for (const [x, z] of [
      [-0.8, 1.4],
      [0.7, 1.7],
      [1.9, 0.9],
    ])
      piece(work, log, cut, x, 0.15, z, 0.26, 0.3, 0.26);
  } else {
    for (let step = 0; step < 3; step++)
      piece(
        work,
        box,
        rock,
        -0.4 + step * 0.35,
        0.3 + step * 0.35,
        -0.6 - step * 0.2,
        2.6 - step * 0.7,
        0.6 + step * 0.7,
        1.2,
      );
    for (let index = 0; index < 5; index++)
      piece(
        work,
        box,
        pale,
        -0.9 + (index % 3) * 0.75,
        0.22 + Math.floor(index / 3) * 0.42,
        1.1,
        0.62,
        0.4,
        0.5,
      );
  }
}

export function buildHamlet(site: Village, index: number): Hamlet {
  const group = new Three.Group();
  group.position.set(site.x, height(site.x, site.z), site.z);
  group.rotation.y = (index % 4) * 0.4 - 0.6;
  group.scale.setScalar(1.45);
  const homes = new Three.Group(),
    extra = new Three.Group(),
    work = new Three.Group(),
    ruin = new Three.Group();
  cottage(homes, -1.2, -0.5, 0.35, 0.62, index % 3);
  cottage(homes, 0.9, -1.2, -0.4, 0.54, (index + 1) % 3);
  cottage(extra, -0.4, 1.3, 1.25, 0.5, (index + 2) % 3);
  work.position.set(2.9, 0, 0.7);
  worksite(work, site.kind);
  const team = material(COLORS[site.owner], 0.5, 0.2);
  piece(group, box, bark, -2.6, 1.5, -1.5, 0.09, 3, 0.09);
  const flag = piece(group, box, team, -2.2, 2.7, -1.5, 0.75, 0.48, 0.05);
  flag.castShadow = false;
  for (const [x, z, turn] of [
    [-1.2, -0.5, 0.35],
    [0.9, -1.2, -0.4],
    [-0.4, 1.3, 1.25],
  ]) {
    piece(ruin, box, ash, x, 0.04, z, 1.9, 0.08, 1.5).rotation.y = turn;
    for (const dx of [-0.6, 0.6]) piece(ruin, box, char, x + dx, 0.45, z, 0.14, 0.9, 0.14);
  }
  group.add(homes, extra, work, ruin);
  return { id: site.id, group, team, homes, extra, work, ruin, state: '' };
}

/** Matches the hamlet to its village; returns true when what it shows changed. */
export function tendHamlet(hamlet: Hamlet, site: Village, tick: number) {
  const burned = tick < site.burnedUntil;
  const state = `${site.owner}:${site.level}:${burned}`;
  if (state === hamlet.state) return false;
  hamlet.state = state;
  hamlet.team.color.setHex(COLORS[site.owner]);
  hamlet.homes.visible = hamlet.work.visible = !burned;
  hamlet.extra.visible = !burned && site.level === 2;
  hamlet.ruin.visible = burned;
  return true;
}
