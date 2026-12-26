import type { Senses } from '../brain';
import { ashRules } from '../sim/ashen';
import type { Pos } from '../sim/types';
import { glow, line, oval, px, py, shape, TAU, type Ink } from './year-land';

type Tomb = NonNullable<Senses['ashen']>['barrows'][number];

function cinders(ink: Ink, time: number, width: number, height: number, count: number) {
  for (let index = 0; index < count; index++) {
    const age = (index * 0.618 + time * (0.23 + (index % 4) * 0.03)) % 1;
    const left = Math.sin(index * 7.3) * width + age * 19 + Math.sin(time + index) * 4;
    const top = 8 - age * height;
    const size = 1 + Math.sin(age * Math.PI) * 2;
    line(ink, index % 3 ? '#2c2a39ad' : '#d9e9f9bb', 1.6, left, top, left + size, top - size * 0.7);
  }
}

function caption(ink: Ink, top: number, text: string, color: string) {
  ink.textAlign = 'center';
  ink.font = 'bold 15px Georgia, serif';
  const half = Math.ceil(ink.measureText(text).width / 2) + 7;
  shape(
    ink,
    '#121521ed',
    -half - 4,
    top - 5,
    -half,
    top - 16,
    half,
    top - 16,
    half + 4,
    top - 5,
    half,
    top + 5,
    -half,
    top + 5,
  );
  ink.fillStyle = color;
  ink.fillText(text, 0, top);
}

function mound(ink: Ink, tomb: Tomb, tick: number, time: number) {
  const sealed = tomb.until > tick || tomb.seals === 3;
  const waking = Math.min(1, Math.max(0, (tick - 300) / 60));
  const light = sealed ? '#8bdfef' : '#ffc384';
  oval(ink, 3, 5, 57, 26, '#1213218c');
  const earth = ink.createLinearGradient(0, -38, 0, 19);
  earth.addColorStop(0, '#686357');
  earth.addColorStop(0.35, '#383842');
  earth.addColorStop(1, '#191922');
  oval(ink, 0, -6, 48, 26, earth);
  for (const sign of [-1, 1]) {
    ink.save();
    ink.scale(sign, 1);
    shape(ink, '#262333', 14, -12, 24, -30, 38, -16, 50, 2, 18, 13);
    for (let index = 0; index < 3; index++) {
      const left = 20 + index * 10,
        top = -38 + index * 11;
      shape(ink, '#171923', left - 4, 5, left - 3, top, left + 5, top - 3, left + 9, 4);
      shape(ink, '#666574', left - 4, 1, left - 3, top, left + 2, top + 1, left + 3, -5);
      line(ink, '#a09c92', 2, left - 3, top, left + 4, top - 2);
    }
    ink.restore();
  }
  shape(ink, '#10101b', -19, 12, -17, -24, -8, -34, 9, -34, 18, -24, 20, 12);
  shape(ink, '#494654', -13, 10, -12, -21, -6, -27, 8, -27, 12, -21, 13, 10);
  for (let index = 0; index < 5; index++) {
    const top = 3 - index * 6;
    ink.fillStyle = '#777380';
    for (const sign of [-1, 1]) ink.fillRect(sign * 16 - 3, top, 6, 5);
  }
  shape(ink, '#99968c', -19, -23, -10, -36, 10, -36, 19, -23, 12, -23, 7, -29, -7, -29, -12, -23);
  shape(ink, '#353441', -6, -37, 0, -43, 6, -37, 0, -27);
  ink.save();
  ink.globalAlpha = sealed ? 0.9 : 0.16 + waking * (0.72 + Math.sin(time * 4) * 0.12);
  glow(ink, 0, -10, 36, light + 'ad');
  if (sealed) {
    line(ink, light, 3, -10, -20, 10, 6);
    line(ink, light, 3, 10, -20, -10, 6);
  } else {
    line(ink, light, 2.6, 1, -29, -4, -19, 3, -15, -1, -8, 5, -3, 0, 11);
    line(ink, light, 1.6, 2, -14, 7, -16, 12, -10);
    line(ink, light, 1.6, -1, -8, -9, -7, -13, 0);
    glow(ink, 0, 9, 18, '#ffe8b4de');
    cinders(ink, time, 16, 60, 14);
  }
  ink.restore();
  for (let index = 0; index < 3; index++) {
    const left = (index - 1) * 11;
    shape(
      ink,
      index < tomb.seals ? '#93f3fa' : '#15151d',
      left,
      10,
      left + 4,
      15,
      left,
      20,
      left - 4,
      15,
    );
  }
  if (tomb.seconds) {
    ink.strokeStyle = '#9ef6ed';
    ink.lineWidth = 4;
    ink.beginPath();
    ink.ellipse(0, 0, 58, 29, 0, -TAU / 4, TAU * (tomb.seconds / ashRules.seal - 0.25));
    ink.stroke();
  }
  const text =
    tomb.seals === 3
      ? 'Closed'
      : sealed
        ? `Sealed · ${tomb.until - tick}s`
        : tomb.seconds
          ? `Sealing · ${tomb.seconds}/30s`
          : tick < 300
            ? 'Barrow'
            : tick < 360
              ? 'Stirring'
              : 'Awake';
  caption(ink, -108, text, light);
}

