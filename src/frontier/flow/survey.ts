import { hills, keeps, woods, type Squad, type Seat } from '../../sim/year';
import { troops } from '../../sim/troops';
import { devices } from './muster';
import { device, dye, ivory, pennon } from './dies';
import { near } from './campaign';
import { markRuin } from './hunt';
import type { FrontierContext } from '../types';
import type { Point } from './camera';

export type Intel = ReturnType<FrontierContext['sim']['senses']>;
const width = 246;
const height = 144;
const ink = '#473420';
const pigment = { player: '#174279', enemy: '#922f20', neutral: '#604331' };
const east = (pos: Point) => width / 2 + pos.x * 1.94;
const south = (pos: Point) => height / 2 + pos.z * 1.94;

function plate() {
  const sheet = document.createElement('canvas');
  sheet.width = width * 3;
  sheet.height = height * 3;
  const pen = sheet.getContext('2d')!;
  pen.scale(3, 3);
  return pen;
}

const wildScale = 1.23;
const depth = (top: number, scale: number) => height / 2 + (top - height / 2) / scale;

function engrave(info: Intel, scale = 1) {
  const south = (pos: Point) => height / 2 + (pos.z * 1.94) / scale;
  const pen = plate();
  let seed = 1927;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const paper = pen.createRadialGradient(117, 69, 8, 128, 62, 151);
  paper.addColorStop(0, '#ead7a5');
  paper.addColorStop(0.65, '#ceb17a');
  paper.addColorStop(1, '#916038');
  pen.fillStyle = paper;
  pen.fillRect(0, 0, width, height);
  const pixels = pen.getImageData(0, 0, width * 3, height * 3);
  for (let index = 0; index < pixels.data.length; index += 4) {
    const grain = (random() + random() - 1) * 43;
    for (let channel = 0; channel < 3; channel++) pixels.data[index + channel] += grain;
  }
  pen.putImageData(pixels, 0, 0);
  pen.strokeStyle = ink;
  pen.lineWidth = 0.48;
  function line(...points: number[]) {
    pen.beginPath();
    for (let index = 0; index < points.length; index += 2)
      pen.lineTo(points[index], points[index + 1]);
    pen.stroke();
  }
  for (let mark = 0; mark < 1200; mark++) {
    const left = random() * width;
    const top = random() * height;
    pen.globalAlpha = random() * 0.21;
    line(left, top, left + random() * 4, top - 0.3);
  }
  pen.globalAlpha = 0.27;
  for (const site of info.seats) {
    for (const village of info.villages ?? []) {
      if (Math.hypot(site.x - village.x, site.z - village.z) > 18) continue;
      pen.beginPath();
      pen.moveTo(east(site), south(site));
      pen.quadraticCurveTo(east(site), south(village), east(village), south(village));
      pen.stroke();
    }
  }
  pen.globalAlpha = 0.72;
  function peak(left: number, top: number, size: number) {
    line(
      left - size,
      top,
      left - size * 0.5,
      top - size * 0.36,
      left,
      top - size,
      left + size * 0.78,
      top,
    );
    for (let row = 1; row < size; row++) {
      line(left + row * 0.15, top - size + row, left + row * 0.6, top - size + row * 0.85);
    }
  }
  for (const side of [0, height]) {
    for (let left = 0; left < width; left += 5 + random() * 6) {
      peak(left, side + random() * 7 + 4, random() * 12 + 5);
    }
  }
  for (const hill of hills) {
    for (let index = 0; index < 5; index++)
      peak(east(hill) - 8 + index * 4, south(hill) + random() * 6, 4 + random() * 6);
  }
  for (const forest of woods) {
    for (let index = 0; index < 36; index++) {
      const left = east(forest) + (random() - random()) * 19;
      const top = south(forest) + (random() - random()) * 12;
      line(left - 1.6, top, left, top - 3.7, left + 1.4, top, left - 1.6, top);
      line(left, top + 1.2, left, top - 2);
    }
  }
  pen.strokeStyle = '#304847';
  for (let bank = -5; bank <= 5; bank++) {
    pen.lineWidth = Math.abs(bank) === 5 ? 0.85 : 0.68;
    pen.beginPath();
    for (let top = 0; top <= height; top++) {
      const swing = Math.sin((top - 45) * 0.116) * 1.65;
      pen.lineTo(123 + swing + bank * (0.89 + swing * 0.09) + random() * 0.5, top);
    }
    pen.stroke();
  }
  pen.strokeStyle = ink;
  pen.globalAlpha = 1;
  for (const top of [depth(45, scale), depth(99, scale)]) {
    pen.fillStyle = '#dbbb82';
    pen.fillRect(116, top - 2, 14, 4);
    for (let left = 116; left <= 130; left += 2) line(left, top - 2, left, top + 2);
    for (const edge of [-2, 2]) line(115, top + edge, 131, top + edge);
  }
  for (const side of ['player', 'enemy'] as const) {
    pen.save();
    pen.translate(east(keeps[side]), south(keeps[side]));
    pen.fillStyle = pigment[side];
    pen.fill(new Path2D('M-6 5V-5H-3V-2H-1V-7H1V-2H3V-5H6V5H1V1H-1V5Z'));
    pen.restore();
  }
  pen.strokeRect(3, 3, width - 6, height - 6);
  pen.lineWidth = 1.2;
  pen.strokeRect(1, 1, width - 2, height - 2);
  pen.translate(218, scale === 1 ? 29 : 40);
  pen.font = '9px Baskerville, Georgia';
  pen.fillStyle = ink;
  pen.fillText('N', -3, -14);
  pen.beginPath();
  pen.arc(0, 0, 7.4, 0, Math.PI * 2);
  pen.lineWidth = 0.6;
  pen.stroke();
  for (let spoke = 0; spoke < 8; spoke++) {
    const length = spoke % 2 ? 6 : 12;
    line(-2, -2, 0, -length, 2, -2);
    pen.fill(new Path2D(`M0 0V-${length}L2 -2Z`));
    pen.rotate(Math.PI / 4);
  }
  return pen.canvas;
}

