import { timberDoor, louvres } from './frontage';
import { Carving, dice } from './paint';
import { masonry } from './masonry';

function finish(c: Carving) {
  return c.mesh(masonry(true));
}
const iron = 0x382820;
function dome(c: Carving, x: number, z: number, y: number, r: number, roof: number) {
  c.lathe(
    roof,
    x,
    z,
    [
      [y, r * 0.92],
      [y + r * 0.35, r],
      [y + r * 0.77, r * 0.78],
      [y + r * 1.03, r * 0.32],
      [y + r * 1.26, 0],
    ],
    16,
  );
  c.lathe(
    0xd6a545,
    x,
    z,
    [
      [y + r * 1.1, 0.11],
      [y + r * 1.35, 0.22],
      [y + r * 1.62, 0],
    ],
    8,
  );
}
function standardFlag(c: Carving, x: number, y: number, z: number, cloth: number) {
  c.block(iron, x, y + 3.5, z, 0.15, 7, 0.15);
  const edge = (t: number, dy: number): [number, number, number] => [
    x + 4.1 * t,
    y + 6.81 - dy - 0.28 * Math.sin(3.8 * t),
    z + 0.39 * Math.sin(7 * t),
  ];
  for (let i = 0; i < 8; i++) {
    const a = i / 8,
      b = (i + 1) / 8;
    for (const [top, bottom, color] of [
      [0, 0.71, cloth],
      [0.71, 1.04, 0xf0c76b],
      [1.04, 1.75, cloth],
    ])
      c.face(color, edge(a, top), edge(a, bottom), edge(b, bottom), edge(b, top));
  }
}

