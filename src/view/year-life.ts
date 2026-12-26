import type { Senses } from '../brain';
import type { Pos } from '../sim/types';
import { woodNames } from '../sim/land';
import { carries, shards } from '../sim/relics';
import { spyRules } from '../sim/spies';
import { WALL, ford, keeps, mills, river, woods } from '../sim/year';
import { height, project } from './year-camera';

// Night and day over the valley: dusk deepens late in each season into a short moonlit night lit by keeps,
// towns, villages, fires and torches, and the next season opens at dawn. Life in your part of the valley: carts carrying each village's goods home to your keep, villagers
// about your hamlets, smoke over your roofs, and birds crossing the sky. It reads named state and
// never changes the rules. Carts, villagers and chimneys show only your own side; war damage shows
// only what the field already shows. Your own spy walks the road to its target and crouches there while it
// reports; Veyra's spies are never drawn. A rumour sends purple rings out from the place it is about. Where
// a spy read her armies' marching orders, each goal is pinned on the map, dated and fading with the report.
// At night pale shades of the fallen stand on fresh battlefields and fade at dawn. While a side holds all three
// crown shards the sun darkens toward the reforging, with light gathering on the bearers; a duel draws a
// spotlight over its ring while both armies wait. Lightning comes down as a bolt with a white flash on the wood it
// strikes, and ash drifts up from blighted villages, pale and cold over those the Ashen hold.
// Where a squad falls in sight the ground stays trampled, with broken spears and crows, and slowly greens over;
// birds burst out of a wood when soldiers walk into it. A new season sweeps over the valley as a moving front
// (gold dust into summer, a snow squall into winter), and a court that swears an oath raises a column of light.
// Marching squads kick up dust (snow in winter) and splash where they wade the river.

/** Where the camera looks, as the field reports it. */
export type Look = { x: number; y: number; scale: number; board?: boolean };

type Cart = { from: Pos; to: Pos; load: string; start: number; length: number };
type Bird = { x: number; y: number; phase: number };
type Flock = { start: number; from: number; height: number; birds: Bird[]; speed: number };
/** Where a squad fell in sight: trampled ground and broken spears that fade back into grass. */
type Scar = { pos: Pos; tick: number; spears: number[]; crows: number[] };
/** Birds bursting up out of a wood when soldiers walk into it. */
type Burst = {
  wood: number;
  start: number;
  birds: Array<{ angle: number; speed: number; phase: number }>;
};

const LOADS = { farm: '#e2bd5a', wood: '#8a5a32', quarry: '#b9bcb6' } as const;
const TEAM = { player: '#70d9e2', enemy: '#e9654e' } as const;

export class Life {
  readonly canvas = document.createElement('canvas');
  private ink = this.canvas.getContext('2d')!;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private clock = 0;
  private last = 0;
  private carts: Cart[] = [];
  private next = new Map<string, number>();
  private flock?: Flock;
  private nextFlock = 6;
  private seenTick = -1;
  private tickAt = 0;
  private tickSpan = 1;
  private heard = '';
  private whisper?: { pos: Pos; name: string; start: number };
  private dark = document.createElement('canvas');
  private scars: Scar[] = [];
  private scarTick = -1;
  private bursts: Burst[] = [];
  private flushed = new Map<number, number>();
  private season = -1;
  private front?: { season: number; start: number };
  private oaths = new Map<string, string>();
  private fear = new Map<number, number>();
  private steps = new Map<string, Pos>();
  private stepTick = -1;
  private puffs: Array<{ pos: Pos; start: number; splash: boolean; drift: number }> = [];
  private ceremonies: Array<{ pos: Pos; side: 'player' | 'enemy'; start: number }> = [];
  private duel = 0;
  private duelAt?: Pos;
  private forged?: number;
  private bolts: Array<{
    wood: number;
    start: number;
    top: number;
    jag: number[];
    fork: number[];
  }> = [];
  private struck = new Set<string>();

  constructor(below: HTMLCanvasElement) {
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.style.pointerEvents = 'none';
    below.after(this.canvas);
  }

  private fit() {
    const density = Math.min(2, devicePixelRatio || 1);
    const width = Math.round(innerWidth * density),
      depth = Math.round(innerHeight * density);
    if (this.canvas.width !== width || this.canvas.height !== depth) {
      this.canvas.width = width;
      this.canvas.height = depth;
    }
    this.ink.setTransform(density, 0, 0, density, 0, 0);
  }

