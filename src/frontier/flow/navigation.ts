import { districtX, districtZ } from '../../sim/intake-road';
import { shipmentFork, yardArea, intakeRail, warehouseGate } from '../../sim/payroll';
import { merchantHandoff } from '../../sim/route-operation';
import { harborSites } from '../../sim/harbor-operation';
import { workshopOffer } from '../../sim/trades';
import { cartHandle } from '../world/handcart';
import { toBaker, toKitchen } from '../world/work';
import { streets } from '../world/ardea';
import aerial from '../../../docs/island.webp';
import { unit } from '../world/scale';
import type { FrontierContext } from '../types';
import type { Point } from './camera';

const labels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export function directionTo(from: Point, to: Point) {
  const heading = Math.atan2(to.x - from.x, to.z - from.z);
  return labels[Math.round(bearingOf(heading) / 45) % 8];
}

// The rider faces +Z at zero. The survey measures clockwise from -Z.
export function bearingOf(heading: number) {
  return (((180 - (heading * 180) / Math.PI) % 360) + 360) % 360;
}

function localSpan(mounted: boolean) {
  return mounted ? 122 : 84;
}

export function navigation(ctx: FrontierContext, field: HTMLElement) {
  const panel = document.createElement('div');
  panel.className = 'fr-navigation';
  panel.hidden = true;
  panel.innerHTML = `<div class="fr-minimap" role="img" aria-label="Local map, north up">
    <canvas width="320" height="320"></canvas>
    <svg viewBox="-80 -80 160 160" aria-hidden="true">
      <circle r="78" fill="none" stroke="#dabb77" stroke-width="2"/>
      <circle r="75" fill="none" stroke="#f6dca6" stroke-width="3" stroke-dasharray="1 8.8175"/>
      <path d="M-6 -77L0 -70L6 -77Z" fill="#ffe1a0"/>
      <text y="-57" text-anchor="middle" fill="#fff2ce" stroke="#17222b" stroke-width="3" paint-order="stroke" font-size="14">N</text>
      <path class="fr-needle" d="M0 -13L9 9L0 5L-9 9Z" stroke="#112536" stroke-width="2" stroke-linejoin="round" fill="#fff5d4"/>
    </svg></div><output class="fr-destination" hidden></output>
    <canvas class="fr-heading" width="640" height="84" role="img"></canvas>`;
  field.append(panel);
  const [map, strip] = panel.querySelectorAll('canvas');
  const destination = panel.querySelector('output')!;
  const needle = panel.querySelector<SVGPathElement>('.fr-needle')!;
  const terrain = map.getContext('2d')!;
  const pen = strip.getContext('2d')!;
  const pointer = new Path2D('M154 40L160 33L166 40Z');
  // Keep the survey in world coordinates. Only the camera transform changes while riding.
  const roads = new Path2D();
  for (const street of streets) {
    roads.moveTo(street[0][0], street[0][1]);
    for (let i = 1; i < street.length; i++) roads.lineTo(street[i][0], street[i][1]);
  }
  pen.scale(2, 2);
  pen.font = 'bold 14px Georgia, serif';
  pen.textAlign = 'center';
  let prepared: { x: number; z: number; span: number } | undefined;
  function drawAerial(image: ImageBitmap | HTMLImageElement, x: number, z: number, span: number) {
    const scale = image.width / 1120;
    const size = span * unit * scale;
    terrain.fillStyle = '#173947';
    terrain.fillRect(0, 0, 320, 320);
    terrain.drawImage(
      image,
      (546 + x * unit) * scale - size / 2,
      (363 + z * unit) * scale - size / 2,
      size,
      size,
      0,
      0,
      320,
      320,
    );
  }
  // Decode away from the first movement frame. Drawing a fresh 26 MP WebP
  // directly into the compass can block the main thread for a quarter second.
  let image: ImageBitmap | HTMLImageElement | undefined;
  void fetch(aerial)
    .then((response) => response.blob())
    .then((blob) => createImageBitmap(blob))
    .then((bitmap) => {
      image = bitmap;
      // Paint the starting crop on the hidden canvas during idle time. The first
      // live draw still adds streets, labels and the current objective.
      if (typeof requestIdleCallback === 'function')
        requestIdleCallback(() => {
          if (oldSpan || !panel.hidden || !panel.isConnected) return;
          const { x, z } = ctx.commander.position;
          const span = localSpan(ctx.commander.mounted);
          drawAerial(bitmap, x, z, span);
          prepared = { x, z, span };
        });
    })
    .catch(() => {
      const fallback = new Image();
      fallback.onload = () => {
        image = fallback;
      };
      fallback.src = aerial;
    });
  const landmarks = [
    { x: -190, z: -154, name: 'Riverside prison' },
    { ...cartHandle, name: 'Livia' },
    { x: -258.15, z: 3.3, name: 'Home' },
    { x: toKitchen.at(-1)![0], z: toKitchen.at(-1)![1], name: 'Crew' },
    { x: toBaker.at(-1)![0], z: toBaker.at(-1)![1], name: 'Baker' },
  ];
  let last = NaN,
    lastStrip = NaN,
    previous = '',
    oldX = NaN,
    oldZ = NaN,
    oldSpan = 0,
    goalX: number | undefined,
    goalZ: number | undefined;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.textContent = 'M · Map';
  toggle.className = 'fr-chart-toggle';
  toggle.setAttribute('aria-expanded', 'false');
  panel.append(toggle);
  toggle.onclick = () => {
    const big = panel.classList.toggle('fr-chart');
    toggle.setAttribute('aria-expanded', String(big));
    toggle.textContent = big ? 'M · Close map' : 'M · Map';
    toggle.blur();
  };
  const trail: Point[] = [];
  let oldArea: Point | undefined;
  function draw(
    show: boolean,
    target?: Point,
    tracking = false,
    squad?: Point,
    area?: Point & { width: number; depth: number },
  ) {
    const visible =
      show && (panel.parentElement !== field || field.classList.contains('roaming')) && !!image;
    if (panel.hidden === visible) panel.hidden = !visible;
    if (!visible || !image) return;
    const { position, heading, mounted } = ctx.commander;
    const { x, z } = squad ?? position;
    const prev = trail.at(-1);
    if (!prev || Math.hypot(x - prev.x, z - prev.z) >= 3) {
      trail.push({ x, z });
      if (trail.length > 512) trail.shift();
    }
    // Tactical view faces the pier, while the rider is still parked at Hollow.
    const degrees = bearingOf(
      squad
        ? Math.atan2(-ctx.camera.matrixWorld.elements[8], -ctx.camera.matrixWorld.elements[10])
        : heading,
    );
    if (degrees !== last) {
      last = degrees;
      needle.setAttribute('transform', `rotate(${degrees})`);
    }
    // The raid shows the compass needle but hides the separate heading strip.
    if (lastStrip !== degrees && !panel.parentElement?.classList.contains('ard-raid')) {
      lastStrip = degrees;
      pen.clearRect(0, 0, 320, 42);
      const center = Math.round(degrees / 15);
      for (let i = center - 6; i <= center + 6; i++) {
        const at = 160 + (i * 15 - degrees) * 2;
        pen.fillStyle = i % 24 === 0 ? '#ffcb72' : '#fff0ce';
        if (i % 3 === 0) pen.fillText(labels[((i + 24) % 24) / 3], at, 18);
        pen.fillRect(at - 0.5, 23, 1, i % 3 ? 4 : 8);
      }
      pen.fillStyle = '#ffd184';
      pen.fill(pointer);
      const direction = labels[Math.round(degrees / 45) % 8];
      if (previous !== direction) strip.setAttribute('aria-label', 'Facing ' + direction);
      previous = direction;
    }
    const expanded = panel.classList.contains('fr-chart');
    const mission = panel.parentElement !== field;
    const span = expanded ? 310 : squad ? 50 : area ? 54 : localSpan(mounted);
    if (
      destination.hidden !== tracking &&
      x === oldX &&
      z === oldZ &&
      span === oldSpan &&
      oldArea === area &&
      goalX === target?.x &&
      goalZ === target?.z
    )
      return;
    oldX = x;
    oldZ = z;
    oldSpan = span;
    oldArea = area;
    goalX = target?.x;
    goalZ = target?.z;
    if (prepared?.x !== x || prepared.z !== z || prepared.span !== span)
      drawAerial(image, x, z, span);
    prepared = undefined;
    // Draw the same streets used by the terrain and pedestrian routes.
    if (Math.abs(x + 220) < 160 + span / 2 && Math.abs(z) < 260 + span / 2) {
      const scale = 320 / span;
      terrain.save();
      terrain.setTransform(scale, 0, 0, scale, 160 - x * scale, 160 - z * scale);
      terrain.strokeStyle = '#e3c187';
      terrain.lineWidth = 4;
      terrain.stroke(roads);
      if (ctx.sim.year.household?.day) {
        terrain.translate(districtX, districtZ);
        terrain.fillStyle = '#65554b';
        terrain.strokeStyle = '#332e2a';
        terrain.lineWidth = 0.8;
        for (const [u, v, w, h] of [
          [-218.5, -21, 8.5, 13],
          [-210, -21, 12.5, 10],
          [-212, -36, 7, 8],
          [-227, -68, 12, 22],
        ]) {
          terrain.fillRect(u, v, w, h);
          terrain.strokeRect(u, v, w, h);
        }
        // The raised transfer galleries cross two open streets.
        terrain.lineWidth = 1.6;
        terrain.beginPath();
        terrain.moveTo(-209.24, -21);
        terrain.lineTo(-209.24, -28);
        terrain.moveTo(-210.2, -36);
        terrain.lineTo(-217.72, -46);
        terrain.stroke();
        terrain.strokeStyle = '#e3c187';
        terrain.lineWidth = 3.5;
        terrain.beginPath();
        terrain.moveTo(-235, 0);
        terrain.lineTo(-174, 0);
        terrain.moveTo(-218, -districtZ);
        terrain.arcTo(-214, -districtZ, -214, -4 - districtZ, 4);
        terrain.lineTo(-214, -16);
        terrain.moveTo(-221.1, 0);
        terrain.lineTo(-221.1, 16.4);
        terrain.lineTo(-230.7, 16.4);
        terrain.moveTo(-202.5, 0);
        terrain.lineTo(-202.5, -16);
        terrain.stroke();
      }
      terrain.restore();
    }
    for (const h of ctx.terrain.island?.quarter ?? []) {
      if (Math.abs(h.u - x) > span / 2 + 6 || Math.abs(h.v - z) > span / 2 + 6) continue;
      terrain.save();
      terrain.translate(160 + ((h.u - x) * 320) / span, 160 + ((h.v - z) * 320) / span);
      terrain.rotate(-h.yaw);
      const k = (h.size * 320) / span;
      terrain.fillStyle = '#4f402f';
      terrain.fillRect(-4 * k, -3.5 * k, 8 * k, 7.6 * k);
      terrain.fillStyle =
        ['#b46845', '#656577', '#cd8655'][h.style] ??
        (h.style === 7 ? '#d8bc92' : h.style === 8 ? '#be7553' : '#837668');
      terrain.fillRect(-3.6 * k, -3.1 * k, 7.2 * k, 6.2 * k);
      terrain.restore();
    }
    terrain.beginPath();
    for (const [i, step] of trail.entries()) {
      const a = 160 + ((step.x - x) * 320) / span,
        b = 160 + ((step.z - z) * 320) / span;
      if (i === 0 || Math.hypot(step.x - trail[i - 1].x, step.z - trail[i - 1].z) > 10)
        terrain.moveTo(a, b);
      else terrain.lineTo(a, b);
    }
    terrain.strokeStyle = '#92f2e6';
    terrain.lineWidth = 3;
    terrain.stroke();
    const occupied = [
      { x: 160, z: 160, width: 32 },
      { x: 160, z: 44, width: 32 },
    ];
    terrain.font = 'bold 19px Georgia';
    terrain.textAlign = 'center';
    terrain.lineJoin = 'round';
    terrain.strokeStyle = '#1b1b19';
    terrain.lineWidth = 5;
    terrain.fillStyle = '#fff0c4';
    function label(u: number, v: number, name: string) {
      const a = 160 + ((u - x) * 320) / span,
        b = 160 + ((v - z) * 320) / span;
      if (Math.hypot(a - 160, b - 160) > 122) return;
      const width = terrain.measureText(name).width / 2;
      const side = a < 160 ? -1 : 1,
        above = b < 160 ? -1 : 1;
      for (const [x, z] of [
        [a, b + above * 22],
        [a + side * 44, b + above * 32],
        [a - side * 48, b + above * 32],
        [a, b + above * 58],
      ]) {
        if (
          Math.hypot(Math.abs(x - 160) + width, Math.abs(z - 160) + 10) > 144 ||
          occupied.some((p) => Math.abs(p.x - x) < width + p.width + 8 && Math.abs(p.z - z) < 34)
        )
          continue;
        terrain.beginPath();
        terrain.arc(a, b, 4, 0, Math.PI * 2);
        terrain.stroke();
        terrain.fill();
        terrain.strokeText(name, x, z + 6);
        terrain.fillText(name, x, z + 6);
        occupied.push({ x, z, width });
        break;
      }
    }
    if (squad) {
      // The live pier and its signal are built above water, after the island survey.
      const k = 320 / span;
      terrain.save();
      terrain.translate(160 - x * k, 160 - z * k);
      terrain.scale(k, k);
      terrain.fillStyle = '#846448';
      terrain.fillRect(-17, -94, 14, 15);
      terrain.fillStyle = '#c59b68';
      terrain.fillRect(-17, -88, 14, 3);
      terrain.restore();
      label(harborSites.signal.x, harborSites.signal.z, 'Signal');
      label(harborSites.quay.x, harborSites.quay.z, 'Quay');
    }
    if (mission) {
      label(yardArea.x, yardArea.z, 'Yard');
      label(shipmentFork.x, shipmentFork.z, 'East fork');
      label(intakeRail.x, intakeRail.z, 'Intake');
      label(merchantHandoff.x, merchantHandoff.z, 'Mill');
      if (!expanded && !area) label(warehouseGate.x, warehouseGate.z, 'Gate');
    } else {
      for (const h of landmarks) {
        if (h.name !== 'Riverside prison' || ctx.sim.year.household?.day) label(h.x, h.z, h.name);
      }
    }
    if (!mission)
      for (const h of ctx.terrain.island?.workshops ?? []) {
        if (Math.abs(h.x - x) > span / 2 || Math.abs(h.z - z) > span / 2) continue;
        const offer = workshopOffer(h.id);
        if (offer) label(h.x, h.z, offer.name);
      }
    destination.hidden = !tracking;
    if (area) {
      const scale = 320 / span;
      terrain.save();
      terrain.translate(160 + (area.x - x) * scale, 160 + (area.z - z) * scale);
      terrain.fillStyle = '#ffbf3544';
      terrain.strokeStyle = '#ffcb57';
      terrain.lineWidth = 3;
      terrain.beginPath();
      terrain.rect(
        (-area.width * scale) / 2,
        (-area.depth * scale) / 2,
        area.width * scale,
        area.depth * scale,
      );
      terrain.fill();
      terrain.stroke();
      terrain.restore();
    }
    if (target) {
      const point = panel.parentElement === field ? ctx.toWorld(target) : target;
      const dx = point.x - x,
        dz = point.z - z;
      const distance = Math.hypot(dx, dz);
      if (tracking) {
        const text = Math.round(distance) + ' m · Esc to clear';
        if (destination.textContent !== text) destination.textContent = text;
      }
      if (distance < 2) return;
      const factor = Math.max(36, Math.min((distance * 320) / span, 120)) / distance;
      terrain.save();
      terrain.translate(160 + dx * factor, 160 + dz * factor);
      terrain.rotate(Math.PI / 4);
      terrain.fillStyle = '#ffcb57';
      terrain.strokeStyle = '#331c0b';
      terrain.lineWidth = 4;
      terrain.fillRect(-8, -8, 16, 16);
      terrain.strokeRect(-8, -8, 16, 16);
      terrain.restore();
    }
  }
  return Object.assign(draw, { panel, toggle, trail });
}
