import type { Sculpt } from '../army/sculpt';

// The staff runs down the arm at x = 0, z = 0.083. Curl each finger around
// the 18 mm radius of the shaft.
function staffGrip(b: Sculpt, skin: number) {
  b.loft(skin, 10, [
    [-0.663, 0.009, 0.016, 0.08, 0.035],
    [-0.648, 0.015, 0.036, 0.084, 0.033],
    [-0.589, 0.019, 0.04, 0.081, 0.037],
    [-0.55, 0.025, 0.031, 0.067, 0.038],
    [-0.524, 0.031, 0.035, 0.044],
  ]);
  for (let f = 0; f < 4; f++) {
    const y = -0.646 + 0.022 * f;
    const r = f ? 0.011 : 0.009;
    // Cross-sections rotate with the finger, starting at the outer knuckle.
    for (let row = 0; row <= 10; row++) {
      const angle = row * 0.4 - 0.38;
      const radius = row === 10 ? 0.004 : row === 9 ? 0.008 : r;
      for (let col = 0; col < 8; col++) {
        const t = (Math.PI * col) / 4;
        const d = 0.029 + radius * Math.cos(t);
        const vertex = b.point(
          [d * Math.cos(angle), y + radius * Math.sin(t), 0.083 + d * Math.sin(angle)],
          skin,
          0.92 + Math.cos(t) * 0.08,
        );
        const next = vertex + (col === 7 ? -7 : 1);
        if (row) b.quad(vertex - 8, next - 8, next, vertex);
        if (!row && col >= 2) b.quad(vertex - col, vertex, vertex - 1, vertex - col);
        if (row === 10 && col >= 2) b.quad(vertex - col, vertex - 1, vertex, vertex - col);
      }
    }
  }
  b.loft(skin, 8, [
    [-0.612, 0.005, 0.006, 0.056, -0.035],
    [-0.604, 0.011, 0.01, 0.056, -0.032],
    [-0.586, 0.014, 0.015, 0.052, -0.02],
    [-0.567, 0.021, 0.016, 0.049, 0.007],
    [-0.548, 0.017, 0.014, 0.052, 0.031],
  ]);
}

export function castPalm(
  b: Sculpt,
  i: number,
  skin: number,
  featured: boolean,
  baton: boolean,
  carry?: number[],
) {
  const inward = i ? -1 : 1;
  if (baton) return staffGrip(b, skin);
  // Share wrist rings and normals with exposed forearms.
  const palm: Parameters<Sculpt['loft']>[2] = [
    [-0.639, 0.012, 0.033, 0.088],
    [-0.628, 0.019, 0.045, 0.085],
    [-0.612, carry ? 0.023 : 0.021, 0.048, 0.084, -0.002 * inward],
    [-0.59, 0.025, 0.047, 0.084],
    [-0.569, 0.026, 0.04, featured ? 0.087 : 0.075],
    [-0.549, carry ? 0.028 : 0.03, carry ? 0.033 : 0.035, featured ? 0.084 : 0.059],
  ];
  if (featured) {
    palm.push(
      [-0.523, 0.032, 0.036, 0.075],
      [-0.511, 0.035, 0.039, 0.071],
      [-0.468, 0.042, 0.048, 0.052],
      [-0.418, 0.055, 0.057, 0.032],
      [-0.369, 0.063, 0.061, 0.013],
      [-0.314, 0.059, 0.058],
      [-0.282, 0.049, 0.049],
      [-0.254, 0.025, 0.025],
    );
  } else palm.push([-0.523, 0.031, 0.035, 0.044]);
  b.loft(skin, featured ? 14 : 10, palm);
  // Little finger through index. The shorter fingers close more tightly.
  for (let f = 0; f < 4; f++) {
    const z = 0.052 + f * 0.021;
    const y = [-0.616, -0.623, -0.626, -0.624][f];
    const length = [0.061, 0.076, 0.082, 0.074][f];
    const curl = inward * (0.034 - f * 0.006);
    const spread = (f - 1.5) * 0.003;
    const width = f ? 0.01 : 0.008;
    // Carry offsets follow each finger ring, from pad to knuckle.
    const sides = featured ? 8 : 6;
    if (carry) {
      // Stagger the pads around the heel. The little finger curls under
      // the loaf while the index opens up to oppose the thumb.
      const bend = inward * [0.0003, 0.0068, 0.0228, 0.026][f];
      const fan = [-0.006, 0.001, -0.001, 0.016][f];
      const tuck = [0.009, 0.004, -0.003, 0.007][f];
      for (const [wrap, reach, flare] of [
        [1, 1, 1],
        [0.97, 0.94, 0.97],
        [0.87, 0.72, 0.74],
        [0.52, 0.43, 0.43],
        [0.16, 0.22, 0.21],
        [-0.04, 0.05, 0.1],
        [0, 0, 0],
      ])
        for (let col = 0; col < sides; col++) carry.push(bend * wrap, tuck * reach, fan * flare);
    }
    b.loft(skin, sides, [
      [y - length, 0.003, 0.004, z + spread, curl],
      [y - length + 0.004, 0.007, width * 0.8, z + spread, curl * 0.89],
      [y - length * 0.77, 0.008, width * (carry ? 0.94 : 0.84), z + spread * 0.81, curl * 0.5],
      [y - length * 0.53, 0.01, width * (carry ? 1.07 : 1), z + spread * 0.6, curl * 0.16],
      [y - length * 0.35, 0.009, width * (carry ? 1.06 : 0.91), z + spread * 0.4, curl * 0.04],
      [y - 0.009, carry ? 0.013 : 0.014, width * 1.14, z, -0.006 * inward],
      [y + 0.009, 0.012, width, z, -0.004 * inward],
    ]);
  }
  const sides = featured ? 10 : 7;
  if (carry) {
    // Rotate the whole thumb pad up the crust, easing into the base of the thumb.
    for (const [x, y, z] of [
      [-0.007, 0.006, 0.042],
      [-0.006, 0.005, 0.04],
      [-0.006, 0.006, 0.034],
      [-0.007, 0.008, 0.029],
      [-0.003, 0.007, 0.018],
      [-0.001, 0.003, 0.007],
      [0, 0, 0],
    ])
      for (let col = 0; col < sides; col++) carry.push(inward * x, y, z);
  }
  b.loft(skin, sides, [
    [-0.636, 0.005, 0.005, 0.138, inward * 0.048],
    [-0.63, 0.01, 0.011, 0.14, inward * 0.046],
    [-0.615, 0.011, 0.012, 0.142, inward * 0.036],
    [-0.605, 0.014, 0.014, 0.139, inward * 0.032],
    [-0.589, 0.016, 0.019, 0.122, inward * 0.023],
    [-0.573, 0.019, 0.02, 0.107, inward * 0.014],
    [-0.558, 0.012, 0.016, 0.097, inward * 0.006],
  ]);
}
