import { convoy } from '../../sim/convoy';
import type { Household } from '../../sim/household';

type Day = NonNullable<Household['day']>;

// Keep street controls live until both carts can move. A late release still
// gets the full clue before the warehouse choices replace the street.
export function warehouseStep(d: Day, now: number) {
  if (d.resolved === undefined) return;
  if (d.stage === 'lead' && convoy(d, now).blocked) return 'lever';
  if (d.stage === 'lead' || d.stage === 'safe' || d.stage === 'passage') {
    const start = d.stage === 'lead' ? Math.max(d.resolved, d.clearedAt ?? 0) : d.resolved;
    return { route: d.stage, age: now - start } as const;
  }
}

export const cartWage = 'Earn 8 gold';
export const saveKitchen = 'pay the officer 10 gold';

const cart =
  'M3 6h17l-2 9H5L3 3H1 M8 19a1 1 0 1 1-2 0a1 1 0 1 1 2 0 M19 19a1 1 0 1 1-2 0a1 1 0 1 1 2 0';
const house = 'M2 11L12 2l10 9M5 9v12h14V9M10 21v-7h4v7';

// While the carts are parked, the crow-flight bearing leads straight into the
// payroll shafts. Keep each side usable. Only the real cage can trigger R.
export function prisonBend({ x, z }: { x: number; z: number }) {
  if (x >= -251.4 || z < -1.5 || z > 5.4) return;
  if (z < 1.7) {
    if (x < -260 && z > -0.25) return { x: -260.34, z: -0.43 };
    if (x < -257.4) return { x: -256.4, z: -0.43 };
    if (x < -255.5 && z > 0.6) return { x: -256.4, z: -0.43 };
    if (x < -254.7 && z > 0.84) return { x: Math.min(-255.12, x), z: 0.45 };
    return;
  }
  if (x < -254.7 && z < 2.38) return { x: -256.06, z: 3.26 };
  if (x < -253.1 && z < 3.91) return { x: -253.88, z: 4.2 };
  if (x < -252.29 && z < 3.93) return { x: -252.5, z: 4.26 };
  return { x: -250.66, z: 4.12 };
}

export const streetCues = {
  payroll: [
    'Stop them taking Marcus',
    'The guards want their wages. Steal the purse to bargain with them.',
    'Rob the pay wagon',
  ],
  follow: [
    'Marcus is chained to the wagon',
    'Stay close to hear Marcus. Stop the cart and Mum’s grain stops too.',
    'Follow the prison cart',
  ],
  deal: [
    'Mum is trapped',
    'Get Mum through Ardea’s gate. The army will follow.',
    'Speak to the officer',
  ],
  home: [
    'Save Mum’s kitchen',
    cartWage + ' lifting Livia’s cart. Then ' + saveKitchen + '.',
    'Hold to lift Livia’s cart',
  ],
} as const;

export const firstSteps = `<p>The guards arrested Marcus, your oldest friend. Your mother Helena’s kitchen is next.</p>
<p>Follow the cage or steal army pay to win over the guards. The officer controls Mum’s way out. Livia can pay you for lifting her cart.</p>
<p>Move with the arrows. Press T to look for another opening. Approach and press R to act.</p>`;

const shield = 'M12 2 3 6v5q0 7 9 11 9-4 9-11V6L12 2Z M12 3v17M4 9h16';
const gate = 'M3 21V4h18v17M7 21V12a5 5 0 0 1 10 0v9M1 21h22';

const trade = [
  'trade',
  'Trade the list',
  'Reseal the weapons for the guard. He’ll release Marcus.',
  'Hide the evidence. The mill pays 8 gold.',
  'M14 10a5 5 0 1 0-3-3L2 16v5h5v-3h3v-3z',
] as const;

export const warehouseChoices = {
  lead: [
    [
      'expose',
      'Find a witness',
      'Meet the guard who saw the prisoners’ names on the crates.',
      'Arm the city guards. Marcus stays in chains.',
      'M5 2h14v20H5z M8 7h8M8 12h8M8 17h5',
    ],
    trade,
  ],
  records: [
    [
      'records',
      'Keep the evidence',
      'Match the clerk’s list to the crate to prove what the army did.',
      'Arm the city guards. Marcus stays in chains.',
      'M5 2h14v20H5z M8 7h8M8 12h8M8 17h5',
    ],
    [
      trade[0],
      'Bargain for Marcus',
      'Take the list, then reseal the crate to hide the shipment.',
      'Pay 2 gold. The guard frees Marcus.',
      trade[4],
    ],
  ],
  passage: [
    [
      'barricade',
      'Barricade South Hollow',
      'Divert the weapons to the Watch or mill. Neighbors will help families through.',
      'Lose the army’s 8 gold and road pass.',
      gate,
    ],
    [
      'escort',
      'Escort the army’s load',
      'Deliver the weapons at the fork for 8 gold. The clerk will help at South Hollow.',
      'Arm an extra soldier against you at the port.',
      cart,
    ],
  ],
  safe: [
    [
      'watch',
      'Secure a Watch escort',
      'Arm the Watch at the fork. Gain an escort and one more guard at the port.',
      'Sealed cargo needs no orders. The Watch pays nothing.',
      shield,
    ],
    [
      'mill',
      'Arrange a mill delivery',
      'Bring the weapons to the mill for 8 gold and a free ferry for families.',
      'You’ll get a river seal instead of a Watch escort.',
      house,
    ],
  ],
} as const;

export function warehousePlans(route: keyof typeof warehouseChoices, source: Day['leadSource']) {
  return warehouseChoices[route === 'lead' && source === 'guard' ? 'records' : route];
}
