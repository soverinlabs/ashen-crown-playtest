import { mkdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Senses } from '../../src/brain';
import type { Pos } from '../../src/sim/types';

type Valley = Window & {
  __NEXT_WAR__: {
    paused(): boolean;
    slow(): boolean;
    snapshot(): Senses;
    screen(pos: Pos): { x: number; y: number };
    squadScreen(id: string): { x: number; y: number };
    advance(seconds: number): void;
  };
};

for (const [width, height] of [
  [1100, 690],
  [1440, 900],
]) {
  test(`Patient first minute, shortcuts and saved chronicle at ${width}`, async ({ page }) => {
    mkdirSync('base/shots', { recursive: true });
    await page.setViewportSize({ width, height });
    const advance = (seconds: number) =>
      page.evaluate(
        (duration) => (window as unknown as Valley).__NEXT_WAR__.advance(duration),
        seconds,
      );
    const press = (key: string) => page.keyboard.press(key);
    await page.goto('/');
    await expect(page.getByRole('radio', { name: 'Fair' })).toBeChecked();
    const pace = page.getByRole('radio', { name: 'Patient' });
    await pace.check();
    await page.reload();
    await expect(pace).toBeChecked();
    await page.locator('#next-war').click();
    await page.locator('#opening button').click();
    await expect(page.locator('#oaths [data-act="parley"]')).toContainText('Veyra · Patient');
    await expect(page.locator('#stores')).toContainText('Her Word');
    const lesson = page.locator('#field-lesson');
    await expect(lesson).toBeVisible();
    await expect(lesson).toContainText('Pick a captain');
    await press('1');
    await expect(lesson).toContainText('Claim a village');
    await advance(12);
    await expect(page.locator('#opening')).toHaveCount(0);
    await expect(lesson).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const game = (window as unknown as Valley).__NEXT_WAR__;
          const info = game.snapshot();
          const box = document.querySelector('#field-lesson')!.getBoundingClientRect();
          const keep = document.querySelector('#towns [data-act="keep"]')!.getBoundingClientRect();
          const points = [
            game.screen({ x: -50, z: 0 }),
            game.screen(info.villages!.find((site) => site.id === 'hazelwick')!),
            ...info.own.filter((unit) => unit.army === 0).map((unit) => game.squadScreen(unit.id)),
          ];
          return (
            (box.right < keep.left ||
              box.left > keep.right ||
              box.bottom < keep.top ||
              box.top > keep.bottom) &&
            points.every(
              (point) =>
                point &&
                (point.x < box.left ||
                  point.x > box.right ||
                  point.y < box.top ||
                  point.y > box.bottom),
            )
          );
        }),
      )
      .toBe(true);
    await page.screenshot({ path: `base/shots/first-minute-${width}.png` });
    const panel = page.locator('#court');
    for (const [key, name] of [
      ['r', 'Realm'],
      ['a', 'Army'],
      ['c', 'Courts'],
    ]) {
      await press(key);
      await expect(panel.locator('h2')).toHaveText(name);
      await press(key);
      await expect(panel).toBeHidden();
      await press(key);
      await press('Escape');
      await expect(panel).toBeHidden();
      await expect(lesson).toContainText('Claim a village');
    }
    await press('Escape');
    await expect(lesson).toBeHidden();
    await press('v');
    await expect(page.locator('#bargain')).toBeVisible();
    await press('k');
    await expect(page.locator('#parley')).toBeHidden();
    await expect(panel).toContainText('Dawn Keep');
    await press('i');
    await expect(panel).toContainText('What we know');
    await press('?');
    await expect(panel).toContainText('Keys & panels');
    await press('PageDown');
    expect(await panel.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
    await press('PageUp');
    await press('ArrowDown');
    expect(await panel.evaluate((node) => node.scrollTop)).toBe(42);
    await press('ArrowUp');
    expect(await panel.evaluate((node) => node.scrollTop)).toBe(0);
    await press('Escape');
    await expect(panel).toBeHidden();
    for (const key of ['2', '3', '1']) {
      await press(key);
      await expect(page.locator(`[data-army="${Number(key) - 1}"]`)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    }
    for (const [key, stance] of [
      ['p', 'press'],
      ['f', 'back'],
      ['h', 'hold'],
    ]) {
      await press(key);
      await expect(page.locator(`[data-stance="${stance}"]`)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    }
    await press('Space');
    await page.keyboard.down('Tab');
    expect(await page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.slow())).toBe(true);
    await page.keyboard.up('Tab');
    await press('Space');
    await expect(page.locator('#calendar')).toContainText('Paused');
    if (width !== 1440) return;

    await page.locator('#oaths [data-court="elderfen"]').click();
    await panel.locator('[data-deal="pledge"]').click();
    await press('c');
    await expect(panel.locator('h2')).toHaveText('Courts');
    const hint = page.locator('#year-hint');
    await expect(hint).toContainText('Elderfen');
    const message = (await hint.boundingBox())!;
    expect(message.x + message.width).toBeLessThan((await panel.boundingBox())!.x);
    await page.screenshot({ path: 'base/shots/ledger-message-1440.png' });
    await press('Escape');
    await advance(1440);
    const report = page.locator('#thaw .war-report');
    await expect(report).toBeVisible();
    const read = () =>
      report.evaluate((node) => ({
        summary: node.querySelector('.war-summary')!.textContent,
        marks: Array.from(node.querySelectorAll('.war-mark'), (mark) =>
          mark.getAttribute('aria-label'),
        ),
        charts: node.querySelector('.war-charts')!.innerHTML,
        result: node.querySelector('h1')!.textContent,
      }));
    const original = await read();
    const downloading = page.waitForEvent('download');
    await report.getByRole('button', { name: 'Save replay' }).click();
    const download = await downloading;
    const file = await download.path();
    expect(JSON.parse(readFileSync(file, 'utf8')).options.pace).toBe('Patient');
    await report.getByRole('button', { name: 'Title screen' }).click();
    await page.getByRole('button', { name: 'Chronicle', exact: true }).click();
    await page.getByLabel('Open saved replay').setInputFiles(file);
    await expect(page.getByRole('dialog', { name: 'Saved war' })).toBeVisible();
    expect(await read()).toEqual(original);
  });

  test(`field lessons, live ledgers and the war’s chronicle at ${width}`, async ({ page }) => {
    mkdirSync('base/shots', { recursive: true });
    await page.setViewportSize({ width, height });
    const shot = (name: string) => page.screenshot({ path: `base/shots/${name}-${width}.png` });
    const advance = (seconds: number) =>
      page.evaluate(
        (duration) => (window as unknown as Valley).__NEXT_WAR__.advance(duration),
        seconds,
      );
    await page.goto('/');
    await expect(page.locator('.title-description')).toHaveText(
      'Hold more oaths than Veyra at the thaw, take her keep, or reforge the crown in winter.',
    );
    await page.locator('#next-war').click();
    await expect(page.locator('#opening')).toBeVisible();
    const lesson = page.locator('#field-lesson');
    await expect(lesson).toBeHidden();
    await page.keyboard.press('Space');
    await expect(lesson).toContainText('Pick a captain');
    await expect(page.locator('#opening')).toHaveCount(0);
    await shot('lesson');
    await lesson.getByRole('button').click();
    await expect(lesson).toBeHidden();
    await page.keyboard.press('?');
    await expect(page.locator('#court')).toContainText('R Realm');
    await expect(page.locator('#court')).toContainText(
      'From 16:00, hold all three for 60 seconds to win.',
    );
    await page.keyboard.press('Escape');
    await page.keyboard.press('1');
    const wood = await page.evaluate(() => {
      const game = (window as unknown as Valley).__NEXT_WAR__;
      return game.screen(game.snapshot().villages!.find((site) => site.id === 'hazelwick')!);
    });
    await page.mouse.click(wood.x, wood.y);
    await page.locator('#court [data-act="send"]').click();
    await page.locator('#calendar').click();
    await advance(90);
    await page.waitForTimeout(650);
    const keep = await page.locator('#towns [data-act="keep"]').boundingBox();
    const calls = await page.locator('#requests').boundingBox();
    expect(keep && calls && calls.y + calls.height < keep.y).toBeTruthy();
    const dispatches = await page.locator('#world-line').boundingBox();
    expect(dispatches!.y + dispatches!.height).toBeLessThanOrEqual(calls!.y);
    expect(await page.locator('#ledger-tabs button').allInnerTexts()).toEqual([
      'Realm',
      'Army',
      'Courts',
      'L · Relics',
    ]);
    for (const [key, name, detail] of [
      ['r', 'Realm', 'Income per minute'],
      ['a', 'Army', 'Bran'],
      ['c', 'Courts', 'Glasscourt'],
    ]) {
      if (key === 'a') await page.getByRole('button', { name, exact: true }).click();
      else await page.keyboard.press(key);
      const panel = page.locator('#court.ledger');
      await expect(panel.locator('h2')).toHaveText(name);
      await expect(panel).toContainText(detail);
      await expect(page.locator(`[data-ledger="${name}"]`)).toHaveAttribute('aria-pressed', 'true');
      expect(await panel.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
      await shot(`ledger-${key}`);
      if (key === 'r') {
        const before = await panel.innerText();
        await advance(5);
        expect(await panel.innerText()).not.toBe(before);
      }
    }
    await page.keyboard.press('c');
    await expect(page.locator('#court')).toBeHidden();
    await page.keyboard.press('k');
    await page.locator('[data-build="market"]').click();
    await page.keyboard.press('1');
    await page.locator('[data-act="raise"]').click();
    await page.locator('[data-raise="scout"]').click();
    await advance(1150 - 95);
    await page.keyboard.press('k');
    await page.locator('[data-spy="keep"]').click();
    await advance(20);
    await page.keyboard.press('a');
    const late = await page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.snapshot());
    expect(late.world?.blizzard && late.world.wagon).toBeTruthy();
    expect(late.realm.keep!.built).toContain('market');
    expect(late.knowledge?.spy).toBeTruthy();
    await shot('late-war');
    await page.keyboard.press('Space');
    const worst = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let previous = 0,
            slowest = 0,
            frames = 0;
          function sample(time: number) {
            if (previous) slowest = Math.max(slowest, time - previous);
            previous = time;
            if (++frames === 121) resolve(slowest);
            else requestAnimationFrame(sample);
          }
          requestAnimationFrame(sample);
        }),
    );
    console.log(`Late war ${width}×${height}, slowest of 120 frames: ${worst.toFixed(2)} ms`);
    expect(await page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.paused())).toBe(
      false,
    );
    await page.keyboard.press('Space');
    await advance(1440);
    const report = page.locator('#thaw .war-report');
    await expect(report).toContainText('What decided it');
    await expect(report).toContainText('Captains’ fates');
    await expect(report.locator('.fate')).toHaveCount(6);
    await expect(report.locator('polyline')).toHaveCount(4);
    const mark = report.locator('.war-mark.oath').first();
    await mark.hover();
    await expect(report.locator('output')).toHaveText((await mark.getAttribute('title'))!);
    await shot('war-chronicle');
    await report.locator('[data-act="next"]').click();
    await expect(page.locator('#thaw .witness')).toBeVisible();
  });
}

