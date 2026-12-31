import * as T from 'three';
import { speak } from './speech.js';
import { itemPose } from './itemPose.js';
import { disposeGoods, goods } from './handoff.js';

const ease = T.MathUtils.smoothstep;
const difference = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const v = () => new T.Vector3();

// Keep both actors in the street. The normal walk camera slides toward the
// traveller's right shoulder and eases back without switching perspectives.
export function exchange(player, cam, blocked) {
  const note = document.querySelector('#reply');
  const original = v(),
    look = new T.Quaternion();
  let shot,
    shifted = false;
  const shoulderPoint = v(),
    shoulderAim = new T.Quaternion();
  let returning;
  function finish() {
    if (!shot) return;
    const { m, horse, model } = shot;
    if (model) disposeGoods(model);
    if (!horse) {
      speak(player, 10, '', 1);
      speak(m, 10, '', 1);
      m.motion.conversation = null;
    }
    if (shot.age > 0 && shot.age < shot.end - 0.08)
      returning = { start: shot.last, anchor: player.root.position.clone() };
    note.hidden = true;
    shot = null;
  }
  function muzzle() {
    return shot.head.localToWorld(v().set(0, -0.105, 0.095));
  }
  function begin(m, start, question, answer, receipt, model, item, buying = false) {
    const horse = !!m.update && !m.motion;
    const replyAt = Math.max(1.45, question.length / 16);
    const duration = Math.max(2.15, answer.length / 16);
    const p = player.root.position,
      q = m.root.position;
    const yaw = Math.atan2(p.x - q.x, p.z - q.z);
    returning = null;
    shot = {
      m,
      start,
      question,
      answer,
      receipt,
      duration,
      replyAt,
      horse,
      model,
      end: horse ? 2.8 : replyAt + duration + (receipt ? 1.35 : 0.52),
      yaw,
      last: start,
      age: 0,
    };
    if (horse) shot.head = m.root.getObjectByName('head');
    else m.motion.conversation = shot;
    if (horse || model) {
      shot.perform = itemPose(player, m, model, item, buying, horse);
      // The fixed counter is 0.9m wide. A customer stops just outside its
      // near edge. A hand-to-hand trade in the lane needs no such clearance.
      const destination = horse ? muzzle() : q.clone();
      if (horse && m.goal) destination.copy(m.goal);
      else if (buying && m.counterSide) destination.x += m.counterSide * 1.74;
      else if (horse) {
        destination.x = Math.sign(q.x) * 2.06;
        destination.z = q.z - 1.08;
      } else if (buying && m.visitId == null) destination.x = Math.sign(q.x) * 2.38;
      else {
        const heading = p.clone().sub(destination).setY(0);
        destination.add(heading.setLength(Math.min(heading.length(), 1.06)));
      }
      shot.goal = destination.setY(p.y);
      shot.ready = null;
    }
    return start + shot.end;
  }
  function approach(dt, input) {
    if (!shot) return;
    if (input) return finish();
    if (!shot.goal || shot.ready !== null) return;
    const delta = shot.goal.clone().sub(player.root.position).setY(0);
    const d = delta.length();
    if (d < 0.043 || shot.age > (shot.horse ? 1.22 : 2.25)) {
      shot.ready = shot.age;
      return;
    }
    return delta.setLength(Math.min(dt * 1.48, d));
  }
  function frame(t) {
    if (returning) {
      // Keyboard and pointer cancellation restore control immediately, while
      // the camera finishes easing out along the same shoulder path.
      const weight = 1 - ease(t - returning.start, 0, 0.34);
      if (!weight || returning.anchor.distanceTo(player.root.position) > 1) {
        returning = null;
        return;
      }
      original.copy(cam.position);
      look.copy(cam.quaternion);
      shifted = true;
      cam.position.lerp(shoulderPoint, weight);
      cam.quaternion.slerp(shoulderAim, weight);
      return;
    }
    if (!shot) return;
    const { m, start, end, question, answer, receipt, horse } = shot;
    const age = t - start,
      p = player.root.position,
      q = horse ? muzzle() : m.root.position;
    if (age >= end) return finish();
    if (!horse) m.motion.delay = (m.motion.delay || 0) + t - shot.last;
    const elapsed = Math.max(0, t - shot.last);
    shot.last = t;
    shot.age = age;
    const yaw = (shot.yaw = Math.atan2(p.x - q.x, p.z - q.z));
    if (!shot.goal || shot.ready !== null) {
      const k = 1 - Math.exp(-12 * elapsed);
      player.root.rotation.y += difference(yaw + Math.PI, player.root.rotation.y) * k;
    }
    if (!horse) {
      const reply = age >= shot.replyAt;
      const line = (reply ? answer : question) + (reply && receipt ? '  ·  ' + receipt : '');
      if (note.textContent !== line) note.textContent = line;
      player.notice(Math.max(0, age - 1), 0, true);
      speak(player, age, question, shot.replyAt - 0.12);
    }
    const weight = ease(age, 0, 0.94) * ease(end - age, 0, 0.68);
    if (!weight) return;
    const focus = p
      .clone()
      .lerp(q, 0.45)
      .setY(p.y + 1.24);
    const size = Math.max(1, 0.93 / cam.aspect);
    const shoulder = v().set(Math.cos(yaw), 0, -Math.sin(yaw));
    const desired = p.clone().addScaledVector(shoulder, 1.78 * size);
    desired.y += 1.78 + (size - 1) * 0.5;
    desired.x += Math.sin(yaw) * 0.91 * size;
    desired.z += Math.cos(yaw) * 0.91 * size;
    const sample = v();
    let allowed = 1;
    for (let i = 1; i <= 20; i++) {
      sample.lerpVectors(cam.position, desired, i / 20);
      if (blocked(sample.x, sample.y, sample.z)) {
        allowed = (i - 1) / 20;
        break;
      }
    }
    shot.allowed = Math.min(allowed, (shot.allowed ?? 1) + 1.5 * elapsed);
    original.copy(cam.position);
    look.copy(cam.quaternion);
    shifted = true;
    cam.position.lerp(desired, weight * shot.allowed);
    cam.lookAt(focus);
    cam.quaternion.slerp(look, 1 - weight);
    shoulderPoint.copy(cam.position);
    shoulderAim.copy(cam.quaternion);
  }
  function pose(m, route) {
    if (m !== shot?.m) return;
    const { yaw, age, end } = shot;
    const blend = ease(age, 0, 0.56) * ease(end - age, 0, 0.5);
    const delta = difference(yaw, m.root.rotation.y);
    shot.turn = blend * delta;
    route.strideWeight *= 1 - blend;
    route.work = (route.work ?? 0) * (1 - blend);
    route.check = (route.check ?? 0) * (1 - blend);
    route.attention = (age * 3.5) / end;
    route.side = T.MathUtils.clamp(delta * 0.1, -1, 1);
    route.time = shot.start + age;
  }
  function lips(m) {
    if (m !== shot?.m) return;
    m.travel.rotation.y += shot.turn;
    m.travel.updateMatrixWorld(true);
    speak(m, Math.max(0, shot.age - shot.replyAt), shot.answer, shot.duration);
    if (shot.perform && shot.ready !== null) shot.perform(shot.age - shot.ready);
  }
  function tend(h) {
    if (shot?.m === h && shot.ready !== null)
      shot.perform((shot.age - shot.ready) * Math.max(1, 2.16 / (shot.end - shot.ready)), muzzle());
  }
  function restore() {
    if (!shifted) return;
    cam.position.copy(original);
    cam.quaternion.copy(look);
    shifted = false;
  }
  return {
    begin,
    frame,
    pose,
    lips,
    restore,
    finish,
    approach,
    tend,
    feed(h, start, item) {
      return begin(h, start, '', '', '', item ? goods(item) : null, item);
    },
    get active() {
      return !!shot;
    },
  };
}
