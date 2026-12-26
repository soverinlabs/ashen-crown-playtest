import {
  BufferGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshLambertNodeMaterial,
  RepeatWrapping,
  type Material,
} from 'three/webgpu';
import { texture, uniform } from 'three/tsl';
import { connect, type Bound } from './sight';

export const tau = Math.PI * 2;
export const clamp = (value: number) => Math.min(1, Math.max(0, value));
export function smooth(value: number) {
  const amount = clamp(value);
  return amount * amount * (3 - 2 * amount);
}
export function dice(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}

const random = dice(1934);
const lattice = Float32Array.from({ length: 256 ** 2 }, random);
export function noise(east: number, north: number, period = 256) {
  const column = Math.floor(east);
  const row = Math.floor(north);
  const across = smooth(east - column);
  const along = smooth(north - row);
  const mask = period - 1;
  const sample = (line: number) => {
    const start = (line & mask) * 256;
    return (
      lattice[start + (column & mask)] * (1 - across) +
      lattice[start + ((column + 1) & mask)] * across
    );
  };
  return sample(row) * (1 - along) + sample(row + 1) * along;
}

function pigments() {
  const width = 512;
  const pixels = new Uint8Array(width * width * 4);
  for (let index = 0; index < width * width; index++) {
    const east = (index % width) / width;
    const north = Math.floor(index / width) / width;
    let sum = 0;
    let ridges = 0;
    for (let octave = 0; octave < 6; octave++) {
      const scale = 8 << octave;
      const value = noise(east * scale, north * scale, scale) - 0.5;
      sum += value * 0.56 ** octave;
      ridges += (0.25 - Math.abs(value)) * 0.63 ** octave;
    }
    pixels[index * 4] = clamp(sum * 0.68 + 0.5) * 255;
    pixels[index * 4 + 1] = clamp(ridges * 1.1 + 0.5) * 255;
    pixels[index * 4 + 2] = random() * 255;
    pixels[index * 4 + 3] = random() > 0.998 ? random() * 255 : 0;
  }
  const map = new DataTexture(pixels, width, width);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return texture(map);
}

export const paint = pigments();
export const clock = uniform(0);
export const fleetZ = uniform(-10000);
export const dusk = uniform(0);
export const winter = uniform(0);
export const harvest = uniform(0);
export const breaths = [uniform(0), uniform(0)];
export const gustFront = clock.mul(1.17).sin().mul(0.5).add(0.5).pow(4);
export type Point = [number, number, number];
type Ring = [height: number, width: number, depth?: number, east?: number, north?: number];
const tint = new Color();