test('the Chronicle carries a finished war to the next muster', async ({ page }) => {
  mkdirSync('base/shots', { recursive: true });
  await page.goto('/');
  const start = page.getByRole('button', { name: 'The next war', exact: true });
  await start.click();
  await page.waitForFunction(() => !!(window as unknown as Valley).__NEXT_WAR__);
  await page.keyboard.press('Space');
  await page.locator('[data-army="0"]').click();
  await page.locator('[data-act="raise"]').click();
  await page.locator('[data-raise="scout"]').click();
  await page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.advance(1440));
  await page.getByRole('button', { name: 'Title screen' }).click();
  await page.getByRole('button', { name: /Chronicle/ }).click();
  const history = page.getByRole('dialog', { name: 'Chronicle' });
  const previous = history.getByRole('radio', { name: /24:00 · Veyra won · Oaths at the thaw/ });
  await expect(previous).toBeChecked();
  await expect(history).toContainText(/· \d{1,2}:\d{2} · (You|Veyra) won/);
  await history.getByRole('radio', { name: /No memory/ }).check();
  await previous.check();
  await page.screenshot({ path: 'base/shots/chronicle.png' });
  await history.getByRole('button', { name: 'Return to title' }).click();
  await start.click();
  await page.locator('#opening button').click();
  const card = page.getByRole('dialog', { name: 'The realm remembers' });
  await expect(card).toBeVisible();
  await expect(card).toContainText('Veyra: “You opened with Scouts');
  await expect(card).toContainText('Market');
  await expect(card).not.toContainText('0 favor.');
  await page.keyboard.press('k');
  await expect(page.locator('#court')).toBeHidden();
  await expect(page.locator('#calendar')).toContainText('Paused');
  expect(
    await page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.snapshot().tick),
  ).toBe(0);
  await page.screenshot({ path: 'base/shots/realm-remembers.png' });
  await card.getByRole('button').click();
  await page.keyboard.press('k');
  await expect(page.locator('#court')).toBeVisible();
});

