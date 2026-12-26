import * as Three from 'three';
import type { Senses } from '../brain';
import { buildings, type Building } from '../sim/keep';
import { keeps } from '../sim/year';
import { COLORS, material, piece } from './world';
import { groundDelta, height } from './year-camera';

// The keep's buildings as models in the valley, beside each keep. What each side can see of the
// other's follows the same rules as the field: your own always, hers only once scouted.

const box = new Three.BoxGeometry(1, 1, 1),
  round = new Three.CylinderGeometry(1, 1, 1, 12),
  taper = new Three.CylinderGeometry(0.62, 1, 1, 10),
  cone = new Three.ConeGeometry(1, 1, 10),
  ring = new Three.CylinderGeometry(1, 1, 0.08, 18);
const brick = material(0xad5b39, 0.9, 0),
  soot = material(0x2a1a18, 1, 0),
  ember = new Three.MeshStandardMaterial({
    color: 0xff8a2a,
    emissive: 0xff6a1a,
    emissiveIntensity: 1.6,
  }),
  timber = material(0x6b4428, 0.9, 0),
  plank = material(0xb88a57, 0.85, 0),
  plaster = material(0xe6cea2, 0.9, 0),
  slate = material(0x60598e, 0.8, 0.05),
  straw = material(0xe3b85a, 0.95, 0),
  grain = material(0xcf913a, 0.9, 0),
  wall = material(0x8f8276, 0.85, 0.05),
  cap = material(0xb5a798, 0.85, 0.05),
  cream = material(0xf3dca0, 0.9, 0),
  crimson = material(0xb13e29, 0.85, 0),
  apple = material(0x8bae57, 0.9, 0),
  orange = material(0xf0a23c, 0.9, 0),
  target = material(0xe6c792, 0.9, 0),
  bull = material(0xab4128, 0.9, 0),
  iron = material(0x4d4f52, 0.5, 0.6),
  pole = material(0xcf9861, 0.9, 0);

// Same layout as the field's drawings, in screen pixels around the player's keep, turned into ground
// units. The valley is point-symmetric, so Veyra's keep uses the mirror image (walls excepted).
const places: Record<Building, [number, number]> = {
  fletcher: [-70, 130],
  siegeYard: [210, 35],
  kilnYard: [-150, 20],
  mothLoft: [100, -40],
  granary: [-125, 80],
  market: [115, 50],
  walls: [0, 36],
};