  draw(info: Senses, now: number, look: Look, paused: boolean) {
    const seconds = now / 1000;
    const dt = Math.min(0.1, Math.max(0, seconds - this.last));
    this.last = seconds;
    if (!paused && !this.reduced) this.clock += dt;
    const clock = this.clock;
    this.fit();
    const ink = this.ink;
    ink.clearRect(0, 0, innerWidth, innerHeight);
    const board = !!look.board;
    const zoom = look.scale;
    const screen = (pos: Pos, lift = 0) => {
      const point = project(pos, board, board ? 0 : height(pos.x, pos.z) + lift);
      return {
        x: innerWidth / 2 + (point.x - look.x) * zoom,
        y: innerHeight * 0.48 + (point.y - look.y) * zoom,
      };
    };
    const side = info.side;
    const home = keeps[side];
    const winter = info.tick >= 960;
    const villages = info.villages ?? [];

    // Night: a cool dark veil with holes of warm light. The last 80 seconds of a season darken into night;
    // seasons after the first open at dawn. Only the look changes: sight and rules are untouched.
    const day = info.tick % 480;
    const night =
      info.tick >= 1440
        ? 0
        : day >= 400
          ? Math.min(1, (day - 400) / 50)
          : info.tick >= 480 && day < 35
            ? 1 - day / 35
            : 0;
    const dawn = info.tick >= 480 && day < 60 ? Math.sin((day / 60) * Math.PI) : 0;
    if (night > 0.01) {
      const veil = this.dark;
      if (veil.width !== this.canvas.width || veil.height !== this.canvas.height) {
        veil.width = this.canvas.width;
        veil.height = this.canvas.height;
      }
      const shade = veil.getContext('2d')!;
      const density = this.canvas.width / innerWidth;
      shade.setTransform(density, 0, 0, density, 0, 0);
      shade.globalCompositeOperation = 'source-over';
      shade.clearRect(0, 0, innerWidth, innerHeight);
      shade.fillStyle = `rgba(9,16,38,${0.52 * night})`;
      shade.fillRect(0, 0, innerWidth, innerHeight);
      const lights: Array<[Pos, number, number]> = [
        [keeps.player, 9, 1],
        [keeps.enemy, 9, 1],
        [mills.player, 4, 0.8],
        [mills.enemy, 4, 0.8],
        ...info.seats.map((seat): [Pos, number, number] => [seat, 7, 0.9]),
        ...villages
          .filter((site) => site.owner !== 'neutral' || info.tick < site.burnedUntil)
          .map((site): [Pos, number, number] => [
            site,
            info.tick < site.burnedUntil ? 8 : 4.5,
            info.tick < site.burnedUntil ? 1 : 0.7,
          ]),
        ...info.own.map((unit): [Pos, number, number] => [unit, 3.2, 0.75]),
        ...info.foes.map((unit): [Pos, number, number] => [unit, 3.2, 0.75]),
      ];
      const unit = Math.max(0.6, zoom) * 9;
      shade.globalCompositeOperation = 'destination-out';
      for (const [pos, reach, strength] of lights) {
        const spot = screen(pos);
        const radius = reach * unit;
        if (
          spot.x < -radius ||
          spot.y < -radius ||
          spot.x > innerWidth + radius ||
          spot.y > innerHeight + radius
        )
          continue;
        const hole = shade.createRadialGradient(spot.x, spot.y, 0, spot.x, spot.y, radius);
        hole.addColorStop(0, `rgba(0,0,0,${strength})`);
        hole.addColorStop(0.55, `rgba(0,0,0,${strength * 0.55})`);
        hole.addColorStop(1, 'rgba(0,0,0,0)');
        shade.fillStyle = hole;
        shade.fillRect(spot.x - radius, spot.y - radius, radius * 2, radius * 2);
      }
      ink.drawImage(veil, 0, 0, innerWidth, innerHeight);
      // Warm lamplight where the light falls, flickering a little.
      for (const [pos, reach, strength] of lights) {
        const spot = screen(pos);
        const radius = reach * unit * 0.7;
        if (
          spot.x < -radius ||
          spot.y < -radius ||
          spot.x > innerWidth + radius ||
          spot.y > innerHeight + radius
        )
          continue;
        const flicker = this.reduced ? 1 : 0.9 + 0.1 * Math.sin(clock * 7 + pos.x * 1.3 + pos.z);
        const glow = ink.createRadialGradient(spot.x, spot.y, 0, spot.x, spot.y, radius);
        glow.addColorStop(0, `rgba(255,178,92,${0.2 * strength * night * flicker})`);
        glow.addColorStop(1, 'rgba(255,150,70,0)');
        ink.fillStyle = glow;
        ink.fillRect(spot.x - radius, spot.y - radius, radius * 2, radius * 2);
      }
    }
    if (dawn > 0.01) {
      const rise = ink.createLinearGradient(0, 0, innerWidth * 0.4, innerHeight);
      rise.addColorStop(0, `rgba(255,176,128,${0.16 * dawn})`);
      rise.addColorStop(1, `rgba(255,214,170,${0.04 * dawn})`);
      ink.fillStyle = rise;
      ink.fillRect(0, 0, innerWidth, innerHeight);
    }

    // Battle scars: every fall the field showed leaves trampled ground, broken spears and, while fresh, crows.
    if (info.tick < this.scarTick) this.scars = [];
    if (info.tick !== this.scarTick) {
      this.scarTick = info.tick;
      for (const shot of info.shots)
        if (
          shot.fell &&
          !this.scars.some(
            (scar) => Math.hypot(scar.pos.x - shot.to.x, scar.pos.z - shot.to.z) < 1.2,
          )
        )
          this.scars.push({
            pos: { x: shot.to.x, z: shot.to.z },
            tick: info.tick,
            spears: Array.from({ length: 3 }, () => Math.random() * Math.PI * 2),
            crows: Array.from(
              { length: 2 + Math.floor(Math.random() * 3) },
              () => Math.random() * Math.PI * 2,
            ),
          });
      this.scars = this.scars.filter((scar) => info.tick - scar.tick < 420).slice(-48);
    }
    for (const scar of this.scars) {
      const age = info.tick - scar.tick;
      const fade = Math.min(1, age / 3) * (1 - age / 420);
      const spot = screen(scar.pos);
      const reach = Math.max(0.7, zoom) * 15;
      if (
        spot.x < -reach * 3 ||
        spot.y < -reach * 3 ||
        spot.x > innerWidth + reach * 3 ||
        spot.y > innerHeight + reach * 3
      )
        continue;
      const ground = ink.createRadialGradient(spot.x, spot.y, 0, spot.x, spot.y, reach);
      ground.addColorStop(
        0,
        winter ? `rgba(120,118,112,${0.4 * fade})` : `rgba(74,52,30,${0.62 * fade})`,
      );
      ground.addColorStop(1, 'rgba(74,52,30,0)');
      ink.fillStyle = ground;
      ink.beginPath();
      ink.ellipse(spot.x, spot.y, reach, reach * 0.55, 0, 0, Math.PI * 2);
      ink.fill();
      ink.strokeStyle = `rgba(52,38,26,${0.85 * fade})`;
      ink.lineWidth = Math.max(1.3, zoom * 1.1);
      for (const [index, angle] of scar.spears.entries()) {
        const base = {
          x: spot.x + Math.cos(angle) * reach * 0.45,
          y: spot.y + Math.sin(angle) * reach * 0.22,
        };
        const lean = angle + index;
        ink.beginPath();
        ink.moveTo(base.x, base.y);
        ink.lineTo(
          base.x + Math.cos(lean) * reach * 0.5,
          base.y - Math.abs(Math.sin(lean)) * reach * 0.5 - 3,
        );
        ink.stroke();
      }
      if (age < 150 && !winter) {
        // Crows wheel over a fresh field and drift off as it ages.
        ink.strokeStyle = `rgba(18,18,22,${0.8 * (1 - age / 150)})`;
        ink.lineWidth = 1.3;
        for (const [index, phase] of scar.crows.entries()) {
          const turn = clock * (0.7 + index * 0.13) + phase;
          const x = spot.x + Math.cos(turn) * reach * (0.9 + index * 0.2);
          const y = spot.y - reach * (1.6 + index * 0.25) + Math.sin(turn) * reach * 0.35;
          const flap = Math.sin(clock * 9 + phase) * 2.5;
          ink.beginPath();
          ink.moveTo(x - 4, y - flap);
          ink.quadraticCurveTo(x - 1.5, y - 1.5, x, y);
          ink.quadraticCurveTo(x + 1.5, y - 1.5, x + 4, y - flap);
          ink.stroke();
        }
      }
    }

    // The fallen stand where they fell: at night pale shades rise over fresh battlefields, each holding a
    // spear upright, and they fade at dawn and as the field greens over.
    if (night > 0.2)
      for (const scar of this.scars) {
        const age = info.tick - scar.tick;
        if (age < 20) continue;
        const spot = screen(scar.pos);
        const reach = Math.max(0.7, zoom) * 15;
        if (
          spot.x < -reach ||
          spot.y < -reach ||
          spot.x > innerWidth + reach ||
          spot.y > innerHeight + reach * 2
        )
          continue;
        const strength = ((night - 0.2) / 0.8) * (1 - age / 420);
        const tall = Math.max(13, zoom * 12);
        const mist = ink.createRadialGradient(spot.x, spot.y, 0, spot.x, spot.y, reach * 1.3);
        mist.addColorStop(0, `rgba(150,200,240,${0.16 * strength})`);
        mist.addColorStop(1, 'rgba(150,200,240,0)');
        ink.fillStyle = mist;
        ink.beginPath();
        ink.ellipse(spot.x, spot.y, reach * 1.3, reach * 0.7, 0, 0, Math.PI * 2);
        ink.fill();
        for (const [index, angle] of scar.crows.entries()) {
          const sway = this.reduced ? 0 : Math.sin(clock * 0.8 + angle * 3) * 2;
          const rise = this.reduced ? 0 : (Math.sin(clock * 0.5 + angle) + 1) * 1.6;
          const x = spot.x + Math.cos(angle) * reach * 0.6 + sway;
          const y = spot.y + Math.sin(angle) * reach * 0.25 - rise;
          const flicker = this.reduced ? 1 : 0.75 + 0.25 * Math.sin(clock * 3 + index * 1.7);
          const glow = ink.createRadialGradient(
            x,
            y - tall * 0.6,
            0,
            x,
            y - tall * 0.6,
            tall * 1.5,
          );
          glow.addColorStop(0, `rgba(170,220,255,${0.36 * strength * flicker})`);
          glow.addColorStop(1, 'rgba(170,220,255,0)');
          ink.fillStyle = glow;
          ink.fillRect(x - tall * 1.5, y - tall * 2.1, tall * 3, tall * 3);
          ink.fillStyle = `rgba(214,240,255,${0.72 * strength * flicker})`;
          ink.beginPath();
          ink.arc(x, y - tall, tall * 0.17, 0, Math.PI * 2);
          ink.moveTo(x - tall * 0.2, y - tall * 0.8);
          ink.quadraticCurveTo(x - tall * 0.36, y - tall * 0.1, x - tall * 0.3, y);
          ink.lineTo(x + tall * 0.3, y);
          ink.quadraticCurveTo(x + tall * 0.36, y - tall * 0.1, x + tall * 0.2, y - tall * 0.8);
          ink.closePath();
          ink.fill();
          ink.strokeStyle = `rgba(214,240,255,${0.66 * strength * flicker})`;
          ink.lineWidth = 1;
          ink.beginPath();
          ink.moveTo(x + tall * 0.36, y);
          ink.lineTo(x + tall * 0.36, y - tall * 1.45);
          ink.stroke();
        }
      }

    // Dust behind marching squads, snow spray in winter, and splashes where they wade the river.
    if (info.tick < this.stepTick) this.steps.clear();
    if (info.tick !== this.stepTick) {
      this.stepTick = info.tick;
      const seen = new Set<string>();
      for (const unit of [...info.own, ...info.foes]) {
        seen.add(unit.id);
        const before = this.steps.get(unit.id);
        if (before && Math.hypot(unit.x - before.x, unit.z - before.z) > 0.25)
          for (let index = 0; index < 2; index++)
            this.puffs.push({
              pos: {
                x: before.x + (unit.x - before.x) * index * 0.5,
                z: before.z + (unit.z - before.z) * index * 0.5,
              },
              start: clock + index * 0.3,
              splash: river(before) && !ford(before) && !winter,
              drift: Math.random() * Math.PI * 2,
            });
        this.steps.set(unit.id, { x: unit.x, z: unit.z });
      }
      for (const id of this.steps.keys()) if (!seen.has(id)) this.steps.delete(id);
      this.puffs = this.puffs.slice(-160);
    }
    this.puffs = this.puffs.filter((puff) => clock - puff.start < 1.8);
    for (const puff of this.puffs) {
      const time = clock - puff.start;
      if (time < 0) continue;
      const spot = screen(puff.pos);
      const size = Math.max(0.7, zoom);
      if (puff.splash) {
        ink.strokeStyle = `rgba(226,244,255,${0.45 * (1 - time / 1.8)})`;
        ink.lineWidth = 1.2;
        ink.beginPath();
        ink.ellipse(
          spot.x,
          spot.y,
          (3 + time * 12) * size,
          (1.5 + time * 6) * size,
          0,
          0,
          Math.PI * 2,
        );
        ink.stroke();
        continue;
      }
      const grow = (4 + time * 10) * size;
      ink.fillStyle = winter
        ? `rgba(240,246,252,${0.35 * (1 - time / 1.8)})`
        : `rgba(188,160,112,${0.28 * (1 - time / 1.8)})`;
      ink.beginPath();
      ink.ellipse(
        spot.x + Math.cos(puff.drift) * time * 5,
        spot.y - time * 6 * size,
        grow,
        grow * 0.55,
        0,
        0,
        Math.PI * 2,
      );
      ink.fill();
    }

    // Birds burst out of a wood when soldiers walk in, at most once a minute per wood.
    if (!paused)
      for (const [index, wood] of woods.entries()) {
        if (clock - (this.flushed.get(index) ?? -99) < 60) continue;
        const near = [...info.own, ...info.foes].some(
          (unit) => Math.hypot(unit.x - wood.x, unit.z - wood.z) < 5.5,
        );
        if (!near) continue;
        this.flushed.set(index, clock);
        this.bursts.push({
          wood: index,
          start: clock,
          birds: Array.from({ length: 9 + Math.floor(Math.random() * 7) }, () => ({
            angle: -Math.PI / 2 + (Math.random() - 0.5) * 2.2,
            speed: 50 + Math.random() * 70,
            phase: Math.random() * 6,
          })),
        });
      }
    this.bursts = this.bursts.filter((burst) => clock - burst.start < 3.5);
    for (const burst of this.bursts) {
      const time = clock - burst.start;
      const from = screen(woods[burst.wood], 2);
      ink.strokeStyle = `rgba(30,32,30,${0.85 * (1 - time / 3.5)})`;
      ink.lineWidth = 1.3;
      for (const bird of burst.birds) {
        const travel = bird.speed * time * Math.max(0.7, zoom * 0.6);
        const x = from.x + Math.cos(bird.angle) * travel;
        const y = from.y + Math.sin(bird.angle) * travel - time * time * 6;
        const flap = Math.sin(clock * 14 + bird.phase) * 3;
        ink.beginPath();
        ink.moveTo(x - 4.5, y - flap);
        ink.quadraticCurveTo(x - 1.5, y - 2, x, y);
        ink.quadraticCurveTo(x + 1.5, y - 2, x + 4.5, y - flap);
        ink.stroke();
      }
    }

    // The season front: when a season turns, its weather sweeps across the screen from the west.
    const season = Math.min(2, Math.floor(info.tick / 480));
    if (this.season >= 0 && season > this.season) this.front = { season, start: clock };
    if (season < this.season) this.front = undefined;
    this.season = season;
    if (this.front && !this.reduced) {
      const time = clock - this.front.start;
      if (time > 7) this.front = undefined;
      else {
        const edge = -innerWidth * 0.3 + (time / 5) * innerWidth * 1.6;
        const snow = this.front.season === 2;
        const band = ink.createLinearGradient(edge - 340, 0, edge + 60, 0);
        band.addColorStop(0, 'rgba(0,0,0,0)');
        band.addColorStop(0.75, snow ? 'rgba(226,240,255,0.22)' : 'rgba(255,214,120,0.2)');
        band.addColorStop(1, 'rgba(0,0,0,0)');
        ink.fillStyle = band;
        ink.fillRect(edge - 340, 0, 400, innerHeight);
        for (let index = 0; index < 140; index++) {
          const seed = Math.sin(index * 91.7) * 43758.5;
          const lane = seed - Math.floor(seed);
          const drift = (Math.sin(index * 12.9) + 1) / 2;
          const x = edge - drift * 300 + Math.sin(clock * 2 + index) * 12;
          const y =
            ((lane * innerHeight + clock * (snow ? 90 : 25) * (0.5 + drift)) % (innerHeight + 40)) -
            20;
          ink.fillStyle = snow
            ? `rgba(246,250,255,${0.85 * (1 - drift * 0.6)})`
            : `rgba(255,${200 + Math.round(drift * 40)},110,${0.8 * (1 - drift * 0.6)})`;
          ink.beginPath();
          ink.arc(x, y, snow ? 1.6 + drift * 1.8 : 1.1 + drift * 1.2, 0, Math.PI * 2);
          ink.fill();
        }
        const title = Math.max(0, Math.min(1, time / 0.8, (6 - time) / 1.5));
        if (title > 0) {
          ink.save();
          const middle = innerHeight * 0.4;
          const shade = ink.createLinearGradient(0, middle - 80, 0, middle + 60);
          shade.addColorStop(0, 'rgba(10,16,22,0)');
          shade.addColorStop(0.5, `rgba(10,16,22,${0.45 * title})`);
          shade.addColorStop(1, 'rgba(10,16,22,0)');
          ink.fillStyle = shade;
          ink.fillRect(0, middle - 80, innerWidth, 140);
          ink.textAlign = 'center';
          ink.font = `italic 600 ${Math.round(Math.min(64, innerWidth / 20))}px Georgia, 'Times New Roman', serif`;
          ink.shadowColor = 'rgba(8,14,20,0.75)';
          ink.shadowBlur = 18;
          ink.fillStyle = snow
            ? `rgba(236,246,255,${0.9 * title})`
            : `rgba(255,226,160,${0.9 * title})`;
          ink.fillText(snow ? 'Winter' : 'Summer', innerWidth / 2, middle);
          ink.font = `500 ${Math.round(Math.min(18, innerWidth / 70))}px Georgia, 'Times New Roman', serif`;
          ink.fillText(
            snow
              ? 'The river freezes. Armies need fire and shelter.'
              : 'The river opens and the harvest doubles.',
            innerWidth / 2,
            middle + 34,
          );
          ink.restore();
        }
      }
    }

    // Oath ceremonies: a court that swears to a side raises a column of light in that side's colour.
    for (const seat of info.seats) {
      const before = this.oaths.get(seat.id);
      if (
        before !== undefined &&
        before !== seat.oath &&
        (seat.oath === 'player' || seat.oath === 'enemy')
      )
        this.ceremonies.push({ pos: { x: seat.x, z: seat.z }, side: seat.oath, start: clock });
      this.oaths.set(seat.id, seat.oath);
    }
    this.ceremonies = this.ceremonies.filter((rite) => clock - rite.start < 4.5);
    for (const rite of this.ceremonies) {
      const time = clock - rite.start;
      const strength = Math.min(1, time / 0.4) * Math.max(0, 1 - (time - 2.5) / 2);
      const base = screen(rite.pos);
      const color = rite.side === 'player' ? [112, 217, 226] : [233, 101, 78];
      const tint = (alpha: number) => `rgba(${color[0]},${color[1]},${color[2]},${alpha})`;
      const tall = Math.min(innerHeight * 0.45, 260 * Math.max(0.7, zoom));
      const beam = ink.createLinearGradient(0, base.y, 0, base.y - tall);
      beam.addColorStop(0, tint(0.55 * strength));
      beam.addColorStop(1, tint(0));
      ink.fillStyle = beam;
      const wide = 18 * Math.max(0.7, zoom);
      ink.fillRect(base.x - wide / 2, base.y - tall, wide, tall);
      ink.strokeStyle = tint(0.7 * strength * Math.max(0, 1 - time / 2.2));
      ink.lineWidth = 2;
      ink.beginPath();
      const ring = 10 + time * 70 * Math.max(0.7, zoom);
      ink.ellipse(base.x, base.y, ring, ring * 0.5, 0, 0, Math.PI * 2);
      ink.stroke();
      for (let index = 0; index < 16; index++) {
        const turn = index * 0.39 + time * 2.4;
        const rise = ((time * 90 + index * 23) % tall) * 0.9;
        ink.fillStyle = tint(0.9 * strength * (1 - rise / tall));
        ink.beginPath();
        ink.arc(base.x + Math.cos(turn) * wide * 1.1, base.y - rise, 2, 0, Math.PI * 2);
        ink.fill();
      }
    }

    // Carts: each village you hold sends its goods home, more often once improved.
    for (const site of villages) {
      if (site.owner !== side || info.tick < site.burnedUntil) continue;
      const due = this.next.get(site.id) ?? clock + Math.random() * 6;
      if (clock >= due) {
        const span = Math.hypot(site.x - home.x, site.z - home.z);
        // Stop at the keep's gate rather than inside the model.
        const gate = {
          x: home.x + ((site.x - home.x) / span) * 4.5,
          z: home.z + ((site.z - home.z) / span) * 4.5,
        };
        const length = span * 1.1 + 6;
        this.carts.push({ from: site, to: gate, load: LOADS[site.kind], start: clock, length });
        this.next.set(site.id, clock + (site.level === 2 ? 9 : 15) + Math.random() * 4);
      } else if (!this.next.has(site.id)) this.next.set(site.id, due);
    }
    this.carts = this.carts.filter((cart) => clock - cart.start < cart.length);
    for (const cart of this.carts) {
      const t = (clock - cart.start) / cart.length;
      const at = {
        x: cart.from.x + (cart.to.x - cart.from.x) * t,
        z: cart.from.z + (cart.to.z - cart.from.z) * t,
      };
      const ahead = screen({
        x: at.x + (cart.to.x - cart.from.x) * 0.02,
        z: at.z + (cart.to.z - cart.from.z) * 0.02,
      });
      const spot = screen(at);
      const facing = Math.atan2(ahead.y - spot.y, ahead.x - spot.x);
      const fade = Math.min(1, t * 8, (1 - t) * 8);
      const size = Math.max(0.9, Math.min(2, zoom * 1.6));
      ink.save();
      ink.globalAlpha = fade;
      ink.translate(spot.x, spot.y);
      ink.scale(size, size);
      ink.fillStyle = 'rgba(10,14,12,0.35)';
      ink.beginPath();
      ink.ellipse(0, 3, 9, 3, 0, 0, Math.PI * 2);
      ink.fill();
      const dir = Math.cos(facing) >= 0 ? 1 : -1;
      ink.scale(dir, 1);
      const bob = Math.sin(clock * 9 + cart.start) * 0.6;
      ink.fillStyle = '#5b3a22';
      ink.fillRect(-7, -5, 10, 4);
      ink.fillStyle = cart.load;
      ink.beginPath();
      ink.ellipse(-2, -6 + bob * 0.2, 5, 2.6, 0, 0, Math.PI * 2);
      ink.fill();
      ink.fillStyle = '#2b1d14';
      for (const wheel of [-5, 1]) {
        ink.beginPath();
        ink.arc(wheel, -0.5, 1.8, 0, Math.PI * 2);
        ink.fill();
      }
      ink.fillStyle = '#6e4d34';
      ink.beginPath();
      ink.ellipse(7, -3 + bob, 3.2, 2, 0, 0, Math.PI * 2);
      ink.fill();
      ink.fillRect(9, -5 + bob, 2.2, 2.2);
      ink.strokeStyle = '#3a2a1e';
      ink.lineWidth = 1;
      ink.beginPath();
      ink.moveTo(-6, -5);
      ink.lineTo(-6, -13);
      ink.stroke();
      ink.fillStyle = TEAM[side];
      ink.beginPath();
      ink.moveTo(-6, -13);
      ink.lineTo(-1.5, -11.5);
      ink.lineTo(-6, -10);
      ink.fill();
      ink.restore();
    }

    // Villagers about your hamlets and your keep; fewer in winter, most indoors at night. When enemy soldiers
    // come in sight nearby they run toward the keep, and the keep's own people crowd in behind its walls.
    const people = (center: Pos, count: number, spread: number, seed: number) => {
      const threat = info.foes.some(
        (unit) => Math.hypot(unit.x - center.x, unit.z - center.z) < 10,
      );
      const fear =
        (this.fear.get(seed) ?? 0) +
        ((threat ? 1 : 0) - (this.fear.get(seed) ?? 0)) * (1 - Math.exp(-dt * (threat ? 3 : 0.6)));
      this.fear.set(seed, fear);
      const gap = Math.hypot(home.x - center.x, home.z - center.z) || 1;
      const away = { x: (home.x - center.x) / gap, z: (home.z - center.z) / gap };
      const huddle = gap < 2 ? 1 - fear * 0.65 : 1;
      count = Math.max(night > 0.5 ? 1 : 0, Math.round(count * (1 - night * 0.75)));
      for (let index = 0; index < count; index++) {
        const phase = seed * 7.13 + index * 2.39;
        const wander = clock * (0.18 + (index % 3) * 0.05) * (1 + fear * 3) + phase;
        const flight = gap < 2 ? 0 : fear * 5.5 * (0.6 + 0.4 * Math.sin(phase));
        const spot = screen({
          x:
            center.x +
            Math.cos(wander) * spread * huddle * (0.5 + 0.5 * Math.sin(phase)) +
            away.x * flight,
          z: center.z + Math.sin(wander * 0.8) * spread * huddle * 0.7 + away.z * flight,
        });
        const step =
          Math.abs(Math.sin(clock * (6 + fear * 6) + phase)) * (1.2 + fear) * Math.min(1, zoom);
        const size = Math.max(0.85, Math.min(1.8, zoom * 1.4));
        ink.fillStyle = 'rgba(10,14,12,0.3)';
        ink.beginPath();
        ink.ellipse(spot.x, spot.y + 1, 2.2 * size, 0.9 * size, 0, 0, Math.PI * 2);
        ink.fill();
        ink.fillStyle = ['#7a5b43', '#5e6b49', '#8a4a3a', '#4f5a6e'][(seed + index) % 4];
        ink.fillRect(spot.x - 1.2 * size, spot.y - 5 * size - step, 2.4 * size, 4.4 * size);
        ink.fillStyle = '#e8c39d';
        ink.beginPath();
        ink.arc(spot.x, spot.y - 6.4 * size - step, 1.3 * size, 0, Math.PI * 2);
        ink.fill();
      }
    };
    villages.forEach((site, index) => {
      if (site.owner === side && info.tick >= site.burnedUntil)
        people(site, (winter ? 1 : 2) + site.level - 1, 2.6, index);
    });
    people(home, winter ? 2 : 4, 4.2, 40);
    people(mills[side], winter ? 1 : 2, 2.2, 50);

    // Smoke over your roofs, leaning with the wind.
    const chimneys: Pos[] = [
      home,
      mills[side],
      ...villages.filter((site) => site.owner === side && info.tick >= site.burnedUntil),
    ];
    chimneys.forEach((pos, index) => {
      const base = screen(pos, 2.2);
      for (let puff = 0; puff < 5; puff++) {
        const age = (clock * 0.35 + puff / 5 + index * 0.37) % 1;
        const radius = (2 + age * 7) * Math.max(0.6, zoom);
        ink.fillStyle = `rgba(214,214,206,${(winter ? 0.32 : 0.2) * (1 - age)})`;
        ink.beginPath();
        ink.arc(
          base.x + age * 14 * zoom + Math.sin(age * 6 + index) * 2,
          base.y - age * 34 * zoom,
          radius,
          0,
          Math.PI * 2,
        );
        ink.fill();
      }
    });

    // War damage: black smoke over burned villages, and smoke then flames over a battered keep
    // (Veyra's only while you can see it). Both are already shown by the field, so nothing new is told.
    const column = (pos: Pos, lift: number, strength: number, seed: number, wide = 1) => {
      const base = screen(pos, lift);
      const puffs = Math.round(8 + strength * 10);
      for (let puff = 0; puff < puffs; puff++) {
        const age = (clock * 0.22 + puff / puffs + seed * 0.29) % 1;
        const radius = (3 + age * 13 * wide) * Math.max(0.6, zoom);
        const shade = 28 + Math.round(age * 52);
        ink.fillStyle = `rgba(${shade},${shade - 2},${shade - 4},${Math.min(0.85, 0.8 * strength * (1 - age * 0.85))})`;
        ink.beginPath();
        ink.arc(
          base.x + age * 22 * zoom + Math.sin(age * 5 + seed) * 4 * wide,
          base.y - age * 70 * zoom,
          radius,
          0,
          Math.PI * 2,
        );
        ink.fill();
      }
    };
    const flames = (pos: Pos, lift: number, count: number, spread: number, seed: number) => {
      for (let index = 0; index < count; index++) {
        const offset = (index - (count - 1) / 2) * spread;
        const base = screen({ x: pos.x + offset, z: pos.z + ((index * 1.7) % 2) - 1 }, lift);
        const flicker = 0.75 + 0.25 * Math.sin(clock * 13 + index * 2.1 + seed);
        const tall = (13 + (index % 3) * 4) * flicker * Math.max(0.8, zoom);
        const wide = 5 * Math.max(0.8, zoom);
        const glow = ink.createRadialGradient(
          base.x,
          base.y - tall * 0.3,
          0,
          base.x,
          base.y,
          tall * 1.6,
        );
        glow.addColorStop(0, 'rgba(255,170,70,0.35)');
        glow.addColorStop(1, 'rgba(255,120,40,0)');
        ink.fillStyle = glow;
        ink.beginPath();
        ink.arc(base.x, base.y - tall * 0.3, tall * 1.6, 0, Math.PI * 2);
        ink.fill();
        for (const [scale, color] of [
          [1, '#e8582a'],
          [0.62, '#ffb347'],
          [0.3, '#fff1b8'],
        ] as const) {
          ink.fillStyle = color;
          ink.beginPath();
          ink.moveTo(base.x - wide * scale, base.y);
          ink.quadraticCurveTo(
            base.x - wide * scale,
            base.y - tall * scale * 0.6,
            base.x,
            base.y - tall * scale,
          );
          ink.quadraticCurveTo(
            base.x + wide * scale,
            base.y - tall * scale * 0.6,
            base.x + wide * scale,
            base.y,
          );
          ink.closePath();
          ink.fill();
        }
      }
    };
    villages.forEach((site, index) => {
      if (info.tick >= site.burnedUntil) return;
      column(site, 1, 0.9, index + 3, 1.2);
      column({ x: site.x + 1.6, z: site.z - 0.8 }, 1, 0.6, index + 9);
    });
    const battered: Array<[Pos, number]> = [[home, info.home]];
    if (info.rivalKeep !== null)
      battered.push([keeps[side === 'player' ? 'enemy' : 'player'], info.rivalKeep]);
    battered.forEach(([pos, health], index) => {
      const harm = Math.max(0, Math.min(1, 1 - health / WALL));
      if (harm < 0.12) return;
      column(pos, 5, Math.min(1, harm * 1.6), index * 5, 1.4);
      if (harm >= 0.3) column({ x: pos.x - 2.4, z: pos.z + 1 }, 4, harm, index * 5 + 2, 1.1);
      if (harm >= 0.4) flames(pos, 4.2, harm >= 0.7 ? 4 : 2, 2.2, index * 3);
    });

    // Your spy: a hooded figure on the road for its 30 seconds of travel, then crouched by its target
    // while the report lasts. A caught spy leaves the record, so it simply vanishes.
    if (info.tick !== this.seenTick) {
      if (this.seenTick >= 0) this.tickSpan = Math.max(0.05, Math.min(2, clock - this.tickAt));
      this.seenTick = info.tick;
      this.tickAt = clock;
    }
    const spy = info.knowledge?.spy;
    const rival = side === 'player' ? 'enemy' : 'player';
    const target = !spy
      ? undefined
      : spy.target === 'keep'
        ? keeps[rival]
        : info.seats.find((seat) => seat.id === spy.target);
    if (spy && target) {
      const smooth = info.tick + Math.min(1, (clock - this.tickAt) / this.tickSpan);
      const span = Math.hypot(target.x - home.x, target.z - home.z);
      const ux = (target.x - home.x) / span;
      const uz = (target.z - home.z) / span;
      const from = { x: home.x + ux * 4.5, z: home.z + uz * 4.5 };
      const hide = { x: target.x - ux * 4, z: target.z - uz * 4 };
      const t = Math.max(
        0,
        Math.min(1, (smooth - (spy.arrives - spyRules.travel)) / spyRules.travel),
      );
      const reporting = info.tick >= spy.arrives;
      // Across the river the spy keeps to the nearer bridge, as squads do in spring.
      const bridge = from.z + hide.z < 0 ? -14 : 14;
      const route: Pos[] =
        from.x * hide.x < 0
          ? [
              from,
              { x: Math.sign(from.x) * 3, z: bridge },
              { x: Math.sign(hide.x) * 3, z: bridge },
              hide,
            ]
          : [from, hide];
      const legs = route
        .slice(1)
        .map((point, index) => Math.hypot(point.x - route[index].x, point.z - route[index].z));
      const total = legs.reduce((sum, leg) => sum + leg, 0);
      const along = (distance: number): Pos => {
        let left = Math.max(0, Math.min(total, distance));
        for (let index = 0; index < legs.length; index++) {
          if (left <= legs[index] || index === legs.length - 1) {
            const share = legs[index] ? left / legs[index] : 0;
            const start = route[index];
            const end = route[index + 1];
            return {
              x: start.x + (end.x - start.x) * share,
              z: start.z + (end.z - start.z) * share,
            };
          }
          left -= legs[index];
        }
        return hide;
      };
      const walked = total * t;
      const at = reporting ? hide : along(walked);
      const size = Math.max(1.1, Math.min(1.8, zoom * 1.4));
      const spot = screen(at);
      const court = info.seats.find((seat) => seat.id === spy.target);
      const name = court?.name ?? (side === 'player' ? 'Dusk Keep' : 'Dawn Keep');
      if (!reporting) {
        // Footprints fading behind.
        for (let back = 1.2; back < Math.min(walked, 14); back += 1.2) {
          const print = screen(along(walked - back));
          ink.fillStyle = `rgba(20,24,26,${0.45 * (1 - back / 14)})`;
          ink.beginPath();
          ink.ellipse(
            print.x + (back % 2.4 < 1.2 ? -1.5 : 1.5) * size,
            print.y,
            1.6 * size,
            1 * size,
            0,
            0,
            Math.PI * 2,
          );
          ink.fill();
        }
      } else {
        // A slow ring round the target and the time left on the report.
        const ring = screen(target);
        const left = Math.max(0, (spy.ends - smooth) / spyRules.duration);
        const radius = 34 * Math.max(0.7, zoom);
        ink.save();
        ink.setLineDash([5, 7]);
        ink.lineDashOffset = -clock * 12;
        ink.strokeStyle = 'rgba(112,217,226,0.45)';
        ink.lineWidth = 1.5;
        ink.beginPath();
        ink.ellipse(ring.x, ring.y, radius, radius * 0.55, 0, 0, Math.PI * 2);
        ink.stroke();
        ink.restore();
        ink.strokeStyle = 'rgba(112,217,226,0.9)';
        ink.lineWidth = 2.5;
        ink.beginPath();
        ink.arc(
          spot.x,
          spot.y - 9 * size,
          13 * size,
          -Math.PI / 2,
          -Math.PI / 2 + left * Math.PI * 2,
        );
        ink.stroke();
      }
      const step = reporting ? 0 : Math.sin(clock * 9);
      const crouch = reporting ? 0.72 : 1;
      ink.fillStyle = 'rgba(0,0,0,0.3)';
      ink.beginPath();
      ink.ellipse(spot.x, spot.y, 6 * size, 2.2 * size, 0, 0, Math.PI * 2);
      ink.fill();
      ink.strokeStyle = '#1b1f22';
      ink.lineWidth = 1.6 * size;
      ink.lineCap = 'round';
      for (const leg of [-1, 1]) {
        ink.beginPath();
        ink.moveTo(spot.x + leg * 1.6 * size, spot.y - 4 * size);
        ink.lineTo(spot.x + (leg * 1.8 + step * leg * 1.6) * size, spot.y);
        ink.stroke();
      }
      const top = spot.y - 15 * size * crouch;
      ink.fillStyle = '#23292d';
      ink.beginPath();
      ink.moveTo(spot.x, top);
      ink.quadraticCurveTo(
        spot.x + 6.5 * size,
        spot.y - 6 * size,
        spot.x + 5.5 * size,
        spot.y - 2.5 * size,
      );
      ink.lineTo(spot.x - 5.5 * size, spot.y - 2.5 * size);
      ink.quadraticCurveTo(spot.x - 6.5 * size, spot.y - 6 * size, spot.x, top);
      ink.fill();
      ink.strokeStyle = 'rgba(112,217,226,0.75)';
      ink.lineWidth = 1;
      ink.stroke();
      ink.fillStyle = '#2c3338';
      ink.beginPath();
      ink.arc(spot.x, top + 0.5 * size, 3.6 * size, 0, Math.PI * 2);
      ink.fill();
      ink.fillStyle = '#0c0e10';
      ink.beginPath();
      ink.arc(spot.x + 0.8 * size, top + 1.2 * size, 2 * size, 0, Math.PI * 2);
      ink.fill();
      const label = reporting
        ? `Spy reporting · ${Math.max(0, spy.ends - info.tick)}s`
        : `Spy to ${name} · ${Math.max(0, spy.arrives - info.tick)}s`;
      ink.font = '600 11px system-ui, sans-serif';
      const width = ink.measureText(label).width + 12;
      const labelY = top - 14 * size - (reporting ? 6 : 0);
      ink.fillStyle = 'rgba(8,18,22,0.78)';
      ink.beginPath();
      ink.roundRect(spot.x - width / 2, labelY - 9, width, 17, 4);
      ink.fill();
      ink.fillStyle = '#d6f5f7';
      ink.textAlign = 'center';
      ink.textBaseline = 'middle';
      ink.fillText(label, spot.x, labelY);
      ink.textAlign = 'start';
      ink.textBaseline = 'alphabetic';
    }

    // Spied marching orders: a pin at each army's goal, an arrow from where that captain was last seen if the
    // sighting is fresh, and the date of the report. Fades as the report ages, like What we know.
    const facts = info.knowledge?.facts ?? {};
    const march = facts.march;
    if (march?.type === 'march') {
      const age = info.tick - march.tick;
      const fade = Math.max(0, 1 - age / spyRules.fade);
      const rivalHome = keeps[rival];
      march.armies.forEach((army, index) => {
        const away = army.goals.filter(
          (goal) => Math.hypot(goal.x - rivalHome.x, goal.z - rivalHome.z) > 6,
        );
        if (!away.length || fade <= 0) return;
        const goal = {
          x: away.reduce((sum, point) => sum + point.x, 0) / away.length,
          z: away.reduce((sum, point) => sum + point.z, 0) / away.length,
        };
        const seen = Object.values(facts)
          .filter((fact) => fact.type === 'sighting' && fact.captain === army.name)
          .sort((first, second) => second.tick - first.tick)[0];
        const pin = screen(goal);
        const alpha = 0.25 + 0.75 * fade;
        ink.save();
        ink.globalAlpha = alpha;
        if (seen?.type === 'sighting' && info.tick - seen.tick < 90) {
          const start = screen(seen.pos);
          const bend = {
            x: (start.x + pin.x) / 2,
            y: Math.min(start.y, pin.y) - 40 * Math.max(0.6, zoom),
          };
          ink.setLineDash([7, 6]);
          ink.lineDashOffset = -clock * 10;
          ink.strokeStyle = 'rgba(233,101,78,0.85)';
          ink.lineWidth = 2.2;
          ink.beginPath();
          ink.moveTo(start.x, start.y);
          ink.quadraticCurveTo(bend.x, bend.y, pin.x, pin.y);
          ink.stroke();
          ink.setLineDash([]);
          const heading = Math.atan2(pin.y - bend.y, pin.x - bend.x);
          ink.fillStyle = 'rgba(233,101,78,0.95)';
          ink.beginPath();
          ink.moveTo(pin.x, pin.y);
          ink.lineTo(pin.x - Math.cos(heading - 0.45) * 11, pin.y - Math.sin(heading - 0.45) * 11);
          ink.lineTo(pin.x - Math.cos(heading + 0.45) * 11, pin.y - Math.sin(heading + 0.45) * 11);
          ink.closePath();
          ink.fill();
        }
        const radius = 22 * Math.max(0.7, zoom);
        ink.setLineDash([4, 5]);
        ink.lineDashOffset = clock * 8;
        ink.strokeStyle = 'rgba(233,101,78,0.9)';
        ink.lineWidth = 2;
        ink.beginPath();
        ink.ellipse(pin.x, pin.y, radius, radius * 0.55, 0, 0, Math.PI * 2);
        ink.stroke();
        ink.setLineDash([]);
        // A small red pennant on a pole marks the goal.
        const pole = 26 * Math.max(0.8, Math.min(1.4, zoom));
        ink.strokeStyle = '#2a1714';
        ink.lineWidth = 2;
        ink.beginPath();
        ink.moveTo(pin.x, pin.y);
        ink.lineTo(pin.x, pin.y - pole);
        ink.stroke();
        const wave = this.reduced ? 0 : Math.sin(clock * 4 + index) * 2;
        ink.fillStyle = '#e9654e';
        ink.beginPath();
        ink.moveTo(pin.x, pin.y - pole);
        ink.quadraticCurveTo(pin.x + 8, pin.y - pole + 2 + wave, pin.x + 15, pin.y - pole + 5);
        ink.lineTo(pin.x, pin.y - pole + 10);
        ink.closePath();
        ink.fill();
        const minutes = Math.floor(march.tick / 60);
        const label = `${army.name} marches here · spied ${minutes}:${String(march.tick % 60).padStart(2, '0')}`;
        ink.font = '600 11px system-ui, sans-serif';
        const width = ink.measureText(label).width + 12;
        const labelY = pin.y - pole - 12 - index * 2;
        ink.fillStyle = 'rgba(40,14,10,0.82)';
        ink.beginPath();
        ink.roundRect(pin.x - width / 2, labelY - 9, width, 17, 4);
        ink.fill();
        ink.fillStyle = '#ffd9cf';
        ink.textAlign = 'center';
        ink.textBaseline = 'middle';
        ink.fillText(label, pin.x, labelY);
        ink.textAlign = 'start';
        ink.textBaseline = 'alphabetic';
        ink.restore();
      });
    }

    // Rumours: purple rings spread from the place the newest rumour concerns, for a few seconds.
    const rumour = Object.entries(info.knowledge?.facts ?? {})
      .filter(([key]) => key.startsWith('rumour:'))
      .sort((first, second) => second[1].tick - first[1].tick)[0];
    if (rumour && rumour[0] !== this.heard) {
      const fresh = this.heard !== '' || info.tick - rumour[1].tick < 3;
      this.heard = rumour[0];
      const fact = rumour[1];
      const court =
        fact.type === 'offer' ? info.seats.find((seat) => seat.id === fact.court) : undefined;
      const village =
        fact.type === 'improve' ? villages.find((site) => site.id === fact.village) : undefined;
      const place =
        court ??
        village ??
        (fact.type === 'build' || fact.type === 'raise'
          ? { ...keeps[rival], name: side === 'player' ? 'Dusk Keep' : 'Dawn Keep' }
          : undefined);
      if (fresh && place) this.whisper = { pos: place, name: place.name, start: seconds };
    }
    if (this.whisper) {
      const age = seconds - this.whisper.start;
      if (age > 6) this.whisper = undefined;
      else {
        const spot = screen(this.whisper.pos, 1);
        const scale = Math.max(0.7, zoom);
        for (let ring = 0; ring < 3; ring++) {
          const phase = this.reduced ? 0.5 : (age * 0.6 + ring / 3) % 1;
          const radius = (12 + phase * 46) * scale;
          ink.strokeStyle = `rgba(184,140,240,${0.7 * (1 - phase) * Math.min(1, (6 - age) / 1.5)})`;
          ink.lineWidth = 2;
          ink.beginPath();
          ink.ellipse(spot.x, spot.y, radius, radius * 0.55, 0, 0, Math.PI * 2);
          ink.stroke();
        }
        const label = `Whisper from ${this.whisper.name}`;
        ink.font = 'italic 600 12px system-ui, sans-serif';
        const width = ink.measureText(label).width + 14;
        const lift = 30 * scale + (this.reduced ? 0 : Math.min(1, age) * 6);
        ink.globalAlpha = Math.min(1, age * 3, (6 - age) / 1.2);
        ink.fillStyle = 'rgba(34,18,52,0.82)';
        ink.beginPath();
        ink.roundRect(spot.x - width / 2, spot.y - lift - 10, width, 19, 9);
        ink.fill();
        ink.fillStyle = '#e4d2ff';
        ink.textAlign = 'center';
        ink.textBaseline = 'middle';
        ink.fillText(label, spot.x, spot.y - lift);
        ink.textAlign = 'start';
        ink.textBaseline = 'alphabetic';
        ink.globalAlpha = 1;
      }
    }

    // Birds: now and then a flock crosses the valley; crows in winter.
    if (!this.flock && clock > this.nextFlock && !paused) {
      const count = 5 + Math.floor(Math.random() * 6);
      this.flock = {
        start: clock,
        from: Math.random() < 0.5 ? -1 : 1,
        height: 0.12 + Math.random() * 0.5,
        speed: 70 + Math.random() * 50,
        birds: Array.from({ length: count }, (_, index) => ({
          x: -Math.abs(index - count / 2) * 16 - Math.random() * 6,
          y: (index - count / 2) * 9 + Math.random() * 4,
          phase: Math.random() * 6,
        })),
      };
    }
    if (this.flock) {
      const flock = this.flock;
      const travel = (clock - flock.start) * flock.speed;
      const width = innerWidth + 400;
      if (travel > width) {
        this.flock = undefined;
        this.nextFlock = clock + 25 + Math.random() * 40;
      } else {
        ink.strokeStyle = winter ? 'rgba(20,22,26,0.8)' : 'rgba(30,34,32,0.65)';
        ink.lineWidth = 1.4;
        for (const bird of flock.birds) {
          const x = flock.from > 0 ? -200 + travel + bird.x : innerWidth + 200 - travel - bird.x;
          const y = innerHeight * flock.height + bird.y + Math.sin(clock * 0.8 + bird.phase) * 3;
          const flap = Math.sin(clock * 10 + bird.phase) * 3;
          ink.beginPath();
          ink.moveTo(x - 5, y - flap);
          ink.quadraticCurveTo(x - 2, y - 2, x, y);
          ink.quadraticCurveTo(x + 2, y - 2, x + 5, y - flap);
          ink.stroke();
        }
      }
    }
    // A duel: the valley dims around the ring while both armies stand still, as if the war holds its breath.
    const ring = info.heroes?.challenges.find((match) => match.ring)?.ring;
    if (ring) this.duelAt = ring;
    this.duel = Math.max(0, Math.min(1, this.duel + (ring ? dt * 1.5 : -dt)));
    if (this.duel > 0.01 && this.duelAt) {
      const spot = screen(this.duelAt);
      const radius = Math.max(0.7, zoom) * 9 * 6;
      const far = Math.hypot(innerWidth, innerHeight);
      const hush = ink.createRadialGradient(spot.x, spot.y, radius * 0.7, spot.x, spot.y, far);
      hush.addColorStop(0, 'rgba(10,8,6,0)');
      hush.addColorStop(0.12, `rgba(10,8,6,${0.34 * this.duel})`);
      hush.addColorStop(1, `rgba(10,8,6,${0.52 * this.duel})`);
      ink.fillStyle = hush;
      ink.fillRect(0, 0, innerWidth, innerHeight);
      const beam = ink.createLinearGradient(spot.x, spot.y - innerHeight * 0.5, spot.x, spot.y);
      beam.addColorStop(0, 'rgba(255,226,170,0)');
      beam.addColorStop(1, `rgba(255,226,170,${0.14 * this.duel})`);
      ink.fillStyle = beam;
      ink.beginPath();
      ink.moveTo(spot.x - radius * 0.25, spot.y - innerHeight * 0.5);
      ink.lineTo(spot.x + radius * 0.25, spot.y - innerHeight * 0.5);
      ink.lineTo(spot.x + radius, spot.y);
      ink.lineTo(spot.x - radius, spot.y);
      ink.closePath();
      ink.fill();
    }

    // Ash over the blight: grey flakes rise from a blighted village; over one the Ashen hold they burn pale.
    if (info.ashen && !this.reduced)
      for (const site of villages) {
        const blight = info.ashen.blight[site.id];
        if (!blight) continue;
        const spot = screen(site, 0.4);
        const count = blight.fallen ? 28 : 16;
        const reach = Math.max(30, zoom * 32);
        const haze = ink.createRadialGradient(
          spot.x,
          spot.y - reach,
          0,
          spot.x,
          spot.y - reach,
          reach * 1.6,
        );
        haze.addColorStop(0, blight.fallen ? 'rgba(196,222,255,0.16)' : 'rgba(92,88,104,0.22)');
        haze.addColorStop(1, 'rgba(92,88,104,0)');
        ink.fillStyle = haze;
        ink.fillRect(spot.x - reach * 1.6, spot.y - reach * 2.6, reach * 3.2, reach * 3.2);
        for (let flake = 0; flake < count; flake++) {
          const phase = (clock * (0.09 + (flake % 5) * 0.012) + flake * 0.377) % 1;
          const sway = Math.sin(flake * 12.9 + clock * 0.7) * reach * (0.35 + phase * 0.6);
          ink.globalAlpha = Math.sin(phase * Math.PI) * (blight.fallen ? 0.85 : 0.7);
          ink.fillStyle = blight.fallen ? '#e4f3ff' : '#8f8a99';
          ink.beginPath();
          ink.arc(
            spot.x + sway,
            spot.y - phase * reach * 2.6,
            (blight.fallen ? 2.4 : 2.1) + (flake % 3) * 0.6,
            0,
            Math.PI * 2,
          );
          ink.fill();
        }
        ink.globalAlpha = 1;
      }

    // The crown's eclipse: while a side holds all three shards the sun darkens toward the reforging, a dark
    // sun with a burning rim hangs over the valley, and light gathers on each bearer. The reforging flashes white.
    const crown = info.relics?.crown;
    if (crown && !info.winner) {
      const progress = Math.min(1, Math.max(0, (info.tick - crown.start) / 60));
      const pulse = this.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(clock * (2 + progress * 5));
      const dim = 0.14 + 0.32 * progress;
      const middle = { x: innerWidth / 2, y: innerHeight * 0.48 };
      const shade = ink.createRadialGradient(
        middle.x,
        middle.y,
        innerHeight * 0.1,
        middle.x,
        middle.y,
        Math.hypot(innerWidth, innerHeight) * 0.6,
      );
      shade.addColorStop(0, `rgba(24,10,34,${dim * 0.45})`);
      shade.addColorStop(1, `rgba(8,3,16,${dim})`);
      ink.fillStyle = shade;
      ink.fillRect(0, 0, innerWidth, innerHeight);
      const tint = crown.side === 'player' ? '126,214,232' : '240,122,98';
      for (const item of info.relics!.items) {
        if (!shards.includes(item.id) || !item.holder) continue;
        const holder = item.holder;
        const bearer =
          holder.side === side
            ? info.own.find((unit) => carries(holder, unit))
            : info.foes.find((unit) => unit.captain?.army === holder.army);
        if (!bearer) continue;
        const spot = screen(bearer, 0.6);
        const wide = Math.max(6, zoom * 7) * (1 + 0.25 * pulse);
        const column = ink.createLinearGradient(
          spot.x,
          spot.y - innerHeight * 0.45,
          spot.x,
          spot.y,
        );
        column.addColorStop(0, `rgba(${tint},0)`);
        column.addColorStop(1, `rgba(${tint},${0.32 + 0.2 * pulse})`);
        ink.fillStyle = column;
        ink.fillRect(spot.x - wide / 2, spot.y - innerHeight * 0.45, wide, innerHeight * 0.45);
        const halo = ink.createRadialGradient(spot.x, spot.y, 0, spot.x, spot.y, wide * 3);
        halo.addColorStop(0, `rgba(${tint},${0.35 + 0.2 * pulse})`);
        halo.addColorStop(1, `rgba(${tint},0)`);
        ink.fillStyle = halo;
        ink.fillRect(spot.x - wide * 3, spot.y - wide * 3, wide * 6, wide * 6);
      }
      const sun = { x: innerWidth * 0.62, y: Math.max(175, innerHeight * 0.22) };
      const size = 26 + 10 * progress;
      const corona = ink.createRadialGradient(
        sun.x,
        sun.y,
        size * 0.9,
        sun.x,
        sun.y,
        size * (2.2 + pulse * 0.4),
      );
      corona.addColorStop(0, `rgba(255,214,150,${0.5 + 0.3 * progress})`);
      corona.addColorStop(0.3, `rgba(255,150,90,${0.22 + 0.2 * progress})`);
      corona.addColorStop(1, 'rgba(255,150,90,0)');
      ink.fillStyle = corona;
      ink.fillRect(sun.x - size * 3, sun.y - size * 3, size * 6, size * 6);
      ink.fillStyle = 'rgba(6,3,10,0.94)';
      ink.beginPath();
      ink.arc(sun.x, sun.y, size, 0, Math.PI * 2);
      ink.fill();
    }
    if (info.winner && info.end === 'crown' && this.forged === undefined) this.forged = clock;
    if (!info.winner) this.forged = undefined;
    if (this.forged !== undefined && clock - this.forged < 2.5) {
      ink.fillStyle = `rgba(255,248,232,${0.85 * (1 - (clock - this.forged) / 2.5)})`;
      ink.fillRect(0, 0, innerWidth, innerHeight);
    }
    // Lightning: a jagged bolt from the sky to the wood it strikes, a white flash and a second flicker.
    for (const line of info.news as Array<{ tick: number; text: string }>) {
      if (line.tick < info.tick - 1 || !line.text.startsWith('Lightning')) continue;
      const wood = woodNames.findIndex((name) => line.text.includes(name));
      const key = `${line.tick}:${wood}`;
      if (wood < 0 || this.struck.has(key)) continue;
      this.struck.add(key);
      const shake = () => (Math.random() - 0.5) * 2;
      this.bolts.push({
        wood,
        start: clock,
        top: shake() * 70,
        jag: Array.from({ length: 10 }, shake),
        fork: Array.from({ length: 4 }, shake),
      });
    }
    this.bolts = this.bolts.filter((bolt) => clock - bolt.start < 0.9);
    for (const bolt of this.bolts) {
      const age = clock - bolt.start;
      const flicker = age < 0.12 ? 1 : age < 0.2 ? 0.25 : age < 0.3 ? 0.9 : 1 - (age - 0.3) / 0.6;
      if (age < 0.3) {
        ink.fillStyle = `rgba(232,240,255,${(this.reduced ? 0.12 : 0.32) * flicker})`;
        ink.fillRect(0, 0, innerWidth, innerHeight);
      }
      if (this.reduced) continue;
      const spot = screen(woods[bolt.wood]);
      const from = { x: spot.x + bolt.top, y: -10 };
      const at = (step: number, steps: number, jag: number[]) => ({
        x:
          from.x + (spot.x - from.x) * (step / steps) + (step && step < steps ? jag[step] * 22 : 0),
        y: from.y + (spot.y - from.y) * (step / steps),
      });
      ink.save();
      ink.lineJoin = 'round';
      ink.shadowColor = '#9fc4ff';
      ink.shadowBlur = 18;
      for (const [width, colour] of [
        [7, `rgba(150,190,255,${0.35 * flicker})`],
        [2.5, `rgba(255,255,255,${flicker})`],
      ] as const) {
        ink.strokeStyle = colour;
        ink.lineWidth = width;
        ink.beginPath();
        for (let step = 0; step <= 9; step++) {
          const point = at(step, 9, bolt.jag);
          if (step) ink.lineTo(point.x, point.y);
          else ink.moveTo(point.x, point.y);
        }
        const split = at(4, 9, bolt.jag);
        ink.moveTo(split.x, split.y);
        for (let step = 1; step <= 3; step++)
          ink.lineTo(
            split.x + step * 16 * Math.sign(bolt.fork[0] || 1) + bolt.fork[step] * 10,
            split.y + step * (spot.y - from.y) * 0.07,
          );
        ink.stroke();
      }
      const ground = ink.createRadialGradient(spot.x, spot.y, 0, spot.x, spot.y, 60);
      ground.addColorStop(0, `rgba(255,250,230,${0.6 * flicker})`);
      ground.addColorStop(1, 'rgba(255,250,230,0)');
      ink.fillStyle = ground;
      ink.fillRect(spot.x - 60, spot.y - 60, 120, 120);
      ink.restore();
    }
  }
}
