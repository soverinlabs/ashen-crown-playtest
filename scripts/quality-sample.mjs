// Reuse the same predeclared seed for baseline, candidate and retest.
import { createHash } from 'node:crypto';
import survey from '../docs/island-routes.json' with { type: 'json' };

const sites = [...survey.centers, ...survey.hamlets];

// Fixed trade route, then one center and one hamlet per quadrant (NW, NE, SW, SE).
export function sampleSites(seed) {
  if (!Number.isSafeInteger(seed) && !(typeof seed === 'string' && seed.trim())) {
    throw new TypeError('Declare an integer or nonempty sample seed');
  }
  const ids = [54, 175];
  if (ids.some((id) => !sites[id])) throw new Error('Missing fixed trade site');
  const draws = createHash('sha256').update(String(seed)).digest();
  for (let slot = 0; slot < 8; slot++) {
    const pool = [];
    for (const [id, [u, v]] of sites.entries()) {
      // Match island.ts project(). 200 survey units is about 1.19 km from home.
      const x = u - 546,
        z = v - 363;
      if (ids.includes(id) || Math.hypot(x, z) < 200) continue;
      const quadrant = Number(x > 0) + 2 * Number(z > 0);
      if (2 * quadrant + Number(id >= survey.centers.length) === slot) pool.push(id);
    }
    if (!pool.length) throw new Error(`No distant site for sample slot ${slot}`);
    ids.push(pool[Math.floor((draws.readUInt32BE(slot * 4) / 2 ** 32) * pool.length)]);
  }
  return ids;
}
