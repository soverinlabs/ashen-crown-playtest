import { districtX, districtZ } from '../../sim/intake-road';
import {
  BoxGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshStandardNodeMaterial,
  Quaternion,
  type SkinnedMesh,
  Vector3,
} from 'three/webgpu';
import { caseGrip } from '../ride/actor';
import type { FrontierContext } from '../types';
import type { seizure } from '../world/seizure';
import { drawPledge, pledgeResult } from './pledgeMotion';
import './guardPledge.css';

type Point = { x: number; z: number };
type Result = NonNullable<ReturnType<typeof pledgeResult>>;

// Apply over the live walk pose and restore it before the mixer samples again.
// The wax can run beyond the fingers on the return stroke. In that case take
// hold higher up the same cord, without moving either person's feet.
export function slipGrip(rider: SkinnedMesh) {
  const bone = (id: string) => rider.skeleton.getBoneByName(id);
  const hand = bone('RightHand'),
    waist = bone('Spine02');
  const arm = hand?.parent?.parent,
    hips = waist?.parent;
  const close = hand && caseGrip.get(hand);
  if (!close || !arm || !waist || !hips || !hand) return;
  const joints = [waist, arm, hand.parent!, hand, bone('RightKnuckle')!, bone('RightDigits')!].map(
    (joint) => ({ joint, rest: joint.quaternion.clone() }),
  );
  const pivot = new Vector3(),
    radius = new Vector3(),
    direction = new Vector3();
  const target = new Vector3(),
    axis = new Vector3(),
    inverse = new Quaternion(),
    tilt = new Quaternion();
  let active = false;
  function restore() {
    if (!active) return;
    for (const { joint, rest } of joints) joint.quaternion.copy(rest);
    active = false;
  }
  return {
    restore,
    pull(wax: Vector3, top: Vector3, weight: number) {
      restore();
      if (!weight) return;
      waist.getWorldPosition(pivot);
      arm.getWorldPosition(radius).sub(pivot);
      const r = radius.length();
      const span = 0.56; // arm and palm, leaving a little bend at the elbow
      for (let i = 0; i <= 16; i++) {
        target.lerpVectors(wax, top, i / 20);
        direction.subVectors(target, pivot);
        const d = direction.length();
        if (d > r + span) continue;
        const cone = Math.acos(MathUtils.clamp((r * r + d * d - span * span) / (2 * r * d), -1, 1));
        const lean = Math.max(0, radius.angleTo(direction) - cone);
        if (lean > 0.54) continue;
        for (const { joint, rest } of joints) rest.copy(joint.quaternion);
        active = true;
        if (lean) {
          hips.getWorldQuaternion(inverse).invert();
          axis.crossVectors(radius, direction).normalize().applyQuaternion(inverse);
          waist.quaternion.premultiply(tilt.setFromAxisAngle(axis, lean * weight));
        }
        close(target, weight);
        return;
      }
    },
  };
}