test('raise Scouts, spy on Dusk Keep and read the first rumour', async ({ page }) => {
  mkdirSync('base/shots', { recursive: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'The next war', exact: true }).click();
  await page.waitForFunction(() => !!(window as unknown as Valley).__NEXT_WAR__);
  await page.keyboard.press('Space');
  const advance = (seconds: number) =>
    page.evaluate((duration) => {
      const game = (window as unknown as Valley).__NEXT_WAR__;
      game.advance(duration);
      return game.snapshot();
    }, seconds);
  const panel = page.locator('#court');
  await page.locator('[data-army="0"]').click();
  await page.locator('[data-act="raise"]').click();
  const scout = page.locator('[data-raise="scout"]');
  await expect(scout).toContainText('25 gold · 5 food');
  await expect(scout.locator('i')).toBeVisible();
  await page.screenshot({ path: 'base/shots/scout-dock.png' });
  await scout.click();
  await expect(page.locator('#orders .squads')).toContainText('Scouts');
  await page.keyboard.press('k');
  await panel.locator('[data-spy="keep"]').click();
  await expect(panel).toContainText('Spy travelling to Dusk Keep · 30s');
  const info = await advance(30);
  expect(info.own.some((unit) => unit.kind === 'scout')).toBe(true);
  const report = panel.locator('.spy-report');
  for (const text of [
    'Spy report · 60s',
    'Stores:',
    'Buildings:',
    'Under way:',
    'Rusk →',
    'Edda →',
    'Valen →',
  ])
    await expect(report).toContainText(text);
  await page.screenshot({ path: 'base/shots/spy-report.png' });
  await advance(90);
  await expect(report).toHaveCount(0);
  await expect(page.locator('#rumour')).toContainText('Rumour · Veyra');
  await page.keyboard.press('i');
  await expect(panel).toContainText('What we know');
  await expect(panel.locator('.rumoured')).toContainText('rumoured · 2:00');
  await expect(panel).toContainText('spied · 1:29');
  await page.screenshot({ path: 'base/shots/what-we-know.png' });
  await page.keyboard.press('i');
  await expect(panel).toBeHidden();
  await page.locator('#oaths [data-court="redreach"]').click();
  await panel.locator('[data-spy="redreach"]').click();
  await expect(panel).toContainText('Spy travelling to Redreach');
});

