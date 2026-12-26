import { expect, test, type Page } from '@playwright/test';
import type { Senses } from '../../src/brain';

type DemoWindow = typeof window & {
  __NEXT_WAR__: { advance(seconds: number): void; snapshot(): Senses; paused(): boolean };
};

function advance(page: Page, tick: number) {
  return page.evaluate((target) => {
    const game = (window as DemoWindow).__NEXT_WAR__;
    game.advance(target - game.snapshot().tick);
    return game.snapshot();
  }, tick);
}

async function start(page: Page, answers: string[]) {
  const requests: unknown[] = [];
  const voices: { speaker: string; text: string }[] = [];
  await page.route(/^http:\/\/127\.0\.0\.1:518[345]\//, (route) => {
    const request = route.request();
    if (request.url().endsWith('/v1/she')) {
      expect(request.method()).toBe('POST');
      requests.push(request.postDataJSON());
      const content = answers.shift();
      return content
        ? route.fulfill({ json: { choices: [{ message: { content } }] } })
        : route.abort();
    }
    if (request.url().endsWith('5185/health'))
      return route.fulfill({ json: { status: 'ok', voices: { veyra: true } } });
    if (request.url().endsWith('/speak')) voices.push(request.postDataJSON());
    return route.abort();
  });
  await page.goto('/?demo=1');
  await page.waitForFunction(() => !!(window as DemoWindow).__NEXT_WAR__);
  if (!(await page.evaluate(() => (window as DemoWindow).__NEXT_WAR__.paused())))
    await page.keyboard.press('Space');
  await advance(page, 1);
  return { requests, voices };
}

test('read, change and confirm against the live plan; show the source and remember the read', async ({
  page,
}, info) => {
  const { requests, voices } = await start(page, [
    'she friends highmere\nend',
    'she force highmere\nend',
  ]);
  const dialog = page.getByRole('dialog', { name: 'What is Veyra doing?' });
  const words = 'she’s buying off Taren';
  const revision = 'She’s taking Highmere by force';
  await page.keyboard.press('n');
  await expect(dialog.getByRole('textbox')).toHaveValue('');
  await dialog.getByRole('textbox').fill(words);
  await dialog.getByRole('textbox').press('Enter');
  await expect(dialog).toContainText('You think she is winning friends at Highmere.');
  expect(requests).toEqual([{ messages: [{ role: 'user', content: words }] }]);
  expect((await advance(page, 1)).realm.word).toBe(2);
  await dialog.getByText('Change').click();
  await dialog.getByRole('textbox').fill(revision);
  await dialog.getByText('Read my words').click();
  await expect(dialog).toContainText('taking ground by force at Highmere');
  await page.screenshot({ path: info.outputPath('council-preview.png') });
  await dialog.getByText('Tell the council').click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#year-hint')).toContainText('You read Veyra');
  await expect(page.locator('#year-hint')).toContainText('+2 favor');
  await expect(page.locator('#name-plan')).toBeDisabled();
  const state = await advance(page, 1);
  expect(state.realm.word).toBe(3);
  expect(state.foes.length).toBeGreaterThan(0);
  await expect
    .poll(() =>
      voices.some((line) => line.speaker === 'veyra' && line.text.includes('read me well')),
    )
    .toBe(true);
  await page.keyboard.press('b');
  const entry = page.locator('#brain-council');
  await expect(entry).toContainText(revision);
  await expect(entry).toContainText('by force at Highmere');
  await expect(entry).toContainText(/Model · \d+ ms/);
  await page.screenshot({ path: info.outputPath('council-verdict.png') });
  await advance(page, 480);
  await expect(page.locator('#name-plan')).toBeEnabled();
  await advance(page, 1440);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('ashen.veyra.v1')!).timesRead),
  ).toBe(1);
});

test('offline buttons still preview and confirm; a miss goes to the Veyra voice queue', async ({
  page,
}, info) => {
  const { voices } = await start(page, []);
  await page.getByRole('button', { name: 'Name her plan' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('She’s coming for my keep');
  await dialog.getByText('Read my words').click();
  await expect(dialog).toContainText('No clear reading');
  await expect(dialog.locator('[data-focus]')).toHaveCount(5);
  await dialog.getByText('Highmere', { exact: true }).click();
  await dialog.getByText('Buying friends', { exact: true }).click();
  await expect(dialog).toContainText('winning friends at Highmere');
  await page.screenshot({ path: info.outputPath('council-buttons.png') });
  await dialog.getByText('My keep', { exact: true }).click();
  await dialog.getByText('Highmere', { exact: true }).click();
  await expect(dialog.locator('output')).toHaveText('You think she is coming for your keep.');
  await dialog.getByText('Tell the council').click();
  await expect(page.locator('#year-hint')).toContainText('Wrong.');
  await expect(page.locator('#rival-word')).toContainText('You see shadows');
  await expect
    .poll(() => voices)
    .toContainEqual({ speaker: 'veyra', text: 'You see shadows, not me.' });
  await page.keyboard.press('b');
  await expect(page.locator('#brain-council')).toContainText(/Buttons · \d+ ms/);
  expect((await advance(page, 1)).realm.word).toBe(2);
});

test('a question or invalid reply offers buttons without spending the reading', async ({
  page,
}) => {
  await start(page, ['ask Which court?\nend', 'she force\nend\nextra']);
  await page.keyboard.press('n');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').fill('She wants that court');
  await dialog.getByText('Read my words').click();
  await expect(dialog.locator('output')).toHaveText('Which court?');
  await expect(dialog.getByText('Tell the council')).toBeHidden();
  await dialog.getByText('Change').click();
  await dialog.getByText('Read my words').click();
  await expect(dialog).toContainText('No clear reading');
  await dialog.getByText('By force').click();
  await dialog.getByText('Redreach', { exact: true }).click();
  await dialog.getByText('Tell the council').click();
  await expect(page.locator('#year-hint')).toContainText('Half right');
  await expect(page.locator('#name-plan')).toContainText('30s');
});
