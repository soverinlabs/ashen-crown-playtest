import { expect, test, type Page } from '@playwright/test';
import type { Senses } from '../../src/brain';

type WarWindow = typeof window & {
  __NEXT_WAR__: { advance(seconds: number): void; snapshot(): Senses };
};

const firstOrder = 'Bran, take Redreach';
const branPlan = 'bran press redreach start=now until=done\nend';
const question = 'Which crossing should we hold?';
const spoken = 'Your gift means my people will eat tonight.';

async function servers(page: Page, reader: boolean, voices: boolean, wait?: Promise<void>) {
  await page.route('http://127.0.0.1:5184/**', (route) => {
    if (!voices) return route.abort();
    if (route.request().url().endsWith('/health')) return route.fulfill({ json: { status: 'ok' } });
    return route.fulfill({ json: { choices: [{ message: { content: spoken } }] } });
  });
  await page.route('http://127.0.0.1:5183/**', async (route) => {
    if (!reader) return route.abort();
    if (route.request().url().endsWith('/health')) return route.fulfill({ json: { status: 'ok' } });
    const words = route.request().postDataJSON().messages[1].content;
    await wait;
    const content = words === firstOrder ? branPlan : `ask ${question}\nend`;
    await route.fulfill({ json: { choices: [{ message: { content } }] } });
  });
}

async function pause(page: Page) {
  await page.waitForFunction(() => !!(window as WarWindow).__NEXT_WAR__);
  await page.keyboard.press('Space');
}

function advanceTo(page: Page, tick: number) {
  return page.evaluate((target) => {
    const game = (window as WarWindow).__NEXT_WAR__;
    game.advance(target - game.snapshot().tick);
    return game.snapshot();
  }, tick);
}

async function gift(page: Page) {
  await advanceTo(page, 10);
  await page.locator('#oaths [data-court="elderfen"]').click();
  await page.locator('#court [data-deal="gift"]').click();
}

test('read before giving, watch Bran march, then rephrase without replacing his plan', async ({
  page,
}, info) => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await servers(page, true, true, wait);
  await page.goto('/');
  const demo = page.getByRole('button', { name: 'Play the demo' });
  await expect(demo).toBeVisible();
  await page.screenshot({ path: info.outputPath('demo-title.png') });
  await demo.click();
  await pause(page);
  const panel = page.locator('#say');
  const input = panel.getByRole('textbox');
  const meaning = panel.locator('output');
  await expect(page.locator('#event-strip')).toHaveCount(1);
  await expect(panel.locator('aside .online')).toHaveCount(2);
  await expect(panel.locator('aside')).toContainText('small models trained on simulated wars');
  await expect(panel.getByRole('checkbox')).not.toBeChecked();
  await expect(panel.locator('nav button')).toHaveCount(3);
  await panel.getByRole('button', { name: firstOrder }).click();
  await expect(input).toHaveValue(firstOrder);
  await input.press('Enter');
  await expect(meaning).toHaveText('Bran, Nessa and Tove are listening…');
  await input.press('Enter');
  await page.screenshot({ path: info.outputPath('demo-listening.png') });
  release();
  await expect(meaning).toHaveText('Bran and his company: press on to Redreach');
  await expect(panel.locator('li')).toHaveCount(0);
  await expect(panel.locator('nav')).toBeVisible();
  await page.screenshot({ path: info.outputPath('demo-meaning.png') });
  const before = await advanceTo(page, 5);
  await input.press('Enter');
  await expect(panel.locator('nav')).toBeHidden();
  const after = await advanceTo(page, 15);
  const bran = before.own.find((unit) => unit.army === 0)!;
  const moved = after.own.find((unit) => unit.id === bran.id)!;
  const town = after.seats.find((seat) => seat.id === 'redreach')!;
  expect(Math.hypot(moved.x - town.x, moved.z - town.z)).toBeLessThan(
    Math.hypot(bran.x - town.x, bran.z - town.z),
  );
  await expect(panel.getByRole('log')).toContainText('Bran: Pressing on to Redreach.');
  await page.screenshot({ path: info.outputPath('demo-march.png') });

  await input.fill('Hold the crossing');
  await input.press('Enter');
  await expect(meaning).toHaveText(`The captains ask: ${question}`);
  await expect(input).toHaveValue('Hold the crossing');
  await expect(page.locator('#say-give')).toBeDisabled();
  await input.press('Enter');
  await advanceTo(page, 16);
  await expect(panel.locator('li')).toContainText('Redreach');
  await page.screenshot({ path: info.outputPath('demo-question.png') });
  await input.fill(firstOrder);
  await input.press('Enter');
  await expect(meaning).toContainText('Redreach');
  await panel.getByRole('checkbox', { name: 'Plan language' }).check();
  await expect(input).toHaveValue(branPlan);
  await panel.getByRole('checkbox').uncheck();
  await expect(input).toHaveValue(firstOrder);
  await page.locator('#say-stop').click();
  await expect(panel.locator('nav')).toBeHidden();
});

test('direct demo link with both servers down keeps written lines and playable starters', async ({
  page,
}, info) => {
  await servers(page, false, false);
  await page.goto('/?demo=1');
  await pause(page);
  const panel = page.locator('#say');
  await expect(panel.locator('output')).toContainText('Plan reader offline');
  await expect(panel.getByRole('checkbox')).toBeChecked();
  await expect(panel.getByRole('checkbox')).toBeDisabled();
  await expect(panel.locator('aside .online')).toHaveCount(0);
  await gift(page);
  await advanceTo(page, 11);
  await expect(page.locator('#year-hint')).toHaveText(
    'The gift arrived. A deed must earn the oath.',
  );
  await expect(page.locator('.spoken')).toHaveCount(0);
  await panel.getByRole('button', { name: firstOrder }).click();
  await expect(panel.getByRole('textbox')).toHaveValue(branPlan);
  await page.screenshot({ path: info.outputPath('demo-offline.png') });
  await page.locator('#say-give').click();
  await advanceTo(page, 13);
  await expect(panel.getByRole('log')).toContainText('Bran: Pressing on to Redreach.');
});

test('voices work independently and unused starters expire at two minutes of war', async ({
  page,
}) => {
  await servers(page, false, true);
  await page.goto('/?demo=1');
  await pause(page);
  await expect(page.locator('#demo-voices')).toHaveClass('online');
  await expect(page.locator('#say output')).toContainText('Plan reader offline');
  await gift(page);
  await expect(page.locator('#year-hint')).toContainText(spoken);
  await advanceTo(page, 119);
  await expect(page.locator('#say nav')).toBeVisible();
  await advanceTo(page, 120);
  await expect(page.locator('#say nav')).toBeHidden();
});

test('English stays available without voices and editing invalidates the previous reading', async ({
  page,
}) => {
  await servers(page, true, false);
  await page.goto('/?demo=1');
  await pause(page);
  await expect(page.locator('#demo-reader')).toHaveClass('online');
  await expect(page.locator('#demo-voices')).toHaveAttribute('aria-label', /offline/);
  const input = page.locator('#say-input');
  await input.fill(firstOrder);
  await input.press('Enter');
  await expect(page.locator('#say-give')).toHaveText('Give');
  await input.fill('Which way?');
  await input.press('Enter');
  await expect(page.locator('#say output')).toContainText(question);
  await input.press('Enter');
  await advanceTo(page, 8);
  await expect(page.locator('#say li')).toHaveCount(0);
  await expect(page.locator('#say nav')).toBeVisible();
});