test('reward Bran, scout Valen and sway him when he wavers', async ({ page }) => {
  mkdirSync('base/shots', { recursive: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'The next war', exact: true }).click();
  await page.waitForFunction(() => !!(window as unknown as Valley).__NEXT_WAR__);
  await page.keyboard.press('Space');
  await expect(page.locator('#calendar')).toContainText('Paused');
  const advanceTo = (tick: number) =>
    page.evaluate((target) => {
      const game = (window as unknown as Valley).__NEXT_WAR__;
      game.advance(target - game.snapshot().tick);
      return game.snapshot();
    }, tick);
  const reward = page.locator('[data-reward="0"]');
  const meter = page.getByLabel('Bran loyalty');
  await expect(meter).toHaveAttribute('value', '6');
  await reward.click();
  await expect(meter).toHaveAttribute('value', '7');
  await expect(reward).toBeDisabled();
  await expect(reward).toContainText('90s');
  await expect(page.locator('#stores')).toContainText('70Gold');
  await page.screenshot({ path: 'base/shots/loyalty-reward.png' });
  for (const army of [0, 2, 1]) {
    await page.locator(`[data-army="${army}"]`).click();
    const place = army === 1 ? 'glasscourt' : 'highmere';
    await page.locator(`#oaths [data-court="${place}"]`).click({ button: 'right' });
  }
  await page.locator('#calendar').click();
  const scout = await advanceTo(58);
  expect(scout.foes[0].captain).toMatchObject({ name: 'Valen', mood: 'steady' });
  expect(scout.foes[0].captain).not.toHaveProperty('loyalty');
  await expect(page.locator('[data-sway]')).toHaveCount(0);
  await page.waitForTimeout(600);
  const spot = await page.evaluate(
    (id) => (window as unknown as Valley).__NEXT_WAR__.squadScreen(id),
    scout.foes[0].id,
  );
  await page.mouse.move(spot.x, spot.y);
  await expect(page.locator('#scout-note')).toContainText(/Valen.*steady/);
  await page.screenshot({ path: 'base/shots/loyalty-steady.png' });
  await page.mouse.move(1, 1);
  const before = await advanceTo(178);
  expect(before.foes.some((unit) => unit.captain?.mood === 'wavering')).toBe(true);
  expect(before.foes.find((unit) => unit.captain?.name === 'Valen')?.captain).toMatchObject({
    mood: 'wavering',
    fleeing: false,
  });
  const sway = page.locator('[data-sway="2"]');
  await expect(sway).toContainText('Sway Valen · wavering');
  await expect(sway).toBeEnabled();
  await page.screenshot({ path: 'base/shots/loyalty-wavering.png' });
  await sway.click();
  await expect(sway).toHaveCount(0);
  const after = await page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.snapshot());
  expect(after.realm.gold).toBe(before.realm.gold - 80);
  expect(after.realm.word).toBe(before.realm.word - 2);
  expect(after.foes.find((unit) => unit.captain?.name === 'Valen')?.captain?.aside).toBe(true);
  await expect(page.locator('#world-news')).toContainText('swayed Valen');
  await page.screenshot({ path: 'base/shots/loyalty-aside.png' });
});

