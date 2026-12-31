import * as T from 'three';
import { speak } from './speech.js';

const ease = T.MathUtils.smoothstep;
const difference = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// Cut within the running street scene. Keep the walk camera and controls intact.
export function exchange(player, cam, blocked) {
  const note = document.querySelector('#reply');
  const original = new T.Vector3(),
    look = new T.Quaternion(),
    anchor = new T.Vector3();
  let shot,
    cut = false;
  function finish() {
    if (!shot) return;
    const { m } = shot;
    speak(player, 10, '', 1);
    speak(m, 10, '', 1);
    m.motion.conversation = null;
    note.hidden = true;
    shot = null;
  }
  function begin(m, start, question, answer, receipt) {
    const replyAt = Math.max(1.45, question.length / 16);
    const duration = Math.max(2.15, answer.length / 16);
    const p = player.root.position,
      q = m.root.position;
    const yaw = Math.atan2(p.x - q.x, p.z - q.z);
    anchor.copy(p);
    shot = {
      m,
      start,
      question,
      answer,
      receipt,
      duration,
      replyAt,
      end: replyAt + duration + (receipt ? 1.35 : 0.52),
      yaw,
      initial: player.root.rotation.y,
      last: start,
    };
    m.motion.conversation = shot;
    return start + shot.end;
  }
  function frame(t) {
    if (!shot) return;
    const { m, start, end, question, answer, receipt, duration, yaw, initial } = shot;
    const age = t - start,
      p = player.root.position,
      q = m.root.position;
    if (age >= end || p.distanceTo(anchor) > 0.06) {
      finish();
      return;
    }
    m.motion.delay = (m.motion.delay || 0) + t - shot.last;
    shot.last = t;
    shot.age = age;
    const reply = age >= shot.replyAt;
    const line = (reply ? answer : question) + (reply && receipt ? '  ·  ' + receipt : '');
    if (note.textContent !== line) note.textContent = line;
    player.root.rotation.y = initial + difference(yaw + Math.PI, initial) * ease(age, 0, 0.45);
    player.notice(Math.max(0, age - 1), 0, true);
    speak(player, age, question, shot.replyAt - 0.12);
    if (age < 0.15 || age > end - 0.18) return;
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    const distance = p.distanceTo(q);
    const h = (reply ? m.height : Math.max(m.height, player.height)) - 0.19;
    // Keep the player and the speaker in profile, then cut to the reply.
    const close = reply || cam.aspect < 1 || distance > 2;
    const reverse = close && !reply;
    const mid = reverse ? distance : close ? 0 : distance * 0.5;
    const reach = close ? (reverse ? -1 : 1) * Math.min(1.05, distance * 0.61) : 0;
    const side = close ? 0.65 : Math.max(1.6, (distance + 0.95) / cam.aspect);
    for (const sign of m.person.id === 43 ? [-1, 1] : [1, -1]) {
      const x = q.x + (mid + reach) * s + sign * side * c,
        z = q.z + (mid + reach) * c - sign * side * s;
      let clear = true;
      for (let i = 1; i <= 14; i++)
        if (
          blocked(
            q.x + mid * s + ((x - q.x - mid * s) * i) / 14,
            h + 0.14,
            q.z + mid * c + ((z - q.z - mid * c) * i) / 14,
          )
        ) {
          clear = false;
          break;
        }
      if (!clear) continue;
      original.copy(cam.position);
      look.copy(cam.quaternion);
      cut = true;
      cam.position.set(x, h + 0.14, z);
      cam.lookAt(q.x + mid * s, h - (close ? 0.1 : 0.15), q.z + mid * c);
      break;
    }
  }
  function pose(m, route) {
    if (m !== shot?.m) return;
    const { yaw, age, end } = shot;
    const blend = ease(age, 0, 0.56) * ease(end - age, 0, 0.5);
    const delta = difference(yaw, m.root.rotation.y);
    // Rotate the body independently of the workstation, including the tethered horse.
    shot.turn = blend * delta;
    route.strideWeight *= 1 - blend;
    route.work = (route.work ?? 0) * (1 - blend);
    route.attention = (age * 3.5) / end;
    route.side = T.MathUtils.clamp(delta * 0.1, -1, 1);
    route.time = shot.start + age;
  }
  function lips(m) {
    if (m !== shot?.m) return;
    m.travel.rotation.y += shot.turn;
    m.travel.updateMatrixWorld(true);
    speak(m, Math.max(0, shot.age - shot.replyAt), shot.answer, shot.duration);
  }
  function restore() {
    if (!cut) return;
    cam.position.copy(original);
    cam.quaternion.copy(look);
    cut = false;
  }
  return {
    begin,
    frame,
    pose,
    lips,
    restore,
    finish,
    get active() {
      return !!shot;
    },
  };
}
