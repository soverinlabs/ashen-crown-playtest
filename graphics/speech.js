import { MathUtils } from 'three';

const mouths = new WeakMap();
const smooth = MathUtils.smoothstep;

// HM08's closed lips overlap in space. Their UVs distinguish the two edges
// even after identity.js has changed the face width and chin height.
function mouth(actor) {
  const { position: p, uv, color } = actor.getObjectByName('Body').geometry.attributes;
  let center;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(uv.getX(i) - 0.914954) < 0.0001 && Math.abs(uv.getY(i) - 0.516852) < 0.0001) {
      center = i;
      break;
    }
  }
  if (center === undefined) throw Error('Missing HM08 lower lip');
  const level = p.getY(center),
    front = p.getZ(center);
  const points = [],
    inside = [],
    seam = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const dy = y - level,
      dz = z - front;
    if (Math.abs(x) > 0.068 || dy > 0.055 || dy < -0.08) continue;
    const u = uv.getX(i),
      v = uv.getY(i);
    const skin = Math.abs(v - 0.517) < 0.12;
    // The cavity has its own UV island. Simulate light occlusion as the lips part.
    if (color && v > 0.83 && u > 0.73 && u < 0.95)
      inside.push([i, color.getX(i), color.getY(i), color.getZ(i)]);
    if (dy > 0.02 || dz < -0.084) continue;
    const lip =
      (1 - smooth(Math.abs(x), 0.006, 0.034)) *
      (1 - smooth(Math.abs(dy), 0.007, 0.019)) *
      smooth(dz, -0.032, -0.009);
    const jaw =
      smooth(-dy, -0.008, 0.018) * (1 - smooth(-dy, 0.04, 0.08)) * smooth(dz, -0.084, -0.025);
    const lower = skin ? smooth(u, 0.907, 0.911) : smooth(-dy, -0.004, 0.004);
    const drop = jaw * (1 - lip) * 0.008 + lip * (lower * 0.012 - 0.002);
    const shape = { drop, lip };
    // Weld the duplicated vertices along the inner mouth UV seam.
    const key = [x, y, z].join();
    if (skin) seam.set(key, shape);
    points.push({ i, x, y, z, key, shape });
  }
  for (const point of points) point.shape = seam.get(point.key) ?? point.shape;
  return (open, round) => {
    for (const {
      i,
      x,
      y,
      z,
      shape: { drop, lip },
    } of points) {
      p.setXYZ(
        i,
        x * (1 - 0.23 * round * lip),
        y - open * drop,
        z + round * lip * 0.004 - open * drop * 0.23,
      );
    }
    const shade = 1 - 0.96 * smooth(open, 0, 0.24);
    for (const [i, r, g, b] of inside) color.setXYZ(i, r * shade, g * shade, b * shade);
    if (color) color.needsUpdate = true;
    p.needsUpdate = true;
  };
}

// Approximate English articulation from the caption, with time for stops
// and punctuation. We sample absolute time so dropped frames cannot drift.
function cues(line) {
  const keys = [[0, 0, 0]];
  let time = 0;
  for (const sound of line.toLowerCase().match(/oo|ou|ow|ee|ea|sh|ch|th|[a-z]|[.,!?;:]+/g) ?? []) {
    const pause = /^[.,!?;:]/.test(sound);
    const vowel = /^[aeiouy]/.test(sound);
    const weight = pause ? 2.4 : vowel ? 1.55 : 0.82;
    const rounded = /^[ouw]/.test(sound) || sound === 'sh';
    let open = 0.21;
    if (pause || /^[bmp]/.test(sound)) open = 0;
    else if (vowel) open = rounded ? 0.64 : sound === 'a' ? 1 : 0.74;
    const round = rounded ? 1 : /^[ei]/.test(sound) ? -0.64 : 0;
    keys.push([time + weight / 2, open, round]);
    time += weight;
  }
  keys.push([time || 1, 0, 0]);
  return keys;
}

export function speak(m, elapsedSeconds, line, duration) {
  let face = mouths.get(m);
  if (!line || elapsedSeconds >= duration || elapsedSeconds <= 0) {
    if (face?.active) {
      face.pose(0, 0);
      face.active = false;
    }
    return;
  }
  if (!face) {
    face = { pose: mouth(m.actor) };
    mouths.set(m, face);
  }
  if (line !== face.line) {
    face.line = line;
    face.keys = cues(line);
  }
  const keys = face.keys;
  const t = (elapsedSeconds / duration) * keys.at(-1)[0];
  let i = 1;
  while (keys[i][0] < t) i++;
  const [start, a, b] = keys[i - 1],
    [end, c, d] = keys[i];
  const f = smooth(t, start, end);
  face.pose(a + (c - a) * f, b + (d - b) * f);
  face.active = true;
}
