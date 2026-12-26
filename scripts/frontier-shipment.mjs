// Vite only. Seed the order through the referee, then save and resume through the player UI.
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

  const observe = () =>
    page.evaluate(() => {
      const { sim, solids } = window.__FRONTIER__;
      const { x, z } = solids.civilians.at(-1);
      const h = sim.year.household;
      return {
        x,
        z,
        tick: sim.year.tick,
        status: h.porter,
        pay: h.day?.paidAt === undefined ? undefined : sim.year.realms.player.gold,
      };
    });
  const buyer = process.argv[4] === 'trade-bake' ? 'baker' : 'crew';
  const result = await page.evaluate((buyer) => {
    const { sim } = window.__FRONTIER__;
    return ['day-home', 'day-lift', 'day-pay', 'day-plan-work', 'day-' + buyer].map((action) =>
      sim.order({ type: 'household', action }),
    );
  }, buyer);
  assert.deepEqual(result, [null, null, null, null, null]);
  await page.waitForTimeout(4300);
  const before = await observe();
  console.log('before', before);
  assert.equal(before.status, 'walking');
  await page.keyboard.press('g');
  const gear = page.locator('.fr-gear[open]');
  await gear.getByText('More', { exact: true }).click();
  await gear.getByText('Save and quit', { exact: true }).click();
  await page.locator('.fr-continue').click({ timeout: 90000 });
  await page.locator('.fr-return:visible').click({ timeout: 30000 });
  await page.waitForTimeout(300);
  const after = await observe();
  console.log('after', after);
  assert(Math.hypot(before.x - after.x, before.z - after.z) < 3);
  // Occupy the drop point. The worker must stop beside Veyra without clipping.
  const [x, z] = await page.evaluate(async () => {
    const { commander, sim } = window.__FRONTIER__;
    const { toKitchen, toBaker } = await import('/src/frontier/world/work.ts');
    const stop = (sim.year.household.day.shipment === 'crew' ? toKitchen : toBaker).at(-1);
    commander.position.x = stop[0];
    commander.position.z = stop[1];
    return stop;
  });
  for (let i = 0; i < 24; i++) {
    const report = await observe();
    console.log(report);
    if (report.pay) break;
    await page.waitForTimeout(2000);
  }
  const end = await observe();
  const gap = Math.hypot(end.x - x, end.z - z);
  assert(gap >= 0.88 && gap <= 1.61, 'Drop point gap ' + gap);
  assert.equal(end.status, 'arrived');
  assert.equal(end.pay, buyer === 'baker' ? 8 : 4);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
