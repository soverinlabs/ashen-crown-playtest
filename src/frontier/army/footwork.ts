// A lone guard has no flank partner. A depleted rank may have no requested file.
export function bearerSlot(count: number, columns: number, file: number, depth: number) {
  if (file < 0 || file >= columns || file >= count) return Math.floor(count / 2);
  return Math.min(depth, Math.floor((count - file - 1) / columns)) * columns + file;
}

// Angles are measured from +Z. Keep the short way round even across the seam.
function turn(from: number, to: number) {
  const delta = to - from;
  return Math.abs(delta) <= Math.PI ? delta : Math.atan2(Math.sin(delta), Math.cos(delta));
}

// Keep the same neighbours on a march. Only dress the ranks for a physical
// constraint (a bridge, a post or a fighting front), with time to form up.
export function alignRanks(layout: number, heading: number, dress: boolean, dt: number) {
  if (!dress) return layout;
  const limit = dt * 0.78;
  return layout + Math.max(-limit, Math.min(limit, turn(layout, heading)));
}

type Footing = {
  facing: number;
  lagX: number;
  lagZ: number;
  variety: number;
  jitter: number;
};

// The centre keeps moving while a soldier plants a foot and turns. Remember
// just the missed travel, so a casualty, a courier or a change of file can
// still move independently. Return the fraction of a full marching stride.
export function stepOff(
  foot: Footing,
  facing: number,
  dx: number,
  dz: number,
  dt: number,
  rider: boolean,
  reset: boolean,
) {
  if (reset || !Number.isFinite(foot.facing)) {
    foot.facing = facing;
    foot.lagX = foot.lagZ = 0;
    return 1;
  }
  const angle = turn(foot.facing, facing);
  if (angle === 0 && !foot.lagX && !foot.lagZ) return 1;
  const rate = (rider ? 3.9 : 5.3) + foot.variety * 2.4 + foot.jitter * 0.8;
  const pivot = Math.min(Math.abs(angle), rate * dt);
  foot.facing = pivot === Math.abs(angle) ? facing : foot.facing + Math.sign(angle) * pivot;
  const planted = Math.min(1, Math.max(0, (Math.abs(angle) - pivot * 0.5 - 0.24) / 0.9));
  if (dt > 0) {
    const catchUp = Math.max(0, 1 - dt * (1 - planted) * (2.9 + foot.variety));
    foot.lagX = foot.lagX * catchUp + dx * planted;
    foot.lagZ = foot.lagZ * catchUp + dz * planted;
    // A reversal or a push from another company cannot leave anyone stranded.
    const limit = rider ? 2.4 : 1.65;
    const distance = foot.lagX ** 2 + foot.lagZ ** 2;
    if (distance < 0.00001) foot.lagX = foot.lagZ = 0;
    else if (distance > limit * limit) {
      const scale = limit / Math.sqrt(distance);
      foot.lagX *= scale;
      foot.lagZ *= scale;
    }
  }
  return 1 - 0.78 * planted;
}
