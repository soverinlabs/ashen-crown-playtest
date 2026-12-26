import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { Senses } from '../../src/brain';
import type { Pos } from '../../src/sim/types';
import { issue, newYear, recordYear, stepYear, type Year } from '../../src/sim/year';

type Valley = Window & {
  __NEXT_WAR__: {
    snapshot(): Senses;
    replayMoment(data: ReturnType<typeof recordYear>, pos: Pos): void;
    paused(): boolean;
  };
};

function march(year: Year, id: string, pos: Pos) {
  const squad = year.units.find((unit) => unit.id === id)!;
  expect(issue(year, squad.side, { type: 'field', ids: [id], stance: 'hold', pos })).toBeNull();
}

for (const [width, height] of [
  [1100, 690],
  [1440, 900],
]) {
  test(`Fire, ash, high water, ice and the field of the fallen at ${width}`, async ({ page }) => {
    mkdirSync('base/shots', { recursive: true });
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const snapshot = () =>
      page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.snapshot());
    const moment = (year: Year, tick: number, pos: Pos) =>
      page.evaluate(
        ({ data, pos }) => (window as unknown as Valley).__NEXT_WAR__.replayMoment(data, pos),
        { data: recordYear(stepYear(year, tick - year.tick)), pos },
      );
    const shot = async (name: string) => {
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      await page.screenshot({ path: `base/shots/land-${name}-${width}.png` });
      expect(errors).toEqual([]);
    };
    await page.goto('/');
    await page.locator('#next-war').click();
    await page.locator('#opening button').click();
    await expect(page.locator('#opening')).toHaveCount(0);
    if (!(await page.evaluate(() => (window as unknown as Valley).__NEXT_WAR__.paused())))
      await page.keyboard.press('Space');
    const year = newYear(17, null, 9);
    const wood = { x: -33, z: 11 };
    march(year, 'player0', wood);
    await moment(year, 491, wood);
    await page.keyboard.press('1');
    await page.getByRole('button', { name: 'Set West Wood alight' }).click();
    await expect(page.locator('#world-news')).toContainText('West Wood');
    expect(issue(year, 'player', { type: 'ignite', id: 'player0', wood: 0 })).toBeNull();
    await moment(year, 515, wood);
    expect((await snapshot()).land!.fires[0]?.radius).toBeGreaterThan(5);
    await shot('burning');
    await moment(year, 551, wood);
    expect((await snapshot()).land!.fires[0]?.ash).toBe(true);
    await shot('ash');

    const river = { x: -1, z: 1 };
    march(year, 'player0', river);
    await moment(year, 628, river);
    await expect(page.locator('#world-news')).toContainText('River floods');
    await moment(year, 677, river);
    expect((await snapshot()).own[0]).toMatchObject(river);
    await moment(year, 678, { x: -2.5, z: 7 });
    expect((await snapshot()).own[0]).toMatchObject({ x: -2.5, z: 7 });
    await shot('flood');

    const ice = { x: -1, z: -7 };
    stepYear(year, 900 - year.tick);
    for (let index = 0; index < 6; index++) march(year, `player${index}`, ice);
    await moment(year, 981, ice);
    const warning = await snapshot();
    expect(warning.land!.crack!.start - warning.tick).toBe(3);
    await shot('cracking');
    await moment(year, 984, ice);
    expect((await snapshot()).land!.swept.length).toBe(6);
    await shot('water');

    const battle = newYear(17, null, 9);
    const field = { x: -13, z: 4 };
    for (const unit of battle.units) if (unit.side === 'enemy') march(battle, unit.id, field);
    stepYear(battle, 55);
    for (const unit of battle.units) if (unit.side === 'player') march(battle, unit.id, field);
    await moment(battle, 108, field);
    expect((await snapshot()).land!.fields.some((site) => site.x === -13)).toBe(true);
    expect((await snapshot()).land!.fields).toEqual([field]);
    await moment(battle, 120, field);
    await shot('battlefield');
  });
}
