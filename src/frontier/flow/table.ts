import { island } from './island';
import { localOnly } from '../../sim/authority';
import { progress } from './progress';
import { span, season } from '../../sim/year';
import { shoreside, wedding } from './stitch';
import { markRuin, ruinName, labelDepth } from './hunt';
import type { FrontierContext } from '../types';
import type { Point } from './camera';
import { current, east, gates, ink, nameX, paint, south } from './engrave';
import { riverPlate } from './ink';
import { device, dye, ivory, pennon } from './dies';
import { devices } from './muster';
import type { Intel } from './survey';

const scale = () => Math.min(innerWidth / 1440, innerHeight / 900);
type Piece = { id: string; left: number; top: number };

function carve(enemy: boolean, kind: keyof typeof devices) {
  const stamp = document.createElement('canvas');
  stamp.width = 120;
  stamp.height = 140;
  const pen = stamp.getContext('2d')!;
  pen.translate(60, 94);
  pen.scale(2, 2);
  const field = enemy ? '#8e3024' : '#1c3952';
  pen.strokeStyle = '#311f11';
  pen.lineWidth = 1;
  pen.shadowColor = '#231506a1';
  pen.shadowOffsetX = 7;
  pen.shadowOffsetY = 5;
  pen.shadowBlur = 4;
  pen.beginPath();
  pen.ellipse(0, 0, 12, 5, 0, 0, Math.PI * 2);
  pen.fillStyle = '#372010';
  pen.fill();
  pen.shadowColor = 'transparent';
  const cut = (shape: string, fill: string) => {
    const path = new Path2D(shape);
    pen.fillStyle = fill;
    pen.fill(path);
    pen.stroke(path);
  };
  cut('M-12 0V-4L-6 -7H6L12 -4V0L5 3H-5Z', '#71502b');
  cut('M-12 -4L-6 -7H6L12 -4L5 -1H-5Z', '#ddbe81');
  cut('M-3 -4L-2 -30L0 -39L2 -30L3 -4Z', '#c89447');
  cut('M-13 -29L0 -33L13 -29L11 -15L3 -6L0 -4L-9 -12Z', '#b48544');
  cut('M-13 -29L-1 -33L11 -29L9 -15L-1 -5L-11 -15Z', field);
  pen.strokeStyle = '#ead3a0';
  pen.lineWidth = 0.7;
  pen.stroke(new Path2D('M-11 -28L-1 -31L9 -28L7 -16L-1 -8L-9 -16Z'));
  pen.strokeStyle = '#fff0c22f';
  for (let row = 0; row < 8; row++) {
    pen.beginPath();
    pen.moveTo(-10, -27 + row * 1.5);
    pen.lineTo(8, -30 + row * 1.5);
    pen.stroke();
  }
  pen.translate(-1, -21);
  pen.scale(0.71, 0.71);
  pen.fillStyle = '#fff1c4';
  pen.fill(new Path2D(devices[kind]), 'evenodd');
  return stamp;
}

