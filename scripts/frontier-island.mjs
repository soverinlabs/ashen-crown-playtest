// Run once per browser. Keep recording separate from timing to avoid capture overhead.
import { chooseHome, reachStreet } from './frontier-opening.mjs';
import { chromium, webkit } from 'playwright';
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';

const kit = process.argv.includes('--webkit');
const browser = kit
  ? await webkit.launch({ headless: false })
  : await chromium.launch({
      channel: 'chrome',
      headless: false,
      args: ['--disable-gpu-shader-disk-cache'],
    });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const wait = (n) => page.waitForTimeout(n);
  await page.goto(process.env.ASHEN_URL || 'http://localhost:5199/frontier.html');
  await page.waitForFunction(() => window.__FRONTIER__?.ready, null, { timeout: 90000 });
  await page.evaluate(() => {
    window.framesMs = [];
    let last = performance.now();
    function frame() {
      const now = performance.now();
      window.framesMs.push(now - last);
      last = now;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  const samples = {};
  async function report(name) {
    const times = await page.evaluate(() => window.framesMs.splice(0));
    assert(times.length > 0, name);
    samples[name] = times;
    const sorted = [...times].sort((a, b) => a - b);
    const at = (q) => Number(sorted[Math.floor((sorted.length - 1) * q)].toFixed(1));
    console.log(name, {
      median: at(0.5),
      p95: at(0.95),
      worst: at(1),
      over33ms: times.filter((t) => t > 1000 / 30).length,
    });
  }
  await page.locator('.fr-enter').click();
  await report('title');
  for (const [i, ms] of [2500, 7100, 4800, 4800].entries()) {
    await wait(ms);
    await report('intro' + i);
  }
  await reachStreet(page);
  await report('intro-rest');
  await chooseHome(page);
  await wait(2200);
  await report('home');
  for (const pass of ['first', 'repeat']) {
    await page.mouse.move(720, 450);
    for (const [name, delta, delay] of [
      ['island', 160, 165],
      ['town', -160, 140],
    ]) {
      if (delta < 0) await page.mouse.move(1032, 475);
      for (let i = 0; i < 19; i++) {
        await page.mouse.wheel(0, delta);
        await wait(delay);
      }
      await wait(1300);
      await report(pass + '-' + name);
    }
    await page.keyboard.press('c');
    await wait(1000);
    await report(pass + '-return');
  }
  await mkdir('artifacts/island', { recursive: true });
  await writeFile(
    'artifacts/island/' + (kit ? 'webkit' : 'chrome') + '.json',
    JSON.stringify(samples),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