export function citadel(type: number, coastal = false) {
  const c = new Carving();
  const stone = coastal
      ? [0xe4ce9c, 0xc2794e][type]
      : [0x88837c, 0xcdaf88, 0xd5ad74, 0xb65e3c][type],
    trim = coastal ? 0xffe1ad : [0xb5ac94, 0xe4cda6, 0xf3d390, 0xffce88][type],
    roof = coastal ? [0x287c79, 0x923e29][type] : [0x434754, 0x37425a, 0x227877, 0xe5b167][type];
  const hall = [22, 19, 16, 18][type];
  c.block(stone, 0, 3, 0, 29.8, 13, 29.8);
  c.block(trim, 0, 9.42, 0, 30, 0.55, 30);
  // The hall runs from the curtain walk to the roof, including the upper window bays.
  c.block(stone, 0, (9 + hall) / 2, 0, 16, hall - 9, 15);
  for (const s of [-1, 1]) {
    for (const h of [1, 8.5]) {
      c.block(trim, 0, h, s * 14.92, 30, 0.45, 0.35);
      c.block(trim, s * 14.92, h, 0, 0.35, 0.45, 30);
    }
    for (let i = -7; i <= 7; i++) {
      c.block(stone, i * 1.45, 10.18, s * 14.4, 0.87, 1.3, 1);
      c.block(stone, s * 14.4, 10.18, i * 1.45, 1, 1.3, 0.87);
      if (i % 2 === 0) {
        c.block(iron, i * 1.45, 6, s * 14.92, 0.3, 1.65, 0.12);
        c.block(iron, s * 14.92, 6, i * 1.45, 0.12, 1.65, 0.3);
      }
    }
    for (const k of [-1, 1]) {
      const x = s * 11.8,
        z = k * 11.8,
        h = (k === 1 ? 14 : 17) + (type === 1 ? 2 : 0);
      if (type === 2) {
        c.block(stone, x, h / 2 - 1, z, 6.6, h + 2, 6.6);
        c.block(trim, x, h, z, 7.1, 0.78, 7.1);
        dome(c, x, z, h + 0.4, 2.9, roof);
      } else {
        c.lathe(
          stone,
          x,
          z,
          [
            [-3, 3.42],
            [3, 3.36],
            [4, 3],
            [h - 1, 3],
            [h, 3.5],
            [h + 0.45, 3.5],
            [h + 0.45, 0],
          ],
          16,
        );
        c.lathe(
          trim,
          x,
          z,
          [
            [h - 0.9, 3.13],
            [h - 0.3, 3.5],
          ],
          16,
        );
        if (type === 1)
          c.lathe(
            roof,
            x,
            z,
            [
              [h + 0.4, 3.8],
              [h + 1, 3.55],
              [h + 8, 0],
            ],
            16,
          );
        if (type === 0)
          for (let j = 0; j < 12; j++) {
            const a = (j * Math.PI) / 6;
            c.block(
              stone,
              x + 3.05 * Math.cos(a),
              h + 0.96,
              z + 3.05 * Math.sin(a),
              0.8,
              1.1,
              0.91,
              a,
            );
          }
        if (type === 3) {
          for (const a of [-1, 1])
            for (const b of [-1, 1])
              c.block(trim, x + a * 1.47, h + 1.75, z + b * 1.47, 0.4, 3, 0.4);
          c.block(trim, x, h + 3.25, z, 5, 0.4, 5);
          dome(c, x, z, h + 3.45, 2.19, roof);
        }
      }
      for (const y of [5, 10.5]) {
        c.block(iron, x, y, z + k * (type === 2 ? 3.31 : 3), 0.42, 1.8, 0.18);
        c.block(iron, x + s * (type === 2 ? 3.31 : 3), y, z, 0.18, 1.8, 0.42);
      }
    }
    for (let i = -2; i <= 2; i++) {
      for (const y of [12, hall - 2]) {
        c.block(iron, i * 2.85, y, 7.52 * s, 1.25, 2.34, 0.14);
        c.block(iron, 8 * s, y, i * 2.85, 0.14, 2.34, 1.25);
        c.block(trim, i * 2.85, y - 1.16, 7.64 * s, 1.76, 0.24, 0.43);
      }
    }
  }
  // Dress the existing solid keep, leaving both gate leaves closed.
  const random = dice(418 + type + (coastal ? 6 : 0));
  const gold = 0xe2b655;
  const standard = coastal ? 0x23727d : [0x7b2832, 0x9f2925, 0x225468, 0x57365c][type];
  for (let side = 0; side < 4; side++) {
    c.at([0, 0, 0], (side * Math.PI) / 2);
    const entrance = side % 2 === 0;
    // Staggered ashlar in low relief. Only exposed faces need geometry.
    for (let row = 0; row < 13; row++) {
      const y = row * 0.64;
      for (let x = -9 - (row % 2) * 0.78; x < 9; x += 1.56) {
        if (random() < 0.46) continue;
        const z = 14.93;
        c.face(
          random() < 0.17 ? trim : stone,
          [x, y, z],
          [x + 1.52, y, z],
          [x + 1.52, y + 0.6, 14.91],
          [x, y + 0.6, 14.91],
        );
      }
    }
    for (let i = -5; i <= 5; i++) {
      c.block(trim, i * 1.45, 9.02, 15.04, 0.46, 0.48, 0.31);
      c.block(trim, i * 1.45, 10.82, 14.4, 0.97, 0.18, 1.11);
    }
    for (const sign of [-1, 1]) {
      const pier = sign * (entrance ? 7.21 : 4.35);
      c.block(stone, pier, 3.56, 15, 1.14, 9.2, 0.45);
      for (const y of [1.25, 7.8]) c.block(trim, pier, y, 15, 1.43, 0.39, 0.49);
      const x = sign * (entrance ? 5.1 : 1.45);
      c.block(iron, x, 8, 15.1, 2.25, 0.1, 0.16);
      c.block(roof, x, 6.2, 15.08, 1.72, 3.6, 0.16);
      c.face(roof, [x - 0.86, 4.41, 15.16], [x, 3.51, 15.16], [x + 0.86, 4.41, 15.16]);
      for (const edge of [-1, 1]) {
        c.block(gold, x + edge * 0.76, 6.2, 15.18, 0.06, 3.59, 0.04);
        c.beam(gold, [x + edge * 0.53, 6.3, 15.19], [x, 7.23, 15.19], 0.14, 0.05);
        c.beam(gold, [x + edge * 0.53, 6.3, 15.19], [x, 5.37, 15.19], 0.14, 0.05);
      }
      c.block(gold, x, 6.3, 15.19, 0.23, 0.58, 0.05);
    }
    if (!entrance) continue;
    // Set the watch gallery inside the parapet, over the existing closed doors.
    c.block(stone, 0, 11.44, 12.5, 7.2, 3.6, 4.4);
    c.block(iron, 0, 12, 14.73, 6.88, 1.48, 0.12);
    for (let i = -2; i <= 2; i++) {
      c.block(trim, i * 1.62, 12, 14.83, 0.36, 1.85, 0.43);
      c.block(trim, i * 1.62, 12.84, 14.83, 0.64, 0.26, 0.56);
    }
    c.block(trim, 0, 13.14, 12.5, 7.85, 0.34, 5.1);
    for (const sign of [-1, 1]) {
      const z = 12.5 + sign * 2.78;
      c.face(roof, [-4.13, 13.32, z], [4.13, 13.32, z], [2.5, 15.07, 12.5], [-2.5, 15.07, 12.5]);
      c.face(
        roof,
        [sign * 4.13, 13.32, 9.72],
        [sign * 4.13, 13.32, 15.28],
        [sign * 2.5, 15.07, 12.5],
      );
      c.block(iron, 0, 13.31, z, 8.27, 0.17, 0.18);
      c.block(trim, sign * 3.2, 8.3, 15.07, 0.7, 3.01, 0.57);
      c.beam(iron, [sign * 3.2, 7.87, 15.16], [sign * 2.14, 9.51, 15.16], 0.22);
    }
    c.block(trim, 0, 15.08, 12.5, 5.38, 0.23, 0.29);
    standardFlag(c, -1.94, 15.1, 12.5, standard);
    const spring = 3.84;
    const arch = (angle: number): [number, number, number] => [
      2.57 * Math.cos(angle),
      spring + 2.57 * Math.sin(angle),
      15.26,
    ];
    c.block(iron, 0, 1.42, 15.1, 4.66, spring + 1, 0.17);
    for (let i = 0; i < 15; i++) {
      const a = arch((Math.PI * i) / 15),
        b = arch((Math.PI * (i + 1)) / 15);
      c.face(iron, [0, spring, 15.14], [a[0], a[1], 15.14], [b[0], b[1], 15.14]);
      c.beam(i === 7 ? gold : trim, a, b, i === 7 ? 1 : 0.72, 0.45);
    }
    for (const sign of [-1, 1]) {
      c.block(trim, sign * 2.57, 1.42, 15.21, 0.72, spring + 1, 0.45);
      for (const y of [0.6, spring]) c.block(trim, sign * 2.57, y, 15.22, 1.04, 0.4, 0.54);
      for (let i = 0; i < 6; i++) {
        const x = (i + 0.5) * 0.36;
        const h = spring + Math.sqrt(2.19 ** 2 - x * x);
        c.block(i % 2 ? 0x764328 : 0x60331f, sign * x, (h - 1) / 2, 15.28, 0.34, h + 1, 0.13);
      }
      for (const y of [0.89, 2.91, 4.06]) {
        c.block(iron, sign * 1.14, y, 15.39, 1.97, 0.17, 0.09);
        for (const x of [0.38, 1.8]) c.block(gold, sign * x, y, 15.46, 0.08, 0.08, 0.06);
      }
      c.block(gold, sign * 0.37, 1.99, 15.4, 0.19, 0.49, 0.13);
    }
  }
  c.at([0, 0, 0]);
  c.block(trim, 0, hall, 0, 16.75, 0.8, 15.8);
  if (type === 0) {
    for (let i = -4; i <= 4; i++)
      for (const s of [-1, 1]) {
        c.block(stone, i * 1.78, hall + 0.9, s * 7.4, 1, 1.4, 1);
        c.block(stone, s * 7.8, hall + 0.9, i * 1.7, 1, 1.4, 1);
      }

    if (coastal) {
      c.lathe(
        stone,
        0,
        0,
        [
          [22, 4],
          [24.2, 3.4],
          [24.2, 0],
        ],
        12,
      );
      c.lathe(
        0xffb337,
        0,
        0,
        [
          [24.2, 2.6],
          [26.6, 2.6],
        ],
        12,
      );
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        c.block(iron, 3 * Math.sin(a), 25.4, 3 * Math.cos(a), 0.31, 2.5, 0.31);
      }
      c.lathe(
        roof,
        0,
        0,
        [
          [26.6, 4],
          [27, 4],
          [29, 0],
        ],
        12,
      );
    }
  } else if (type === 1 && coastal) {
    for (const x of [-4, 4]) {
      c.lathe(
        stone,
        x,
        0,
        [
          [19, 3.5],
          [23, 3.5],
        ],
        12,
      );
      c.lathe(
        trim,
        x,
        0,
        [
          [22.8, 3.7],
          [23.4, 3.7],
        ],
        12,
      );
      c.lathe(
        roof,
        x,
        0,
        [
          [23.4, 3.9],
          [26.6, 1],
          [27, 1],
          [27, 0],
        ],
        12,
      );
      for (const z of [-3.47, 3.47]) c.block(iron, x, 21.1, z, 0.8, 1.9, 0.15);
    }
  } else if (type === 1)
    c.lathe(
      roof,
      0,
      0,
      [
        [hall + 0.4, 12, 11],
        [hall + 8, 4, 0],
      ],
      4,
      Math.PI / 4,
    );
  else {
    c.lathe(
      stone,
      0,
      0,
      [
        [hall, 6],
        [hall + 2, 6],
        [hall + 2, 0],
      ],
      16,
    );
    dome(c, 0, 0, hall + 2, 5.8, roof);
  }
  standardFlag(c, -6, hall, -5, standard);
  return finish(c);
}

