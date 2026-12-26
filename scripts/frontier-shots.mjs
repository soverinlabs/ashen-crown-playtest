import { mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const { values } = parseArgs({
  options: { headed: { type: 'boolean' }, moments: { type: 'string' } },
});
const port = Number(process.env.FRONTIER_PORT ?? 5300);
const url = `http://127.0.0.1:${port}/frontier.html`;
const shots = 'frontier/shots';
const report = Object.create(null);

async function load(browser, query, result) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('console', (message) => {
    if (message.type() === 'error') result.consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => result.pageErrors.push(error.stack ?? error.message));
  page.on('requestfailed', (request) => {
    result.failedRequests.push(`${request.url()}: ${request.failure()?.errorText}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400)
      result.failedRequests.push(`${response.url()}: ${response.status()}`);
  });
  if (result.moment === 'replace-war') {
    page.once('dialog', (dialog) => dialog.accept());
  }
  try {
    await page.goto(`${url}?${query}`);
    await page.waitForFunction(() => window.__FRONTIER__?.ready, null, { timeout: 90_000 });
    if (query === 'hold') return await page.evaluate(() => window.__FRONTIER__.moments());
    // Delayed trial probes begin after the first frames. Wait for their real
    // opening and any subsequent reader checks before collecting the sample.
    await page.waitForTimeout(2000);
    await page.waitForFunction(
      () =>
        !document.querySelector('[data-awaiting-opening]') &&
        !window.__FRONTIER__.info().reader?.openingPending,
      null,
      { timeout: 150000 },
    );
    const sample = await page.evaluate(async () => {
      const nextFrame = () => new Promise(requestAnimationFrame);
      const start = await nextFrame();
      let last = start;
      let frames = 0;
      let minFrameMs = Infinity;
      let maxFrameMs = 0;
      while (last - start < 4000) {
        const now = await nextFrame();
        minFrameMs = Math.min(minFrameMs, now - last);
        maxFrameMs = Math.max(maxFrameMs, now - last);
        last = now;
        frames++;
      }
      const round = (value) => Number(value.toFixed(2));
      return {
        ...window.__FRONTIER__.info(),
        fps: round((frames * 1000) / (last - start)),
        minFrameMs: round(minFrameMs),
        maxFrameMs: round(maxFrameMs),
        minFps: round(1000 / maxFrameMs),
      };
    });
    Object.assign(result, sample);
    await page.screenshot({ path: `${shots}/${result.moment}.png` });
  } catch (error) {
    result.pageErrors.push(error.message);
  } finally {
    await page.close();
    const errors = [...result.consoleErrors, ...result.pageErrors, ...result.failedRequests];
    if (errors.length) {
      process.exitCode = 1;
      console.error(result.moment, ...errors);
    }
  }
}

const record = (moment) => ({ moment, consoleErrors: [], pageErrors: [], failedRequests: [] });
const server = await createServer({
  server: { host: '127.0.0.1', port, strictPort: true, hmr: false },
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    headless: !values.headed,
    args: ['--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--use-angle=metal'],
  });
  await mkdir(shots, { recursive: true });
  const discovery = record('hold');
  const registered = await load(browser, 'hold', discovery);
  if (process.exitCode) report['?hold'] = discovery;
  const moments = values.moments?.split(',').map((name) => name.trim()) ?? registered ?? [];
  for (const name of moments) {
    if (!/^[\w.-]+$/.test(name)) throw new Error(`Invalid moment filename: ${name}`);
    report[name] = record(name);
    await load(browser, `moment=${encodeURIComponent(name)}`, report[name]);
  }
  await writeFile(`${shots}/report.json`, JSON.stringify(report, null, 2) + '\n');
  console.table(Object.values(report), [
    'moment',
    'backend',
    'fps',
    'minFps',
    'cpuMs',
    'drawCalls',
    'triangles',
  ]);
} finally {
  await browser?.close();
  await server.close();
}
