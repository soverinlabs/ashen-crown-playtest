export const dock = [-255.6, -4.5] as const;
export const toKitchen = [dock, [-250, -0.5], [-230, -3], [-225.4, -8.15]] as const;
export const toBaker = [dock, [-250, -0.5], [-245.5, 3.6]] as const;

// Endpoints in world metres. Loaded workers collect at the first stop.
export const workRoutes: [
  number,
  number,
  number,
  number,
  number,
  boolean?,
  ('kitchen' | 'miner' | 'foreman')?,
][] = [
  [-235, 3.22, -212, 2.81, 0.13],
  [-224, -4.62, -206, -6.2, 0.35], // Cross on the market side of the kitchen.
  [-206.8, -1.45, -195.2, -1.45, 0.24], // Clear Sabina's oarsman and the eastbound horse lane.
  [-193, -13, -168, -19, 0.67],
  [-180, -9, -153, -15, 0.51],
  [-161, -21, -133, -27, 0.27],
  [-140, -17, -114, -23, 0.46],
  [-122, -31, -99, -36, 0.12],
  [-107, -25, -78, -32, 0.68],
  [-96, -37, -67, -44, 0.75],
  [-77, -33, -56, -38, 0.63],
  [175, 14, 184, 14, 0.43],
  [187, 7, 195, 7, 0.46],
  [-52, -49.5, -40, -49.5, 0.4, true],
  [-49.5, -46, -49.5, -37, 0.76],
  [-46, -42.6, -36, -42.6, 0.25, true],
  [6.2, -11.75, 15.8, -11.75, 0.52, true],
  [13.3, -10, 12, 3.8, 0.78],
  [18, -15.5, 18, 6, 0.19],
  [10.8, -4.3, 10.8, 7, 0.34],
  [-224.2, -8.15, -229.5, -3.5, 0.38, false, 'kitchen'],
  [-222.95, -8.15, -217, -5, 0.78, false, 'kitchen'],
  [-38.8, 124.25, -38.8, 124.25, 0, false, 'foreman'],
  [-39.72, 126, -39.72, 131, 0.08, true, 'miner'],
  [-34.2, 127.85, -34.2, 133, 0.18, true, 'miner'],
  // The freight crew walks outside the turning team. Supply carts enter
  // on the far side of the second court, apart from the booking queue.
  [-211.6, -120, -211.6, -130.8, 0.28, true],
  [-175.9, -136.8, -175.9, -145.1, 0.63, true],
];

// Stable differences survive a reload without coupling the crowd to terrain randomness.
export function gaitFor(id: number) {
  const sample = (salt: number) => (id * salt + 0.31) % 1;
  const speed = 0.94 + sample(0.618034) * 0.61;
  const cadence = 2.03 + speed * 3.2 + sample(0.414214) * 0.35;
  return {
    speed,
    reach: (speed * Math.PI) / (2.7 * cadence),
    pause: 1.6 + sample(0.732051) * 2.1,
    breath: 1.25 + sample(0.236068) * 0.71,
    phase: sample(0.645751) * Math.PI * 2,
  };
}
