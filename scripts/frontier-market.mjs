// New campaign, real keys only. Also runs on the published site without developer state.
import { chooseHome } from './frontier-opening.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, webkit } from 'playwright';

const [engine = 'chrome', url = 'http://localhost:5189/frontier.html', branch = 'lift'] =
  process.argv.slice(2);
const outcomes = {
  lift: ['r', /Keep our home/],
  bake: ['j', /6 food/],
  meal: ['j', /6 food/],
  sale: ['j', /6 food/],
  pay: ['y', /share|offer/],
  theft: ['i', /purse/],
  leave: ['o', /settle/],
  proof: ['u', /courier records every payment/i],
};
assert.ok(Object.hasOwn(outcomes, branch));
assert.ok(['chrome', 'webkit'].includes(engine));
const root = 'artifacts/market/' + engine + '-' + branch;
await mkdir(root, { recursive: true });
const browser = await (engine === 'chrome'
  ? chromium.launch({ channel: 'chrome', headless: false })
  : webkit.launch({ headless: false }));
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: root, size: { width: 1280, height: 800 } },
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const keys = page.keyboard;
  const card = page.locator('.fr-watch');
  const shot = (name) => page.screenshot({ path: root + '/' + name + '.jpg', quality: 92 });
  await page.goto(url);
  await page.waitForFunction(() => window.__FRONTIER__?.ready, null, { timeout: 90000 });
  await page.locator('.fr-enter').click();
  const task = await chooseHome(page);
  await page.waitForTimeout(2800);
  await shot('home');
  const lift = task.locator('b').filter({ hasText: /Lift Livia’s cart/i });
  await lift.waitFor({ timeout: 15000 });
  await shot('approach');
  await keys.press('i');
  await page.waitForTimeout(200);
  assert.ok(await lift.isVisible(), 'Hidden theft shortcut accepted');
  if (branch === 'lift') {
    await keys.down('r');
    try {
      await task
        .locator('b')
        .filter({ hasText: /Hold to lift · [3-6]\d%/ })
        .waitFor({ timeout: 4500 });
    } finally {
      await keys.up('r');
    }
    await page.waitForTimeout(1100);
    assert.ok(await lift.isVisible(), 'Interrupted lift still paid out');
  }
  if (branch === 'leave' || branch === 'theft') await card.getByText('Other choices').click();
  await shot('before');
  const [key, result] = outcomes[branch];
  if (branch === 'lift') await keys.down(key);
  else await keys.press(key);
  const outcome = branch === 'lift' ? task.locator('strong') : card.locator('output');
  try {
    await outcome.filter({ hasText: result }).waitFor({ timeout: 5000 });
  } finally {
    if (branch === 'lift') await keys.up(key);
  }
  await page.waitForTimeout(1250);
  if (branch === 'proof') {
    assert.equal(await card.locator('h3').innerText(), 'Find the payment');
    assert.match(await card.locator('strong').innerText(), /courier/i);
  }
  if (branch === 'theft') assert.doesNotMatch(await card.innerText(), /Ship fish|Invest 8/);
  await shot('outcome');
  console.log(engine, branch, await (branch === 'lift' ? task : card).innerText());
  if (['meal', 'sale', 'bake'].includes(branch)) {
    const offer = branch === 'bake' ? /Sell the catch/ : /Share 6 food/;
    await card.getByText(branch === 'bake' ? /Track baker/ : /Track workers/).click();
    await page.waitForTimeout(500);
    await shot('tracked');
    // Read the same bearing and distance a player sees. No scene or save access.
    const go = async (key, ms) => {
      await keys.down(key);
      await page.waitForTimeout(ms);
      await keys.up(key);
      await page.waitForTimeout(340);
    };
    const walk = async (destination, stage) => {
      await card
        .locator('strong')
        .filter({ hasText: /[↑↖←↙↓↘→↗]/ })
        .waitFor({ timeout: 3000 });
      let last = Infinity,
        blocked = 0;
      for (let i = 0; i < 28; i++) {
        if (await card.getByText(destination).first().isVisible()) break;
        const direction = await card.locator('strong').innerText();
        const match = direction.match(/([↑↖←↙↓↘→↗]) (\d+) m/);
        console.log(direction);
        if (!match) break;
        const distance = Number(match[2]);
        const turn = '↑↖←↙↓↘→↗'.indexOf(match[1]);
        if (turn) {
          await go(turn <= 4 ? 'ArrowLeft' : 'ArrowRight', Math.min(turn, 8 - turn) * 365);
        } else {
          blocked = distance >= last ? blocked + 1 : 0;
          if (blocked >= 2) {
            await go('ArrowLeft', 420);
            await go('ArrowUp', 850);
            blocked = 0;
          } else {
            if (distance > 14) await keys.down('Shift');
            await go(
              'ArrowUp',
              distance > 14 ? 1270 : Math.min(1150, Math.max(350, (distance - 1) * 400)),
            );
            await keys.up('Shift');
          }
          last = distance;
        }
        if (i === 4) await shot(stage + '-road');
      }
      await shot(stage);
      console.log(await card.innerText());
      await card.getByText(destination).first().waitFor({ timeout: 2200 });
    };
    await walk(offer, 'kitchen');
    await keys.press(branch === 'meal' ? 'j' : 'y');
    await page.waitForTimeout(1400);
    await shot('meal');
    console.log(await card.innerText());
    if (branch === 'bake') {
      const check = async () => {
        await card.getByText(/oven is full/i).waitFor({ timeout: 5000 });
        assert.match(await card.innerText(), /Carry grain from Nysa/);
        await keys.press('y');
        await page.waitForTimeout(700);
        assert.equal(await page.locator('.fr-wallet b').innerText(), '19');
        assert.equal(await card.getByText(offer).count(), 0);
      };
      await check();
      await keys.press('g');
      const gear = page.locator('.fr-gear[open]');
      await gear.getByText('More', { exact: true }).click();
      await gear.getByText('Save and quit', { exact: true }).click();
      await page.locator('.fr-continue').click({ timeout: 90000 });
      await page.locator('.fr-return:visible').click({ timeout: 30000 });
      await page.waitForTimeout(1700);
      await shot('reload');
      await check();
      console.log('Resumed with 19 gold, no repeat sale');
      await card.getByText(/Track fish shipments/).click();
      await walk(/Ship fish/, 'return');
      await card.getByText(/Ship fish/).click();
      await card.getByText(/Invest 8 gold/).click();
      await page.waitForTimeout(700);
      console.log(await card.innerText());
      await shot('invest');
      await card.getByText(/Send next catch/).waitFor({ timeout: 3000 });
      await keys.press('j');
      await page.waitForTimeout(1600);
      await shot('dispatch');
      await card.getByText(/Track dock crew delivery/).click({ timeout: 3000 });
      await walk(/Waiting for Livia|Livia’s worker delivered/, 'delivery');
      await card.getByText(/Livia’s worker delivered/).waitFor({ timeout: 40000 });
      await page.waitForTimeout(7700);
      await shot('dinner');
      assert.equal(await page.locator('.fr-wallet b').innerText(), '18');
      console.log('Arrived and paid', await card.innerText());
    } else if (branch === 'sale') {
      assert.match(await card.innerText(), /cook paid|bought your food/i);
      assert.doesNotMatch(await card.innerText(), /vouched|travel cloak|Share 6/);
    } else {
      assert.match(await card.innerText(), /travel cloak/i);
      assert.match(await card.innerText(), /vouched/);
      await page.waitForTimeout(9800);
      await shot('crew');
      await keys.press('g');
      await page.locator('.fr-gear[open]').getByText('Clothes', { exact: true }).click();
      assert.match(await page.locator('.fr-gear[open]').innerText(), /dock crew gave you/i);
      await shot('cloak');
      await keys.press('g');
      await page.locator('.fr-gear[open]').waitFor({ state: 'hidden', timeout: 3000 });
      await card.getByText(/Take mail from Nysa/).click({ timeout: 3000 });
      await card
        .getByText(/Collect the mail/)
        .first()
        .waitFor({ timeout: 3000 });
      await shot('dock-job');
    }
  }
  assert.deepEqual(errors, []);
  await page.close();
  await page.video().saveAs(root + '/market.webm');
  await page.video().delete();
} finally {
  await browser.close();
}
