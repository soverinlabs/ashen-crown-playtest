// Animation envelopes in simulation seconds. None of these schedule a hit or an order.
const clamp = (n: number) => Math.min(1, Math.max(0, n));

function ease(n: number) {
  const t = clamp(n);
  return t * t * (3 - 2 * t);
}

function pulse(age: number, rise: number, hold: number, end: number) {
  if (age <= 0 || age >= end) return 0;
  return age < rise ? ease(age / rise) : 1 - ease((age - hold) / (end - hold));
}

// Separation, posts and the bridge queue can stop a marching company completely.
export function strideAt(speed: number, distance: number, dt: number, rider: boolean) {
  if (dt <= 0) return speed;
  const target = clamp((distance / dt - 0.08) / (rider ? 3.65 : 3.15));
  const response = 1 - Math.exp(-dt * (target < speed ? 12 : 9));
  const next = speed + (target - speed) * response;
  return next < 0.001 ? 0 : next;
}

// A confirmed blow leads the exchange. Nearby files follow in successive pairs,
// while some keep their shields up. Only the lead blow gets the impact effect.
export function thrust(age: number, file: number, lead: number, variety: number) {
  if (age < 0 || age >= 2 || lead < 0) return 0;
  if (file === lead) return pulse(age, 0.3, 0.39, 0.79);
  const gap = Math.abs(file - lead);
  if ((gap + lead) % 4 === 0) return 0;
  const delay = 0.07 + (gap % 4) * 0.23 + variety * 0.39;
  return pulse(age - delay, 0.21, 0.32, 0.76) * (0.77 + variety * 0.2);
}

export function block(age: number, gap: number, row: number, variety: number) {
  if (row > 1 || age < 0 || age >= 2) return 0;
  const delay = gap * 0.078 + row * 0.14 + variety * 0.17;
  return pulse(age - delay, 0.17, 0.4, 0.84) * (row ? 0.54 : 1);
}

// A soldier occasionally shifts weight and changes grip. Feet stay planted.
export function idleShift(now: number, variety: number, jitter: number) {
  const period = 5.1 + variety * 4.8;
  const t = now + period * (jitter + 0.5);
  const age = t % period;
  const side = Math.floor(t / period) % 2 ? -1 : 1;
  const load = pulse(age, 0.38 + variety * 0.23, 1.05 + variety * 0.64, 2.17);
  const recover = pulse(age - 1.92, 0.24, 0.28, 0.64);
  return (load - 0.13 * recover) * side * (variety < 0.5 ? -1 : 1);
}

// The last half of an unobstructed step eases to rest at the exact goal.
// This is an offset relative to the existing linear interpolation.
export function stoppingOffset(alpha: number) {
  const t = Math.max(0, 2 * alpha - 1);
  return t * t;
}

export function settle(age: number, row: number, variety: number) {
  return pulse(age - row * 0.018 - variety * 0.12, 0.13, 0.19, 0.52);
}

// Front files arrive first. The standard is available for orders from frame one.
export function entry(age: number, row: number, flank: number, variety: number) {
  const delay = row * 0.118 + flank * 0.052 + variety * 0.19;
  return clamp((age - delay) / 1.85);
}

export function salute(age: number, row: number, flank: number, variety: number) {
  const delay = row * 0.037 + flank * 0.047 + variety * 0.29;
  return pulse(age - delay, 0.32, 0.67, 1.21) * (0.74 + variety * 0.26);
}

// Between confirmed blows the line keeps fencing: each soldier feints and
// guards on a personal rhythm. Feints stay well below a confirmed blow (1) so
// the real exchange still reads first. Purely visual; nothing here hits.
export function fence(now: number, file: number, row: number, variety: number, jitter: number) {
  if (row > 1) return { feint: 0, guard: 0 };
  const shield = variety < 0.28 && row === 0;
  const period = (row ? 2.9 : 1.75) + variety * 1.15 + (shield ? 0.8 : 0);
  const age = (((now + period * (jitter + 0.5) + file * 0.41) % period) + period) % period;
  const feint = shield ? 0 : pulse(age, 0.2, 0.28, 0.58) * (row ? 0.34 : 0.44 + variety * 0.16);
  const guard = row ? 0 : pulse(age - period * 0.5, 0.17, shield ? 0.95 : 0.4, shield ? 1.3 : 0.76);
  return { feint, guard: guard * (shield ? 0.82 : 0.6) };
}
