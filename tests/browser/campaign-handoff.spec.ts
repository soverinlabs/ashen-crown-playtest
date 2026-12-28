import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

if (
  !process.env.ASHEN_BROWSER &&
  existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
) {
  test.use({ channel: 'chrome', launchOptions: { executablePath: undefined } });
}

// Read live movement. A save or reload can bypass the entire return walk.
function player(page: Page) {
  return page.evaluate(() => {
    const { commander, sim } = (window as any).__FRONTIER__;
    const { x, z } = commander.position;
    return {
      x,
      z,
      heading: commander.heading,
      speed: commander.speed,
      arrestSeen: sim.year.household.day.arrestSeen,
    };
  });
}

async function checkStop(page: Page) {
  await expect.poll(async () => (await player(page)).speed).toBeLessThan(0.01);
  const start = await player(page);
  await page.waitForTimeout(500);
  const end = await player(page);
  expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeLessThan(0.02);
}

for (const route of ['Clear', 'Wedge', 'Wedge held'] as const) {
  test(`campaign ${route} hands the street back to the player without reloading`, async ({
    page,
  }) => {
    test.setTimeout(150000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/frontier.html');
    await page.locator('.fr-enter').click({ timeout: 90000 });
    await page.locator('.ard-skip-intro').click();
    const caption = page.locator('.fr-cinema .ard-caption:not(.ard-response)');
    await expect(caption).toContainText('Steer');
    const grip = page.locator('.fr-cinema .ard-grip[data-load=cart]');
    await expect(grip).toBeInViewport();
    await page.keyboard.down('w');
    await expect(caption).toContainText('Pay wagon blocked');
    if (route !== 'Clear') await page.keyboard.down('s');
    if (route !== 'Wedge held') await page.keyboard.up('w');

    const result = route === 'Clear' ? 'The guard cleared the road' : 'The pay wagon is exposed';
    await expect(caption).toContainText(result, { timeout: 10000 });
    await expect(grip).toBeHidden();
    if (route !== 'Clear') await page.keyboard.up('s');
    if (route === 'Wedge held') {
      // W should still work without a second press after bracing.
      await expect.poll(async () => (await player(page)).speed).toBeGreaterThan(0.1);
      await page.keyboard.up('w');
    }
    // A fresh key press or a reload could mask a blocked transition.
    await expect(caption).not.toContainText(result, { timeout: 10000 });
    await expect(page.locator('.fr-field')).toHaveJSProperty('hidden', false, { timeout: 10000 });
    await expect(page.locator('.fr-cinema')).toBeHidden();
    expect((await player(page)).arrestSeen).toBe(true);
    await expect(page.locator('.ard-task')).toContainText(
      route === 'Clear' ? 'Marcus is chained to the wagon' : 'Stop them taking Marcus',
    );
    await checkStop(page);

    const facing = (await player(page)).heading;
    await page.keyboard.down('a');
    await expect
      .poll(async () => Math.abs(Math.sin((await player(page)).heading - facing)))
      .toBeGreaterThan(0.3);
    await page.keyboard.up('a');
    const start = await player(page);
    await page.keyboard.down('w');
    await expect
      .poll(async () => {
        const end = await player(page);
        return Math.hypot(end.x - start.x, end.z - start.z);
      })
      .toBeGreaterThan(0.4);
    await page.keyboard.up('w');
    await checkStop(page);
    expect(errors).toEqual([]);
  });
}

test('a delayed diagonal push and reverse brace can still isolate the cage', async ({ page }) => {
  test.setTimeout(150000);
  await page.goto('/frontier.html');
  await page.locator('.fr-enter').click({ timeout: 90000 });
  await page.locator('.ard-skip-intro').click();
  const grip = page.locator('.fr-cinema .ard-grip[data-load=cart]');
  const caption = page.locator('.fr-cinema .ard-caption:not(.ard-response)');
  await expect(grip).toBeInViewport();
  // Allow time to read the choice before taking the handles.
  await page.waitForTimeout(1700);
  const { x, y, angle } = await grip.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return {
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      angle: parseFloat((el as HTMLElement).style.getPropertyValue('--angle')),
    };
  });
  const move = (a: number) => page.mouse.move(x + 110 * Math.cos(a), y + 110 * Math.sin(a));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await move(angle + Math.PI / 4);
  await expect(caption).toContainText('Prison wagon blocked');
  await move(angle + Math.PI);
  await expect(caption).toContainText('The pay wagon got through');
  await page.mouse.up();
  await expect(page.locator('.fr-field')).toHaveJSProperty('hidden', false, { timeout: 10000 });
  await expect(page.locator('.ard-task')).toContainText('Marcus is chained to the wagon');
  await checkStop(page);
});
