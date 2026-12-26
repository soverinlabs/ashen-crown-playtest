import * as Three from 'three';
import type { Senses } from '../brain';
import { ruins, shards } from '../sim/relics';
import type { Pos } from '../sim/types';
import { glow, line, oval, px, py, shape, type Ink } from './year-land';

export function ruinAtlas(renderer: Three.WebGLRenderer) {
  const scene = new Three.Scene();
  const sun = new Three.DirectionalLight(0xffe0af, 2.8);
  sun.position.set(-8, 12, 6);
  scene.add(sun, new Three.HemisphereLight(0xfff5df, 0x536577, 1.8));
  const stone = 0xaf9e84,
    slate = 0x465867,
    moss = 0x6b805f,
    dark = 0x25232c,
    brass = 0xe3ac59;
  for (const kind of ruins.keys()) {
    const ruin = new Three.Group();
    ruin.position.x = (kind - 2) * 10;
    ruin.rotation.y = -0.38;
    scene.add(ruin);
    function part(
      geometry: Three.BufferGeometry,
      color: number,
      left: number,
      up: number,
      front: number,
    ) {
      const mesh = new Three.Mesh(
        geometry,
        new Three.MeshStandardMaterial({ color, flatShading: true }),
      );
      mesh.position.set(left, up, front);
      ruin.add(mesh);
      return mesh;
    }
    const block = (
      color: number,
      left: number,
      up: number,
      front: number,
      width: number,
      tall: number,
      depth: number,
    ) => part(new Three.BoxGeometry(width, tall, depth), color, left, up, front);
    const disc = (color: number, size: number, up: number) =>
      part(new Three.CylinderGeometry(size, size + 0.2, 0.32, 14), color, 0, up, 0);
    disc(0x404739, 3.65, 0);
    disc(kind === 1 ? 0x4095a0 : moss, 3.3, 0.14);
    if (kind === 0) {
      for (let row = 0; row < 7; row++) {
        for (let column = 0; column < 12; column++) {
          const angle = ((column + (row % 2) / 2) * Math.PI) / 6;
          if (row > 4 - 2.5 * Math.cos(angle) || (column === 1 && row < 3)) continue;
          block(
            (row + column) % 4 ? stone : slate,
            Math.sin(angle) * 1.8,
            0.6 + row * 0.66,
            Math.cos(angle) * 1.8,
            0.98,
            0.63,
            0.67,
          ).rotation.y = angle;
        }
      }
      block(dark, -0.7, 2.2, -0.4, 0.26, 5.4, 0.26).rotation.z = -0.42;
      block(0xa34933, 0.95, 4.1, -0.4, 1.4, 0.9, 0.15).rotation.z = -0.42;
    } else if (kind === 1) {
      block(stone, 0, 0.8, 0, 3.2, 2.2, 3.6);
      part(new Three.ConeGeometry(2.85, 2.4, 4), slate, 0, 3, 0).rotation.y = Math.PI / 4;
      block(stone, -0.8, 2.7, -0.5, 1.5, 3.2, 1.5);
      part(new Three.ConeGeometry(1.4, 2, 4), 0x366364, -0.8, 5.2, -0.5).rotation.y = Math.PI / 4;
      block(dark, 0, 0.94, 1.83, 0.93, 1.55, 0.1);
      for (const edge of [-1, 1]) block(brass, edge * 1.1, 1.21, 1.84, 0.32, 0.82, 0.1);
      for (let wave = 0; wave < 4; wave++)
        block(0xc0ebdd, wave - 1.6, 0.34, 2.1 + (wave % 2) * 0.6, 0.85, 0.06, 0.12);
    } else if (kind === 2) {
      for (let index = 0; index < 8; index++) {
        const angle = (index * Math.PI) / 4;
        const tall = 3.5 - Math.cos(angle) * 1.3;
        const pillar = block(
          index % 2 ? stone : slate,
          Math.sin(angle) * 2.6,
          tall / 2,
          Math.cos(angle) * 2.6,
          1.05,
          tall,
          0.74,
        );
        pillar.rotation.set(0.1, angle, 0.09);
      }
      part(new Three.OctahedronGeometry(0.84), 0x76e0db, 0, 2.1, 0);
    } else if (kind === 3) {
      for (let index = 0; index < 9; index++) {
        const angle = (index * Math.PI) / 8;
        const rock = part(
          new Three.DodecahedronGeometry(1.43),
          index % 2 ? slate : 0x82796a,
          Math.cos(angle) * 2.35,
          Math.sin(angle) * 3.2,
          0,
        );
        rock.rotation.z = angle;
        rock.scale.z = 1.5;
      }
      part(new Three.SphereGeometry(1.75, 10, 8), dark, 0, 0.65, 0.67).scale.set(1, 1.45, 0.55);
      for (const sign of [-1, 1])
        block(brass, 0, 1.4, 1.68, 0.16, 3.3, 0.15).rotation.z = sign * 0.76;
    } else {
      for (let index = 0; index < 7; index++) {
        const tall = index === 1 || index === 5 ? 5 : 1.3 + (index % 3);
        const left = (index - 3) * 0.8;
        const front = 1.1 - (index % 3);
        const tilt = Math.sin(index * 4) * 0.48;
        block(0x543724, left, tall / 2, front, 0.16, tall, 0.16).rotation.z = tilt;
        const tip = left - (Math.sin(tilt) * tall) / 2;
        part(new Three.ConeGeometry(0.29, 0.93, 5), stone, tip, tall, front).rotation.z = tilt;
        if (tall === 5) {
          const flag = index === 1 ? 0xa63728 : 0x246783;
          block(flag, tip + 0.8, 4, front, 1.8, 1.45, 0.14).rotation.z = tilt;
          block(brass, tip + 0.8, 4.1, front + 0.09, 0.5, 0.5, 0.1).rotation.z = 0.78;
        }
      }
      part(new Three.CylinderGeometry(1, 1, 0.25, 10), 0x894532, 0, 0.8, 2).rotation.x = 1;
    }
    for (let index = 0; index < 8; index++) {
      const angle = index * 2.4;
      part(
        new Three.DodecahedronGeometry(0.25 + (index % 3) * 0.12),
        index % 2 ? stone : slate,
        3.1 * Math.cos(angle),
        0.33,
        3.1 * Math.sin(angle),
      );
    }
  }
  const atlas = document.createElement('canvas');
  atlas.width = 192 * ruins.length;
  atlas.height = 192;
  const camera = new Three.OrthographicCamera(-25, 25, 5, -5, 1, 90);
  camera.position.set(0, 21, 28);
  camera.lookAt(0, 2, 0);
  renderer.setSize(atlas.width, atlas.height, false);
  renderer.render(scene, camera);
  atlas.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
  scene.traverse((object) => {
    if (object instanceof Three.Mesh) {
      object.geometry.dispose();
      object.material.dispose();
    }
  });
  return atlas;
}

