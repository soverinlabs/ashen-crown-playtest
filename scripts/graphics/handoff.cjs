const { chromium } = require('playwright');
const fs = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
  const url = new URL(process.argv[2] || 'http://127.0.0.1:5972/graphics/');
  url.searchParams.set('view', 'walk');
  url.searchParams.set('place', 'sabratha');
  url.searchParams.set('as', 'Darian');
  url.searchParams.delete('economy');
  url.searchParams.delete('berth');
  const out = process.argv[3] || 'handoff';
  fs.mkdirSync(out, { recursive: true });
  const { islandMarkets, islandCounters } = await import('../../graphics/islandLife.js');
  const { height } = await import('../../graphics/islandGround.js');
  const town = islandMarkets.find((t) => t.id === 'sabratha');
  const customer = town.queue.find((q) => q.localWork);
  const [[job, item, reason, reply]] = customer.localWork;
  assert.equal(item, 'a jug');
  const [, wx, wz] = islandCounters([{ site: town, x: town.x, z: town.z }], []).workstations.find(
    (t) => t[4] === job,
  );
  const b = await chromium.launch({ channel: 'chrome' });
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  const shot = async (name) => p.screenshot({ path: out + '/' + name + '.jpg', quality: 96 });
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('Context Lost'))
      errors.push(m.text().slice(0, 1200));
  });
  try {
    await p.addInitScript(() => {
      const events = (window.__THREE_DEVTOOLS__ = new EventTarget());
      events.addEventListener('observe', (e) => {
        const r = e.detail;
        if (!r.isWebGLRenderer) return;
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
    await p.goto(url.href, { timeout: 95000 });
    await p.waitForFunction(
      () => window.traveller && document.querySelector('#hint')?.hidden === false,
      null,
      { timeout: 95000 },
    );
    console.log('ready', p.url(), await p.evaluate(() => performance.now()));
    const action = p.locator('#action'),
      status = p.locator('#reply'),
      dialog = p.locator('dialog.fr-counter[open]');
    async function stage(x, z, side, prompt) {
      const px = x - side * 1.43;
      await p.evaluate(
        ([x, y, z, a]) => {
          traveller.position.set(x, y, z);
          cam.rotation.set(-0.21, -a, 0, 'YXZ');
          traveller.rotation.y = Math.PI - a;
        },
        [px, height(px, z), z, (side * Math.PI) / 2],
      );
      await p.waitForTimeout(350);
      await action.filter({ hasText: prompt }).waitFor({ state: 'visible', timeout: 38000 });
      console.log('target', await action.innerText(), px, z);
      return [px, z];
    }
    async function transfer(id, choice, receipt, pos) {
      await p.keyboard.press('e');
      await dialog.waitFor({ state: 'visible' });
      const offer = dialog.getByRole('button', { name: choice });
      await offer.waitFor();
      const details = await dialog.textContent();
      assert(details.includes(reason), details);
      assert(details.includes('5 gold'), details);
      if (id === 'give') assert(details.includes('Delivery · a jug'), details);
      await shot(id + '-1-offer');
      await offer.click();
      await p.locator('#handoff-item').waitFor();
      await shot(id + '-2-ring');
      await p.keyboard.down('e');
      try {
        await p.locator('#handoff').waitFor({ state: 'detached', timeout: 6000 });
      } finally {
        await p.keyboard.up('e');
      }
      await p.waitForFunction(() => world.getObjectByName('Held a jug')?.visible === true, null, {
        timeout: 8000,
      });
      await p.waitForTimeout(780);
      const sample = await p.evaluate(([x, z]) => {
        const obj = world.getObjectByName('Held a jug');
        const player = traveller.position;
        return {
          visible: obj?.visible,
          position: obj?.position.toArray(),
          player: player.toArray(),
          drift: Math.hypot(player.x - x, player.z - z),
          distance: obj ? Math.hypot(obj.position.x - player.x, obj.position.z - player.z) : null,
        };
      }, pos);
      console.log(id, sample);
      await shot(id + '-3-hands');
      await status.filter({ hasText: receipt }).waitFor();
      const text = await status.innerText();
      console.log(text);
      assert(text.includes(id === 'give' ? reply : reason), text);
      await shot(id + '-4-receipt');
      assert(
        sample.visible && sample.distance < 1.1 && sample.drift < 1.12,
        'Jug outside reach or player drawn away during ' + id,
      );
      await status.waitFor({ state: 'hidden', timeout: 16000 });
      await p.waitForTimeout(450);
    }
    const from = await stage(customer.x, customer.z, customer.side, 'Help with a delivery');
    await transfer('take', /^Take a jug/, 'Delivery · a jug', from);
    const dest = await stage(wx, wz, -1, 'Deliver a jug');
    await transfer('give', /^Deliver a jug/, 'Delivered · 6 gold', dest);
    assert.deepEqual(errors, []);
    console.log('PASS: two keyboard handoffs, delivered once, 5 → 6 gold');
  } catch (e) {
    console.error(e, errors);
    console.error(
      await p
        .evaluate(() => ({
          at: window.traveller?.position.toArray(),
          ui: document.body.innerText.slice(-1200),
        }))
        .catch(() => null),
    );
    await shot('failure').catch(() => {});
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