test('parley with Veyra: two prices, a counterparty offer and a guarded crossing', async ({
  page,
}) => {
  mkdirSync('base/shots', { recursive: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'The next war', exact: true }).click();
  await page.waitForFunction(() => !!(window as unknown as Valley).__NEXT_WAR__);
  await page.keyboard.press('Space');
  await expect(page.locator('#calendar')).toContainText('Paused');
  const advance = (seconds: number) =>
    page.evaluate(
      (seconds) => (window as unknown as Valley).__NEXT_WAR__.advance(seconds),
      seconds,
    );
  const shot = (name: string) => page.screenshot({ path: `base/shots/parley-${name}.png` });
  const veyra = page.locator('#oaths [data-act="parley"]');
  const form = page.locator('#bargain');
  const send = page.locator('#send-offer');
  const reply = page.locator('#parley-reply');
  await veyra.click();
  for (const term of ['trade', 'share', 'truce']) {
    await form.locator(`[data-term="${term}"]`).click();
    await expect(form.locator('[aria-pressed="true"]')).toHaveAttribute('data-term', term);
    await expect(form.locator('[data-choice]:visible')).toHaveAttribute('data-choice', term);
  }
  await form.getByRole('button', { name: 'Trade', exact: true }).click();
  await expect(form).toContainText('Give 20 timber for 10 gold');
  await send.click();
  await expect(reply).toContainText('accepted the trade. I can use the timber');
  await expect(send).toBeDisabled();
  await shot('accepted');
  await page.keyboard.press('Escape');
  await advance(16);
  const card = page.locator('#incoming');
  await expect(card).toContainText('19s');
  await expect(card).toContainText('Veyra: Highmere');
  await shot('incoming');
  await card.getByRole('button', { name: 'Accept' }).click();
  await expect(card).toBeHidden();
  await expect(veyra).toContainText('Share 120s');
  await page.locator('[data-army="0"]').click();
  await page.locator('#oaths [data-court="highmere"]').click({ button: 'right' });
  const warning = page.locator('#break-terms');
  await expect(warning).toContainText('1 Word and 2 favor');
  await shot('warning');
  await warning.getByRole('button', { name: 'Keep terms' }).click();
  await advance(29);
  await page.keyboard.press('v');
  await expect(form).toBeVisible();
  await page.locator('#give-resource').selectOption('food');
  await page.locator('#give-amount').selectOption('10');
  await page.locator('#get-amount').selectOption('20');
  await send.click();
  await expect(reply).toContainText(/declined the trade.*food short at today’s prices/);
  await shot('declined');
});

