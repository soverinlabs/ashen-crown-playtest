import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Senses } from '../../src/brain';

type Valley = Window & {
  __NEXT_WAR__: { snapshot(): Senses; advance(seconds: number): void; paused(): boolean };
};

for (const [width, height] of [
  [1100, 690],
  [1440, 900],
]) {
  test(`Search the wilds and reforge the crown at ${width}`, async ({ page }) => {
    mkdirSync('base/shots', { recursive: true });
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const press = (key: string) => page.keyboard.press(key);
    const snapshot = () =>
      page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.snapshot());
    const advance = (seconds: number) =>
      page.evaluate(
        (duration) => (window as unknown as Valley).__NEXT_WAR__.advance(duration),
        seconds,
      );
    const shot = async (name: string) => {
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      await page.screenshot({ path: `base/shots/relics-${name}-${width}.png` });
    };
    await page.goto('/');
    await page.locator('#next-war').click();
    await page.locator('#opening button').click();
    await expect(page.locator('#opening')).toHaveCount(0);
    await page.locator('#calendar').click();
    await press('l');
    const panel = page.locator('#court');
    await expect(panel.locator('h2')).toHaveText('Relics');
    await expect(panel.getByText('Unexplored', { exact: false })).toHaveCount(10);
    await expect(panel.locator('[data-ruin]')).toHaveCount(10);
    await expect(panel).toContainText('Warden’s Aegis');
    await shot('unexplored');
    await press('Escape');
    for (const [captain, site] of [
      ['1', 0],
      ['2', 2],
      ['3', 9],
    ]) {
      await press(String(captain));
      await press('l');
      await panel.locator(`[data-search="${site}"]`).click();
      await expect(panel).toBeHidden();
    }
    await advance(32);
    await press('l');
    await expect(panel).toContainText('2 tomb guards');
    await panel.locator('[data-ruin="0"]').click();
    await shot('guards');
    await advance(40);
    const view = (await snapshot()).relics!;
    expect(view.sites[2]).toMatchObject({ known: true, found: true });
    expect(view.sites[0].guards).toHaveLength(0);
    expect(view.items.find((item) => item.id === 'dawn')?.holder?.name).toBe('Nessa');
    await expect(page.locator('[data-army="1"] .relic-badge')).toHaveAttribute(
      'title',
      /Road Map.*Dawn shard/,
    );
    await expect(page.locator('[data-army="1"] .rank')).toHaveAttribute(
      'title',
      'Found the Dawn shard · +3 XP',
    );
    await press('l');
    await panel.locator('[data-ruin="2"]').click();
    await shot('beam');
    await advance(32);
    await expect(page.locator('#reforging')).toHaveText('The crown can be reforged from 16:00');
    await press('l');
    await expect(panel).toContainText('Yours · Bran');
    await expect(panel).toContainText('Searched · Road Map');
    await press('Escape');
    for (const key of ['1', 'f', '2', 'f', '3', 'f', 'f']) await press(key);
    await advance(855);
    await expect(page.locator('#reforging')).toHaveText('The crown can be reforged from 16:00');
    await advance(31);
    await expect(page.locator('#reforging')).toHaveText('You win in 30s');
    await shot('reforging');
    await advance(30);
    expect(await snapshot()).toMatchObject({ winner: 'player', end: 'crown', tick: 1020 });
    await expect(page.locator('#thaw')).toContainText('You reforged the Ashen Crown');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save replay' }).click();
    const file = await (await download).path();
    await page.getByRole('button', { name: 'Title screen' }).click();
    await page.getByRole('button', { name: 'Chronicle', exact: true }).click();
    await expect(
      page.getByRole('radio', { name: /17:00 · You won · Crown reforged/ }),
    ).toBeChecked();
    await page.getByLabel('Open saved replay').setInputFiles(file);
    await expect(page.getByRole('dialog', { name: 'Saved war' })).toContainText(
      'You reforged the Ashen Crown',
    );
  });
}
