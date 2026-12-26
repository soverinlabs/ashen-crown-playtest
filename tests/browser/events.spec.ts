import { expect, test } from '@playwright/test';
import type { Senses } from '../../src/brain';

type WarWindow = typeof window & {
  __NEXT_WAR__: {
    advance(seconds: number): void;
    snapshot(): Senses;
    squadScreen(id: string): { x: number; y: number } | undefined;
  };
};

test('scout the warned camp at Elderfen, then send the patrol to clear it', async ({
  page,
}, testInfo) => {
  await page.goto('/?events=rule');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('radio', { name: 'Patient' }).check();
  await page.locator('#next-war').click();
  await page.waitForFunction(() => !!(window as WarWindow).__NEXT_WAR__);
  await page.locator('#opening button').click();
  const advanceTo = (tick: number) =>
    page.evaluate((target) => {
      const game = (window as WarWindow).__NEXT_WAR__;
      game.advance(target - game.snapshot().tick);
    }, tick);
  const send = async (army: number, court: string) => {
    await page.locator(`[data-army="${army}"]`).click();
    await page.locator(`#oaths [data-court="${court}"]`).click();
    await page.locator('[data-act=send]').click();
  };
  const strip = page.locator('#event-strip');
  const camp = () =>
    page.evaluate(() => (window as WarWindow).__NEXT_WAR__.squadScreen('neutral390'));

  await send(0, 'glasscourt');
  await advanceTo(359);
  await expect(strip).toBeHidden();
  await advanceTo(360);
  await expect(strip).toBeVisible();
  await expect(strip).toContainText('Bandits · Elderfen');
  await expect(strip).toContainText('Starts in 30s');
  await advanceTo(375);
  await expect(strip).toContainText('Starts in 15s');
  await send(1, 'elderfen');
  await page.locator('#calendar').click();
  await advanceTo(390);
  await expect(strip).toContainText('Ends in 60s');
  expect(await camp()).toBeUndefined();
  await advanceTo(396);
  await expect.poll(camp).toBeDefined();
  const marker = (await camp())!;
  await page.mouse.move(marker.x, marker.y);
  await expect(page.locator('#scout-note.neutral')).toContainText('Bandit camp');
  await page.screenshot({ path: testInfo.outputPath('elderfen-camp.png') });
  await page.mouse.click(marker.x, marker.y);
  const state = await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.snapshot());
  const town = state.seats.find((seat) => seat.id === 'elderfen')!;
  expect(state.own.find((unit) => unit.army === 1)?.goal).toEqual({ x: town.x, z: town.z - 2 });
  await advanceTo(431);
  await expect(strip).toBeHidden();
  await expect.poll(camp).toBeUndefined();
  await expect(page.locator('#year-hint')).toContainText('You earned the bandit bounty');
});