test('watch the road, the bandit warning and the passing weather', async ({ page }) => {
  mkdirSync('base/shots', { recursive: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'The next war', exact: true }).click();
  await page.waitForFunction(() => !!(window as unknown as Valley).__NEXT_WAR__);
  await page.keyboard.press('Space');
  await page.locator('#calendar').click();
  const line = page.locator('#world-line');
  const news = page.locator('#world-news');
  const advanceTo = (tick: number) =>
    page.evaluate((end) => {
      const game = (window as unknown as Valley).__NEXT_WAR__;
      game.advance(end - game.snapshot().tick);
      return game.snapshot().world!;
    }, tick);
  const shot = async (name: string) => {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `base/shots/${name}.png` });
  };
  const early = await advanceTo(90);
  await expect(line).toBeVisible();
  await expect(line).toContainText('Caravan: Redreach → Saltmere in 0:30');
  await expect(news).toContainText('Stay within 6');
  expect(early.wagon).toBeNull();
  await shot('caravan-warning');
  for (const [width, height] of [
    [1100, 690],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    const hold = await page.evaluate(() => {
      const game = (window as unknown as Valley).__NEXT_WAR__;
      return game.screen(game.snapshot().world!.hold);
    });
    const box = await line.boundingBox();
    expect(box!.x + box!.width).toBeLessThan(hold.x - 55);
    expect((await page.locator('#year-hint').boundingBox())!.x).toBeGreaterThan(hold.x + 55);
    await shot(`hold-${width}`);
  }
  const departure = await advanceTo(120);
  const road = await advanceTo(141);
  expect(road.wagon!.x).toBeGreaterThan(departure.wagon!.x + 10);
  await expect(line).toContainText('Caravan on the road');
  await shot('caravan-travelling');
  const rain = (await advanceTo(170)).rain!;
  expect(rain.place).toBe('south');
  await expect(line).toContainText('Rain');
  await shot('rain-south');
  expect((await advanceTo(rain.end - 15)).rain).toEqual(rain);
  await shot('rain-north');
  expect((await advanceTo(rain.end)).rain).toBeNull();
  expect((await advanceTo(510)).raid).toBeNull();
  const warning = await advanceTo(870);
  expect(warning.raid?.start).toBe(900);
  await expect(news).toContainText('Bandit raid on Ryefold in 30s.');
  await expect(news).toContainText(/Bandit raid on .+ in 30s/);
  await shot('bandit-warning');
  expect((await advanceTo(900)).raid?.units).toHaveLength(2);
  await expect(news).toContainText('Bandits ride for Ryefold');
  expect((await advanceTo(923)).raid).toBeNull();
  await expect(news).toContainText('Bandits burned Ryefold');
  expect((await advanceTo(1160)).blizzard).toBeTruthy();
  await expect(line).toContainText('Blizzard');
  await shot('blizzard');
  expect((await advanceTo(1230)).raid?.start).toBe(1260);
  expect((await advanceTo(1261)).raid?.units).toHaveLength(2);
  await shot('bandit-party');
});

test('claim and improve a village in The next war', async ({ page }) => {
  mkdirSync('base/shots', { recursive: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'The next war', exact: true }).click();
  await page.waitForFunction(() => !!(window as unknown as Valley).__NEXT_WAR__);
  await page.keyboard.press('Space');
  const stores = page.locator('#stores');
  await expect(stores).toContainText('30Timber');
  await expect(stores).toContainText('20Stone');
  const site = await page.evaluate(() => {
    const game = (window as unknown as Valley).__NEXT_WAR__;
    const village = game.snapshot().villages!.find((place) => place.id === 'hazelwick')!;
    return { ...game.screen(village), name: village.name };
  });
  const advance = (seconds: number) =>
    page.evaluate((ticks) => {
      (window as unknown as Valley).__NEXT_WAR__.advance(ticks);
    }, seconds);
  const card = page.locator('#court');
  const improve = card.getByRole('button', { name: /Improve/ });
  await page.mouse.move(site.x, site.y);
  await expect(card).toContainText(site.name);
  await page.mouse.click(site.x, site.y);
  await page.mouse.move(40, 80);
  for (const text of [
    'Redreach',
    'wood',
    'Level 1',
    'Owner: Nobody',
    'Spring 5',
    'Summer 5',
    'Winter 5',
    'Claim this village first',
  ])
    await expect(card).toContainText(text);
  await expect(improve).toBeDisabled();
  await page.screenshot({ path: 'base/shots/village.png' });
  await page.locator('[data-army="0"]').click();
  await page.mouse.click(site.x, site.y);
  await card.getByRole('button', { name: /Send to hold/ }).click();
  await advance(20);
  await expect(card).toContainText('Claiming');
  await page.screenshot({ path: 'base/shots/claim.png' });
  await advance(20);
  await expect(card).toContainText('Owner: You');
  await expect(improve).toContainText('30 timber · 15 stone');
  await improve.click();
  await expect(card).toContainText('Level 2');
  await expect(card).toContainText('Spring 7');
  await expect(card).not.toContainText('Spring 7.5');
  await expect(improve).toBeDisabled();
  await expect(stores).toContainText('5Stone');
  await page.screenshot({ path: 'base/shots/improved.png' });
  await page.locator('#calendar').click();
  await page.waitForTimeout(1100);
  await page.screenshot({ path: 'base/shots/valley.png' });
});

