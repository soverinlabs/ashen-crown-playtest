import { mkdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { senses, type Senses } from '../../src/brain';
import { ford, replayYear, river } from '../../src/sim/year';

type WarWindow = typeof window & {
  __NEXT_WAR__: {
    advance(seconds: number): void;
    snapshot(): Senses;
    selected(): string[];
    paused(): boolean;
    slow(): boolean;
    screen(pos: { x: number; z: number }): { x: number; y: number };
    squadScreen(id: string): { x: number; y: number };
  };
};

test('focus cannot scroll the valley and clicks match the tilted field and war map', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#next-war').click();
  await page.waitForFunction(() => !!(window as WarWindow).__NEXT_WAR__);
  await page.locator('#opening button').click();
  await expect(page.locator('#opening')).toHaveCount(0);
  const offset = () =>
    page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('.year')!;
      return [
        root.scrollLeft,
        root.scrollTop,
        window.scrollX,
        window.scrollY,
        root.getBoundingClientRect().left,
      ];
    });
  await page.locator('#towns [data-court=highmere]').evaluate((button) => {
    button.focus();
    button.scrollIntoView();
  });
  await page.keyboard.down('Tab');
  expect(await offset()).toEqual([0, 0, 0, 0, 0]);
  await page.keyboard.up('Tab');
  const project = (pos: { x: number; z: number }) =>
    page.evaluate((target) => (window as WarWindow).__NEXT_WAR__.screen(target), pos);
  const town = await project({ x: -31, z: -18 });
  await page.mouse.click(town.x, town.y - 15);
  await expect(page.locator('#court')).toContainText('Oran');
  await page.locator('#court .dismiss').click();
  await page.keyboard.press('1');
  await page.locator('#oaths [data-court=redreach]').click({ button: 'right' });
  await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.advance(6));
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
  const moths = await page.evaluate(() =>
    (window as WarWindow).__NEXT_WAR__.squadScreen('player1'),
  );
  await page.mouse.move(moths.x, moths.y);
  await expect(page.locator('#scout-note')).toContainText('Bran · Moths · 100 health · Beat Kilns');
  await page.mouse.click(moths.x, moths.y);
  expect(await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.selected())).toEqual([
    'player1',
  ]);
  await expect(page.locator('#scout-note')).toBeHidden();
  await page.locator('[data-army="0"]').click();
  for (const target of [
    { x: -23, z: -5 },
    { x: -13, z: 5 },
  ]) {
    const pixel = await project(target);
    await page.mouse.click(pixel.x, pixel.y);
    const goal = await page.evaluate(
      () => (window as WarWindow).__NEXT_WAR__.snapshot().own[0].goal,
    );
    expect(Math.hypot(goal.x - target.x, goal.z - target.z)).toBeLessThan(0.25);
    await page.locator('#calendar').click();
    await page.waitForTimeout(1100);
  }
  expect(await offset()).toEqual([0, 0, 0, 0, 0]);
});

test('leave a guard, deliver grain and see both spring votes', async ({ page }) => {
  await page.goto('/');
  await page.locator('#next-war').click();
  await page.waitForFunction(() => !!(window as WarWindow).__NEXT_WAR__);
  await page.locator('#opening button').click();
  const advanceTo = (tick: number) =>
    page.evaluate((target) => {
      const game = (window as WarWindow).__NEXT_WAR__;
      game.advance(target - game.snapshot().tick);
    }, tick);
  await page.locator('[data-army="0"]').click();
  await page.locator('#towns [data-court=redreach]').click();
  await page.locator('[data-act=send]').click();
  await expect(page.locator('#year-hint')).toHaveText(/Bran: Redreach is about \d+ seconds away\./);
  await advanceTo(45);
  await page.locator('[data-act=guard]').click();
  expect(await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.selected())).toHaveLength(2);
  await page.locator('#oaths [data-court=elderfen]').click();
  await page.locator('[data-deal=pledge]').click();
  await page.locator('[data-act=send]').click();
  await advanceTo(120);
  const state = await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.snapshot());
  expect(state.realm.kept).toBe(1);
  expect(state.seats[0].guard).toBe('player');
  expect(state.seats[0].oath).toBe('player');
  expect(state.seats[4].oath).toBe('enemy');
  expect(state.seats[1].hearings.player.proof).toContain('mill');
  await expect(page.locator('#year-hint')).toContainText('Redreach');
  await expect(page.locator('#year-hint')).toContainText('Highmere');
  await advanceTo(300);
  await expect(page.locator('#oaths [data-court=elderfen]')).toHaveClass(/player/);
});

