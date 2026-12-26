import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Senses } from '../../src/brain';
import { baseTrial } from '../../src/brain/trials';
import { keeps, recallYear, recordYear } from '../../src/sim/year';
import type { Pos } from '../../src/sim/types';

type Valley = Window & {
  __NEXT_WAR__: {
    paused(): boolean;
    snapshot(): Senses;
    replayMoment(data: ReturnType<typeof recordYear>, pos: Pos): void;
  };
};

for (const [width, height] of [
  [1100, 690],
  [1440, 900],
]) {
  test(`walls, camps, rams, ladders and a sally at ${width}`, async ({ page }) => {
    mkdirSync('base/shots', { recursive: true });
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { year } = baseTrial(206);
    const moment = (tick: number) =>
      page.evaluate(
        ({ data, pos }) => {
          const game = (window as unknown as Valley).__NEXT_WAR__;
          game.replayMoment(data, pos);
          return game.snapshot();
        },
        { data: recordYear(recallYear(year, tick)), pos: keeps.player },
      );
    const shot = async (name: string) => {
      await page.mouse.move(5, height / 2);
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
      await page.screenshot({ path: `base/shots/siege-${name}-${width}.png` });
    };
    await page.goto('/');
    await page.getByRole('radio', { name: 'Fair' }).check();
    await page.locator('#next-war').click();
    await page.locator('#opening button').click();
    expect(await page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.paused())).toBe(
      true,
    );

    await moment(5);
    const marker = page.locator('#siege-marker');
    const panel = page.locator('#court');
    const news = page.locator('#world-news');
    const sally = panel.locator('[data-siege="sally"]');
    await expect(marker).toBeVisible();
    await marker.click();
    await expect(panel.locator('h2')).toHaveText('Walls of Dawn Keep');
    await expect(panel).toContainText('No camp at your walls.');
    await expect(panel).toContainText('Tower 1');
    await expect(sally).toBeVisible();
    await shot('walls');

    const tower = panel.locator('[data-siege-tower="3"] small');
    await moment(937);
    await expect(tower).toHaveText('5 hp');
    await moment(938);
    await expect(tower).toHaveText('Fallen');
    await expect(marker).toContainText('Towers 3/4');

    expect((await moment(947)).siege!.home.camp?.since).toBe(947);
    await expect(marker).toContainText('Gate 97%');
    await expect(marker).toContainText('Camp');
    await expect(panel.locator('h2')).toHaveText('Under siege');
    await expect(panel).toContainText('Veyra’s camp since 15:47 · village income halved.');
    await shot('camp');

    await moment(1033);
    await expect(panel.locator('[data-siege-ladder]')).toBeVisible();
    await expect(panel).toContainText('Enemy Levies climbing · 9/10s');
    await expect(panel).toContainText('Gate 105 / 110');
    await shot('ladder');
    await moment(1034);
    await expect(news).toContainText('Veyra climbed the wall at Dawn Keep.');
    await expect(panel).not.toContainText('Enemy Levies climbing');

    await moment(1054);
    await expect(tower).toHaveText('Rebuild · 30s');
    await moment(1084);
    await expect(tower).toHaveText('100 hp');
    await expect(marker).toContainText('Towers 4/4');
    await moment(1263);
    await expect(panel).toContainText('A ram is at the gate.');
    await expect(panel).toContainText('Rams break the gate');
    await moment(1275);
    await expect(panel).toContainText('2 rams are at the gate.');
    await shot('rams');

    await sally.click();
    await expect(news).toContainText('The garrison sallies from Dawn Keep.');
    await expect(panel).toContainText('Gate 49 / 110 · Open');
    await expect(sally).toHaveText('Sally · 40s');
    await moment(1276);
    await expect(sally).toHaveText('Sally · 39s');
    await expect(marker).toContainText('Sally');
    await shot('sally');
    expect((await moment(1278)).siege!.home.gate.hp).toBe(0);
    await expect(panel).toContainText('Gate 0 / 110 · Broken');
    await expect(news).toContainText('The gate at Dawn Keep is broken.');
    await expect(sally).toBeDisabled();
    await shot('breach');
  });
}
