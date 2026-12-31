import { expect, test } from 'vitest';
import { doorOffset } from '../graphics/blocks.js';
import { region } from '../graphics/region.js';
import { reserve } from '../graphics/rounds.js';
import { westHeight, westSites } from '../graphics/westGeo.js';

const layout = region();
reserve(layout);
layout.index();

test('each western market has dry, level foundations and a clear plaza', () => {
  const plots = layout.plots.filter((p) => p.western);
  // The central market is shared with residents. The through street must
  // remain navigable even when a town picks different frontage variants.
  for (const [name, x, z] of westSites) {
    const centre = plots.filter((p) => Math.hypot(p.x - x, p.z - z) < 50);
    expect(centre.length, name).toBeGreaterThan(15);
    expect(
      centre.some((p) => p.kind === 'store'),
      name,
    ).toBe(true);
    for (let dx = -18; dx <= 18; dx += 0.25) {
      if (!layout.open(x + dx, z)) throw Error('Blocked market in ' + name);
    }
  }
  for (const plot of plots) {
    const { x, z, yaw, w, d } = plot;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const dx = doorOffset(plot),
      dz = d / 2 + 1.2;
    if (!layout.open(x + c * dx + s * dz, z - s * dx + c * dz))
      throw Error('Blocked western door at ' + [x, z]);
    for (const a of [-w / 2, w / 2]) {
      for (const b of [-d / 2, d / 2]) {
        const u = x + c * a + s * b,
          v = z - s * a + c * b;
        if (!layout.land(u, v) || Math.abs(westHeight(u, v)) > 0.001)
          throw Error('Invalid western foundation at ' + [u, v]);
      }
    }
  }
});

test('western lanes and through roads stay open at quarter-metre intervals', () => {
  for (const { points, western } of layout.roads) {
    if (!western) continue;
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i];
      const count = Math.ceil(Math.hypot(u - x, v - z) * 4);
      for (let j = 0; j <= count; j++) {
        const a = x + ((u - x) * j) / count,
          b = z + ((v - z) * j) / count;
        if (!layout.open(a, b)) throw Error('Blocked western road at ' + [a, b]);
      }
    }
  }
});
