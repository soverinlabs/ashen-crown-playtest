import * as T from 'three';

// West side first. Each pair describes the work done under cover, independently
// of who owns the stock. Keep the colour choices stable when sellers change.
export const shelters = {
  sabratha: ['stripes', 'sail', 0x284f70, 0xe5b069],
  epidaurus: ['arbour', 'tiles', 0x48662e, 0xe9b458],
  'cloth-market': ['linen', 'stripes', 0x862652, 0xe8b769],
  'riverside-church': ['gable', 'shingles', 0x3d576b, 0xe5d5ad],
  naupactos: ['sail', 'hoist', 0x3c6473, 0xe5b971],
  orestis: ['hoist', 'shingles', 0x5a4842, 0xd09752],
  'salt-pans': ['linen', 'open', 0xc2ad85, 0x60767c],
  'grain-market': ['gable', 'linen', 0xb58239, 0xf4d790],
  'north-pass': ['shingles', 'hoist', 0x475960, 0xb98248],
  'beacon-hill': ['open', 'shingles', 0x995135, 0xe9b457],
  'west-landing': ['sail', 'linen', 0x345f60, 0xf0c49c],
  'hill-church': ['tiles', 'arbour', 0x724046, 0xe2bc82],
  'parish-farms': ['arbour', 'shingles', 0x667043, 0xe8c681],
  shipyards: ['hoist', 'sail', 0x765336, 0xe5bc78],
  'horse-market': ['stripes', 'linen', 0x883e2b, 0xeec789],
  'ferry-port': ['sail', 'stripes', 0x355470, 0xd5b36e],
  'sheep-market': ['linen', 'shingles', 0xa48565, 0xf0daba],
  'salt-warehouses': ['gable', 'hoist', 0x435f65, 0xdec899],
  'abbey-fields': ['arbour', 'linen', 0x546740, 0xc99858],
  olive: ['arbour', 'linen', 0x526435, 0xe2c880],
  grain: ['shingles', 'gable', 0xcc9237, 0x7e4526],
  potters: ['open', 'tiles', 0x9e492e, 0xecbe78],
  tarentum: ['gable', 'hoist', 0x702d3d, 0xc6a164],
  crossing: ['stripes', 'open', 0x285d65, 0xe7be85],
  inlet: ['sail', 'shingles', 0x385978, 0xe3cca2],
};

