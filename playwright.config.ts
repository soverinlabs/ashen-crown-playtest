import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { chromium, defineConfig, devices } from '@playwright/test';

function browserPath() {
  if (process.env.ASHEN_BROWSER) return process.env.ASHEN_BROWSER;
  if (process.platform !== 'darwin' || existsSync(chromium.executablePath())) return;
  const cache = `${homedir()}/Library/Caches/ms-playwright`;
  const shells = existsSync(cache) ? readdirSync(cache).filter((name) => /^chromium_headless_shell-\d+$/.test(name)) : [];
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
  return [
    ...shells.sort((left, right) => right.localeCompare(left, 'en', { numeric: true }))
      .map((name) => `${cache}/${name}/chrome-headless-shell-mac-${arch}/chrome-headless-shell`),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].find(existsSync);
}

export default defineConfig({
  testDir: './tests/browser',
  timeout: 45000,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:5180',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
    launchOptions: { executablePath: browserPath() },
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'npm run dev -- --mode test',
    url: 'http://127.0.0.1:5180',
    reuseExistingServer: !process.env.CI,
  },
});
