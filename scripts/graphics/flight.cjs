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
      if (m.type() === 'error' || m.text().includes('Context Lost')) {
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

    await p.routeWebSocket('**/*', () => {});
    p.on('console', (m) => {
      if (m.type() === 'warning' || m.text().includes('Context'))
        console.log(m.text().slice(0, 260));
    });
    await p.goto(process.argv[2]);
    await p.waitForFunction(
      () => window.traveller && document.querySelector('#hint')?.hidden === false,
      null,
      { timeout: 95000 },
    );
    console.log('ready', await p.evaluate(() => performance.now()));
    const snap = async (name) => p.screenshot({ path: join(output, name + '.jpg'), quality: 92 });
    const nav = p.locator('#survey nav');
    await snap('start');
    await p.keyboard.press('v');
    await nav.getByText('Island').click();
    await p.waitForFunction(() => cam.position.y > 4500);
    await p.waitForTimeout(600);
    await snap('island');
    const { sites } = await import('../../graphics/islandSites.js');
    for (const [i, { name, id, x, z }] of sites.entries()) {
      if (i === 0)
        await p.locator('svg[aria-label=Ardea]').getByText(name, { exact: true }).click();
      else
        await p
          .locator('.live-pin')
          .getByText(name, { exact: true })
          .evaluate((b) => b.click());
      await p.waitForFunction(
        ([x, z]) =>
          Math.abs(cam.position.x - x) < 0.1 &&
          Math.abs(cam.position.z - z) < 25 &&
          cam.position.y < 34 &&
          !document.querySelector('#survey nav button:last-child').hidden,
        [x, z],
        { timeout: 12000 },
      );
      const metrics = await p.evaluate(async () => {
        const positions = () => {
          const visible = new Map();
          world.traverseVisible((o) => {
            if (o.isBone && o.name.endsWith('Head'))
              visible.set(o.id, o.matrixWorld.elements.slice(12, 15));
          });
          return visible;
        };
        const before = positions();
        const times = [];
        for (let i = 0; i < 25; i++) times.push(await new Promise(requestAnimationFrame));
        const moved = [...positions()].filter(
          ([key, v]) =>
            before.has(key) && v.some((n, i) => Math.abs(n - before.get(key)[i]) > 0.003),
        );
        return {
          fps: Math.round(24000 / (times.at(-1) - times[0])),
          people: before.size,
          moving: moved.length,
          cam: cam.position.toArray().map(Math.round),
          calls: rendering.info.render.calls,
        };
      });
      console.log(id, JSON.stringify(metrics));
      if (metrics.moving < 1) throw Error('No moving people in ' + name);
      await snap(id);
      if (i === 0 || i === sites.length - 1) {
        for (let n = 0; n < 3; n++) await nav.getByText('+', { exact: true }).click();
        await p.waitForTimeout(800);
        await snap(id + '-close');
        await nav.getByText('Walk here').click();
        await p.waitForFunction(() => !cam.userData.survey);
        await p.keyboard.down('w');
        await p.waitForTimeout(850);
        await p.keyboard.up('w');
        console.log('walk', id, await p.evaluate(() => traveller.position.toArray()));
        await snap(id + '-walk');
        await p.keyboard.press('v');
      }
    }
  } finally {
    await b.close();
  }
})();