test('build at Dawn Keep, recruit Kilns and trade at the market', async ({ page }) => {
  mkdirSync('base/shots', { recursive: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'The next war', exact: true }).click();
  await page.waitForFunction(() => !!(window as unknown as Valley).__NEXT_WAR__);
  await page.keyboard.press('Space');
  const panel = page.locator('#court');
  const snapshot = () => page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.snapshot());
  const advance = (seconds: number) =>
    page.evaluate((ticks) => {
      (window as unknown as Valley).__NEXT_WAR__.advance(ticks);
    }, seconds);
  const clickSite = async (id: string) => {
    const pos = await page.evaluate((place) => {
      const game = (window as unknown as Valley).__NEXT_WAR__;
      return game.screen(
        place === 'keep'
          ? { x: -50, z: 0 }
          : game.snapshot().villages!.find((site) => site.id === place)!,
      );
    }, id);
    await page.mouse.click(pos.x, pos.y);
  };
  await clickSite('keep');
  await expect(panel).toContainText('Dawn Keep');
  const yard = panel.locator('[data-build="kilnYard"]');
  await expect(yard).toBeDisabled();
  await expect(panel).toContainText('Short of timber');
  for (const [army, id] of [
    [0, 'hazelwick'],
    [2, 'greycut'],
  ] as const) {
    await page.locator(`[data-army="${army}"]`).click();
    await clickSite(id);
    await panel.getByRole('button', { name: /Send to hold/ }).click();
  }
  await advance(75);
  await page.keyboard.press('k');
  await yard.click();
  await advance(15);
  await expect(panel.getByRole('progressbar')).toHaveAttribute('value', '15');
  await page.screenshot({ path: 'base/shots/scaffold.png' });
  await advance(15);
  await expect(yard).toContainText('Built');
  await page.screenshot({ path: 'base/shots/kiln-yard.png' });
  await page.locator('[data-army="0"]').click();
  await page.locator('[data-act="raise"]').click();
  const before = (await snapshot()).own.filter((unit) => unit.kind === 'kiln').length;
  await page.locator('[data-raise="kiln"]').click();
  expect((await snapshot()).own.filter((unit) => unit.kind === 'kiln')).toHaveLength(before + 1);
  await advance(105);
  await page.keyboard.press('k');
  await panel.locator('[data-build="market"]').click();
  await advance(40);
  await panel.getByRole('button', { name: 'Market', exact: true }).click();
  const sale = panel.locator('[data-give="gold"][data-get="timber"]');
  const start = await snapshot();
  await sale.click();
  const after = await snapshot();
  expect(after.realm.gold).toBe(start.realm.gold - 20);
  expect(after.realm.timber!).toBeGreaterThan(start.realm.timber!);
  await expect(sale).toBeDisabled();
  await expect(panel).toContainText('Trade again in 5s');
  await page.screenshot({ path: 'base/shots/market.png' });
});

