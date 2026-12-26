import { expect, test } from '@playwright/test';

type WarWindow = typeof window & { __NEXT_WAR__: { advance(seconds: number): void } };

// Plays a whole year with a few orders and checks the thaw names what decided it, then that the crowning finishes.
test('the crowning says what decided the war', async ({ page }, testInfo) => {
  test.setTimeout(120000);
  await page.goto('/');
  await page.locator('#next-war').click();
  await page.waitForFunction(() => !!(window as WarWindow).__NEXT_WAR__);
  await page.keyboard.press('Space');
  // Orders are best effort: a captain whose squads are gone has no button.
  const send = async (army: number, court: string) => {
    try {
      await page.locator(`[data-army="${army}"]`).click({ timeout: 2000 });
      await page.locator(`#oaths [data-court="${court}"]`).click({ timeout: 2000 });
      await page.locator('[data-act=send]').click({ timeout: 2000 });
    } catch {
      await page.keyboard.press('Escape');
    }
  };
  await send(0, 'redreach');
  await send(1, 'elderfen');
  await send(2, 'glasscourt');
  for (let tick = 0; tick < 1440; tick += 120) {
    await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.advance(120));
    if (tick === 480) {
      await send(0, 'saltmere');
      await send(2, 'highmere');
    }
  }
  // The next war shows its chronicle at the thaw, before the crowning: what decided it comes first.
  const report = page.locator('#thaw .war-report');
  const decided = report.getByRole('heading', { name: 'What decided it' });
  await expect(decided).toBeVisible({ timeout: 15000 });
  const summary = decided.locator('xpath=..');
  await expect(summary).not.toContainText('undefined');
  expect(
    (await summary.locator('p').allInnerTexts()).filter((line) => line.trim()).length,
  ).toBeGreaterThan(0);
  console.log((await summary.innerText()).replace(/\n+/g, ' | '));
  await report.locator('[data-act="next"]').click();
  const next = page.getByRole('button', { name: 'Hear the next ruler' });
  await expect(next).toBeVisible({ timeout: 15000 });
  for (let ruler = 0; ruler < 5 && (await next.isVisible()); ruler++) await next.click();
  await page.getByRole('button', { name: 'Give the crown' }).click();
  const ending = page.getByRole('heading', { name: /takes the crown/ });
  await expect(ending).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: testInfo.outputPath('crowning.png') });
  const box = ending.locator('xpath=..');
  await expect(box).not.toContainText('undefined');
  console.log((await box.innerText()).replace(/\n+/g, ' | '));
});
