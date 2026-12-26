import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Senses } from '../../src/brain';

type Valley = Window & {
  __NEXT_WAR__: { snapshot(): Senses; advance(seconds: number): void };
};

for (const [width, height] of [
  [1100, 690],
  [1440, 900],
]) {
  test(`living courts: natures, a pact, a feud and a caught assassin at ${width}`, async ({
    page,
  }) => {
    mkdirSync('base/shots', { recursive: true });
    await page.setViewportSize({ width, height });
    const snapshot = () =>
      page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.snapshot());
    const advanceTo = async (tick: number) => {
      const now = (await snapshot()).tick;
      if (tick > now)
        await page.evaluate(
          (seconds) => (window as unknown as Valley).__NEXT_WAR__.advance(seconds),
          tick - now,
        );
      return snapshot();
    };
    const panel = page.locator('#court');
    const card = async (court: string) => {
      await page.keyboard.press('Escape');
      await page.locator(`#oaths [data-court="${court}"]`).click();
      await expect(panel.locator('.house-card')).toBeVisible();
    };
    await page.goto('/');
    await page.locator('#next-war').click();
    await page.locator('#opening button').click();

    // Every ruler has two traits, an age and an heir, on the card and in the Courts ledger.
    const start = await advanceTo(2);
    for (const court of Object.values(start.houses!.courts)) {
      expect(court.traits).toHaveLength(2);
      expect(court.age).toBeGreaterThan(0);
    }
    await card('redreach');
    await expect(panel.locator('.house-nature')).toContainText(/age \d+/);
    await expect(panel.locator('.house-nature small')).toContainText('Heir');
    await page.screenshot({ path: `base/shots/houses-card-${width}.png` });

    // Watch the war: a marriage pact and a feud come, each shown on the courts' cards.
    const name = (id: string) => start.seats.find((seat) => seat.id === id)!.name;
    let info = start;
    while (!info.houses!.pacts.enemy && !info.houses!.pacts.player && info.tick < 1200)
      info = await advanceTo(info.tick + 10);
    const pact = info.houses!.pacts.enemy ?? info.houses!.pacts.player!;
    await card(pact.place);
    await expect(panel.locator('.house-pact')).toContainText(/Pact with (Veyra|you) · \d+s/);
    await page.screenshot({ path: `base/shots/houses-pact-${width}.png` });

    while (!info.houses!.feud && info.tick < 1200) info = await advanceTo(info.tick + 10);
    const feud = info.houses!.feud!;
    expect(feud.begun).toBe(false);
    expect(
      info.news.some((line) =>
        line.text.startsWith(`Feud declared: ${name(feud.a)} against ${name(feud.b)}`),
      ),
    ).toBe(true);
    await card(feud.a);
    await expect(panel.locator('.house-feud')).toContainText(`Feud with ${name(feud.b)} · starts`);
    info = await advanceTo(feud.start + 5);
    expect(info.houses!.feud?.begun).toBe(true);
    await card(feud.b);
    await expect(panel.locator('.house-feud')).toContainText(`Feud with ${name(feud.a)} · ends`);
    expect(
      Object.values(info.houses!.courts).some((court) =>
        court.levies.some((levy) => levy.stance === 'feud'),
      ),
    ).toBe(true);
    await page.keyboard.press('Escape');
    await page.screenshot({ path: `base/shots/houses-feud-${width}.png` });
    info = await advanceTo(feud.end);
    expect(
      info.news.some((line) =>
        new RegExp(`^(${name(feud.a)}|${name(feud.b)}) won the feud against`).test(line.text),
      ),
    ).toBe(true);

    // An assassin: caught in public at a cost, or the ruler dies and the court mourns.
    const target = start.seats.find((seat) => !info.houses!.courts[seat.id].mourning)!;
    await card(target.id);
    const gold = info.realm.gold;
    if (gold >= 80) {
      await panel.locator('[data-deal="assassinate"]').click();
      expect((await snapshot()).realm.gold).toBe(gold - 80);
      info = await advanceTo(info.tick + 47);
      const told = info.news.map((line) => line.text).join(' ');
      expect(told).not.toMatch(/\bYou loses\b|undefined/);
      if (told.includes(`Assassin caught at ${target.name}`))
        expect(told).toContain(`Assassin caught at ${target.name}. You lose 2 Word and 4 favor`);
      else {
        expect(info.houses!.courts[target.id].mourning).toBe(true);
        await card(target.id);
        await expect(panel.locator('.house-mourn')).toBeVisible();
      }
    }

    await page.keyboard.press('c');
    await expect(panel.locator('.house-ledger').first()).toContainText(/age \d+ · heir \d+/);
    await page.screenshot({ path: `base/shots/houses-ledger-${width}.png` });
  });
}
