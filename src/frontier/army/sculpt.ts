import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three/webgpu';
import type { Troop } from '../../sim/troops';
import { hem, type Colours } from './colours';

type Point = [number, number, number];
type Section = [number, number, number, number?, number?];
export const cloth = -1,
  bone = -2,
  hide = -3;
export const brass = 0xc58b47,
  steel = 0x7a8999,
  edge = 0xd1d6cf,
  iron = 0x303c4b;
const complexion = 0xb67550,
  cheek = 0x985937,
  nose = 0xc68961;
const leather = 0x472d24,
  boot = 0x281e1e,
  shaft = 0x493229,
  mail = 0x525764;
const palette = new Map<number, Color>();
const tau = Math.PI * 2;

export class Sculpt {
  private vertices: number[] = [];
  private faces: number[] = [];
  private pigments: number[] = [];
  private rig: number[] = [];
  private joints: number[] = [];
  joint = 0;
  stride = 0;
  swing = 0;
  fold = 0;
  lift = 0;
  openJoints = false;

  point([east, up, north]: Point, tint: number, shade = 1) {
    const index = this.vertices.length / 3;
    this.vertices.push(east, up + this.lift, north);
    this.joints.push(this.joint);
    if (!palette.has(tint)) palette.set(tint, new Color(tint < 0 ? 0xffffff : tint));
    const color = palette.get(tint)!;
    const metal = tint === steel || tint === edge || tint === brass || tint === iron;
    // Bind-space wear keeps duplicated vertices and adjacent plates in
    // agreement. Leave skin and the faction dye index intact at every LOD.
    const y = up + this.lift;
    if (metal || tint === mail) {
      const patina = Math.sin(14 * east + 23 * y - 9 * north);
      const hammer = Math.cos(83 * east - 53 * y + 67 * north);
      shade *= (tint === edge ? 1.05 : 0.93) + 0.083 * patina + 0.069 * hammer;
    } else if (tint === boot || tint === leather || tint === shaft || tint === cloth) {
      const grain = Math.cos(east * 57 + y * 13 + north * 24);
      const abrasion = Math.sin(east * 11 + y * 29 - north * 19);
      const polish = tint === boot ? 0.11 : 0.055;
      shade *= 0.963 + 0.053 * grain + polish * abrasion;
    }
    this.pigments.push(color.r * shade, color.g * shade, color.b * shade, Math.max(0, -tint));
    // Negative surface weights mark exposed skin. Positive weights control metal reflections.
    const skin = tint === complexion || tint === cheek || tint === nose;
    this.rig.push(
      this.stride,
      this.swing,
      this.fold,
      skin ? -1 : metal ? 1 : tint === mail ? 0.56 : tint === leather || tint === boot ? 0.22 : 0,
    );
    return index;
  }

  quad(first: number, second: number, third: number, fourth: number) {
    this.faces.push(first, second, third);
    if (first !== fourth) this.faces.push(first, third, fourth);
  }

  loft(tint: number, sides: number, sections: Section[], offset = 0) {
    const start = this.vertices.length / 3;
    for (const [row, [up, width, depth, north = 0, east = 0]] of sections.entries()) {
      for (let col = 0; col < sides; col++) {
        const angle = ((col + offset) * tau) / sides;
        const vertex = this.point(
          [east + Math.sin(angle) * width, up, north + Math.cos(angle) * depth],
          tint,
          row ? 1 : 0.65,
        );
        const next = col === sides - 1 ? vertex - col : vertex + 1;
        if (row) this.quad(vertex - sides, next - sides, next, vertex);
      }
    }
    if (!this.openJoints) this.caps(start, sides, sections.length);
  }

  private caps(start: number, sides: number, rows: number) {
    const end = start + (rows - 1) * sides;
    for (let col = 1; col < sides - 1; col++) {
      this.faces.push(start, start + col + 1, start + col, end, end + col, end + col + 1);
    }
  }

  rod(
    tint: number,
    from: Point,
    to: Point,
    radius: number,
    tip = radius,
    sides = 5,
    hinged = false,
    elbow?: Point,
  ) {
    const axis = new Vector3(...to).sub(new Vector3(...from)).normalize();
    const across = new Vector3(0, 1, 0);
    if (Math.abs(axis.y) > 0.94) across.set(0, 0, 1);
    across.cross(axis).normalize();
    const along = new Vector3().crossVectors(axis, across);
    const start = this.vertices.length / 3;
    const swing = this.swing;
    const joint = this.joint;
    for (const anchor of [from, to]) {
      // Both rods share an elbow. Mark just the adjoining rings so the upper
      // arm follows the hand without moving the shoulder or breaking the seam.
      this.joint = anchor === elbow ? 15 : joint;
      this.swing = hinged && anchor === from ? 0 : swing;
      for (let col = 0; col < sides; col++) {
        const angle = (col * tau) / sides;
        const size = anchor === from ? radius : tip;
        const pos = new Vector3(...anchor)
          .addScaledVector(across, Math.cos(angle) * size)
          .addScaledVector(along, Math.sin(angle) * size);
        const vertex = this.point(pos.toArray(), tint);
        const next = col === sides - 1 ? vertex - col : vertex + 1;
        if (anchor === to) this.quad(vertex - sides, next - sides, next, vertex);
      }
    }
    this.joint = joint;
    if (radius >= 0.05 && !hinged && !this.openJoints) this.caps(start, sides, 2);
  }

  finish() {
    const shape = new BufferGeometry();
    shape.setAttribute('position', new Float32BufferAttribute(this.vertices, 3));
    shape.setAttribute('pigment', new Float32BufferAttribute(this.pigments, 4));
    shape.setAttribute('rig', new Float32BufferAttribute(this.rig, 4));
    shape.setAttribute('joint', new Float32BufferAttribute(this.joints, 1));
    shape.setIndex(this.faces);
    shape.computeVertexNormals();
    return shape;
  }
}

export const mounted = (kind: Troop) => kind === 'commander' || kind === 'scout';
export const ranged = (kind: Troop) => kind === 'archer' || kind === 'kiln';

export function beam() {
  const frame = new Sculpt();
  frame.joint = 13;
  frame.rod(shaft, [0, 1, -2.5], [0, 1, 2.65], 0.27, 0.29, 10);
  frame.joint = 14;
  for (let chip = 0; chip < 12; chip++) {
    const angle = (chip * tau) / 12;
    const east = Math.cos(angle),
      up = Math.sin(angle);
    const splinter = frame.point([east * 0.24, 1 + up * 0.24, 2.37], shaft);
    frame.point([east * 0.312 - up * 0.06, 1 + up * 0.312 + east * 0.06, 2.87], leather);
    frame.point([east * 0.27, 1 + up * 0.27, 3.02 + Math.sin(chip * 37) * 0.12], shaft);
    frame.point([east * 0.33 + up * 0.027, 1 + up * 0.33 - east * 0.027, 2.65], shaft);
    frame.quad(splinter, splinter + 1, splinter + 2, splinter + 3);
  }
  frame.joint = 0;
  frame.rod(iron, [0, 1, 2.36], [0, 1, 2.97], 0.35, 0.28, 8);
  frame.rod(brass, [0, 1, 2.44], [0, 1, 2.5], 0.36, 0.36, 8);
  for (const along of [-2.42, -1.38, 1.38, 2.19])
    frame.rod(iron, [0, 1, along], [0, 1, along + 0.115], 0.311, 0.311, 10);
  for (const side of [-1, 1]) {
    for (let grip = 0; grip < 4; grip++) {
      const along = 1.29 - grip * 1.04;
      frame.rod(shaft, [0, 0.99, along], [side * 1.71, 0.99, along], 0.073, 0.057, 7);
      for (const end of [1.14, 1.66])
        frame.rod(
          iron,
          [side * end, 0.99, along],
          [side * (end + 0.058), 0.99, along],
          0.077,
          0.078,
          6,
        );
    }
    for (let tooth = 0; tooth < 4; tooth++) {
      const rise = 0.82 + tooth * 0.12;
      frame.rod(steel, [side * 0.146, rise, 2.86], [side * 0.115, rise, 3.075], 0.083, 0.032, 4);
    }
    frame.rod(brass, [side * 0.31, 1.15, 2.58], [side * 0.26, 1.17, 2.79], 0.052, 0.014);
  }
  return frame.finish();
}