export function survey(ctx: FrontierContext, initial: Intel) {
  const base = engrave(initial);
  const wilds = engrave(initial, wildScale);
  const pen = plate();
  const { canvas } = pen;
  const aim = new Path2D(ivory);
  const dies = new Map(initial.seats.map((seat) => [seat.id, new Path2D(device(seat))]));
  let watch: { id: string; name: string; mark: Path2D } | undefined;
  function track(unit: Squad) {
    watch = {
      id: unit.id,
      name: `${initial.realm.captains?.[unit.army]?.name ?? 'Ardea'}’s ${troops[unit.kind].name}`,
      mark: new Path2D(devices[unit.kind]),
    };
  }
  function advance(info: Intel) {
    if (!watch) return;
    const { id, name } = watch;
    const unit = info.own.find((item) => item.id === id);
    if (
      unit?.pending?.at(-1)?.stance === 'back' ||
      (unit?.stance === 'back' && near(unit, keeps.player) > 0.6)
    )
      return;
    watch = undefined;
    if (!unit) return `${name} fell on the road to Ardea`;
    if (near(unit, keeps.player) <= 0.6) return `${name} reached Ardea`;
  }
  const pins = new Map<Seat['id'], { left: number; top: number }>();
  const bank = (seat: Seat) => east(seat) + (seat.id === 'glasscourt' ? 8 : -6);
  const pin = (seat: Seat) =>
    pins.get(seat.id) ?? { left: bank(seat), top: south(seat) + (seat.z > 8 ? 13 : -13) };
  function flagAt(point: Point, seats: Seat[]) {
    return seats.find((seat) => {
      const { left, top } = pin(seat);
      const delta = east(point) - left;
      return (
        delta >= -7 &&
        delta <= (seat.guard === 'neutral' ? 25 : 14) &&
        Math.abs(south(point) - top) < 7
      );
    });
  }
  function endpoint(seat: Seat) {
    const rect = canvas.getBoundingClientRect();
    const { left, top } = pin(seat);
    return {
      x: rect.left + ((left + 11) * rect.width) / width,
      y: rect.top + (depth(top, hunting < 0 ? 1 : wildScale) * rect.height) / height,
    };
  }
  canvas.title = 'Click to look here. Right-click to send selected regiments.';
  canvas.className = 'fr-survey';
  let hunting = -1;
  function locate(event: MouseEvent) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(
        -58,
        Math.min(58, (((event.clientX - rect.left) / rect.width - 0.5) * width) / 1.94),
      ),
      z: Math.max(
        hunting >= 0 ? -46 : -30,
        Math.min(
          hunting >= 0 ? 46 : 30,
          ((((event.clientY - rect.top) / rect.height - 0.5) * height) / 1.94) *
            (hunting >= 0 ? wildScale : 1),
        ),
      ),
    };
  }
  function draw(
    info: Intel,
    selected: string[],
    goal: Point | undefined,
    footprint: (Point | null)[],
    selectedSite: number,
  ) {
    hunting = selectedSite;
    pen.save();
    pen.drawImage(hunting < 0 ? base : wilds, 0, 0, width, height);
    if (hunting >= 0) {
      for (const [index, site] of info.relics!.sites.entries())
        markRuin(pen, site, east(site), depth(south(site), wildScale), 0.25, index === hunting);
      pen.translate(0, depth(0, wildScale));
      pen.scale(1, 1 / wildScale);
    }
    pen.lineWidth = 1;
    pen.beginPath();
    for (const corner of footprint) if (corner) pen.lineTo(east(corner), south(corner));
    pen.closePath();
    pen.fillStyle = '#fff5cd3b';
    pen.fill();
    pen.strokeStyle = '#352010a8';
    pen.stroke();
    for (const village of info.villages ?? []) {
      pen.fillStyle = pigment[village.owner];
      pen.fillRect(east(village) - 1.7, south(village) - 1.7, 3.4, 3.4);
    }
    const ring = (pos: Point, radius: number, color: string) => {
      pen.beginPath();
      pen.arc(east(pos), south(pos), radius, 0, Math.PI * 2);
      pen.strokeStyle = color;
      pen.stroke();
    };
    const dots = [...info.own, ...info.foes].map((unit) => {
      const live = ctx.sim.year.units.find((item) => item.id === unit.id);
      return {
        unit,
        point: live ? ctx.sim.at(live) : unit,
        chosen: selected.includes(unit.id),
        side: live?.side ?? 'enemy',
      };
    });
    if (goal && 'owner' in goal && goal.owner !== 'player' && selected.length) {
      const from = dots.find((dot) => dot.chosen)?.point;
      if (from && near(from, goal) > 4) {
        pen.save();
        pen.beginPath();
        pen.moveTo(east(from), south(from));
        pen.lineTo(east(goal), south(goal));
        pen.lineWidth = 1.8;
        pen.strokeStyle = '#ffedbe';
        pen.stroke();
        pen.setLineDash([3, 2]);
        pen.lineWidth = 1.2;
        pen.strokeStyle = '#1d3444';
        pen.stroke();
        pen.restore();
      }
    }
    for (const seat of info.seats) {
      const sign = seat.z > 8 ? 1 : -1;
      const options = [
        pin(seat),
        ...[13, -13, 18, -18].map((offset) => ({
          left: bank(seat),
          top: south(seat) + sign * offset,
        })),
      ];
      const spot = options.find(
        ({ left, top }) =>
          !dots.some(
            ({ point }) =>
              Math.abs(south(point) - top) < 10 && Math.abs(east(point) - left - 7) < 18,
          ),
      );
      if (spot) pins.set(seat.id, spot);
      const { left, top } = pin(seat);
      pen.strokeStyle = ink;
      pen.lineWidth = 0.85;
      pen.beginPath();
      pen.moveTo(east(seat), south(seat));
      pen.lineTo(left, top);
      pen.stroke();
      pennon(pen, seat.oath, left + 5, top - 5, 0.5, seat.guard !== 'neutral');
      pen.save();
      pen.translate(left, top);
      pen.beginPath();
      pen.arc(0, 0, 6, 0, Math.PI * 2);
      pen.fillStyle = dye(seat);
      pen.fill();
      pen.strokeStyle = '#fff1ca';
      pen.stroke();
      pen.scale(0.265, 0.265);
      pen.fillStyle = '#fff2cc';
      pen.fill(dies.get(seat.id)!, 'evenodd');
      pen.restore();
    }
    if (goal) {
      pen.save();
      pen.translate(east(goal), south(goal) - 4);
      pen.scale(0.47, 0.47);
      if ('oath' in goal) {
        pen.translate(-23, 10);
        pen.rotate(-Math.PI / 2);
      }
      pen.fillStyle = '#fff9db';
      pen.strokeStyle = '#24190c';
      pen.lineWidth = 2.8;
      pen.stroke(aim);
      pen.fill(aim, 'evenodd');
      pen.restore();
    }
    dots.sort((one, two) => Number(one.chosen) - Number(two.chosen));
    for (const { point, chosen, side } of dots) {
      pen.lineWidth = chosen ? 1.65 : 0.85;
      ring(point, chosen ? 3.5 : 2.5, chosen ? '#fffad9' : '#332615');
      pen.fillStyle = pigment[side];
      pen.fill();
    }
    const returning = info.own.find((unit) => unit.id === watch?.id);
    if (returning && watch && !selected.includes(returning.id)) {
      pen.save();
      pen.translate(east(returning), south(returning) + 8);
      pen.scale(0.64, 0.64);
      pen.lineWidth = 3;
      pen.strokeStyle = '#162d48';
      pen.fillStyle = '#ffefbf';
      pen.stroke(watch.mark);
      pen.fill(watch.mark, 'evenodd');
      pen.restore();
    }
    pen.restore();
  }
  return { canvas, locate, draw, track, advance, flagAt, endpoint };
}
