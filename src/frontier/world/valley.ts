import { BufferGeometry, Float32BufferAttribute, Uint32BufferAttribute } from 'three/webgpu';
import { hills, mills } from '../../sim/year';
import { SCALE, type FrontierContext } from '../types';
import { sideStreet } from './ardea';
import { valleyX, valleyZ } from './island';
import { noise, smooth } from './paint';

type Site = { x: number; z: number };
export const metres = ({ x, z }: Site) => ({ x: x * SCALE, z: z * SCALE });
const peaks = hills.map(metres);
export const windmills = Object.values(mills).map(metres);
export const fordDistance = (north: number) => Math.abs(Math.abs(north) - 14 * SCALE);
export const bank = (north: number, side = 1) => {
  const tongue = smooth((noise(north / 17, side * 14) - 0.49) * 3.2);
  const edge = (noise(north / 27, 34 * side) - 0.44) * 4.2 + (noise(north / 4, side) - 0.5) * 2.1;
  return 2.5 * SCALE + (edge - tongue * 3.3) * smooth((fordDistance(north) - 10) / 11);
};

export const brook = (east: number) => {
  const side = Math.abs(east);
  return (
    -Math.sign(east) *
    (side * 0.47 +
      8 +
      (noise(side / 41, 18) - 0.5) * 33 +
      (noise(east / 15, 32) - 0.5) * 12 +
      (noise(east / 6, 13) - 0.5) * 3)
  );
};

