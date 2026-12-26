import { freight } from './buildings';
import type { Carving, Point } from './paint';

const teal = 0x2b7776;
const hemp = 0xd8ba83;
const iron = 0x322929;
const timber = 0x533523;

// The same gold lozenge faces the street, the returning carriers and the loading crew.
function seal(c: Carving, x: number, y: number, z: number, size: number) {
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      c.beam(hemp, [x + size * s, y, z], [x, y + size * 1.4 * t, z], size * 0.26);
    }
  }
}

export function yardGate(walls: Carving, wood: Carving, cloth: Carving) {
  // A cart-width opening leaves both shoulders of the main road intact.
  for (const side of [-1, 1]) {
    const x = side * 2.75;
    walls.lathe(
      0x87786a,
      x,
      0,
      [
        [-0.16, 0.4],
        [0.27, 0.4],
        [0.37, 0.33],
        [1.49, 0.31],
      ],
      8,
    );
    walls.lathe(
      0xbca689,
      x,
      0,
      [
        [1.45, 0.32],
        [1.55, 0.39],
        [1.7, 0.39],
        [1.82, 0.24],
        [1.82, 0],
      ],
      8,
    );
    for (const y of [0.51, 1.37])
      wood.lathe(
        iron,
        x,
        0,
        [
          [y, 0.34],
          [y + 0.07, 0.34],
        ],
        8,
      );
    wood.lathe(
      timber,
      x,
      0,
      [
        [1.79, 0.088],
        [3.75, 0.062],
        [3.86, 0],
      ],
      8,
    );
    wood.block(timber, x, 3.57, 0, 1.02, 0.08, 0.09);
    const hem = (u: number, t: number): Point => [
      x + u,
      3.57 - t * (1.34 + 0.53 * Math.abs(u)),
      -0.08 - t * (0.17 + 0.07 * Math.cos(u * 14)),
    ];
    for (let i = -5; i < 5; i++) {
      const a = i * 0.08,
        b = a + 0.08;
      cloth.shadedQuad(
        i === -5 || i === 4 ? hemp : teal,
        hem(a, 0),
        hem(a, 1),
        hem(b, 1),
        hem(b, 0),
        0.73,
        1.17,
      );
    }
    seal(wood, x, 2.89, -0.268, 0.188);
  }
}

// Rear of the sawmill. The sales counter stays under its existing striped awning.
export function loadingBay(
  wood: Carving,
  cloth: Carving,
  pane: number,
  wall: number,
  loft: number,
) {
  const z = wall - 0.24;
  wood.block(iron, pane, 1.45, z + 0.1, 2.85, 3.02, 0.22);
  wood.block(timber, pane, 3.04, z, 3.47, 0.24, 0.42);
  for (const s of [-1, 1]) {
    const at = (u: number) => pane + s * u;
    wood.block(timber, at(1.49), 1.44, z, 0.23, 3.12, 0.36);
    for (let i = 0; i < 6; i++)
      wood.block(
        [0x865631, 0x77502f, 0x90613b][i % 3],
        at(0.122 + i * 0.228),
        1.47,
        z - 0.055,
        0.218,
        2.91,
        0.093,
      );
    wood.beam(timber, [at(1.29), 0.47, z - 0.14], [at(0.08), 2.48, z - 0.14], 0.15);
    for (const level of [0.42, 2.56]) {
      wood.block(iron, at(0.87), level, z - 0.19, 1.23, 0.13, 0.09);
      for (const u of [0.34, 1.19]) wood.block(hemp, at(u), level, z - 0.25, 0.06, 0.06, 0.05);
    }
    wood.block(teal, at(0.24), 1.51, z - 0.23, 0.46, 0.99, 0.06);
    wood.beam(timber, [at(1.49), 2.4, z], [at(1.49), 3.03, z - 0.48], 0.13);
    wood.block(timber, at(1.49), 3.08, z - 0.22, 0.13, 0.14, 0.68);
    // One slatted skid on each side. The bound crates cross the wall collision slice.
    const x = at(1.94);
    for (const edge of [-0.36, 0.36])
      wood.block(timber, x + edge, 0.048, z - 0.63, 0.14, 0.13, 1.08);
    for (let i = 0; i < 5; i++)
      wood.block(0x92704a, x, 0.16, z - 0.21 - i * 0.21, 1.02, 0.09, 0.199);
    freight(wood, x, 0.62, z - 0.63);
  }
  seal(wood, pane, 1.51, z - 0.297, 0.266);
  // Curved canvas over the doors, cut in the colours of the river landing.
  // Hold the cloth behind the fascia during gusts. Keep both shoulders
  // short so the porter can raise the docket in full view.
  const reach = (u: number) => 0.82 + 0.138 * u * u;
  const fold = (u: number, t: number): Point => [
    pane + u,
    3.64 - 0.46 * t - 0.12 * Math.sin(Math.PI * t),
    wall + 0.41 * (1 - t) - reach(u) * t,
  ];
  for (let i = -8; i < 8; i++) {
    const a = i * 0.219,
      b = a + 0.219;
    const dye = Math.abs(i + 0.5) % 4 === 3.5 ? hemp : teal;
    for (let row = 0; row < 4; row++) {
      const t = row / 4;
      cloth.shadedQuad(
        dye,
        fold(a, t),
        fold(a, t + 0.25),
        fold(b, t + 0.25),
        fold(b, t),
        0.84,
        1.09,
      );
    }
    cloth.face(
      dye,
      fold(a, 1),
      [pane + (a + b) / 2, 2.96, wall - reach((a + b) / 2) - 0.05],
      fold(b, 1),
    );
  }
  // A separate hoist for bound freight, high enough to pass underneath.
  wood.block(iron, 0, loft, wall, 2.1, 2.5, 0.16);
  wood.block(timber, 0, loft - 1.24, wall - 0.22, 2.46, 0.21, 0.66);
  for (const s of [-1, 1]) {
    wood.block(timber, s * 1.12, loft, wall - 0.07, 0.18, 2.52, 0.26);
    wood.beam(timber, [s * 0.88, loft + 0.36, wall], [0, loft + 1.56, wall - 1.57], 0.16);
  }
  wood.block(timber, 0, loft + 1.57, wall - 1.12, 0.26, 0.24, 2.74);
  // Park the pulley over the receiving sill. Leave 0.125 m between the
  // projecting timber and the crate so the cart lane stays clear below.
  const pulley = wall - 1.12;
  wood.block(iron, 0, loft + 1.53, pulley, 0.32, 0.38, 0.28);
  wood.block(hemp, 0, loft + 0.9, pulley, 0.052, 1.18, 0.052);
  freight(wood, 0, loft - 0.56, pulley);
}