export function terrace(kind: 'cloth' | 'dome' | 'vine' | 'kiln') {
  const red = kind === 'dome',
    vine = kind === 'vine',
    kiln = kind === 'kiln',
    dye = red ? 0x8c3726 : vine ? 0x4d6645 : kiln ? 0x664537 : 0x30656a;
  const c = new Carving(),
    wall = red ? 0xc87952 : vine ? 0xe4c7a2 : kiln ? 0xb67953 : 0xe1bc89,
    trim = red ? 0xf6c785 : 0xffdfab;
  c.block(0x85705a, 0, -0.8, 0, 7.2, 3.8, 6.3);
  c.block(wall, 0, 3.4, 0, 7, 5.6, 6);
  c.block(trim, 0, 6.22, 0, 7.6, 0.4, 6.6);
  for (const s of [-1, 1]) {
    c.block(wall, 0, 6.7, s * 3, 7, 0.65, 0.32);
    c.block(wall, s * 3.4, 6.7, 0, 0.32, 0.65, 6);
    c.block(trim, 0, 2.62, s * 3.12, 2, 0.23, 0.4);
    for (const x of [-2.21, 0, 2.21]) {
      c.block(iron, x, 4.55, s * 3.04, 1.24, 1.76, 0.14);
      louvres(c, dye, (u, v, d) => [s * (3.515 + 0.105 * d), 4.55 + v * 0.88, x + u * 0.5]);
      c.block(trim, x, 3.65, s * 3.13, 1.6, 0.22, 0.42);
      c.block(0x916044, x, 4.56, s * 3.14, 0.095, 1.76, 0.12);
      c.block(0x996749, x, 4.85, s * 3.14, 1.27, 0.09, 0.1);
      // Lower a woven screen over one bay, leaving the opposite bay clear.
      if (x * s < 0 || (x === 0 && kind === 'cloth')) {
        const bottom = kiln ? 4.86 : red ? 4.41 : vine ? 4.63 : 4.12;
        for (let fold = 0; fold < 5; fold++) {
          const a = x - 0.675 + 0.27 * fold;
          const b = a + 0.27;
          const depth = (i: number) => s * (3.34 + 0.044 * (i % 2));
          c.shadedQuad(
            fold % 2 && !vine ? trim : dye,
            [a, 5.43, depth(fold)],
            [b, 5.43, depth(fold + 1)],
            [b, bottom + 0.05 * (b - x) ** 2, depth(fold + 1)],
            [a, bottom + 0.05 * (a - x) ** 2, depth(fold)],
            0.51,
            0.69,
            1.21,
            0.87,
          );
        }
      }
      c.block(dye, x, 5.53, s * 3.21, 1.85, 0.22, 0.56);
    }
  }
  c.block(wall, -1.6, 7.1, -1, 2.75, 1.5, 2.8);
  c.block(trim, -1.6, 7.87, -1, 3, 0.15, 3);
  // Three kinds of shade on the same terrace. The open roof dries clay jars.
  const random = dice(vine ? 981 : red ? 175 : 580);
  function leaves(x: number, y: number, z: number, count: number, radius: number) {
    for (let i = 0; i < count; i++) {
      const angle = i * 2.4 + 0.1 * z;
      const dx = radius * Math.cos(angle),
        dz = radius * Math.sin(angle);
      const h = y + random() * 0.22;
      c.shadedQuad(
        i % 3 ? 0x566727 : 0x9c9842,
        [x, y, z],
        [x + dx * 0.65 - dz * 0.38, h, z + dz * 0.65 + dx * 0.38],
        [x + dx, h - 0.14, z + dz],
        [x + dx * 0.65 + dz * 0.38, h, z + dz * 0.65 - dx * 0.38],
        0.53,
        1.17,
      );
    }
  }
  if (!kiln) {
    for (const x of [0.36, 2.92]) {
      for (const z of [-1.92, 1.78]) c.block(iron, x, 7.21, z, 0.16, 1.75, 0.16);
      c.block(iron, x, 8.04, -0.07, 0.18, 0.18, 4.22);
    }
    for (let i = 0; i < 10; i++) {
      const z = i * 0.44 - 2.03;
      c.block(0x875130, 1.64, 8.12, z, 3.16, 0.12, 0.17);
      if (vine) {
        for (let k = 0; k < 3; k++) leaves(0.57 + k + random() * 0.25, 8.08, z, 4, 0.6);
      } else if (red || i < 6) {
        // Let the canvas sag between the battens, with a shade gradient on each fold.
        const cloth = (red ? i === 1 || i === 8 : i % 3 === 0) ? dye : 0xe2ba80;
        for (const side of [-1, 1]) {
          const end = z + side * 0.22;
          c.shadedQuad(
            cloth,
            [0.22, 8.19, z],
            [0.22, 8.05, end],
            [3.06, 8.05, end],
            [3.06, 8.19, z],
            1.13,
            0.76,
          );
        }
      }
    }
  }
  for (let i = 0; i < (kiln ? 8 : red ? 2 : 3); i++) {
    const x = kiln ? 0.77 + 1.36 * (i % 2) : -2.65 + i * 0.92;
    const z = kiln ? -1.9 + Math.floor(i / 2) * 1.18 : 2.1 + random() * 0.3;
    const top = 6.98 + random() * (kiln ? 0.58 : 0.21);
    c.lathe(
      i % 2 ? 0x9b482c : 0xc57a44,
      x,
      z,
      [
        [6.41, 0.2],
        [top - 0.28, 0.39],
        [top - 0.05, 0.21],
        [top, 0.27],
      ],
      7,
    );
    if (!kiln) {
      leaves(x, top, z, 10, 0.61);
      leaves(x, top, z, 6, 0.34);
    }
  }
  for (const s of [-1, 1]) {
    c.block(trim, 0, 1.01, 3 * s, 7.44, 0.31, 0.39);
    for (const x of [-2.32, 2.32]) {
      c.block(iron, x, 1.67, s * 3.13, 1.04, 1.31, 0.16);
      c.block(trim, x, 2.39, s * 3.2, 1.4, 0.18, 0.42);
      // Vary which shutters lie against the facade. Keep the lower storey
      // distinct from the barred windows of the custody buildings.
      const low = 1.13;
      const high = 2.3;
      const open = kiln ? 0 : vine ? 2 : 1;
      for (const side of [-1, 1]) {
        const folded = open === 2 || (open === 1 && side === (red ? -s : s));
        const center = x + side * (folded ? 0.785 : 0.26);
        louvres(
          c,
          dye,
          (u, v, d) => [
            center + u * 0.252,
            low + (v + 1) * (high - low) * 0.5,
            s * (3.23 + d * 0.104 - (folded ? (1 + side * u) * 0.1 : 0)),
          ],
          4,
        );
      }
      if (open) {
        c.shadedQuad(
          0x916342,
          [x - 0.495, low, s * 3.218],
          [x - 0.495, high, s * 3.218],
          [x + 0.495, high, s * 3.218],
          [x + 0.495, low, s * 3.218],
          0.84,
          0.18,
          0.13,
          0.62,
        );
        c.face(
          iron,
          [x - 0.035, low, s * 3.24],
          [x - 0.035, high, s * 3.24],
          [x + 0.035, high, s * 3.24],
          [x + 0.035, low, s * 3.24],
        );
      }
      if (vine) leaves(x, 2.53, s * 3.24, 4, 0.246);
    }
    timberDoor(c, s, 3.215, 0.71, 2.53);
    for (const x of [-0.86, 0.86]) c.block(trim, x, 1.23, s * 3.21, 0.22, 2.57, 0.37);
  }
  if (red) dome(c, -1.6, -1, 8, 1.21, 0xd28c42);
  return finish(c);
}

