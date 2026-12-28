import { Vector3 } from 'three/webgpu';
import type { FrontierContext } from '../types';
import type { seizure } from '../world/seizure';
import './flourDelivery.css';

export function flourDelivery(
  ctx: FrontierContext,
  scene: Pick<ReturnType<typeof seizure>, 'flourPreview'>,
  field: HTMLElement,
  valid: () => boolean,
  commit: () => boolean,
) {
  const grip = document.createElement('button');
  grip.type = 'button';
  grip.className = 'ard-flour';
  grip.setAttribute('aria-label', 'Move the last sack to the collector');
  const caption = document.createElement('div');
  caption.className = 'ard-caption ard-response ard-flour-line';
  caption.dataset.speaker = 'Helena';
  const cue = document.createElement('small');
  caption.append('He’ll let us keep the kitchen for that sack. It’s all the flour we have.', cue);
  field.append(grip, caption);
  grip.hidden = caption.hidden = true;
  const start = new Vector3(),
    end = new Vector3();
  let active = false,
    last = 0,
    amount = 0,
    pull = 0,
    ready = false;
  let pointer: number | undefined,
    x = 0,
    y = 0,
    dx = 0,
    dy = 0;
  let key = false,
    forward = '',
    reverse = '',
    steer = 0;
  const legal = () =>
    active && valid() && !document.hidden && !ctx.decisionFrozen && ctx.sim.speed > 0;
  function cancel() {
    const id = pointer;
    pointer = undefined;
    key = ready = false;
    pull = steer = 0;
    if (id !== undefined && grip.hasPointerCapture(id)) grip.releasePointerCapture(id);
  }
  function finish() {
    // Require the on-screen grip, the *current* input, and the live sack.
    // A release while reversing, on a stale frame or on a new day has no effect.
    const deliver = ready && pull >= 0.9 && legal() && scene.flourPreview(1);
    cancel();
    if (deliver && commit()) hide();
  }
  function keys(e: KeyboardEvent) {
    if (!active || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'Escape' && (key || pointer !== undefined)) cancel();
    else if (pointer !== undefined) return;
    else if (e.code === 'KeyR') {
      if (e.type === 'keyup' && key) finish();
      else if (e.type === 'keydown' && !e.repeat && legal()) key = true;
    } else if (key && e.code.startsWith('Arrow')) {
      const direction = e.code === forward ? 1 : e.code === reverse ? -1 : 0;
      if (e.type === 'keydown') steer = direction;
      else if (direction === steer) steer = 0;
    } else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  grip.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || pointer !== undefined || key || !legal()) return;
    e.preventDefault();
    e.stopPropagation();
    x = e.clientX;
    y = e.clientY;
    pointer = e.pointerId;
    grip.setPointerCapture(pointer);
  };
  function move(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    const u = e.clientX - x,
      v = e.clientY - y;
    const length = Math.hypot(dx, dy);
    const across = Math.abs(u * dy - v * dx) / length;
    pull = across > 46 ? 0 : Math.max(0, Math.min(1, (u * dx + v * dy) / (length * length)));
  }
  grip.onpointermove = move;
  grip.onpointerup = (e) => {
    if (pointer === e.pointerId) {
      move(e);
      finish();
    }
  };
  grip.onpointercancel = grip.onlostpointercapture = (e) => {
    if (pointer === e.pointerId) cancel();
  };
  function hide() {
    if (!active) return;
    active = false;
    cancel();
    amount = 0;
    scene.flourPreview(0);
    grip.hidden = caption.hidden = true;
    window.removeEventListener('keydown', keys, true);
    window.removeEventListener('keyup', keys, true);
    window.removeEventListener('blur', cancel);
  }
  function show() {
    if (!active) {
      active = true;
      last = ctx.time;
      window.addEventListener('keydown', keys, true);
      window.addEventListener('keyup', keys, true);
      window.addEventListener('blur', cancel);
    }
    if (!legal()) return hide();
    const dt = Math.max(0, Math.min(ctx.time - last, 0.08));
    last = ctx.time;
    if (key) pull = Math.max(0, Math.min(1, pull + dt * steer * 1.22));
    // Let the guard plant his feet and lift the weight even on a fast swipe.
    const previous = amount;
    amount += Math.max(-dt * 2, Math.min(dt * 1.32, Math.min(1, pull / 0.9) - amount));
    if (!scene.flourPreview(amount, start, end)) return hide();
    const camera = ctx.camera;
    // Keep the oven and collector in view even when the player approached
    // from behind the house or the cart stopped further along the street.
    camera.position.set(end.x - 3.35, end.y + 2.24, end.z - 4.7);
    camera.lookAt(end.x - 0.97, end.y - 0.56, end.z);
    camera.updateMatrixWorld();
    start.project(camera);
    end.project(camera);
    grip.hidden = caption.hidden = false;
    grip.style.left = 50 + 50 * start.x + '%';
    grip.style.top = 50 - 50 * start.y + '%';
    if (pointer === undefined && !key && amount === 0) {
      const u = ((end.x - start.x) * innerWidth) / 2,
        v = ((start.y - end.y) * innerHeight) / 2;
      const length = Math.hypot(u, v);
      const scale = Math.min(155, Math.max(80, length)) / (length || 1);
      dx = Math.round(u * scale);
      dy = Math.round(v * scale) || (dx ? 0 : -90);
      grip.dataset.dx = String(dx);
      grip.dataset.dy = String(dy);
      grip.style.setProperty('--bearing', Math.atan2(dy, dx) + 'rad');
      const horizontal = Math.abs(dx) > Math.abs(dy);
      const axis = horizontal ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
      [forward, reverse] = (horizontal ? dx : dy) < 0 ? axis : axis.reverse();
    }
    ready = previous === 1 && pull >= 0.9;
    grip.classList.toggle('ready', ready);
    const next = ready
      ? 'Release to give up the flour'
      : key || pointer !== undefined
        ? 'Lift toward the collector · Reverse or Esc to keep the sack'
        : 'Drag the sack toward him or hold R + ' + forward.slice(5) + ' arrow';
    if (cue.textContent !== next) cue.textContent = next;
  }
  return { show, hide };
}