export function engine() {
  const frame = new Sculpt();
  for (const side of [-1, 1]) {
    frame.rod(leather, [side * 0.64, 0.51, -1.95], [side * 0.64, 0.51, 1.95], 0.17, 0.17, 4);
    for (const end of [-1, 1]) {
      const axle = end * 1.38;
      frame.rod(shaft, [side * 0.64, 0.51, axle], [0, 1.98, axle], 0.123, 0.11, 4);
      frame.rod(iron, [side * 0.71, 0.41, axle], [side * 0.92, 0.41, axle], 0.414, 0.414, 12);
      frame.rod(shaft, [side * 0.92, 0.41, axle], [side * 0.94, 0.41, axle], 0.35, 0.35, 12);
      frame.rod(brass, [side * 0.94, 0.41, axle], [side, 0.41, axle], 0.13, 0.09, 8);
      for (let spoke = 0; spoke < 8; spoke++) {
        const angle = (spoke * Math.PI) / 4;
        frame.rod(
          iron,
          [side * 0.95, 0.41, axle],
          [side * 0.95, 0.41 + Math.cos(angle) * 0.35, axle + Math.sin(angle) * 0.35],
          0.029,
        );
      }
      frame.joint = 6;
      for (let link = 0; link < 9; link++) {
        const center = 1.15 + link * 0.09;
        const ring = (index: number): Point => {
          const angle = (index * Math.PI) / 4;
          const across = 0.043 * Math.cos(angle);
          return [
            side * 0.24 + (link % 2 ? across : 0),
            center + 0.072 * Math.sin(angle),
            axle + (link % 2 ? 0 : across),
          ];
        };
        for (let edge = 0; edge < 8; edge++)
          frame.rod(link % 2 ? steel : iron, ring(edge), ring(edge + 1), 0.016, 0.016, 4);
      }
      frame.joint = 0;
    }
    for (let row = 0; row <= 32; row++) {
      const along = row * 0.13 - 2.08;
      const sag = Math.sin((Math.PI * (along + 1.87)) / 1.87) ** 2;
      for (let col = 0; col <= 10; col++) {
        const across = col / 10;
        const edge = Math.max(0, (across - 0.8) * 5);
        const pull = Math.sin(row * 0.88 + side * across * 6) * 0.022 * sag;
        const droop =
          0.091 * sag * Math.sin(across * Math.PI) + edge * (0.11 + 0.065 * Math.sin(row * 13));
        const vertex = frame.point(
          [side * (across * 1.09 - edge * 0.055), 2.216 - across * 0.79 - droop + pull, along],
          col === 10 ? 0x181617 : 0x382922,
          0.72 + 0.19 * Math.sin(row * 8 + col),
        );
        if (row && col) frame.quad(vertex - 12, vertex - 11, vertex, vertex - 1);
      }
    }
    frame.rod(0x282122, [side * 0.94, 1.34, -2.02], [side * 0.94, 1.34, 2.02], 0.073);
    for (const rib of [-1.87, 0, 1.87]) {
      frame.rod(0x24242b, [side * 1.04, 1.44, rib], [0, 2.234, rib], 0.067, 0.06, 5);
      for (let rivet = 1; rivet <= 4; rivet++) {
        const across = rivet * 0.203;
        const up = 2.24 - across * 0.74;
        frame.rod(
          0x775335,
          [side * across, up, rib],
          [side * (across + 0.055), up + 0.076, rib],
          0.037,
          0.025,
        );
      }
    }
    for (let stud = -6; stud <= 6; stud++)
      frame.rod(
        0x815f44,
        [side * 0.94, 1.34, stud * 0.3],
        [side * 1.03, 1.34, stud * 0.3],
        0.044,
        0.024,
      );
  }
  frame.rod(0x272329, [0, 2.15, -2.09], [0, 2.15, 2.09], 0.094, 0.094, 6);
  return frame.finish();
}

