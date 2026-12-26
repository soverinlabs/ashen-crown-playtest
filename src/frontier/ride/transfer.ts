import { LinearInterpolant } from 'three/webgpu';

// Normalized keyframes keep the contact poses aligned at any playback speed.
// Play the saddle clip backwards to dismount. Channels are step, rise, cross,
// rein reach, trailing leg, pelvis height (metres), chest lean and blade pitch.
const saddle = new LinearInterpolant(
  new Float64Array([0, 0.1, 0.22, 0.31, 0.35, 0.4, 0.5, 0.59, 0.65, 0.7, 0.78, 0.86, 0.92, 1]),
  // prettier-ignore
  new Float64Array([
    0,0,0,0,0,0,0,0,
    .18,0,0,0,0,-.014,.04,.59,
    .71,0,0,.09,0,-.057,.1,1,
    .96,.02,0,.43,0,-.078,.24,1,
    1,.08,0,.69,0,-.04,.31,1,
    1,.21,0,.91,0,.09,.39,1,
    1,.57,.01,1,.43,.41,.43,1,
    1,.86,.16,1,.88,.69,.38,1,
    1,.98,.35,1,1,.82,.32,1,
    1,1,.54,1,1,.85,.28,1,
    1,1,.81,.93,.74,.82,.2,.86,
    1,1,.98,.55,.24,.71,.11,.44,
    1,1,1,.19,0,.627,.03,.09,
    1,1,1,0,0,.64,0,0,
  ]),
  8,
  new Float64Array(8),
);

export function transfer(progress: number) {
  const [step, rise, cross, reach, swing, lift, lean, stow] = saddle.evaluate(progress);
  return { step, rise, cross, reach, swing, lift, lean, stow };
}

// Hand extension, torso yaw and pitch, blade pitch and yaw, shield counterbalance.
// The blade passes through the forward target in the 0.44–0.68 hit window.
const cut = new LinearInterpolant(
  new Float64Array([0, 0.12, 0.25, 0.33, 0.4, 0.46, 0.51, 0.57, 0.65, 0.74, 0.87, 1]),
  // prettier-ignore
  new Float64Array([
    0,0,0,.73,-.5,0,
    .17,-.15,-.03,.41,-.78,.05,
    .49,-.42,-.08,-.29,-1.21,.13,
    .65,-.53,-.09,-.55,-1.35,.22,
    .83,-.39,.01,-.41,-1.04,.26,
    .98,-.17,.1,-.16,-.51,.19,
    1,.08,.16,.11,.02,.11,
    .98,.32,.18,.37,.64,.02,
    .82,.46,.17,.84,1.01,-.13,
    .54,.34,.11,1.05,.68,-.16,
    .17,.09,.04,.92,-.19,-.04,
    0,0,0,.73,-.5,0,
  ]),
  6,
  new Float64Array(6),
);
export function slash(progress: number) {
  const [swing, twist, lean, pitch, yaw, counter] = cut.evaluate(progress);
  return { swing, twist, lean, pitch, yaw, counter };
}

export const moves = {
  cut: { duration: 0.52, reach: 1.72, cone: 0.38, travel: 0.18, tone: 220 },
  reverse: { duration: 0.58, reach: 1.72, cone: 0.32, travel: 0.14, tone: 185 },
  thrust: { duration: 0.61, reach: 1.91, cone: 0.88, travel: 0.65, tone: 310 },
  overhead: { duration: 0.79, reach: 1.62, cone: 0.67, travel: 0.29, tone: 135 },
  retreat: { duration: 0.65, reach: 1.67, cone: 0.4, travel: -0.85, tone: 250 },
  bash: { duration: 0.47, reach: 1.14, cone: 0.6, travel: 0.33, tone: 100 },
};
export type Move = keyof typeof moves;
export function technique(forward: number, side: number, guard: boolean, chain: number): Move {
  if (guard) return 'bash';
  if (forward) return forward > 0 ? 'thrust' : 'retreat';
  if (side) return side > 0 ? 'reverse' : 'cut';
  return (['cut', 'reverse', 'overhead'] as const)[chain % 3];
}

export function blade(move: Move, phase: number) {
  const p = slash(phase);
  const w = p.swing;
  if (move === 'reverse') {
    p.yaw = -1.32 * p.yaw - 1.16 * (1 - w);
    p.twist = -p.twist;
    p.pitch -= 0.4 * w;
  } else if (move === 'thrust') {
    p.yaw = p.yaw * (1 - w) + 0.16 * w;
    p.pitch = p.pitch * (1 - w);
    p.lean += 0.23 * w;
    p.twist = 0.22 * w;
  } else if (move === 'overhead') {
    p.pitch -= 1.25 * w * Math.max(0, 1 - phase * 1.75);
    p.lean += 0.16 * w;
    p.yaw *= 1 - w;
  } else if (move === 'retreat') {
    p.lean -= 0.32 * w;
    p.pitch -= 0.33 * w;
  } else if (move === 'bash') {
    p.swing = 0;
    p.twist = -0.38 * w;
    p.yaw = -0.5;
    p.pitch = 0.73;
  }
  return p;
}
