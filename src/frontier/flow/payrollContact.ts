import { Vector3 } from 'three/webgpu';
import { intakeCase, payrollYard, type Payroll, type Point } from '../../sim/payroll';
import type { FrontierContext } from '../types';
import type { payrollScene } from '../world/payroll';

type Offer = { key: string; target: Point };
export type FreightWork = 'take' | 'read' | 'lift' | 'match' | 'seal' | 'present';
export type FreightStroke = { work: FreightWork; lot: number; amount: number };

export function freightWork(s: Payroll, { key, target }: Offer): FreightWork | undefined {
  if (!s.guardTrade && s.entry !== 'records') return;
  if (target === intakeCase(s) && s.caseOwner === 'intake' && key === 'KeyE') return 'take';
  if (s.booking && target === s.booking.guard && key === 'KeyE') return 'present';
  if (!payrollYard(s).yardLots.includes(target)) return;
  if (s.load === 'sealed') return key === 'KeyQ' ? 'read' : 'lift';
  if (s.load === 'open') return key === 'KeyQ' ? 'seal' : 'match';
}

// Project onto the intended path. Reversing or slipping to the side loses contact.
export function strokeAmount(x: number, y: number, dx: number, dy: number) {
  const length = Math.hypot(dx, dy);
  const offset = Math.abs(x * dy - y * dx) / length;
  return Math.max(0, Math.min(1, (x * dx + y * dy) / (length * length), 1 - (offset - 24) / 48));
}

const words = {
  take: 'Draw the case to you',
  read: 'Wipe the stamp',
  lift: 'Lift the lid',
  match: 'Slide the docket',
  seal: 'Pull the lid shut',
  present: 'Pass the seal to the escort',
};
type Grip = {
  lot: number;
  offer: Offer;
  work: FreightWork;
  dx: number;
  dy: number;
  node: HTMLButtonElement;
};
type Drag = Grip & { id?: number; x: number; y: number; amount: number; presented: boolean };