// Both the atlas and the campaign place buildings against this triangulated valley.
export function valleyGrid(
  island: FrontierContext['terrain']['island'],
  lots: Site[] = windmills,
  burials: Site[] = [],
) {
  const relief = (east: number, north: number) => {
    const side = Math.abs(east);
    const rim = Math.max(side - 295, Math.abs(north) - 195, 0);
    const coarse = noise(east * 0.013, north * 0.013);
    const mid = noise(east * 0.041, north * 0.041) - 0.5;
    const grit = noise(east * 0.22, north * 0.22) - 0.5;
    const plain = 2.4 + side * 0.028 + coarse * 4.6 + mid * 1.85 + grit * 0.34;
    const bend = smooth((Math.abs(north) - 201) / 137) * Math.sign(north) * 61;
    const channel = Math.abs(east - bend);
    const corridor = smooth((Math.abs(north) - 390) / 160);
    let ground = plain;
    if (rim > 0) {
      const spur = noise((east + 0.52 * north) / 83, north / 115);
      const height = 0.067 + spur * 0.16 + mid * 0.053;
      const wall = Math.max(smooth((channel - 16) / 65), corridor);
      ground += Math.min(rim, 215) * smooth(rim / 108) * height * wall;
      if (channel > 40 || corridor === 1) {
        const platform = smooth((96 - Math.hypot(side - 278, north)) / 35);
        return ground + (14.1 - ground) * platform;
      }
    }
    for (const site of peaks) {
      const ridge = smooth(1 - Math.hypot(east - site.x, north - site.z) / 53);
      const pass = smooth(
        (30 - Math.abs(north - Math.sign(site.x) * 26 + (east - site.x) * 0.24 + mid * 6)) / 20,
      );
      ground += (15 + mid * 3) * ridge * (1 - 0.91 * pass);
    }
    for (const site of burials) {
      const range = Math.hypot((east - site.x) * 0.87, north - site.z);
      ground += (6.2 + mid * 1.4) * smooth(1 - range / (20 + mid * 6));
    }
    for (const site of lots) {
      const squared = (east - site.x) ** 2 + (north - site.z) ** 2;
      if (squared < 26 ** 2)
        ground +=
          (4.6 + Math.abs(site.x) * 0.028 - ground) * smooth((26 - Math.sqrt(squared)) / 13);
    }
    const terrace = smooth((96 - Math.hypot(side - 278, north)) / 35);
    ground += (14.1 - ground) * terrace;
    const gully = Math.abs(north - brook(east));
    ground -= (0.58 + mid * 0.38) * smooth(1 - gully / 5.7);
    const shore =
      channel -
      bank(north, Math.sign(east - bend)) -
      smooth((Math.abs(north) - 186) / 71) * (noise(north / 38, 7) * 12 - 3);
    const crossing = smooth((15 - fordDistance(north)) / 6);
    // Keep the ford shelves shallow. The middle of open water must support a full stroke.
    const floor = -0.94 + crossing * 0.83 + grit * 0.2 - 1.35 * smooth(-shore / 7) * (1 - crossing);
    const shelf = Math.min(
      ground,
      shore * (0.17 + noise(north / 14, Math.sign(east) * 4) * 0.31 - crossing * 0.14) +
        grit * 0.37,
    );
    const ramp = smooth((shore - 3) / 19);
    const bed = Math.max(floor, shelf + (ground - shelf) * ramp);
    return bed + (ground - bed) * corridor;
  };
  const stride = 1.8;
  const margin = island ? 0 : 43;
  const halfWidth = island ? 256 : 172 + margin;
  const halfDepth = island ? 192 : 120 + margin;
  const columns = halfWidth * 2 + 1;
  const rows = halfDepth * 2 + 1;
  const coordinate = (index: number, extent: number) =>
    index * stride + Math.sign(index) * Math.max(0, Math.abs(index) - extent + margin) ** 2 * 0.245;
  const positions = new Float32Array(rows * columns * 3);
  const indices = new Uint32Array((rows - 1) * (columns - 1) * 6);
  let cursor = 0;
  for (let row = 0; row < rows; row++) {
    const north = coordinate(row - halfDepth, halfDepth);
    for (let column = 0; column < columns; column++) {
      const east = coordinate(column - halfWidth, halfWidth);
      const index = row * columns + column;
      const original = relief(east, north);
      const blend = smooth(
        Math.max(
          (Math.abs(east) - 310) / (valleyX - 310),
          (Math.abs(north) - 200) / (valleyZ - 200),
        ),
      );
      const cut =
        island && Math.abs(east) > 250
          ? smooth(Math.max((Math.abs(east) - 270) / 16, (Math.abs(north) - 150) / 24)) *
            smooth((21 - island.road(east, north)) / 16)
          : 0;
      const weight = Math.max(blend, cut);
      const y =
        island && weight > 0
          ? original + (island.sample(east, north) - original) * weight
          : original;
      positions.set([east, y, north], index * 3);
      if (column === 0 || row === 0) continue;
      indices.set(
        [index - columns - 1, index - 1, index - columns, index - 1, index, index - columns],
        cursor,
      );
      cursor += 6;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  if (island) {
    const roads = new Float32Array(columns * rows);
    for (let i = 0; i < roads.length; i++) {
      const x = positions[i * 3],
        z = positions[i * 3 + 2];
      roads[i] = Math.min(
        sideStreet(x, z),
        Math.abs(x) < 254 && Math.abs(z) < 165 ? 24 : island.road(x, z),
      );
    }
    geometry.setAttribute('laneDistance', new Float32BufferAttribute(roads, 1));
    geometry.setAttribute(
      'townPaving',
      new Float32BufferAttribute(new Float32Array(roads.length), 1),
    );
  }
  geometry.setIndex(new Uint32BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  const grid = (value: number, extent: number) => {
    const edge = extent - margin;
    const beyond = Math.abs(value) - edge * stride;
    return (
      extent +
      (beyond <= 0
        ? value / stride
        : Math.sign(value) * (edge + (Math.sqrt(stride * stride + 0.98 * beyond) - stride) / 0.49))
    );
  };
  const heightAt = (east: number, north: number) => {
    const across = grid(east, halfWidth);
    const along = grid(north, halfDepth);
    if (across < 0 || along < 0 || across > columns - 1 || along > rows - 1) return 0;
    const column = Math.min(columns - 2, Math.floor(across));
    const row = Math.min(rows - 2, Math.floor(along));
    const index = (row * columns + column) * 3 + 1;
    const dx = across - column;
    const dz = along - row;
    const left = positions[index + columns * 3];
    const right = positions[index + 3];
    return dx + dz <= 1
      ? positions[index] * (1 - dx - dz) + right * dx + left * dz
      : positions[index + columns * 3 + 3] * (dx + dz - 1) + right * (1 - dz) + left * (1 - dx);
  };
  const outside = (east: number, north: number) =>
    island && (Math.abs(east) >= valleyX || Math.abs(north) >= valleyZ);
  const floor = (east: number, north: number) =>
    island && outside(east, north) ? island.floor(east, north) : heightAt(east, north);
  return { geometry, columns, rows, floor, outside, heightAt };
}
