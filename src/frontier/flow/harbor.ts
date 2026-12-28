import { MathUtils, type PerspectiveCamera } from 'three/webgpu';

const { smoothstep, lerp } = MathUtils;

// Slide alongside both women for the offer, then turn to reveal Marcus.
export function kitchenShot(camera: PerspectiveCamera, t: number, yard: number) {
  // Street warm-up leaves a 75 cm near plane. The camera comes inside
  // that distance from Veyra's shoulder before Marcus reaches for her.
  if (camera.near > 0.1) {
    camera.near = 0.1;
    camera.updateProjectionMatrix();
  }
  const wide = (1 - smoothstep(t, 3, 6.05)) ** 2;
  const greet = smoothstep(t, 8, 11);
  const offer = (1 - wide) * (1 - smoothstep(t, 7, 9.5));
  const narrow = 1 - smoothstep(camera.aspect, 0.5, 1.05);
  const clearance =
    Math.max(0, 1.96 / camera.aspect - 2.53) * greet +
    Math.max(0, 0.56 / camera.aspect - 1) * 1.6 * offer;
  const counter =
    Math.max(0, 1.58 - camera.aspect) * (smoothstep(t, 7.1, 8.73) - smoothstep(t, 9.62, 11.37));
  const x = -257.52 + 1.8 * greet - 1.6 * wide + (0.48 - 0.09 * narrow) * offer - 1.45 * counter;
  const z = 2.95 - 0.79 * greet + 2.55 * wide + 0.1 * offer;
  const distance = 2.25 + 8.55 * wide + 0.28 * greet - (0.54 - 0.25 * narrow) * offer;
  const slide = lerp(1.25 - 2.1 * smoothstep(t, 3, 15), 0.37 - 0.16 * narrow, offer);
  camera.position.set(
    x + slide + 5.55 * wide,
    yard + 1.57 + (10.8 * 0.47 - 1.57) * wide + (distance * 0.69 - 1.57) * smoothstep(t, 7, 9.5),
    z - distance - clearance,
  );
  const pair = smoothstep(t, 3.5, 5.5) * (1 - smoothstep(t, 6.99, 8.1));
  const back = Math.max(0, 0.98 / camera.aspect - 1.15);
  camera.position.x = lerp(camera.position.x, -258.05 + back * 1.25, pair);
  camera.position.y = lerp(camera.position.y, yard + 1.54, pair);
  camera.position.z = lerp(camera.position.z, 1.07 - back * 1.05, pair);
  camera.lookAt(
    lerp(x, -256.71 + 0.09 * back + 0.055 * narrow * (1 - back), pair),
    yard + lerp(1.34 + 1.98 * wide + 0.035 * offer, 1.34, pair),
    lerp(z, 2.36, pair),
  );
}

