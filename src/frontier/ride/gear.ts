import { count, type Year } from '../../sim/year';

export const outfits = ['Work clothes', 'Travel cloak', 'Command mantle', 'Royal robes'];
export const carry = ['Hide stowed gear', 'Belt and back', 'Belt only', 'Back only'];
export const titles = ['Ardea resident', 'Courier', 'Commander', 'King'];
export const dyes = { Natural: 0xffffff, Rust: 0xffab86, Sage: 0xaed6bc, Indigo: 0x99baff };
export const metals = { Steel: 0xc3d7e2, Bronze: 0xc88246, Silver: 0xf6efe3 };
export const shields = { Ash: 0x805538, Ocean: 0x204579, Wine: 0x8a2335 };

export function standing(year: Pick<Year, 'winner' | 'seats' | 'household'>) {
  if (year.winner === 'player') return 3;
  if (count(year.seats, 'player') >= 2) return 2;
  return year.household?.sharedMeal || year.household?.done?.length ? 1 : 0;
}
export function loadout() {
  return {
    outfit: -1,
    carry: 0,
    dye: 0,
    metal: 0,
    shield: 0,
    swordDrawn: false,
    shieldRaised: false,
  };
}
export type Gear = ReturnType<typeof loadout>;
export function restoreGear(data?: Partial<Gear>): Gear {
  const gear = loadout();
  for (const key of ['carry', 'dye', 'metal', 'shield', 'outfit'] as const) {
    const limit = { carry, dye: dyes, metal: metals, shield: shields, outfit: outfits }[key];
    const value = data?.[key];
    if (
      typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= 0 &&
      value < Object.keys(limit).length
    )
      gear[key] = value;
  }
  gear.swordDrawn = data?.swordDrawn === true;
  gear.shieldRaised = data?.shieldRaised === true;
  return gear;
}
