import { expect, test, type Page } from '@playwright/test';
import type { Senses } from '../../src/brain';

type GameWindow = typeof window & {
  __NEXT_WAR__: { advance(seconds: number): void; snapshot(): Senses; paused(): boolean };
};

const gift = 'Your gift means my people will eat tonight.';
const words = 'Bran, take Redreach';

function silence() {
  const data = Buffer.alloc(44 + 1600);
  data.write('RIFF');
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(8000, 24);
  data.writeUInt32LE(16000, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(data.length - 44, 40);
  return data;
}

async function servers(page: Page) {
  const spoken: { speaker: string; text: string }[] = [];
  for (const port of [5183, 5184, 5185]) {
    await page.route(`http://127.0.0.1:${port}/**`, (route) => {
      const request = route.request();
      if (request.url().endsWith('/health'))
        return route.fulfill({
          json: { status: 'ok', engine: 'kokoro-82m', voices: { veyra: true } },
        });
      if (request.url().endsWith('/speak')) {
        spoken.push(request.postDataJSON());
        return route.fulfill({ contentType: 'audio/wav', body: silence() });
      }
      const content =
        port === 5183
          ? 'bran press redreach start=now until=done\nend'
          : request.postDataJSON().messages[0].content.includes('gift_sent')
            ? gift
            : '';
      return route.fulfill({ json: { choices: [{ message: { content } }] } });
    });
  }
  return spoken;
}

async function pause(page: Page) {
  await page.waitForFunction(() => !!(window as GameWindow).__NEXT_WAR__);
  if (!(await page.evaluate(() => (window as GameWindow).__NEXT_WAR__.paused())))
    await page.keyboard.press('Space');
}

function advance(page: Page, tick: number) {
  return page.evaluate((target) => {
    const game = (window as GameWindow).__NEXT_WAR__;
    game.advance(target - game.snapshot().tick);
    return game.snapshot();
  }, tick);
}

test('a real read, a voiced guess and a rewritten court remark appear in the live brain', async ({
  page,
}, info) => {
  const spoken = await servers(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Play the demo' }).click();
  await pause(page);
  await expect(page.locator('#demo-aloud')).toHaveClass('online');
  const panel = page.locator('#brain');
  await expect(panel).toBeHidden();
  await advance(page, 1);
  await expect
    .poll(() => spoken.some((line) => line.speaker === 'veyra' && line.text.includes('Redreach')))
    .toBe(true);
  await page.locator('#say-input').fill(words);
  await page.locator('#say-input').press('Enter');
  await expect(page.locator('#say-give')).toHaveText('Give');
  await page.locator('#say-give').click();
  await advance(page, 10);
  await expect
    .poll(() => spoken)
    .toContainEqual({ speaker: 'bran', text: 'Pressing on to Redreach.' });
  await page.locator('#oaths [data-court="elderfen"]').click();
  await page.locator('#court [data-deal="gift"]').click();
  await expect(page.locator('#year-hint')).toContainText(gift);
  await expect.poll(() => spoken).toContainEqual({ speaker: 'elderfen', text: gift });
  await page.keyboard.press('b');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText(words);
  await expect(panel).toContainText(/1 step · \d+ ms · on this device/);
  await expect(panel).toContainText('Veyra thinks: you want Redreach');
  await expect(panel).toContainText('unsure');
  await expect(panel).toContainText(`Queen Ilyen: “${gift}”`);
  await expect(panel).toContainText(/Spoken by the model · \d+ ms/);
  await expect(panel).toContainText('Internet: not used this war');
  expect(await page.evaluate(() => (window as GameWindow).__NEXT_WAR__.paused())).toBe(true);
  await page.screenshot({ path: info.outputPath('brain-court.png') });
  await page.locator('#brain-toggle').click();
  await expect(panel).toBeHidden();
  const toggle = page.getByRole('button', { name: 'Voices', exact: true });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  const count = spoken.length;
  await page.locator('#oaths [data-court="redreach"]').click();
  await advance(page, 1440);
  await expect(page.locator('#thaw .witness')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Play the demo' }).click();
  await pause(page);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#demo-aloud')).toHaveClass('online');
  await advance(page, 10);
  await page.locator('#oaths [data-court="elderfen"]').click();
  await page.locator('#court [data-deal="gift"]').click();
  await expect(page.locator('#year-hint')).toContainText(gift);
  expect(spoken).toHaveLength(count);
});

test('a direct link waits for a click and the crown speaks only the current witness', async ({
  page,
}, info) => {
  const spoken = await servers(page);
  await page.goto('/?demo=1');
  await pause(page);
  await advance(page, 1);
  await page.keyboard.press('b');
  await expect(page.locator('#brain-mind')).toContainText('Redreach');
  expect(spoken).toHaveLength(0);
  await page.locator('#brain-toggle').click();
  await expect.poll(() => spoken[0]?.speaker).toBe('veyra');
  const final = await advance(page, 1440);
  for (const [index, seat] of final.seats.entries()) {
    const text = await page.locator('#thaw .witness p').innerText();
    await expect.poll(() => spoken[index + 1]).toEqual({ speaker: seat.id, text });
    expect(spoken).toHaveLength(index + 2);
    await page.locator('#thaw [data-act="next"]').click();
  }
  await page.locator('#brain-toggle').click();
  await expect(page.locator('#brain-ending')).toHaveText(
    /Replay checked|not replay checked|No clear turning point/,
  );
  await expect(page.locator('#brain-voices')).toContainText('Narrator');
  await expect(page.locator('#brain-voices')).toContainText('Kokoro voice model on this device');
  await page.screenshot({ path: info.outputPath('brain-ending.png') });
});