export function horse(body: Sculpt, detail: number, alternate: boolean) {
  const close = detail === 2;
  body.joint = 2;
  if (!detail || detail === 3) {
    body.loft(hide, 6, [
      [0.81, 0.26, 0.7],
      [1.19, 0.402, 1.05],
      [1.52, 0.277, 0.79],
    ]);
    body.loft(cloth, 6, [
      [0.97, 0.414, 0.48, -0.19],
      [1.43, 0.412, 0.56, -0.19],
    ]);
    body.loft(hide, 6, [
      [1.16, 0.31, 0.42, 0.6],
      [1.47, 0.302, 0.43, 0.68],
      [1.69, 0.254, 0.354, 0.81],
      [1.89, 0.189, 0.274, 0.95],
      [2.04, 0.136, 0.16, 1.07],
    ]);
    body.loft(alternate ? steel : iron, 6, [
      [1.55, 0.132, 0.152, 1.46],
      [1.839, 0.206, 0.244, 1.244],
      [2.04, 0.167, 0.212, 1.135],
      [2.115, 0.088, 0.106, 1.1],
    ]);
    body.rod(brass, [0, 1.61, 1.562], [0, 2.049, 1.358], 0.018, 0.047, 3);
    body.rod(leather, [-0.14, 1.56, 1.51], [0.14, 1.56, 1.51], 0.083, 0.083, 4);
    body.rod(hide, [0, 1.63, 1.42], [0, 1.43, 1.53], 0.139, 0.108);
    mane(body, detail > 0, alternate);
    for (const side of [-1, 1]) {
      body.rod(hide, [0.09 * side, 2, 1.04], [side * 0.145, 2.23, 1.15], 0.073, 0.009, 3);
      body.rod(boot, [side * 0.186, 1.865, 1.284], [side * 0.221, 1.89, 1.298], 0.051, 0.043, 4);
      body.rod(iron, [side * 0.36, 1.362, 0.54], [0, 1.206, 1.071], 0.067, 0.054, 3);
    }
    body.rod(boot, [0, 1.41, -0.71], [0, 0.6, -1.26], 0.117, 0.046, 4);
    for (const side of [-1, 1])
      for (const pair of [-1, 1]) {
        body.stride = side;
        body.joint = pair === 1 ? 3 : 4;
        const hip = 0.23 * side;
        const ankle = 0.67 * pair;
        body.loft(hide, 4, [
          [0.11, 0.078, 0.09, ankle, hip],
          [0.25, 0.108, 0.117, ankle - 0.054, hip],
          [0.41, 0.078, 0.092, pair > 0 ? 0.681 : -0.776, hip],
          [0.56, 0.116, 0.138, pair > 0 ? 0.74 : -0.83, hip],
          [0.88, 0.154, 0.21, pair > 0 ? 0.62 : -0.56, hip],
          [1.18, 0.187, 0.265, 0.59 * pair, hip],
          [1.41, 0.111, 0.212, 0.56 * pair, hip * 0.84],
        ]);
        body.loft(boot, 5, [
          [0.008, 0.104, 0.152, ankle + 0.045, hip],
          [0.155, 0.084, 0.097, ankle, hip],
        ]);
      }
    body.stride = 0;
    body.joint = 0;
    body.lift = 0.62;
    return;
  }
  const sides = close ? 10 : 6;
  body.loft(hide, sides, [
    [0.78, 0.21, 0.49],
    [0.93, 0.35, 0.81],
    [1.23, 0.39, 0.97],
    [1.45, 0.31, 0.88],
    [1.54, 0.17, 0.62],
  ]);
  body.loft(hide, sides, [
    [1.05, 0.25, 0.35, 0.55],
    [1.44, 0.31, 0.42, 0.65],
    [1.86, 0.19, 0.29, 0.94],
    [2.04, 0.13, 0.16, 1.07],
  ]);
  body.loft(hide, sides, [
    [1.42, 0.095, 0.115, 1.48],
    [1.51, 0.14, 0.17, 1.47],
    [1.64, 0.123, 0.175, 1.37],
    [1.82, 0.198, 0.246, 1.19],
    [2.04, 0.16, 0.2, 1.12],
    [2.1, 0.08, 0.1, 1.1],
  ]);
  body.fold = 0.43;
  body.loft(boot, 6, [
    [0.47, 0.032, 0.058, -1.21],
    [0.78, 0.123, 0.103, -1.167],
    [1.241, 0.094, 0.087, -1.016],
    [1.43, 0.135, 0.18, -0.758],
  ]);
  body.fold = 0;
  mane(body, true, alternate);
  body.loft(
    cloth,
    8,
    [
      [0.93, 0.405, 0.52, -0.12],
      [1.36, 0.423, 0.62, -0.13],
      [1.54, 0.26, 0.56, -0.12],
    ],
    0.5,
  );
  body.loft(hide, sides, [
    [0.798, 0.17, 0.167, 0.581],
    [0.963, 0.268, 0.276, 0.657],
    [1.203, 0.354, 0.374, 0.65],
    [1.419, 0.289, 0.392, 0.648],
    [1.511, 0.235, 0.37, 0.59],
  ]);
  body.loft(alternate ? steel : iron, 8, [
    [1.69, 0.152, 0.166, 1.366],
    [1.868, 0.205, 0.231, 1.244],
    [2.043, 0.178, 0.215, 1.136],
    [2.109, 0.087, 0.115, 1.107],
  ]);
  body.rod(brass, [0, 1.612, 1.575], [0, 2.071, 1.36], 0.014, 0.044, 4);
  if (alternate) body.rod(edge, [0, 2.048, 1.34], [0, 2.274, 1.449], 0.045, 0.002, 4);
  body.rod(brass, [0, 1.035, 1.017], [0, 1.24, 1.067], 0.028, 0.094, 6);
  body.rod(brass, [0, 1.24, 1.067], [0, 1.36, 1.057], 0.094, 0.018, 6);
  for (const side of [-1, 1]) {
    body.rod(hide, [0.095 * side, 2.01, 1.06], [0.145 * side, 2.25, 1.13], 0.072, 0.009);
    for (const pair of [-1, 1]) {
      body.stride = side;
      body.joint = pair === 1 ? 3 : 4;
      const hip = 0.235 * side,
        knee = pair === 1 ? 0.743 : -0.853;
      body.loft(hide, sides, [
        [0.485, 0.084, 0.099, knee, hip],
        [0.58, 0.11, 0.118, knee, hip],
        [0.742, 0.115, 0.142, pair === 1 ? 0.663 : -0.724, hip],
        [0.914, 0.138, pair === 1 ? 0.161 : 0.225, pair * 0.554, hip],
        [1.123, 0.165, 0.238, pair * 0.611, hip],
        [1.352, 0.108, 0.246, pair * 0.566, hip * 0.91],
        [1.431, 0.054, 0.158, pair * 0.456, hip * 0.71],
      ]);
      body.loft(boot, 6, [
        [0.017, 0.091, 0.126, 0.67 * pair + 0.037, hip],
        [0.096, 0.098, 0.113, 0.67 * pair + 0.017, hip],
        [0.148, 0.078, 0.089, 0.67 * pair, hip],
        [0.206, 0.071, 0.074, 0.67 * pair - 0.036, hip],
        [0.269, 0.096, 0.104, 0.67 * pair - 0.049, hip],
        [0.373, 0.078, 0.089, 0.705 * pair, hip],
        [0.58, 0.087, 0.103, knee, hip],
      ]);
      if (close) {
        body.rod(iron, [hip, 0.36, 0.707 * pair], [hip, 0.541, knee], 0.069, 0.091);
        body.rod(brass, [hip, 0.501, knee], [hip, 0.54, knee], 0.092, 0.094);
        body.rod(hide, [hip, 0.15, 0.67 * pair], [hip, 0.21, 0.68 * pair], 0.067, 0.077);
      }
      body.stride = 0;
      body.joint = 2;
    }
    body.rod(leather, [side * 0.13, 1.57, 1.44], [side * 0.18, 2.03, 1.1], 0.028);
    body.rod(iron, [side * 0.382, 1.37, 0.51], [side * 0.325, 1.3, 0.876], 0.068, 0.061);
    body.rod(iron, [side * 0.325, 1.3, 0.876], [0, 1.218, 1.05], 0.058, 0.055);
    body.rod(brass, [side * 0.335, 1.281, 0.9], [0, 1.195, 1.09], 0.015);
    body.rod(brass, [side * 0.16, 1.65, 1.37], [side * 0.165, 1.66, 1.37], 0.042);
    body.rod(boot, [side * 0.183, 1.87, 1.29], [side * 0.216, 1.89, 1.29], 0.055);
    body.rod(bone, [side * 0.215, 1.902, 1.3], [side * 0.222, 1.902, 1.3], 0.008);
    body.rod(brass, [side * 0.216, 1.943, 1.283], [0, 1.981, 1.409], 0.016);
    body.rod(boot, [side * 0.087, 1.51, 1.584], [side * 0.092, 1.514, 1.617], 0.033, 0.026, 7);
    if (!close) continue;
    for (let panel = 0; panel < 7; panel++) {
      const angle = (panel / 7) * 1.74;
      const hem = (theta: number, drop: number): Point => [
        side * Math.sin(theta) * (0.409 - drop * 0.049),
        1.21 + 0.108 * Math.sin(theta) - drop * (0.238 - 0.11 * Math.sin(theta)),
        0.585 + Math.cos(theta) * (0.487 - drop * 0.068),
      ];
      const left = hem(angle, 0.16),
        right = hem(angle + 0.25, 0.16);
      const cusp = hem(angle + 0.125, 1 + 0.068 * Math.cos(angle * 11));
      const start = body.point(left, cloth, 0.45);
      body.point(right, cloth, 0.58);
      body.point(hem(angle + 0.25, 0.83), cloth, 0.94);
      body.point(cusp, cloth, 0.69);
      body.point(hem(angle, 0.83), cloth, 0.87);
      body.quad(start, start + 1, start + 2, start + 3);
      body.quad(start, start + 3, start + 4, start);
      body.rod(brass, hem(angle, 0.83), cusp, 0.008, 0.009, 3);
      body.rod(brass, cusp, hem(angle + 0.25, 0.83), 0.009, 0.008, 3);
    }
    body.rod(leather, [side * 0.112, 1.58, 1.519], [side * 0.182, 1.824, 1.231], 0.019);
    body.rod(brass, [side * 0.125, 1.588, 1.525], [side * 0.127, 1.6, 1.531], 0.026, 0.019);
    body.rod(leather, [side * 0.081, 1.437, 1.53], [0, 1.431, 1.577], 0.011, 0.012);
    for (let rivet = 0; rivet < 6; rivet++) {
      const curve = (rivet + 1) / 7;
      body.rod(
        brass,
        [side * 0.31 * curve, 1.252 + curve * 0.094, 1.071 - curve * curve * 0.146],
        [side * 0.316 * curve, 1.252 + curve * 0.094, 1.083 - curve * curve * 0.146],
        0.014,
        0.011,
        4,
      );
    }
  }
  body.loft(leather, 8, [
    [1.53, 0.145, 0.18, 1.46],
    [1.59, 0.149, 0.19, 1.415],
  ]);
  body.lift = 0.62;
  body.joint = 0;
}

function mane(body: Sculpt, tack: boolean, swept: boolean) {
  for (const side of [-1, 1]) {
    const long = side > 0 === swept;
    const locks = tack ? (long ? 13 : 8) : long ? 6 : 4;
    for (let lock = 0; lock <= locks; lock++) {
      const rise = lock / locks;
      const curl = Math.sin(rise * 14 + Number(swept) * 4);
      const crest = 1.49 + rise * 0.63 + Math.sin(rise * 3.6) * 0.098;
      const back = 0.19 + rise * 0.92;
      const depth = (long ? 0.396 : 0.257) + curl * 0.053 + Math.sin(lock * 2.41) * 0.038;
      const width = 0.34 - rise * 0.16;
      const root = body.point([0, crest, back], 0x2c2222, 0.85 + curl * 0.24);
      body.fold = 0.08;
      body.point([side * width * 0.65, crest - 0.09, back - 0.026], 0x19171d);
      body.fold = long ? 0.31 : 0.14;
      body.point(
        [side * width, crest - depth, back - 0.024 + curl * 0.058],
        0x392822,
        0.72 + curl * 0.31,
      );
      body.fold = 0;
      if (lock) {
        body.quad(root - 3, root, root + 1, root - 2);
        body.quad(root - 2, root + 1, root + 2, root - 1);
      }
    }
    if (!tack) continue;
    body.joint = 5;
    const loop: Point = [side * 0.364, 1.552, 0.88];
    const hold: Point = [side * 0.275, 1.717, 0.414];
    body.rod(0x21191b, [side * 0.168, 1.585, 1.5], loop, 0.027, 0.025, 4);
    body.rod(0x21191b, loop, hold, 0.025, 0.022, 4);
    body.rod(leather, hold, [-0.144, 1.88, 0.35], 0.022, 0.019, 4);
    body.joint = 2;
    body.rod(brass, [side * 0.131, 1.585, 1.5], [side * 0.184, 1.585, 1.5], 0.04, 0.038, 5);
  }
}

