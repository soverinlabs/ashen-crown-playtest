import { controls } from '../src/frontier/ride/controls';
import { expect, test } from 'vitest';
import { SimBridge } from '../src/frontier/sim';
import { deploy } from '../src/frontier/flow/journal';
import { standing, restoreGear, loadout } from '../src/frontier/ride/gear';

test('A commoner earns each outfit and only a winner wears the crown', () => {
  const sim = new SimBridge(17, true, true);
  deploy(sim, 'Fair');
  const year = sim.year;
  expect(standing(year)).toBe(0);
  year.household!.done = ['courier'];
  expect(standing(year)).toBe(1);
  year.seats[0].oath = 'player';
  year.seats[1].oath = 'player';
  expect(standing(year)).toBe(2);
  year.winner = 'enemy';
  expect(standing(year)).toBe(2);
  year.winner = 'player';
  expect(standing(year)).toBe(3);
});

test('Older saves start stowed and invalid wardrobe selections fall back safely', () => {
  expect(restoreGear()).toEqual(loadout());
  const gear = {
    ...loadout(),
    swordDrawn: true,
    shieldRaised: true,
    carry: 1,
    dye: 3,
    shield: 2,
    metal: 2,
    outfit: 1,
  };
  expect(restoreGear(JSON.parse(JSON.stringify(gear)))).toEqual(gear);
  expect(restoreGear({ outfit: 99, dye: -2, shield: 1.5, metal: NaN })).toEqual(loadout());
});

test('A short steering tap survives the next frame and ends before a walking step', () => {
  const keys = controls();
  keys.press('ArrowLeft');
  keys.release('ArrowLeft');
  keys.advance(1 / 60);
  expect(keys.down('ArrowLeft')).toBe(true);
  keys.advance(0.07);
  expect(keys.down('ArrowLeft')).toBe(false);
});
