import { expect, test } from '@playwright/test';
import type { Senses } from '../../src/brain';

type WarWindow = typeof window & {
  __NEXT_WAR__: { advance(seconds: number): void; snapshot(): Senses };
};

test('a vague order is heard three ways: Bran and Tove press, Nessa holds, each answers', async ({
  page,
}, info) => {
  await page.route('http://127.0.0.1:5183/**', (route) =>
    route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: {
        choices: [{ message: { content: 'everyone engage glasscourt start=now until=done\nend' } }],
      },
    }),
  );
  await page.goto('/?say=1');
  await page.locator('#next-war').click();
  await page.waitForFunction(() => !!(window as WarWindow).__NEXT_WAR__);
  await page.locator('[data-act=pause]').click();
  const panel = page.locator('#say');
  await panel.getByRole('checkbox').check();
  await panel.getByRole('textbox').fill('Everyone, keep them busy at Glasscourt.');
  await panel.getByRole('button', { name: 'Read' }).click();
  const output = panel.locator('output');
  await expect(output).toContainText('Bran, his own way: charge Glasscourt');
  await expect(output).toContainText('Nessa, her own way: hold Glasscourt');
  await expect(output).toContainText('Tove, his own way: press on to Glasscourt');
  await page.screenshot({ path: info.outputPath('engage-reading.png') });
  await panel.getByRole('button', { name: 'Give', exact: true }).click();
  await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.advance(1));
  const log = panel.getByRole('log');
  for (const captain of ['Bran', 'Nessa', 'Tove']) await expect(log).toContainText(`${captain}: `);
  await expect(log).not.toContainText('Pressing on to');
  const own = await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.snapshot().own);
  const stances = [0, 1, 2].map((army) => [
    ...new Set(own.filter((unit) => unit.army === army).map((unit) => unit.stance)),
  ]);
  expect(stances).toEqual([['press'], ['hold'], ['press']]);
  await page.screenshot({ path: info.outputPath('engage-replies.png') });
});
