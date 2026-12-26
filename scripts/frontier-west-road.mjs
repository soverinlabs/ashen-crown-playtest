import { chooseHome } from './frontier-opening.mjs';
import { chromium, webkit } from 'playwright';
import { strict as assert } from 'node:assert';
import { mkdir, readFile } from 'node:fs/promises';
const kit = process.argv.includes('--webkit'),
  tag = kit ? 'webkit' : 'chrome',
  root = 'artifacts/west-road/';
await mkdir(root, { recursive: true });
const exits = JSON.parse(
  await readFile(new URL('../src/frontier/world/exits.json', import.meta.url), 'utf8'),
);
const b = await (kit
  ? webkit.launch({ headless: false })
  : chromium.launch({ headless: false, channel: 'chrome' }));
const p = await b.newPage({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: root, size: { width: 1280, height: 800 } },
  }),
  k = p.keyboard,
  w = (n) => p.waitForTimeout(n);
const errors = [];
p.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(0, 500));
});
p.on('response', (r) => {
  if (r.status() > 399) console.log(r.url(), r.status());
});
p.on('pageerror', (e) => {
  console.log('ERROR', e.message);
  errors.push(e.message);
});
const shot = async (name) => {
  await p.screenshot({ path: root + tag + '-' + name + '.jpg', quality: 91 });
  console.log(
    name,
    await p.evaluate(() => [
      document.querySelector('.fr-watch')?.innerText.slice(0, 130),
      window.__FRONTIER__?.commander?.position?.toArray(),
      window.__FRONTIER__?.commander?.heading,
      window.__FRONTIER__.info().backend,
    ]),
  );
};
try {
  await p.goto(process.env.ASHEN_URL || 'http://localhost:5199/frontier.html');
  await p.waitForFunction(() => window.__FRONTIER__?.ready, null, { timeout: 90000 });
  await p.locator('.fr-enter').click();
  await chooseHome(p);
  await w(2300);
  await shot('start');
  const grades = await p.evaluate((paths) => {
    const g = window.__FRONTIER__.solids;
    const round = Math.round;
    return paths.map((path) => {
      let grade = 0,
        point,
        blocks = [],
        previous;
      for (let i = 1; i < path.length; i++) {
        const [x, z] = path[i - 1],
          [u, v] = path[i],
          length = Math.hypot(x - u, z - v),
          steps = Math.ceil(length * 2);
        let y = g.floor(x, z);
        for (let j = 1; j <= steps; j++) {
          const a = x + ((u - x) * j) / steps,
            b = z + ((v - z) * j) / steps,
            h = g.floor(a, b),
            s = (Math.abs(h - y) * steps) / length;
          if (s > grade) {
            grade = s;
            point = [round(a), round(b), round(h)];
          }
          const hit = g.nearest(a, b, 0.75, 0);
          if (hit && hit !== previous) blocks.push([round(a), round(b), hit.kind]);
          previous = hit;
          y = h;
        }
      }
      return [grade.toFixed(3), point, blocks.slice(0, 10)];
    });
  }, exits);
  for (const [grade, point, blocks] of grades) {
    assert.deepEqual(blocks, []);
    assert.ok(+grade <= 0.12, 'Steep exit near ' + point);
  }
  const read = () =>
    p.evaluate(() => {
      const c = window.__FRONTIER__.commander;
      return [c.position.x, c.position.z, c.heading, c.speed];
    });
  let held = '',
    started = false;
  const arrow = async (key) => {
    if (held !== key) {
      if (held) await k.up(held);
      if (key) await k.down(key);
      held = key;
    }
  };
  const travel = async (route) => {
    for (const [x, z] of route) {
      let start = Date.now(),
        last = start;
      while (true) {
        const [u, v, h, s] = await read(),
          d = Math.hypot(u - x, v - z),
          a = Math.atan2(x - u, z - v),
          delta = Math.atan2(Math.sin(a - h), Math.cos(a - h));
        if (d < 1.2) break;
        if (Date.now() - start > 45000) {
          throw Error('blocked ' + [x, z] + ' at ' + [u, v, h, s]);
        }
        if (Date.now() - last > 2500) {
          console.log('walk', u, v, h, s, d);
          last = Date.now();
        }
        await arrow(delta > 0.115 ? 'ArrowLeft' : delta < -0.115 ? 'ArrowRight' : '');
        if (!started) {
          await k.down('ArrowUp');
          started = true;
        }
        await w(53);
      }
      console.log('reached', x, z, await read());
    }
    await arrow('');
    await k.up('ArrowUp');
    started = false;
    await w(500);
  };
  await travel(exits[0].slice(1, 3));
  await shot('turn');
  await k.down('Shift');
  await travel([exits[0][3], [-320, 92]]);
  await shot('crossed');
  await travel([exits[0][3], exits[0][2]]);
  await k.up('Shift');
  await travel([
    [-271, 3],
    [-260, 2],
  ]);
  await shot('return');
  assert.deepEqual(errors, []);
} catch (e) {
  await shot('problem');
  throw e;
} finally {
  await p.close();
  await p.video().saveAs(root + tag + '.webm');
  await p.video().delete();
  await b.close();
}
