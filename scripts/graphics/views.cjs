const { chromium } = require('playwright');
const { join } = require('node:path');
const output = process.argv[3];
if (!process.argv[2] || !output) throw Error('Supply graphics URL and empty capture directory');
require('node:fs').mkdirSync(output);
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    p.on('pageerror', (e) => {
      console.error(e.stack);
      process.exitCode = 1;
    });
    p.on('console', (m) => {
      if (m.type() === 'error') {
        console.error(m.text());
        process.exitCode = 1;
      }
    });
    await p.addInitScript(() => {
      const events = (window.__THREE_DEVTOOLS__ = new EventTarget());
      events.addEventListener('observe', (e) => {
        const r = e.detail;
        if (!r.isWebGLRenderer) return;
        window.rendering = r;
        const render = r.render.bind(r);
        r.render = (s, c) => {
          render(s, c);
          if (c.isPerspectiveCamera && !c.isArrayCamera && s.getObjectByName('Traveller')) {
            window.cam = c;
            window.world = s;
            window.traveller = s.getObjectByName('Traveller');
          }
        };
      });
    });

    const url = new URL(process.argv[2]);
    url.searchParams.set('view', 'walk');
    await p.goto(url.href);
    await p.waitForFunction(
      () => window.traveller && document.querySelector('#hint')?.hidden === false,
      null,
      { timeout: 95000 },
    );
    console.log('ready', await p.evaluate(() => performance.now()));
    // Position probes inspect composition only. Use the browser spec for actual traversal.
    const snap = async (name, wait = 1650) => {
      await p.waitForTimeout(wait);
      console.log(
        name,
        await p.evaluate(() => [
          cam.position.toArray().map(Math.round),
          cam.userData.survey,
          traveller.position.toArray(),
          document.querySelector('#survey').hidden,
        ]),
      );
      await p.screenshot({ path: join(output, name + '.png') });
    };

    await snap('start', 250);
    {
      for (const [name, x, z, yaw] of [
        ['town', 42, -44, 1.6],
        ['bank', 64, -44, -1.5],
        ['edge', -76, -101, 0],
        ['forest', -140, -135, 1.7],
        ['quay', 92, -61, -1.57],
        ['boats', -29, 84, -1.57],
        ['orchard', 0, 0, 0],
        ['port', -44, 84, -1.6],
      ]) {
        const { move, axis, clusters } = await import('../../graphics/corridor.js');
        const [a, b] = name === 'orchard' ? [axis(clusters[0]), clusters[0]] : move(x, z);
        await p.evaluate(
          ([x, z, r]) => {
            traveller.position.set(x, 0, z);
            cam.rotation.set(-0.13, r, 0, 'YXZ');
          },
          [a, b, yaw],
        );
        await snap(name, 1100);
      }
    }
    await p.keyboard.press('v');
    await p.waitForTimeout(1200);
    for (const j of [3, 7, 6, 5, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 0]) {
      await p.evaluate(
        (i) =>
          document.querySelectorAll(i >= 10 ? '.live-pin' : '#survey nav button')[i >= 10 ? i - 10 : i].click(),
        j,
      );
      await snap('sky' + j, j === 6 || j === 5 ? 3000 : 2250);
      if (j === 3)
        for (let k = 1; k <= 3; k++) {
          await p.locator('#survey nav button').nth(1).click();
          await snap('height' + k, 800);
        }
    }
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    setTimeout(() => process.exit(), 2500).unref();
    await b.close();
  }
})();
