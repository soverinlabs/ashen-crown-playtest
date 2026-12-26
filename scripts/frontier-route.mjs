// Start the local Vite server first. Use real inputs and read development state for steering and assertions.
import { chooseHome } from './frontier-opening.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { chromium, webkit } from 'playwright';

const [engine = 'chrome', base = 'http://localhost:5189', label = 'baseline'] =
  process.argv.slice(2);
assert(['chrome', 'webkit'].includes(engine));
const root = 'artifacts/acceptance/' + label + '/' + engine;
await mkdir(root, { recursive: true });
const b =
  engine === 'chrome'
    ? await chromium.launch({ channel: 'chrome', headless: false })
    : await webkit.launch({ headless: false });
const p = await b.newPage({
  viewport: { width: 1440, height: 900 },
  recordVideo: process.env.RECORD_ROUTE
    ? { dir: root, size: { width: 1280, height: 800 } }
    : undefined,
});
const k = p.keyboard,
  w = (n) => p.waitForTimeout(n);
const errors = [],
  legs = [];
p.on('pageerror', (e) => errors.push(e.message));
const snap = async (name) => {
  const metrics = await p.evaluate(() => {
    const { sim, commander, info } = window.__FRONTIER__;
    const frames = window.routeFrames.splice(0);
    const total = frames.reduce((a, v) => a + v, 0);
    frames.sort((a, b) => a - b);
    const at = (q) => frames[Math.floor(q * frames.length)];
    return {
      tick: sim.year.tick,
      gold: sim.year.realms.player.gold,
      mounted: commander.mounted,
      mission: (
        document.querySelector('.ard-task:not([hidden])') ?? document.querySelector('.fr-watch')
      ).innerText,
      ...info(),
      width: document.querySelector('canvas').width,
      frames: frames.length,
      fps: total ? (1000 * frames.length) / total : null,
      median: at(0.5),
      p95: at(0.95),
      p99: at(0.99),
      max: frames.at(-1),
      stalls: frames.filter((t) => t > 50).length,
    };
  });
  legs.push({ name, ...metrics });
  console.log(
    name,
    metrics.fps,
    metrics.p99,
    metrics.stalls,
    metrics.mission.split('\n').slice(2, 4),
  );
  await p.screenshot({ path: root + '/' + name + '.jpg', quality: 92 });
  await p.evaluate(() => {
    window.routeFrames.length = 0;
    window.routeLast = 0;
  });
  return metrics;
};
try {
  await p.goto(new URL('/frontier.html', base).href);
  await p.waitForFunction(() => window.__FRONTIER__?.ready, null, { timeout: 60000 });
  await p.locator('.fr-enter').click();
  await chooseHome(p);
  await p.evaluate(() => {
    window.routeFrames = [];
    requestAnimationFrame(function sample(t) {
      if (window.routeLast) window.routeFrames.push(t - window.routeLast);
      window.routeLast = t;
      requestAnimationFrame(sample);
    });
  });
  await w(1350);
  // Check the actual generated bank, including the retaining walls and palace facade.
  const stairs = await p.evaluate(() => {
    const { commander, solids } = window.__FRONTIER__;
    const paths = [];
    for (const z of [-9, -6, -3, 0, 3, 6, 9]) {
      for (const radius of [0.32, 0.65]) {
        const point = commander.position.clone().set(14, 0, z);
        solids.move(point, Math.PI / 2, 16, radius, 0, undefined, false);
        const top = point.x;
        solids.move(point, -Math.PI / 2, 16, radius, 0, undefined, false);
        paths.push({ z, radius, top, bottom: point.x });
      }
    }
    return paths;
  });
  for (const path of stairs)
    assert.ok(path.top >= 26.4 && path.top < 30 && path.bottom < 15, JSON.stringify(path));
  const start = await snap('home');
  const keys = new Set();
  const set = async (arr) => {
    for (const key of keys)
      if (!arr.includes(key)) {
        await k.up(key);
        keys.delete(key);
      }
    for (const key of arr)
      if (!keys.has(key)) {
        await k.down(key);
        keys.add(key);
      }
  };
  let prev = 0,
    same = 0;
  async function travel(X, Z, r, name = String(X)) {
    same = 0;
    for (let j = 0; j < 1190; j++) {
      const [d, delta, x, z, t] = await p.evaluate(
        ([X, Z]) => {
          const { commander: c, solids: g } = window.__FRONTIER__,
            { x, z } = c.position;
          const d = Math.hypot(X - x, Z - z),
            angle = Math.atan2(X - x, Z - z);
          const people = [...g.civilians, ...g.soldiers];
          const probe = c.position.clone();
          let best = -Infinity,
            choice = angle;
          for (let a = 0; a <= 22; a++)
            for (const sign of [1, -1]) {
              const da = a * 0.12 * sign,
                dir = angle + da;
              // The water beside the jetty is clear, but the deck is too high to swim onto.
              if (
                g.move(
                  probe.copy(c.position),
                  dir,
                  1,
                  c.mounted ? 0.65 : 0.32,
                  0,
                  undefined,
                  false,
                ) < 0.99
              )
                continue;
              let clear = 0;
              for (let i = 0.52; i <= Math.min(9, d); i += 0.4) {
                const u = x + Math.sin(dir) * i,
                  v = z + Math.cos(dir) * i;
                if (
                  !g.free(u, v, c.mounted ? 0.72 : 0.39, 0) ||
                  people.some((o) => Math.hypot(o.x - u, o.z - v) < (c.mounted ? 1.1 : 0.8))
                )
                  break;
                clear = i;
              }
              const score = Math.min(clear, 5) + 0.24 * clear - 2.7 * Math.abs(da);
              if (score > best) {
                best = score;
                choice = dir;
              }
            }
          return [
            d,
            Math.atan2(Math.sin(choice - c.heading), Math.cos(choice - c.heading)),
            x,
            z,
            Math.round(performance.now()),
          ];
        },
        [X, Z],
      );
      if (j % 50 === 0) console.log('route', [X, Z, x, z, d, t].map(Math.round));
      if (d < r) break;
      same = Math.abs(prev - d) < 0.015 ? same + 1 : 0;
      prev = d;
      if (same > 32 || j === 1189) {
        await snap('stuck');
        throw Error('stuck');
      }
      const arr = ['ArrowUp'];
      if (Math.abs(delta) > 0.145) arr.push(delta > 0 ? 'ArrowLeft' : 'ArrowRight');
      if (Math.abs(delta) < 0.28 && d > 9) arr.push('Shift');
      await set(arr);
      await w(86);
    }
    await set([]);
    await w(480);
    await snap(name);
  }
  if (process.env.GRAIN_ROUTE) {
    await k.down('ArrowUp');
    await k.down('ArrowRight');
    await w(335);
    await k.up('ArrowRight');
    await w(2900);
    await k.up('ArrowUp');
    await p
      .getByText(/Lift the cart/)
      .first()
      .waitFor({ timeout: 3000 });
    await k.press('j');
    await w(1650);
    await snap('lift');
    await travel(-251, 0, 1.5, 'lane');
    const shop = await p.evaluate(() => window.__FRONTIER__.shops.find((s) => s.id === 'trade-1'));
    await travel(shop.x * 5, shop.z * 5, 1.2, 'baker');
    await w(900);
    await k.press('y');
    await w(1400);
    assert.equal((await snap('sale')).gold, 19);
    const job = async (name) => {
      await k.press('j');
      await w(950);
      const data = await snap(name);
      return data;
    };
    assert.match((await job('offer')).mission, /Collect grain/);
    await travel(-251, 0, 2, 'street');
    await travel(-237, 0, 3, 'lane2');
    await travel(-44, -45, 1.95, 'farm');
    assert.match((await job('load')).mission, /Take grain/);
    await travel(-37.6, 125, 2, 'miners');
    const paid = await job('quarry');
    assert.equal(paid.gold, 43);
    const change = p.locator('.fr-wallet output');
    assert.equal(await change.textContent(), '+24');
    assert.match(paid.mission, /Collect debts/);
    await job('debt');
    await k.press('k');
    await w(1000);
    assert.match((await snap('back')).mission, /Collect debts for/);
    await k.press('y');
    await w(750);
    assert.equal(await change.textContent(), '−12');
    await w(3250);
    assert.equal(await change.textContent(), '');
    const crew = await snap('crew');
    assert.equal(crew.gold, 31);
    assert.match(crew.mission, /Take stone/);
    await job('offerStone');
    assert.match((await job('stone')).mission, /Take stone/);
  } else {
    await k.down('ArrowUp');
    await w(4480);
    await k.up('ArrowUp');
    await w(600);
    await k.press('j');
    await w(500);
    assert.match((await snap('job')).mission, /Collect the mail/);
    for (const [X, Z, r] of [
      [-260, 0, 2],
      [-237, 0, 3],
      [-44, -45, 1.95],
      [1, -5, 2],
      [14.5, -6, 1.95],
    ]) {
      await travel(X, Z, r);
      if (X === -44 || X === 14.5) {
        await k.press('j');
        await w(500);
        const result = await snap('after' + X);
        if (X < 0) assert.match(result.mission, /Deliver the mail/);
        else assert.equal(result.gold, start.gold + 18);
      }
    }
  }
  await k.press('e');
  await w(1500);
  assert.ok((await snap('mount')).mounted);
  if (process.env.GRAIN_ROUTE) {
    await travel(-44, -45, 1.95, 'mill');
    await k.press('j');
    await w(1100);
    assert.equal((await snap('delivered')).gold, 61);
  }
  if (process.env.RETURN_ROUTE) {
    await travel(17, -35, 5, 'bank');
    await travel(21, -70, 4, 'east');
    await travel(-23, -70, 4, 'west');
    await travel(-95, -26, 5, 'road');
    await travel(-141, -19, 5, 'lane');
    await travel(-237, 0, 5, 'market');
    await travel(-249, -1.78, 3, 'guards');
    assert.ok(legs.at(-1).mounted);
  }
  assert.deepEqual(errors, []);
  for (const leg of legs) {
    assert.ok(leg.frames > 0, 'No frames recorded at ' + leg.name);
    assert.equal(leg.stalls, 0, 'Frame over 50 ms at ' + leg.name);
    if (leg.frames >= 120) {
      assert.ok(
        leg.fps >= 59 && leg.p95 <= 20 && leg.p99 <= 33.4,
        'Frame pacing outside budget at ' + leg.name,
      );
    }
  }
} finally {
  await writeFile(
    root + '/report.json',
    JSON.stringify({ engine, version: b.version(), errors, legs }, null, 2),
  );
  await p.close();
  await b.close();
}
