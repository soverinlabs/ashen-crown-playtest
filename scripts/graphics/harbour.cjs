const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    const fail = (message) => {
      console.error(message);
      process.exitCode = 1;
    };
    p.on('pageerror', (e) => fail(e.stack));
    p.on('console', (m) => {
      if (m.type() === 'error' || m.text().includes('Context Lost')) fail(m.text());
    });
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
            window.traveller = s.getObjectByName('Traveller');
          }
        };
      });
    });

    const url = new URL(process.argv[2]);
    url.searchParams.set('view', 'walk');
    url.searchParams.set('place', 'sabratha');
    url.searchParams.set('as', 'Darian');
    await p.goto(url.href);
    await p.waitForFunction(
      () => window.traveller && document.querySelector('#hint')?.hidden === false,
      null,
      { timeout: 95000 },
    );
    console.log('ready', await p.evaluate(() => performance.now()));

    const out = process.argv[3];
    require('fs').mkdirSync(out, { recursive: true });
    const shot = async (id) => p.screenshot({ path: out + '/' + id + '.jpg', quality: 94 });
    for (const [i, state, next] of [
      [0, 'prosperous', 'Pay guards first'],
      [1, 'crisis', 'Accept Elena'],
      [2, 'recovery', 'Settle the remaining'],
      [3, 'prosperous', 'Give Elena'],
    ]) {
      await p.waitForFunction(
        () => window.traveller && !document.querySelector('#hint').hidden,
        null,
        { timeout: 95000 },
      );
      await p.waitForTimeout(1050);
      const id = i + '-' + state;
      console.log(id, p.url());
      if ((new URL(p.url()).searchParams.get('economy') || 'prosperous') !== state)
        throw Error('Wrong state');
      await shot(id + '-city');
      await p.getByText('Harbour accounts', { exact: true }).click({ timeout: 4000 });
      await shot(id + '-accounts');
      await p.getByText('Sabratha freight pier', { exact: true }).click();
      await p.waitForTimeout(420);
      await shot(id + '-directions');
      await p.evaluate(() => {
        traveller.position.set(2216, 1.34, -591);
        cam.rotation.set(-0.18, 0, 0, 'YXZ');
      });
      await p.waitForTimeout(1350);
      await shot(id + '-ship');
      await p.evaluate(() => {
        traveller.position.set(2216, 1.34, -553);
        cam.rotation.set(-0.18, 0, 0, 'YXZ');
      });
      await p.waitForTimeout(1200);
      await shot(id + '-work');
      await p.evaluate(() => {
        traveller.position.set(2334, 0, -300);
        cam.rotation.set(-0.16, -1.57, 0, 'YXZ');
      });
      await p.waitForTimeout(900);
      await shot(id + '-shops');
      if (i === 3)
        await p.evaluate(() => {
          traveller.position.set(2216, 1.34, -591);
          cam.rotation.set(-0.18, 0, 0, 'YXZ');
        });
      await p.waitForTimeout(700);
      await p.getByText('Harbour accounts', { exact: true }).click();
      await Promise.all([
        p.waitForEvent('framenavigated'),
        p.getByText(next, { exact: false }).click({ timeout: 4000 }),
      ]);
    }
    await p.waitForFunction(
      () => window.traveller && !document.querySelector('#hint').hidden,
      null,
      { timeout: 95000 },
    );
    if (
      !p.url().includes('economy=recovery') ||
      !p.url().includes('berth=1') ||
      !(await p.evaluate(
        () => Math.hypot(traveller.position.x - 2216, traveller.position.z + 554) < 3,
      ))
    )
      throw Error('Wrong recovery berth');
    await shot('4-recovery-berth');
  } finally {
    await b.close();
  }
})();