export function mantle(
  body: Sculpt,
  close: boolean,
  short: boolean,
  hitched: boolean | 'left',
  distant = false,
) {
  // Hitch the mantle away from the guard's working hip so the key can hang free.
  const side = hitched === 'left' ? -1 : 1;
  const pleats = close ? 15 : distant ? 4 : 6;
  let previous = -1;
  for (const drop of close
    ? [0, 0.095, 0.31, 0.57, 0.81, 0.91, 0.945, 1]
    : distant
      ? [0, 0.45, 0.945, 1]
      : [0, 0.36, 0.77, 0.945, 1]) {
    for (let col = 0; col <= pleats; col++) {
      const lateral = (2 * col) / pleats - 1;
      const hitch = hitched ? (lateral * side + 1) ** 2 * 0.25 : 0;
      const pleat = Math.cos(
        lateral * 14 + drop * (short ? -2.4 : 2.1) + Math.sin(drop * 6 + lateral),
      );
      body.fold = drop;
      const vertex = body.point(
        [
          lateral * (0.174 + Math.sqrt(drop) * 0.162) +
            drop * drop * (short ? side * 0.073 : -0.052) -
            hitch * drop * 0.22 * side,
          1.496 +
            hitch * (0.067 + drop * 0.31) -
            drop * (short ? 0.766 : 1.02) -
            (1 - drop) * 0.058 * (1 - lateral * lateral) +
            drop * lateral * lateral * 0.115 +
            0.046 * drop * pleat +
            0.035 * drop * Math.sin(col * 77),
          -0.186 -
            drop * 0.21 +
            0.096 * lateral * lateral +
            pleat * (0.026 + drop * 0.045) -
            Math.sin(drop * Math.PI) * 0.064,
        ],
        drop === 0.945 ? bone : cloth,
        0.62 + pleat * 0.32,
      );
      if (col && previous >= 0)
        body.quad(vertex - pleats - 2, vertex - pleats - 1, vertex, vertex - 1);
    }
    previous++;
  }
  if (close || !short) {
    for (const side of [-1, 1]) {
      body.fold = 0.26;
      const top = body.point([0, 1.374, -0.227], bone);
      body.point([side * 0.047, 1.274, -0.265], bone);
      body.point([0, 1.076, -0.308], bone);
      body.point([0, 1.274, -0.27], bone);
      body.quad(top, top + 1, top + 2, top + 3);
      const wing = body.point([0, 1.272, -0.274], brass);
      body.point([side * 0.157, 1.35, -0.257], brass);
      body.point([side * 0.107, 1.274, -0.275], brass);
      body.point([0, 1.226, -0.287], brass);
      body.quad(wing, wing + 1, wing + 2, wing + 3);
    }
  }
  body.fold = 0;
  if (distant) return;
  for (const side of [-1, 1]) {
    body.rod(leather, [side * 0.13, 1.46, -0.176], [0, 1.39, -0.219], 0.021, 0.016, 4);
    body.rod(brass, [side * 0.129, 1.466, -0.165], [side * 0.129, 1.466, -0.201], 0.034, 0.027, 6);
  }
}

function shield(body: Sculpt, close: boolean, round: boolean, distant = false) {
  const sides = close ? 20 : 8;
  const point = (angle: number, size: number, depth: number): Point => {
    const across = Math.sin(angle) * size,
      up = Math.cos(angle) * size;
    return [
      -0.245 + across * (round ? 0.316 : 0.356 + up * 0.103),
      1.115 + (round ? up * 0.346 : Math.min(up, size * 0.7) * 0.542),
      0.39 + 0.043 * across + depth,
    ];
  };
  for (const [ring, radius] of [1, 0.962, 0.905, 0.35, 0.29, 0.22, 0.165, 0].entries()) {
    for (let col = 0; col < sides; col++) {
      const angle = (col * tau) / sides;
      const paint =
        ring === 0 || ring === 4 ? brass : ring >= 5 ? 0x1b222d : ring === 1 ? iron : cloth;
      const vertex = body.point(
        point(angle, radius, 0.11 * (1 - radius ** 2) + (ring >= 6 ? 0.055 : 0)),
        paint,
      );
      const next = col === sides - 1 ? vertex - col : vertex + 1;
      if (ring) body.quad(next - sides, vertex - sides, vertex, radius ? next : next - sides);
    }
  }
  if (distant) return;
  for (let ray = 0; ray < 12; ray += close ? 1 : 3) {
    const angle = (ray * tau) / 12;
    const tip = ray % 3 === 0 ? 0.84 : 0.51;
    const vertex = body.point(point(angle, 0.23, 0.119), brass);
    body.point(point(angle - 0.14, 0.37, 0.112), bone);
    body.point(point(angle, tip, 0.127 - tip ** 2 * 0.11), bone);
    body.point(point(angle + 0.14, 0.37, 0.112), bone);
    body.quad(vertex, vertex + 1, vertex + 2, vertex + 3);
  }
  if (close) {
    body.rod(iron, point(0, 0, 0.125), point(0, 0, 0.163), 0.084, 0.07, 12);
    body.rod(brass, point(0, 0, 0.164), point(0, 0, 0.19), 0.042, 0.022, 8);
    for (let stud = 0; stud < 10; stud++) {
      const angle = (stud * tau) / 10;
      body.rod(steel, point(angle, 0.959, 0.009), point(angle, 0.959, 0.022), 0.014, 0.009, 4);
    }
  }
  const grip = body.point([-0.346, 1.35, 0.4], leather);
  body.point([-0.286, 1.35, 0.4], leather);
  body.joint = 0;
  body.point([-0.267, 1.21, 0.292], brass);
  body.point([-0.329, 1.21, 0.292], leather);
  body.joint = 7;
  body.point([-0.244, 0.96, 0.396], leather);
  body.point([-0.304, 0.96, 0.396], leather);
  body.quad(grip, grip + 1, grip + 2, grip + 3);
  body.quad(grip + 3, grip + 2, grip + 4, grip + 5);
}

function leaf(body: Sculpt, base: Point, rise: number, reach: number, width: number) {
  const length = Math.hypot(rise, reach);
  for (const side of [-1, 1]) {
    for (const face of [-1, 1]) {
      const start = body.point(base, iron);
      for (const [along, span, depth] of [
        [0.23, 1, 0],
        [0.58, 0.73, 0],
        [1, 0, 0],
        [0.39, 0, 0.009],
      ]) {
        body.point(
          [
            base[0] + side * span * width,
            base[1] + rise * along - (face * depth * reach) / length,
            base[2] + reach * along + (face * depth * rise) / length,
          ],
          span ? edge : steel,
          side > 0 ? 0.92 : 0.52,
        );
      }
      body.quad(start + 4, start, start + 1, start + 2);
      body.quad(start + 4, start + 2, start + 3, start + 4);
    }
  }
}

