import { jobs } from '../lightmaps/residents.mjs';
export { jobs };
const heights = [1.64, 1.8, 1.72, 1.69, 1.56, 1.91, 1.67, 1.75, 1.59, 1.76, 1.7, 1.84];
// Each group of twelve uses each rig once. Every occupation has a distinct trio.
// Alternate female and male, with at least seven other people before reusing a rig.
const bases = [
  0, 5, 8, 1, 4, 7, 2, 9, 10, 11, 6, 3, 8, 5, 4, 9, 10, 11, 6, 1, 2, 3, 0, 7, 8, 9, 6, 5, 4, 11, 10,
  1, 0, 3, 2, 7, 8, 11, 6, 9, 0, 1, 2, 3, 4, 7, 10, 5, 0, 1, 6, 3, 4, 11, 10, 5, 2, 7, 8, 9, 4, 11,
  0, 3, 6, 7, 10, 5, 8, 1, 2, 9, 4, 3, 10, 11, 8, 7, 6, 9, 2, 1, 0, 5,
];
// IDs are assigned once. A move or new job never reassigns a face.
export function identity(id) {
  if (!Number.isInteger(id) || id < 0) throw Error('Invalid resident ID');
  const base = bases[id % bases.length];
  let s = (id + 2309) * 11379;
  const rand = () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296;
  const height = heights[base];
  const scale = 0.973 + 0.054 * rand(),
    width = 0.971 + 0.058 * rand();
  const pace = rand(),
    stride = height * (0.535 + pace * 0.142),
    period = 1.32 - 0.29 * pace + 0.04 * rand();
  const style = {
    pace: pace * 0.28 - 0.14,
    bob: 0.65 + 0.34 * rand(),
    weight: 0.043 * (rand() - 0.5),
    lean: 0.091 * rand() - 0.016,
    chin: rand() * 0.13 - 0.058,
    sway: 0.74 + 0.48 * rand(),
    breath: 1.41 + 0.84 * rand(),
    glance: (rand() - 0.5) * 0.65,
    arm: 0.18 + 0.09 * rand(),
    swing: 0.51 + 0.4 * rand(),
    bend: [0.06 + 0.27 * rand(), 0.06 + 0.26 * rand()],
  };
  return {
    version: 1,
    id,
    base,
    height,
    scale,
    width,
    period,
    stride,
    style,
    blink: 3.1 * rand(),
    phase: rand(),
    tempo: 0.92 + rand() * 0.16,
  };
}
export const people = Array.from({ length: 75 }, (_, id) => ({
  ...identity(id),
  job: Math.floor(id / 3),
}));
