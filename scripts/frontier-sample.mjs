import { chooseHome } from './frontier-opening.mjs';
import { chromium, webkit } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
// Run against the local Vite server. Teleporting uses development-only state.
// Record for visual review. Omit --record when collecting frame times.
const seed = Number(process.env.ASHEN_SEED || 233079);
assert(Number.isInteger(seed));
const record = process.argv.includes('--record');
const kit = process.argv.includes('--webkit');
const scenery = process.argv.includes('--scenery');
const d =
  (process.env.ASHEN_OUTPUT || 'artifacts/island') +
  '/' +
  (scenery ? 'scenery-' : '') +
  (kit ? 'webkit-' : '') +
  seed +
  (record ? '-film/' : '-timing/');
fs.mkdirSync(d, { recursive: true });
const tag = 'atlas',
  survey = JSON.parse(fs.readFileSync('docs/island-routes.json'));
let s = seed;
const rand = () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 4294967296;
const centers = survey.centers,
  all = centers.concat(survey.hamlets),
  caps = [2, 4, 9, 12, 16, 21];
const sites = [6, 61, ...caps].map((i) => [i, ...all[i]]);
for (let q = 0; q < 4; q++)
  for (let urban of [true, false]) {
    const choices = all
      .map(([u, v], i) => [i, u, v])
      .filter(
        ([i, u, v]) =>
          (u > 546) + 2 * (v > 363) === q &&
          i < centers.length === urban &&
          ![6, 61, ...caps].includes(i),
      );
    sites.push(choices[Math.floor(rand() * choices.length)]);
  }
for (let i = 0; i < 4; i++) {
  const r = survey.roads[Math.floor(rand() * survey.roads.length)];
  sites.push(['road' + i, ...r[Math.floor(r.length * (0.2 + 0.6 * rand()))]]);
}
console.log(seed, sites);
const b = kit
  ? await webkit.launch({ headless: false })
  : await chromium.launch({ channel: 'chrome', headless: false, args: ['--mute-audio'] });
