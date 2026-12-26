import type { Senses } from '../brain';
import { houseColors, type HouseView } from '../sim/houses';
import { rulers } from '../sim/courts';
import type { Pos } from '../sim/types';
import { glow, line, oval, px, py, shape, type Ink } from './year-land';

export function housesDraw(
  ink: Ink,
  info: Senses,
  time: number,
  upright: (pos: Pos) => Pos = (pos) => pos,
) {
  const houses = info.houses as HouseView | undefined;
  if (!houses) return;
  const feud = houses.feud;
  if (feud) {
    const a = info.seats.find((seat) => seat.id === feud.a)!;
    const b = info.seats.find((seat) => seat.id === feud.b)!;
    const from = upright(a);
    const to = upright(b);
    const pulse = 0.55 + 0.25 * Math.sin(time * 3);
    ink.save();
    ink.setLineDash([10, 6]);
    ink.lineWidth = 2.5;
    ink.strokeStyle = `rgba(220, 120, 70, ${pulse})`;
    ink.beginPath();
    ink.moveTo(px(from), py(from) - 40);
    ink.lineTo(px(to), py(to) - 40);
    ink.stroke();
    ink.setLineDash([]);
    const midX = (px(from) + px(to)) / 2;
    const midY = (py(from) + py(to)) / 2 - 52;
    const left = feud.begun ? feud.end - info.tick : feud.start - info.tick;
    const label = feud.begun
      ? `${rulers[feud.a].realm} vs ${rulers[feud.b].realm} · ${Math.max(0, left)}s`
      : `Feud in ${Math.max(0, left)}s`;
    ink.font = 'bold 13px system-ui';
    ink.textAlign = 'center';
    const width = ink.measureText(label).width + 12;
    ink.fillStyle = '#1a1410ee';
    ink.fillRect(midX - width / 2, midY - 12, width, 18);
    ink.fillStyle = '#ffc078';
    ink.fillText(label, midX, midY + 2);
    ink.restore();
  }
  for (const seat of info.seats) {
    const court = houses.courts[seat.id];
    const base = upright(seat);
    if (court.mourning) {
      ink.fillStyle = '#2a2a3488';
      oval(ink, px(base), py(base) - 70, 22, 10, '#2a2a34aa');
      line(ink, '#6a6a78', 2, px(base) - 10, py(base) - 78, px(base) + 10, py(base) - 78);
    }
    if (court.crowning) {
      glow(ink, px(base), py(base) - 82, 18 + Math.sin(time * 4) * 3, '#ffe08a88');
      shape(
        ink,
        '#e8c868',
        px(base) - 6,
        py(base) - 88,
        px(base),
        py(base) - 98,
        px(base) + 6,
        py(base) - 88,
      );
    }
    const pact =
      (houses.pacts.player?.place === seat.id && 'player') ||
      (houses.pacts.enemy?.place === seat.id && 'enemy') ||
      null;
    if (pact) {
      const keep = upright(pact === 'player' ? { x: -50, z: 0 } : { x: 50, z: 0 });
      ink.save();
      ink.strokeStyle = pact === 'player' ? '#72edf0aa' : '#ff8167aa';
      ink.lineWidth = 1.8;
      ink.setLineDash([4, 5]);
      ink.beginPath();
      ink.moveTo(px(base), py(base) - 20);
      ink.lineTo(px(keep), py(keep) - 20);
      ink.stroke();
      ink.setLineDash([]);
      oval(ink, px(base) - 14, py(base) - 28, 5, 5, pact === 'player' ? '#72edf0' : '#ff8167');
      ink.restore();
    }
    const color = houseColors[seat.id];
    for (const levy of court.levies) {
      const pos = upright(levy);
      const x = px(pos);
      const y = py(pos);
      oval(ink, x, y + 2, 10, 6, `${color}55`);
      shape(ink, color, x - 7, y + 2, x, y - 16, x + 7, y + 2);
      ink.fillStyle = '#1a1510';
      ink.fillRect(x - 9, y - 22, 18, 4);
      ink.fillStyle = color;
      ink.fillRect(x - 9, y - 22, 18 * (levy.hp / 70), 4);
    }
  }
}
