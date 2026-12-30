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
];

const gate = -28.8,
  quay = 11.8,
  straight = quay - gate,
  half = straight + Math.PI * lane;

export function place(m, x, z, yaw, mode, time) {
  const { root, person, motion } = m;
  if (mode !== 'walk' && mode !== 'carry') {
    root.position.set(x, 0, z);
    root.rotation.y = yaw;
    if (mode === 'work' && (m.job === 9 || m.job === 19)) {
      // Keep the coin on the same continuous reach and return. The underlying
      // clip starts a new coin at (0.63 * t + phase) % 1 === 0.
      const phase = ((person.id * 1.618) % 1) * 1.17;
      return (2.32 - phase - 0.285 * Math.cos(time * 1.98 * person.tempo)) / 0.63;
    }
    return time;
  }
  // Each person covers the same mean distance per second so no one catches
  // the porter. Retime the gait itself to preserve foot and load contacts.
  const clock =
    ((time + 0.26 * Math.sin(0.44 * time + person.phase * 6.28)) * 0.8 * motion.period) /
    (motion.stride * root.scale.z);
  const start = x > 0 ? z - gate : half + quay - z;
  const distance = (start + motion.distanceAt(clock, mode) * root.scale.z) % (2 * half);
  const sign = distance < half ? 1 : -1,
    s = distance % half;
  const angle = Math.max(0, s - straight) / lane;
  const end = sign > 0 ? quay : gate;
  root.position.set(
    sign * lane * Math.cos(angle),
    0,
    end + sign * (s < straight ? s - straight : lane * Math.sin(angle)),
  );
  root.rotation.y = (sign > 0 ? 0 : Math.PI) - angle;
  return clock;
}
