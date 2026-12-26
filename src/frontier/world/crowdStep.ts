// Distances are metres in the walker's frame. Reuse this scratch pose across
// instances. Only a stable identity can set the style, never a visible slot.
export function crowdPose() {
  return { left: 0, right: 0, lift: 0, leftBend: 0, rightBend: 0, pitch: 0 };
}

export function crowdStep(
  pose: ReturnType<typeof crowdPose>,
  phase: number,
  stepLength: number,
  pace: number,
  identity: number,
) {
  const seed = Math.imul(identity, 0x9e3779b1);
  const drive = (seed & 255) / 255;
  const timing = ((seed >>> 8) & 255) / 255;
  const ankle = ((seed >>> 16) & 255) / 255;
  const half = phase / Math.PI + 0.5;
  const index = Math.floor(half);
  const u = half - index;
  const right = index % 2 === 0;
  const distance = stepLength * pace;
  const planted = (0.5 - u) * distance;
  // Ground speed vanishes at both ends of swing. A quicker or later
  // recovery changes the passing pose without changing stride or travel.
  const arc = (4 * u * (1 - u)) ** 2;
  const travel = u * u * (3 - 2 * u) + (timing - 0.5) * 0.13 * arc;
  const moving = planted + (2 * travel - 1) * distance;
  pose.left = right ? planted : moving;
  pose.right = right ? moving : planted;

  // Heel leads the recovery, knee peaks before the foot passes under the
  // pelvis, toe turns up before contact. Both sides settle with zero slope.
  const swing = arc * distance;
  const recovery = swing * (1 + (0.5 - u) * (1.15 + timing * 0.74));
  const bend = recovery * (0.245 + drive * 0.092);
  const support = swing * (0.028 + ankle * 0.036) * (1.8 - 1.6 * u);
  pose.leftBend = right ? support : bend;
  pose.rightBend = right ? bend : support;
  pose.lift = (right ? 1 : -1) * recovery * (0.16 + drive * 0.067);
  // Limit toe-up and toe-down by available clearance for the 21 cm
  // forefoot and 10 cm heel. The two-centimetre margin covers broad boots.
  const roll = swing * (u - 0.59) * (1.94 + ankle * 0.97);
  const clearance = Math.abs(pose.lift);
  pose.pitch = Math.max(-clearance / 0.27, Math.min(clearance / 0.13, roll));
}

// A stopped walker can still be turning. Track the actor, since culling
// reassigns instance slots. The same final pose feeds both boots and shadows.
export function crowdTurns() {
  const turns = new WeakMap<
    object,
    {
      heading: number;
      time: number;
      phase: number;
      direction: number;
      weight: number;
    }
  >();
  return function pivotStep(
    pose: ReturnType<typeof crowdPose>,
    walker: object,
    heading: number,
    time: number,
    pace: number,
    width = 1,
  ) {
    const turn = turns.get(walker);
    if (!turn || time < turn.time || time - turn.time > 0.25) {
      turns.set(walker, { heading, time, phase: 0, direction: 0, weight: 0 });
      return;
    }
    const dt = time - turn.time;
    if (dt > 0) {
      const delta = heading - turn.heading;
      const rate = Math.atan2(Math.sin(delta), Math.cos(delta)) / dt;
      turn.heading = heading;
      turn.time = time;
      // Ignore idle sway. The outside boot takes the first step, then the
      // support changes sides about every 45 degrees, even across +/- pi.
      const speed = Math.abs(rate);
      const target = Math.min(1, Math.max(0, (speed - 0.85) / 1.6));
      turn.weight += (target - turn.weight) * (1 - Math.exp(-dt * 16));
      if (turn.weight < 0.005) {
        turn.weight = 0;
        turn.phase = 0;
        return;
      }
      if (!turn.phase) turn.direction = Math.sign(rate);
      turn.phase += dt * Math.min(4.6, Math.max(2.2, speed / (Math.PI / 4)));
    }
    const weight = turn.weight * (1 - pace);
    if (weight <= 0) return;
    const step = Math.floor(turn.phase);
    const u = turn.phase - step;
    const sign = step % 2 === 0 ? 1 : -1;
    const right = sign * turn.direction < 0;
    const arc = (4 * u * (1 - u)) ** 2 * weight;
    // Counter the root rotation at the support boot. The other boot picks
    // up and passes it, with the same offset at both ends of the step.
    const planted = sign * 0.113 * width * (u - 0.5) * (Math.PI / 4) * weight;
    const swing = planted + arc * 0.033;
    pose.left += right ? planted : swing;
    pose.right += right ? swing : planted;
    pose.leftBend += arc * (right ? 0.015 : 0.11);
    pose.rightBend += arc * (right ? 0.11 : 0.015);
    pose.lift += arc * (right ? 0.068 : -0.068);
    const clearance = Math.abs(pose.lift);
    pose.pitch = Math.max(-clearance / 0.27, Math.min(clearance / 0.13, pose.pitch));
  };
}