test('the first 90 seconds run at normal speed without an oath or a camera jump', async ({
  page,
}) => {
  test.setTimeout(125000);
  await page.goto('/');
  const first = page.locator('.title-copy button').first();
  await expect(first).toHaveAccessibleName('The next war');
  await first.click();
  await page.waitForFunction(() => !!(window as WarWindow).__NEXT_WAR__);
  await page.locator('#opening button').click();
  await expect(page.locator('#opening')).toHaveCount(0);
  const pin = page.locator('#towns [data-court=redreach]');
  await expect(pin).toBeVisible();
  const location = await pin.boundingBox();
  await page.locator('[data-army="0"]').click();
  await page.waitForTimeout(850);
  expect(await pin.boundingBox()).toEqual(location);
  await pin.click();
  await expect(page.locator('#court')).toContainText('road');
  await expect(page.locator('#court button:not(.dismiss)')).toHaveCount(5);
  await expect(page.locator('#court [data-spy=redreach]')).toBeVisible();
  await expect(page.locator('#court [data-deal=assassinate]')).toBeVisible();
  await page.locator('[data-act=send]').click();
  await page.keyboard.press('Space');
  const result = await page.evaluate(async () => {
    const game = (window as WarWindow).__NEXT_WAR__;
    const start = performance.now();
    let current = game.snapshot();
    const bad = () =>
      game.paused() ||
      game.slow() ||
      current.seats.some((seat) => seat.oath !== 'neutral' || seat.since > 0);
    while (current.tick < 90 && !bad()) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      current = game.snapshot();
    }
    return {
      tick: current.tick,
      early: bad(),
      elapsed: performance.now() - start,
      patrol: current.seats[0].hearings.player.proof,
    };
  });
  expect(result.early).toBe(false);
  expect(result.tick).toBeGreaterThanOrEqual(90);
  expect(result.elapsed).toBeGreaterThan(80000);
  expect(result.patrol).toContain('road');
});

test('Bran crosses the winter ice away from either bridge and loses health in the cold', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#next-war').click();
  await page.waitForFunction(() => !!(window as WarWindow).__NEXT_WAR__);
  await page.keyboard.press('Space');
  await page.evaluate(() => {
    const game = (window as WarWindow).__NEXT_WAR__;
    game.advance(960 - game.snapshot().tick);
  });
  await expect(page.locator('#calendar')).toContainText('Winter');
  await page.locator('#calendar').click();
  await page.waitForTimeout(1100);
  await page.locator('[data-army="0"]').click();
  const target = await page.evaluate(() =>
    (window as WarWindow).__NEXT_WAR__.screen({ x: 8, z: -6 }),
  );
  await page.mouse.click(target.x, target.y);
  const crossing = await page.evaluate(() => {
    const game = (window as WarWindow).__NEXT_WAR__;
    game.advance(54);
    for (let step = 0; step < 14; step++) game.advance(1);
    return game.snapshot();
  });
  const lancers = crossing.own.find((unit) => unit.id === 'player2')!;
  expect(lancers.kind).toBe('commander');
  expect(river(lancers)).toBe(true);
  expect(ford(lancers)).toBe(false);
  expect(lancers.hp).toBeLessThan(100);
  await page.locator('[data-act=locate]').click();
  await page.mouse.move(720, 432);
  await page.mouse.wheel(0, -700);
  await page.mouse.move(20, 20);
  await page.waitForTimeout(3300);
  await page.screenshot({ path: 'next/shots/winter-crossing.png' });
  const farBank = await page.evaluate(() => {
    const game = (window as WarWindow).__NEXT_WAR__;
    game.advance(35);
    return game.snapshot().own.filter((unit) => unit.army === 0);
  });
  expect(farBank).toHaveLength(3);
  expect(farBank.every((unit) => unit.x > 2.5)).toBe(true);
});

