import type { InstancedMesh } from 'three';
import type { Senses } from '../brain';
import { flooded, woodNames } from '../sim/land';
import { woods } from '../sim/year';
import { project, tiltedPlane } from './year-camera';
import { glow, line, oval, px, py, shape, TAU, type Ink } from './year-land';

export function canopy(crowns: InstancedMesh, snow: InstancedMesh, perWood: number) {
  const layers = [crowns, snow].map((mesh, index) => {
    const stride = perWood * (index ? 1 : 2) * 16;
    return { mesh, stride, original: mesh.instanceMatrix.array.slice(0, stride * woods.length) };
  });
  let previous = 0;
  return (land: Senses['land']) => {
    const mask =
      land?.fires.reduce((bits, fire, index) => (fire?.ash ? bits | (1 << index) : bits), 0) ?? 0;
    if (previous === mask) return false;
    for (const { mesh, stride, original } of layers) {
      const matrices = mesh.instanceMatrix;
      for (const index of woods.keys()) {
        const start = stride * index;
        if (mask & (1 << index)) {
          for (let tree = start; tree < start + stride; tree += 16)
            matrices.array[tree + 13] = -100;
        } else matrices.array.set(original.subarray(start, start + stride), start);
      }
      matrices.needsUpdate = true;
    }
    previous = mask;
    return true;
  };
}

function churn(ink: Ink, left: number, depth: number, charred: boolean) {
  ink.save();
  ink.translate(left, depth);
  if (charred) ink.scale(0.76, 0.66);
  const soil = ink.createRadialGradient(0, 0, 18, 0, 0, 81);
  soil.addColorStop(0, charred ? '#1b1717' : '#563a29');
  soil.addColorStop(1, '#39251700');
  oval(ink, 0, 0, 84, 72, soil);
  for (let index = 0; index < 75; index++) {
    const angle = index * 2.4,
      radius = Math.sqrt(index / 75);
    const across = Math.cos(angle) * radius * 72,
      along = Math.sin(angle) * radius * 62;
    oval(ink, across, along, 5 + (index % 9), 2 + (index % 4), charred ? '#100f10aa' : '#2c201b9e');
    line(
      ink,
      charred ? '#81716377' : '#c5915c8f',
      1.5,
      across - 6,
      along + 2,
      across + 4,
      along + 1,
    );
  }
  if (!charred) {
    for (let index = 0; index < 7; index++) {
      ink.save();
      ink.translate(48 * Math.sin(index * 5), 40 * Math.cos(index * 7));
      ink.rotate(index * 2.4);
      oval(ink, 2, 4, 6, 16, '#1c131982');
      line(ink, '#976035', 4, 0, 14, 0, -10);
      line(ink, '#d4aa65', 3, -7, -6, 7, -6);
      shape(ink, '#d6d5bf', -3, -5, 3, -5, 2, 6, -2, 10);
      if (index % 2) {
        oval(ink, 13, 11, 10, 9, '#ba9863');
        oval(ink, 13, 11, 8, 7, '#53352f');
        oval(ink, 13, 11, 3, 3, '#918779');
        line(ink, '#281e20', 2, 8, 2, 10, 10, 5, 14);
      }
      ink.restore();
    }
  }
  ink.restore();
}

function torrent(ink: Ink, time: number, broken?: number) {
  const silt = ink.createLinearGradient(-43, 0, 43, 0);
  for (const [offset, color] of [
    '#70432580',
    '#ce995f',
    '#755039',
    '#ae7842',
    '#70432580',
  ].entries())
    silt.addColorStop(offset / 4, color);
  ink.save();
  ink.beginPath();
  ink.rect(-46, -620, 92, 1240);
  for (const crossing of [-14, 14])
    if (crossing !== broken) ink.rect(-40, crossing * 12 - 19, 80, 38);
  ink.clip('evenodd');
  ink.fillStyle = silt;
  ink.fillRect(-43, -620, 86, 1240);
  for (let index = 0; index < 190; index++) {
    const depth = ((index * 67 + time * (44 + (index % 6))) % 1240) - 620;
    const left = Math.sin(5 * index + time * 0.25) * 29;
    line(ink, '#f4cd8a79', 2, left, depth, left + 3, depth + 9, left, depth + 22);
    const bank = (index % 2 ? -1 : 1) * (33 + 4 * Math.cos(depth * 0.12 + time));
    oval(ink, bank, depth, 2 + (index % 4), 6 + (index % 8), '#fce9bd97');
    oval(ink, bank * 0.85, depth - 4, 2, 3, '#fffce4bc');
  }
  ink.restore();
}

