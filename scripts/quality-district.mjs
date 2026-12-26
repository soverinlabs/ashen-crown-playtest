// Local built campaign only. Debugger sets the distant start, never movement or outcomes.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';

const [mode, label, port = '5964'] = process.argv.slice(2);
assert(['film', 'timing', 'uncapped'].includes(mode) && /^[\w-]+$/.test(label) && label);
const recording = mode === 'film',
  uncapped = mode === 'uncapped';
const dir = 'artifacts/quality-proof/' + label + '-' + mode;
mkdirSync('artifacts/quality-proof', { recursive: true });
mkdirSync(dir);
const url = 'http://127.0.0.1:' + Number(port) + '/frontier.html';
const html = await (await fetch(url)).text();
const bundle = new URL(html.match(/src="([^"]*frontier-[^"]+\.js)"/)[1], url).href;
const js = await (await fetch(bundle)).text();
const hook = js.match(
  /await [\w$]+\(([\w$]+)\),[\w$]+\(3,`Preparing the campaign…`\),await [\w$]+\(\1,([\w$]+)\)/,
);
assert(hook, 'Build changed. Verify world and hero bindings before running.');
const lines = js.slice(0, hook.index).split('\n');
const errors = [];
const b = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: [
    '--mute-audio',
    ...(uncapped ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []),
  ],
});
try {
  const viewport = { width: 1920, height: 1080 };
  const p = await b.newPage({
    viewport,
    ...(recording ? { recordVideo: { dir, size: viewport } } : {}),
  });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
  const c = await p.context().newCDPSession(p);
  await c.send('Debugger.enable');
  await c.send('Debugger.setBreakpointByUrl', {
    url: bundle,
    lineNumber: lines.length - 1,
    columnNumber: lines.at(-1).length,
  });
  c.once('Debugger.paused', async (e) => {
    await c.send('Debugger.evaluateOnCallFrame', {
      callFrameId: e.callFrames[0].callFrameId,
      expression: 'window.qaDistrict=[' + hook[1] + ',' + hook[2] + ']; true',
    });
    await c.send('Debugger.resume');
    await c.send('Debugger.disable');
  });
  await p.addInitScript(() => {
    const trace = (window.districtTrace = { frames: [], inputs: [], hidden: [], marks: {} });
    document.addEventListener('visibilitychange', () =>
      trace.hidden.push([performance.now(), document.hidden]),
    );
    for (const key of ['click', 'keydown'])
      addEventListener(
        key,
        (e) => {
          if (e.repeat) return;
          const t = performance.now(),
            row = [t, e.code || 'click'];
          trace.inputs.push(row);
          requestAnimationFrame(() => requestAnimationFrame(() => row.push(performance.now() - t)));
        },
        true,
      );
    function tick(t) {
      const q = window.qaDistrict?.[0].commander.position;
      const r = window.qaDistrict?.[0].renderer;
      trace.frames.push([
        t,
        q?.x,
        q?.z,
        r?.info.render.calls,
        r?.domElement.width,
        r?.domElement.height,
        window.qaDistrict?.[1]?.stamina(),
      ]);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
  const mark = (name) =>
    p.evaluate((name) => {
      districtTrace.marks[name] = performance.now();
    }, name);
  const shot = async (name) => {
    if (recording) await p.screenshot({ path: dir + '/' + name + '.png' });
  };
  const wait = (n) => p.waitForTimeout(n);
  await p.goto(url);
  await p.waitForFunction(() => window.__FRONTIER__?.ready, null, { timeout: 110000 });
  await p.waitForFunction(() => window.qaDistrict?.[1], null, { timeout: 3000 });
  await mark('ready');
  await mark('opening');
  await p.locator('.fr-enter').click();
  const choice = p.locator('.ard-choice[open]');
  await choice.waitFor({ timeout: 110000 });
  await mark('choice');
  await shot('choice');
  await choice.locator('.ard-follow').click();
  await wait(1250);
  await shot('street');
  for (const name of ['cold', 'warm']) {
    await mark(name + 'Jump');
    await p.evaluate(() => {
      const [ctx, hero] = qaDistrict;
      const x = 2079.29728,
        z = 121.79573;
      ctx.commander.position.set(x, ctx.terrain.heightAt(x, z), z);
      hero.face(-1.77856);
    });
    await wait(1800);
    await p.waitForFunction(() => qaDistrict[1].stamina() >= 0.999, null, { timeout: 10000 });
    await wait(100);
    await shot(name + 'Start');
    await mark(name);
    await p.keyboard.down('Shift');
    await p.keyboard.down('ArrowUp');
    await wait(11900);
    await p.keyboard.up('ArrowUp');
    await p.keyboard.up('Shift');
    await mark(name + 'End');
    await wait(300);
    await shot(name + 'End');
  }
  const data = await p.evaluate(() => ({
    ...districtTrace,
    backend: window.__FRONTIER__.backend,
    canvases: [...document.querySelectorAll('canvas')].map((c) => [c.width, c.height]),
  }));
  Object.assign(data, {
    errors,
    recording,
    uncapped,
    source: 'raf',
    viewport,
    browser: b.version(),
    bundle,
    sha256: createHash('sha256').update(js).digest('hex'),
  });
  writeFileSync(dir + '/trace.json', JSON.stringify(data));
  await p.close();
  if (recording) renameSync(await p.video().path(), dir + '/route.webm');
  console.log(dir, data.marks, data.errors);
} finally {
  await b.close();
}
