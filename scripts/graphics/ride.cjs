const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('node:fs');
const [, , url, out, ...names] = process.argv;
fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    for (const name of names) {
      const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
      const errors = [];
      p.on('pageerror', (e) => {
        errors.push(e.message);
        console.log(e);
      });
      p.on('console', (m) => {
        if (/shader error|VALIDATE_STATUS|context lost/i.test(m.text())) errors.push(m.text());
        if (m.type() === 'error') console.log(m.text().slice(0, 300));
      });
      const u = new URL(url);
      u.searchParams.set('as', name);

      await p.goto(u.href);
      await p.locator('#load').waitFor({ state: 'detached', timeout: 90000 });
      const snap = async (label, wait = 0) => {
        await p.waitForTimeout(wait);
        assert.deepEqual(errors, []);
        await p.screenshot({ path: out + '/' + name + '-' + label + '.jpg', quality: 92 });
      };
      const key = (k) => p.keyboard.press(k);
      const horse = p.locator('#ride');
      await p.waitForTimeout(1300);
      await p.mouse.move(640, 400);
      await p.mouse.wheel(0, -320);
      await horse.waitFor({ state: 'visible', timeout: 5000 });
      await snap('start', 1500);
      await key('h');
      await snap('call', 800);
      console.log(name, await horse.textContent());
      await p.waitForFunction(
        () => document.querySelector('#district-controls').textContent.includes('Dismount ·'),
        null,
        { timeout: 7000 },
      );
      await snap('saddle', 350);
      await p.mouse.move(850, 420);
      await p.mouse.down();
      await p.mouse.move(457, 420, { steps: 12 });
      await p.mouse.up();
      await snap('side', 500);
      await p.mouse.down();
      await p.mouse.move(850, 420, { steps: 12 });
      await p.mouse.up();
      await p.evaluate(() => {
        window.ticks = [];
        let last;
        requestAnimationFrame(function f(t) {
          if (last) window.ticks.push(t - last);
          last = t;
          if (ticks.length < 240) requestAnimationFrame(f);
        });
      });
      await p.keyboard.down('w');
      await snap('trot', 700);
      await p.keyboard.down('Shift');
      await snap('gallop', 850);
      await p.keyboard.up('Shift');
      await p.keyboard.up('w');
      console.log(
        'frame ms',
        await p.evaluate(() => {
          const a = ticks.slice().sort((x, y) => x - y);
          return [
            a.length,
            a[Math.floor(a.length * 0.5)],
            a[Math.floor(a.length * 0.95)],
            a.at(-1),
          ];
        }),
      );
      await p.mouse.move(640, 400);
      await p.mouse.wheel(0, 340);
      await snap('overhead', 1600);
      assert(await p.locator('#survey nav').isVisible());
      await p.mouse.wheel(0, -350);
      await snap('return', 1800);
      assert.match(await horse.innerText(), /Dismount/);
      await p.keyboard.down('s');
      await snap('back', 750);
      await p.keyboard.up('s');
      await horse.click({ timeout: 3000 });
      await snap('down', 1200);
      console.log(await horse.textContent());
      assert.match(await horse.textContent(), /Remount/);
      await horse.click();
      await snap('again', 1400);
      assert.match(await horse.textContent(), /Dismount/);
      await p.close();
    }
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