function fracture(ink: Ink, depth: number, remaining: number, time: number) {
  ink.save();
  ink.translate(0, depth);
  ink.beginPath();
  ink.rect(-35, -54, 70, 108);
  for (const bridge of [-168, 168]) ink.rect(-35, bridge - depth - 22, 70, 44);
  ink.clip('evenodd');
  if (remaining <= 0) {
    ink.fillStyle = '#071825';
    ink.fillRect(-30, -36, 60, 72);
    for (let index = 0; index < 28; index++) {
      const angle = (TAU * index) / 28;
      const left = 29 * Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** 0.45;
      const along = 36 * Math.sign(Math.sin(angle)) * Math.abs(Math.sin(angle)) ** 0.45;
      const drift = Math.sin(time * 2 + index) * 2;
      shape(ink, '#b2deea', left - 6, along, left + 3, along - 5, left + drift, along + 5);
      line(
        ink,
        '#5f97a692',
        1,
        left * 0.6,
        along * 0.6 + drift,
        left * 0.6 + 5,
        along * 0.6 + drift,
      );
    }
  } else {
    glow(ink, 0, 0, 50, '#3175a2eb');
    for (let index = 0; index < 13; index++) {
      const angle = index * 2.4;
      const path = [0, 0];
      for (let step = 1; step <= 8 - remaining; step++) {
        const turn = angle + Math.sin(step * 5 + index) * 0.18;
        path.push(Math.cos(turn) * step * 5, Math.sin(turn) * step * 7);
      }
      line(ink, '#193355', 4.8, ...path);
      line(ink, '#ffffff', 2.3, ...path);
    }
  }
  ink.restore();
}

function grove(
  ink: Ink,
  index: number,
  land: NonNullable<Senses['land']>,
  time: number,
  board: boolean,
) {
  const fire = land.fires[index]!;
  const wood = woods[index];
  const centre = project(wood, board);
  if (fire.ash) {
    if (board) {
      const cinders = ink.createRadialGradient(centre.x, centre.y, 12, centre.x, centre.y, 100);
      cinders.addColorStop(0, '#473d37');
      cinders.addColorStop(0.8, '#292829');
      cinders.addColorStop(1, '#28282a98');
      oval(ink, centre.x, centre.y - 14, 91, 94, cinders);
    }
    for (let tree = 0; tree < 48; tree++) {
      const angle = tree * 2.4,
        radius = 5.8 * Math.sqrt(tree / 48);
      const { x: left, y: depth } = project(
        { x: wood.x + radius * Math.cos(angle), z: wood.z + radius * Math.sin(angle) },
        board,
      );
      const top = depth - 9 - (tree % 11);
      oval(ink, left + 3, depth, 9, 4, '#100e10a8');
      shape(ink, '#171418', left - 6, depth, left - 3, top, left + 3, top - 3, left + 5, depth);
      line(ink, '#776050', 2, left - 3, top, left + 3, top - 3);
      line(ink, '#100e10', 2.8, left, depth - 3, left - 7, top + 1);
      const age = (time * 0.22 + tree * 0.31) % 1;
      oval(ink, left + age * 26, top - 33 * age, 1.7, 1, '#e7d9c4ad');
    }
    return;
  }
  const centreFire = project(fire, board);
  glow(ink, centreFire.x, centreFire.y - 14, 48, '#ff87289e');
  for (let index = 0; index < 58; index++) {
    const angle = index * 2.4;
    const pos = {
      x: fire.x + fire.radius * Math.cos(angle),
      z: fire.z + fire.radius * Math.sin(angle),
    };
    if (Math.hypot(pos.x - wood.x, pos.z - wood.z) > 6.05) continue;
    const { x: left, y: depth } = project(pos, board);
    const height = 29 + Math.sin(time * 7 + index) * 10 + (index % 13);
    const age = (time * 0.44 + index * 0.23) % 1;
    ink.globalAlpha = (1 - age) * 0.56;
    oval(ink, left + 31 * age, depth - 21 - 80 * age, 10 + age * 14, 15 + age * 18, '#322b30');
    ink.globalAlpha = 1;
    glow(ink, left, depth - 15, 22, '#ff4815de');
    shape(ink, '#ef4916', left - 8, depth, left + 5, depth - height, left + 8, depth);
    shape(ink, '#ffdc62', left - 5, depth, left, depth - height * 0.71, left + 5, depth);
    oval(ink, left + 22 * age, depth - 17 - age * 56, 1.6, 2.5, '#ffe69c');
  }
}