function weapon(
  body: Sculpt,
  kind: Troop,
  close: boolean,
  streamer: boolean,
  distant: boolean,
  alternate: boolean,
) {
  if (ranged(kind)) {
    const kiln = kind === 'kiln';
    body.swing = 0;
    body.rod(leather, [-0.14, 0.94, -0.18], [-0.245, 1.58, -0.21], 0.071, 0.103);
    body.swing = -1;
    for (const side of [-1, 1]) {
      const end: Point = kiln ? [side * 0.49, 1.31, 0.4] : [-0.23, 1.28 + side * 0.79, 0.355];
      if (kiln) {
        const bend: Point = [side * 0.34, 1.3, 0.54];
        body.rod(shaft, [0, 1.28, 0.57], bend, 0.029, 0.024);
        body.rod(brass, bend, end, 0.024, 0.012);
      } else {
        let last: Point = [-0.23, 1.28, 0.57];
        const segments = distant ? 2 : 6;
        for (let segment = 1; segment <= segments; segment++) {
          const rise = segment / segments;
          const tip: Point = [
            -0.23,
            1.28 + side * 0.79 * rise,
            0.57 - 0.215 * rise ** 2 + 0.042 * Math.sin(2 * Math.PI * rise),
          ];
          body.rod(
            segment === 6 ? brass : shaft,
            last,
            tip,
            0.023 - rise * 0.012,
            0.021 - rise * 0.012,
            4,
          );
          last = tip;
        }
      }
      if (close || !kiln)
        body.rod(bone, end, kiln ? [0.07, 1.32, 0.08] : [-0.118, 1.35, 0.135], 0.004);
    }
    if (kiln) body.rod(shaft, [0.16, 1.25, 0.01], [0, 1.29, 0.72], 0.067, 0.041);
    if (!kiln && !distant) {
      body.joint = 12;
      body.rod(shaft, [-0.118, 1.35, 0.135], [-0.226, 1.24, 0.84], 0.011, 0.009, 4);
      body.rod(bone, [-0.118, 1.35, 0.135], [-0.142, 1.326, 0.283], 0.023, 0.014, 4);
      body.rod(steel, [-0.226, 1.24, 0.84], [-0.238, 1.227, 0.927], 0.027, 0.002, 4);
      body.joint = 0;
    }
    body.swing = 0;
    if (close || (!kiln && !distant))
      for (let bolt = 0; bolt < 6; bolt += close ? 1 : 2) {
        const east = -0.32 + bolt * 0.029;
        body.rod(shaft, [east, 1.43, -0.21], [east, 1.8 - (bolt % 3) * 0.04, -0.27], 0.012);
        body.rod(bone, [east, 1.66, -0.25], [east, 1.8 - (bolt % 3) * 0.04, -0.27], 0.022, 0.014);
      }
  } else if (kind === 'scout') {
    body.rod(leather, [0.31, 1.192, 0.289], [0.235, 1.451, 0.495], 0.049, 0.037);
    body.rod(brass, [0.235, 1.451, 0.495], [0.13, 1.571, 0.654], 0.037, 0.091);
    body.rod(iron, [0.132, 1.571, 0.655], [0.125, 1.576, 0.66], 0.076);
  } else if (kind === 'levy') {
    body.joint = 10;
    const tip: Point = alternate ? [0.49, 2.31, 0.49] : [0.348, 2.04, 0.72];
    body.rod(alternate ? 0x98683c : shaft, [0.2, 0.43, 0.069], tip, 0.031, 0.021, 4);
    if (!distant) {
      const socket: Point = [
        tip[0] - (alternate ? 0.029 : 0.019),
        tip[1] - 0.19,
        tip[2] - (alternate ? 0.043 : 0.076),
      ];
      body.rod(alternate ? leather : iron, socket, tip, 0.032, 0.034, 5);
      body.rod(
        bone,
        socket,
        [socket[0] + 0.004, socket[1] + 0.039, socket[2] + 0.012],
        0.036,
        0.032,
        5,
      );
      if (alternate) {
        body.fold = 0.62;
        body.rod(
          0xc2aa85,
          socket,
          [socket[0] - 0.09, socket[1] - 0.26, socket[2] - 0.19],
          0.027,
          0.009,
          3,
        );
        body.fold = 0;
      }
    }
    leaf(body, tip, alternate ? 0.19 : 0.11, 0.052, 0.027);
  } else if (kind === 'warden' || mounted(kind)) {
    const lance = mounted(kind);
    body.joint = 10;
    const top: Point = [0.39, lance ? 2.64 : 2.85, lance ? 2.49 : 0.68];
    body.rod(shaft, [0.24, lance ? 0.66 : 0.1, lance ? -0.68 : 0.03], top, 0.023, 0.016);
    leaf(body, top, lance ? 0.115 : 0.183, lance ? 0.184 : 0.043, 0.024);
    if (close) {
      body.rod(iron, top, [0.386, top[1] - 0.084, top[2] - (lance ? 0.134 : 0.02)], 0.017, 0.021);
      body.rod(brass, top, [0.389, top[1] - 0.014, top[2] - (lance ? 0.022 : 0.003)], 0.019);
    }
    if (streamer) {
      const steps = close ? 12 : 7;
      for (let index = 0; index <= steps; index++) {
        const along = index / steps;
        body.fold = along;
        const east = 0.39 + Math.sin(along * 9) * along * 0.11;
        const up = 2.52 - 0.85 * along;
        const north = 2.29 - along * 0.28;
        const width = (1 - along ** 2 * 0.7) * 0.068;
        const start = body.point(
          [east, up + width, north + width * 1.6 - (index === steps ? 0.17 : 0)],
          bone,
        );
        body.point([east + 0.016, up - width, north - width * 1.6], cloth, 0.74);
        if (index) body.quad(start - 2, start - 1, start + 1, start);
      }
      body.fold = 0;
    }
  } else {
    body.rod(leather, [0.32, 1, 0.22], [0.34, 1.35, 0.34], 0.032);
    body.rod(brass, [0.2, 1.32, 0.33], [0.47, 1.32, 0.33], 0.024);
    body.rod(steel, [0.34, 1.32, 0.33], [0.48, 2.01, 0.56], 0.031, 0.004, 4);
  }
}

// Profile rows in millimetres. One connected surface from the chin through
// the cheek and orbital rim keeps the bridge and nostrils in the same light
// as the cheeks. The mail covers the back of the head and the sides.
function portrait(body: Sculpt, alternate: boolean, masked: boolean) {
  const skin = alternate ? cheek : complexion;
  type Profile = [number, number, number, number, number, number];
  const offsets: Profile = [0, 14, 33, 54, 79, 105];
  const sideIndex = offsets.length - 1,
    columns = sideIndex * 2 + 1;
  let hasRow = false;
  function row(y: number, width: number, depths: Profile, shades: Profile) {
    for (let i = -sideIndex; i <= sideIndex; i++) {
      const k = Math.abs(i);
      const tint = y === 1609 && k < 2 ? 0x5c3027 : y === 1635 && k === 0 ? nose : skin;
      const vertex = body.point(
        [(Math.sign(i) * offsets[k] * width) / 1000, y / 1000, depths[k] / 1000],
        tint,
        shades[k],
      );
      if (i > -sideIndex && hasRow)
        body.quad(vertex - columns - 1, vertex - columns, vertex, vertex - 1);
    }
    hasRow = true;
  }
  if (!masked) {
    row(1552, 0.56, [123, 122, 118, 108, 85, 48], [0.18, 0.18, 0.16, 0.16, 0.2, 0.18]);
    row(1566, 0.72, [145, 144, 139, 123, 101, 51], [0.43, 0.4, 0.32, 0.24, 0.23, 0.17]);
    row(1583, 0.86, [151, 150, 145, 132, 109, 57], [0.84, 0.76, 0.57, 0.4, 0.3, 0.24]);
    row(1599, 0.93, [153, 153, 149, 138, 112, 59], [0.8, 0.74, 0.65, 0.6, 0.43, 0.3]);
    row(1609, 0.95, [158, 157, 150, 141, 117, 61], [0.72, 0.78, 0.72, 0.76, 0.54, 0.34]);
    row(1616, 0.96, [161, 158, 153, 145, 123, 64], [1, 0.91, 0.82, 0.86, 0.65, 0.41]);
    row(1627, 0.98, [175, 165, 153, 148, 131, 67], [0.59, 0.51, 0.87, 1, 0.76, 0.49]);
    row(1635, 1, [188, 169, 156, 151, 133, 68], [1.12, 0.89, 1, 1.08, 0.84, 0.54]);
  } else row(1625, 1, [174, 166, 157, 145, 126, 64], [0.66, 0.61, 0.6, 0.6, 0.58, 0.4]);
  row(1644, 1, [182, 164, 154, 150, 130, 70], [1.11, 0.82, 0.87, 1, 0.72, 0.46]);
  row(1655, 1, [173, 159, 152, 145, 126, 68], [1, 0.62, 0.42, 0.59, 0.65, 0.43]);
  row(1666, 1, [169, 165, 162, 153, 128, 68], [1, 0.82, 0.8, 0.9, 0.76, 0.5]);
  row(1685, 1, [165, 164, 161, 153, 128, 70], [0.88, 0.87, 0.85, 0.78, 0.73, 0.49]);

  for (const side of [-1, 1]) {
    // The upper lid overlaps the iris. Narrow the opening at both corners.
    const pt = (x: number, y: number, z: number, c: number) =>
      body.point([(x * side) / 1000, y / 1000, z / 1000], c);
    const band = (a: number, b: number, c: number, d: number) =>
      side > 0 ? body.quad(a, b, c, d) : body.quad(d, c, b, a);
    const ink = 0x321e17,
      white = 0xa98a70;
    let lower = 0,
      upper = 0,
      lid = 0;
    for (const [x, y, z, h] of [
      [16, 1654, 161, 1],
      [27, 1655, 161, 5],
      [39, 1655, 159, 5],
      [54, 1656, 151, 1],
    ]) {
      const base = pt(x, y - h, z, white),
        top = pt(x, y + h - 1, z, 0x856451),
        rim = pt(x, y + h + 2, z + 1, ink);
      if (lower) {
        band(lower, base, top, upper);
        band(upper, top, rim, lid);
      }
      lower = base;
      upper = top;
      lid = rim;
    }
    const iris = 0x241a15;
    const lo = pt(30, 1650, 162, iris),
      hi = pt(36, 1660, 161, iris),
      outer = pt(39, 1658, 160, iris);
    band(lo, pt(36, 1650, 161, iris), pt(39, 1653, 160, iris), outer);
    band(lo, outer, hi, pt(30, 1660, 162, iris));
    band(lo, pt(30, 1660, 162, iris), pt(27, 1658, 163, iris), pt(27, 1653, 163, iris));
    const a = pt(13, 1662, 167, ink),
      b = pt(14, 1668, 167, ink);
    const c = pt(40, 1666, 163, ink),
      d = pt(41, 1673, 162, ink);
    band(a, c, d, b);
    band(c, pt(65, 1664, 146, ink), pt(65, 1668, 146, ink), d);
  }
}