export function payrollContact(
  panel: HTMLElement,
  camera: FrontierContext['camera'],
  draw: ReturnType<typeof payrollScene>,
  commit: (offer: Offer, work: FreightWork) => void,
  steady: () => void,
) {
  const start = new Vector3(),
    end = new Vector3();
  const grips = new Map<string, Grip>();
  const arrows = new Set<string>();
  let drag: Drag | undefined;
  function begin(g: Grip, x = 0, y = 0, id?: number) {
    if (drag || g.node.hidden) return;
    drag = { ...g, x, y, id, amount: 0, presented: false };
    arrows.clear();
    steady();
    g.node.classList.add('holding');
    if (id !== undefined) g.node.setPointerCapture(id);
  }
  function move(amount: number) {
    if (!drag) return;
    drag.amount = amount;
    draw.hands.stroke = { work: drag.work, lot: drag.lot, amount };
    if (amount < 0.88) drag.presented = false;
  }
  function finish(release = false) {
    const g = drag;
    if (!g) return;
    drag = undefined;
    draw.hands.stroke = undefined;
    g.node.classList.remove('holding', 'ready');
    if (g.id !== undefined && g.node.hasPointerCapture(g.id)) g.node.releasePointerCapture(g.id);
    if (release && g.presented && g.amount >= 0.88) commit(g.offer, g.work);
  }
  function make(offer: Offer, work: FreightWork) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'ard-contact';
    node.append(document.createElement('span'));
    panel.append(node);
    const grip = { node, offer, work, lot: -1, dx: 0, dy: 0 };
    node.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      begin(grip, e.clientX, e.clientY, e.pointerId);
    };
    node.onpointermove = (e) => {
      if (drag && drag.id === e.pointerId)
        move(strokeAmount(e.clientX - drag.x, e.clientY - drag.y, drag.dx, drag.dy));
    };
    node.onpointerup = (e) => {
      if (drag?.id === e.pointerId) {
        move(strokeAmount(e.clientX - drag.x, e.clientY - drag.y, drag.dx, drag.dy));
        finish(true);
      }
    };
    node.onpointercancel = node.onlostpointercapture = (e) => {
      if (drag?.id === e.pointerId) finish();
    };
    return grip;
  }
  function press(code: string) {
    if (drag) {
      if (code.startsWith('Arrow') && drag.id === undefined) {
        arrows.add(code);
        return true;
      }
      if (code === drag.offer.key) return true;
      finish();
      if (code === 'Escape') return true;
    }
    const g = grips.get(code);
    if (!g || g.node.hidden) return false;
    begin(g);
    return true;
  }
  function release(code: string) {
    arrows.delete(code);
    if (drag && drag.id === undefined && drag.offer.key === code) finish(true);
  }
  function update(s: Payroll, offers: Offer[], dt: number) {
    if (
      drag &&
      !offers.some(
        (o) =>
          o.key === drag!.offer.key &&
          o.target === drag!.offer.target &&
          freightWork(s, o) === drag!.work,
      )
    )
      finish();
    if (drag && drag.id === undefined) {
      const x = Number(arrows.has('ArrowRight')) - Number(arrows.has('ArrowLeft'));
      const y = Number(arrows.has('ArrowDown')) - Number(arrows.has('ArrowUp'));
      const dot = x * drag.dx + y * drag.dy;
      if (Math.abs(dot) >= Math.hypot(drag.dx, drag.dy) * 0.5)
        move(Math.max(0, Math.min(1, drag.amount + Math.sign(dot) * dt * 1.55)));
    }
    // An up event can carry new coordinates. Only commit a stroke which
    // reached the green release cue during a live update.
    if (drag) {
      drag.presented = drag.amount >= 0.88;
      drag.node.classList.toggle('ready', drag.presented);
    }
    for (const [key, grip] of grips) {
      if (!offers.some((o) => o.key === key && freightWork(s, o))) grip.node.hidden = true;
    }
    for (const offer of offers) {
      const work = freightWork(s, offer);
      if (!work) continue;
      const g = grips.get(offer.key) ?? make(offer, work);
      grips.set(offer.key, g);
      g.work = work;
      g.offer = offer;
      const node = g.node;
      if (drag && drag.node !== node) {
        node.hidden = true;
        continue;
      }
      g.lot = payrollYard(s).yardLots.indexOf(offer.target);
      draw.anchor(work, g.lot, start, end);
      start.project(camera);
      end.project(camera);
      node.hidden =
        !drag && (Math.abs(start.z) >= 1 || Math.abs(start.x) > 0.98 || Math.abs(start.y) > 0.95);
      if (node.hidden) continue;
      node.style.left = 50 + 50 * start.x + '%';
      node.style.top = 50 - 50 * start.y + '%';
      if (drag) continue;
      const x = (end.x - start.x) * innerWidth * 0.5,
        y = (start.y - end.y) * innerHeight * 0.5;
      const length = Math.hypot(x, y);
      const scale = Math.max(74, Math.min(length, 155)) / (length || 1);
      g.dx = Math.round(x * scale);
      g.dy = Math.round(y * scale) || (g.dx ? 0 : 76);
      if (node.dataset.work !== work) node.dataset.work = work;
      if (node.dataset.dx !== String(g.dx) || node.dataset.dy !== String(g.dy)) {
        node.dataset.dx = String(g.dx);
        node.dataset.dy = String(g.dy);
        node.style.setProperty('--angle', Math.atan2(g.dy, g.dx) + 'rad');
      }
      const arrow = Math.abs(g.dx) > Math.abs(g.dy) ? (g.dx > 0 ? '→' : '←') : g.dy > 0 ? '↓' : '↑';
      const price = work === 'present' || (work === 'seal' && s.guardTrade && !s.booking) ? ' · 2 gold' : '';
      const label = words[work] + price + ' · Hold ' + offer.key.slice(-1) + ' + ' + arrow;
      if (node.firstElementChild!.textContent !== label)
        node.firstElementChild!.textContent = label;
    }
  }
  return { update, press, release, cancel: () => finish() };
}
