import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// Use desktop Chrome for this Chrome regression. The headless shell uses CPU rendering on macOS.
if (
  !process.env.ASHEN_BROWSER &&
  existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
) {
  test.use({ channel: 'chrome', launchOptions: { executablePath: undefined } });
}

async function reachStreet(page: Page, checkDialogue = false) {
  const film = page.locator('.fr-cinema');
  const caption = film.locator('.ard-caption');
  if (checkDialogue) await expect(caption).toHaveText(/warm one for Marcus/, { timeout: 45000 });
  const hand = film.locator('.ard-clasp-mark');
  await expect(hand).toBeVisible({ timeout: 45000 });
  await page.keyboard.down('e');
  await expect(hand).toBeHidden();
  await page.keyboard.up('e');
  if (checkDialogue) {
    await expect(caption).toHaveText(/Enemy ships/, { timeout: 45000 });
    await expect(caption).toHaveText(/Mark this kitchen/, { timeout: 45000 });
  }
  const paper = film.locator('.ard-copy-mark');
  await paper.click({ timeout: 60000 });
  const clue = film.locator('.ard-kitchen-copy');
  await expect(clue).toBeVisible();
  await expect(clue).toContainText('417');
  await expect(clue).not.toContainText(/Veyra|Tomas|Helen|substitut|in your place/i);
  if (checkDialogue) await expect(caption).toHaveText(/Chain him to the cart/, { timeout: 15000 });
  const task = page.locator('.ard-task');
  await expect(task.locator('.ard-look')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.ard-choice')).toBeHidden();
  return task;
}

test('campaign requires the full opening before the payroll choice', async ({ page }) => {
  test.setTimeout(280000);
  await page.goto('/frontier.html');
  await page.locator('.fr-enter').waitFor({ timeout: 90000 });
  await expect(page.getByRole('button', { name: /Steal the payroll/i })).toHaveCount(0);
  const started = Date.now();
  await page.locator('.fr-enter').click();
  const film = page.locator('.fr-cinema');
  await expect(film).toBeVisible();
  await expect(film.getByRole('button', { name: /skip/i })).toHaveCount(0);
  for (const key of ['Space', 'Enter', 'Escape']) {
    await page.keyboard.press(key);
    await expect(film).toBeVisible();
    await expect(page.locator('dialog.ard-choice')).toBeHidden();
    await expect(page.locator('.fr-field')).toBeHidden();
    await expect(page.locator('.ard-raid')).toBeHidden();
  }
  const task = await reachStreet(page, true);
  // Street unlocks at 55 s minus two existing harbor cuts (6.15 s and 3.9 s)
  // plus the 0.72 s paper pull. Allow for frame boundaries on the shared clock.
  expect(Date.now() - started).toBeGreaterThanOrEqual(45500);
  await expect(task).toContainText('Marcus is chained to the wagon');
  for (const cue of [
    'Mum is trapped',
    'Save Mum’s kitchen',
    'Stop them taking Marcus',
  ]) {
    await page.keyboard.press('t');
    await expect(task).toContainText(cue);
    await expect(page.locator('.ard-raid')).toBeHidden();
  }
  await expect(task).toContainText('Rob the pay wagon');
  await page.keyboard.press('r');
  const raid = page.locator('.ard-raid');
  await expect(raid.locator('header b')).toHaveText('12 gold');
  await expect(raid.locator('.fr-minimap')).toBeVisible();
  await expect(raid.locator('.fr-heading')).toBeHidden();
  await expect(raid.locator('.fr-needle')).toHaveAttribute('transform', /^rotate\([\d.]+\)$/);
  await page.keyboard.press('m');
  await expect(raid.locator('.fr-chart .fr-minimap')).toBeInViewport();
  await page.keyboard.press('m');
  await expect(raid.locator('header b')).toBeEmpty();
  await page.keyboard.press('Escape');
  await expect(raid.locator('dialog p')).toContainText('12 gold');
  await raid.locator('dialog button').first().click();
  await expect(raid.locator('strong')).toContainText('Rook');
  await expect(raid.locator('.ard-guide')).toContainText('Rook');
});

test('zoomed campaign keeps choices, inventory and map usable', async ({ page }) => {
  test.setTimeout(280000);
  await page.setViewportSize({ width: 320, height: 151 });
  await page.goto('/frontier.html');
  await page.locator('.fr-enter').waitFor({ timeout: 90000 });
  const title = page.locator('.fr-title > div');
  expect(
    await title.evaluate(
      (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
    ),
  ).toBe(true);
  await page.locator('.fr-enter').click();
  const task = await reachStreet(page);
  for (const cue of ['Mum is trapped', 'Save Mum’s kitchen']) {
    const look = task.locator('.ard-look');
    await expect(look).toBeInViewport({ ratio: 1 });
    await look.click();
    await expect(task).toContainText(cue);
  }
  await page.keyboard.press('g');
  const gear = page.locator('.fr-gear[open]');
  await expect(gear).toBeVisible();
  for (const tab of await gear.locator('nav button').all()) {
    await tab.click();
    expect(await gear.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
  await page.keyboard.press('g');
  await page.keyboard.press('m');
  const toggle = page.locator('.fr-chart-toggle');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.fr-chart .fr-minimap')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.fr-minimap')).toBeVisible();
  await expect(page.locator('.ard-task')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.ard-task')).toContainText('Save Mum’s kitchen');
});

test('startup offers a lighter retry even when the game script cannot load', async ({ page }) => {
  await page.clock.install();
  await page.route('**/*', (route) =>
    route.request().resourceType() === 'script' ? route.abort() : route.continue(),
  );
  await page.goto('/frontier.html?seed=28');
  await page.clock.fastForward(21000);
  await expect(page.locator('#retry-low')).toBeVisible();
  await expect(page.locator('#retry-low')).toHaveAttribute('href', /seed=28&quality=low/);
});

test('street preview and campaign link back to each other without starting a save', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/frontier.html?quality=low');
  await page.getByRole('link', { name: /Street preview/ }).click({ timeout: 90000 });
  await expect(page).toHaveURL(/frontier.html\?quality=low&street=1$/);
  await expect(page.locator('.fr-enter')).toHaveText('Start street preview', { timeout: 45000 });
  await page.getByRole('link', { name: 'Back to campaign' }).click();
  await expect(page).toHaveURL(/frontier.html\?quality=low$/);
  await expect(page.locator('.fr-enter')).toHaveText('Start campaign', { timeout: 45000 });
  expect(
    await page.evaluate(() => [localStorage.getItem('ashen.frontier.war'), localStorage.getItem('ashen.street.war')]),
  ).toEqual([null, null]);
});
