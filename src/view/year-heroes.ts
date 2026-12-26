import type { Senses } from '../brain';
import type { Pos, Side } from '../sim/types';
import { clock, keeps, THAW } from '../sim/year';
import { glow, line, oval, px, py, shape, TAU, type Ink } from './year-land';

const silk = { player: '#69eee3', enemy: '#ff8363' };
const shade = { player: '#15595d', enemy: '#822f27' };
const gold = '#ffe0a1';
const iron = '#19232c';

function caption(ink: Ink, text: string, height: number, color = gold) {
  ink.font = 'bold 14px Georgia';
  ink.textAlign = 'center';
  const width = ink.measureText(text).width + 18;
  ink.fillStyle = '#0c171cef';
  ink.fillRect(-width / 2, height - 15, width, 21);
  line(ink, color, 1, -width / 2, height + 6, width / 2, height + 6);
  ink.fillStyle = color;
  ink.fillText(text, 0, height);
}

function soldier(ink: Ink, side: Side, left: number, base: number, scale: number, swing?: number) {
  ink.save();
  ink.translate(left, base);
  ink.scale(side === 'player' ? scale : -scale, scale);
  oval(ink, 0, 0, 8, 3, '#0d151aa8');
  line(ink, iron, 3, -4, 0, -1, -9, 4, 0);
  shape(ink, shade[side], -8, -3, -4, -15, 4, -15, 6, -4);
  shape(ink, silk[side], -7, -4, -4, -15, 0, -15, -2, -6);
  oval(ink, 0, -17, 4.3, 5, iron);
  shape(ink, '#bec6c3', -5, -17, -3, -21, 0, -23, 4, -21, 5, -18);
  line(ink, gold, 1.5, 1, -20, 2, -15);
  oval(ink, -3, -9, 5, 6, gold);
  oval(ink, -3, -9, 4, 5, shade[side]);
  oval(ink, -3, -9, 1.4, 1.4, gold);
  ink.translate(6, -9);
  ink.rotate(swing ?? 0.13);
  line(ink, '#a87b48', 2, 0, 6, 0, -15);
  line(ink, '#e9faff', 2.4, 0, -3, 0, -16);
  line(ink, gold, 2, -3, -2, 3, -2);
  ink.restore();
}

function standard(ink: Ink, side: Side, time: number) {
  ink.save();
  ink.translate(side === 'player' ? -10 : 10, -5);
  if (side === 'enemy') ink.scale(-1, 1);
  const trot = Math.sin(time * 6);
  oval(ink, 0, 3, 15, 4, '#10181bb0');
  for (const sign of [-1, 1]) {
    line(ink, '#342821', 3, sign * 7, -11, sign * (7 + trot), -5, sign * (8 - trot), 2);
    line(ink, '#836044', 2, sign * 5, -9, sign * (4 - trot), 1);
  }
  shape(ink, '#2a2221', -9, -14, -15, -11, -18, -3, -14, -5, -11, -10);
  oval(ink, 0, -12, 12, 6, '#78482f');
  shape(ink, '#9f6944', 3, -14, 9, -24, 11, -28, 12, -23, 18, -18, 16, -15, 11, -17, 10, -8);
  line(ink, gold, 1.4, 2, -16, 13, -17, 15, -21);
  shape(ink, shade[side], -9, -16, 4, -17, 4, -7, -1, -4, -8, -8);
  line(ink, silk[side], 1.6, -8, -8, -1, -4, 4, -7);
  soldier(ink, side, -1, -11, 1.09);
  const wind = Math.sin(time * 3) * 2.5;
  line(ink, iron, 4, 0, 0, 0, -69);
  line(ink, '#c2985a', 1.5, 0, 0, 0, -69);
  glow(ink, 0, -68, 11, '#ffcc6fb0');
  shape(ink, gold, -3, -68, 0, -76, 3, -68, 0, -64);
  ink.translate(0, -64);
  shape(ink, iron, 0, -1, 14, -3, 33, wind, 25, 9 + wind, 33, 19 + wind, 14, 17, 0, 20);
  shape(ink, silk[side], 1, 0, 14, -2, 30, wind, 23, 9 + wind, 30, 17 + wind, 14, 15, 1, 18);
  shape(ink, shade[side], 14, -2, 22, wind, 20, 14 + wind, 14, 15);
  line(ink, gold, 1.6, 1, 0, 14, -2, 30, wind);
  shape(ink, iron, 4, 5, 8, 8, 10, 3, 12, 8, 16, 4, 14, 12, 6, 13);
  oval(ink, 10, 10, 1.4, 1.4, gold);
  ink.restore();
}

function litter(ink: Ink, time: number, side: Side) {
  const step = Math.sin(time * 8) * 1.6;
  oval(ink, 0, 1, 32, 7, '#10202480');
  soldier(ink, side, -24, step, 0.94);
  soldier(ink, side, 24, -step, 0.94);
  ink.save();
  ink.rotate(-step / 24);
  line(ink, '#8d623d', 4, -30, -10, 30, -10);
  shape(ink, '#dfcba5', -19, -11, -16, -17, 10, -17, 21, -11, 15, -6, -14, -6);
  oval(ink, -13, -16, 4, 4, '#c39069');
  shape(ink, shade[side], -9, -17, 11, -16, 18, -10, 12, -7, -9, -7);
  line(ink, silk[side], 2, -7, -16, -7, -8, 11, -8);
  line(ink, '#f5e6c4', 2, 1, -15, 1, -9);
  line(ink, '#f5e6c4', 2, -2, -12, 4, -12);
  ink.restore();
}

