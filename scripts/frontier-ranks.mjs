// Run on a 60 Hz display without video capture. Pass the campaign URL and output folder name.
import { webkit, chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const base = process.argv[2] || 'http://localhost:5189/frontier.html';
const root = 'artifacts/acceptance/' + (process.argv[3] || 'ranks');
await mkdir(root, { recursive: true });
const slow = [];
for (const engine of ['webkit', 'chrome']) {
  const b = await (engine === 'webkit'
    ? webkit.launch({ headless: false })
    : chromium.launch({ channel: 'chrome', headless: false }));
  try {
    for (const moment of ['clash', 'battle']) {
      const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      p.on('console', (e) => {
        if (e.type() === 'error') errors.push(e.text());
      });
      await p.goto(base + '?moment=' + moment);
      await p.waitForFunction(() => window.__FRONTIER__?.ready, null, { timeout: 90000 });
      const sample = await p.evaluate(async () => {
        const start = performance.now(),
          next = () => new Promise(requestAnimationFrame);
        let t = await next(),
          a = [];
        for (let i = 0; i < 480; i++) {
          const n = await next();
          a.push(n - t);
          t = n;
        }
        a.sort((a, b) => a - b);
        return {
          start,
          triangles: window.__FRONTIER__.info().triangles,
          backend: window.__FRONTIER__.info().backend,
          p95: a[456],
          max: a.at(-1),
          fps: 480000 / a.reduce((x, y) => x + y),
        };
      });
      console.log(engine, moment, JSON.stringify(sample), errors.slice(0, 3));
      await p.screenshot({ path: root + '/' + engine + '-' + moment + '.jpg', quality: 94 });
      assert.deepEqual(errors, []);
      assert(sample.triangles > 1000000, 'Check for missing instanced ranks');
      if (sample.fps < 58 || sample.p95 > 21 || sample.max > 50)
        slow.push([engine, moment, sample]);
      await p.close();
    }
  } finally {
    await b.close();
  }
}
assert.deepEqual(slow, [], 'Review frame pacing on the reference machine');
