import type { Senses } from '../../src/brain';

type WarWindow = typeof window & {
  __NEXT_WAR__: {
    advance(seconds: number): void;
    snapshot(): Senses;
    selected(): string[];
    squadScreen(id: string): { x: number; y: number };
  };
};

if (process.env.VITEST) {
  const { test } = await import('vitest');
  test.skip('Run the plan panel in Playwright with npm run test:browser -- plan2.test.ts');
} else {
  const { test, expect } = await import('@playwright/test');

  test('the normal next war has no plan panel', async ({ page }) => {
    await page.goto('/');
    await page.locator('#next-war').click();
    await expect(page.locator('.year')).toBeVisible();
    await expect(page.locator('#say')).toHaveCount(0);
  });

  test('offline plan preview, both word signals, field picking and stop', async ({
    page,
  }, info) => {
    await page.route('http://127.0.0.1:5183/**', (route) => route.abort());
    await page.goto('/?say=1');
    await page.locator('#next-war').click();
    await page.waitForFunction(() => !!(window as WarWindow).__NEXT_WAR__);
    await page.locator('#opening button').click();
    await page.keyboard.press('1');
    await page.locator('#oaths [data-court=redreach]').click({ button: 'right' });
    await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.advance(6));
    await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
    const panel = page.locator('#say');
    const input = panel.getByRole('textbox');
    const advance = () => page.evaluate(() => (window as WarWindow).__NEXT_WAR__.advance(1));
    await expect(panel).toContainText('offline');
    await expect(panel.getByRole('checkbox')).toBeDisabled();
    const position = await page.evaluate(() => {
      const canvas = document.querySelector('.year canvas')!.getBoundingClientRect();
      const squad = (window as WarWindow).__NEXT_WAR__.squadScreen('player1');
      return {
        x: canvas.left + (squad.x * canvas.width) / innerWidth,
        y: canvas.top + (squad.y * canvas.height) / innerHeight,
        overlap: canvas.bottom - document.querySelector('#say')!.getBoundingClientRect().top,
      };
    });
    expect(position.overlap).toBeLessThan(1);
    await page.mouse.click(position.x, position.y);
    expect(await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.selected())).toEqual([
      'player1',
    ]);
    await input.fill('not a plan');
    await expect(panel.locator('output')).toHaveText('Not in plan language 2.1: "not a plan"');
    await expect(page.locator('#say-give')).toBeDisabled();
    await input.fill(
      'nessa hold north_crossing start=my_word until=my_word\nwe recruit lancers start=next until=done\nend',
    );
    await expect(panel.locator('output')).toContainText('hold the north crossing');
    await page.locator('#say-give').click();
    await advance();
    await expect(panel.locator('ol')).toContainText('waiting');
    await page.locator('#say-word').click();
    await advance();
    await expect(panel.getByRole('log')).toContainText('Nessa: Holding the north crossing.');
    await page.screenshot({ path: info.outputPath('plan-running.png') });
    await input.fill('go');
    await input.press('Enter');
    await advance();
    await expect(panel.locator('li').last()).toContainText('done');
    const own = await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.snapshot().own);
    expect(own).toHaveLength(10);
    expect(own.at(-1)?.kind).toBe('commander');
    expect(own[3].goal).toEqual({ x: 0, z: -14 });
    await input.fill('we recruit lancers start=now until=never');
    await page.locator('#say-give').click();
    await page.locator('#say-stop').click();
    await advance();
    await expect(panel.locator('li')).toHaveCount(0);
    expect(
      await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.snapshot().own),
    ).toHaveLength(10);
  });

  test('English is opt-in and the player sees the reading before giving it', async ({ page }) => {
    await page.route('http://127.0.0.1:5183/**', (route) =>
      route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        json: { choices: [{ message: { content: 'bran hold home start=now until=never\nend' } }] },
      }),
    );
    await page.goto('/?say=1');
    await page.locator('#next-war').click();
    const panel = page.locator('#say');
    await panel.getByRole('checkbox').check();
    await panel.getByRole('textbox').fill('Bran, hold our keep.');
    await panel.getByRole('button', { name: 'Read' }).click();
    await expect(panel.locator('output')).toContainText('hold our keep');
    await expect(panel.locator('li')).toHaveCount(0);
    await panel.getByRole('button', { name: 'Give', exact: true }).click();
    await expect(panel.locator('li')).toContainText('hold our keep');
  });
}