export function shelter(village, i, w, { board, place, wood, fabric, canopy, bar, V, band }) {
  const pair = shelters[village];
  if (!pair) throw Error('Missing market shelter for ' + village);
  const kind = pair[i],
    [, , colour, trim] = pair;
  if (kind === 'stripes' || kind === 'linen') {
    canopy(
      w,
      kind === 'stripes' ? 3.45 : 3.12,
      colour,
      trim,
      kind === 'stripes' ? 0 : 1,
      village === 'olive',
    );
    return;
  }
  if (kind === 'open') return;
  const beam = 0x8b5c39;
  const half = w / 2;
  const eave = kind === 'hoist' ? 3.18 : kind === 'tiles' ? 2.37 : 2.58;
  const posts = [0.09, 1.98];
  const ends = [-half, half];
  function brace(x, y, z, length, angle, thickness = 0.09) {
    place(new T.BoxGeometry(thickness, thickness, length).rotateX(angle), x, y, z, beam, wood);
  }
  for (const x of posts) {
    for (const z of ends) {
      const lift = kind === 'sail' && (x - 1) * z > 0 ? 0.97 : 0;
      const h = eave + lift;
      board(x, h / 2, z, 0.12, h, 0.12, beam);
      board(x, 0.19, z, 0.155, 0.38, 0.155, 0x61432d);
      board(x, h - 0.1, z, 0.17, 0.14, 0.17, trim);
      if (kind !== 'sail')
        brace(x, eave - 0.31, z - Math.sign(z) * 0.25, 0.71, (Math.sign(z) * Math.PI) / 4);
    }
    if (kind !== 'sail') board(x, eave - 0.04, 0, 0.135, 0.14, w + 0.24, beam);
  }
  if (kind === 'sail') {
    // A square sail tied by opposite high corners. All four corners stay pinned.
    const patch = new T.PlaneGeometry(1, 1, 24, 32);
    const p = patch.attributes.position,
      rgb = [];
    for (let j = 0; j < p.count; j++) {
      const u = p.getX(j) + 0.5,
        v = p.getY(j) + 0.5;
      const sag = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
      p.setXYZ(
        j,
        1.89 * (u - 0.5),
        0.97 * (u * v + (1 - u) * (1 - v)) - 0.44 * sag + 0.023 * Math.sin(29 * v) * sag,
        w * (v - 0.5),
      );
      const edge = Math.min(u, 1 - u, v, 1 - v);
      const c = new T.Color(edge < 0.04 || Math.abs(v - 0.5) < 0.022 ? colour : trim);
      rgb.push(c.r, c.g, c.b);
    }
    patch.computeVertexNormals();
    place(patch, 1.035, eave - 0.04, 0, trim, fabric);
    patch.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    return;
  }
  for (const z of ends) board(1.035, eave - 0.02, z, 2.11, 0.12, 0.105, beam);
  if (kind === 'hoist') {
    // Heavy double lintel and suspended block above the shipping counter.
    board(1.035, eave, 0, 2.18, 0.18, 0.15, beam);
    for (const x of posts) board(x, eave + 0.1, 0, 0.13, 0.15, w + 0.19, beam);
    for (const z of [-0.085, 0.085])
      bar(V(1.73, eave + 0.08, z), V(1.73, eave - 0.49, z), 0.017, 0xb99861);
    place(
      new T.CylinderGeometry(0.12, 0.12, 0.085, 16).rotateZ(Math.PI / 2),
      1.73,
      eave - 0.49,
      0,
      0x80502e,
    );
    for (const y of [0.015, 0.045, 0.075]) band(1.98, 1.9 + y, half, 0.092, 0.014, 0xc89b62);
    return;
  }
  if (kind === 'arbour') {
    for (let k = 0; k < 15; k++)
      board(1.035, eave + 0.075, (k / 14 - 0.5) * w, 2.16, 0.085, 0.11, 0xaa8450);
    for (let j = 0; j < 4; j++) {
      const x = 0.24 + j * 0.53;
      board(x, eave + 0.14, 0, 0.045, 0.055, w + 0.12, beam);
      for (let k = 0; k < 48; k++) {
        const z = (k / 47 - 0.5) * w,
          a = k * 2.4 + j;
        const leaf = new T.SphereGeometry(1, 6, 4)
          .scale(0.115, 0.022, 0.22)
          .rotateZ(0.48 * Math.cos(a))
          .rotateY(a);
        place(
          leaf,
          x + 0.1 * Math.sin(a),
          eave + 0.19 + 0.04 * Math.sin(a * 3),
          z,
          [0x788238, 0x4f652a, 0x879448][k % 3],
          wood,
        );
      }
    }
    return;
  }
  // Timber truss with lapped courses. Keep the entire roof in the structural
  // mesh so descending from survey never reveals a roofless market.
  const rise = kind === 'gable' ? 1.24 : kind === 'tiles' ? 0.88 : 0.62;
  const tilt = Math.atan2(rise, half),
    slope = Math.hypot(half, rise);
  for (const x of posts) board(x, eave + rise / 2, 0, 0.11, rise, 0.11, beam);
  for (const sign of [-1, 1]) {
    for (const x of posts)
      brace(x, eave + rise / 2, (sign * half) / 2, slope + 0.22, sign * tilt, 0.125);
    const rows = 7,
      columns = kind === 'tiles' ? 12 : 8;
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < columns; col++) {
        const u = (row + 0.5) / rows;
        const tile = new T.BoxGeometry(
          2.14 / columns - 0.002,
          0.055,
          (slope + 0.14) / rows + 0.043,
        ).rotateX(sign * (tilt - 0.09));
        const dye = kind === 'tiles' ? 0xb4512f : kind === 'gable' ? 0x54616a : 0xa67c51;
        place(
          tile,
          1.035 + 2.14 * ((col + 0.5) / columns - 0.5),
          eave + 0.102 + rise * (1 - u),
          sign * half * u,
          dye,
          wood,
        );
      }
  }
  board(1.035, eave + rise + 0.14, 0, 2.2, 0.105, 0.185, beam);
}
