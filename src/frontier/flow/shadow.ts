import { MathUtils, Vector3 } from 'three/webgpu';
import type { Seat } from '../../sim/year';
import type { FrontierContext } from '../types';
import { dies } from './dies';
import type { Intel } from './survey';

type Pin = { x: number; y: number };
const { clamp, lerp, smoothstep } = MathUtils;

function engraving(seat: Seat, broken: boolean) {
  const die = dies[seat.id];
  const plate = document.createElement('canvas');
  plate.width = broken ? 768 : 512;
  plate.height = 512;
  const brush = plate.getContext('2d')!;
  brush.translate(256, 256);
  brush.scale(3, 3);
  const dark = '#100f15';
  const bone = '#ffe6af';
  const silk = seat.oath === 'player' ? '#193f6a' : '#842127';
  const mantle = new Path2D('M-48 48Q-37 31 -19 25L7 29L39 46Q18 42 -2 68L-15 52L-30 58L-29 48Z');
  const face = new Path2D(die.face);
  const hair = new Path2D(die.hair);
  const crown = new Path2D(die.crown);
  brush.lineJoin = 'round';
  brush.strokeStyle = bone;
  brush.lineWidth = 1.55;
  for (const path of [mantle, face, hair, crown]) brush.stroke(path);
  brush.fillStyle = dark;
  brush.fill(mantle);
  brush.fill(face);
  brush.save();
  brush.clip(face);
  brush.lineWidth = 0.7;
  brush.strokeStyle = '#dfbb7d94';
  for (let strand = -25; strand <= 23; strand += 2.35) {
    brush.beginPath();
    brush.moveTo(strand, -28);
    brush.lineTo(strand - 22, 21);
    brush.stroke();
  }
  brush.restore();
  brush.fill(hair);
  brush.fill(crown);
  brush.fillStyle = silk;
  brush.fill(new Path2D('M-40 44L-24 31L15 42L-1 58L-18 44Z'));
  brush.save();
  brush.clip(crown);
  brush.fillRect(-48, -54, 84, 39);
  brush.strokeStyle = '#f2d8a58c';
  brush.lineWidth = 0.55;
  for (let strand = -60; strand < 38; strand += 2) {
    brush.beginPath();
    brush.moveTo(strand, -60);
    brush.lineTo(strand + 16, -12);
    brush.stroke();
  }
  brush.restore();
  brush.save();
  brush.clip(hair);
  brush.strokeStyle = '#f2d8a564';
  brush.lineWidth = 0.45;
  for (let strand = -52; strand < 35; strand += 2.4) {
    brush.beginPath();
    brush.moveTo(strand, -23);
    brush.quadraticCurveTo(strand - 13, 10, strand + 22, 48);
    brush.stroke();
  }
  brush.restore();
  brush.fillStyle = bone;
  brush.fill(
    new Path2D(
      'M4 -6Q13 -12 20 -8L14 -6ZM9 -4L17 -4L14 -1ZM-6 -20L-2 -30L2 -22L-2 -16ZM-23 10L-17 4L-12 10L-17 22Z',
    ),
  );
  brush.lineWidth = 0.95;
  brush.stroke(
    new Path2D(
      die.cuts +
        'M-32 -10Q-9 -27 16 -21M-29 -9Q-7 -24 16 -19M19 2L22 5H19M22 9L15 10M-38 41L-22 34L-3 49M-22 38L-1 54M5 46L14 43',
    ),
  );
  brush.fillStyle = dark;
  brush.beginPath();
  brush.arc(-17, 11, 2.7, 0, 2 * Math.PI);
  brush.fill();
  if (broken) {
    brush.setTransform(1.7, 0, 0, 1.7, 640, 128);
    const relief = new Path2D();
    for (const shape of [face, hair, crown, mantle]) relief.addPath(shape);
    brush.strokeStyle = '#fff2c9';
    brush.fillStyle = '#171921';
    brush.lineWidth = 1.4;
    for (const shape of [mantle, face, hair, crown]) {
      brush.stroke(shape);
      brush.fill(shape);
    }
    brush.save();
    brush.clip(relief);
    brush.beginPath();
    for (let row = -110; row < 115; row += 2.8) {
      brush.moveTo(-54, row - 26);
      brush.lineTo(54, row + 26);
    }
    brush.lineWidth = 1.5;
    brush.stroke();
    brush.restore();
    brush.strokeStyle = dark;
    brush.lineWidth = 2.2;
    brush.stroke(
      new Path2D(
        die.cuts + 'M-30 -8Q-10 -26 18 -19M4 -6L20 -9L12 -3M14 11L23 9M-19 5L-12 13L-16 22',
      ),
    );
  }
  return plate;
}

