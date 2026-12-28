import { atCrate, gripRange, crateDrop, streetKey } from '../../sim/street-turn';
import type { contestedTurn } from './kitchenTurn';
import { dragKeys } from './streetDrag';

type Point = { x: number; z: number };
export function streetGrip(
  field: HTMLElement,
  turn: ReturnType<typeof contestedTurn>,
  project: (p: Point, h: number) => { x: number; y: number },
) {
  const grip = document.createElement('button');
  grip.className = 'ard-grip';
  grip.hidden = true;
  grip.type = 'button';
  const hint = document.createElement('span');
  grip.append(hint);
  field.append(grip);
  let drag:
    | { id: number; x: number; y: number; fx: number; fy: number; kind: 'crate' | 'cart' }
    | undefined;
  let fx = 0,
    fy = 0;
  function release() {
    if (!drag) return;
    const { id, kind } = drag;
    drag = undefined;
    turn.drag([]);
    const e = turn.encounter;
    if (e && turn.live && (kind === 'crate' ? e.duty?.shared : turn.cart.gripped || e.reaching))
      streetKey(e, turn.cart);
    if (grip.hasPointerCapture(id)) grip.releasePointerCapture(id);
    window.removeEventListener('blur', release);
  }
  grip.onclick = (ev) => {
    if (ev.detail === 0 && turn.live && turn.encounter) streetKey(turn.encounter, turn.cart);
  };
  grip.onpointerdown = (ev) => {
    const e = turn.encounter;
    if (!turn.live || drag || !ev.isPrimary || ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();
    const kind = grip.dataset.load === 'crate' ? 'crate' : 'cart';
    if (e) {
      if (!(kind === 'crate' ? e.duty?.shared : turn.cart.gripped || e.reaching))
        streetKey(e, turn.cart);
      if (!(kind === 'crate' ? e.duty?.shared : turn.cart.gripped || e.reaching)) return;
    } else if (!turn.cart.gripped) return;
    drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, fx, fy, kind };
    grip.setPointerCapture(ev.pointerId);
    window.addEventListener('blur', release);
  };
  grip.onpointermove = (ev) => {
    if (drag && drag.id === ev.pointerId)
      turn.drag(dragKeys(drag.kind, ev.clientX - drag.x, ev.clientY - drag.y, drag.fx, drag.fy));
  };
  grip.onpointerup =
    grip.onpointercancel =
    grip.onlostpointercapture =
      (ev) => {
        if (ev.pointerId === drag?.id) release();
      };
  return (active: boolean) => {
    const e = turn.encounter;
    const d = e?.duty;
    const crate = d?.stage === 'work';
    const c = turn.cart;
    const available = e
      ? d && e.phase !== 'done' && d.stage !== 'return' &&
        (crate ? d.progress < crateDrop.progress && atCrate(e) : c.gripped || e.reaching || gripRange(e, c))
      : c.gripped;
    if (!active || !available) {
      release();
      if (!grip.hidden) grip.hidden = true;
      return;
    }
    const kind = crate ? 'crate' : 'cart';
    const held = crate ? d.shared : c.gripped || e?.reaching;
    if (drag && (drag.kind !== kind || !held || document.querySelector('dialog[open]'))) release();
    const dx = crate ? -1 : Math.cos(c.yaw),
      dz = crate ? 0 : -Math.sin(c.yaw);
    const axle = e?.cart ?? turn.body.position;
    const x = crate && e ? e.worker.x - 0.625 : axle.x - dx;
    const z = crate && e ? e.worker.z : axle.z - dz;
    const h = crate ? 1.08 : 0.93;
    const p = project({ x, z }, h),
      q = project({ x: x + dx, z: z + dz }, h);
    fx = (q.x - p.x) * innerWidth;
    fy = (p.y - q.y) * innerHeight;
    if (grip.hidden) grip.hidden = false;
    if (grip.dataset.load !== kind) {
      grip.dataset.load = kind;
      hint.textContent = crate ? 'Drag toward the counter'
        : e ? 'Drag to push · Pull back to brace'
        : 'Drag left for wages · Up-left for Marcus · Pull back to brace';
      grip.setAttribute(
        'aria-label',
        crate ? 'Carry the crate toward the kitchen' : 'Push, steer or brace the cart',
      );
      grip.setAttribute('aria-keyshortcuts', crate ? 'E D' : 'E W A S D');
    }
    grip.classList.toggle('pulling', !!drag);
    grip.style.left = (1 + p.x) * 50 + '%';
    grip.style.top = (1 - p.y) * 50 + '%';
    grip.style.setProperty('--angle', Math.atan2(fy, fx) + 'rad');
  };
}