function model(id: Building, team: Three.Material) {
  const group = new Three.Group();
  if (id === 'kilnYard') {
    for (const [x, z] of [
      [-0.8, 0],
      [0.8, 0.3],
    ]) {
      piece(group, taper, brick, x, 0.9, z, 0.7, 1.8, 0.7);
      piece(group, round, soot, x, 1.82, z, 0.42, 0.06, 0.42);
      piece(group, box, soot, x, 0.35, z + 0.62, 0.42, 0.5, 0.12);
      piece(group, box, ember, x, 0.33, z + 0.66, 0.3, 0.34, 0.06).castShadow = false;
    }
    piece(group, box, plank, 0, 0.18, -0.9, 1.6, 0.36, 0.5);
  } else if (id === 'mothLoft') {
    for (const [x, z] of [
      [-0.6, -0.5],
      [0.6, -0.5],
      [-0.6, 0.5],
      [0.6, 0.5],
    ])
      piece(group, box, timber, x, 0.45, z, 0.13, 0.9, 0.13);
    piece(group, box, plaster, 0, 1.4, 0, 1.35, 1.1, 1.15);
    for (const y of [0.9, 1.92]) piece(group, box, timber, 0, y, 0, 1.42, 0.08, 1.22);
    piece(group, cone, slate, 0, 2.38, 0, 1.02, 0.85, 1.02).rotation.y = Math.PI / 10;
    for (const x of [-0.32, 0.32]) piece(group, box, soot, x, 1.45, 0.58, 0.22, 0.32, 0.02);
    piece(group, box, team, 0, 1.12, 0.59, 1.35, 0.08, 0.02);
    piece(group, box, plank, 0.85, 0.5, 0.75, 0.12, 1.05, 0.45).rotation.x = -0.5;
  } else if (id === 'granary') {
    for (const x of [-0.75, 0.75]) {
      piece(group, round, grain, x, 0.8, 0, 0.62, 1.6, 0.62);
      for (const y of [0.45, 1.15]) piece(group, round, timber, x, y, 0, 0.64, 0.07, 0.64);
      piece(group, cone, straw, x, 1.95, 0, 0.8, 0.75, 0.8);
    }
    for (let index = 0; index < 3; index++)
      piece(group, round, plank, -0.6 + index * 0.6, 0.18, 0.95, 0.2, 0.36, 0.2).rotation.x =
        Math.PI / 2;
  } else if (id === 'market') {
    for (let index = -2; index <= 2; index++) {
      const x = index * 0.62;
      for (const z of [-0.35, 0.35]) piece(group, box, timber, x, 0.5, z, 0.07, 1, 0.07);
      piece(group, box, index % 2 ? crimson : cream, x, 1.05, 0.05, 0.6, 0.06, 0.95).rotation.x =
        0.28;
      piece(group, box, plank, x, 0.42, 0.2, 0.55, 0.08, 0.4);
      piece(group, box, [apple, orange, grain][(index + 2) % 3], x, 0.52, 0.2, 0.4, 0.12, 0.25);
    }
    piece(group, box, team, -1.55, 1.3, 0, 0.05, 0.4, 0.6);
  } else if (id === 'walls') {
    const keep = new Three.Vector3();
    const segments = 9;
    for (let index = 0; index < segments; index++) {
      if (index === Math.floor(segments / 2)) continue;
      const angle = Math.PI * 0.12 + (index / (segments - 1)) * Math.PI * 0.76;
      const x = Math.cos(angle) * 4.4,
        z = Math.sin(angle) * 3.2 - 2.4;
      const section = piece(group, box, wall, x, 0.65, z, 1.55, 1.3, 0.45);
      section.lookAt(keep.set(0, 0.65, -2.4));
      for (const shift of [-0.5, 0, 0.5]) {
        const merlon = piece(group, box, cap, 0, 0, 0, 0.3, 0.3, 0.5);
        merlon.position
          .copy(section.position)
          .add(new Three.Vector3(shift, 0.8, 0).applyQuaternion(section.quaternion));
        merlon.quaternion.copy(section.quaternion);
      }
    }
    const gateAngle = Math.PI / 2;
    const gx = Math.cos(gateAngle) * 4.4,
      gz = Math.sin(gateAngle) * 3.2 - 2.4;
    for (const dx of [-0.75, 0.75]) {
      piece(group, round, wall, gx + dx, 1, gz, 0.42, 2, 0.42);
      piece(group, cone, team, gx + dx, 2.3, gz, 0.5, 0.6, 0.5);
    }
    piece(group, box, timber, gx, 0.55, gz, 0.95, 1.1, 0.12);
  } else if (id === 'fletcher') {
    for (const [x, z, lean] of [
      [-0.35, 0.2, 0.25],
      [0.35, 0.2, -0.25],
      [0, -0.25, 0],
    ]) {
      const leg = piece(group, round, timber, x, 0.7, z, 0.05, 1.4, 0.05);
      leg.rotation.z = lean;
      if (!lean) leg.rotation.x = 0.3;
    }
    const face = new Three.Group();
    face.position.set(0, 1.15, 0.3);
    face.rotation.x = Math.PI / 2 - 0.25;
    for (const [radius, paint] of [
      [0.62, target],
      [0.42, bull],
      [0.2, target],
    ] as const)
      piece(face, ring, paint, 0, (0.62 - radius) * 0.4, 0, radius, 1, radius);
    group.add(face);
    piece(group, box, plaster, 1.4, 0.5, -0.4, 1, 1, 0.9);
    piece(group, box, timber, 1.4, 1.1, -0.4, 1.15, 0.12, 1.05);
    for (let index = 0; index < 4; index++)
      piece(group, round, plank, 0.82, 0.55, -0.7 + index * 0.18, 0.02, 0.9, 0.02).rotation.z =
        0.15;
    piece(group, box, team, 1.4, 0.75, 0.06, 0.5, 0.25, 0.02);
  } else {
    for (const [x, z] of [
      [-1, -0.7],
      [1, -0.7],
      [-1, 0.7],
      [1, 0.7],
    ])
      piece(group, box, timber, x, 0.75, z, 0.14, 1.5, 0.14);
    for (const z of [-0.7, 0.7]) piece(group, box, timber, 0, 1.5, z, 2.2, 0.12, 0.12);
    const roof = piece(group, box, team, 0, 1.75, 0, 2.3, 0.08, 1.7);
    roof.rotation.x = 0.12;
    piece(group, round, plank, 0, 0.5, 0, 0.18, 2.2, 0.18).rotation.z = Math.PI / 2;
    piece(group, cone, iron, 1.2, 0.5, 0, 0.22, 0.3, 0.22).rotation.z = -Math.PI / 2;
    for (const x of [-0.7, 0.7])
      for (const z of [-0.45, 0.45])
        piece(group, round, timber, x, 0.22, z, 0.22, 0.08, 0.22).rotation.x = Math.PI / 2;
    for (let index = 0; index < 3; index++)
      piece(
        group,
        round,
        plank,
        -1.8,
        0.14 + index * 0.24,
        -0.3 + index * 0.1,
        0.12,
        1.2,
        0.12,
      ).rotation.x = Math.PI / 2;
  }
  return group;
}

