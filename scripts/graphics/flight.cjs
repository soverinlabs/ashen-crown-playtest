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

    await p.routeWebSocket('**/*', () => {});
    p.on('console', (m) => {
      if (m.type() === 'warning' || m.text().includes('Context'))
        console.log(m.text().slice(0, 260));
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
    const snap = async (name) => p.screenshot({ path: join(output, name + '.jpg'), quality: 92 });
    const nav = p.locator('#survey nav');
    await p.evaluate(() => {
      const street = new Set(),
        fleet = new Set();
      for (const mesh of world.children) {
        if (mesh.name !== 'Ardea survey') continue;
        const g = mesh.geometry;
        const b = g.boundingBox;
        if (b && (b.max.x < 40 || b.min.x > 96 || b.max.z < -48 || b.min.z > 8)) continue;
        const v = g.attributes.position;
        for (let i = 0; i < v.count; i++) {
          const x = v.getX(i),
            z = v.getZ(i),
            y = v.getY(i);
          if ((x === 40 || x === 48) && (z === -40 || z === -48)) {
            if (y > -0.1) throw Error('Survey intersects Aulon paving');
            street.add(x + ',' + z);
          }
          if (x >= 56 && x <= 96 && z >= -16 && z <= 8) {
            if (y > -2.8) throw Error('Shallow ground in Aulon anchorage');
            fleet.add(x + ',' + z);
          }
        }
      }
      if (street.size !== 4 || fleet.size !== 24) throw Error('Missing terrain samples');
    });
    await snap('start');
    await p.keyboard.press('v');
    const { sites, eastRoad } = await import('../../graphics/islandSites.js');
    async function district(id) {
      // Compare the same town at pedestrian, rooftop and district scale.
      const farther = nav.getByText('−', { exact: true });
      for (let step = 1; step <= 5; step++) {
        await farther.click();
        await p.waitForTimeout(680);
        if (step !== 2 && step !== 5) continue;
        const stats = await p.evaluate(() => {
          const residents = world.getObjectByName('Distant residents');
          return {
            height: Math.round(cam.position.y),
            parts: residents.visible ? residents.count : 0,
          };
        });
        console.log(id, step, stats);
        if (step === 2 && !stats.parts) throw Error('Lost rooftop residents in ' + id);
        await snap(id + (step === 2 ? '-rooftop' : '-district'));
      }
    }
    await nav.getByText('Aulon', { exact: true }).click();
    await p.waitForTimeout(2000);
    for (let i = 0; i < 2; i++) {
      await nav.getByText('+', { exact: true }).click();
      await p.waitForTimeout(680);
    }
    await snap('aulon-market');
    await district('aulon');
    await nav.getByText('East', { exact: true }).click();
    await p.waitForFunction(
      (x) => Math.abs(cam.position.x - x) < 1 && cam.position.y > 1100,
      (42 + eastRoad.at(-1).x) / 2,
    );
    await p.waitForTimeout(800);
    await snap('east');
    await p
      .locator('.live-pin')
      .getByText(eastRoad[0].name, { exact: true })
      .click({ timeout: 4000 });
    await p.waitForFunction(
      (x) => Math.abs(cam.position.x - x) < 1 && cam.position.y < 34,
      eastRoad[0].x,
    );
    await nav.getByText('Island').click();
    await p.waitForFunction(() => cam.position.y > 4500);
    await p.waitForTimeout(600);
    await snap('island');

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
      if (
        id === 'sabratha' ||
        i === 0 ||
        i === sites.length - 1 ||
        eastRoad.some((s) => s.id === id)
      ) {
        if (id === 'sabratha') {
          await district(id);
          await p
            .locator('.live-pin')
            .getByText(name, { exact: true })
            .evaluate((b) => b.click());
          await p.waitForFunction(() => cam.position.y < 34);
          await p.waitForTimeout(480);
        }
        const closer = nav.getByText('+', { exact: true });
        for (let n = 0; n < 4 && (await closer.isEnabled()); n++) await closer.click();
        if (await closer.isEnabled()) throw Error('No tactical zoom limit');
        await p.mouse.wheel(0, -1000);
        await p.waitForTimeout(800);
        const overhead = await p.evaluate(
          () =>
            cam.userData.survey &&
            Math.abs(cam.position.y - 19.25) < 0.2 &&
            cam.rotation.x < -1 &&
            !world.getObjectByName('Hay meadow, grain and wildflowers').visible,
        );
        if (!overhead) throw Error('Survey lost tactical height or drew close grass');
        await snap(id + '-close');
        await nav.getByText('Walk here').click();
        await p.waitForFunction(() => !cam.userData.survey);
        const origin = await p.evaluate(() => traveller.position.toArray());
        await p.keyboard.down('w');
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
            frozen: steps.slice(1).filter(([x, z], i) => x === steps[i][0] && z === steps[i][1])
              .length,
            fps: Math.round(60000 / (times[60] - times[0])),
            p95: Math.round(gaps[56]),
            worst: Math.round(gaps[59]),
          };
        });
        await p.keyboard.up('w');
        const end = await p.evaluate(() => traveller.position.toArray());
        console.log('walk', id, end, pacing);
        if (pacing.frozen || pacing.p95 > 34 || pacing.worst > 50)
          throw Error('Uneven movement in ' + name);
        if (Math.hypot(end[0] - origin[0], end[2] - origin[2]) < 0.5)
          throw Error('Blocked walk in ' + name);
        await snap(id + '-walk');
        await p.keyboard.press('v');
      }
    }
  } finally {
    await b.close();
  }
})();