export function warTable(
  ctx: FrontierContext,
  field: HTMLElement,
  glass: HTMLCanvasElement,
  initial: Intel,
) {
  const layer = document.createElement('div');
  layer.className = 'fr-table';
  layer.hidden = true;
  const plate = riverPlate(initial);
  layer.append(plate.sheet);
  const closeIsland = ctx.sim.year.household && island(ctx, layer);
  field.insertBefore(layer, glass);
  const pieces: Piece[] = [];
  const stamps = new Map<string, HTMLCanvasElement>();
  const lettering = new Map<number, HTMLCanvasElement>();
  const aim = new Path2D(ivory);
  const stitch = wedding();
  const marks = new Map(initial.seats.map((seat) => [seat.id, new Path2D(device(seat))]));
  const tines = [
    new Path2D('M0 -17L4 -6H2V7Q10 5 11 -4L7 -3L14 -12L16 -1L13 -3Q13 9 0 15L-2 13V-6H-4Z'),
    new Path2D('M0 -17L4 -6H2V12L0 15L-2 12V-6H-4Z'),
  ];
  let opacity = 0;
  function reveal(amount: number) {
    if (amount === opacity) return;
    if ((amount === 1) !== (opacity === 1)) ctx.emit('map-covered', amount === 1);
    if (amount !== 1) closeIsland?.();
    opacity = amount;
    layer.hidden = !amount;
    plate.reveal(amount);
    layer.classList.toggle('fr-bound', amount === 1);
    field.classList.toggle('fr-unfolded', amount > 0);
  }
  function project(point: Point) {
    return {
      x: innerWidth / 2 + point.x * 10 * scale(),
      y: innerHeight / 2 + point.z * 10 * scale(),
      depth: 450,
    };
  }
  function locate(left: number, top: number) {
    return {
      x: (left - innerWidth / 2) / (10 * scale()),
      z: (top - innerHeight / 2) / (10 * scale()),
    };
  }
  function position(id: string) {
    if (!opacity) return;
    const piece = pieces.find((item) => item.id === id);
    if (piece) return project({ x: (piece.left - 720) / 10, z: (piece.top - 468) / 10 });
  }
  function pick(left: number, top: number) {
    const point = locate(left, top);
    for (let index = pieces.length - 1; index >= 0; index--) {
      const piece = pieces[index];
      if (Math.hypot((piece.left - east(point)) / 15, (piece.top - 17 - south(point)) / 23) < 1)
        return piece.id;
    }
    return null;
  }
  function draw(
    pen: CanvasRenderingContext2D,
    info: Intel,
    ids: string[],
    hover: string | null,
    goal: Point,
    silent: boolean,
    hunting: number,
  ) {
    const time = ctx.time;
    const local = localOnly(ctx.sim.year);
    const job = local ? progress(ctx.sim.year) : undefined;
    pen.save();
    pen.translate(innerWidth / 2, innerHeight / 2);
    pen.scale(scale(), scale());
    pen.translate(-720, -450);
    pen.textAlign = 'center';
    pen.lineWidth = 1;
    for (let index = 0; index < 115; index++) {
      const top = ((index * 61.27 + time * (8 + (index % 4))) % 842) + 29;
      if (Math.abs(Math.abs(top - 450) - 140) < 12 || plate.at(720, top) < 8) continue;
      pen.fillStyle = '#ffefbe96';
      pen.fillRect(
        current(top) + Math.sin(index * 19.3) * 20,
        top,
        1,
        3 + Math.sin(time + index) * 2,
      );
    }
    if (info.bridge && info.tick >= info.bridge.closes && info.tick < info.bridge.opens) {
      pen.fillStyle = '#617b77';
      pen.fillRect(707, south({ x: 0, z: info.bridge.crossing }) - 9, 26, 18);
    }
    if (!local && opacity > 0.91) stitch.draw(pen, info, time);
    if (hunting >= 0)
      for (const [index, site] of info.relics!.sites.entries()) {
        if (plate.at(east(site), south(site)) < 0) continue;
        markRuin(pen, site, east(site), south(site), 1, index === hunting);
        let stamp = lettering.get(site.kind);
        if (!stamp) {
          const label = ruinName(site).split(' · ')[1];
          stamp = document.createElement('canvas');
          stamp.width = 360;
          stamp.height = 60;
          const cut = stamp.getContext('2d')!;
          cut.scale(2, 2);
          cut.textAlign = 'center';
          cut.font = 'italic bold 17px Baskerville, Palatino, Georgia';
          cut.strokeStyle = '#efdaac';
          cut.lineWidth = 4;
          cut.fillStyle = ink;
          cut.strokeText(label, 90, 20);
          cut.fillText(label, 90, 20);
          lettering.set(site.kind, stamp);
        }
        const down = south({ x: site.x, z: labelDepth(site) });
        pen.drawImage(stamp, east(site) - 90, down - 20, 180, 30);
      }
    const sites = [
      ...info.seats,
      ...info.villages!,
      { ...gates.player, oath: 'player' as const },
      { ...gates.enemy, oath: 'enemy' as const },
    ];
    for (const site of sites) {
      if (plate.at(east(site), south(site)) < 0) continue;
      if (local && 'name' in site) continue;
      const village = 'owner' in site;
      const owner = village ? site.owner : site.oath;
      const size = village ? 0.54 : 'name' in site ? 1 : 1.4;
      pen.save();
      pen.translate(east(site), south(site) - 34 * size);
      pen.scale(size, size);
      pen.fillStyle = ink;
      pen.fillRect(-0.8, -23, 1.6, 24);
      pen.fillStyle = paint[owner];
      pen.strokeStyle = ink;
      const tail = Math.sin(time * 2 + site.x) * 2;
      const flag = new Path2D(
        `M0 -22Q10 -25 16 -21T32 ${-21 + tail}L25 -14L32 ${-8 + tail}Q23 -5 14 -9T0 -9Z`,
      );
      if ('oath' in site)
        pennon(pen, owner, 0, -23 + tail * 0.35, 1, 'guard' in site && site.guard !== 'neutral');
      else {
        pen.fill(flag);
        pen.stroke(flag);
        pen.fillStyle = '#fae7ba';
        pen.fillRect(4, -21, 2, 11);
      }
      if ('oath' in site && 'name' in site) {
        pen.translate(-14, 24);
        pen.fillStyle = dye(site);
        pen.beginPath();
        pen.arc(0, 0, 12, 0, Math.PI * 2);
        pen.fill();
        pen.stroke();
        pen.scale(0.59, 0.59);
        pen.fillStyle = '#fff0c2';
        const mark =
          site.id === 'saltmere' && info.houses?.pacts.player?.place === site.id
            ? tines[1 - shoreside(info)]
            : undefined;
        pen.fill(mark ?? marks.get(site.id)!, 'evenodd');
      }
      pen.restore();
    }
    pen.save();
    if (job) {
      const stop = sites.find((s) => 'id' in s && s.id === job.target);
      if (stop) goal = stop;
      silent = !stop;
    }
    pen.translate(east(goal), south(goal));
    if (silent || goal === info.relics?.sites[hunting] || plate.at(east(goal), south(goal)) < 0)
      pen.globalAlpha = 0;
    const radius = info.villages?.some((site) => site === goal) ? 19 : 30;
    pen.translate(-12, -radius * 1.5 + 2 * Math.sin(time * 2));
    pen.scale(0.78, 0.78);
    pen.strokeStyle = ink;
    pen.lineWidth = 2;
    pen.fillStyle = '#fff9dc';
    pen.stroke(aim);
    pen.fill(aim, 'evenodd');
    pen.restore();
    pieces.length = 0;
    const visible = new Set([...info.own, ...info.foes].map((unit) => unit.id));
    const units = ctx.sim.year.units
      .filter(
        (unit) =>
          visible.has(unit.id) &&
          (!local || (unit.side === 'player' && ctx.sim.year.household!.fed[unit.army])),
      )
      .sort((first, second) => first.z - second.z);
    const occupied = (left: number, top: number) =>
      left < 45 ||
      left > 1395 ||
      top < 140 ||
      top > 834 ||
      (Math.abs(left - east(goal)) < radius + 24 && Math.abs(top - south(goal)) < 32) ||
      Math.abs(left - current(top)) < 41 ||
      (Math.abs(left - 720) < 54 && Math.abs(Math.abs(top - 450) - 140) < 42) ||
      pieces.some((piece) => Math.abs(left - piece.left) < 32 && Math.abs(top - piece.top) < 49) ||
      sites.some((site) => {
        const across = Math.abs(left - east(site));
        const down = top - south(site);
        const size = 'owner' in site ? 0.56 : 'name' in site ? 1 : 1.4;
        return (
          (across < 27 * size + 17 && down > -42 * size - 8 && down < 44) ||
          (left > east(site) - 17 &&
            left < east(site) + 34 * size + 18 &&
            down > -62 * size - 7 &&
            down < -40 * size + 42) ||
          (Math.abs(left - nameX(site)) < (size < 1 ? 58 : 78 * size) && down > 2 && down < 82)
        );
      });
    const names = new Map<number, Piece>();
    const flanks = [
      [-48, 0],
      [50, 0],
      [-48, -50],
      [55, -50],
      [-82, 0],
      [84, 0],
    ];
    for (const unit of units) {
      const pos = ctx.sim.at(unit);
      let left = east(pos),
        top = south(pos);
      const garrison = sites.find((site) => Math.hypot(site.x - pos.x, site.z - pos.z) < 3.8);
      if (garrison) {
        const place = flanks.find(
          ([across, down]) => !occupied(east(garrison) + across, south(garrison) + down),
        );
        if (place) {
          left = east(garrison) + place[0];
          top = south(garrison) + place[1];
        }
      }
      for (let step = 1; step < 260 && occupied(left, top); step++) {
        left = east(pos) + Math.sin(step * 2.4) * Math.sqrt(step) * 11;
        top = south(pos) + Math.cos(step * 2.4) * Math.sqrt(step) * 11;
      }
      const elapsed = plate.at(east(pos), south(pos));
      if (elapsed < 0) continue;
      const piece = { id: unit.id, left, top };
      pieces.push(piece);
      const chosen = ids.includes(unit.id) || hover === unit.id;
      const leader = names.get(unit.army);
      if (
        chosen &&
        unit.side === 'player' &&
        (!leader || hover === unit.id || (leader.id !== hover && top < leader.top))
      )
        names.set(unit.army, piece);
      if (chosen) {
        pen.beginPath();
        pen.moveTo(east(pos), south(pos));
        pen.lineTo(left, top);
        pen.strokeStyle = '#402d1bb0';
        pen.lineWidth = 1;
        pen.setLineDash([2, 3]);
        pen.stroke();
        pen.setLineDash([]);
        pen.beginPath();
        pen.ellipse(left, top, 16, 9, 0, 0, Math.PI * 2);
        pen.strokeStyle = ink;
        pen.lineWidth = 4;
        pen.stroke();
        pen.lineWidth = 2;
        pen.strokeStyle = '#fff8d6';
        pen.stroke();
      }
      const key = unit.side + unit.kind;
      if (!stamps.has(key)) stamps.set(key, carve(unit.side === 'enemy', unit.kind));
      const fold = Math.min(1, 0.32 + elapsed / 20);
      pen.drawImage(stamps.get(key)!, left - 30, top - 47 * fold, 60, 70 * fold);
    }
    const labels: { left: number; top: number }[] = [];
    for (const [army, piece] of names) {
      const captain = info.realm.captains?.[army]?.name;
      if (!captain) continue;
      pen.font = 'italic bold 17px Baskerville, Palatino, Georgia';
      pen.fillStyle = '#162a3b';
      pen.strokeStyle = '#efdaac';
      pen.lineWidth = 4;
      const spots = [
        [0, -46],
        [0, 23],
        [-43, -12],
        [43, -12],
        [-36, -43],
        [36, -43],
      ];
      const label = spots
        .map(([across, down]) => ({ left: piece.left + across, top: piece.top + down }))
        .find(
          ({ left, top }) =>
            Math.abs(left - 720) > 55 &&
            !pieces.some(
              (item) =>
                Math.abs(item.left - left) < 43 && top > item.top - 41 && top < item.top + 20,
            ) &&
            !sites.some(
              (site) =>
                (Math.abs(left - east(site)) < 60 && Math.abs(top - south(site) + 21) < 51) ||
                (Math.abs(left - nameX(site)) < 83 && Math.abs(top - south(site) - 26) < 23),
            ) &&
            !labels.some(
              (item) => Math.abs(item.left - left) < 61 && Math.abs(item.top - top) < 24,
            ),
        );
      if (!label) continue;
      const { left, top } = label;
      labels.push(label);
      pen.strokeText(captain, left, top);
      pen.fillText(captain, left, top);
    }
    if (local) {
      const pos = ctx.toSim(ctx.commander.position);
      pen.save();
      pen.translate(east(pos), south(pos));
      pen.beginPath();
      pen.arc(0, 0, 8, 0, Math.PI * 2);
      pen.lineWidth = 4;
      pen.strokeStyle = '#fff1bd';
      pen.fillStyle = '#203c57';
      pen.stroke();
      pen.fill();
      pen.font = 'bold 18px Georgia';
      pen.strokeText('Veyra', 0, -17);
      pen.fillText('Veyra', 0, -17);
      pen.restore();
    }
    if (opacity < 0.91 || hunting >= 0 || field.classList.contains('fr-dated')) {
      pen.restore();
      return;
    }
    // Keep the parchment heading below the objective bar without moving map hit targets.
    const bar = field.querySelector('.fr-guide')?.getBoundingClientRect().bottom ?? 0;
    const top = innerHeight / 2 - 450 * scale();
    pen.translate(0, Math.max(0, (bar + 6 - top) / scale() - 27));
    const tint = pen.createLinearGradient(470, 0, 970, 0);
    const colors = ['#78522e', '#dab578', '#ecd4a2', '#f5e1b7', '#e3c28a', '#bc8f57', '#74502d'];
    colors.forEach((color, index) =>
      tint.addColorStop([0, 0.065, 0.17, 0.43, 0.84, 0.94, 1][index], color),
    );
    pen.fillStyle = tint;
    pen.strokeStyle = ink;
    pen.lineWidth = 1.5;
    const scroll = new Path2D(
      'M482 44Q720 10 958 44C990 44 986 18 963 29L951 113Q979 109 964 126Q720 98 476 126C459 123 464 101 486 111L474 33Q450 33 465 48Z',
    );
    pen.shadowColor = '#361c0aad';
    pen.shadowOffsetY = 5;
    pen.shadowBlur = 10;
    pen.fill(scroll);
    pen.stroke(scroll);
    pen.shadowColor = 'transparent';
    pen.lineWidth = 0.8;
    pen.stroke(
      new Path2D(
        'M479 49Q720 15 961 49M480 120Q720 92 960 120M486 54Q720 21 954 54M486 116Q720 88 954 116',
      ),
    );
    pen.fillStyle = ink;
    pen.font = 'small-caps 38px Baskerville, Palatino, Georgia';
    pen.fillText(local ? 'The River Valley' : 'Five Town Councils', 720, 71);
    pen.font = 'italic 17px Baskerville, Palatino, Georgia';
    pen.fillText(
      job
        ? job.title
        : `${season(info.tick, info)}   ·   One vote per town · Select a council to negotiate`,
      720,
      94,
    );
    pen.restore();
  }
  const written = (point: Point) => opacity > 0 && plate.at(east(point), south(point)) >= 0;
  function contains(site: Intel['seats'][number], point: Point) {
    const down = south(point) - south(site);
    const across = east(point) - east(site);
    return (
      (Math.abs(across) < 30 && down >= -37 && down <= 12) ||
      (across >= -4 &&
        across <= (site.guard === 'neutral' ? 40 : 17) &&
        down >= -61 &&
        down <= -34) ||
      (Math.abs(east(point) - nameX(site)) < 62 && down >= 12 && down < 36)
    );
  }
  return {
    paper: plate.paper,
    home: stitch.home,
    reveal,
    draw,
    pick,
    position,
    project,
    locate,
    written,
    contains,
    active: () => opacity > 0,
  };
}