function cage(ink: Ink, owner: Side) {
  oval(ink, 0, 1, 23, 8, '#12151bbd');
  oval(ink, 0, -1, 18, 6, '#58473c');
  soldier(ink, owner, 0, -3, 1.1);
  for (let bar = -2; bar <= 2; bar++) {
    const left = bar * 8;
    line(ink, iron, 3.5, left, 3 - bar * bar, left, -30, 0, -42);
    line(ink, '#9eaca7', 1, left - 1, 3 - bar * bar, left - 1, -30, 0, -42);
  }
  for (const top of [-30, -5]) {
    line(ink, iron, 5, -18, top, 0, top + 4, 18, top);
    line(ink, '#bd9565', 1.6, -18, top - 1, 0, top + 3, 18, top - 1);
  }
  oval(ink, 0, -6, 3.4, 4, gold);
  oval(ink, 0, -6, 1, 1.5, iron);
}

function cairn(ink: Ink) {
  oval(ink, 0, 0, 19, 6, '#151b1db0');
  line(ink, iron, 3, 0, -7, 0, -40);
  shape(ink, '#10131b', 0, -40, 18, -36, 13, -31, 18, -23, 0, -27);
  line(ink, gold, 1, 0, -40, 18, -36);
  for (let row = 0; row < 3; row++)
    for (let stone = 0; stone < 3 - row; stone++) {
      const left = (stone - 1 + row / 2) * 9;
      const base = -row * 6;
      oval(ink, left, base - 3, 6, 5, '#484b49');
      oval(ink, left - 1, base - 5, 5, 3, '#9a9b8f');
    }
  glow(ink, -13, -8, 10, '#ffb649aa');
  oval(ink, -13, -8, 1.5, 3.3, gold);
}

function duel(ink: Ink, time: number) {
  oval(ink, 0, 0, 65, 38, '#191813ca');
  ink.strokeStyle = '#e8bd72';
  ink.lineWidth = 2;
  ink.stroke();
  const swing = Math.sin(time * 5);
  for (let index = 0; index < 24; index++) {
    const angle = (TAU * index) / 24 + Math.PI;
    if (index === 12) {
      soldier(ink, 'player', -22 + 3 * swing, 6, 1.6, 0.73 + 0.53 * swing);
      soldier(ink, 'enemy', 22 - 3 * swing, 6, 1.6, 0.88 - 0.28 * swing);
      if (swing > 0.6) glow(ink, 0, -23, swing * 19, '#fff6afd0');
    }
    soldier(
      ink,
      Math.cos(angle) < 0 ? 'player' : 'enemy',
      Math.cos(angle) * 60,
      Math.sin(angle) * 35 + Math.sin(index + time * 4),
      0.82,
    );
  }
}

export function drawHeroes(
  ink: Ink,
  info: Senses,
  upright: (pos: Pos) => Pos,
  actors: { unit: { id: string }; rank: { x: number; y: number } }[],
  time: number,
  mix: number,
) {
  const heroes = info.heroes!;
  const place = (pos: Pos, draw: () => void) => {
    const base = upright(pos);
    ink.save();
    ink.translate(px(base), py(base));
    draw();
    ink.restore();
  };
  for (const site of heroes.cairns)
    place(site, () => {
      cairn(ink);
      caption(ink, site.name, 19, '#ddd5c4');
    });
  for (const { unit, rank } of actors) {
    const ally = info.realm.captains!.some((leader) => leader.banner === unit.id);
    if (!ally && !info.foes.some((foe) => foe.id === unit.id && foe.captain?.banner)) continue;
    ink.save();
    ink.translate(rank.x, rank.y);
    standard(ink, ally ? 'player' : 'enemy', time + rank.x * 0.04);
    ink.restore();
  }
  const held = info.realm.captains!.filter((leader) => leader.away?.kind === 'captive');
  for (const side of ['player', 'enemy'] as const) {
    const inmates = side === 'player' ? held : heroes.prisoners;
    if (!inmates.length) continue;
    const keep = side === 'player' ? keeps.enemy : keeps.player;
    place({ x: keep.x * 0.9, z: Math.sign(keep.x) * 4 }, () => {
      cage(ink, side);
      caption(
        ink,
        `${inmates.map((person) => person.name).join(', ')} · Thaw ${clock(THAW - info.tick)}`,
        20,
        silk[side],
      );
    });
  }
  for (const { name, owner, pos, previous } of heroes.litters) {
    place(
      { x: previous.x + (pos.x - previous.x) * mix, z: previous.z + (pos.z - previous.z) * mix },
      () => {
        litter(ink, time, owner);
        caption(ink, `${name} · Wounded`, -36, silk[owner]);
      },
    );
  }
  for (const match of heroes.challenges)
    if (match.ring)
      place(match.ring, () => {
        duel(ink, time);
        caption(
          ink,
          `${info.realm.captains![match.armies.player].name} vs ${match.rival} · ${match.until - info.tick}s`,
          -66,
        );
      });
}
