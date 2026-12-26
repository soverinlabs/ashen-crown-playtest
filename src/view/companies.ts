import * as T from 'three';
import type { Troop } from '../sim/troops';
export type { Troop } from '../sim/troops';

const bronze = 0xb67838,
  iron = 0x434e5a,
  ivory = 0xe7d9b1,
  clay = 0x944222,
  jade = 0x37857a,
  wood = 0x7a4f2a,
  straw = 0xd8b45c;
const cube = new T.BoxGeometry(),
  orb = new T.IcosahedronGeometry(1, 1),
  jewel = new T.OctahedronGeometry(1),
  barrel = new T.CylinderGeometry(0.8, 1, 1, 10);
const materials = new Map<number, T.MeshStandardMaterial>();
function part(
  parent: T.Object3D,
  geo: T.BufferGeometry,
  tone: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  if (!materials.has(tone))
    materials.set(
      tone,
      new T.MeshStandardMaterial({
        color: tone,
        roughness: 0.68,
        metalness: tone === bronze || tone === iron ? 0.38 : 0.06,
        flatShading: true,
      }),
    );
  const m = new T.Mesh(geo, materials.get(tone));
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  parent.add(m);
  return m;
}
function joint(parent: T.Object3D, x: number, y: number, z: number) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function walker(torso: T.Object3D, limbs: T.Group[], boots: number, hip: number) {
  for (const side of [-1, 1]) {
    const leg = joint(torso, side * 0.22, hip, 0);
    limbs.push(leg);
    part(leg, cube, boots === clay ? wood : iron, 0, -0.27, 0, 0.26, 0.54, 0.28);
    part(leg, orb, boots, 0, -0.6, 0.08, 0.22, 0.16, 0.28);
  }
}
export function company(kind: Troop, color: number) {
  const root = new T.Group(),
    torso = joint(root, 0, 0, 0),
    limbs: T.Group[] = [],
    arms: T.Group[] = [];
  if (kind === 'moth') {
    part(torso, orb, iron, 0, 0.05, 0, 0.33, 0.28, 0.85);
    part(torso, orb, bronze, 0, 0.12, 0.62, 0.3, 0.28, 0.33);
    part(torso, jewel, 0xffcf5a, 0, 0.01, -0.64, 0.3, 0.31, 0.47);
    for (const side of [-1, 1]) {
      const wing = joint(torso, side * 0.18, 0.15, 0);
      arms.push(wing);
      part(wing, jewel, color, side * 0.77, 0, 0.17, 0.92, 0.09, 0.63).rotation.y = side * 0.35;
      part(wing, jewel, ivory, side * 0.55, 0, -0.48, 0.6, 0.065, 0.47);
      part(wing, orb, bronze, side * 0.93, 0.06, 0.23, 0.19, 0.05, 0.18);
      part(torso, cube, ivory, side * 0.18, 0.38, 0.86, 0.05, 0.05, 0.46).rotation.y = side * 0.4;
    }
  } else if (kind === 'kiln') {
    part(torso, cube, bronze, 0, 0.6, 0, 1.18, 0.2, 1.55);
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        const wheel = joint(torso, side * 0.65, 0.4, end * 0.53);
        limbs.push(wheel);
        part(wheel, barrel, iron, 0, 0, 0, 0.38, 0.19, 0.38).rotation.z = Math.PI / 2;
        part(wheel, cube, bronze, side * 0.1, 0, 0, 0.08, 0.59, 0.1);
      }
    const tube = joint(torso, 0, 0.88, 0);
    arms.push(tube);
    part(tube, barrel, clay, 0, 0.25, 0.18, 0.54, 1.08, 0.54).rotation.x = 0.7;
    part(tube, barrel, bronze, 0, 0.59, 0.47, 0.54, 0.22, 0.54).rotation.x = 0.7;
    part(tube, orb, 0xff8e30, 0, 0.73, 0.59, 0.34, 0.16, 0.34);
    part(torso, cube, color, 0, 0.85, -0.55, 0.74, 0.41, 0.38);
  } else if (kind === 'levy') {
    part(torso, orb, color, 0, 1.15, 0, 0.5, 0.6, 0.36);
    part(torso, cube, wood, 0, 0.92, 0, 0.78, 0.12, 0.5);
    part(torso, orb, ivory, 0, 1.78, 0.02, 0.34, 0.33, 0.32);
    part(torso, jewel, straw, 0, 2.06, 0.02, 0.62, 0.13, 0.62);
    part(torso, jewel, straw, 0, 2.17, 0.02, 0.26, 0.2, 0.26);
    walker(torso, limbs, clay, 0.85);
    for (const side of [-1, 1]) {
      const arm = joint(torso, side * 0.5, 1.5, 0);
      arms.push(arm);
      part(arm, orb, color, 0, 0, 0, 0.26, 0.26, 0.3);
      part(arm, cube, ivory, 0, -0.3, 0.04, 0.2, 0.4, 0.2);
      if (side === 1) {
        part(arm, cube, wood, 0, 0.35, 0.22, 0.07, 2.4, 0.07);
        part(arm, jewel, iron, 0, 1.64, 0.22, 0.1, 0.26, 0.1);
      }
    }
  } else if (kind === 'scout') {
    walker(torso, limbs, clay, 0.85);
    part(torso, barrel, jade, 0, 1.2, 0, 0.46, 0.94, 0.38);
    part(torso, jewel, color, 0, 1.94, -0.1, 0.52, 0.58, 0.54);
    part(torso, orb, iron, 0, 1.86, 0.27, 0.29, 0.27, 0.23);
    part(torso, barrel, color, 0, 1.18, -0.35, 0.55, 1.2, 0.23).rotation.x = 0.32;
    part(torso, barrel, bronze, 0.24, 1.94, 0.75, 0.13, 0.86, 0.13).rotation.x = Math.PI / 2;
    part(torso, orb, ivory, 0.24, 1.94, 1.18, 0.12, 0.12, 0.08);
    part(torso, cube, jade, 0.38, 1.64, 0.37, 0.24, 0.22, 0.86);
  } else if (kind === 'archer') {
    part(torso, barrel, color, 0, 1.12, -0.04, 0.52, 0.9, 0.4);
    part(torso, cube, wood, 0, 1.02, 0, 0.82, 0.12, 0.52);
    part(torso, orb, ivory, 0, 1.82, 0.05, 0.3, 0.31, 0.29);
    part(torso, jewel, color, 0, 1.98, -0.05, 0.42, 0.42, 0.42);
    part(torso, barrel, wood, 0.2, 1.45, -0.36, 0.15, 0.72, 0.15).rotation.z = -0.3;
    for (const dx of [0.27, 0.36]) part(torso, cube, ivory, dx, 1.9, -0.37, 0.04, 0.3, 0.04);
    walker(torso, limbs, iron, 0.85);
    for (const side of [-1, 1]) {
      const arm = joint(torso, side * 0.48, 1.55, 0);
      arms.push(arm);
      part(arm, orb, color, 0, 0, 0, 0.25, 0.25, 0.3);
      part(arm, cube, ivory, 0, -0.3, 0.04, 0.19, 0.4, 0.19);
      if (side === -1) {
        part(arm, cube, wood, 0, -0.55, 0.3, 0.07, 0.5, 0.07);
        part(arm, cube, wood, 0, -0.12, 0.18, 0.06, 0.5, 0.06).rotation.x = -0.5;
        part(arm, cube, wood, 0, -0.98, 0.18, 0.06, 0.5, 0.06).rotation.x = 0.5;
        part(arm, cube, ivory, 0, -0.55, 0.04, 0.02, 1.3, 0.02);
      }
    }
  } else if (kind === 'ram') {
    part(torso, cube, wood, 0, 0.55, 0, 1.1, 0.16, 1.9);
    for (const side of [-1, 1]) {
      part(torso, cube, color, side * 0.33, 1.27, 0, 0.74, 0.1, 1.95).rotation.z = -side * 0.75;
      for (const end of [-1, 1]) {
        part(torso, cube, wood, side * 0.5, 0.82, end * 0.85, 0.1, 0.5, 0.1);
        const wheel = joint(torso, side * 0.62, 0.38, end * 0.62);
        limbs.push(wheel);
        part(wheel, barrel, iron, 0, 0, 0, 0.36, 0.17, 0.36).rotation.z = Math.PI / 2;
        part(wheel, cube, wood, side * 0.09, 0, 0, 0.07, 0.56, 0.09);
      }
    }
    part(torso, cube, iron, 0, 1.53, 0, 0.12, 0.12, 2);
    for (const end of [-1, 1]) part(torso, cube, iron, 0, 1.18, end * 0.45, 0.03, 0.62, 0.03);
    const log = joint(torso, 0, 0.86, 0);
    arms.push(log);
    part(log, barrel, wood, 0, 0, 0.3, 0.22, 2.3, 0.22).rotation.x = Math.PI / 2;
    part(log, orb, iron, 0, 0, 1.48, 0.3, 0.3, 0.34);
    part(log, cube, iron, 0, 0, 1.1, 0.48, 0.48, 0.08);
  } else {
    const hero = kind === 'commander';
    part(torso, hero ? barrel : orb, hero ? iron : jade, 0, 1.26, 0, 0.59, 0.68, 0.39);
    part(torso, cube, bronze, 0, 1, 0, 0.9, 0.17, 0.59);
    part(torso, jewel, color, 0, 1.44, 0.36, 0.27, 0.36, 0.1);
    part(torso, hero ? orb : cube, ivory, 0, 1.96, 0.03, 0.4, 0.39, 0.37);
    part(torso, cube, iron, 0, 2.02, 0.25, 0.46, 0.16, 0.18);
    part(torso, cube, 0xffc763, 0, 2.02, 0.35, 0.33, 0.055, 0.06);
    for (const side of [-1, 1]) {
      const leg = joint(torso, side * 0.28, 0.91, 0);
      limbs.push(leg);
      part(leg, cube, iron, 0, -0.29, 0, 0.32, 0.58, 0.35);
      part(leg, orb, ivory, 0, -0.66, 0.09, 0.26, 0.19, 0.33);
      const arm = joint(torso, side * 0.59, 1.67, 0);
      arms.push(arm);
      part(arm, orb, hero ? bronze : ivory, 0, 0, 0, 0.34, 0.32, 0.38);
      part(arm, cube, iron, 0, -0.34, 0, 0.28, 0.47, 0.25);
      part(arm, jewel, hero ? color : jade, 0, -0.62, 0.09, 0.36, 0.38, 0.37);
    }
    if (hero) {
      part(torso, jewel, color, 0, 2.39, -0.03, 0.13, 0.31, 0.18);
      part(torso, barrel, color, 0, 1.05, -0.25, 0.61, 0.94, 0.24);
    }
  }
  return { root, torso, arms, limbs };
}