// Variants share a house footprint so both sides of narrow lanes stay walkable.
export function civicBuilding(kind: number) {
  const c = new Carving();
  const church = kind < 2,
    warehouse = kind === 5,
    domed = kind === 4;
  const roof = [0x984b2d, 0x414e63, 0x823623, 0xbc5f2a, 0x277974, 0x535c61][kind];
  const wall = [0xe5c99a, 0xadaba0, 0xc99463, 0xe9bd8e, 0xf1d7aa, 0xab8c65][kind];
  const trim = 0xf1d6ac,
    wood = 0x563623;
  const h = church ? 7 : kind === 3 ? 4.6 : 6;
  c.block(0x716354, 0, -0.52, 0, 7.2, 3, 6.25);
  c.block(wall, 0, h / 2, 0, 7, h, 6);
  for (const side of [-1, 1]) {
    c.block(trim, 0, h - 0.15, side * 3, 7.35, 0.32, 0.38);
    for (const x of [-3.3, -1.48, 1.48, 3.3]) {
      c.block(warehouse ? wood : trim, x, h / 2, side * 3, h > 5 ? 0.33 : 0.24, h, 0.42);
      c.block(0x99866a, x, 0.46, side * 3, 0.52, 0.92, 0.62);
    }
    c.block(wood, 0, 1.61, side * 3.04, warehouse ? 4 : 2.25, 3.22, 0.18);
    for (const y of [0.62, 2.5])
      c.block(iron, 0, y, side * 3.16, warehouse ? 4.1 : 2.35, 0.14, 0.06);
    for (const z of [-2, 0, 2]) {
      c.block(trim, side * 3.5, h * 0.57, z, 0.18, h * 0.51, 1.14);
      c.block(0x283442, side * 3.61, h * 0.57, z, 0.08, h * 0.44, 0.83);
      c.block(0xab8652, side * 3.68, h * 0.57, z, 0.07, h * 0.45, 0.085);
    }
    if (!domed) {
      const top = h + (church ? 3.5 : 2.3);
      c.face(wall, [-3.5, h, side * 3], [3.5, h, side * 3], [0, top, side * 3]);
      c.face(
        roof,
        [side * 3.9, h - 0.25, -3.45],
        [side * 3.9, h - 0.25, 3.45],
        [0, top, 3.45],
        [0, top, -3.45],
      );
      c.beam(trim, [side * 3.87, h - 0.22, side * 3.41], [0, top, side * 3.41], 0.17);
      c.beam(trim, [-side * 3.87, h - 0.22, side * 3.41], [0, top, side * 3.41], 0.17);
    }
    if (kind === 3 || warehouse) {
      for (let i = 0; i < 12; i++)
        c.block(i % 2 ? trim : roof, -3.3 + 0.6 * i, 3.32, side * 3.18, 0.6, 0.18, 0.65);
    } else {
      c.block(iron, 0, h - 1.35, side * 3.13, 1.46, 1.64, 0.1);
      c.block(0xd09a48, 0, h - 1.35, side * 3.2, 0.16, 1.64, 0.06);
    }
  }
  if (church || kind === 2) {
    const z = church ? 1.68 : 0,
      level = kind === 2 ? 9.4 : 11.4;
    c.block(wall, 0, h, z, 2.8, (level - h) * 2, 2.8);
    for (const side of [-1, 1])
      for (const x of [-0.47, 0.47]) {
        c.block(iron, x, level - 0.95, z + side * 1.41, 0.55, 1.43, 0.09);
        c.block(iron, side * 1.41, level - 0.95, z + x, 0.09, 1.43, 0.55);
      }
    c.block(trim, 0, level, z, 3.34, 0.31, 3.34);
    const peak = [14.4, 16.35, 11.3][kind];
    c.lathe(
      roof,
      0,
      z,
      [
        [level + 0.14, 2.4],
        [peak, 0.05],
      ],
      4,
      Math.PI / 4,
    );
    c.block(0xd89d41, 0, peak + 0.46, z, 0.13, 1.35, 0.13);
    if (church) c.block(0xe8b058, 0, peak + 0.74, z, 0.87, 0.13, 0.13);
  } else if (domed) {
    c.block(trim, 0, h, 0, 7.5, 0.54, 6.45);
    c.lathe(
      wall,
      0,
      0,
      [
        [6, 2.76],
        [7.4, 2.76],
      ],
      16,
    );
    dome(c, 0, 0, 7.4, 2.67, roof);
    for (const x of [-3, 3])
      for (const z of [-2.5, 2.5]) {
        c.lathe(
          trim,
          x,
          z,
          [
            [6, 0.48],
            [8, 0.38],
          ],
          8,
        );
        dome(c, x, z, 8, 0.47, roof);
      }
  } else if (warehouse) {
    c.block(wood, 0, 8.6, 0, 0.31, 3.3, 0.31);
    c.beam(wood, [0, 10, 0], [2.75, 10, 2.6], 0.27);
    c.beam(wood, [0, 8.34, 0], [2.18, 10, 2.06], 0.19);
    c.beam(0xb79962, [-2.8, 6.6, -2.6], [0, 10.16, 0], 0.07);
    c.block(iron, 2.75, 9.81, 2.6, 0.39, 0.43, 0.35);
    c.block(0xc5a677, 2.75, 9, 2.6, 0.07, 1.46, 0.07);
    c.block(0xab6b36, 2.75, 7.4, 2.6, 1, 0.95, 1);
    for (const sign of [-1, 1]) {
      c.beam(iron, [2.75 + sign * 0.37, 7.88, 2.6], [2.75, 8.3, 2.6], 0.065);
      c.block(iron, 2.75 + sign * 0.37, 7.4, 2.6, 0.09, 1, 1.05);
      for (const side of [-1, 1]) {
        const z = side * 3.19;
        c.beam(0xb87b46, [sign * 0.12, 0.28, z], [sign * 1.9, 2.94, z], 0.17, 0.08);
        c.block(0x322025, sign * 0.07, 1.61, z, 0.11, 3.22, 0.1);
      }
    }
  }
  return finish(c);
}
