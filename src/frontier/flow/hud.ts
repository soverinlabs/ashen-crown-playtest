import { navigation } from './navigation';
import { unit } from '../world/scale';
import { seats as islandSeats, districts } from './island';
import { SCALE } from '../types';
import { localOnly } from '../../sim/authority';
import { MathUtils, Vector3 } from 'three/webgpu';
import { allegiance, fen, ford, near, type campaign } from './campaign';
import { devices, muster } from './muster';
import { dye, seal, device, ivory, courtFlag, pennon } from './dies';
import { gates } from './engrave';
import type { FrontierContext } from '../types';
import type { Point, rig } from './camera';
import { eclipse, filigree, standard, supplies } from './insignia';
import { survey, type Intel } from './survey';
import { warTable } from './table';
import { shadow } from './shadow';
import { tithe } from './tithe';
import { ruinSeal } from './hunt';
import './style.css';

export function hud(ctx: FrontierContext, camera: ReturnType<typeof rig>, initial: Intel) {
  const root = document.createElement('div');
  root.className = 'fr-flow';
  root.innerHTML = `
    <div class="fr-cinema"><span class="fr-scene-note"></span>
    </div>
    <div class="fr-title"><div>${eclipse}<strong>Ashen <br>Crown</strong>${filigree}
      <button class="fr-enter">Start campaign</button></div></div>
    <canvas class="fr-ash"></canvas>
    <div class="fr-field">
      <div class="fr-stock">${supplies}</div>
      <canvas class="fr-glass"></canvas>
      <button class="fr-bearing" title="Click to look here. Right-click to send selected regiments.">${filigree}<span></span><small></small><b></b>${eclipse}</button>
      <div class="fr-card">${standard}<div><small></small><strong></strong><div class="fr-health"></div><i></i>
        <div class="fr-actions"><button>Hold here</button><button>Fall back to Ardea</button><button>Follow</button><button hidden title="Move to Veyra’s current position">Regroup at Veyra</button></div></div></div>
      <div class="fr-notice" role="status"></div>
      <button class="fr-sighting" hidden>Riders <small>Look · L</small></button>
      <div class="fr-atlas"></div>
      <div class="fr-box"></div>
    </div>`;
  ctx.ui.append(root);
  const get = (name: string) => root.querySelector<HTMLElement>(`.fr-${name}`)!;
  const cinema = get('cinema');
  const enter = get('enter');
  const title = get('title');
  const field = get('field');
  const card = muster(get('card'));
  const bearing = get('bearing') as HTMLButtonElement;
  const notice = get('notice');
  const sighting = get('sighting');
  const box = get('box');
  const glass = get('glass') as HTMLCanvasElement;
  const ash = (get('ash') as HTMLCanvasElement).getContext('2d')!;
  const pen = glass.getContext('2d')!;
  const map = survey(ctx, initial);
  const table = warTable(ctx, field, glass, initial);
  const oath = shadow(ctx, pen);
  const harvest = tithe(ctx, field);
  const inset = get('atlas');
  inset.append(map.canvas);
  const navigate = ctx.terrain.island ? navigation(ctx, field) : undefined;
  const projected = new Vector3();
  let goal: Point = fen(initial);
  let hunting = -1;
  let until = 0;
  let hint = '';
  let redraw = 0;
  let destination:
    { point: Point; time: number; tick: number; attack: boolean; ids: string[] } | undefined;
  const text = (element: Element, value: string) => {
    if (element.textContent !== value) element.textContent = value;
  };

  function message(value: string, duration = 3) {
    until = ctx.time + duration;
    text(notice, value);
  }
  function order(point: Point, ids: string[], attack: boolean) {
    destination = { point, time: ctx.time, tick: ctx.sim.year.tick, attack, ids: [...ids] };
  }
  function refresh(info: Intel, ids: string[], arc: ReturnType<typeof campaign>, ordered: boolean) {
    const objective = arc.objective(info);
    hunting = arc.search.index();
    const ruin = hunting >= 0 && !info.relics?.crown ? info.relics?.sites[hunting] : undefined;
    const impression = ruin ? `${ruin.kind}:${ruin.search?.side}:${ruin.search?.progress}` : '';
    field.classList.toggle('fr-hunting', hunting >= 0);
    field.classList.toggle('fr-unseen', !!objective.blocked);
    goal = objective.point;
    const seat = info.seats.find((site) => site === goal);
    bearing.hidden =
      ctx.sim.year.breakfast === 'waiting' || (goal === ford && arc.justClaimed(info.tick));
    if (
      bearing.dataset.impression !== impression ||
      bearing.dataset.seal !== (seat?.id ?? '') ||
      bearing.dataset.oath !== seat?.oath ||
      bearing.dataset.guard !== seat?.guard
    ) {
      if (seat) bearing.dataset.guard = seat.guard;
      else delete bearing.dataset.guard;
      bearing.dataset.seal = seat?.id ?? '';
      if (seat) bearing.dataset.oath = seat.oath;
      else delete bearing.dataset.oath;
      bearing.querySelector('b')!.innerHTML = seat ? courtFlag(seat) : '';
      bearing.dataset.impression = impression;
      bearing.lastElementChild!.outerHTML = seat ? seal(seat) : ruin ? ruinSeal(ruin) : eclipse;
    }
    bearing.title = seat
      ? `${seat.name} · ${allegiance(seat)} · Click for an audience. Right-click to march here.`
      : 'Click to look here. Right-click to send selected regiments.';
    const winning = info.winner;
    const heading = bearing.querySelector('span')!;
    heading.dataset.full = objective.title;
    heading.dataset.short = seat
      ? `${seat.name} · Talks`
      : objective.title === 'Take Nysa before her riders do'
        ? 'Take Nysa'
        : objective.title;
    text(heading, ctx.camera.position.y >= 185 ? heading.dataset.short : objective.title);
    text(bearing.querySelector('small')!, objective.progress ?? '');
    bearing.disabled = !!winning || bearing.hidden || !!objective.blocked;
    lastPin = undefined;
    redraw = 0;
    for (const stock of root.querySelectorAll<HTMLElement>('[data-stock]')) {
      const key = stock.dataset.stock as 'food' | 'gold';
      text(stock, String(Math.floor(info.realm[key] ?? 0)));
    }
    const units = info.own.filter((unit) => ids.includes(unit.id));
    const stalled = units.some(
      (unit) => unit.repeat || unit.caution === -1 || unit.pending?.length,
    );
    bearing.classList.toggle('fr-farm', goal === fen(info));
    card.refresh(info, units);
    hint =
      winning || stalled || card.refused() || arc.justClaimed(info.tick)
        ? ''
        : localOnly(ctx.sim.year)
          ? 'C  Return to Veyra   ·   G  Personal menu'
          : ctx.sim.year.breakfast === 'waiting'
            ? 'C  Return to Veyra   ·   Visit the pay office or striped stall in Ardea'
            : arc.lesson(info, units, ordered);
  }

  function project(point: Point, lift = 0) {
    if (table.written(point)) return table.project(point);
    return fieldPoint(point, lift);
  }
  function fieldPoint(point: Point, lift = 0) {
    ctx.toWorld(point, lift, projected).applyMatrix4(ctx.camera.matrixWorldInverse);
    const depth = -projected.z;
    projected.applyMatrix4(ctx.camera.projectionMatrix);
    return {
      x: ((1 + projected.x) * innerWidth) / 2,
      y: ((1 - projected.y) * innerHeight) / 2,
      depth,
    };
  }

  let marker: Point | undefined, routePoint: Point | undefined, travel: Point | undefined;
  let stops: readonly (Point & { name: string })[] = [];
  function trace(point: Point, radius: number, color: string) {
    pen.beginPath();
    for (let index = 0; index <= 48; index++) {
      const angle = (index * Math.PI) / 24;
      const mark = project(
        { x: point.x + radius * Math.cos(angle), z: point.z + radius * Math.sin(angle) },
        0.26,
      );
      if (mark.depth < 0.2) return;
      pen.lineTo(mark.x, mark.y);
    }
    pen.strokeStyle = color;
    pen.stroke();
  }

  function route(info: Intel, time: number) {
    if (!destination) return;
    const { point, attack, ids } = destination;
    const age = time - destination.time;
    const marching = info.own.some(
      (u) => u.guard && ids.includes(u.id) && near(u.goal, point) < 5 && near(u, u.goal) >= 0.6,
    );
    if (
      !marching &&
      (age > 7 || info.tick - destination.tick > 20 || (age > 1.25 && info.shots.length))
    ) {
      destination = undefined;
      return;
    }
    if (
      near(point, goal) < 1 ||
      !info.own.some((unit) => ids.includes(unit.id)) ||
      (!table.active() && camera.crest(point) !== point)
    )
      return;
    const color = attack ? '#ff9772' : '#ffdf96';
    pen.save();
    pen.globalAlpha = marching ? 1 : Math.min(1, 7 - age);
    const pin = project(point, 0.3);
    if (pin.depth > 1) {
      pen.translate(pin.x, pin.y);
      pen.fillStyle = color;
      pen.strokeStyle = '#362512';
      const pennon = new Path2D('M0 0L-1 -30L18 -25L9 -23L16 -19L1 -20Z');
      pen.fill(pennon);
      pen.stroke(pennon);
    }
    pen.restore();
  }

  function banner(pos: Point, enemy: boolean, selected: boolean, hover: boolean, time: number) {
    const foot = project(pos);
    if (
      foot.depth <= 1 ||
      foot.x < -45 ||
      foot.x > innerWidth + 45 ||
      foot.y < 0 ||
      foot.y > innerHeight + 140
    )
      return;
    pen.save();
    pen.lineWidth = hover ? 2.4 : 1.5;
    if (selected || hover) trace(pos, 1.32, '#fff2bd');
    pen.translate(foot.x, foot.y);
    const scale = MathUtils.clamp(64 / foot.depth, 0.43, 1.55);
    pen.scale(scale, scale);
    const ripple = Math.sin(pos.x + time * 3) * 3;
    pen.fillStyle = '#382416';
    pen.fillRect(-1.6, -63, 3.2, 63);
    pen.fillStyle = '#f2ce8b';
    pen.fillRect(-1, -63, 1, 63);
    pen.fill(new Path2D('M-2 -63L0 -75L2 -63L0 -60ZM-3 -61H3V-59H-3ZM-2 -33H2V-31H-2Z'));
    const dye = pen.createLinearGradient(0, 0, 38, 0);
    dye.addColorStop(0, enemy ? '#481320' : '#0c1b36');
    dye.addColorStop(0.22, enemy ? '#942e26' : '#375784');
    dye.addColorStop(0.38, enemy ? '#5f181e' : '#1a2e48');
    dye.addColorStop(0.53, enemy ? '#7b2626' : '#2d4667');
    dye.addColorStop(0.72, enemy ? '#441920' : '#101e38');
    dye.addColorStop(1, enemy ? '#ad3931' : '#2a4d7a');
    pen.fillStyle = dye;
    const flag = new Path2D(
      `M0 -58 Q9 -61 19 -57 T41 ${-56 + ripple}L30 ${-51 + ripple}L35 ${-50 + ripple}L25 ${-45 + ripple}L39 ${-36 + ripple}L32 ${-37 + ripple}L41 ${-32 + ripple}Q33 -30 18 -34T0 -34Z`,
    );
    pen.fill(flag);
    pen.strokeStyle = selected || hover ? '#ffebb0' : '#d4b778';
    pen.lineWidth = selected ? 1.25 : 0.6;
    pen.stroke(flag);
    pen.clip(flag);
    pen.lineWidth = 0.55;
    pen.stroke(
      new Path2D(
        `M2 -56 Q9 -58 19 -55 T40 ${-54 + ripple}M2 -36Q8 -39 18 -36T40 ${-34 + ripple}M3 -60V-32`,
      ),
    );
    pen.translate(14, -46);
    pen.rotate(0.13);
    pen.fillStyle = '#fff1cd';
    pen.fill(new Path2D('M-5 -2L-2 0L0 -4L2 0L5 -2L3 2H-3ZM-3 3H3V4H-3Z'));
    pen.beginPath();
    pen.arc(0, 0, 5.8, 0, Math.PI * 2);
    pen.stroke();
    for (let ray = 0; ray < 16; ray++) {
      pen.fillRect(-0.39, 6.5, 0.78, ray % 2 ? 1.35 : 3.1);
      pen.rotate(Math.PI / 8);
    }
    pen.restore();
  }

  const emblems = new Map(initial.seats.map((seat) => [seat.id, new Path2D(device(seat))]));
  function atlas(info: Intel) {
    const altitude = ctx.camera.position.y;
    if (altitude < 104) return;
    pen.save();
    pen.globalAlpha = MathUtils.smoothstep(altitude, 104, 244);
    pen.textAlign = 'center';
    pen.shadowColor = '#130d06';
    pen.shadowBlur = 5;
    pen.shadowOffsetY = 1;
    const taken: { x: number; y: number }[] = [];
    function label(site: Point, title: string, size: number, icon?: Path2D, color = '#ffe2a8') {
      if (table.written(site)) return;
      const pin = project(site);
      if (pin.depth <= 0) return;
      const objective = project(goal, 5);
      const gate = site === gates.player || site === gates.enemy;
      if (gate) pin.y += 58;
      if (
        !table.active() &&
        (site === goal ||
          (Math.abs(pin.x - objective.x) < 228 &&
            pin.y > objective.y - 142 &&
            pin.y < objective.y + 40))
      )
        return;
      if (taken.some((prev) => Math.abs(prev.x - pin.x) < 107 && Math.abs(prev.y - pin.y) < 47))
        return;
      taken.push(pin);
      pen.save();
      pen.translate(pin.x, pin.y);
      pen.font = `${size < 17 ? 'italic' : 'small-caps'} ${size}px Baskerville, Palatino, Georgia`;
      pen.fillStyle = color;
      if (icon) {
        const court = info.seats.find((seat) => seat === site)!;
        pennon(pen, court.oath, 15, -17, 0.98, court.guard !== 'neutral');
        pen.beginPath();
        pen.arc(0, 0, 16, 0, Math.PI * 2);
        pen.fillStyle = dye(court);
        pen.fill();
        pen.lineWidth = 2;
        pen.strokeStyle = '#f4deb0';
        pen.stroke();
        pen.save();
        pen.scale(0.71, 0.71);
        pen.fillStyle = '#fff0c7';
        pen.fill(icon, 'evenodd');
        pen.restore();
      } else if (!gate) {
        pen.beginPath();
        pen.arc(0, 0, 2.5, 0, Math.PI * 2);
        pen.fill();
      }
      pen.fillStyle = gate ? color : '#fff1cd';
      pen.fillText(title, 0, gate ? 0 : icon ? 37 : 20);
      pen.restore();
    }
    if (ctx.terrain.island && altitude > 580 && (camera.followingQueen() || camera.surveying())) {
      for (const [u, v, name] of [...islandSeats, ...districts]) {
        const site = { x: (u - 546) / (unit * SCALE), z: (v - 363) / (unit * SCALE) };
        const pin = project(site);
        const hero = ctx.commander.position;
        const mark = project({ x: hero.x / SCALE, z: hero.z / SCALE });
        if (
          pin.x < 62 ||
          pin.x > innerWidth - 62 ||
          pin.y < 30 ||
          pin.y > innerHeight - 48 ||
          (Math.abs(mark.x - pin.x) < 96 && Math.abs(mark.y - pin.y) < 52)
        )
          continue;
        label(site, name, islandSeats.some((s) => s[2] === name) ? 19 : 15);
      }
      pen.restore();
      return;
    }
    label(gates.player, 'Ardea Keep', 24, undefined, '#d6eaff');
    label(gates.enemy, 'Pharah Keep', 24, undefined, '#ffc3ae');
    for (const court of info.seats) label(court, court.name, 19, emblems.get(court.id));
    for (const village of info.villages ?? [])
      label(
        village,
        village.name + ' · ' + { wood: 'Timber', farm: 'Food', quarry: 'Stone' }[village.kind],
        16,
      );
    pen.restore();
  }

  const aim = new Path2D(ivory);
  const sight = new Path2D('M0 0L-10 -19L-3 -14L0 -24L3 -14L10 -19Z');
  const checks = new Map<string, { left: number; top: number; time: number; id: string | null }>();
  function openSpan(info: Intel) {
    if (
      info.bridge?.crossing === ford.z &&
      info.tick >= info.bridge.closes &&
      info.tick < info.bridge.opens
    )
      return false;
    if (info.shots.some((shot) => near(shot.from, ford) < 8 || near(shot.to, ford) < 8))
      return false;
    if ([...info.own, ...info.foes].some((unit) => near(unit, ford) < 3.7)) return false;
    return true;
  }
  const roofs: { site: Point; peak: Vector3; radius: number }[] = [
    ...initial.villages!,
    ...initial.seats,
  ].map((site) => ({
    site,
    peak: ctx.toWorld(site, 'oath' in site ? 28 : 16),
    radius: 'oath' in site ? 13 : 22,
  }));
  const bell = ctx.toWorld(fen(initial));
  for (const [east, south] of [
    [10, 23],
    [-4, 29],
    [8, 35],
    [-9, -34],
    [6, -42],
  ]) {
    const site = ctx.toSim({ x: bell.x + east, z: bell.z + south });
    roofs.push({ site, peak: ctx.toWorld(site, 12), radius: 4.65 });
  }
  function clearView(point: Point, lift = 0.15) {
    const from = ctx.camera.position;
    const end = ctx.toWorld(point, lift);
    const east = end.x - from.x,
      south = end.z - from.z;
    for (const { site, peak: roof, radius } of roofs) {
      if (near(site, point) < 3) continue;
      const along =
        ((roof.x - from.x) * east + (roof.z - from.z) * south) / (east * east + south * south);
      if (
        along > 0 &&
        along < 1 &&
        MathUtils.lerp(from.y, end.y, along) < roof.y &&
        Math.hypot(roof.x - from.x - along * east, roof.z - from.z - along * south) < radius
      )
        return false;
    }
    return true;
  }
  let lastPin: ReturnType<typeof project> | undefined;
  const devicesByKind = new Map(
    Object.entries(devices).map(([kind, path]) => [kind, new Path2D(path)]),
  );
  const compass = new Path2D('M0 -11L9 8L0 4L-9 8Z');
  const tail = new Path2D('M-14 8L0 14L14 8L0 20Z');
  function draw(
    info: Intel,
    ids: string[],
    hovered: string | null,
    army:
      | {
          pick(left: number, top: number): string | null;
          center?(id: string): (Point & { y: number }) | undefined;
        }
      | undefined,
    time: number,
    rider?: string,
    retiring?: { point: Point; kind: keyof typeof devices },
  ) {
    const ratio = Math.min(devicePixelRatio, 2);
    if (
      glass.width !== Math.floor(innerWidth * ratio) ||
      glass.height !== Math.floor(innerHeight * ratio)
    ) {
      glass.width = innerWidth * ratio;
      glass.height = innerHeight * ratio;
      pen.scale(ratio, ratio);
      lastPin = undefined;
    }
    table.reveal(camera.ink());
    navigate?.(
      !table.active() && camera.followingQueen() && !camera.wide(),
      travel ?? routePoint,
      !!travel,
    );
    glass.classList.toggle('fr-harvest', harvest.active());
    if (table.active()) {
      lastPin = undefined;
      pen.clearRect(0, 0, innerWidth, innerHeight);
      table.draw(pen, info, ids, hovered, goal, !!bearing.hidden || bearing.disabled, hunting);
      if (camera.ink() < 1) atlas(info);
      route(info, time);
      const seat = oath.active();
      if (seat) {
        const pin = table.project(seat);
        oath.draw(pin, { x: pin.x + 11, y: pin.y - 48 });
      }
      if (time >= until) text(notice, hunting >= 0 ? 'Choose a ruin to inspect' : hint);
      harvest.draw(pen);
      return;
    }
    if (time >= until)
      text(
        notice,
        rider || camera.surveying() || (camera.followingQueen() && !ids.length) ? '' : hint,
      );
    const whole = camera.whole();
    if (inset.hidden !== whole) inset.hidden = whole;
    // Roaming already draws the local compass. The strategy inset is CSS-hidden.
    if (!whole && time >= redraw && !field.classList.contains('roaming')) {
      redraw = time + 0.1;
      const corner = (left: number, top: number) => camera.groundAt(left, top, true);
      map.draw(
        info,
        ids,
        bearing.hidden || bearing.disabled ? undefined : goal,
        [
          corner(0, 0),
          corner(innerWidth, 0),
          corner(innerWidth, innerHeight),
          corner(0, innerHeight),
        ],
        hunting,
      );
    }
    const high = ctx.camera.position.y >= 185;
    const bridge = goal === ford;
    const audience = !!bearing.dataset.seal;
    const farm = goal === fen(info);
    const approach =
      farm && !high
        ? { x: goal.x + 2.8, z: goal.z + 2.4 }
        : !high && bearing.dataset.seal === 'glasscourt'
          ? { x: goal.x - 2.1, z: goal.z }
          : goal;
    const hidden = !high && (camera.crest(approach) !== approach || !clearView(approach));
    let pin = project(approach, farm && !high ? 25 : 0.15);
    const fallback = !army;
    const hitAt = (key: string, left: number, top: number) => {
      const cached = checks.get(key);
      if (
        cached &&
        time - cached.time < 0.085 &&
        Math.abs(cached.left - left) < 2 &&
        Math.abs(cached.top - top) < 2
      )
        return cached.id;
      const id = army?.pick(left, top) ?? null;
      checks.set(key, { left, top, time, id });
      return id;
    };
    bearing.classList.toggle('fr-high', high);
    const title = bearing.querySelector('span')!;
    text(title, (high ? title.dataset.short : title.dataset.full)!);
    if (
      !marker &&
      !fallback &&
      !bridge &&
      !destination &&
      !rider &&
      !retiring &&
      !oath.active() &&
      !harvest.active() &&
      ctx.camera.position.y < 104
    ) {
      if (
        lastPin &&
        Math.abs(lastPin.depth - pin.depth) < 0.05 &&
        Math.abs(lastPin.x - pin.x) < 0.25 &&
        Math.abs(lastPin.y - pin.y) < 0.25
      )
        return;
      lastPin = pin;
    } else lastPin = undefined;
    pen.clearRect(0, 0, innerWidth, innerHeight);
    atlas(info);
    if (travel && (camera.surveying() || (camera.wide() && camera.followingQueen()))) {
      const pin = project(travel, 1);
      if (pin.depth > 0) {
        pen.save();
        pen.translate(pin.x, pin.y);
        pen.strokeStyle = '#101f2a';
        pen.fillStyle = '#ffe191';
        pen.lineWidth = 4;
        pen.rotate(Math.PI / 4);
        pen.strokeRect(-7, -7, 14, 14);
        pen.fillRect(-7, -7, 14, 14);
        pen.restore();
      }
    }
    route(info, time);
    if (stops.length) {
      pen.save();
      pen.font = '600 15px Georgia';
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      let previous: { x: number; y: number } | undefined;
      for (const stop of stops) {
        const { x, y, depth } = project(stop, 3.4);
        if (depth < 1 || x < 60 || x > innerWidth - 60 || y < 86 || y > innerHeight - 100) continue;
        if (previous && Math.abs(previous.x - x) < 112 && Math.abs(previous.y - y) < 38) continue;
        previous = { x, y };
        pen.fillStyle = '#101922eb';
        pen.fillRect(x - 52, y - 13, 104, 26);
        pen.fillStyle = '#ffda93';
        pen.fillRect(x - 52, y + 12, 104, 1);
        pen.fillText(stop.name, x, y);
      }
      pen.restore();
    }
    if (marker) {
      pen.save();
      pen.lineWidth = 1.6;
      trace(marker, 0.47, 'rgba(255,222,141,0.8)');
      // Keep the bearing beside Veyra until the destination is within reach.
      const hero = ctx.toSim(ctx.commander.position);
      if (stops.length && near(hero, marker) > 1.8) {
        const center = project(hero);
        const angle = Math.atan2(marker.z - hero.z, marker.x - hero.x) - camera.yaw();
        pen.translate(center.x, center.y);
        pen.rotate(angle);
        pen.translate(0, -Math.min(92, innerHeight * 0.11));
        pen.strokeStyle = '#241b15';
        pen.fillStyle = '#ffda88';
        pen.stroke(compass);
        pen.fill(compass);
      }
      pen.restore();
    }
    if (retiring) {
      const mark = project(retiring.point, 7.2);
      if (mark.depth > 1 && camera.crest(retiring.point) === retiring.point) {
        pen.save();
        const heading = project({ x: retiring.point.x - 1, z: retiring.point.z }, 7.2);
        const away = MathUtils.clamp((heading.x - mark.x) * 0.26, -24, 24);
        pen.translate(mark.x + away, mark.y - 22 + Math.sin(time * 3) * 2);
        pen.shadowColor = '#0a1422';
        pen.shadowBlur = 4;
        pen.lineWidth = 2;
        pen.strokeStyle = '#172c43';
        pen.fillStyle = '#ffe4a8';
        for (const path of [devicesByKind.get(retiring.kind)!, tail]) {
          if (path === tail) pen.transform(1, 0, -away / 38, 1, 0, 0);
          pen.stroke(path);
          pen.fill(path, 'evenodd');
        }
        pen.restore();
      }
    }
    let riderPin;
    if (rider) {
      const staff = info.foes.some((unit) => unit.id === rider) && army?.center?.(rider);
      if (staff) {
        const base = ctx.toSim(staff);
        const lift = staff.y - ctx.terrain.heightAt(staff.x, staff.z) + 7.4;
        const marker = project(base, lift);
        if (
          marker.depth > 1 &&
          marker.x > 65 &&
          marker.x < innerWidth - 65 &&
          marker.y > 100 &&
          marker.y < innerHeight - 90 &&
          camera.crest(base, lift) === base &&
          clearView(base, lift) &&
          hitAt('rider', marker.x, marker.y + 6) === rider
        ) {
          riderPin = marker;
          pen.save();
          pen.translate(marker.x, marker.y - 5 + Math.sin(time * 3) * 2);
          pen.fillStyle = '#83251e';
          pen.strokeStyle = '#ffd7a5';
          pen.shadowColor = '#22140e';
          pen.shadowBlur = 4;
          pen.fill(sight);
          pen.stroke(sight);
          pen.restore();
        }
      }
    }
    if (sighting.hidden === !!riderPin) sighting.hidden = !riderPin;
    if (fallback) {
      for (const unit of ctx.sim.year.units) {
        if (unit.side === 'enemy' && !info.foes.some((foe) => foe.id === unit.id)) continue;
        banner(
          ctx.sim.at(unit),
          unit.side === 'enemy',
          ids.includes(unit.id),
          unit.id === hovered,
          time,
        );
      }
    }
    const margin = Math.min(201, innerWidth / 2);
    let withdrawn = false;
    if (bridge && !high) {
      const deck =
        !retiring &&
        openSpan(info) &&
        !hidden &&
        [0, 1.15, -1.15, 2.15, -2.15]
          .map((x) => project({ x, z: ford.z }, 0.24))
          .find(
            (mark, index) =>
              mark.depth > 2 &&
              mark.x > 45 &&
              mark.x < innerWidth - 45 &&
              mark.y > 150 &&
              mark.y < innerHeight - 100 &&
              !hitAt(`deck${index}`, mark.x, mark.y) &&
              !hitAt(`line${index}`, mark.x, mark.y - 16),
          );
      if (deck) pin = deck;
      else withdrawn = true;
    }
    bearing.style.visibility = withdrawn ? 'hidden' : '';
    const towardCentre = pin.x < innerWidth * 0.3 ? 1 : -1;
    const offset =
      high && hunting < 0
        ? 0
        : hunting >= 0 || bridge || (audience && !hidden)
          ? towardCentre * Math.min(245, innerWidth * 0.22)
          : 0;
    const lowFarm =
      farm &&
      ctx.camera.position.y - ctx.terrain.heightAt(ctx.camera.position.x, ctx.camera.position.z) <
        9;
    const left = lowFarm
      ? margin + 24
      : pin.depth <= 0
        ? pin.x > innerWidth / 2
          ? margin
          : innerWidth - margin
        : MathUtils.clamp(pin.x + offset, margin, innerWidth - margin);
    const top = lowFarm
      ? 140
      : pin.depth <= 0
        ? 185
        : MathUtils.clamp(
            pin.y -
              (high && hunting < 0
                ? -15
                : hunting >= 0
                  ? 94
                  : bridge
                    ? MathUtils.clamp(5400 / pin.depth, 86, 210)
                    : hidden
                      ? 20
                      : 10),
            left < 485 ? 192 : 135,
            innerHeight - 200,
          );
    bearing.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px) translate(-50%,-100%)`;
    const sworn = oath.active();
    if (sworn) {
      const spot = project(sworn, 8);
      const origin =
        bearing.dataset.seal === sworn.id
          ? { x: left, y: top - (high ? 15 : 23) }
          : spot.depth > 0
            ? spot
            : { x: innerWidth * 0.72, y: innerHeight * 0.55 };
      oath.draw(
        origin,
        bearing.dataset.seal === sworn.id
          ? { x: origin.x + 32, y: origin.y - 5 }
          : whole
            ? { x: spot.x + 22, y: spot.y - 9 }
            : map.endpoint(sworn),
      );
    }
    if (riderPin) {
      const across = MathUtils.clamp(
        riderPin.depth > 0 ? riderPin.x : riderPin.x > innerWidth / 2 ? 74 : innerWidth - 74,
        74,
        innerWidth - 74,
      );
      const desired = riderPin.depth > 0 ? riderPin.y - 32 : 164;
      const above =
        Math.abs(across - left) < 208 && desired > top - 106 && desired < top + 75
          ? top > 216
            ? top - 112
            : top + 82
          : desired;
      sighting.style.transform = `translate(${across}px,${MathUtils.clamp(above, 92, innerHeight - 185)}px) translate(-50%,-100%)`;
    }
    harvest.draw(pen);
    if (hunting >= 0 && !bearing.disabled && !info.relics?.crown) {
      for (const guard of info.relics!.sites[hunting].guards) {
        const mark = project(guard, 3.5);
        if (mark.depth < 2 || mark.depth > 175) continue;
        pen.save();
        pen.translate(mark.x, mark.y);
        pen.strokeStyle = '#f3dbad';
        pen.lineWidth = 1;
        pen.fillStyle = '#421f18';
        const shield = new Path2D('M-9 -10L0 -13L9 -10L7 3L0 12L-7 3Z');
        pen.fill(shield);
        pen.stroke(shield);
        pen.stroke(new Path2D('M-4 -6L4 4M4 -6L-4 4'));
        pen.restore();
      }
    }
    if (
      goal === fen(info) ||
      bearing.disabled ||
      bearing.hidden ||
      withdrawn ||
      (hidden && hunting < 0) ||
      (high && hunting < 0) ||
      (audience && army?.pick(pin.x, pin.y))
    )
      return;
    if (
      pin.depth > 0 &&
      (Math.abs(left - pin.x) > 25 || top < pin.y - 14) &&
      pin.x > 12 &&
      pin.x < innerWidth - 12 &&
      pin.y > 50 &&
      pin.y < innerHeight - 90
    ) {
      pen.save();
      pen.lineWidth = 1;
      pen.strokeStyle = '#fff0c8';
      pen.shadowColor = '#312315';
      pen.shadowBlur = 2;
      pen.beginPath();
      const from = top - (high ? 15 : 23);
      const side = Math.abs(left - pin.x) > 45 ? Math.sign(pin.x - left) : 0;
      pen.moveTo(left + side * (high ? 15 : 22), side ? from : top);
      if (side) pen.quadraticCurveTo(pin.x, from, pin.x, pin.y - 18);
      else pen.lineTo(pin.x, pin.y - 18);
      pen.stroke();
      pen.translate(pin.x, pin.y);
      pen.scale(0.63, 0.63);
      pen.strokeStyle = '#342318';
      pen.fillStyle = '#fff5d5';
      pen.stroke(aim);
      pen.fill(aim, 'evenodd');
      pen.restore();
    }
  }

  let lastMotes = -1;
  function motes(time: number) {
    if (time - lastMotes < 0.031) return;
    lastMotes = time;
    const width = innerWidth;
    const height = innerHeight;
    if (ash.canvas.width !== width || ash.canvas.height !== height) {
      ash.canvas.width = width;
      ash.canvas.height = height;
    }
    ash.clearRect(0, 0, width, height);
    for (let index = 1; index <= (title.hidden ? 58 : 230); index++) {
      const depth = (index * 0.78539) % 1;
      const speed = (depth * depth + 0.13) * time;
      const left =
        (width * index * 0.618034 + 24 * Math.sin(index + speed * 0.6) + 14 * speed) % width;
      const top = height - ((index * height * 0.3660254 + 25 * speed) % height);
      const power = Math.sin(index * 391 + time * 0.95) ** 2;
      const size = 0.45 + depth * depth * 1.8;
      ash.globalAlpha = power * (title.hidden ? 0.47 : 0.8);
      ash.fillStyle = index % 4 === 0 ? '#f9a65a' : '#ffe7bf';
      ash.fillRect(left, top, size, size * (0.7 + power));
    }
  }

  let previous = '';
  let exposure = -1;
  function show(mode: 'enter' | 'cinema' | 'field' | 'ending', seconds = 0) {
    if (previous !== mode) {
      previous = mode;
      title.hidden = mode !== 'enter';
      cinema.hidden = mode !== 'cinema';
      field.hidden = mode !== 'field';
      if (field.hidden) table.reveal(0);
      ash.canvas.hidden = mode === 'field';
      if (mode === 'ending') ash.canvas.removeAttribute('style');
    }
    if (!cinema.hidden && exposure !== seconds) {
      exposure = seconds;
      const caption = ctx.sim.year.openCampaign
        ? seconds < 3.8
          ? 'Ardea wakes with the fishing boats.'
          : seconds < 8.2
            ? 'Livia gave Veyra his first job unloading fish here.'
            : 'She paid the market fee at sunrise. Now a guard wants her to pay again.'
        : seconds < 4.85
          ? 'The river feeds Ardea. Every morning, boats bring fish from the coast.'
          : seconds < 11.9
            ? 'The crews know Veyra by name. He grew up carrying their catch to market.'
            : 'Today the boats stayed in port. No catch means no pay for Veyra.';
      const note = get('scene-note');
      if (note.textContent !== caption) note.textContent = caption;
      cinema.style.setProperty('--black', String(1 - MathUtils.smoothstep(seconds, 0, 0.65)));
      cinema.style.setProperty(
        '--bars',
        `${8 * (1 - (ctx.sim.year.openCampaign ? MathUtils.smoothstep(seconds, 10, 13) : MathUtils.smoothstep(seconds, 14, 18.6)))}vh`,
      );
      ash.canvas.style.clipPath = `inset(${cinema.style.getPropertyValue('--bars')} 0)`;
      ash.canvas.style.opacity = String(
        MathUtils.smoothstep(seconds, 1.8, 6) * (1 - MathUtils.smoothstep(seconds, 11, 15)),
      );
    }
  }
  return {
    root,
    field,
    navigate,
    harvest,
    witness: oath.witness,
    controls: card.controls,
    mourn: card.mourn,
    clearLosses: card.clearLosses,
    reply(value: string) {
      if (value) hint = '';
      card.reply(value);
    },
    cancelRoute: () => {
      destination = undefined;
    },
    enter,
    map,
    table,
    box,
    marker(point?: Point, nearby: typeof stops = [], target = point, waypoint?: Point) {
      stops = nearby;
      routePoint = target;
      travel = waypoint;
      if (marker !== point) lastPin = undefined;
      marker = point;
    },
    bearing,
    sighting,
    show,
    motes,
    message,
    order,
    refresh,
    draw,
    project,
    fieldPoint,
    goal: () => goal,
  };
}
