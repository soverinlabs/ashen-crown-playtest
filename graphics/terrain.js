import lanes from './lanes.json';

// Static triangles projected through the player's height, padded for shoulders.
// Each 10 cm row change lists its Z followed by pairs of inclusive/exclusive X limits.
const rows = new Map();
for (let i = 0; i < lanes.length - 1; i++)
  for (let z = lanes[i][0]; z < lanes[i + 1][0]; z++) rows.set(z, lanes[i]);

export function open(x, z) {
  const row = rows.get(Math.floor(z * 10));
  if (!row) return false;
  for (let i = 1; i < row.length; i += 2) if (x * 10 >= row[i] && x * 10 < row[i + 1]) return true;
  return false;
}
