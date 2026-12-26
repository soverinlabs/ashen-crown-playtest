import { dice, tau } from './paint';

// Surveyed dry plateaus clear of intercity roads. Offsets in metres from town center.
const seats: Partial<Record<number, [number, number, number, number]>> = {
  2: [18, -9, 0, 13],
  4: [-24, 0, 1, 11],
  9: [6, -24, 1, 12],
  12: [21, 12, 2, 14],
  16: [18, 9, 0, 12],
  21: [3, 27, 3, 13],
};
export type Lane = { x: number; z: number; dx: number; dz: number; length2: number };

// District geometry is independent of save seed so existing roads and homes stay put.
export function district(id: number, x: number, z: number, span: number) {
  const seat = seats[id];
  const fort = seat && { x: x + seat[0], z: z + seat[1], type: seat[2] };
  if (seat) span = seat[3];
  const random = dice(80759 + id * 19477);
  const angle = random() * Math.PI;
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const radius = span === 1 ? 28 : span * 14;
  const lanes: Lane[] = [];
  const kind = id === 12 ? 0 : id === 16 ? 1 : id === 2 || id === 21 ? 2 : id % 3;
  const phase = random() * tau;
  function trace(n: number, point: (t: number) => number[]) {
    let a = x,
      b = z;
    for (let j = 0; j <= n; j++) {
      const [u, v] = point(j / n);
      const east = x + c * u - s * v,
        north = z + s * u + c * v;
      const dx = east - a,
        dz = north - b;
      if (j) lanes.push({ x: a, z: b, dx, dz, length2: dx * dx + dz * dz });
      a = east;
      b = north;
    }
  }
  if (kind === 0 && span > 1) {
    // Market rings expand along the long axis of the district.
    for (let r = 20; r < radius; r += 22) {
      trace(Math.ceil((tau * r) / 16), (t) => {
        const f = t * tau,
          d =
            r *
            (1 +
              0.064 * Math.sin(3 * f + phase) +
              (fort ? 0.095 * Math.sin(2 * f - phase) + 0.048 * Math.sin(5 * f + phase) : 0));
        return [d * Math.cos(f), d * 0.92 * Math.sin(f)];
      });
    }
    const arms = fort ? 8 : 3;
    for (let i = 0; i < arms; i++)
      trace(span, (t) => {
        const f = (tau * i) / arms + 0.21 * t;
        return [radius * t * Math.cos(f), radius * t * Math.sin(f)];
      });
  } else {
    const bend = (u: number) => Math.sin(u / 32 + phase) * 8 - Math.sin(phase) * 8;
    const across = span === 1 ? 0 : Math.floor((radius - 6) / 21);
    for (let j = -across; j <= across; j++) {
      const reach = Math.sqrt(radius ** 2 - (j * 21) ** 2);
      const start = -reach * (1 - random() * 0.13),
        end = reach * (1 - random() * 0.13);
      trace(Math.ceil(reach / 9), (t) => {
        const u = start + t * (end - start);
        return [u, j * 21 + bend(u) + (kind === 2 ? j * u * 0.046 : Math.sin(u / 24) * j * 0.5)];
      });
    }
    if (!across) trace(2, (t) => [3 * Math.sin(t * tau), 40 * t - 20]);
    if (across)
      for (let k = -1; k <= 1; k++) {
        const a = k * radius * 0.55;
        trace(across * 2, (t) => {
          const v = (2 * t - 1) * 21 * (across - Math.abs(k));
          const u = a + v * (kind === 2 ? 0.34 : -0.15) + 3 * Math.sin(v / 16);
          return [u, v + bend(u)];
        });
      }
  }
  if (fort) {
    // Short side roads give the outer wards a broken edge along the main approaches.
    for (let i = 0; i < 4; i++) {
      const f = phase + i * 1.571,
        a = Math.cos(f),
        b = Math.sin(f);
      const extent = radius * (1.01 + random() * 0.15);
      trace(6, (t) => {
        const u = radius * 0.7 + (extent - radius * 0.7) * t;
        return [u * a, u * b];
      });
      trace(6, (t) => {
        const v = (t - 0.5) * 97,
          u = extent - 0.004 * v * v;
        return [u * a - v * b, u * b + v * a];
      });
    }
    // Cut lanes at the walls and connect their ends to the surrounding square.
    const keep: Lane[] = [];
    for (const l of lanes) {
      const n = Math.ceil(Math.sqrt(l.length2) / 1.5);
      let start = -1;
      for (let i = 0; i <= n; i++) {
        const outside =
          Math.max(
            Math.abs(l.x + (l.dx * i) / n - fort.x),
            Math.abs(l.z + (l.dz * i) / n - fort.z),
          ) >= 18;
        if (outside && start < 0) start = i;
        if ((!outside || i === n) && start >= 0) {
          const t = start / n,
            f = ((outside ? i : i - 1) - start) / n;
          if (f * Math.sqrt(l.length2) > 3)
            keep.push({
              x: l.x + t * l.dx,
              z: l.z + t * l.dz,
              dx: f * l.dx,
              dz: f * l.dz,
              length2: f * f * l.length2,
            });
          start = -1;
        }
      }
    }
    for (const sign of [-1, 1])
      for (const a of [-20, 0]) {
        keep.push(
          { x: fort.x + a, z: fort.z + sign * 20, dx: 20, dz: 0, length2: 400 },
          { x: fort.x + sign * 20, z: fort.z + a, dx: 0, dz: 20, length2: 400 },
        );
      }
    return { id, x, z, span, lanes: keep, kind, fort };
  }
  return { id, x, z, span, lanes, kind, fort };
}

export function distanceTo(lines: Lane[] | undefined, x: number, z: number, limit: number) {
  let min = limit * limit;
  if (lines)
    for (const line of lines) {
      const a = x - line.x,
        b = z - line.z;
      const t = Math.min(1, Math.max(0, (a * line.dx + b * line.dz) / line.length2));
      min = Math.min(min, (a - t * line.dx) ** 2 + (b - t * line.dz) ** 2);
    }
  return Math.sqrt(min);
}