export function helm(
  body: Sculpt,
  hood: boolean,
  close: boolean,
  crest: boolean,
  enemy: boolean,
  alternate: boolean,
) {
  const sides = close ? 10 : 6;
  const open = body.openJoints;
  // Both coif ends sit inside the collar and the fitted head.
  if (close) body.openJoints = true;
  body.loft(hood ? cloth : mail, sides, [
    [1.46, 0.167, 0.15],
    [1.53, 0.124, 0.13],
    [1.625, 0.088, 0.096, 0.024],
  ]);
  body.openJoints = open;
  const masked = !hood && (enemy || alternate);
  if (close) portrait(body, alternate, masked);
  else
    body.loft(alternate ? cheek : complexion, sides, [
      [1.577, 0.077, 0.098, 0.041],
      [1.678, 0.105, 0.128, 0.039],
      [1.724, 0.089, 0.092, 0.028],
    ]);
  body.loft(
    enemy ? 0x201c23 : hood ? (alternate ? leather : cloth) : alternate ? iron : steel,
    sides,
    [
      [1.681, 0.146, 0.202, 0.027],
      [1.713, 0.129, 0.173, 0.011],
      [1.777, 0.116, 0.151, -0.011],
      [1.816, 0.081, 0.114, -0.043],
      [1.835, 0.034, 0.059, -0.085],
    ],
  );
  if (enemy) {
    body.loft(0x201d26, 6, [
      [1.73, 0.047, 0.172, -0.012],
      [1.921, 0.036, 0.116, -0.044],
      [alternate ? 2.041 : 1.98, 0.014, 0.061, -0.125],
      [alternate ? 2.06 : 1.988, 0.006, 0.02, -0.206],
    ]);
    body.rod(alternate ? brass : iron, [0, 1.741, 0.163], [0, 1.918, 0.075], 0.011, 0.009, 4);
    body.rod(iron, [0, 1.918, 0.075], [0, alternate ? 2.04 : 1.98, -0.058], 0.009, 0.006, 4);
    body.loft(0x332932, 5, [
      [1.526, 0.009, 0.014, 0.245],
      [1.616, 0.061, 0.072, 0.199],
      [1.712, 0.045, 0.054, 0.152],
    ]);
    body.rod(brass, [0, 1.536, 0.252], [0, 1.62, 0.271], 0.003, 0.009, 3);
  } else {
    body.loft(alternate ? 0x987045 : 0x535c64, sides, [
      [1.674, 0.148, 0.211, 0.028],
      [1.694, 0.144, 0.205, 0.026],
    ]);
    for (const side of [-1, 1]) {
      for (let plate = 0; plate < (close ? 3 : 1); plate++) {
        const rise = 1.576 + plate * 0.041;
        const cheek = side * (0.104 + plate * 0.009);
        body.loft(plate % 2 ? iron : 0x897455, 4, [
          [rise - 0.034, 0.019, 0.073, 0.074, cheek],
          [rise + (close ? 0.032 : 0.117), 0.026, 0.097, 0.031, cheek],
        ]);
      }
      if (close) {
        for (let stud = 0; stud < 4; stud++) {
          const angle = 0.55 + stud * 0.62;
          const rim = side * Math.sin(angle) * 0.14;
          const depth = 0.026 + Math.cos(angle) * 0.197;
          body.rod(
            0x241d1c,
            [rim, 1.691, depth],
            [rim + side * 0.012, 1.696, depth],
            0.012,
            0.008,
            4,
          );
        }
        if (alternate && side > 0)
          body.rod(iron, [0.13, 1.68, -0.052], [0.092, 1.702, -0.124], 0.023, 0.016, 5);
      }
    }
  }
  if (masked)
    body.loft(iron, sides, [
      [1.552, 0.093, 0.109, 0.034],
      [1.604, 0.105, 0.138, 0.061],
      [1.635, 0.108, 0.144, 0.046],
    ]);
  if (masked && !close) {
    for (const side of [-1, 1]) {
      body.rod(iron, [side * 0.082, 1.633, 0.135], [side * 0.018, 1.639, 0.191], 0.016, 0.013, 4);
      body.rod(
        0x171319,
        [side * 0.069, 1.652, 0.144],
        [side * 0.014, 1.657, 0.182],
        0.012,
        0.009,
        4,
      );
    }
    body.rod(steel, [0, 1.586, 0.19], [0, 1.69, 0.188], 0.008, 0.015, 4);
  }
  if (close) {
    body.openJoints = true;
    body.loft(hood ? cloth : iron, sides, [
      [1.46, 0.205, 0.165],
      [1.49, 0.164, 0.156],
      [1.548, 0.128, 0.123],
    ]);
    body.openJoints = open;
    for (const side of [-1, 1]) {
      body.rod(iron, [side * 0.105, 1.7, 0.047], [side * 0.082, 1.575, 0.079], 0.026, 0.019);
      body.rod(brass, [side * 0.108, 1.71, 0.046], [side * 0.122, 1.71, 0.046], 0.016, 0.012);
      if (masked)
        for (let slit = 0; slit < 4; slit++) {
          const lateral = (0.017 + slit * 0.016) * side;
          const depth = 0.201 - slit * 0.009;
          body.rod(
            0x0c1017,
            [lateral, 1.588, depth - 0.015],
            [lateral, 1.626, depth - 0.003],
            0.004,
            0.003,
            3,
          );
        }
    }
    if (masked) {
      body.rod(edge, [0, 1.568, 0.164], [0, 1.659, 0.191], 0.002, 0.009, 4);
      body.rod(brass, [0, 1.649, 0.19], [0, 1.704, 0.185], 0.008, 0.014, 4);
      body.rod(brass, [0, 1.692, 0.184], [0, 1.824, 0.089], 0.012, 0.01, 4);
      body.rod(brass, [0, 1.824, 0.089], [0, 1.854, -0.028], 0.01, 0.009, 4);
    }
  }
  if (crest && !enemy) {
    body.rod(brass, [0, 1.81, 0], [0, 1.918, -0.026], 0.028, 0.019);
    body.fold = 0.18;
    body.rod(cloth, [0, 1.901, -0.02], [0, 1.972, -0.143], 0.021, 0.047);
    body.rod(cloth, [0, 1.972, -0.143], [0, 1.929, -0.253], 0.046, 0.038);
    body.rod(cloth, [0, 1.929, -0.253], [0, 1.728, -0.339], 0.04, 0.003);
    if (close) body.rod(bone, [0, 1.999, -0.133], [0, 1.86, -0.349], 0.013, 0.002);
    body.fold = 0;
  }
}

export function harness(
  body: Sculpt,
  hood: boolean,
  rider: boolean,
  close: boolean,
  alternate: boolean,
) {
  const sides = close ? 10 : 6;
  body.loft(cloth, sides, [
    [rider ? 0.8 : 0.676, 0.242, 0.2],
    [0.876, 0.205, 0.153],
    [1.08, 0.154, 0.12],
  ]);
  body.loft(hood ? leather : alternate ? steel : iron, sides, [
    [0.983, 0.181, 0.143],
    [1.121, 0.156, 0.125],
    [1.326, 0.217, 0.172, 0.021],
    [1.427, 0.222, 0.143, 0.013],
    [1.503, 0.136, 0.111],
  ]);
  body.loft(leather, sides, [
    [0.991, 0.19, 0.155],
    [1.058, 0.182, 0.15],
  ]);
  if (!close) {
    body.rod(leather, [-0.134, 1.043, 0.113], [0.068, 1.327, 0.193], 0.032, 0.029, 4);
    body.rod(leather, [0.068, 1.327, 0.193], [0.172, 1.463, 0.092], 0.03, 0.032, 4);
    body.loft(iron, 6, [
      [1.424, 0.203, 0.165],
      [1.521, 0.148, 0.142],
    ]);
    return;
  }
  for (let plate = 0; plate < 3; plate++) {
    const top = 0.97 - plate * 0.076;
    const width = 0.19 + plate * 0.014;
    body.loft(hood ? leather : iron, sides, [
      [top - 0.054, width + 0.013, width * 0.85],
      [top + 0.033, width, width * 0.81],
    ]);
    body.loft(steel, sides, [
      [top - 0.056, width + 0.014, width * 0.86],
      [top - 0.046, width + 0.014, width * 0.86],
    ]);
  }
  body.rod(brass, [0, 1.024, 0.149], [0, 1.024, 0.172], 0.041, 0.038, 6);
  body.rod(leather, [-0.134, 1.043, 0.109], [0.062, 1.32, 0.193], 0.027);
  body.rod(leather, [0.062, 1.32, 0.193], [0.172, 1.466, 0.096], 0.028);
  body.rod(boot, [-0.164, 1.011, -0.033], [-0.272, 0.509, -0.284], 0.045, 0.024);
  body.rod(brass, [-0.17, 0.96, -0.059], [-0.161, 1.027, -0.026], 0.046, 0.047);
  for (const side of [-1, 1]) {
    body.rod(brass, [side * 0.156, 1.428, 0.113], [side * 0.154, 1.437, 0.145], 0.033, 0.026, 7);
    body.rod(brass, [side * 0.157, 1.442, 0.131], [0, 1.367, 0.194], 0.007);
    body.rod(edge, [side * 0.144, 1.258, 0.147], [side * 0.066, 1.126, 0.122], 0.007, 0.001, 3);
  }
}

