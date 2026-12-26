import type { Senses } from '../brain';
// Land: the route preview uses the same terrain as the referee.
import { drawWild } from './year-wild';
// Relics: reach the wilds on both maps and show treasures through fog.
import { carries, wildLimit } from '../sim/relics';
import { bearerLight, drawRuins } from './year-relics';
import { clamp } from '../sim/data';
import {
  ford,
  keeps,
  march,
  mills,
  point,
  SEASON,
  THAW,
  YEAR_VERSION,
  type Year,
} from '../sim/year';
import type { Owner, Pos } from '../sim/types';
import { baseKinds, healthPercent, type Troop } from '../sim/troops';
import type { EventView } from '../ui/year-events';
import { glow, landscape, line, oval, px, py, shape, type Ink } from './year-land';
import { YearValley } from './year-valley';
// Heroes
import { drawHeroes } from './year-heroes';
// Ashen
import { drawAshen } from './year-ashen';
import { ashRules } from '../sim/ashen';
import { hamlet } from './year-village';
import { keepWorks } from './year-keep';
import { inRain } from '../sim/world';
import { parleyRules } from '../sim/parley';
import { weatherBand, worldActors } from './year-world';
// houses
import { housesDraw } from './year-houses';
// siege
import { drawSiege } from './year-siege';
import { groundDelta, height, pickGround, project, spreadRanks, tiltedPlane } from './year-camera';

const colors = { player: '#72edf0', enemy: '#ff8167', neutral: '#ffe1a2' };
function banner(ink: Ink, pos: Pos, owner: Owner, time: number, height: number) {
  const x = px(pos),
    y = py(pos) - height;
  const wind = Math.sin(time * 4 + x) * 3;
  line(ink, '#26242a', 2, x, y + 30, x, y - 1);
  shape(
    ink,
    colors[owner],
    x,
    y,
    x + 14,
    y + wind,
    x + 26,
    y + wind - 1,
    x + 20,
    y + 6 + wind,
    x + 26,
    y + 12 + wind,
    x + 12,
    y + 12 + wind,
    x,
    y + 12,
  );
  shape(ink, '#151e29', x + 7, y + 2, x + 11, y + 6, x + 7, y + 10, x + 3, y + 6);
  for (let index = 0; index < 5; index++) {
    const age = (time * 0.35 + index / 5 + x + 1000) % 1;
    oval(
      ink,
      x - 16 + age * 19 + wind,
      y + 29 - age * 60,
      3 + age * 7,
      4 + age * 7,
      `rgba(219,221,205,${(1 - age) * 0.25})`,
    );
  }
  for (const sign of [-1, 1]) {
    glow(ink, x + sign * 13, py(pos) - 3, 14 + wind, '#ff9a2bb0');
    oval(ink, x + sign * 13, py(pos) - 4, 1.8, 3, '#fff2ac');
  }
}
function squad(
  ink: Ink,
  x: number,
  y: number,
  kind: number,
  hp: number,
  owner: Owner,
  selected: boolean,
  step: number,
  models?: HTMLCanvasElement,
  detail = false,
  motion = false,
  fighting = false,
  reverse = false,
) {
  const friendly = owner === 'player';
  const color = colors[owner];
  if (selected) {
    oval(ink, x, y, 19, 12, '#39ebff44');
    ink.strokeStyle = '#fff4bb';
    ink.lineWidth = 2;
    ink.stroke();
  }
  if (models) {
    oval(ink, x, y + 1, 17, 9, detail ? '#17263570' : friendly ? '#115b61a6' : '#902d21bd');
    ink.strokeStyle = color;
    ink.lineWidth = 1.5;
    if (!detail || selected) ink.stroke();
    const number =
      kind === 1 || kind === 2 || baseKinds[kind] === 'ram' || baseKinds[kind] === 'scout' ? 1 : 3;
    const size = number === 1 ? (detail ? 67 : 51) : detail ? 51 : 34;
    for (let index = 0; index < number; index++) {
      const left = x + (index - (number - 1) / 2) * (detail ? 16 : 11);
      const base = y + Math.sin(step + index) * 1.4 + (index === 1 ? 4 : -2);
      const frame = fighting
        ? 4 + (Math.floor(step + index) % 2)
        : motion || kind === 2
          ? Math.floor(step + index) % 4
          : 0;
      ink.save();
      ink.translate(left, base);
      if (reverse) ink.scale(-1, 1);
      ink.drawImage(
        models,
        kind * 128,
        (friendly ? 0 : 128) + frame * 256,
        128,
        128,
        -size / 2,
        -size * 0.72,
        size,
        size,
      );
      if (kind === 3) {
        ink.scale(size / 51, size / 51);
        const reach = fighting ? 25 : 9;
        const tip = fighting ? -9 : -29;
        line(ink, '#472f22', 2.6, -5, -8, reach, tip);
        line(ink, '#ffdf94', 1.1, -5, -9, reach, tip - 1);
        shape(ink, '#fff4cf', reach - 2, tip - 2, reach + 3, tip - 4, reach + 1, tip + 2);
        if (!fighting) shape(ink, color, 7, -26, -5, -24, 5, -20);
      }
      ink.restore();
    }
  } else
    for (let index = 0; index < 3; index++) {
      const left = x + (index - 1) * 9,
        base = y + (index === 1 ? 5 : -2) + Math.sin(step + index) * 1.2;
      oval(ink, left, base, 7, 3, '#102023ac');
      shape(
        ink,
        '#132331',
        left - 6,
        base,
        left - 3,
        base - 12,
        left + 3,
        base - 12,
        left + 6,
        base,
      );
      shape(ink, color, left - 4, base - 2, left, base - 13, left + 4, base - 2, left, base - 4);
      if (kind === 2) {
        for (const sign of [-1, 1])
          shape(
            ink,
            '#fff7b0',
            left,
            base - 7,
            left + sign * 8,
            base - 13 + Math.cos(step) * 4,
            left + sign * 6,
            base - 4,
          );
      } else if (kind === 1) {
        oval(ink, left + 4, base - 8, 4, 5, '#c36632');
        oval(ink, left + 3, base - 10, 2, 2, '#fff073');
      } else if (kind === 3) line(ink, '#fff4ce', 1.6, left - 3, base, left + 7, base - 24);
      else {
        oval(ink, left - 3, base - 5, 4, 5, '#7d603c');
        line(ink, '#ffe4af', 1, left - 6, base - 8, left, base - 8);
      }
      oval(ink, left, base - 13, 4, 4, '#252833');
      oval(ink, left - 0.7, base - 14, 3.4, 2.6, '#e2cb94');
    }
  if (detail) y -= 10;
  ink.fillStyle = '#111d22';
  ink.fillRect(x - 13, y - 25, 26, 5);
  ink.fillStyle = hp < 25 ? '#ffb03b' : color;
  ink.fillRect(x - 12, y - 24, (24 * hp) / 100, 3);
  if (!friendly) shape(ink, color, x - 4, y - 30, x + 4, y - 30, x, y - 26);
}