function scaffold(wide: number) {
  const group = new Three.Group();
  for (const x of [-wide, wide])
    for (const z of [-0.8, 0.8]) piece(group, round, pole, x, 1.1, z, 0.05, 2.2, 0.05);
  for (const y of [0.8, 1.7])
    for (const z of [-0.8, 0.8]) piece(group, box, pole, 0, y, z, wide * 2, 0.06, 0.06);
  return group;
}

type Work = { id: Building; group: Three.Group; body: Three.Group; frame: Three.Group };
export type Works = { side: 'player' | 'enemy'; works: Work[]; state: string };

export function buildWorks(scene: Three.Scene, side: 'player' | 'enemy'): Works {
  const team = material(COLORS[side], 0.5, 0.2);
  const keep = keeps[side];
  const works = buildings.map(({ id }) => {
    const [left, top] = places[id];
    const flip = side === 'enemy' && id !== 'walls' ? -1 : 1;
    const offset = groundDelta(left * flip, top * flip);
    const x = keep.x + (id === 'walls' ? 0 : offset.x),
      z = keep.z + (id === 'walls' ? 0 : offset.z);
    const group = new Three.Group();
    group.position.set(x, height(x, z), z);
    if (id === 'walls') group.position.z += 2.4;
    else group.rotation.y = Math.atan2(offset.x, offset.z) * 0.25;
    group.scale.setScalar(id === 'walls' ? 1.15 : 1.35);
    const body = model(id, team);
    const frame = scaffold(id === 'walls' ? 4.4 : 1.2);
    if (id === 'walls') frame.position.z = 0.8;
    group.add(body, frame);
    group.visible = false;
    scene.add(group);
    return { id, group, body, frame };
  });
  return { side, works, state: '' };
}

/** Shows what is built or rising at one keep; returns true when what it shows changed. */
export function tendWorks(works: Works, info: Senses) {
  const keep = info.realm.keep;
  if (!keep) return false;
  const home = works.side === info.side;
  const work = home ? keep.work : info.rivalWork;
  const parts: string[] = [];
  for (const { id, group, body, frame } of works.works) {
    const built = home ? keep.built.includes(id) : !!keep.seen[id]?.complete;
    const rising = work?.id === id;
    const known = built || rising || (!home && !!keep.seen[id]);
    const seconds = buildings.find((design) => design.id === id)!.seconds;
    const progress = built
      ? 1
      : rising
        ? Math.max(0, Math.min(1, 1 - (work.finish - info.tick) / seconds))
        : 0;
    const step = Math.round(progress * 10) / 10;
    group.visible = known;
    frame.visible = known && !built;
    body.scale.y = built ? 1 : 0.12 + 0.88 * step;
    body.visible = known && (built || step > 0);
    parts.push(`${id}:${known ? 1 : 0}:${step}`);
  }
  const state = parts.join(',');
  if (state === works.state) return false;
  works.state = state;
  return true;
}
