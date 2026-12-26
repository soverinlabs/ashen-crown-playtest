import { expect, test, type Page } from '@playwright/test';

type WarWindow = typeof window & {
  __NEXT_WAR__: { advance(seconds: number): void; snapshot(): { tick: number } };
};

async function start(page: Page, query = '?speech=1') {
  await page.goto(`/${query}`);
  await page.locator('#next-war').click();
  await page.waitForFunction(() => !!(window as WarWindow).__NEXT_WAR__);
  await page.locator('#opening button').click();
  await page.evaluate(() => {
    const game = (window as WarWindow).__NEXT_WAR__;
    game.advance(10 - game.snapshot().tick);
  });
  await page.locator('#oaths [data-court="elderfen"]').click();
  await page.locator('#court [data-deal="gift"]').click();
}

const written =
  'The gift arrived. A deed must earn the oath. Empress Sava: I resent favors to Elderfen. You lose 1 favor at Glasscourt for favoring Elderfen.';
const spoken = 'Your gift means my people will eat tonight.';

test('the ruler answers after the written line, on the toast and court card', async ({
  page,
}, testInfo) => {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('http://127.0.0.1:5184/**', async (route) => {
    if (route.request().url().endsWith('/health')) return route.fulfill({ json: { status: 'ok' } });
    await ready;
    await route.fulfill({ json: { choices: [{ message: { content: spoken } }] } });
  });
  const request = page.waitForRequest('http://127.0.0.1:5184/v1/chat/completions');
  await start(page);
  const hint = page.locator('#year-hint');
  await expect(hint).toHaveText(written);
  expect((await request).postDataJSON().messages[0].content).toMatch(/^elderfen\ngift_sent\n/);
  release();
  await expect(hint).toContainText(spoken);
  await expect(hint).not.toContainText('The gift arrived. A deed must earn the oath.');
  await expect(hint.locator('.spoken')).toHaveText('spoken');
  await expect(hint.locator('.effigy')).toBeVisible();
  await expect(page.locator('#court > p')).toContainText(spoken);
  await page.screenshot({ path: testInfo.outputPath('spoken-gift.png') });
  await page.keyboard.press('1');
  await expect(hint.locator('.spoken')).toHaveCount(0);
});

test('an unavailable server leaves the written response in place', async ({ page }) => {
  await page.route('http://127.0.0.1:5184/**', (route) => route.abort());
  const failed = page.waitForEvent('requestfailed', (request) =>
    request.url().endsWith(':5184/health'),
  );
  await start(page);
  await failed;
  await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.advance(1));
  await expect(page.locator('#year-hint')).toHaveText(written);
  await page.waitForTimeout(5200);
  await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.advance(15));
  await expect(page.locator('#year-hint')).toHaveText(written);
  await expect(page.locator('.spoken')).toHaveCount(0);
});

test('without the switch, no speech request is made', async ({ page }) => {
  const requests: string[] = [];
  await page.route('http://127.0.0.1:5184/**', (route) => {
    requests.push(route.request().url());
    return route.abort();
  });
  await start(page, '');
  await expect(page.locator('#year-hint')).toHaveText(written);
  expect(requests).toEqual([]);
});