export class YearField {
  private ink: Ink;
  private fog = document.createElement('canvas');
  private maps: HTMLCanvasElement[] = [];
  private valley: YearValley;
  private center = { x: -26, z: -2 };
  private target = point(this.center);
  private zoom = 1.43;
  private wanted = this.zoom;
  private scale = 1;
  private old = new Map<string, Pos>();
  private routes = new Map<string, { path: Path2D; board: Path2D; seconds: number }>();
  private marker?: { pos: Pos; at: number };
  private weather = 0;
  private trails: (Pos & { tick: number; angle: number })[] = [];
  private fallen: (Pos & { tick: number; kind: number; friendly: boolean })[] = [];
  private impact = -1;
  private poses = new Map<
    string,
    { x: number; y: number; label?: { top: number; width: number } }
  >();
  shake = true;
  private readonly edge: number;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(
    readonly canvas: HTMLCanvasElement,
    info: Senses,
  ) {
    this.ink = canvas.getContext('2d', { alpha: false })!;
    this.valley = new YearValley(info);
    this.edge = info.relics ? wildLimit : info.ashen ? ashRules.limit : 30;
    this.fog.width = 840;
    this.fog.height = 496;
    this.update(info);
    this.resize();
  }
  icons() {
    const row = document.createElement('canvas');
    row.width = this.valley.soldiers.width;
    row.height = 128;
    row.getContext('2d')!.drawImage(this.valley.soldiers, 0, 0);
    return row.toDataURL();
  }
  resize() {
    const density = Math.min(devicePixelRatio, 1.5);
    this.canvas.width = Math.round(innerWidth * density);
    this.canvas.height = Math.round(innerHeight * density);
  }
  reset() {
    this.center = { x: -26, z: -2 };
    this.target = point(this.center);
    this.zoom = this.wanted = 1.43;
    this.marker = undefined;
    this.weather = 0;
    this.trails = [];
    this.fallen = [];
    this.impact = -1;
  }
  update(info: Senses, previous?: Senses) {
    const map = info.relics?.items.find((item) => item.id === 'map')?.holder;
    this.routes.clear();
    for (const unit of info.own) {
      const cursor = { ...unit };
      const path = new Path2D();
      const board = new Path2D();
      const start = project(cursor, false, height(cursor.x, cursor.z));
      path.moveTo(start.x, start.y);
      board.moveTo(px(cursor), py(cursor));
      let seconds = 0;
      while (seconds < SEASON && (cursor.x !== unit.goal.x || cursor.z !== unit.goal.z)) {
        seconds++;
        Object.assign(
          cursor,
          march(
            cursor,
            unit.goal,
            info.tick + seconds,
            YEAR_VERSION,
            info.bridge,
            inRain(info.world?.rain, cursor, info.tick + seconds),
            (info.realm.captains?.[unit.army].routUntil ?? 0) > info.tick + seconds,
            carries(map, unit),
            info.land,
          ),
        );
        const step = project(cursor, false, height(cursor.x, cursor.z));
        path.lineTo(step.x, step.y);
        board.lineTo(px(cursor), py(cursor));
      }
      if (seconds) this.routes.set(unit.id, { path, board, seconds });
    }
    if (previous?.tick !== info.tick) this.old.clear();
    this.trails = this.trails.filter(
      (step) => info.tick >= step.tick && info.tick - step.tick < 14,
    );
    this.fallen = this.fallen.filter(
      (body) => info.tick >= body.tick && info.tick - body.tick < 10,
    );
    if (previous && previous.tick === info.tick - 1) {
      const visible = [...info.own, ...info.foes];
      for (const unit of [...previous.own, ...previous.foes]) {
        this.old.set(unit.id, point(unit));
        const next = visible.find((item) => item.id === unit.id);
        if (
          info.tick >= 960 &&
          unit.kind !== 'moth' &&
          next &&
          (next.x !== unit.x || next.z !== unit.z)
        ) {
          const start = project(unit);
          const end = project(next);
          const angle = Math.atan2(end.y - start.y, end.x - start.x);
          this.trails.push({ ...point(unit), tick: info.tick, angle });
        }
        if (
          !next &&
          ('army' in unit ||
            info.shots.some((shot) => shot.fell && shot.to.x === unit.x && shot.to.z === unit.z))
        ) {
          this.impact = info.tick;
          this.fallen.push({
            ...point(unit),
            tick: info.tick,
            kind: baseKinds.indexOf(unit.kind),
            friendly: 'army' in unit,
          });
        }
      }
    }
    const mist = this.fog.getContext('2d')!;
    mist.setTransform(0.4, 0, 0, 0.4, 420, 248);
    mist.globalCompositeOperation = 'source-over';
    mist.clearRect(-1050, -620, 2100, 1240);
    mist.fillStyle = info.tick >= 960 ? '#25476a43' : info.tick >= 480 ? '#35253661' : '#091626a3';
    mist.fillRect(-1050, -620, 2100, 1240);
    mist.globalCompositeOperation = 'destination-out';
    for (const eye of info.view) {
      const x = px(eye),
        y = py(eye),
        radius = eye.radius * 14;
      const edge = mist.createRadialGradient(x, y, radius * 0.67, x, y, radius);
      edge.addColorStop(0, 'black');
      edge.addColorStop(1, 'transparent');
      oval(mist, x, y, radius, (radius * 12) / 14, edge);
    }
  }
  travelTime(ids: string[]) {
    return Math.max(0, ...ids.map((id) => this.routes.get(id)?.seconds ?? 0));
  }
  focus(pos?: Pos, zoom = 1.38) {
    this.wanted = pos ? zoom : 1;
    this.target = pos ? point(pos) : { x: 0, z: 0 };
  }
  pan(dx: number, dy: number) {
    const delta = groundDelta(dx / this.scale, dy / this.scale, this.zoom <= 1.08);
    this.target.x = clamp(this.target.x - delta.x, -54, 54);
    this.target.z = clamp(this.target.z - delta.z, 3 - this.edge, this.edge - 3);
  }
  wheel(amount: number) {
    this.wanted = clamp(this.wanted - amount * 0.001, 0.94, 2.8);
    if (this.wanted <= 1.04) this.target = { x: 0, z: 0 };
  }
  mark(pos: Pos) {
    this.marker = { pos: point(pos), at: performance.now() };
  }
  screen(pos: Pos) {
    const board = this.zoom <= 1.08;
    const target = project(pos, board, height(pos.x, pos.z));
    const origin = project(this.center, board);
    return {
      x: innerWidth / 2 + (target.x - origin.x) * this.scale,
      y: innerHeight * 0.48 + (target.y - origin.y) * this.scale,
    };
  }
  labelOffset(pos: Pos, nearControls: boolean) {
    const keep = pos === keeps.player || pos === keeps.enemy;
    const depth = this.zoom <= 1.08 ? 1 : this.scale;
    if (nearControls) return -(keep ? 108 : 78) * depth - 30;
    return (keep ? 82 : 22) * depth;
  }
  onTown(seat: Pos, left: number, top: number) {
    const anchor = this.screen(seat);
    return Math.hypot((left - anchor.x) / this.scale, (top - anchor.y) / this.scale + 21) < 40;
  }
  onVillage(site: Pos, left: number, top: number) {
    const anchor = this.screen(site);
    const across = (left - anchor.x) / this.scale;
    const down = (top - anchor.y) / this.scale;
    return Math.hypot((across - 4) / 58, (down - 2) / 34) <= 1;
  }
  squadScreen(id: string) {
    const pose = this.poses.get(id);
    return pose && { x: pose.x, y: pose.y - this.scale * 9 };
  }
  pick<Unit extends Senses['foes'][number]>(units: Unit[], left: number, top: number) {
    let closest = Infinity;
    let chosen: Unit | undefined;
    for (const unit of units) {
      const pose = this.poses.get(unit.id);
      if (pose?.label) {
        const depth = (top - pose.y) / this.scale - pose.label.top;
        if (
          depth >= 0 &&
          depth <= 20 &&
          Math.abs(left - pose.x) <= (pose.label.width * this.scale) / 2
        )
          return unit;
      }
      const pos = pose ?? this.screen(unit);
      const gap = Math.hypot(left - pos.x, top - pos.y + this.scale * 9);
      if (gap < Math.max(12, this.scale * 21) && gap < closest) {
        chosen = unit;
        closest = gap;
      }
    }
    return chosen;
  }
  at(x: number, y: number) {
    const board = this.zoom <= 1.08;
    const origin = project(this.center, board);
    const pos = pickGround(
      origin.x + (x - innerWidth / 2) / this.scale,
      origin.y + (y - innerHeight * 0.48) / this.scale,
      board,
    );
    return {
      x: clamp(pos.x, -58, 58),
      z: clamp(pos.z, -this.edge, this.edge),
    };
  }
  /** Where the camera looks, in projected pixels, for layers drawn over the field. */
  look() {
    const board = this.zoom <= 1.08;
    const origin = project(this.center, board);
    return { x: origin.x, y: origin.y, scale: this.scale, board };
  }