export function shadow(ctx: FrontierContext, pen: CanvasRenderingContext2D) {
  const light = ctx.scene.children.find((child) => child.type === 'DirectionalLight');
  const sun = new Vector3();
  let cast: { seat: Seat; start: number; portrait: HTMLCanvasElement; broken: boolean } | undefined;
  function witness(last: Intel, info: Intel) {
    if (!ctx.time || info.tick !== last.tick + 1) return;
    const seat = info.seats.find((site) => {
      const before = last.seats.find((item) => item.id === site.id);
      return (
        before &&
        site.guard === 'neutral' &&
        site.oath !== 'neutral' &&
        site.oath === site.willing &&
        before.willing !== site.willing &&
        before.oath !== site.oath
      );
    });
    if (!seat) return;
    const previous = last.seats.find((site) => site.id === seat.id)!;
    const broken =
      previous.guard === 'neutral' &&
      previous.oath !== 'neutral' &&
      previous.willing === previous.oath &&
      previous.ruler === seat.ruler;
    cast = { seat, start: ctx.time, portrait: engraving(seat, broken), broken };
    return { seat, broken };
  }
  function draw(origin: Pin, end: Pin) {
    if (!cast) return;
    const age = ctx.time - cast.start;
    if (age > 4.7) {
      cast = undefined;
      return;
    }
    const rise = smoothstep(age, 0, 1.35);
    const fold = clamp((age - 2.45) / 2.2, 0, 1);
    const width = innerWidth,
      height = innerHeight;
    sun
      .copy(light?.position ?? sun.set(1, 0.21, -0.23))
      .transformDirection(ctx.camera.matrixWorldInverse);
    const distance = height / (2 * Math.tan((ctx.camera.fov * Math.PI) / 360));
    const east = width / 2 + (distance * sun.x) / Math.max(0.25, -sun.z);
    const up = height / 2 - (distance * sun.y) / Math.max(0.25, -sun.z);
    const fromX = clamp(origin.x, 88, width - 88),
      fromY = clamp(origin.y, 150, height - 75);
    const { portrait, broken, seat } = cast;
    const radius = distance * 0.092;
    const sky =
      sun.z < -0.1 ? smoothstep(Math.min(east, width - east, up * 1.7, height - up), 0, radius) : 0;
    const direction = seat.oath === 'player' ? -1 : 1;
    const edge = fromX < width / 2 ? 1 : -1;
    const local = fromX + edge * 224;
    const size = Math.min(1, height / 900, width / 1100) * lerp(0.59, 0.86, sky);
    const across = clamp(
      lerp(local, east + (broken ? direction * (radius + 88) : 0), sky),
      100,
      width - 100,
    );
    const top = clamp(lerp(fromY - 132, up + (broken ? 66 : radius + 91), sky), 112, height - 123);
    const bend = across > fromX ? 1 : -1;
    const headX = lerp(fromX + bend * 170, across, rise);
    const headY = lerp(fromY - 16, top, rise);
    const side = cast.seat.oath === 'player' ? '#123865' : '#7d1721';
    pen.save();
    if (broken) {
      pen.save();
      pen.globalAlpha = smoothstep(age, 0, 0.6) * (1 - smoothstep(fold, 0.12, 0.92));
      const hollow = lerp(43, radius, sky);
      pen.translate(lerp(across - direction * 96, east, sky), lerp(top, up, sky));
      pen.scale(-direction, 1);
      pen.beginPath();
      pen.arc(0, 0, hollow, 0, Math.PI * 2);
      if (sky < 1) {
        pen.fillStyle = `rgba(13,16,24,${1 - sky})`;
        pen.fill();
      }
      pen.clip();
      pen.drawImage(
        portrait,
        512,
        0,
        256,
        256,
        -hollow * 1.15,
        -hollow * 1.15,
        hollow * 2.3,
        hollow * 2.3,
      );
      pen.restore();
    }
    const opacity = smoothstep(age, 0, 0.48);
    pen.globalAlpha = opacity * (1 - smoothstep(fold, 0, 0.64));
    pen.lineCap = 'round';
    for (let strand = -12; strand <= 12; strand++) {
      const sway = Math.sin(strand * 3 + age * 3) * 12;
      pen.beginPath();
      pen.moveTo(fromX + bend * 16, fromY + strand * 0.22);
      pen.bezierCurveTo(
        fromX + bend * (334 + sway),
        fromY + 15,
        headX + strand * 5 * size,
        headY + (146 + sway) * size,
        headX + strand * 3.8 * size,
        headY + 49 * size,
      );
      pen.lineWidth = (Math.abs(strand) < 9 ? 5 : 1.15) * size;
      pen.strokeStyle = Math.abs(strand) === 12 ? '#fad194b0' : strand % 5 ? '#110f189b' : side;
      pen.stroke();
    }
    pen.save();
    pen.translate(headX, headY);
    pen.scale(size, size);
    pen.strokeStyle = '#ffe9bbaa';
    pen.lineWidth = 1;
    for (let ray = 0; ray < 74; ray++) {
      pen.rotate((Math.PI * 2) / 74);
      if (ray > 28 && ray < 46) continue;
      pen.beginPath();
      pen.moveTo(0, -86);
      pen.lineTo(0, -91 - (ray % 4 === 0 ? 20 : 5) * Math.sin(ray + age) ** 2);
      pen.stroke();
    }
    pen.restore();
    const facing = broken ? direction : 1;
    const angle = facing * lerp(0.28, -0.11, rise);
    const rows = fold ? 48 : 1;
    for (let row = 0; row < rows; row++) {
      const fraction = (row + 0.5) / rows;
      const release = smoothstep(fold, (1 - fraction) * 0.54, (1 - fraction) * 0.54 + 0.46);
      if (release >= 1) continue;
      const reach = 1 - release;
      const along = 3 * reach * release;
      const curl = Math.sin(row * 0.52 + age * 3) * 15;
      const eastward =
        lerp(headX, end.x, release ** 3) +
        along * (reach * (curl + bend * 48) + release * (end.x + bend * 386 - headX));
      const down =
        lerp(headY, end.y, release ** 3) +
        along * (reach * (110 + curl) + release * (end.y + 20 - headY));
      pen.save();
      pen.globalAlpha = opacity * (1 - smoothstep(release, 0.8, 1));
      pen.translate(eastward, down);
      pen.rotate(angle * reach + bend * release * reach * 2.6);
      pen.scale(facing * size * (1 - 0.91 * release), size * reach);
      const first = Math.floor((row * 512) / rows);
      const depth = Math.floor(((row + 1) * 512) / rows) - first;
      pen.drawImage(
        portrait,
        0,
        first,
        512,
        depth,
        -140,
        (first * 280) / 512 - 140,
        280,
        (depth * 280) / 512 + 0.38,
      );
      pen.restore();
    }
    pen.restore();
  }
  return { witness, draw, active: () => cast?.seat };
}