export class Carving {
  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];
  private sections: { start: number; roof: Bound }[] = [];

  get indexCount() {
    return this.indices.length;
  }

  section(roof: Bound) {
    this.sections.push({ start: this.positions.length / 3, roof });
  }
  private origin: Point = [0, 0, 0];
  private cosine = 1;
  private sine = 0;
  private scale = 1;

  at(origin: Point, yaw = 0, scale = 1) {
    this.origin = origin;
    this.scale = scale;
    this.cosine = Math.cos(yaw) * scale;
    this.sine = Math.sin(yaw) * scale;
  }

  point([east, height, north]: Point): Point {
    return [
      this.origin[0] + east * this.cosine - north * this.sine,
      this.origin[1] + height * this.scale,
      this.origin[2] + north * this.cosine + east * this.sine,
    ];
  }

  stamp(source: Carving) {
    const base = this.positions.length / 3;
    for (let offset = 0; offset < source.positions.length; offset += 3) {
      this.positions.push(
        ...this.point([
          source.positions[offset],
          source.positions[offset + 1],
          source.positions[offset + 2],
        ]),
      );
    }
    for (const value of source.colors) this.colors.push(value);
    for (const value of source.indices) this.indices.push(value + base);
  }

  face(color: number, ...vertices: Point[]) {
    const start = this.positions.length / 3;
    tint.setHex(color);
    for (const vertex of vertices) {
      this.positions.push(...this.point(vertex));
      this.colors.push(tint.r, tint.g, tint.b);
    }
    for (let index = 2; index < vertices.length; index++) {
      this.indices.push(start, start + index - 1, start + index);
    }
  }

  // Bake a linear shade across a quad without another texture or shader branch.
  shadedQuad(
    color: number,
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    start: number,
    end: number,
    atC = end,
    atD = start,
  ) {
    const offset = this.colors.length;
    this.face(color, a, b, c, d);
    for (let i = 0; i < 12; i++)
      this.colors[offset + i] *= i < 3 ? start : i < 6 ? end : i < 9 ? atC : atD;
  }

  mantle(color: number, rings: Point[][], dye?: (row: number, step: number) => Color) {
    tint.setHex(color);
    const sides = rings[0].length;
    for (const [row, ring] of rings.entries()) {
      const start = this.positions.length / 3;
      for (const [step, vertex] of ring.entries()) {
        this.positions.push(...this.point(vertex));
        const shade = dye?.(row, step) ?? tint;
        this.colors.push(shade.r, shade.g, shade.b);
        if (!row) continue;
        const here = start + step;
        const next = start + ((step + 1) % sides);
        this.indices.push(here - sides, here, next, here - sides, next, next - sides);
      }
    }
  }

  lathe(color: number, east: number, north: number, rings: Ring[], sides = 12, phase = 0) {
    const corner = ([height, width, depth = width, dx = 0, dz = 0]: Ring, index: number): Point => {
      const angle = phase + (index * tau) / sides;
      return [east + dx + width * Math.cos(angle), height, north + dz + depth * Math.sin(angle)];
    };
    for (let layer = 1; layer < rings.length; layer++) {
      const base = rings[layer - 1];
      const top = rings[layer];
      for (let index = 0; index < sides; index++) {
        this.face(
          color,
          corner(base, index),
          corner(top, index),
          corner(top, index + 1),
          corner(base, index + 1),
        );
      }
    }
  }

  // Hew a plank inside the same axis-aligned envelope as block(). Take
  // grain along the long axis and run it out through both sawn ends.
  plank(
    color: number,
    east: number,
    height: number,
    north: number,
    width: number,
    tall: number,
    depth: number,
    seed = 0,
  ) {
    const size = [width, tall, depth];
    const [long, across, thin] = [0, 1, 2].sort((a, b) => size[b] - size[a]);
    const sign = (long + 1) % 3 === across ? 1 : -1;
    const half = size[long] / 2,
      w = size[across] / 2,
      d = size[thin] / 2;
    const bevel = Math.min(0.012, d * 0.29);
    const point = (t: number, u: number, v: number): Point => {
      const p: Point = [east, height, north];
      p[long] += t;
      p[across] += u;
      p[thin] += v * sign;
      return p;
    };
    const face = w - bevel,
      edge = d - bevel;
    const end = (t: number) => [
      point(t, -face, -d),
      point(t, face, -d),
      point(t, w, -edge),
      point(t, w, edge),
      point(t, face, d),
      point(t, -face, d),
      point(t, -w, edge),
      point(t, -w, -edge),
    ];
    const left = end(-half),
      right = end(half);
    const aged = (strength: number) => tint.setHex(color).multiplyScalar(strength).getHex();
    this.face(aged(0.48), ...left.slice().reverse());
    this.face(aged(0.57), ...right);
    for (let i = 0; i < 8; i++) {
      if (i % 4 === 0) continue;
      const j = (i + 1) % 8;
      this.shadedQuad(
        color,
        left[i],
        left[j],
        right[j],
        right[i],
        i % 2 ? 1.16 : 0.64,
        i % 2 ? 1.57 : 0.92,
      );
    }
    const grain = dice(Math.floor((east * 7 + north * 51 + height * 23 + seed) * 9017));
    for (const side of [-1, 1]) {
      const bend = grain() * 0.43 - 0.24;
      const stations = [-1, -0.83, -0.73, bend - 0.053, bend, bend + 0.16, 0.84, 1];
      const shade = [0.68, 0.41, 0.92, 0.54, 1.17, 0.97, 0.69];
      let a = point(-half, side * face, side * d),
        b = point(half, side * face, side * d);
      for (let i = 1; i < stations.length; i++) {
        const off = i === 7 ? 0 : (grain() - 0.5) * 0.033;
        const c = point(-half, -side * face * (stations[i] + off), side * d);
        const e = point(half, -side * face * (stations[i] - off), side * d);
        this.shadedQuad(
          aged(shade[i - 1]),
          a,
          c,
          e,
          b,
          0.64 + grain() * 0.45,
          0.94 + grain() * 0.25,
        );
        a = c;
        b = e;
      }
    }
  }
  block(
    color: number,
    east: number,
    height: number,
    north: number,
    width: number,
    tall: number,
    depth: number,
    yaw = 0,
  ) {
    const across = width * 0.5;
    const along = depth * 0.5;
    const cosine = Math.cos(yaw);
    const sine = Math.sin(yaw);
    const corner = (side: number, end: number, rise: number): Point => [
      east + side * cosine - end * sine,
      height + rise,
      north + side * sine + end * cosine,
    ];
    const ring = (rise: number) => [
      corner(-across, -along, rise),
      corner(across, -along, rise),
      corner(across, along, rise),
      corner(-across, along, rise),
    ];
    const bottom = ring(-tall / 2);
    const top = ring(tall / 2);
    this.face(color, ...top.slice().reverse());
    this.face(color, ...bottom);
    for (let side = 0; side < 4; side++) {
      const next = (side + 1) % 4;
      this.face(color, bottom[side], top[side], top[next], bottom[next]);
    }
  }

  beam(color: number, start: Point, end: Point, width: number, depth = width) {
    const horizontal = end[0] - start[0];
    const vertical = end[1] - start[1];
    // A level rail along local Z has no XY normal. Avoid NaN vertices
    // invalidating the bounds of the entire batch.
    if (horizontal === 0 && vertical === 0) {
      const length = Math.abs(end[2] - start[2]);
      if (length)
        this.block(color, start[0], start[1], (start[2] + end[2]) / 2, width, depth, length);
      return;
    }
    const scale = (width * 0.5) / Math.hypot(horizontal, vertical);
    const edge = (base: Point, sign: number, side: number): Point => [
      base[0] - vertical * scale * sign,
      base[1] + horizontal * scale * sign,
      base[2] + side * depth * 0.5,
    ];
    for (const sign of [-1, 1]) {
      this.face(
        color,
        edge(start, -1, sign),
        edge(end, -1, sign),
        edge(end, 1, sign),
        edge(start, 1, sign),
      );
      this.face(
        color,
        edge(start, sign, -1),
        edge(end, sign, -1),
        edge(end, sign, 1),
        edge(start, sign, 1),
      );
    }
  }

  mesh(material: Material = new MeshLambertNodeMaterial({ vertexColors: true })) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    if (this.sections.length) {
      const bounds = new Float32Array((this.positions.length / 3) * 4);
      const attribute = new Float32BufferAttribute(bounds, 4);
      for (const [index, { start, roof }] of this.sections.entries()) {
        const end = this.sections[index + 1]?.start ?? bounds.length / 4;
        connect(roof, attribute, start, end);
        for (let vertex = start; vertex < end; vertex++) attribute.array.set(roof, vertex * 4);
      }
      geometry.setAttribute('roof', attribute);
    }
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return new Mesh(geometry, material);
  }
}