  draw(
    info: Senses,
    selected: string[],
    now: number,
    dt: number,
    alpha: number,
    ceremony: boolean,
    event?: EventView,
  ) {
    const ink = this.ink,
      time = this.reduced ? 0 : now / 1000;
    const amount = this.reduced ? 1 : 1 - Math.exp(-dt * (ceremony ? 3 : 6));
    this.zoom += (this.wanted - this.zoom) * amount;
    this.scale = Math.max(0.46, Math.min(innerWidth / 1700, innerHeight / 955)) * this.zoom;
    if (info.relics && this.zoom <= 1.08)
      this.scale = Math.min(this.scale, (innerHeight / 1570) * this.zoom);
    this.center.x += (this.target.x - this.center.x) * amount;
    this.center.z += (this.target.z - this.center.z) * amount;
    const density = this.canvas.width / innerWidth;
    ink.setTransform(density, 0, 0, density, 0, 0);
    ink.fillStyle = info.tick >= 960 ? '#92afc4' : '#192c30';
    ink.fillRect(0, 0, innerWidth, innerHeight);
    ink.save();
    if (!this.reduced && this.shake && info.tick === this.impact && alpha < 0.42) {
      const strength = (0.42 - alpha) * 6;
      ink.translate(Math.sin(alpha * 90) * strength, Math.cos(alpha * 68) * strength);
    }
    ink.translate(innerWidth / 2, innerHeight * 0.48);
    ink.scale(this.scale, this.scale);
    const board = this.zoom <= 1.08;
    const origin = project(this.center, board);
    ink.translate(-origin.x, -origin.y);
    const stage = Math.min(2, Math.floor(info.tick / 480));
    this.weather = Math.min(stage, this.weather + dt * 0.36);
    if (stage - this.weather > 1) this.weather = stage - 1;
    if (board) {
      this.maps[stage] ??= landscape(info.seats, stage);
      ink.drawImage(this.maps[stage], -1050, -620);
    } else {
      const fixed = this.valley.draw(info, stage, this.center, this.scale);
      if (fixed)
        ink.drawImage(
          this.valley.backdrop,
          -this.valley.backdrop.width / 2,
          -this.valley.backdrop.height / 2,
        );
      else {
        ink.save();
        ink.translate(origin.x, origin.y);
        ink.scale(1 / this.scale, 1 / this.scale);
        ink.translate(-innerWidth / 2, -innerHeight * 0.48);
        ink.drawImage(this.valley.backdrop, 0, 0);
        ink.restore();
      }
    }
    ink.save();
    if (!board) ink.transform(...tiltedPlane);
    if (stage === 2 && this.weather < 2) {
      const edge = -620 + 1240 * (this.weather - 1);
      ink.fillStyle = '#22556a';
      for (const [start, end] of [
        [-620, -186],
        [-150, 150],
        [186, 620],
      ]) {
        const top = Math.max(start, edge);
        if (top < end) ink.fillRect(-30, top, 60, end - top);
      }
      glow(ink, 0, edge, 45, '#d8faffcf');
    }
    if (stage !== 2)
      for (let index = 0; index < 110; index++) {
        const y = ((index * 79 + time * 26) % 1000) - 500,
          x = Math.sin(index * 56) * (stage === 0 ? 25 : 12);
        if (!ford({ x: 0, z: y / 12 }))
          line(ink, '#c9f5eb83', 1, x, y, x + 1, y + 3 + (index % 11));
      }
    if (stage === 2) {
      ink.fillStyle = `rgba(236,246,255,${clamp((info.tick - 960) / 480, 0, 1) * 0.22})`;
      ink.fillRect(-1050, -620, 2100, 1240);
      if (this.weather >= 2) {
        for (let index = 0; index < 24; index++) {
          const depth = 41 * index - 492;
          const sparkle = (1 + Math.sin(time * 1.3 + index * 12.7)) / 2;
          const left = Math.sin(index * 31) * 21;
          glow(ink, left, depth, 3 + sparkle * 12, '#f2ffffb4');
          if (sparkle > 0.8) {
            const ray = (sparkle - 0.8) * 45;
            shape(
              ink,
              '#ffffffed',
              left - ray,
              depth,
              left - 1,
              depth - 1,
              left,
              depth - ray * 1.5,
              left + 1,
              depth - 1,
              left + ray,
              depth,
              left + 1,
              depth + 1,
              left,
              depth + ray * 1.5,
              left - 1,
              depth + 1,
            );
          }
        }
      }
    }
    if (info.bridge) {
      const depth = info.bridge.crossing * 12;
      const flood = event?.kind === 'flood';
      const closed = info.tick >= info.bridge.closes;
      if (closed) {
        ink.fillStyle = '#1a4956';
        ink.fillRect(-31, depth - 18, 62, 36);
        if (flood)
          for (const offset of [-10, 0, 10]) {
            const crest = depth + offset;
            line(ink, '#bbf4ff', 2, -24, crest, -12, crest - 4, 0, crest, 12, crest - 4, 24, crest);
          }
      }
      for (const sign of [-1, 1])
        glow(ink, sign * 32, depth, 29 + 5 * Math.sin(time * 6), flood ? '#67dfffe8' : '#ff6924e8');
      ink.fillStyle = '#fff1cd';
      ink.font = 'bold 16px system-ui';
      ink.textAlign = 'center';
      ink.fillText(
        info.bridge.opens > THAW
          ? 'Broken · Mend in Supplies'
          : `${closed ? (flood ? 'Flooded · Opens' : 'Opens') : flood ? 'Floods' : 'Burns'} in ${(closed ? info.bridge.opens : info.bridge.closes) - info.tick}s`,
        0,
        depth - 27,
      );
    }
    ink.restore();
    const upright = (pos: Pos) => {
      const projected = project(pos, board, height(pos.x, pos.z));
      return { x: projected.x / 14, z: projected.y / 12 };
    };
    for (const seat of info.seats) {
      const basePos = upright(seat);
      banner(ink, basePos, seat.oath, time, board ? 76 : 74);
      if (seat.id === info.realm.tower) {
        const left = px(basePos) - 53,
          base = py(basePos);
        ink.fillStyle = '#8b8171';
        ink.fillRect(left - 7, base - 33, 14, 33);
        shape(ink, '#356069', left - 13, base - 32, left, base - 51, left + 13, base - 32);
        glow(ink, left, base - 27, 16, '#8bffff');
      }
    }
    for (const side of ['player', 'enemy'] as const) {
      banner(ink, upright(keeps[side]), side, time, 102);
      glow(ink, px(upright(mills[side])), py(upright(mills[side])), 22, '#f9ae4899');
    }
    ink.save();
    if (!board) ink.transform(...tiltedPlane);
    if (!ceremony) ink.drawImage(this.fog, -1050, -620, 2100, 1240);
    if (info.world) weatherBand(ink, info.world, info.tick, time);
    const share = info.parley?.share;
    if (share) {
      const { radius } = parleyRules.share;
      ink.save();
      ink.setLineDash([9, 5]);
      ink.lineWidth = 2.5;
      for (const side of ['player', 'enemy'] as const) {
        const seat = info.seats.find((item) => item.id === share.courts[side])!;
        oval(ink, px(seat), py(seat), radius * 14, radius * 12, `${colors[side]}18`);
        ink.strokeStyle = colors[side];
        ink.stroke();
      }
      ink.restore();
    }
    if (stage === 2) {
      for (const hearth of [
        keeps.player,
        ...(info.realm.mill ? [mills.player] : []),
        ...info.seats.filter((seat) => seat.oath === 'player'),
      ]) {
        const radius = hearth === keeps.player ? 9 : hearth === mills.player ? 7 : 8;
        oval(ink, px(hearth), py(hearth), radius * 14, radius * 12, '#ef97261c');
        ink.strokeStyle = '#ffd18e80';
        ink.lineWidth = 1.8;
        ink.stroke();
        glow(ink, px(hearth), py(hearth), 43, '#ffb54395');
      }
    }
    ink.restore();
    if (info.land) drawWild(ink, info, time, board);
    if (info.realm.keep) {
      for (const side of ['player', 'enemy'] as const) {
        const spot = upright(keeps[side]);
        ink.save();
        ink.translate(px(spot), py(spot));
        keepWorks(ink, info, side === 'player', colors[side], !board);
        ink.restore();
      }
    }
    for (const village of info.villages ?? []) {
      const spot = upright(village);
      ink.save();
      ink.translate(px(spot), py(spot));
      hamlet(ink, village, info.tick, time, colors);
      ink.restore();
    }
    if (info.ashen) drawAshen(ink, info, upright, time);
    if (info.relics) drawRuins(ink, this.valley.ruins!, info.relics, upright, time, board);
    // siege
    if (info.siege) drawSiege(ink, info, upright, time);
    for (const footprint of board ? [] : this.trails) {
      const spot = upright(footprint);
      ink.save();
      ink.translate(px(spot), py(spot));
      ink.rotate(footprint.angle);
      ink.globalAlpha = 1 - (info.tick - footprint.tick) / 14;
      for (const side of [-1, 1]) {
        oval(ink, side * 2.2, side * 2.7, 2.6, 1.5, '#305775a8');
        oval(ink, side * 2.2, side * 2.7 + 1, 2.1, 0.6, '#f1ffffd4');
      }
      ink.restore();
    }
    for (const body of this.fallen) {
      const age = info.tick - body.tick + alpha;
      const spot = upright(body);
      ink.save();
      ink.globalAlpha = Math.min(1, (10 - age) / 3);
      ink.translate(px(spot), py(spot));
      ink.rotate((body.friendly ? -1 : 1) * Math.min(1, age * 2.5) * 1.62);
      ink.drawImage(
        this.valley.soldiers,
        body.kind * 128,
        body.friendly ? 0 : 128,
        128,
        128,
        -21,
        -30,
        42,
        42,
      );
      ink.restore();
    }
    ink.globalAlpha = 1;
    const badges: { x: number; top: number; width: number }[] = [];
    const overlaps = (left: number, top: number, width: number) =>
      badges.some(
        (badge) =>
          Math.abs(badge.x - left) < (badge.width + width) / 2 + 4 &&
          Math.abs(badge.top - top) < 25,
      );
    const marks = info.villages
      ? [...info.marks].sort((first, second) => second.tick - first.tick)
      : info.marks;
    for (const mark of ceremony ? [] : marks) {
      const x = px(upright(mark)),
        y = py(upright(mark));
      if (info.villages && overlaps(x, y - 11, 38)) continue;
      badges.push({ x, top: y - 11, width: 38 });
      ink.globalAlpha = 1 - (info.tick - mark.tick) / 45;
      oval(ink, x, y, 17, 11, '#fe906d47');
      ink.strokeStyle = '#f99d7e';
      ink.lineWidth = 2;
      ink.stroke();
      ink.textAlign = 'center';
      ink.font = 'bold 15px system-ui';
      ink.fillStyle = '#fff2cf';
      ink.fillText(`${info.tick - mark.tick}s`, x, y + 5);
      ink.globalAlpha = 1;
    }
    ink.save();
    ink.setLineDash([5, 7]);
    ink.lineDashOffset = -time * 14;
    ink.strokeStyle = '#fff6bcad';
    ink.lineWidth = 2;
    for (const id of selected) {
      const route = this.routes.get(id);
      if (route) ink.stroke(board ? route.board : route.path);
    }
    ink.restore();
    const visible = [...info.own, ...info.foes];
    if (event?.neutral) visible.push(event.neutral);
    this.poses.clear();
    const mix = this.reduced ? 1 : alpha;
    const close = this.zoom >= 1.7;
    const anchors = visible.map((unit) => {
      const prev = this.old.get(unit.id) ?? unit;
      const current = upright({
        x: prev.x + (unit.x - prev.x) * mix,
        z: prev.z + (unit.z - prev.z) * mix,
      });
      return { x: px(current), y: py(current) };
    });
    const ranks = board ? anchors : spreadRanks(anchors, close);
    const actors = visible.map((unit, index) => ({
      unit,
      prev: this.old.get(unit.id) ?? unit,
      rank: ranks[index],
    }));
    actors.sort((first, second) => first.rank.y - second.rank.y);
    const at = (pos: Pos, other: Pos) => pos.x === other.x && pos.z === other.z;
    const aim = (pos: Pos) => {
      const actor = actors.find(({ prev }) => at(pos, prev));
      return actor ? { x: actor.rank.x / 14, z: actor.rank.y / 12 } : upright(pos);
    };
    const named = new Set<string>();
    const labels: { text: string; x: number; top: number; width: number; color: string }[] = [];
    for (const { unit, prev, rank } of actors) {
      const hit = info.shots.find((shot) => at(shot.to, prev));
      const shot = info.shots.find((strike) => at(strike.from, prev));
      const bump =
        hit && !this.reduced
          ? Math.sin(clamp((mix - 0.18) * 3, 0, 1) * Math.PI) *
            8 *
            Math.sign(rank.x - px(aim(hit.from)))
          : 0;
      const x = rank.x + bump,
        y = rank.y;
      this.poses.set(unit.id, {
        x: innerWidth / 2 + (x - origin.x) * this.scale,
        y: innerHeight * 0.48 + (y - origin.y) * this.scale,
      });
      const moving = unit.x !== prev.x || unit.z !== prev.z;
      const direction = px(upright(unit)) - px(upright(prev));
      const fleeing =
        'stance' in unit
          ? unit.stance === 'back'
          : !!unit.captain?.fleeing ||
            !!unit.captain?.aside ||
            (moving && !!hit && direction * (x - px(aim(hit.from))) > 0);
      const facing = shot && !fleeing ? px(aim(shot.to)) - x : direction;
      if (moving && fleeing && !board) {
        for (let mote = 0; mote < 4; mote++) {
          const life = (time * 2.5 + mote / 4) % 1;
          ink.globalAlpha = (1 - life) * 0.48;
          oval(
            ink,
            x - Math.sign(direction) * 23 * life,
            y - 6 * life + Math.sin(7 * mote) * 5,
            3 + 5 * life,
            3 + 4 * life,
            stage === 2 ? '#ffffff' : '#f4d295',
          );
        }
        ink.globalAlpha = 1;
      }
      if (stage === 2 && !board) {
        oval(ink, x + 9, y - 2, 23, 6, '#3c628750');
        if (Math.abs(unit.x) < 2.5 && moving && unit.kind !== 'moth' && !ford(unit)) {
          oval(ink, x, y, 24, 12, '#deffffa6');
          line(ink, '#347da8', 1.3, x - 23, y - 4, x, y, x + 4, y + 6, x + 18, y + 9);
        }
      }
      const neutral = unit === event?.neutral;
      if (info.relics && !neutral) bearerLight(ink, info, unit, x, y, time);
      const swept = !this.reduced && info.land?.swept.includes(unit.id);
      if (swept) {
        ink.save();
        ink.translate(x, y - Math.sin(mix * Math.PI) * 13);
        ink.rotate(Math.PI * 2 * mix);
        ink.translate(-x, -y);
      }
      squad(
        ink,
        x,
        y,
        baseKinds.indexOf(unit.kind),
        healthPercent(unit),
        neutral ? 'neutral' : 'army' in unit ? 'player' : 'enemy',
        selected.includes(unit.id),
        time * (moving ? (fleeing ? 19 : 11) : 3),
        (board && !info.villages) || neutral ? undefined : this.valley.soldiers,
        close,
        moving,
        !fleeing && !!shot,
        'army' in unit ? facing < -0.3 : facing > 0.3,
      );
      if (swept) ink.restore();
      const ally = 'army' in unit && info.realm.captains?.[unit.army];
      const captain =
        'captain' in unit ? unit.captain : ally && ally.routUntil > info.tick ? ally : undefined;
      if (neutral || (captain && !named.has(captain.name))) {
        const label = captain
          ? `${captain.name} · ${'mood' in captain ? (captain.aside ? 'aside' : `${captain.mood}${captain.fleeing ? ' · fleeing' : ''}`) : 'fleeing'}`
          : event?.kind === 'bandits'
            ? 'Bandit camp'
            : 'Deserters';
        if (captain) named.add(captain.name);
        ink.font = 'bold 14px system-ui';
        ink.textAlign = 'center';
        const width = ink.measureText(label).width + 12;
        let top = y - (close ? 62 : 52);
        while (info.villages && overlaps(x, top, width)) top -= 25;
        badges.push({ x, top, width });
        this.poses.get(unit.id)!.label = { top: top - y, width };
        labels.push({
          text: label,
          x,
          top,
          width,
          color: ally ? colors.player : captain ? colors.enemy : colors.neutral,
        });
      }
      if (stage === 2 && !board) {
        const age = (time * 0.7 + Math.abs(x)) % 1;
        ink.globalAlpha = (1 - age) * 0.62;
        oval(ink, x + 6 + age * 9, y - 17 - age * 13, 2 + age * 5, 2 + age * 3, '#e9fbff');
        ink.globalAlpha = 1;
      }
    }
    if (info.heroes) drawHeroes(ink, info, upright, actors, time, mix);
    if (info.world) worldActors(ink, info.world, info.tick, time, upright);
    // houses
    if (info.houses) housesDraw(ink, info, time, upright);
    for (const shot of info.shots) {
      const shooter = actors.find(({ prev }) => at(shot.from, prev));
      this.shot({ ...shot, from: aim(shot.from), to: aim(shot.to) }, alpha, shooter?.unit.kind);
    }
    if (this.marker && now - this.marker.at < 1100) {
      const age = (now - this.marker.at) / 1100;
      ink.globalAlpha = 1 - age;
      const aim = upright(this.marker.pos);
      oval(ink, px(aim), py(aim), 10 + age * 40, 7 + age * 28, '#fff1ac55');
      ink.strokeStyle = '#ffe4a0';
      ink.lineWidth = 3;
      ink.stroke();
      ink.globalAlpha = 1;
    }
    for (const { text, x, top, width, color } of labels) {
      ink.font = 'bold 14px system-ui';
      ink.textAlign = 'center';
      ink.fillStyle = '#152427f5';
      ink.fillRect(x - width / 2, top, width, 20);
      ink.fillStyle = color;
      ink.fillText(text, x, top + 15);
    }
    ink.restore();
    if (event?.kind === 'fog' && event.running) {
      ink.fillStyle = '#bed6dd47';
      ink.fillRect(0, 0, innerWidth, innerHeight);
    }
    const storm = stage === 2 || info.tick >= 945;
    for (let index = 0; index < (storm ? 180 : 70); index++) {
      const drift = Math.sin(index * 729.21) * 0.5 + 0.5;
      const x =
        (innerWidth +
          (Math.sin(index * 91.73) + 1) * innerWidth * 47 +
          time * (storm ? 4 + drift * 9 : 43) +
          Math.sin(time * 0.61 + index) * 17) %
        innerWidth;
      const y =
        ((Math.cos(index * 417.1) + 1) * innerHeight * 53 +
          time * (storm ? 9 + drift * 25 : stage === 0 ? 188 : 9)) %
        innerHeight;
      if (storm || stage === 1)
        oval(ink, x, y, 0.7 + drift * 1.9, 0.7 + drift * 1.9, storm ? '#ffffffe0' : '#ffe68985');
      else line(ink, '#cfecef47', 1, x, y, x + 2, y + 9);
    }
    for (let bird = 0; bird < 7; bird++) {
      const x = ((time * 38 + bird * 22 + innerWidth * 0.31) % (innerWidth + 120)) - 60;
      const y =
        innerHeight * 0.27 + Math.sin(time * 0.56 + bird * 0.25) * 26 + Math.abs(bird - 3) * 11;
      const flap = Math.sin(time * 5 + bird) * 4;
      line(ink, '#0e1b1d', 1.8, x - 6, y + flap, x, y + 2, x + 7, y + flap);
    }
  }
  private shot(shot: Year['shots']['player'][number], alpha: number, kind?: Troop) {
    const ink = this.ink,
      x = px(shot.to),
      y = py(shot.to) - 7;
    if (shot.ram) {
      if (!shot.keepDamage) return;
      ink.save();
      ink.globalAlpha = Math.min(1, (1 - alpha) * 3);
      const pulse = this.reduced ? 0.5 : alpha;
      glow(ink, x, y, 75, '#ff702ade');
      ink.beginPath();
      ink.ellipse(x, y, 22 + 60 * pulse, 13 + 35 * pulse, 0, 0, 2 * Math.PI);
      ink.strokeStyle = '#ffcf77';
      ink.lineWidth = 5 * (1 - pulse);
      ink.stroke();
      ink.font = 'bold 18px system-ui';
      ink.textAlign = 'center';
      const label = `RAM −${Math.round(shot.keepDamage)}`;
      ink.lineWidth = 5;
      ink.strokeStyle = '#311812';
      ink.strokeText(label, x, y - 35 - pulse * 20);
      ink.fillStyle = '#fff1aa';
      ink.fillText(label, x, y - 35 - pulse * 20);
      ink.restore();
      return;
    }
    if (alpha < 0.32) {
      const ratio = Math.min(alpha * 5, 1);
      const sourceX = px(shot.from),
        sourceY = py(shot.from) - 10;
      const tip = sourceX + (x - sourceX) * ratio;
      const rise = sourceY + (y - sourceY) * ratio - 16 * Math.sin(Math.PI * ratio);
      ink.save();
      ink.translate(tip, rise);
      ink.rotate(Math.atan2(y - sourceY - 50 * Math.cos(Math.PI * ratio), x - sourceX));
      if (kind === 'kiln') {
        shape(ink, '#ff8821bd', -23, 0, 0, -4, 0, 4);
        glow(ink, 0, 0, 12, '#ff842a');
        oval(ink, 0, 0, 4, 4, '#fff6bf');
      } else if (kind === 'moth') {
        line(ink, colors[shot.side], 2, -17, 0, 0, 0);
        shape(ink, '#fffddd', -8, 0, 0, -3, 4, 0, 0, 3);
      } else {
        line(ink, '#563e30', 3, -18, 0, 0, 0);
        line(ink, '#ffdf93', 1.4, -20, 0, 0, 0);
        shape(ink, '#fff1bc', 3, 0, -4, -3, -4, 3);
      }
      ink.restore();
    }
    if (alpha < 0.18) return;
    const life = clamp((alpha - 0.13) * 1.5, 0, 1);
    ink.globalAlpha = 1 - life;
    glow(ink, x, y, shot.fell ? 55 : 19, '#ffa338bf');
    for (let index = 0; index < 8; index++) {
      oval(
        ink,
        x + Math.cos(index * 35) * life * 25,
        y - Math.sin(index) * life * 19,
        2 + life * 3,
        2 + life * 4,
        index % 2 ? '#ffdc98' : '#998667',
      );
    }
    ink.globalAlpha = 1;
  }
}