function wraith(ink: Ink, left: number, base: number, time: number, scale: number) {
  ink.save();
  ink.translate(left, base + 2.5 * Math.sin(time * 2 + left));
  ink.scale(scale, scale);
  const drift = Math.sin(time * 3 + left) * 5;
  oval(ink, 1, 0, 15, 5, '#160f25a6');
  cinders(ink, time + 2, 12, 40, 12);
  shape(
    ink,
    '#181524',
    -13,
    -27,
    -5,
    -34,
    6,
    -34,
    13,
    -26,
    8,
    -18,
    13 + drift,
    2,
    5,
    -6,
    3 + drift,
    5,
    -3,
    -5,
    -13 + drift,
    1,
    -8,
    -18,
  );
  shape(ink, '#454053', -14, -28, -3, -33, -7, -10, -11 + drift, 0, -10, -22);
  shape(ink, '#322c43', 1, -31, 12, -27, 7, -21, 8 + drift, -3);
  shape(ink, '#646074', -9, -32, -6, -43, 2, -49, 9, -39, 10, -31);
  oval(ink, 1, -36, 7, 8, '#0b0917');
  glow(ink, 1, -36, 14, '#bce7f985');
  for (const sign of [-1, 1]) {
    oval(ink, 1 + sign * 3, -36, 1.6, 2.3, '#f6ffff');
    line(ink, '#89859c', 1.5, sign * 11, -28, sign * 15, -18, sign * 17, -14);
  }
  ink.restore();
}

function storm(ink: Ink, upright: (place: Pos) => Pos, time: number) {
  for (const sign of [-1, 1]) {
    for (let layer = 0; layer < 4; layer++) {
      const points: number[] = [];
      for (let left = -80; left <= 80; left += 2) {
        const wave = Math.sin(left * 0.27 + time * 0.9 + layer) + Math.cos(left * 0.66 + time);
        const spot = upright({ x: left, z: sign * (ashRules.edge + wave * 0.55 + layer * 2) });
        points.push(px(spot), py(spot));
      }
      for (const left of [80, -80]) {
        const spot = upright({ x: left, z: sign * 56 });
        points.push(px(spot), py(spot));
      }
      shape(ink, layer % 2 ? '#34344337' : '#a4a3ad52', ...points);
    }
    for (let index = 0; index < 90; index++) {
      const spot = upright({
        x: ((index * 51.33 + time * (3 + (index % 5))) % 140) - 70,
        z: sign * (25 + ((index * 3.17) % 18) + Math.sin(time + index)),
      });
      oval(
        ink,
        px(spot),
        py(spot),
        7 + (index % 24),
        1 + (index % 3),
        index % 2 ? '#eceaf02c' : '#1619263a',
      );
    }
  }
}

export function drawAshen(ink: Ink, info: Senses, upright: (place: Pos) => Pos, time: number) {
  const ash = info.ashen!;
  if (!ash.ended && info.tick >= ashRules.winter) storm(ink, upright, time);
  const at = (pos: Pos) => {
    const spot = upright(pos);
    ink.save();
    ink.translate(px(spot), py(spot));
  };
  for (const tomb of ash.barrows) {
    at(tomb);
    mound(ink, tomb, info.tick, time);
    ink.restore();
  }
  for (const site of info.villages!) {
    const blight = ash.blight[site.id];
    if (!blight) continue;
    at(site);
    const fallen = blight.fallen;
    if (fallen) glow(ink, 0, -8, 65, '#c7dbfcba');
    oval(ink, 3, -4, 52, 32, fallen ? '#080814dc' : '#736f79b8');
    for (const left of [-21, 1, 20]) {
      const top = left === 1 ? -35 : -21;
      ink.fillStyle = fallen ? '#101021' : '#494958';
      ink.fillRect(left - 8, top, 16, 21);
      shape(ink, fallen ? '#090818' : '#2f313c', left - 12, top, left, top - 12, left + 12, top);
      ink.fillStyle = fallen ? '#e3f7ff' : '#aaaab7';
      ink.fillRect(left - 2, top + 4, 4, 7);
      if (fallen) glow(ink, left, top + 7, 12, '#cfefff94');
    }
    cinders(ink, time, 43, 73, 29);
    caption(
      ink,
      29,
      blight.seconds ? `Cleansing · ${blight.seconds}/20s` : fallen ? 'Fallen' : 'Blighted',
      '#eff4ff',
    );
    ink.restore();
  }
  for (const band of ash.bands) {
    at(band);
    wraith(ink, -16, -4, time, 0.76);
    wraith(ink, 16, -4, time, 0.8);
    wraith(ink, 0, 7, time, 1.12);
    ink.fillStyle = '#151024';
    ink.fillRect(-23, -55, 46, 6);
    ink.fillStyle = '#c2dff7';
    ink.fillRect(-22, -54, (44 * band.hp) / ashRules.health, 4);
    ink.restore();
  }
}