function beam(ink: Ink, left: number, top: number, time: number) {
  const light = ink.createLinearGradient(left, top, left, top - 210);
  light.addColorStop(0, '#fbfff9');
  light.addColorStop(0.55, '#b6faffb0');
  light.addColorStop(1, '#bdfaff00');
  ink.fillStyle = light;
  ink.fillRect(left - 2, top - 210, 4, 210);
  ink.globalAlpha = 0.3;
  ink.fillRect(left - 10, top - 210, 20, 210);
  ink.globalAlpha = 1;
  glow(ink, left, top - 12, 52, '#bdfdffcb');
  for (let index = 0; index < 8; index++) {
    const rise = (time * 36 + index * 21) % 164;
    oval(ink, left + 9 * Math.sin(index + rise / 15), top - rise, 1.5, 3, '#fffef0');
  }
}

export function drawRuins(
  ink: Ink,
  atlas: HTMLCanvasElement,
  state: NonNullable<Senses['relics']>,
  upright: (pos: Pos) => Pos,
  time: number,
  board: boolean,
) {
  for (const site of state.sites) {
    const pos = upright(site);
    ink.save();
    ink.translate(px(pos), py(pos));
    if (board) ink.scale(1.2, 1.2);
    oval(ink, 0, 2, 45, 24, '#1117249c');
    if (!site.known) ink.globalAlpha = 0.52;
    ink.drawImage(atlas, site.kind * 192, 0, 192, 192, -60, -79, 120, 120);
    ink.globalAlpha = 1;
    if (!site.known || site.found) {
      oval(ink, 0, -25, 16, 16, '#102327e8');
      ink.strokeStyle = site.known ? '#92dec0' : '#d4ab72';
      ink.lineWidth = 2;
      ink.stroke();
      ink.fillStyle = '#ffdf9b';
      ink.font = 'bold 26px Georgia';
      ink.textAlign = 'center';
      ink.fillText(site.known ? '✓' : '?', 0, -16);
    }
    if (site.search) {
      line(ink, '#111924', 9, -32, 23, 32, 23);
      line(
        ink,
        site.search.side === 'player' ? '#82efda' : '#ff9768',
        5,
        -32,
        23,
        -32 + (64 * site.search.progress) / 20,
        23,
      );
    }
    ink.restore();
    for (const guard of site.guards) {
      const spot = upright(guard);
      ink.save();
      ink.translate(px(spot), py(spot) + 10);
      oval(ink, 0, 1, 14, 5, '#182433b0');
      line(ink, '#b19870', 3, 10, 0, 10, -32);
      shape(ink, '#c2d6cd', 6, -31, 10, -42, 14, -31);
      shape(ink, '#413754', -12, 0, -7, -18, 5, -18, 10, 0);
      oval(ink, -2, -20, 8, 9, '#718283');
      line(ink, '#ffc355', 3, -7, -20, 3, -20);
      shape(ink, '#bf995e', -11, -13, 4, -13, 3, -4, -4, 2, -11, -4);
      shape(ink, '#55384a', -9, -11, 2, -11, 1, -5, -4, -1, -9, -5);
      line(ink, '#211923', 5, -11, 6, 11, 6);
      line(ink, '#ffbb68', 3, -11, 6, -11 + (22 * guard.hp) / 38, 6);
      ink.restore();
    }
  }
  for (const item of state.items) {
    if (!item.drop) continue;
    const pos = upright(item.drop);
    const left = px(pos),
      top = py(pos);
    if (shards.includes(item.id)) beam(ink, left, top, time);
    glow(ink, left, top, 35, '#ffc950ef');
    shape(ink, '#fff2ac', left, top - 23, left + 10, top - 9, left, top + 5, left - 10, top - 9);
    if (item.pickup)
      line(ink, '#ffe392', 4, left - 20, top + 9, left - 20 + 4 * item.pickup.progress, top + 9);
  }
}

export function bearerLight(
  ink: Ink,
  info: Senses,
  unit: Senses['own'][number] | Senses['foes'][number],
  left: number,
  top: number,
  time: number,
) {
  const side = 'army' in unit ? 'player' : 'enemy';
  const army = 'army' in unit ? unit.army : unit.captain?.army;
  let pale = false;
  for (const item of info.relics!.items) {
    if (item.holder?.side !== side || item.holder.army !== army) continue;
    if (shards.includes(item.id)) pale = true;
    else {
      glow(ink, left, top - 10, 41 + 4 * Math.sin(time * 3), '#ffb843db');
      oval(ink, left, top, 23, 9, '#ffd78322');
      ink.lineWidth = 2;
      ink.strokeStyle = '#ffe796';
      ink.stroke();
    }
  }
  if (pale) beam(ink, left, top, time);
}
