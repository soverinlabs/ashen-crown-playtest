const { chromium } = require('playwright');
const assert = require('assert/strict');
if (!process.argv[2] || !process.argv[3])
  throw Error('Supply graphics URL and empty capture directory');
require('node:fs').mkdirSync(process.argv[3], { recursive: true });
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (/shader error|VALIDATE_STATUS|context lost/i.test(m.text())) errors.push(m.text());
    });
    const url = new URL(process.argv[2]);
    url.searchParams.set('view', 'map');
    url.searchParams.set('place', 'sabratha');
    url.searchParams.set('as', 'Darian');
    await p.goto(url.href);
    await p.locator('#load').waitFor({ state: 'detached', timeout: 135000 });
    const click = (name) =>
      p.locator('#survey nav').getByRole('button', { name, exact: true }).click();
    const snap = async (name, wait = 1150) => {
      await p.waitForTimeout(wait);
      assert.deepEqual(errors, []);
      await p.screenshot({ path: process.argv[3] + '/' + name + '.jpg', quality: 95 });
      console.log(name, await p.locator('#survey small').textContent(), errors);
    };
    const zoom = async (d) => {
      await p.mouse.move(640, 400);
      await p.mouse.wheel(0, d);
    };
    await snap('01-start');
    await zoom(-320);
    await snap('02-walk', 1750);
    assert(await p.locator('#district-controls').isVisible());
    await zoom(300);
    await snap('03-back', 1700);
    await click('Harbour accounts');
    await zoom(-320);
    await snap('04-orders');
    assert(await p.locator('#survey nav').isVisible());
    await p.getByRole('button', { name: 'Close', exact: true }).first().click();
    await click('Freight pier');
    await snap('05-pier', 2450);
    const timing = async (place) =>
      console.log(
        place + ' frame intervals ms',
        await p.evaluate(
          () =>
            new Promise((resolve) => {
              const a = [];
              let start, last;
              function sample(t) {
                start ??= t;
                if (last) a.push(t - last);
                last = t;
                if (t - start < 3100) return requestAnimationFrame(sample);
                a.sort((x, y) => x - y);
                resolve([
                  a.length,
                  ...[0.5, 0.95, 1].map((q) => a[Math.floor((a.length - 1) * q)]),
                ]);
              }
              requestAnimationFrame(sample);
            }),
        ),
      );
    await timing('pier');
    await snap('06-pier');
    await zoom(175);
    await snap('07-pier');
    for (const place of ['South Docks', 'Aulon', 'Sabratha']) {
      await click(place);
      await p.waitForTimeout(1400);
      for (let i = 0; i < 6; i++) {
        await snap(place.replace(' ', '') + i);
        if (i < 5) await zoom(175);
      }
    }
    await click('Island');
    await snap('island', 2450);
    await timing('island');
    assert.equal(await p.locator('#survey image').count(), 0);
    await snap('island2');
    const { westSites, westernNames } = await import('../../graphics/westGeo.js');
    for (const [i, [name]] of westSites.entries()) {
      await p
        .locator('.live-pin')
        .evaluateAll((pins, name) => pins.find((el) => el.textContent === name).click(), name);
      await snap('west-' + westernNames[i], 2700);
      await zoom(170);
      await snap('country-' + westernNames[i], 1400);
    }
    const { sites } = await import('../../graphics/islandSites.js');
    assert.equal(westSites.length + sites.length + 2, 27);
    for (const site of sites) {
      await p
        .locator('.live-pin')
        .evaluateAll((pins, name) => pins.find((el) => el.textContent === name).click(), site.name);
      await snap('market-' + site.id, 2800);
      if (
        [
          'orestis',
          'epidaurus',
          'grain-market',
          'hill-church',
          'parish-farms',
          'sheep-market',
          'north-pass',
          'shipyards',
          'cloth-market',
        ].includes(site.id)
      ) {
        // Each wheel event is capped. Four steps frame the roads beyond the court.
        for (let step = 0; step < 4; step++) await zoom(175);
        await snap('fields-' + site.id, 1650);
      }
    }
    for (const place of ['South Docks', 'Aulon']) {
      await click(place);
      await p.waitForTimeout(2400);
      await p.keyboard.down('a');
      await p.waitForTimeout(place === 'Aulon' ? 2600 : 2000);
      await p.keyboard.up('a');
      await snap(place + ' lanes');
      await zoom(-215);
      await snap(place + ' yards');
    }
    await click('Island');
    await p.waitForTimeout(2600);
    await p.evaluate(() => {
      const stream = [...document.querySelectorAll('canvas')]
        .sort((a, b) => b.clientWidth - a.clientWidth)[0]
        .captureStream(30);
      window.clip = [];
      window.rec = new MediaRecorder(stream, {
        mimeType: 'video/webm;codecs=vp8',
        videoBitsPerSecond: 7000000,
      });
      rec.ondataavailable = (e) => clip.push(e.data);
      rec.start();
    });
    await p.waitForTimeout(1200);
    for (const name of ['Aulon', 'South Docks', 'Freight pier', 'Return to traveller']) {
      await click(name);
      await p.waitForTimeout(3200);
    }
    await p.waitForTimeout(1800);
    await p.keyboard.down('w');
    await p.waitForTimeout(2300);
    await p.keyboard.up('w');
    await zoom(320);
    await p.waitForTimeout(1900);
    const movie = await p.evaluate(async () => {
      await new Promise((r) => {
        rec.onstop = r;
        rec.stop();
      });
      const reader = new FileReader();
      return await new Promise((r) => {
        reader.onload = () => r(reader.result.split(',')[1]);
        reader.readAsDataURL(new Blob(clip));
      });
    });
    require('fs').writeFileSync(process.argv[3] + '/flight.webm', Buffer.from(movie, 'base64'));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})();
