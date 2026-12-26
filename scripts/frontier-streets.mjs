// Run against Vite. Sample the actual crowd with Veyra standing in a market lane.
import { chooseHome } from './frontier-opening.mjs';
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
const engine = process.argv[2] || 'chrome';
const browser = await (engine === 'chrome'
  ? chromium.launch({ channel: 'chrome', headless: false })
  : webkit.launch({ headless: false }));
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(process.argv[3] || 'http://localhost:5189/frontier.html');
  await page.waitForFunction(() => window.__FRONTIER__?.ready, null, { timeout: 90000 });
  await page.locator('.fr-enter').click();
  await chooseHome(page);
  const report = await page.evaluate(async () => {
    const { workRoutes } = await import('/src/frontier/world/work.ts');
    const { solids, commander } = window.__FRONTIER__;
    const shops = window.__FRONTIER__.shops;
    const doors = new Set(shops.map((s) => s.id));
    const accessible = new Set(
      shops
        .filter(
          ({ x, z }) => solids.free(x * 5, z * 5, 0.32, 0) && solids.floor(x * 5, z * 5) > 0.08,
        )
        .map((s) => s.id),
    );
    const blocked = [];
    for (const [x, z, u, v] of workRoutes) {
      for (let n = 0; n <= 320; n++) {
        const a = x + ((u - x) * n) / 320,
          b = z + ((v - z) * n) / 320;
        if (!solids.free(a, b, 0.36, 0) || solids.floor(a, b) < 0.08) {
          blocked.push([a, b]);
          break;
        }
      }
    }
    const start = performance.now();
    let minGap = Infinity,
      maxStep = 0,
      prev = [];
    const distances = [],
      fixed = [];
    // Contacts for nearby field workers precede the persistent market and route population.
    const residents = 18 + workRoutes.length;
    while (performance.now() - start < 18000) {
      await new Promise(requestAnimationFrame);
      const people = solids.civilians.slice(-residents);
      if (people.length !== residents) throw Error('Missing street residents');
      for (const [i, p] of people.entries()) {
        const step = prev[i] ? Math.hypot(prev[i].x - p.x, prev[i].z - p.z) : 0;
        distances[i] = (distances[i] || 0) + step;
        maxStep = Math.max(maxStep, step);
        for (let j = 0; j < i; j++)
          minGap = Math.min(minGap, Math.hypot(people[j].x - p.x, people[j].z - p.z));
        if (!solids.free(p.x, p.z, 0.36, 0) && !fixed.includes(i)) fixed.push(i);
      }
      prev = people.map(({ x, z }) => ({ x, z }));
    }
    return {
      lots: doors.size,
      inaccessible: [...doors].filter((id) => !accessible.has(id)),
      blocked,
      minGap,
      maxStep,
      fixed,
      distances: distances.map((d) => +d.toFixed(2)),
      hero: commander.position.toArray(),
    };
  });
  console.log(engine, report);
  assert.deepEqual(errors, []);
  assert.equal(report.lots, 64);
  assert.deepEqual(report.inaccessible, []);
  assert.deepEqual(report.blocked, []);
  assert.deepEqual(report.fixed, []);
  assert(report.minGap >= 0.87);
  assert(report.maxStep < 0.13);
  for (const [i, d] of report.distances.entries()) {
    if ([0, 13, 14, 15, 16, report.distances.length - 1].includes(i)) assert.equal(d, 0);
    else assert(d > 0.5, 'Stationary walker ' + i);
  }
} finally {
  await browser.close();
}