const repairs = { Hunter: 0xb4c3bf, Steward: 0xd2ae65, Shield: 0x91b1ce, Raider: 0xc77543 };

function regalia(body: Sculpt, person: Colours) {
  const { cut, grade, wounds, specialty } = person;
  const trim = specialty ? repairs[specialty] : brass;
  body.joint = 1;
  body.loft(brass, 12, [
    [1.713, 0.157, 0.182],
    [1.76, 0.159, 0.183],
  ]);
  for (const side of [-1, 1]) {
    const blades = cut === 0 ? 1 : cut === 1 ? 4 : 3;
    for (let blade = 0; blade < blades; blade++) {
      const root = side * (0.116 - blade * 0.029);
      const height =
        cut === 0 ? 2.21 : cut === 1 ? 2.03 - blade * 0.069 : 1.97 + (blade % 2) * 0.09;
      const span =
        side * (cut === 0 ? 0.028 : cut === 1 ? 0.32 + blade * 0.026 : 0.2 - blade * 0.067);
      body.rod(
        blade % 2 ? trim : bone,
        [root, 1.747, 0],
        [span, height, cut === 0 ? -0.36 : -0.13],
        0.059,
        cut === 2 ? 0.029 : 0.003,
        5,
      );
    }
  }
  body.joint = 0;
  if (grade === 'Lord') {
    body.loft(brass, 14, [
      [1.341, 0.242, 0.217, 0.03],
      [1.474, 0.254, 0.212],
      [1.546, 0.157, 0.17],
    ]);
    body.loft(edge, 14, [
      [1.353, 0.249, 0.22, 0.03],
      [1.369, 0.251, 0.221, 0.03],
    ]);
  }
  if (wounds) {
    for (let band = 0; band < Math.min(wounds + 1, 4); band++) {
      const up = 1.11 + band * 0.041;
      body.loft(band % 2 ? brass : bone, 8, [
        [up, 0.098, 0.1, 0.088, 0.278],
        [up + 0.027, 0.095, 0.102, 0.088, 0.278],
      ]);
    }
    body.rod(iron, [0.37, 1.1, 0.085], [0.37, 1.27, 0.058], 0.018);
  }
  for (let row = 0; row <= 9; row++) {
    const drop = row / 9;
    body.fold = drop;
    for (let col = 0; col <= 16; col++) {
      const across = col / 8 - 1;
      const drape = drop * (0.49 + hem(cut, across) * 0.65);
      const fold = Math.sin(col * 2.3 + drop * 1.4);
      const mend = grade !== 'Captain' && col >= 3 && col <= 6 && row >= 5 && row <= 7;
      const vertex = body.point(
        [
          across * (0.283 + drop * 0.215),
          1.53 - drape + fold * drop * 0.046,
          -0.174 - drape * 0.41 + across * across * 0.14 + fold * 0.051,
        ],
        mend
          ? (row + col) % 2
            ? trim
            : cloth
          : row === 8 || Math.abs(across) === 1
            ? trim
            : row === 2
              ? cloth
              : bone,
        0.76 + fold * 0.18,
      );
      if (row && col) body.quad(vertex - 18, vertex - 17, vertex, vertex - 1);
    }
  }
  body.fold = 0;
}

export type Role = 'bearer' | 'crew' | 'escort' | 'streamer' | 'porter' | 'courier';

function gauntlet(body: Sculpt, palm: Point, side: number, close: boolean) {
  const [east, up, north] = palm;
  body.loft(leather, close ? 8 : 5, [
    [up - 0.047, 0.038, 0.041, north - 0.016, east],
    [up + 0.009, 0.064, 0.061, north, east],
    [up + 0.078, 0.051, 0.048, north + 0.004, east],
  ]);
  if (!close) return;
  for (let finger = 0; finger < 4; finger++) {
    const rise = up - 0.021 + finger * 0.024;
    const knuckle: Point = [east + side * 0.026, rise, north + 0.051];
    body.rod(
      finger === 3 ? steel : 0x785137,
      [east + side * 0.055, rise, north],
      knuckle,
      0.014,
      0.016,
      4,
    );
    body.rod(
      0x593a29,
      knuckle,
      [east - side * 0.028, rise + 0.006, north + 0.044],
      0.015,
      0.012,
      4,
    );
  }
  body.rod(
    0x845838,
    [east - side * 0.041, up + 0.074, north - 0.012],
    [east - side * 0.031, up + 0.022, north + 0.054],
    0.026,
    0.017,
    6,
  );
}

