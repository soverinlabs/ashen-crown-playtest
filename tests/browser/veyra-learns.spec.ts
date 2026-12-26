import { expect, test, type Page } from '@playwright/test';
import type { Senses } from '../../src/brain';
import { profileKey } from '../../src/ui/year-guess';

type WarWindow = typeof window & {
  __NEXT_WAR__: { advance(seconds: number): void; snapshot(): Senses; paused(): boolean };
};

async function pause(page: Page) {
  await page.waitForFunction(() => !!(window as WarWindow).__NEXT_WAR__);
  if (!(await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.paused())))
    await page.keyboard.press('Space');
}

function advanceTo(page: Page, tick: number) {
  return page.evaluate((target) => {
    const game = (window as WarWindow).__NEXT_WAR__;
    game.advance(target - game.snapshot().tick);
    return game.snapshot();
  }, tick);
}

test('Veyra voices her theory, misses Elderfen, remembers it and can forget', async ({
  page,
}, info) => {
  for (const port of [5183, 5184]) {
    await page.route(`http://127.0.0.1:${port}/**`, (route) =>
      route.fulfill({
        json: route.request().url().endsWith('/health')
          ? { status: 'ok' }
          : { choices: [{ message: { content: '' } }] },
      }),
    );
  }
  await page.goto('/?demo=1');
  await pause(page);
  const chip = page.locator('#veyra-theory');
  const start = await advanceTo(page, 1);
  expect(start.news.some((item) => item.text.startsWith('Veyra: You want Redreach'))).toBe(true);
  await expect(chip).toContainText('Veyra thinks: you want Redreach');
  await expect(chip).toContainText('unsure');
  await advanceTo(page, 10);
  await page.keyboard.press('1');
  await page.locator('#oaths [data-court="elderfen"]').click({ button: 'right' });
  const vote = await advanceTo(page, 300);
  const fooled = 'You fooled Veyra. She was watching Redreach; Elderfen swore to you.';
  expect(vote.news.map((item) => item.text)).toContain(fooled);
  await expect(page.locator('#rival-word')).toContainText(fooled);
  await expect(chip).toBeVisible();
  await page.screenshot({ path: info.outputPath('fooled.png') });
  await advanceTo(page, 1440);
  for (let stage = 0; stage < 5; stage++) await page.locator('#thaw [data-act="next"]').click();
  await expect(page.locator('#veyra-learned')).toContainText('Elderfen first');
  await page.screenshot({ path: info.outputPath('learned.png') });
  const saved = () => page.evaluate((key) => localStorage.getItem(key), profileKey);
  expect(JSON.parse((await saved())!)).toMatchObject({ wars: 1, first: 'elderfen' });
  await page.reload();
  await pause(page);
  await expect(page.locator('#year-hint')).toContainText('Last time you claimed Elderfen first');
  await page.getByRole('button', { name: 'Forget me' }).click();
  expect(await saved()).toBeNull();
  await advanceTo(page, 1440);
  expect(await saved()).toBeNull();
});