test('one fast year from the title to a spoil', async ({ page }) => {
  test.setTimeout(90000);
  mkdirSync('next/shots', { recursive: true });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (/\/(courier|council)\/infer/.test(request.url())) errors.push('A model was called.');
  });
  const shot = async (name: string, delay = 350) => {
    await page.waitForTimeout(delay);
    await page.screenshot({ path: `next/shots/${name}.png` });
  };
  const snapshot = () => page.evaluate(() => (window as WarWindow).__NEXT_WAR__.snapshot());
  const advance = (seconds: number) =>
    page.evaluate((time) => (window as WarWindow).__NEXT_WAR__.advance(time), seconds);
  await page.goto('/');
  const next = page.getByRole('button', { name: /The next war/i });
  await expect(next).toBeVisible();
  await shot('title');
  await next.click();
  await page.waitForFunction(() => !!(window as WarWindow).__NEXT_WAR__);
  await page.keyboard.press('Space');
  expect(await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.paused())).toBe(true);
  await page.keyboard.down('Tab');
  expect(await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.slow())).toBe(true);
  await page.keyboard.up('Tab');
  await expect(page.locator('#calendar')).toContainText('Spring');
  await expect(page.locator('#oaths svg')).toHaveCount(5);
  expect((await snapshot()).foes).toHaveLength(0);
  await shot('spring-fog');
  await page.locator('[data-act=help]').click();
  await page.locator('[data-act=shake]').click();
  await expect(page.locator('[data-act=shake]')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('[data-act=close]').click();
  await page.locator('[data-army="0"]').click();
  expect(await page.evaluate(() => (window as WarWindow).__NEXT_WAR__.selected())).toHaveLength(3);
  await page.keyboard.press('p');
  await shot('army-selected', 850);
  await page.locator('#oaths [data-court=glasscourt]').click();
  await page.locator('[data-act=send]').click();
  expect((await snapshot()).own[0].goal.x).toBe(5);
  let fight = await snapshot();
  while (!fight.shots.length && fight.tick < 180) {
    await advance(1);
    fight = await snapshot();
  }
  expect(fight.shots.length).toBeGreaterThan(0);
  expect(fight.foes.length).toBeGreaterThan(0);
  await expect(page.locator('[data-act=fight]')).toContainText('Bran');
  await page.locator('[data-act=fight]').click();
  await expect(page.locator('#year-hint')).toContainText('Bran:');
  await shot('fight', 850);
  await page.keyboard.press('Space');
  const fps = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const start = performance.now();
        let frames = 0;
        function sample(now: number) {
          frames++;
          if (now - start >= 1500) resolve((frames * 1000) / (now - start));
          else requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      }),
  );
  console.log(`Fight view: ${fps.toFixed(1)} frames per second`);
  await writeFile('next/shots/fight-fps.txt', `Fight view: ${fps.toFixed(1)} frames per second\n`);
  await page.keyboard.press('Space');
  await page.locator('#oaths [data-court=redreach]').click();
  await page.locator('[data-deal=gift]').click();
  await expect(page.locator('#court')).toContainText('Oran');
  expect((await snapshot()).seats[0].oath).toBe('neutral');
  await shot('ruler-stand', 850);
  await page.locator('#court .dismiss').click();
  await advance(479 - (await snapshot()).tick);
  await advance(1);
  await expect(page.locator('#rival-word')).toContainText('Queen Veyra');
  await expect(page.locator('#rival-word svg')).toBeVisible();
  await shot('summer');
  await advance(1030 - (await snapshot()).tick);
  await expect(page.locator('#calendar')).toContainText('Winter');
  await shot('winter', 3300);
  await advance(1440);
  expect((await snapshot()).tick).toBe(1440);
  for (let index = 0; index < 5; index++) {
    await expect(page.locator('#thaw h2')).toHaveText((await snapshot()).seats[index].ruler);
    if (index === 2) await shot('council', 1500);
    await page.locator('[data-act=next]').click();
  }
  await expect(page.locator('#thaw h1')).toContainText(/crown/i);
  await expect(page.locator('#thaw .moment')).toContainText('Highmere');
  await expect(page.locator('#thaw [data-spoil] svg')).toHaveCount(3);
  await shot('crowning', 1600);
  const moment = page.locator('#thaw .moment');
  const atThaw = await snapshot();
  await expect(moment).toContainText('Spring 4:21');
  await expect(moment).toContainText('You 0 · Veyra 1');
  await moment.click();
  await expect(moment).toContainText('Spring 4:20');
  await expect(moment).toContainText('No oath · You 0 · Veyra 0');
  await moment.click();
  await expect(moment).toContainText('Spring 4:21');
  expect(await snapshot()).toEqual(atThaw);
  const download = page.waitForEvent('download');
  await page.locator('[data-act=save]').click();
  const replay = await download;
  expect(replay.suggestedFilename()).toContain('next-war');
  expect(await replay.failure()).toBeNull();
  const finished = replayYear(JSON.parse(await readFile(await replay.path(), 'utf8')));
  expect(finished.tick).toBe(1440);
  expect(senses(finished, 'player')).toEqual(await snapshot());
  await page.locator('[data-spoil=seal]').click();
  await expect(page.locator('#thaw p')).toHaveCount(3);
  await page.locator('[data-act=again]').click();
  expect((await snapshot()).realm.word).toBe(4);
  expect(errors).toEqual([]);
});
