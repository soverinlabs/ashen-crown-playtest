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
            if (window.walkFrames) {
              const { x, z } = traveller.position;
              walkFrames.set(document.timeline.currentTime, [x, z]);
            }
          }
        };
      });
    });

    const assert = require('node:assert/strict');
    const click = (id) =>
      p
        .locator('#command [data-act=' + id + ']:visible')
        .last()
        .click({ timeout: 15000 });
    const snap = async (id) => {
      await p.waitForTimeout(1300);
      await p.screenshot({ path: join(output, id + '.jpg') });
    };
    await p.goto(process.argv[2], { timeout: 120000 });
    await p.waitForSelector('#load', { state: 'detached', timeout: 120000 });
    await snap('start');
    await click('start');
    await click('toggle');
    await p.waitForFunction(() => window.cam && !cam.userData.survey);
    const id = 'pier',
      name = 'South Docks';
    await snap('before');
    const origin = await p.evaluate(() => traveller.position.toArray());
    await p.keyboard.down('d');
    const pacing = await p.evaluate(async () => {
      window.walkFrames = new Map();
      for (let i = 0; i <= 60; i++) await new Promise(requestAnimationFrame);
      const times = [...walkFrames.keys()];
      const steps = [...walkFrames.values()];
      delete window.walkFrames;
      if (times.length !== 61) throw Error('Missing scene render during walk');
      const gaps = times
        .slice(1)
        .map((t, i) => t - times[i])
        .sort((a, b) => a - b);
      return {
        frozen: steps.slice(1).filter(([x, z], i) => x === steps[i][0] && z === steps[i][1]).length,
        fps: Math.round(60000 / (times[60] - times[0])),
        p95: Math.round(gaps[56]),
        worst: Math.round(gaps[59]),
      };
    });
    await p.keyboard.up('d');
    const end = await p.evaluate(() => traveller.position.toArray());
    console.log('walk', id, end, pacing);
    if (pacing.frozen || pacing.p95 > 34 || pacing.worst > 50)
      throw Error('Uneven movement in ' + name);
    if (Math.hypot(end[0] - origin[0], end[2] - origin[2]) < 0.5)
      throw Error('Blocked walk in ' + name);
    await snap(id + '-walk');

    await click('focus');
    await snap('orders');
    await p
      .locator('#command aside [data-act=two]')
      .dragTo(p.locator('#command aside [data-act=long]'));
    const status = () => p.locator('#command footer div').innerText();
    await snap('refusal');
    console.log(await status());
    assert.match(await status(), /pay the missing wages/i);
    for (const act of ['post', 'crown', 'post', 'admit', 'ok-admit']) await click(act);
    await p.waitForFunction(
      () => document.querySelector('#command footer div').textContent.includes('Paid'),
      null,
      { timeout: 35000 },
    );
    await click('two');
    await click('long');
    await snap('escort');
    console.log(await status());
    assert.match(await status(), /Paid.*Escort via the long route/);
  } finally {
    await b.close();
  }
})();
