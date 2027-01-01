import { sidestep } from './avoidance.js';

// Positive z faces the waterfront. Residents keep their original identities.
// id, x, z, yaw, mode, optional job from residents/workActions.js
const right = Math.PI / 2,
  lane = 1.09;
export const positions = [
  [43, -3.06, -21.5, -right, 'work'],
  [30, -4.12, 5.2, right, 'work', 10], // raise the basket
  [31, -4.12, -1.65, right, 'work', 12], // turn the bread paddle
  [28, -4.12, -7.2, right, 'work', 9], // weigh the sale
  [34, -4.12, -12.45, right, 'work', 11], // fill a sack
  [32, 4.12, -17.8, -right, 'work', 19], // count payment
  [9, 3.1, 3, 1.45, 'work'],
  [18, 3, -5, 1.6, 'work'],
  [62, -2.36, -6.88, -1.76],
  [47, 2.35, -24, -0.82],
  [5, lane, 4, 0, 'walk'],
  [51, -lane, 3.1, Math.PI, 'walk'],
  [11, lane, -12, 0, 'carry'],
  [26, -lane, -14.4, Math.PI, 'walk'],
  [7, lane, -26, 0, 'walk'],
  [10, 2.65, 18.11, right, 'carry'],
  [35, 9, -25.78, right, 'walk'],
  [53, 9, -22.04, right, 'walk'],
];

const gate = -28.8,
  quay = 11.8,
  straight = quay - gate,
  half = straight + Math.PI * lane;

const ease = (t) => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};

// Smooth the first and last footsteps. The integral supplies root travel and
// its derivative supplies stride weight, independent of rendering frame rate.
function step(r, t, duration, length, m) {
  const edge = Math.min(0.42, duration * 0.28);
  const u = Math.min(duration, Math.max(0, t));
  const a = Math.min(u, duration - u);
  const d = a < edge ? (a * a) / (2 * edge) : a - edge / 2;
  const travel = length * (u < duration / 2 ? d / (duration - edge) : 1 - d / (duration - edge));
  r.strideWeight = ease(a / edge);
  r.gait = (travel * m.motion.period) / (m.motion.stride * m.root.scale.z);
  return travel;
}

// Turn to each doorstep or counter, leaving enough room for passing pedestrians.
// x, z, length, walking time, waiting time, initial offset, lane yaw, facing yaw
const errands = {
  35: [9, -25.78, 6.5, 7.8, 4.9, 5, right, Math.PI],
  53: [9, -22.04, 6.5, 6.9, 3.3, 0, right, 0],
  62: [-2.2, -7.2, 5.55, 6.9, 7.6, 9, 0, -right],
  47: [2.35, -25.8, 4.4, 5.1, 4.5, 2, 0, right],
  10: [2.65, 18.11, 15.2, 18.2, 6.1, 0, right, 0],
};
function errand(m, r, time, [x, z, length, walk, wait, offset, yaw, face, path]) {
  const u = (time + offset) % (2 * (walk + wait));
  const outbound = u < walk + wait;
  const t = (u % (walk + wait)) - wait;
  const dist = step(r, t, walk, length, m);
  // Count completed legs too, so turning at a doorstep keeps the same planted foot.
  const legs = Math.floor((time + offset) / (walk + wait));
  r.gait += (legs * length * m.motion.period) / (m.motion.stride * m.root.scale.z);
  const d = outbound ? dist : length - dist;
  if (path) {
    const heading = path.at(d, m.root.position);
    face += heading - yaw;
    yaw = heading;
  } else m.root.position.set(x + d * Math.sin(yaw), 0, z + d * Math.cos(yaw));
  const turn = ease((t + 0.87) / 1.16) * ease((walk - t) / 0.81);
  m.root.rotation.y = face + (outbound ? 1 : -1) * (yaw - face) * turn;
  r.attention = t < -1 ? 3.5 * ease((t + wait - 0.15) / (wait - 1.2)) : 0;
  r.side = outbound ? 1 : -1;
  r.style = m.errandMode ?? (m.person.id === 10 ? 'carry' : 'walk');
  if (r.style === 'carry' && (m.delivers || m.person.id === 10)) {
    // Keep the trestles in world space. Release the crate only when supported.
    if (!m.platforms) {
      m.platforms = m.motion.stands.clone();
      m.platforms.visible = true;
      m.platforms.position.set(x, 0, z + 0.56 * m.root.scale.z);
      m.platforms.scale.copy(m.root.scale);
      m.platforms.children.forEach((stand, i) => {
        stand.position.set((i * length * Math.sin(yaw)) / m.root.scale.x, 0, 0);
        stand.rotation.y = 0;
      });
      m.root.parent.add(m.platforms);
    }
    r.clearance = ease((Math.min(d, length - d) - 0.65) / 1.1);
    r.lift = Math.max(1 - ease((t + wait - 0.16) / 0.66), ease((t + 1.64) / 0.66));
    r.grip = Math.max(1 - ease((t + wait - 0.85) / 0.57), ease((t + 2.24) / 0.57));
  }
}

