import { expect, test, type Locator } from '@playwright/test';
import { baseTrial } from '../../src/brain/trials';
import { keeps, recallYear, recordYear } from '../../src/sim/year';

test('side panels clear all three captain cards at 1100 × 690', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 690 });
  await page.goto('/');
  const explanation = 'Patient: Veyra starts at 2:00 and plans every 60 seconds instead of 15.';
  await expect(page.locator('.war-pace small')).toHaveText(explanation);
  await page.locator('#next-war').click();
  await page.locator('#opening button').click();
  await page.keyboard.press('1');
  const cards = page.locator('#armies .captain-card');
  const clearsDock = async (panel: Locator, content: string) => {
    await expect(cards).toHaveCount(3);
    await expect(panel).toBeVisible();
    await expect(panel).toContainText(content);
    await expect
      .poll(
        () =>
          panel.evaluate((node) => {
            const panel = node.getBoundingClientRect();
            return Array.from(document.querySelectorAll('#armies .captain-card'), (card) => {
              const box = card.getBoundingClientRect();
              return (
                box.right <= panel.left ||
                box.left >= panel.right ||
                box.bottom <= panel.top ||
                box.top >= panel.bottom
              );
            });
          }),
        content,
      )
      .toEqual([true, true, true]);
  };
  for (const [control, content] of [
    ['#siege-marker', 'Walls of Dawn Keep'],
    ['#oaths [data-court=redreach]', 'Oran'],
    ['l', 'Relics'],
    ['c', 'Courts'],
    ['a', 'Army'],
    ['k', 'Dawn Keep'],
    ['?', explanation],
    ['#ash-marker', 'Ashen'],
    ['r', 'Realm'],
    ['i', 'What we know'],
    ['#stores', 'Supplies'],
    ['v', 'Parley with Veyra'],
  ]) {
    if (control.startsWith('#')) await page.locator(control).click();
    else await page.keyboard.press(control);
    const panel = page.locator(control === 'v' ? '#parley' : '#court');
    await clearsDock(panel, content);
    if (control === 'c') await expect(panel.locator('.house-ledger')).toHaveCount(5);
    if (control.includes('redreach')) await expect(panel.locator('.house-card')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  }
  const { year } = baseTrial(3);
  await page.evaluate(
    ({ data, home }) => {
      const game = (
        window as unknown as {
          __NEXT_WAR__: {
            replayMoment(record: typeof data, position: typeof home): void;
          };
        }
      ).__NEXT_WAR__;
      game.replayMoment(data, home);
    },
    { data: recordYear(recallYear(year, 364)), home: keeps.player },
  );
  await page.keyboard.press('k');
  await clearsDock(page.locator('#court'), 'Healer · Bran returns in 86s');
  await expect(page.locator('#court [data-hero=heal]')).toBeEnabled();
});
