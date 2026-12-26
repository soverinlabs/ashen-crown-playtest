import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Senses } from '../../src/brain';
import type { Pos } from '../../src/sim/types';

type Valley = Window & {
  __NEXT_WAR__: {
    paused(): boolean;
    snapshot(): Senses;
    screen(pos: Pos): { x: number; y: number };
    advance(seconds: number): void;
  };
};

for (const [width, height] of [
  [1100, 690],
  [1440, 900],
]) {
  test(`the Ashen rise, blight, sealing and winter at ${width}`, async ({ page }) => {
    mkdirSync('base/shots', { recursive: true });
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const advance = (until: number) =>
      page.evaluate((tick) => {
        const game = (window as unknown as Valley).__NEXT_WAR__;
        game.advance(tick - game.snapshot().tick);
        return game.snapshot();
      }, until);
    const screen = (pos: Pos) =>
      page.evaluate((place) => (window as unknown as Valley).__NEXT_WAR__.screen(place), pos);
    const shot = async (name: string) => {
      await page.mouse.move(5, height / 2);
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
      await page.screenshot({ path: `base/shots/ashen-${name}-${width}.png` });
    };
    await page.goto('/');
    await page.getByRole('radio', { name: 'Fair' }).check();
    await page.locator('#next-war').click();
    await page.locator('#opening button').click();
    expect(await page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.paused())).toBe(
      true,
    );
    await advance(260);
    await page.keyboard.press('1');
    const marker = page.locator('#ash-marker');
    const news = page.locator('#world-news');
    await marker.click();
    await page.locator('[data-tomb="0"]').click();
    await page.keyboard.press('Escape');
    await expect
      .poll(async () => Math.abs((await screen({ x: -16, z: 36 })).x - width / 2))
      .toBeLessThan(3);
    const watch = await screen({ x: -27, z: 36 });
    await page.mouse.click(watch.x, watch.y, { button: 'right' });
    const stir = await advance(300);
    expect(stir.own[0].goal.z).toBeGreaterThan(35);
    await expect(news).toContainText('The barrows stir.');
    await shot('stirring');
    const wake = await advance(360);
    expect(wake.ashen!.bands).toHaveLength(1);
    await expect(marker).toContainText('2 bands');
    await expect(news).toContainText('Ash wraiths leave the south barrow for Slateford · 0:40');
    await shot('departure');
    await advance(380);
    await marker.click();
    await page.locator('[data-seal="0"]').click();
    const sealing = await advance(393);
    expect(sealing.ashen!.barrows[0].seconds).toBeGreaterThan(0);
    await marker.click();
    await expect(page.locator('[data-tomb="0"]')).toContainText('Sealing');
    await shot('sealing');
    const blight = await advance(420);
    expect(blight.ashen!.barrows[0].seals).toBe(1);
    await page.locator('[data-ash-site="slateford"]').click();
    await expect(page.locator('#court')).toContainText('Blighted');
    await shot('blighted');
    await advance(460);
    await expect(page.locator('#court')).toContainText('Fallen · no yield');
    await shot('fallen');
    await page.keyboard.press('v');
    await expect(page.locator('#ash-terms')).toContainText('Truce against the Ashen');
    await page.keyboard.press('Escape');
    await advance(930);
    await expect(news).toContainText('Ash storm in 30s');
    const winter = await advance(960);
    expect(winter.tick).toBe(960);
    await expect(news).toContainText('Sight halved');
    await shot('storm');
  });
}