try {
  const p = await b.newPage({
    viewport: { width: 1600, height: 900 },
    recordVideo: record ? { dir: d, size: { width: 1280, height: 720 } } : undefined,
  });
  const w = (t) => p.waitForTimeout(t),
    k = p.keyboard,
    errors = [];
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.log('ERROR', e.message);
  });
  await p.goto(process.env.ASHEN_URL || 'http://localhost:5199/frontier.html');
  await p.waitForFunction(() => window.__FRONTIER__?.ready, null, { timeout: 90000 });
  await p.locator('.fr-enter').click();
  await chooseHome(p);
  await w(1400);
  for (const [key, n] of [
    ['ArrowUp', 2410],
    ['ArrowDown', 6130],
  ]) {
    await k.down(key);
    await w(n);
    await k.up(key);
    await w(360);
    await k.press('r');
    await w(2200);
  }
  assert.equal(
    await p.evaluate(() => __FRONTIER__.sim.year.household.day.stage),
    'safe',
    'Opening route failed before sampling',
  );
  const unit = await p.evaluate(async () => (await import('/src/frontier/world/scale.ts')).unit);
  const trace = () =>
    p.evaluate(() => {
      window.framesQA = [];
      let last = 0;
      function tick(t) {
        framesQA.push(t - last);
        last = t;
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  await trace();
  // Sample unmarked terrain too. Choose dry land in each quadrant before loading local solids.
  for (let q = 0; q < 4; q++) {
    const points = Array.from({ length: 250 }, () => [
      546 + (q & 1 ? 1 : -1) * (100 + rand() * 400),
      363 + (q & 2 ? 1 : -1) * (50 + rand() * 210),
    ]);
    const land = await p.evaluate(
      ({ points, unit }) => {
        const field = __FRONTIER__.solids.terrain.island;
        return points.find(([u, v]) => {
          const x = (u - 546) / unit,
            z = (v - 363) / unit;
          return field.sample(x, z) > 1 && field.street(x, z) > 15;
        });
      },
      { points, unit },
    );
    assert(land);
    sites.push(['wild' + q, ...land]);
  }
  const rows = [];
  for (const [id, u, v] of scenery ? sites.slice(2) : sites) {
    const x = (u - 546) / unit,
      z = (v - 363) / unit;
    const drop = async (x, z) =>
      p.evaluate(
        ([x, z]) => {
          const f = __FRONTIER__,
            t = f.solids.terrain;
          f.commander.position.set(x, t.heightAt(x, z), z);
          return t.island.local;
        },
        [x, z],
      );
    if (await drop(x, z)) throw Error('island missing');
    await w(850);
    let row = await p.evaluate(
      ({ id, x, z }) => {
        const f = __FRONTIER__,
          g = f.solids,
          t = g.terrain,
          is = t.island;
        let start;
        for (let r = 0; r <= 25 && !start; r++)
          for (let a = 0; a < 6.28; a += 0.4) {
            const u = x + r * Math.sin(a),
              v = z + r * Math.cos(a),
              y = t.heightAt(u, v);
            if (y > 0.45 && g.free(u, v, 0.55, y)) {
              start = [u, y, v];
              break;
            }
          }
        if (start) f.commander.position.set(...start);
        return {
          id,
          x,
          z,
          start,
          work: is.workshops.filter((a) => Math.floor(a.id / 8) === id),
          npcs: g.civilians.filter((c) => Math.hypot(c.x - x, c.z - z) < 30).length,
        };
      },
      { id, x, z },
    );
    await w(550);
    const shot = (n) => p.screenshot({ path: d + tag + '-' + id + n + '.jpg', quality: 90 });
    await shot('a');
    if (id === 61) assert.match(await p.locator('.fr-watch').innerText(), /Salt house/i);
    await p.evaluate(() => (framesQA.length = 0));
    await k.down('ArrowUp');
    await w(scenery ? 1200 : 730);
    await k.down('ArrowRight');
    await w(440);
    await k.up('ArrowRight');
    await w(scenery ? 920 : 560);
    await k.up('ArrowUp');
    Object.assign(
      row,
      await p.evaluate(() => ({
        end: __FRONTIER__.commander.position.toArray(),
        stats: __FRONTIER__.info(),
        frames: framesQA.slice(1),
      })),
    );
    await p.evaluate(() => (framesQA.length = 0));
    await p.mouse.wheel(0, 470);
    await w(530);
    row.zoom = await p.evaluate(() => framesQA.slice(1));
    await shot('b');
    await p.mouse.wheel(0, -470);
    await w(460);
    if (!scenery && row.work.length) {
      const { x, z } = row.work.find((a) => a.id === 54) || row.work[0];
      if (id === 61) {
        for (let i = 0; i < 35; i++) {
          const hint = (await p.locator('.fr-watch strong').innerText()).trim();
          console.log('walking', hint);
          const arrow = hint[0];
          if (!'↑↗↘→↓↙←↖'.includes(arrow)) break;
          const key =
            arrow === '↑' ? 'ArrowUp' : '↖←↙'.includes(arrow) ? 'ArrowLeft' : 'ArrowRight';
          await k.down(key);
          await w(key === 'ArrowUp' ? 780 : 300);
          await k.up(key);
          await w(260);
        }
      } else await drop(x, z);
      await w(740);
      await shot('w');
      row.prompt = await p.evaluate(() => document.body.innerText.slice(-210));
      if (id === 61) {
        assert.match(row.prompt, /Sell 4 food/);
        await k.press('r');
        await w(900);
        await k.press('r');
        await w(300);
        await shot('sale');
        row.sales = await p.evaluate(() => __FRONTIER__.sim.year.household.workshops);
        assert.deepEqual(row.sales, [54, 495]);
        assert.equal(await p.evaluate(() => __FRONTIER__.sim.year.realms.player.gold), 5);
      }
      if (id === 6) {
        await p.getByRole('button', { name: /Buy 4 food/ }).click({ timeout: 3000 });
        await w(1300);
        await k.press('r');
        await w(500);
        await shot('sale');
        row.sales = await p.evaluate(() => __FRONTIER__.sim.year.household.workshops);
        console.log('receipts', row.sales);
        assert.deepEqual(row.sales, [54]);
      }
      if (id === 6 || id === 61) {
        await p.reload();
        await p.waitForFunction(() => window.__FRONTIER__?.ready, null, { timeout: 90000 });
        await p
          .getByRole('button', { name: /^Continue/ })
          .first()
          .click();
        await w(850);
        if (await p.locator('.fr-return').isVisible()) await p.locator('.fr-return').click();
        await w(800);
        await shot('reload');
        assert.deepEqual(
          await p.evaluate(() => __FRONTIER__.sim.year.household.workshops),
          row.sales,
        );
        if (id === 61)
          assert.equal(await p.evaluate(() => __FRONTIER__.sim.year.realms.player.gold), 5);
        await trace();
      }
    }
    rows.push(row);
    console.log(
      id,
      row.start?.map(Math.round),
      row.end.map(Math.round),
      row.npcs,
      row.work.length,
      Math.round(Math.max(...row.frames)),
      row.prompt?.slice(-72),
    );
    fs.writeFileSync(d + tag + '.json', JSON.stringify({ seed, sites, rows, errors }));
  }
  await p.close();
  if (record) fs.renameSync(await p.video().path(), d + tag + '.webm');
  assert.deepEqual(errors, []);
  assert.equal(rows.length, scenery ? 22 : 24);
  for (const key of ['frames', 'zoom']) {
    const values = rows.flatMap((row) => row[key]).sort((a, b) => a - b);
    assert(rows.every((row) => row[key].length > 0));
    console.log(
      key,
      values.length,
      'frames, ms p95/p99/max',
      ...[0.95, 0.99, 1].map((q) => values[Math.ceil(q * values.length) - 1].toFixed(1)),
    );
  }
  if (!scenery) assert.deepEqual(rows[0].sales, [54], 'Repeated purchase at the granary');
  for (const { id, start, end, frames } of rows) {
    assert(start, 'No dry drop near ' + id);
    assert(end.every(Number.isFinite) && frames.length > 0, 'Invalid trace at ' + id);
    assert(
      Math.hypot(end[0] - start[0], end[2] - start[2]) > 0.2,
      'Inspect blocked movement at ' + id,
    );
  }
} finally {
  await b.close();
}
