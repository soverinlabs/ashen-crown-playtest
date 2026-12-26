import type { Object3D } from 'three/webgpu';
import { part } from '../ride/actor';
import { brass, edge, iron, steel } from '../army/sculpt';
import { Carving } from './paint';

export function prisonCage(body: Object3D) {
  const hide = 0x632f19,
    red = 0xb31719,
    gold = 0xffce58;
  const rust = 0x674634;
  const cage = new Carving();
  for (const side of [-1, 1]) {
    cage.block(hide, side * 0.48, 1.54, 0, 0.1, 0.105, 1.44);
    cage.block(hide, 0, 1.54, side * 0.657, 0.94, 0.105, 0.091);
    cage.block(iron, side * 0.493, 0.792, 0, 0.115, 0.057, 1.4);
    for (const end of [-1, 1]) {
      const x = side * 0.52,
        z = end * 0.62;
      cage.block(iron, x, 1.14, z, 0.08, 0.86, 0.078);
      cage.block(iron, side * 0.547, 0.92, z, 0.047, 1.345, 0.124);
      cage.block(rust, x, 1.56, z, 0.114, 0.13, 0.162);
      if (side === 1) cage.block(iron, 0, 0.497, end * 0.74, 0.98, 0.085, 0.046);
      cage.block(iron, side * 0.374, 0.51, end * 0.738, 0.08, 0.54, 0.051);
    }
  }
  const wood = cage.mesh();
  wood.castShadow = wood.receiveShadow = true;
  body.add(wood);
  part(body, (b) => {
    for (const side of [-1, 1]) {
      const x = 0.482 * side;
      for (let i = -2; i <= 2; i++) {
        const z = i * 0.21;
        b.rod(iron, [x, 0.8, z], [x, 1.52, z], 0.027, 0.024, 8);
        for (const y of [0.8, 1.435])
          b.rod(i % 2 ? rust : steel, [x, y, z], [x, y + 0.052, z], 0.041, 0.038, 8);
      }
      for (const end of [-1, 1]) {
        const z = end * 0.62;
        for (const y of [0.32, 0.67, 1.05, 1.51]) {
          b.rod(
            y === 1.05 ? rust : steel,
            [0.567 * side, y, z],
            [0.596 * side, y, z],
            0.034,
            0.016,
            8,
          );
        }
        for (const y of [0.31, 0.5, 0.69])
          b.rod(
            steel,
            [side * 0.374, y, end * 0.76],
            [side * 0.374, y, end * 0.79],
            0.035,
            0.018,
            8,
          );
      }
    }
    // Bent roof hoops make the prison van identifiable above the surrounding heads.
    for (const z of [-0.63, 0, 0.63]) {
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 8,
          c = ((i + 1) * Math.PI) / 8;
        b.rod(
          iron,
          [0.48 * Math.cos(a), 1.55 + 0.24 * Math.sin(a), z],
          [0.48 * Math.cos(c), 1.55 + 0.24 * Math.sin(c), z],
          0.034,
          0.034,
          8,
        );
      }
    }
    b.rod(iron, [0, 1.79, -0.65], [0, 1.79, 0.65], 0.03);
    for (let i = -2; i <= 2; i++)
      b.rod(iron, [i * 0.162, 0.74, 0.647], [i * 0.162, 1.52, 0.647], 0.024);
  });
  const gate = part(
    body,
    (b) => {
      for (const x of [-0.405, -0.206, 0, 0.206, 0.405]) {
        b.rod(iron, [x, -0.731, 0], [x, 0, 0], 0.029, 0.031, 8);
      }
      for (const y of [0, -0.7]) b.rod(iron, [-0.475, y, 0], [0.475, y, 0], 0.054, 0.054, 8);
      for (const side of [-1, 1]) {
        const x = side * 0.327;
        b.rod(steel, [x - 0.082, 0, 0], [x + 0.082, 0, 0], 0.066, 0.066, 10);
        b.rod(brass, [x - 0.025, 0, 0], [x + 0.025, 0, 0], 0.069, 0.069, 10);
        b.rod(rust, [x, 0, 0], [x, -0.22, 0], 0.044, 0.019, 8);
      }
      // The lock shares the guard's gold key and red wax colours.
      b.rod(red, [0, -0.54, 0.044], [0, -0.54, -0.055], 0.207, 0.198, 8);
      b.rod(gold, [0, -0.54, -0.055], [0, -0.54, -0.09], 0.166, 0.15, 8);
      b.rod(iron, [0, -0.504, -0.09], [0, -0.504, -0.102], 0.057, 0.057, 14);
      b.rod(iron, [0, -0.527, -0.1], [0, -0.637, -0.1], 0.024, 0.048, 6);
    },
    0,
    1.51,
    -0.722,
  );
  gate.name = 'PrisonGate';
  const bolt = part(
    body,
    (b) => {
      b.rod(steel, [-0.186, 0, 0], [0.36, 0, 0], 0.026, 0.026, 8);
      b.rod(brass, [0.21, 0, 0], [0.21, 0.113, 0], 0.026, 0.041, 8);
    },
    0,
    0.787,
    -0.815,
  );
  bolt.name = 'PrisonLatch';
  return { gate, bolt };
}

export function prisonerChain(stage: Object3D) {
  const tether = part(stage, (b) => {
    // Alternating open links catch the light against Marcus’s dark sleeve.
    for (let i = 0; i < 7; i++) {
      const link = (a: number): [number, number, number] => [
        i % 2 ? 0 : 0.047 * Math.sin(a),
        i % 2 ? 0.047 * Math.sin(a) : 0,
        (i + 0.5 + 0.64 * Math.cos(a)) / 7,
      ];
      for (let j = 0; j < 8; j++) {
        b.rod(
          i % 3 ? edge : brass,
          link((j * Math.PI) / 4),
          link(((j + 1) * Math.PI) / 4),
          0.019,
          0.019,
          5,
        );
      }
    }
  });
  tether.name = 'MarcusRestraint';
  return tether;
}