export function soldier(
  kind: Troop,
  detail: number,
  alternate = false,
  role?: Role,
  enemy = false,
  officer?: Colours,
) {
  const body = new Sculpt();
  const rider = mounted(kind),
    close = detail === 2,
    bow = ranged(kind),
    hood =
      kind === 'moth' || kind === 'scout' || kind === 'archer' || (kind === 'levy' && alternate);
  const distant = !detail || detail === 3;
  const sides = close ? 8 : distant ? 3 : 5;
  body.openJoints = distant;
  if (rider) horse(body, detail, alternate);
  for (const side of [-1, 1]) {
    const hip = side * 0.099,
      knee = side * (rider ? 0.39 : 0.125),
      foot = side * (rider ? 0.425 : 0.14);
    const ahead = rider ? 0.39 : 0.063 + side * (role === 'crew' ? 0.19 : 0.087),
      ankle = rider ? (alternate ? 0.09 : 0.037) : side * (role === 'crew' ? 0.33 : 0.116);
    if (rider && detail) {
      const buckle: Point = [foot + side * 0.059, 0.455, ankle + 0.099];
      const bend: Point = [foot + side * 0.024, 0.658, ankle + 0.052];
      body.rod(boot, [side * 0.334, 0.882, 0.057], bend, 0.028, 0.022, 4);
      body.rod(boot, bend, buckle, 0.022, 0.019, 4);
      body.rod(iron, buckle, [foot + side * 0.085, 0.214, ankle + 0.135], 0.018, 0.013, 4);
      body.rod(
        brass,
        [foot + side * 0.087, 0.212, ankle + 0.135],
        [foot - side * 0.082, 0.212, ankle + 0.135],
        0.018,
        0.014,
        4,
      );
    }
    body.stride = rider ? 0 : side;
    body.rod(mail, [hip, 0.94, 0], [knee, rider ? 0.68 : 0.46, ahead], 0.118, 0.085, sides);
    body.rod(
      boot,
      [knee, rider ? 0.71 : 0.51, ahead],
      [foot, rider ? 0.31 : 0.071, ankle],
      0.089,
      0.059,
      sides,
    );
    if (distant) {
      const sole = rider ? 0.2 : 0.009;
      body.loft(boot, 4, [
        [sole, 0.096, 0.181, ankle + 0.064, foot],
        [sole + 0.123, 0.076, 0.108, ankle, foot],
      ]);
    } else {
      if (rider) {
        body.loft(boot, 7, [
          [0.204, 0.078, 0.156, ankle + 0.067, foot],
          [0.244, 0.086, 0.166, ankle + 0.077, foot],
          [0.319, 0.075, 0.099, ankle + 0.033, foot],
        ]);
      } else {
        body.loft(boot, 6, [
          [0.013, 0.084, 0.157, ankle + 0.061, foot],
          [0.087, 0.078, 0.139, ankle + 0.048, foot],
          [0.171, 0.063, 0.072, ankle, foot],
        ]);
        body.rod(iron, [foot, 0.17, ankle], [knee, 0.412, ahead], 0.065, 0.093, 6);
      }
      body.rod(
        boot,
        [foot, rider ? 0.31 : 0.074, ankle - 0.048],
        [foot, rider ? 0.274 : 0.047, ankle + 0.164],
        0.074,
        0.052,
        6,
      );
      if (close) {
        body.rod(
          iron,
          [knee, rider ? 0.739 : 0.54, ahead],
          [knee, rider ? 0.61 : 0.417, ahead],
          0.085,
          0.078,
          7,
        );
        body.rod(
          steel,
          [knee, rider ? 0.619 : 0.413, ahead],
          [foot, rider ? 0.393 : 0.169, ankle],
          0.078,
          0.059,
          7,
        );
        body.rod(
          leather,
          [foot, rider ? 0.407 : 0.19, ankle],
          [foot, rider ? 0.371 : 0.145, ankle],
          0.066,
          0.061,
          6,
        );
      }
    }
    body.stride = 0;
  }
  body.openJoints = false;
  if (detail) {
    harness(body, hood, rider, close, alternate);
    if (!officer) mantle(body, close, !alternate, hood || alternate);
    body.joint = 1;
    helm(body, hood, close, alternate && (rider || kind === 'warden'), enemy, alternate);
    body.joint = 0;
    if (!bow && role !== 'crew' && role !== 'porter' && !rider) {
      body.swing = -2;
      body.joint = 7;
      shield(body, close, kind !== 'warden');
      body.joint = 0;
      body.swing = 0;
    }
  } else {
    body.loft(cloth, 5, [
      [0.68, 0.24, 0.21],
      [1.08, 0.17, 0.14],
      [1.47, 0.255, 0.17],
    ]);
    body.joint = 1;
    body.openJoints = true;
    body.loft(mail, 6, [
      [1.383, 0.197, 0.176],
      [1.504, 0.111, 0.12],
      [1.619, 0.144, 0.18, 0.028],
    ]);
    body.loft(enemy ? 0x13121a : alternate ? cheek : complexion, 6, [
      [1.612, 0.138, 0.169, 0.025],
      [1.681, 0.141, 0.183, 0.023],
    ]);
    body.rod(iron, [0, 1.594, 0.199], [0, 1.69, 0.219], 0.021, 0.026, 3);
    body.openJoints = false;
    body.loft(enemy ? 0x211c24 : hood ? cloth : alternate ? iron : steel, 5, [
      [1.674, 0.155, 0.212, 0.028],
      [1.79, 0.106, 0.125],
      [1.83, 0.054, 0.058, -0.047],
    ]);
    body.loft(alternate ? 0x906c43 : 0x56616a, 5, [
      [1.668, 0.152, 0.217, 0.031],
      [1.705, 0.149, 0.202, 0.026],
    ]);
    if (enemy)
      body.loft(0x1c171e, 4, [
        [1.727, 0.053, 0.186],
        [2.025, 0.026, 0.073, -0.125],
      ]);
    body.joint = 0;
    if (!officer) mantle(body, false, !alternate, hood || alternate, true);
    if (!bow && role !== 'crew' && role !== 'porter' && !rider) {
      body.swing = -2;
      body.joint = 7;
      shield(body, false, kind !== 'warden', true);
      body.joint = 0;
      body.swing = 0;
    }
  }
  for (const side of [-1, 1]) {
    const elbow: Point = [side * 0.279, bow ? 1.207 : 1.13, bow && side < 0 ? 0.268 : 0.085];
    const palm: Point =
      role === 'courier' && side > 0
        ? [0.34, 1.51, 0.33]
        : role === 'porter'
          ? [side * 0.417, 1.21, 0.093]
          : role === 'crew'
            ? [side * 0.207, 1.203, 0.42]
            : role === 'bearer' && side > 0
              ? [0.301, 1.21, 0.29]
              : rider && side < 0
                ? [-0.144, 1.26, 0.35]
                : bow
                  ? side === 1
                    ? kind === 'archer'
                      ? [-0.118, 1.35, 0.135]
                      : [0.09, 1.31, 0.12]
                    : [-0.205, 1.29, 0.53]
                  : [side * 0.301, 1.21, 0.29];
    const drawing = kind === 'archer' && side > 0 && !role;
    if (drawing) body.joint = 9;
    const hinge =
      drawing || (rider && side < 0) || (role === 'bearer' && side > 0) ? undefined : elbow;
    body.rod(mail, [side * 0.211, 1.425, 0], elbow, 0.093, 0.068, detail ? 5 : 3, false, hinge);
    body.joint = 0;
    if (detail) {
      body.loft(hood ? leather : steel, sides, [
        [1.337, 0.111, 0.132, 0, side * 0.228],
        [1.447, 0.093, 0.119, 0, side * 0.216],
        [1.492, 0.046, 0.066, 0, side * 0.21],
      ]);
      if (close && !drawing) {
        for (let plate = 0; plate < 2; plate++) {
          const line = 1.33 - plate * 0.067,
            across = side * (0.24 + plate * 0.014);
          body.loft(iron, 7, [
            [line - 0.046, 0.106, 0.125, 0.029, across],
            [line + 0.021, 0.1, 0.118, 0.022, across],
          ]);
          body.loft(brass, 7, [
            [line - 0.046, 0.108, 0.128, 0.029, across],
            [line - 0.034, 0.108, 0.128, 0.029, across],
          ]);
        }
        if (kind === 'moth')
          for (let vane = 0; vane < 3; vane++)
            body.rod(
              vane === 0 ? brass : bone,
              [side * 0.229, 1.443, -0.069],
              [side * (0.369 + vane * 0.024), 1.622 - vane * 0.068, -0.22 - vane * 0.052],
              0.029,
              0.001,
              4,
            );
      }
    }
    body.swing =
      role === 'courier' ||
      role === 'porter' ||
      role === 'crew' ||
      role === 'bearer' ||
      (rider && side < 0)
        ? 0
        : bow
          ? -1
          : side === 1
            ? rider
              ? 2
              : 1
            : -2;
    if (drawing) body.joint = 9;
    if (role === 'bearer' && side > 0) body.joint = 8;
    if (!role && !bow && !rider && side > 0) body.joint = 11;
    body.rod(iron, elbow, palm, 0.068, 0.05, detail ? 6 : 3, true, hinge);
    if (!detail)
      body.rod(leather, palm, [palm[0], palm[1] + 0.076, palm[2] + 0.025], 0.065, 0.049, 4);
    if (detail) {
      gauntlet(body, palm, side, close);
      if (role === 'crew') {
        for (let finger = -1; finger < 3; finger++) {
          const across = palm[0] + (finger - 0.5) * 0.032;
          body.rod(0x96603d, [across, 1.251, 0.421], [across, 1.231, 0.503], 0.018, 0.016, 5);
          body.rod(boot, [across, 1.231, 0.503], [across, 1.159, 0.491], 0.016, 0.013, 5);
        }
      }
    }
    body.joint = 0;
    body.swing = 0;
  }
  body.swing = rider ? 2 : 1;
  if (!role || role === 'streamer')
    weapon(body, kind, close, role === 'streamer', !detail, alternate);
  if (role === 'courier') {
    body.swing = 0;
    body.rod(brass, [0.34, 1.39, 0.33], [0.34, 2.12, 0.33], 0.029, 0.023, 6);
    body.rod(bone, [0.34, 1.78, 0.33], [0.34, 2.1, 0.33], 0.071, 0.066, 8);
    body.rod(0x922b1c, [0.34, 1.916, 0.33], [0.34, 1.963, 0.33], 0.074, 0.074, 8);
    body.rod(brass, [0.34, 1.94, 0.392], [0.34, 1.94, 0.414], 0.051, 0.046, 7);
    for (let knot = 0; knot <= 8; knot++) {
      const drop = knot / 8;
      body.fold = drop;
      const up = 1.93 - drop * 0.18 + Math.sin(drop * 9) * 0.037;
      const start = body.point([0.37, up, 0.33 - drop * 0.94], bone);
      body.point([0.38, up - 0.085, 0.33 - drop * 0.94], brass);
      if (knot) body.quad(start - 2, start - 1, start + 1, start);
    }
    body.fold = 0;
  }
  if (officer) {
    body.swing = body.joint = 0;
    regalia(body, officer);
  }
  return body.finish();
}
