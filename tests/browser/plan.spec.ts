import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';

test('a typed plan is previewed, followed, and a captain asks and warns', async ({ page }) => {
  mkdirSync('plan/shots', { recursive: true });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).__ASHEN__);
  await page.getByRole('button', { name: 'ENTER THE REALM' }).click();
  await page.keyboard.press('p');
  const box = page.locator('#plan-box');
  await expect(box).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tell your captains' })).toBeVisible();
  await expect(page.locator('#pause-screen')).toBeHidden();
  await page.locator('#plan-text').fill('See the east before I send the army');
  await expect(page.locator('#plan-preview')).toContainText('map already shows every squad');
  await expect(page.locator('#plan-yes')).toBeEnabled();
  await page.locator('#plan-yes').click();
  await expect(box).toBeHidden();
  await page.keyboard.press('p');
  await page.locator('#plan-text').fill('Let her take this mill so her army clumps then hit the clump');
  await expect(page.locator('#plan-preview')).toContainText('Which mill');
  await expect(page.locator('#plan-yes')).toBeDisabled();
  await page.locator('#plan-text').fill('Hold this ground. Shoot, and do not chase.');
  await expect(page.locator('#plan-preview')).toContainText('does not chase');
  await expect(page.locator('#plan-yes')).toBeEnabled();
  await page.screenshot({ path: 'plan/shots/preview.png' });
  await page.locator('#plan-yes').click();
  await expect(box).toBeHidden();
  await page.evaluate(() => (window as any).__ASHEN__.advance(15));
  const held = await page.evaluate(() => (window as any).__ASHEN__.snapshot());
  expect(
    held.units
      .filter((u: { side: string }) => u.side === 'player')
      .every((u: { orders: { stance?: string }[] }) => u.orders[0]?.stance === 'hold'),
  ).toBe(true);
  await expect(page.locator('#plan-strip')).toBeVisible();
  await page.screenshot({ path: 'plan/shots/carried.png' });

  await page.keyboard.press('p');
  await page.locator('#plan-text').fill('Have the moths hold Glasscourt.');
  await expect(page.locator('#plan-yes')).toBeEnabled();
  await page.locator('#plan-yes').click();
  await page.evaluate(() => (window as any).__ASHEN__.advance(3));
  await expect(page.locator('#captain')).toContainText('You have no Lantern moths for that.');
  await page.screenshot({ path: 'plan/shots/question.png' });
  await page.locator('[data-plan-choice="b"]').click();
  await expect(page.locator('#captain')).toBeHidden();

  await page.keyboard.press('p');
  await page.locator('#plan-text').fill('The commander must survive whatever else happens.');
  await expect(page.locator('#plan-yes')).toBeEnabled();
  await page.locator('#plan-yes').click();
  const hero = await page.evaluate(() => {
    const state = (window as any).__ASHEN__.snapshot();
    return state.units.find((u: { side: string; kind: string }) => u.side === 'player' && u.kind === 'commander').id;
  });
  await page.evaluate(
    (id) => (window as any).__ASHEN__.command({ type: 'order', ids: [id], pos: { x: 20, z: 20 } }),
    hero,
  );
  await expect(page.locator('#notice')).toContainText('risks the commander');
  await page.screenshot({ path: 'plan/shots/warning.png' });
  await page.evaluate(
    (id) => (window as any).__ASHEN__.command({ type: 'order', ids: [id], pos: { x: 24, z: 16 } }),
    hero,
  );
  const warnings = await page.evaluate(() =>
    (window as any)
      .__ASHEN__.snapshot()
      .events.filter((e: { text?: string }) => e.text?.includes('risks the commander')).length,
  );
  expect(warnings).toBe(1);
});