export function arrestShot(
  camera: PerspectiveCamera,
  t: number,
  yard: number,
  p: { x: number; z: number },
  walking: number,
  marcus: { x: number; z: number },
) {
  const ease = (a: number, b: number) => smoothstep(t, a, b);
  const march = ease(23, 30),
    reach = ease(30, 34),
    escort = ease(38, 42),
    pull = ease(40, 45);
  const narrow = Math.max(0, 1.6 - camera.aspect);
  const x = -260.3 + 4.1 * march - 0.68 * reach + 4.5 * escort + 4 * narrow * (1 - march);
  const targetX = lerp(x, -255.35, pull);
  const targetZ = lerp(2.25 + 0.9 * march + 1.17 * reach - 4.32 * escort, 2, pull);
  const distance = lerp(
    7.8 - 2.4 * march - 1.2 * reach,
    Math.max(8.35, 12.4 / camera.aspect),
    pull,
  );
  // Keep the handcuffing in view when the player moves before the camera releases.
  const walk = smoothstep(walking, 0, 1.57);
  const spread = Math.hypot(p.x - marcus.x, p.z - marcus.z);
  const fit = 3.6 + spread * Math.max(0.89, 1.24 / camera.aspect);
  const aimX = lerp(targetX, (p.x + marcus.x) / 2, walk);
  const aimZ = lerp(targetZ, (p.z + marcus.z) / 2, walk);
  const d =
    lerp(distance, Math.max(distance, fit), walk) +
    narrow * (5.2 * ease(28, 32) - 3.6 * ease(33.7, 36) + 1.4 * ease(37, 40) - 3 * ease(41.25, 44));
  // Keep the orbit on the street side when Veyra steps into the wagon's path.
  const shoulder = smoothstep(walking, 1.15, 3) * (ease(32, 36.7) - ease(38, 42));
  const slide =
    (1.1 - 0.45 * march - 1.3 * reach - 1.62 * ease(33, 37) + 2.32 * shoulder) * (1 - pull);
  // Stay on the brush side of the officer during both strokes.
  const shoulderView = lerp(slide, 1.85, (ease(30, 33) - ease(34.8, 37.3)) * (1 - walk));
  const brushDistance = d + 0.85 * (ease(30, 33) - ease(36.2, 38.9)) * (1 - walk);
  // From the handles, keep the camera behind the near end of the flour load.
  // Ease onto the officer's side as the escort approaches the kitchen.
  const behind = walk * (1 - ease(24, 32)) * (1 - smoothstep(p.x, -259.3, -254));
  camera.position.set(
    lerp(aimX + shoulderView, p.x - 0.72, behind),
    yard + brushDistance * (0.58 + 0.04 * pull + 0.2 * behind),
    aimZ - brushDistance,
  );
  camera.lookAt(aimX, yard + 1.1 + 0.28 * pull, aimZ);
}

// Camera time is real time. Stretch only the two water shots so street acting,
// sound cues, gestures and captions still share their original story clock.
export function storyTime(seconds: number) {
  if (seconds < 1) return seconds;
  if (seconds < 8) return 1 + (seconds - 1) * (2 / 7);
  if (seconds < 27) return seconds - 5;
  if (seconds < 33) return 22 + (seconds - 27) / 6;
  return seconds - 10;
}

// Blend into the moving street camera. Interpolate bearing and elevation
// separately so that no roll is introduced while crossing the riverbank.
export function harborFlight(camera: PerspectiveCamera, seconds: number) {
  const fleet = seconds >= 20;
  const u = (seconds - (fleet ? 27 : 1)) / (fleet ? 6 : 7);
  const x = camera.position.x,
    y = camera.position.y,
    z = camera.position.z;
  const yaw = Math.atan2(-Math.cos(camera.rotation.y), -Math.sin(camera.rotation.y));
  const pitch = -camera.rotation.x;
  const t = Math.max(0, u);
  const bank = smoothstep(t, 0, 1);
  const lift = Math.sin(Math.PI * t) ** 2;
  const rise = smoothstep(t, 0, 0.35) * (1 - smoothstep(t, 0.68, 1));
  const travel = fleet ? seconds - 25 : seconds;
  const bow = -83 - travel * 2;
  camera.position.set(
    lerp(fleet ? 6.9 : 3 - travel * 1.7, x, bank),
    lerp(fleet ? 2.1 : 6 + travel * 0.85, y, bank) + (fleet ? 22 : 33) * lift + 20 * rise,
    lerp(fleet ? bow - 9 + travel * 0.6 : -108 + travel * 5, z, bank) + (fleet ? 16 : -14) * lift,
  );
  const start = fleet ? Math.atan2(8.2 - travel * 0.6, -10) : 1.68 + travel * 0.066;
  const angle = lerp(
    lerp(start, fleet ? 2.69 : 2.91, smoothstep(t, 0, 0.37)),
    yaw,
    smoothstep(t, 0.49, 1),
  );
  const startPitch = fleet
    ? -Math.atan2(1, Math.hypot(10, 8.2 - travel * 0.6))
    : 0.073 + travel * 0.019;
  const down =
    lerp(lerp(startPitch, 0.38, smoothstep(t, 0, 0.43)), pitch, smoothstep(t, 0.52, 1)) +
    0.3 * smoothstep(t, 0.52, 0.8) * (1 - smoothstep(t, 0.8, 1));
  camera.rotation.set(-down, -Math.PI / 2 - angle, 0, 'YXZ');
  camera.fov = 49 + (fleet ? 0 : 1 - bank) + 8 * lift;
  camera.updateProjectionMatrix();
}