// At different points in each shift, leave the tools on the bench, check the
// wares at one end of the counter, then walk back to the scales or paddle.
const shifts = {
  30: [31, 15, 1.29],
  31: [25, 3, -1.01],
  28: [33, 9, 0.95],
  34: [27, 0, 1.13],
  32: [35, 19, -1.34],
};
// Match the reach and work cadence of the original counter with these goods.
// Offset each keeper’s first round so traders sharing stock never move in unison.
export function marketShift({ stock, id, width, shift }) {
  if (shift) return shift;
  const [period, , span] = shifts[stock];
  const cycle = period + (id % 5) - 2;
  const reach = Math.sign(span) * Math.min(Math.abs(span), width / 2 - 0.5);
  return [cycle, ((id * 0.618034) % 1) * cycle, reach];
}

function restock(m, r, x, z, yaw, time, [period, start, span]) {
  const { root, work } = m;
  if (work.station.parent === root) {
    root.position.set(x, 0, z);
    root.rotation.y = yaw;
    root.parent.attach(work.station);
  }
  const shift = (time + period - start) / period;
  const t = (shift % 1) * period;
  const side = (Math.floor(shift) % 2 ? 1 : -1) * Math.sign(span);
  const outbound = t < 4.1;
  const a = Math.min(t, 8.2 - t);
  const d = step(r, a - 1.12, 1.57, Math.abs(span), m);
  if (!outbound)
    r.gait = (Math.abs(span) * 2 * m.motion.period) / (m.motion.stride * root.scale.z) - r.gait;
  root.position.set(x, 0, z + side * d);
  root.rotation.y =
    yaw -
    (outbound ? 1 : -1) *
      Math.sign(yaw) *
      side *
      right *
      ease((a - 0.68) / 0.82) *
      ease((3.15 - a) / 0.82);
  r.work = 1 - ease(a / 0.66);
  r.check = ease((a - 3.14) / 0.68);
  r.style = 'walk';
}

// Distances along the shared circuit. The watch inspects both approaches,
// the messenger calls at the baker and the stable, the keeper checks freight.
const outward = (z) => z - gate;
const home = (z) => half + quay - z;
const stops = {
  5: [outward(10.8), home(-27.7)],
  51: [home(-1.65), home(-21.5)],
  11: [outward(3), home(-12.45)],
  26: [outward(-5), home(5.2)],
  7: [outward(-17.8), home(-7.2)],
};
function rounds(m, r, x, z, time) {
  const start = x > 0 ? outward(z) : home(z);
  const wait = 4.4,
    speed = 0.88;
  const period = (2 * half) / speed + 2 * wait;
  const elapsed = start / speed + time;
  let clock = elapsed % period;
  let turn = 0;
  for (const stop of stops[m.person.id]) {
    const u = clock - stop / speed;
    if (u < -0.5) break;
    if (u < wait + 0.5) {
      const edge = Math.min(u, wait - u);
      const a = Math.max(0, 0.5 - edge);
      clock = stop / speed + ((u < wait / 2 ? -1 : 1) * a * a) / 2;
      turn = ease((edge + 0.42) / 1.01);
      r.attention = 3.5 * ease((u - 0.46) / 3.48);
      r.side = -1;
      r.strideWeight = ease(a);
      break;
    }
    clock -= wait;
  }
  const distance = clock * speed;
  r.gait =
    ((Math.floor(elapsed / period) * 2 * half + distance) * m.motion.period) /
    (m.motion.stride * m.root.scale.z);
  const sign = distance < half ? 1 : -1,
    s = distance % half;
  const angle = Math.max(0, s - straight) / lane;
  const end = sign > 0 ? quay : gate;
  m.root.position.set(
    sign * lane * Math.cos(angle),
    0,
    end + sign * (s < straight ? s - straight : lane * Math.sin(angle)),
  );
  m.root.rotation.y = (sign > 0 ? 0 : Math.PI) - angle + right * turn;
}

export function place(m, x, z, yaw, mode, time, player, cast, open) {
  const { root, person, motion } = m;
  const r = (motion.route ??= {});
  r.time = time;
  r.attention = 0;
  r.strideWeight = 1;
  const trip = m.errand ?? errands[person.id];
  if (trip) errand(m, r, time, trip);
  else if (mode === 'walk' || mode === 'carry') rounds(m, r, x, z, time);
  else if (m.shift || shifts[person.id])
    restock(m, r, x, z, yaw, time, m.shift ?? shifts[person.id]);
  else {
    root.position.set(x, 0, z);
    root.rotation.y = yaw;
    const pause = (time + person.id) % (14 + (person.id % 7));
    r.work = 1 - ease(pause / 0.72) * ease((4.9 - pause) / 0.72);
    r.attention = 3.5 * ease((pause - 0.72) / 3.5);
    r.side = Math.sign(x);
  }
  if (mode !== 'work') sidestep(m, r, player, cast, open);
  if (mode === 'work' && (m.job === 9 || m.job === 19)) {
    const phase = ((person.id * 1.618) % 1) * 1.17;
    return (2.32 - phase - 0.285 * Math.cos(time * 1.98 * person.tempo)) / 0.63;
  }
  return time;
}
