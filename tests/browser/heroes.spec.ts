import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Senses } from '../../src/brain';
import { baseTrial } from '../../src/brain/trials';
import type { Pos } from '../../src/sim/types';
import { keeps, recallYear, recordYear } from '../../src/sim/year';

type Valley = Window & {
  __NEXT_WAR__: {
    paused(): boolean;
    snapshot(): Senses;
    advance(seconds: number): void;
    replayMoment(data: ReturnType<typeof recordYear>, pos: Pos): void;
  };
};

for (const [width, height] of [
  [1100, 690],
  [1440, 900],
]) {
  test(`the banner, duel, litter, cairn, heir and ransom at ${width}`, async ({ page }) => {
    mkdirSync('base/shots', { recursive: true });
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const shot = async (name: string) => {
      await page.mouse.move(5, height / 2);
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
      await page.screenshot({ path: `base/shots/heroes-${name}-${width}.png` });
    };
    const snapshot = () =>
      page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.snapshot());
    const { year } = baseTrial(3);
    const moment = async (tick: number, pos: Pos, war = year) => {
      const data = recordYear(recallYear(war, tick));
      await page.evaluate(
        ({ data, pos }) => (window as unknown as Valley).__NEXT_WAR__.replayMoment(data, pos),
        { data, pos },
      );
    };
    await page.goto('/');
    await page.getByRole('radio', { name: 'Fair' }).check();
    await page.locator('#next-war').click();
    await page.locator('#opening button').click();
    expect(await page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.paused())).toBe(
      true,
    );
    await page.keyboard.press('1');
    const banner = page.locator('#orders .standard');
    await expect(banner.locator('.effigy')).toBeVisible();
    await page.locator('.banner-orders [data-hero-focus]').click();
    await shot('banner');
    await page.locator('[data-unit="player0"]').click();
    await page.locator('[data-hero="move"]').click();
    await page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.advance(10));
    await expect(banner).toHaveAttribute('data-unit', 'player0');

    const duel = year.news.find((item) => item.hero === 'duel')!;
    const ring = recallYear(year, duel.tick + 1).heroes!.challenges.find(
      (match) => match.ring,
    )!.ring!;
    await moment(duel.tick + 1, ring);
    await expect(page.locator('.hero-cards')).toContainText('Duel');
    await shot('duel');

    const event = (kind: 'wound' | 'death' | 'capture', war = year) =>
      war.news.find((item) => item.hero === kind && item.owner === 'player')!.tick;
    const wound = event('wound');
    const patient = recallYear(year, wound).realms.player.captains!.find(
      (leader) => leader.away?.kind === 'wounded',
    )!.away;
    if (patient?.kind !== 'wounded') throw Error('Missing litter.');
    await moment(wound + 4, {
      x: patient.from.x * 0.75 + keeps.player.x * 0.25,
      z: patient.from.z * 0.75,
    });
    await expect(page.locator('[data-rider="wounded"]')).toContainText('Wounded');
    await shot('litter');
    await page.keyboard.press('k');
    await page.locator('[data-hero="heal"]').click();
    await expect(page.locator('#court')).toContainText('returns in 45s');
    await page.keyboard.press('Escape');

    const succession = baseTrial(19).year;
    const death = event('death', succession);
    const cairn = succession.heroes!.cairns.find((site) => site.side === 'player')!;
    await moment(death, cairn, succession);
    const fallen = page.locator('[data-rider="fallen"]');
    await expect(fallen).toContainText(cairn.name);
    const heir = (await snapshot()).realm.captains!.find(
      (leader) => leader.name === cairn.name,
    )!.away;
    if (heir?.kind !== 'fallen') throw Error('No heir named.');
    await expect(fallen).toContainText(heir.heir.name);
    await shot('fallen');
    await moment(heir.until + 1, cairn, succession);
    await expect(page.locator('#armies')).toContainText(heir.heir.name);
    await shot('heir');

    await moment(event('capture'), keeps.enemy);
    const pay = page.locator('[data-hero="pay"]');
    await expect(pay).toBeDisabled();
    await moment(895, keeps.enemy);
    await expect(pay).toBeEnabled();
    await expect(page.locator('.hero-card').filter({ hasText: 'Dusk Keep' })).toBeVisible();
    await shot('captive');
    await page.keyboard.press('v');
    await expect(page.locator('#hero-terms')).toContainText('Offer 40 gold');
    await page.keyboard.press('Escape');
    await pay.click();
    await expect(pay).toHaveCount(0);
  });
}