test('muster Levies in Hazelwick, train Archers and earn a veteran at Elderfen', async ({
  page,
}) => {
  mkdirSync('base/shots', { recursive: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'The next war', exact: true }).click();
  await page.waitForFunction(() => !!(window as unknown as Valley).__NEXT_WAR__);
  await page.keyboard.press('Space');
  const panel = page.locator('#court');
  const bran = page.locator('[data-army="0"]');
  const nessa = page.locator('[data-army="1"]');
  const snapshot = () => page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.snapshot());
  const advanceTo = (tick: number) =>
    page.evaluate((end) => {
      const game = (window as unknown as Valley).__NEXT_WAR__;
      game.advance(end - game.snapshot().tick);
    }, tick);
  const site = (await snapshot()).villages!.find((village) => village.id === 'hazelwick')!;
  const pos = await page.evaluate(
    (point) => (window as unknown as Valley).__NEXT_WAR__.screen(point),
    site,
  );
  await bran.click();
  await page.mouse.click(pos.x, pos.y);
  await panel.getByRole('button', { name: /Send to hold/ }).click();
  await advanceTo(40);
  await panel.locator('[data-act="improve"]').click();
  await nessa.click();
  await panel.locator('[data-raise="levy"]').click();
  expect((await snapshot()).own.find((unit) => unit.kind === 'levy')).toMatchObject({
    army: 1,
    x: site.x,
    z: site.z,
  });
  await page.screenshot({ path: 'base/shots/levies.png' });
  await bran.click();
  await page.locator('#oaths [data-court="elderfen"]').click({ button: 'right' });
  await advanceTo(135);
  await page.keyboard.press('k');
  await panel.locator('[data-build="fletcher"]').click();
  await expect(panel).toContainText('Fletcher · Building · 25s');
  await page.screenshot({ path: 'base/shots/fletcher.png' });
  await advanceTo(160);
  await nessa.click();
  await page.locator('[data-act="raise"]').click();
  await expect(page.locator('#orders [data-raise]')).toHaveCount(8);
  await expect(page.locator('[data-raise="ram"]')).toBeDisabled();
  for (const [width, height] of [
    [1100, 690],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    const dock = page.locator('#orders .raise');
    const buttons = dock.locator('[data-raise]');
    for (const button of await buttons.all()) await expect(button).toBeInViewport({ ratio: 1 });
    expect(
      await dock.evaluate(
        (node) => node.scrollWidth <= node.clientWidth && node.scrollHeight <= node.clientHeight,
      ),
    ).toBe(true);
    expect(
      await buttons.evaluateAll(
        (nodes) => new Set(nodes.map((node) => node.getBoundingClientRect().top)).size,
      ),
    ).toBe(width === 1100 ? 1 : 2);
    await page.screenshot({ path: `base/shots/recruits-${width}.png` });
  }
  await page.locator('[data-raise="archer"]').click();
  expect((await snapshot()).own.some((unit) => unit.army === 1 && unit.kind === 'archer')).toBe(
    true,
  );
  await expect(page.locator('#orders .squads')).toContainText('Archers');
  await page.screenshot({ path: 'base/shots/archers.png' });
  await advanceTo(300);
  await bran.click();
  await page.locator('#oaths [data-court="redreach"]').click({ button: 'right' });
  await advanceTo(480);
  await page.locator('#oaths [data-court="elderfen"]').click({ button: 'right' });
  await advanceTo(560);
  await expect(bran).toContainText(/Veteran · \d+\/41 XP · Shield/);
  await expect(page.locator('#year-hint')).toContainText('Bran became Veteran');
  await expect(page.locator('#year-hint')).toContainText('Shield');
  await page.screenshot({ path: 'base/shots/veteran.png' });
});

test('read Glasscourt’s rivalry and answer the alarm at Fenacre', async ({ page }) => {
  mkdirSync('base/shots', { recursive: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'The next war', exact: true }).click();
  await page.waitForFunction(() => !!(window as unknown as Valley).__NEXT_WAR__);
  await page.keyboard.press('Space');
  const advanceTo = (tick: number) =>
    page.evaluate((end) => {
      const game = (window as unknown as Valley).__NEXT_WAR__;
      game.advance(end - game.snapshot().tick);
    }, tick);
  const glass = page.locator('#oaths [data-court="glasscourt"]');
  const card = page.locator('#court');
  await expect(page.locator('#oaths .rivalry')).toHaveCount(4);
  await expect(glass.locator('.rivalry')).toHaveText('⚔');
  await glass.click();
  await expect(card).toContainText('Market trades buy 10% more');
  await expect(card).toContainText('⚔ Elderfen: lose 1 favor there per 3 gained here');
  await expect(card).toContainText('Summer & winter tribute: 50 gold');
  await page.screenshot({ path: 'base/shots/rivalries.png' });
  await card.locator('[data-deal="gift"]').click();
  await expect(page.locator('#year-hint')).toContainText('I resent favors to Glasscourt');
  await page.locator('[data-army="1"]').click();
  await advanceTo(60);
  await page.locator('#oaths [data-court="saltmere"]').click();
  await card.locator('[data-defend="chalkwell"]').click();
  await advanceTo(141);
  await glass.click();
  await expect(card).toContainText('Defend Fenacre · 60s');
  await page.screenshot({ path: 'base/shots/defend.png' });
  await card.locator('[data-defend="fenacre"]').click();
  await advanceTo(158);
  await glass.click();
  await expect(card.locator('.court-memory')).toContainText('You defended Fenacre');
  await expect(card.locator('[data-defend="fenacre"]')).toHaveCount(0);
  await page.screenshot({ path: 'base/shots/defended.png' });
});
