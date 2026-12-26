// Run against the Frontier dev server with node scripts/ride-check.mjs.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(process.argv[2] ?? 'http://localhost:5300/frontier.html?ride');
  await page.waitForFunction(() => window.__FRONTIER__?.ready);
  const key = page.keyboard;
  await key.press('e');
  await page.waitForSelector('.ride output:has-text("Saddle")');
  await key.down('w');
  for (const [i, x] of [-101, -85, -65].entries()) {
    await page.waitForFunction((x) => window.__FRONTIER__.commander.position.x >= x - 2.4, x);
    await key.press('f');
    await page.waitForFunction(
      (n) => document.querySelector('.ride header span').textContent.includes(n + ' / 3'),
      i + 1,
      { timeout: 2000 },
    );
  }
  await key.up('w');
  await key.press('Space');
  await page.waitForFunction(() => window.__FRONTIER__.commander.speed < 0.02);
  await key.press('e');
  await page.waitForSelector('.ride output:has-text("On foot")');
  await key.press('r');
  await page.waitForSelector('.ride header span:has-text("0 / 3")');
  await key.down('w');
  await page.waitForFunction(() => window.__FRONTIER__.commander.position.x > -105.85);
  await key.up('w');
  await page.waitForSelector('.ride strong:has-text("fell this pine")');
  await key.down('f');
  await page.waitForFunction(
    () => window.__FRONTIER__.solids.nearest(-104.6, -64.78, 0.1)?.kind === 'stump',
  );
  await key.up('f');
  const findLog = () => {
    const { solids } = window.__FRONTIER__;
    const tree = solids.nearest(-104.6, -64.78, 0.1);
    if (tree?.kind !== 'stump') return;
    const state = JSON.parse(localStorage.getItem('ashen.ride.forest.2.17'));
    const { angle } = state['tree' + tree.id];
    const x = tree.x + 3 * Math.sin(angle),
      z = tree.z + 3 * Math.cos(angle);
    if (solids.nearest(x, z, 0.1)?.kind === 'log') return { x, z, angle };
  };
  await page.waitForFunction(findLog);
  await page.reload();
  await page.waitForFunction(() => window.__FRONTIER__?.ready);
  const log = await page.evaluate(findLog);
  assert.ok(log);
  await page.evaluate(({ x, z, angle }) => {
    const { position } = window.__FRONTIER__.commander;
    position.x = x + Math.cos(angle);
    position.z = z - Math.sin(angle);
  }, log);
  await page.waitForSelector('.ride strong:has-text("split the log")', { timeout: 3000 });
  await key.press('f');
  await page.waitForSelector('.ride strong:has-text("Path cleared")');
  assert.equal(
    await page.evaluate(({ x, z }) => window.__FRONTIER__.solids.free(x, z, 0.32, 0), log),
    true,
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