// The guard holds a transfer stub. The original list stays with the clerk.
export function guardPledge(
  ctx: FrontierContext,
  field: HTMLElement,
  scene: ReturnType<typeof seizure>,
  settle: (answer: Result, point: Point) => void,
  closed: () => boolean,
) {
  const paper = new Group();
  const block = new BoxGeometry(1, 1, 1);
  const piece = (color: number, width: number, height: number, depth: number) => {
    const part = new Mesh(block, new MeshStandardNodeMaterial({ color, roughness: 0.86 }));
    part.scale.set(width, height, depth);
    paper.add(part);
    return part;
  };
  const sheet = piece(0xf5dfa4, 0.32, 0.38, 0.012);
  const cord = piece(0x852716, 0.033, 0.31, 0.017);
  const seal = piece(0xb02012, 0.087, 0.087, 0.03);
  seal.rotation.z = Math.PI / 4;
  for (let i = 0; i < 3; i++)
    piece(0x604431, 0.16 - 0.02 * i, 0.013, 0.015).position.set(0.02, -0.04 - i * 0.036, 0);
  paper.visible = false;
  scene.group.add(paper);

  const grip = document.createElement('button');
  grip.type = 'button';
  grip.className = 'ard-stub';
  const line = document.createElement('div');
  line.className = 'ard-caption ard-response ard-pledge';
  line.dataset.speaker = 'Intake guard';
  line.setAttribute('role', 'status');
  const speech = document.createTextNode('');
  const hint = document.createElement('small');
  hint.textContent = 'Drag the wax or hold R + arrow, then release R';
  line.append(speech, hint);
  grip.hidden = line.hidden = true;
  field.append(grip, line);
  const anchor = new Vector3(),
    cordTop = new Vector3();
  let reachSlip: ReturnType<typeof slipGrip>;
  let point: Point | undefined;
  let open = false,
    at = 0,
    pull = 0,
    last = 0;
  let pointer: number | undefined,
    x = 0,
    y = 0;
  let key = '';
  const reach = () => Math.min(99, innerWidth * 0.17);
  const valid = () =>
    point &&
    !document.hidden &&
    !ctx.decisionFrozen &&
    ctx.sim.speed > 0 &&
    Math.hypot(ctx.commander.position.x - point.x, ctx.commander.position.z - point.z) <= 2.35;
  function cancel() {
    reachSlip?.restore();
    const id = pointer;
    pointer = undefined;
    if (id !== undefined && grip.hasPointerCapture(id)) grip.releasePointerCapture(id);
    key = '';
    pull = at = 0;
  }
  function end() {
    const answer = pledgeResult(at, open);
    cancel();
    if (answer === 'trade' && closed()) return;
    if (answer && point && valid()) {
      const p = point;
      hide();
      settle(answer, p);
    }
  }
  function move(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    pull = (open ? e.clientX - x : e.clientY - y) / reach();
  }
  grip.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || key || !valid()) return;
    e.preventDefault();
    e.stopPropagation();
    x = e.clientX;
    y = e.clientY;
    pointer = e.pointerId;
    grip.setPointerCapture(pointer);
  };
  grip.onpointermove = move;
  grip.onpointerup = (e) => {
    if (pointer === e.pointerId) {
      move(e);
      if (pull * at > 0.72) end();
      else cancel();
    }
  };
  grip.onlostpointercapture = grip.onpointercancel = cancel;
  function keys(e: KeyboardEvent) {
    if (!point || pointer !== undefined) return;
    if (e.code === 'Escape' && key) {
      cancel();
    } else if (e.code === 'KeyR') {
      if (e.type === 'keyup' && key) end();
      else if (!e.repeat && e.type === 'keydown') key = 'KeyR';
    } else if (key && e.code.startsWith('Arrow')) {
      if (e.type === 'keydown')
        pull = open
          ? e.code === 'ArrowLeft'
            ? -1
            : e.code === 'ArrowRight'
              ? 1
              : 0
          : e.code === 'ArrowDown'
            ? 1
            : 0;
      else if (
        (open && e.code === (pull < 0 ? 'ArrowLeft' : 'ArrowRight')) ||
        (!open && e.code === 'ArrowDown')
      )
        pull = 0;
    } else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  function hide() {
    if (!point) return;
    point = undefined;
    cancel();
    grip.hidden = line.hidden = true;
    paper.visible = false;
    window.removeEventListener('keydown', keys, true);
    window.removeEventListener('keyup', keys, true);
    window.removeEventListener('blur', cancel);
  }
  function frame() {
    const ground = ctx.terrain.heightAt(districtX - 214, districtZ - 12);
    // The wax swings left of the guard's hand. Keep the full stroke and
    // the receiving arm in the frame even on a portrait display.
    const narrow = 1 - MathUtils.smoothstep(ctx.camera.aspect, 0.5, 0.9);
    const x = districtX - 214.6 - 0.4 * narrow;
    ctx.camera.position.set(x, ground + 2.48 + 0.35 * narrow, districtZ - 8.8 + 0.9 * narrow);
    ctx.camera.lookAt(x - 0.22, ground + 1.12, districtZ - 11.9);
    ctx.camera.updateMatrixWorld();
  }
  function show(p: Point, unfolded: boolean) {
    if (point && open !== unfolded) hide();
    if (!point) {
      open = unfolded;
      last = ctx.time;
      grip.dataset.stage = open ? 'pledge' : 'pull';
      grip.setAttribute(
        'aria-label',
        open
          ? 'Hold R and draw left to break the seal for evidence, right to return it for Marcus. Release R to finish.'
          : 'Hold R and draw down to unfold the transfer slip. Release R to finish.',
      );
      window.addEventListener('keydown', keys, true);
      window.addEventListener('keyup', keys, true);
      window.addEventListener('blur', cancel);
    }
    point = p;
    if (!valid()) return hide();
    const dt = Math.max(0, ctx.time - last);
    last = ctx.time;
    at = drawPledge(at, pull, dt, open);
    const tension = Math.abs(at);
    if (p === scene.keyGuard.position) {
      frame();
      scene.offerSlip(ctx.commander.position, tension, anchor);
    } else anchor.set(p.x, ctx.terrain.heightAt(p.x, p.z) + 1.2, p.z);
    paper.position.copy(anchor);
    paper.quaternion.copy(ctx.camera.quaternion);
    paper.rotateZ(-0.12 + 0.16 * at);
    const len = open ? 0.41 : 0.19 + 0.22 * tension;
    sheet.scale.y = len;
    sheet.position.y = -len / 2;
    const offset = open ? at * 0.21 : 0;
    paper.rotateX(0.28 * tension);
    cord.scale.y = Math.hypot(len - 0.056, offset);
    cord.rotation.z = Math.atan2(offset, len - 0.056);
    cord.position.set(-0.09 + offset / 2, -(len - 0.056) / 2, 0.012);
    seal.position.set(-0.09 + (open ? at * 0.21 : 0), -len + 0.056, 0.021);
    seal.getWorldPosition(anchor);
    if (
      p === scene.keyGuard.position &&
      tension &&
      !ctx.commander.mounted &&
      (!ctx.handling || ctx.handling.action === 'greet')
    ) {
      if (!reachSlip) {
        const rider = ctx.scene.getObjectByName('char1') as SkinnedMesh | undefined;
        if (rider?.skeleton) reachSlip = slipGrip(rider);
      }
      paper.localToWorld(cordTop.set(-0.09, 0, 0.012));
      reachSlip?.pull(anchor, cordTop, MathUtils.smoothstep(tension, 0, 0.4));
    }
    anchor.project(ctx.camera);
    if (Math.abs(anchor.x) > 0.96 || Math.abs(anchor.y) > 0.94 || Math.abs(anchor.z) > 1)
      return hide();
    paper.visible = true;
    grip.hidden = line.hidden = false;
    grip.style.left = (1 + anchor.x) * 50 + '%';
    grip.style.top = (1 - anchor.y) * 50 + '%';
    const result = pledgeResult(at, open);
    const words = closed()
      ? !open
        ? 'Marcus is inside. Pull down to read the transfer.'
        : result === 'records'
          ? 'Release to keep the record. Marcus stays in holding.'
          : 'The clerk has his pay key. No more releases. Break the seal to the left for proof.'
      : result
        ? result === 'learn'
          ? 'Release to read the transfer.'
          : result === 'records'
            ? 'Release to break my seal. Marcus stays chained.'
            : 'Release to return my seal. Bring it back sealed with two gold before intake closes.'
        : tension > 0.33
          ? 'The cord catches. Keep pulling or ease back.'
          : open
            ? 'Break the wax for proof ← or slide it back → for Marcus. Bring it back with two gold before his search.'
            : 'His name is on this transfer. Pull the seal down to unfold it.';
    if (speech.data !== words) speech.data = words;
    const cue =
      closed() && open && result !== 'records'
        ? '←   ◆'
        : result
          ? ''
          : open
            ? '←   ◆   →'
            : '↓';
    if (grip.textContent !== cue) grip.textContent = cue;
    grip.style.setProperty('--tension', tension * 360 + 'deg');
  }
  return { show, hide, frame, restore: () => reachSlip?.restore() };
}