export function drawWild(ink: Ink, info: Senses, time: number, board: boolean) {
  const { land, tick } = info;
  if (!land) return;
  const forecast = info.world?.next;
  const strike = forecast?.kind === 'lightning' && tick >= forecast.announce ? forecast : null;
  ink.save();
  if (!board) ink.transform(...tiltedPlane);
  for (const site of land.fields) churn(ink, px(site), py(site), false);
  for (const site of info.villages!)
    if (site.burnedUntil > tick) churn(ink, px(site), py(site), true);
  if (flooded(land, tick))
    torrent(
      ink,
      time,
      info.bridge && info.bridge.closes <= tick ? info.bridge.crossing : undefined,
    );
  if (land.crack) fracture(ink, land.crack.z * 12, land.crack.start - tick, time);
  if (strike) {
    const wood = woods[strike.place];
    oval(ink, px(wood), py(wood), 84, 72, '#fca93224');
    ink.strokeStyle = '#ffda82';
    ink.lineWidth = 3 + Math.cos(time * 4);
    ink.stroke();
  }
  for (const [index, fire] of land.fires.entries()) {
    if (!fire) continue;
    const wood = woods[index];
    ink.save();
    oval(ink, px(wood), py(wood), 84, 72, fire.ash ? '#292526df' : '#5a2b1c3d');
    ink.clip();
    if (!fire.ash) oval(ink, px(fire), py(fire), 14 * fire.radius, 12 * fire.radius, '#842508af');
    ink.restore();
  }
  ink.restore();
  ink.save();
  ink.textAlign = 'center';
  ink.font = `bold ${board ? 25 : 16}px system-ui`;
  ink.lineWidth = 4;
  ink.lineJoin = 'round';
  const label = (text: string, left: number, top: number) => {
    ink.strokeStyle = '#16171d';
    ink.strokeText(text, left, top);
    ink.fillStyle = '#ffedbd';
    ink.fillText(text, left, top);
  };
  if (strike) {
    const spot = project(woods[strike.place], board);
    label(`Lightning in ${strike.start - tick}s`, spot.x, spot.y - 68);
  }
  if (!board)
    for (const field of land.fields) {
      const spot = project(field);
      label('Battlefield · −15%', spot.x, spot.y + 60);
    }
  for (const [index, fire] of land.fires.entries()) {
    if (!fire) continue;
    grove(ink, index, land, time, board);
    const spot = project(woods[index], board);
    if (strike?.place !== index)
      label(
        fire.ash ? 'Burned · faster march' : `${woodNames[index]} · Fire`,
        spot.x,
        spot.y - (board ? 82 : 65),
      );
  }
  if (land.crack) {
    const { start, end, z: depth } = land.crack;
    const spot = project({ x: 0, z: depth }, board);
    label(
      tick < start ? `Ice breaks in ${start - tick}s` : `Open water · ${end - tick}s`,
      spot.x,
      spot.y - 62,
    );
  }
  ink.restore();
}
