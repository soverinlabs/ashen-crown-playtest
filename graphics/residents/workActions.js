import { forge, socket } from './final/duel/steel.js';
import * as T from 'three';
import {
  V,
  oak,
  pine,
  walnut,
  iron,
  steel,
  brass,
  flax,
  red,
  paper,
  part,
  bench,
  sack,
  hammer,
  book,
} from './workGeometry.js';
const { PI, sin, cos } = Math;
const ease = T.MathUtils.smoothstep;
function place(node, x, y, z, rx = 0, ry = 0, rz = 0) {
  node.position.set(x, y, z);
  node.rotation.set(rx, ry, rz);
  return [x, y, z];
}
function grip(node, x = 0, y = 0, z = 0, angle = -0.24, roll = 0, curl = 0.85) {
  const p = V(x, y, z).applyQuaternion(node.quaternion).add(node.position);
  return [p.x, p.y, p.z, angle, roll, curl];
}
function rail(s) {
  part(s, 'quay rail', ({ box, rod, ring }) => {
    box(0, 0.972, 0.535, 1.06, 0.086, 0.132, oak);
    for (const a of [-1, 1]) {
      box(0.416 * a, 0.49, 0.535, 0.118, 0.979, 0.118, walnut);
      for (const h of [0.095, 0.81, 0.982]) {
        box(0.416 * a, h, 0.535, 0.128, 0.054, 0.148, iron);
        rod(0.416 * a, h, 0.454, 0.416 * a, h, 0.616, 0.011, brass);
      }
      rod(0.416 * a, 0.644, 0.535, 0.147 * a, 0.938, 0.535, 0.036, oak);
      rod(0.416 * a, 0.945, 0.535, 0.416 * a, 1.025, 0.535, 0.015, brass);
    }
  });
}
function letter(s) {
  return part(s, 'sealed letter', ({ box, ball }) => {
    box(0, 0, 0, 0.159, 0.106, 0.009, paper);
    box(0, 0, 0.006, 0.004, 0.11, 0.003, red);
    ball(0, 0, 0.01, 0.016, 0.016, 0.007, red);
  });
}
export function routine(s, c, job, id) {
  const phase = ((id * 1.618) % 1) * 1.17,
    freq = 2.55 + 0.24 * cos(id),
    wave = (t) => sin(t * freq + phase),
    cycle = (t) => 0.5 - 0.5 * cos(t * freq + phase);
  const both = (y, z, x = 0.15) => ({ l: [x, y, z], r: [-x, y, z] });
  switch (job) {
    case 0: {
      // Farmer tightens a seed sack resting on a crate.
      const bag = sack(s);
      place(bag, 0, 0.35, 0.469);
      part(s, 'field crate', ({ box, ball, rod }) => {
        for (let i = 0; i < 4; i++)
          box(0, 0.05 + i * 0.086, 0.467, 0.51, 0.081, 0.469, i % 2 ? pine : oak);
        for (const a of [-1, 1]) {
          for (const b of [-1, 1]) {
            box(a * 0.213, 0.175, 0.467 + b * 0.242, 0.048, 0.35, 0.022, walnut);
            box(a * 0.262, 0.175, 0.467 + b * 0.195, 0.021, 0.345, 0.052, walnut);
            for (const y of [0.044, 0.307]) {
              box(a * 0.218, y, 0.467 + b * 0.255, 0.062, 0.038, 0.008, iron);
              ball(a * 0.213, y, 0.467 + b * 0.26, 0.009, 0.009, 0.004, brass);
              ball(a * 0.273, y, 0.467 + b * 0.192, 0.006, 0.009, 0.009, brass);
            }
          }
          box(a * 0.265, 0.174, 0.467, 0.021, 0.033, 0.477, oak, -0.53 * a);
          box(0, 0.179, 0.467 + a * 0.241, 0.496, 0.051, 0.018, oak, 0, 0, 0.51 * a);
        }
      });
      const knot = part(s, 'knotted drawstring', ({ cord, ring }) => {
        ring(0, 0.002, 0, 0.062, 0.008, flax);
        for (const a of [-1, 1])
          cord(
            [
              [0, 0, 0.05],
              [a * 0.064, -0.016, 0.043],
              [a * 0.156, 0.018, -0.025],
            ],
            0.006,
            flax,
          );
      });
      return (t, w) => {
        const pull = cycle(t * 1.5) * w;
        place(knot, 0, 0.675, 0.387);
        knot.scale.set(1 + 0.37 * pull, 1 + pull, 1);
        return {
          ...both(0.691 + 0.021 * pull, 0.362, 0.156 + 0.059 * pull),
          lean: (id % 2 ? 0.97 : 0.644) - 0.065 * pull,
          drop: (id % 2 ? 0.065 : 0.19) + 0.015 * wave(t),
          back: id % 2 ? 0.105 : 0.074,
          look: 0.79,
        };
      };
    }
    case 1: {
      // Raised palm and leather case.
      const dispatch = part(c, 'dispatch case', ({ box, ball }) => {
        box(0, 0, 0, 0.075, 0.23, 0.25, walnut);
        box(0.039, 0.043, 0, 0.014, 0.115, 0.24, oak);
        for (const z of [-0.077, 0.077]) box(0.049, -0.021, z, 0.008, 0.173, 0.021, red);
        ball(0.054, 0.017, 0, 0.006, 0.019, 0.019, brass);
      });
      return (t, w) => {
        const halt = ease(t, 0.22, 1.1) * (1 - ease(t, 3.2, 4));
        place(dispatch, 0.294, 1.063, 0.078, -0.15, 0.08, -0.18);
        return {
          l: [0.309, 0.957, 0.17, -0.16],
          lk: 1,
          r: [
            -0.29 - 0.077 * halt,
            1.05 + 0.491 * halt,
            0.259 + 0.071 * halt,
            -0.23 + 2.02 * halt,
            -0.83,
            0.01,
          ],
          turn: -0.13 * halt,
          scan: 0.37 * wave(t * 0.53),
          lean: -0.04,
          look: -0.07,
        };
      };
    }
    case 2: {
      const register = book(c);
      const leaf = part(c, 'leaf', ({ box }) => {
        box(0.085, 0, 0, 0.17, 0.003, 0.217, paper);
        for (let i = 0; i < 8; i++)
          box(0.082, -0.002, 0.021 * i - 0.076, 0.113, 0.001, 0.002, walnut);
      });
      return (t, w) => {
        const flip = ease(t, 0.58, 2.21),
          a = PI * (1 - flip);
        const pos = place(
          register,
          0.1 - 0.096 * w,
          0.975 + 0.163 * w,
          0.29 + 0.066 * w,
          -0.02 - 0.39 * w,
        );
        place(leaf, ...pos, register.rotation.x, 0, a);
        leaf.position.add(V(0, 0.046, 0).applyQuaternion(register.quaternion));
        const trace = grip(leaf, 0.142, 0.007, -0.053, 0.14, 0, 0.18);
        // Release at the spine. The falling leaf settles while the right hand braces its own cover.
        const settle = ease(flip, 0.37, 0.75);
        const edge = grip(register, -0.162, 0.016, -0.053, 0.14, 0, 0.42);
        const right = trace.map((v, i) => v + (edge[i] - v) * settle);
        return {
          l: grip(register, 0.12, -0.021, -0.047, 0.23),
          lk: 1,
          r: right,
          look: 0.49,
          turn: 0.07 * wave(t),
          lean: 0.094,
        };
      };
    }
    case 4: {
      rail(s);
      part(s, 'helm stand', ({ rod, box, ring }) => {
        box(0, 1.132, 0.537, 0.113, 0.261, 0.083, oak);
        rod(0, 1.192, 0.334, 0, 1.192, 0.61, 0.049, iron);
        ring(0, 1.182, 0.535, 0.069, 0.009, brass);
      });
      const wheel = part(s, 'helm', ({ ring, rod }) => {
        ring(0, 0, 0, 0.253, 0.021, oak, 0);
        ring(0, 0, 0.017, 0.253, 0.006, brass, 0);
        rod(0, 0, -0.052, 0, 0, 0.056, 0.058, walnut);
        rod(0, 0, -0.056, 0, 0, 0.059, 0.031, brass);
        for (let i = 0; i < 8; i++) {
          const a = (i * PI) / 4;
          rod(0, 0, 0, 0.332 * cos(a), 0.332 * sin(a), 0, 0.014, oak);
          rod(
            0.282 * cos(a),
            0.282 * sin(a),
            0,
            0.331 * cos(a),
            0.331 * sin(a),
            0,
            0.018,
            walnut,
            0.022,
          );
          rod(0.313 * cos(a), 0.313 * sin(a), 0, 0.32 * cos(a), 0.32 * sin(a), 0, 0.022, brass);
        }
      });
      return (t, w) => {
        const a = 0.65 * wave(t * 0.78) * w;
        place(wheel, 0, 1.192, 0.372, 0, 0, a);
        return {
          r: grip(wheel, -0.294, 0, 0),
          l: grip(wheel, 0.294, 0, 0),
          turn: 0.12 * a,
          lean: 0.098,
          scan: 0.54 * wave(t * 0.55),
          look: -0.03,
        };
      };
    }
    case 3: {
      rail(s);
      part(s, 'mooring', ({ rod, ring, cord }) => {
        rod(0.225, 1.004, 0.529, 0.225, 1.226, 0.529, 0.064, iron);
        rod(0.225, 1.211, 0.529, 0.225, 1.233, 0.529, 0.089, steel);
        for (let j = 0; j < 4; j++) ring(0.225, 1.025 + 0.028 * j, 0.529, 0.076, 0.014, flax);
        cord(
          [
            [0.28, 1.07, 0.53],
            [0.46, 1.031, 0.721],
            [0.54, 0.84, 1.18],
          ],
          0.014,
          flax,
        );
      });
      const line = part(s, 'working line', ({ rod }) => {
        rod(0, 0, 0, 0, 1, 0, 0.014, flax);
        for (let i = 0; i < 21; i++) rod(0, i / 21, 0, 0, i / 21 + 0.01, 0, 0.0146, 0xae7845);
      });
      const a = V(0.201, 1.114, 0.465);
      return (t, w) => {
        const pull = cycle(t * 1.16) * w;
        const b = V(-0.31, 1.015 + 0.068 * w, 0.451 - 0.196 * pull);
        const d = b.clone().sub(a);
        line.position.copy(a);
        line.scale.y = d.length();
        line.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
        const on = (q) => a.clone().lerp(b, q).toArray();
        return {
          l: on(0.16 + 0.09 * pull),
          r: on(0.85 - 0.102 * pull),
          turn: 0.174 * wave(t),
          lean: 0.158 - pull * 0.146,
          drop: 0.025 + 0.039 * pull,
          look: 0.31,
        };
      };
    }
    case 5: {
      rail(s);
      const chart = part(s, 'chart', ({ box, rod, cord }) => {
        box(0, 0, 0, 0.41, 0.007, 0.302, paper);
        for (const a of [-1, 1]) rod(a * 0.2, 0.018, -0.158, a * 0.2, 0.018, 0.158, 0.018, flax);
        cord(
          [
            [-0.19, 0.006, -0.093],
            [-0.105, 0.006, 0.04],
            [0.03, 0.006, 0.019],
            [0.148, 0.006, 0.09],
          ],
          0.003,
          walnut,
        );
        for (let i = 0; i < 6; i++) box(0, 0.004, i * 0.046 - 0.12, 0.381, 0.001, 0.001, oak);
      });
      place(chart, 0, 1.026, 0.494);
      return (t, w) => {
        const scan = ease(t, 1, 1.72) * (1 - ease(t, 2.8, 3.48));
        chart.scale.x = 0.19 + 0.81 * w;
        return {
          l: [0.188 * w, 1.057, 0.373],
          r: [-0.188 * w, 1.057, 0.373],
          scan: 0.42 * scan,
          look: 0.581 - 0.72 * scan,
          lean: 0.203 - 0.182 * scan,
        };
      };
    }
    case 6: {
      rail(s);
      part(s, 'net', ({ cord }) => {
        for (let i = 0; i < 12; i++) {
          const x = i * 0.047 - 0.26,
            y = 0.993 - 0.067 * i;
          cord(
            [
              [x, 0.236, 0.409],
              [x * 0.78, 0.731, 0.384],
              [x, 1.025, 0.465],
            ],
            0.0036,
            0x8c9d82,
          );
          cord(
            [
              [-0.262, y, 0.415],
              [0, y - 0.035, 0.38],
              [0.26, y, 0.419],
            ],
            0.0034,
            flax,
          );
        }
      });
      const needle = part(s, 'net shuttle', ({ rod }) =>
        rod(0, 0, -0.045, 0, 0.066, 0.123, 0.012, pine, 0.003),
      );
      return (t, w) => {
        place(
          needle,
          -0.145 + 0.088 * wave(t * 1.74) * w,
          1.025 + (0.004 + 0.052 * cycle(t)) * w,
          0.535 - 0.186 * w,
          0.374 * (1 - w) - 0.5 * w * wave(t),
          1.57 - 1.25 * w,
        );
        return {
          l: [0.069, 1.045, 0.419],
          r: grip(needle),
          look: 0.64,
          lean: 0.268,
          turn: 0.079 * wave(t),
        };
      };
    }
    case 7:
    case 22: {
      const smith = job === 22;
      if (!smith) {
        bench(s, 0.921);
        part(s, 'hull repair', ({ box, rod }) => {
          box(0, 0.966, 0.503, 0.943, 0.091, 0.181, pine);
          for (let i = 0; i < 5; i++)
            rod(i * 0.181 - 0.383, 1.008, 0.487, i * 0.181 - 0.383, 1.023, 0.487, 0.012, iron);
        });
      } else
        part(s, 'anvil', ({ box, rod, ring }) => {
          rod(0, 0, 0.469, 0, 0.718, 0.469, 0.201, oak, 0.168);
          for (const y of [0.038, 0.614]) ring(0, y, 0.469, 0.197 - y * 0.049, 0.021, iron);
          box(0, 0.727, 0.469, 0.294, 0.074, 0.247, iron);
          box(0, 0.846, 0.469, 0.163, 0.191, 0.117, iron);
          box(0, 0.965, 0.469, 0.395, 0.106, 0.175, steel);
          rod(-0.186, 0.969, 0.469, -0.39, 0.995, 0.469, 0.072, iron, 0.008);
          box(-0.064, 1.035, 0.47, 0.231, 0.032, 0.05, 0xdc6135);
          for (const a of [-1, 1])
            rod(0.035, 1.041, 0.466 + a * 0.028, 0.246, 1.083, 0.326 + a * 0.018, 0.009, iron);
        });
      const tool = hammer(s, smith);
      return (t, w) => {
        const phase = (t * (smith ? 1.13 : 1.53)) % 1;
        const up = (ease(phase, 0.016, 0.635) - ease(phase, 0.65, 0.92)) * w;
        const a = -up * (smith ? 1.19 : 0.914);
        const down = 1 - w;
        const y = smith ? 1.057 : 1.051;
        // Rest the head on its side against the near edge and cant the handle down.
        place(
          tool,
          -0.081 + (smith ? 0.079 : -0.068) * down,
          y + w * ((smith ? 1.126 : 1.098) - y) + 0.068 * up + 0.051 * sin(down * PI),
          0.268 + 0.066 * up + down * (smith ? 0.139 : 0.242),
          a,
          -1.571 * down,
          1.57 * down,
        );
        return {
          l: smith ? [0.214, 1.081, 0.344] : [0.171, 1.046, 0.422],
          r: grip(tool, 0, 0, 0, 0.38 * up),
          lean: 0.217 - 0.14 * up,
          turn: -0.173 * up,
          look: 0.51,
          drop: 0.034 * (1 - up),
        };
      };
    }
    case 8: {
      part(s, 'lock', ({ box, rod, ball, ring }) => {
        for (let i = 0; i < 6; i++)
          box(i * 0.097 - 0.24, 0.612, 0.544, 0.095, 1.224, 0.067, i % 2 ? pine : oak);
        for (const y of [0.14, 0.9]) box(0, y, 0.494, 0.631, 0.053, 0.028, iron);
        box(0, 1.045, 0.486, 0.185, 0.154, 0.054, iron);
        for (const a of [-1, 1]) ball(0.061 * a, 1.059, 0.46, 0.011, 0.011, 0.009, brass);
        ring(0.136, 1.114, 0.425, 0.045, 0.008, brass, 0);
        rod(0.136, 1.149, 0.501, 0.136, 1.149, 0.425, 0.011, brass);
      });
      const key = part(s, 'brass key', ({ rod, ring }) => {
        rod(0, 0, -0.024, 0, 0, 0.119, 0.008, brass);
        ring(0, 0, -0.042, 0.026, 0.008, brass, 0);
      });
      return (t) => {
        place(key, 0, 1.034, 0.344, 0, 0, 1.51 * cycle(t));
        return {
          r: grip(key, 0, 0, -0.03, -0.05, sin(t)),
          l: [0.146, 1.109, 0.419],
          lean: 0.182 + 0.094 * cycle(t),
          turn: 0.144 * wave(t),
          look: 0.52,
        };
      };
    }
    case 9:
    case 19: {
      bench(s);
      const merchant = job === 9;
      part(s, 'treasury', ({ box, rod, ball }) => {
        for (const a of [-1, 1])
          for (let j = 0; j < 6; j++) {
            const x = 0.155 * a + 0.039 * (j % 3),
              z = 0.389 + 0.049 * (j % 2);
            rod(x, 0.97, z, x, 0.979 + 0.009 * j, z, 0.016, j % 2 ? steel : brass);
          }
        box(0, 1.012, 0.689, 0.347, 0.08, 0.154, walnut);
        for (const a of [-1, 1]) box(0.127 * a, 1.018, 0.687, 0.016, 0.092, 0.167, brass);
        ball(0, 1.009, 0.605, 0.013, 0.011, 0.006, brass);
      });
      const lid = part(s, 'lid', ({ box }) => box(0, 0, -0.079, 0.35, 0.026, 0.161, oak));
      if (merchant)
        part(s, 'scales', ({ rod, ball, ring }) => {
          rod(0, 0.97, 0.57, 0, 1.282, 0.57, 0.009, brass);
          rod(-0.187, 1.24, 0.57, 0.187, 1.267, 0.57, 0.006, brass);
          for (const a of [-1, 1]) {
            const y = 1.108 + a * 0.014;
            ball(0.176 * a, y, 0.57, 0.066, 0.012, 0.066, brass);
            for (const b of [-1, 1])
              rod(0.176 * a, y + 0.146, 0.57, 0.176 * a + b * 0.057, y, 0.57, 0.002, walnut);
            ring(0.176 * a, y + 0.01, 0.57, 0.067, 0.003, brass);
          }
        });
      const coin = part(s, 'silver', ({ rod }) => rod(0, -0.004, 0, 0, 0.004, 0, 0.021, steel));
      return (t, w) => {
        const arc = (t * 0.63 + phase) % 1,
          p = ease(arc, 0.06, 0.54),
          lift = sin(p * PI);
        place(lid, 0, 1.068, 0.763, 1.34 * w);
        place(coin, -0.144 + 0.244 * p, 0.982 + 0.118 * lift * w, 0.39);
        return {
          r: grip(coin, 0, 0.019, -0.014, -0.82),
          l: [0.209, 1.041, 0.392],
          lean: 0.23 + 0.057 * wave(t),
          look: 0.68,
          turn: 0.215 * p,
        };
      };
    }
    case 10: {
      bench(s, 0.861);
      const basket = part(s, 'produce', ({ rod, ball, ring }) => {
        rod(0, 0, 0, 0, 0.175, 0, 0.131, oak, 0.19);
        for (let i = 0; i < 11; i++)
          ring(0, 0.015 * i + 0.011, 0, 0.14 + 0.005 * i, 0.0077, i % 2 ? flax : pine);
        for (let i = 0; i < 24; i++) {
          const a = (i * PI) / 12;
          rod(0.14 * cos(a), 0.012, 0.14 * sin(a), 0.19 * cos(a), 0.17, 0.19 * sin(a), 0.004, flax);
        }
        for (let i = 0; i < 12; i++) {
          const a = i * 2.4,
            r = 0.043 * Math.sqrt(i),
            x = r * cos(a),
            z = r * sin(a),
            y = 0.233 - 0.006 * i;
          ball(x, y, z, 0.043, 0.039, 0.043, [0xb13d1e, 0xa2aa39, 0xd5a844][i % 3]);
          rod(x, y + 0.03, z, x + 0.005, y + 0.049, z, 0.002, walnut);
        }
      });
      return (t, w) => {
        const lift = cycle(t) * w;
        place(basket, 0.053 * wave(t), 0.861 + 0.185 * lift, 0.484 - 0.124 * lift);
        return {
          l: grip(basket, 0.174, 0.132, -0.051),
          r: grip(basket, -0.174, 0.132, -0.051),
          drop: 0.057 * (1 - lift),
          lean: 0.248 - 0.177 * lift,
          look: 0.434,
        };
      };
    }
    case 11: {
      bench(s, 0.689);
      place(sack(s), 0, 0.689, 0.484);
      part(s, 'hopper', ({ rod, box }) => {
        for (const a of [-1, 1]) {
          box(0.19 * a, 0.961, 0.682, 0.049, 0.559, 0.06, oak);
          box(0.19 * a, 1.16, 0.682, 0.054, 0.047, 0.067, iron);
          rod(0.19 * a, 1.02, 0.68, 0.091 * a, 1.211, 0.566, 0.017, oak);
        }
        rod(0, 1.127, 0.525, 0, 1.302, 0.56, 0.043, walnut, 0.144);
        box(0.024, 1.22, 0.65, 0.43, 0.041, 0.052, pine);
        rod(0, 1.127, 0.525, 0, 1.208, 0.54, 0.046, iron, 0.087);
      });
      const grain = part(s, 'grain', ({ rod }) =>
        rod(0, 0, 0, 0, 0.154, 0.041, 0.018, flax, 0.013),
      );
      const gate = part(s, 'gate', ({ box }) => box(-0.094, 0, 0, 0.3, 0.019, 0.128, iron));
      return (t, w) => {
        const flow = cycle(t) * w;
        place(grain, 0, 0.993, 0.477);
        grain.scale.x = grain.scale.z = 0.02 + flow;
        place(gate, -flow * 0.102, 1.123, 0.527);
        return {
          l: [0.101, 1.029, 0.356],
          r: grip(gate, -0.137, 0, -0.066),
          look: 0.46,
          lean: 0.189,
          turn: 0.118 * wave(t),
        };
      };
    }
    case 12: {
      bench(s, 0.931, 0.71);
      const paddle = part(s, 'bread', ({ rod, box, ball }) => {
        rod(0, 0, -0.247, 0, 0, 0.101, 0.018, oak);
        box(0, 0, 0.232, 0.221, 0.022, 0.298, pine);
        ball(0, 0.053, 0.233, 0.098, 0.068, 0.116, 0xb96424);
        for (let i = 0; i < 3; i++)
          box(0, 0.117, 0.232 + 0.042 * (i - 1), 0.089, 0.006, 0.009, flax, 0, 0.32);
      });
      return (t, w) => {
        const pull = cycle(t) * w;
        place(
          paddle,
          0.095 - 0.194 * pull,
          0.949 + 0.087 * pull,
          0.483 - 0.151 * pull,
          -0.069 * pull,
          0.744 - 0.876 * pull,
        );
        return {
          l: grip(paddle, 0, 0, 0.008),
          r: grip(paddle, 0, 0, -0.138),
          lean: 0.291 - 0.21 * pull,
          turn: 0.113 * wave(t),
          look: 0.396,
        };
      };
    }
    case 13: {
      part(s, 'drivers bench', ({ rod, ring, box }) => {
        box(0, 0.512, -0.241, 0.634, 0.067, 0.21, pine);
        box(0, 0.666, -0.337, 0.656, 0.271, 0.059, oak);
        box(0, 0.435, -0.367, 0.536, 0.078, 0.33, walnut);
        box(0, 0.356, -0.507, 0.471, 0.118, 0.068, oak);
        box(0, 0.351, 0.436, 0.601, 0.044, 0.055, walnut);
        rod(-0.284, 0.268, -0.507, -0.285, 0.351, 0.436, 0.026, oak);
        for (const a of [-1, 1]) {
          box(0.236 * a, 0.345, -0.507, 0.076, 0.157, 0.097, walnut);
          rod(0.28 * a, 0.351, 0.436, 0.426 * a, 0.794, 1.59, 0.024, oak);
          rod(0.426 * a, 0.794, 1.59, 0.403 * a, 1.164, 1.81, 0.017, walnut);
          rod(0.403 * a, 1.164, 1.81, 0.27 * a, 1.463, 2.76, 0.014, walnut);

          rod(0.211 * a, 0.351, 0.436, 0.211 * a, 0.707, 0.436, 0.013, iron);
          rod(0.211 * a, 0.351, 0.436, 0.211 * a, 0.126, 0.436, 0.017, iron);
          ring(0.211 * a, 0.713, 0.436, 0.022, 0.007, brass, 0);
          rod(0.21 * a, 0.269, -0.507, 0.414 * a, 0.269, -0.507, 0.056, iron);
        }
      });
      for (const a of [-1, 1]) {
        const wheel = part(s, 'wheel', ({ ring, rod }) => {
          ring(0, 0, 0, 0.246, 0.022, oak, 0, PI / 2);
          ring(0, 0, 0, 0.264, 0.005, iron, 0, PI / 2);
          for (let j = 0; j < 8; j++)
            rod(0, 0, 0, 0, 0.247 * sin((j * PI) / 4), 0.247 * cos((j * PI) / 4), 0.01, pine);
          rod(-0.031, 0, 0, 0.031, 0, 0, 0.037, iron);
          rod(-0.04, 0, 0, 0.04, 0, 0, 0.014, brass);
        });
        place(wheel, 0.389 * a, 0.269, -0.507);
      }
      const step = part(s, 'step', ({ box, rod }) => {
        box(0, 0, -0.12, 0.484, 0.03, 0.244, oak);
        rod(-0.247, 0, 0, 0.247, 0, 0, 0.019, iron);
      });
      const bar = part(s, 'cart gate', ({ rod }) => {
        rod(0, 0, 0, 0, -0.083, -0.943, 0.024, oak);
        rod(0, -0.064, -0.71, 0, -0.059, -0.674, 0.029, brass);
      });
      const reins = [1, -1].map((a) =>
        part(s, 'rein', ({ rod }) => rod(0, 0, 0, 0, 1, 0, 0.009, walnut)),
      );
      return (t, w) => {
        place(step, 0, 0.126, 0.436, 1.57 * (1 - ease(w, 0.19, 0.68)));
        place(bar, 0.284, 0.351, 0.436, 0, 3.12 * (1 - ease(w, 0.11, 0.95)));
        const k = cycle(t),
          p = both(0.941 + 0.06 * k, 0.363 - 0.081 * k, 0.173);
        for (const [i, target] of [p.l, p.r].entries()) {
          target[0] += 0.074 * sin(t * 2.07);
          target[1] += (i ? 1 : -1) * 0.043 * k;
          const node = reins[i],
            a = V(...target);
          a.lerp(V(i ? -0.211 : 0.211, 0.713, 0.436), 1 - ease(w, 0.74, 1));
          node.position.copy(a);
          a.toArray(target);
          const d = V(i ? -0.403 : 0.403, 1.164, 1.81).sub(a);
          node.scale.y = d.length();
          node.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
        }
        const reach = ease(w, 0.25, 0.74);
        return {
          ...p,
          lk: reach,
          rk: reach,
          drop: 0.313,
          back: 0.183,
          lean: 0.19 - 0.084 * k,
          turn: 0.096 * wave(t),
          scan: 0.28 * wave(t),
          look: 0.034,
        };
      };
    }
    case 14: {
      const brush = part(s, 'brush', ({ box, rod }) => {
        box(0, 0, 0, 0.116, 0.069, 0.025, oak);
        box(0, 0, 0.025, 0.116, 0.066, 0.038, flax);
        for (const a of [-1, 1]) rod(0.042 * a, 0, 0, 0.042 * a, 0, -0.026, 0.008, walnut);
        rod(-0.043, 0, -0.027, 0.043, 0, -0.027, 0.011, walnut);
      });
      part(s, 'brush rack', ({ box, rod }) => {
        box(-0.31, 0.381, 0.418, 0.064, 0.762, 0.081, walnut);
        box(-0.31, 0.754, 0.422, 0.219, 0.04, 0.173, oak);
        rod(-0.31, 0.716, 0.415, -0.31, 0.767, 0.415, 0.022, iron);
      });
      return (t, w) => {
        place(
          brush,
          -0.31 + w * (0.213 + 0.125 * wave(t * 1.51)),
          0.81 + w * (0.392 + 0.157 * wave(t * 1.39)),
          0.413 + 0.049 * w + 0.006 * wave(t),
          -0.2 * w,
          0,
          0.19 * wave(t),
        );
        return {
          r: grip(brush, 0, 0, -0.027),
          l: [0.194, 1.238, 0.476, -0.06, 0, 0.04],
          look: 0.224,
          turn: 0.123 * wave(t),
          lean: 0.152,
        };
      };
    }
    case 15:
    case 24: {
      const guard = job === 15;
      const staff = part(c, 'staff' + guard, ({ rod, ring, cord }) => {
        rod(0, 0.019, 0, 0, guard ? 1.78 : 1.42, 0, 0.019, oak, 0.015);
        rod(0, 0, 0, 0, 0.073, 0, 0.02, iron);
        for (let i = 0; i < 14; i++)
          rod(0, 0.932 + i * 0.019, 0, 0, 0.949 + i * 0.019, 0, 0.021, i % 3 ? walnut : pine);
        if (guard) {
          rod(0, 1.747, 0, 0, 1.858, 0, 0.031, iron, 0.046);
          rod(0, 1.841, 0, 0, 2.091, 0, 0.047, steel, 0.001);
          for (const y of [1.72, 1.761]) ring(0, y, 0, 0.021, 0.006, brass);
          cord(
            [
              [0, 1.709, 0],
              [0.041, 1.626, 0.042],
              [0.04, 1.48, 0.075],
            ],
            0.017,
            red,
          );
        } else
          cord(
            [
              [0, 1.39, 0],
              [-0.011, 1.557, 0],
              [-0.106, 1.582, 0],
              [-0.149, 1.509, 0],
            ],
            0.018,
            oak,
          );
      });
      return (t, w) => {
        const plant = 1 - ease(t, 0.16, 0.72);
        place(
          staff,
          -0.346,
          0.126 * plant + 0.089 * (1 - w),
          0.212,
          0.115 * (1 - w),
          0,
          -0.062 + 0.049 * wave(t),
        );
        const lift = guard ? ease(t, 0.81, 1.32) - ease(t, 2.73, 3.7) : cycle(t * 0.57);
        return {
          r: grip(staff, 0, 1.047, 0, 0.198),
          rk: 1,
          l: [0.287 + 0.104 * lift, 0.849 + 0.442 * lift, 0.11 + 0.181 * lift, 0.36, 0, 0.04],
          scan: 0.44 * wave(t * 0.69),
          turn: 0.22 * wave(t * 0.69),
          lean: 0.043,
          look: 0.092,
        };
      };
    }
    case 16: {
      const sword = new T.Group();
      sword.name = 'Soldier sword';
      c.add(sword);
      forge(sword, id % 3);
      const shield = part(c, 'shield', ({ rod, ring, box, ball }) => {
        rod(0, 0, -0.028, 0, 0, 0.011, 0.285, red);
        ring(0, 0, 0.012, 0.274, 0.019, iron, 0);
        ring(0, 0, 0.015, 0.241, 0.006, brass, 0);
        ball(0, 0, 0.009, 0.085, 0.085, 0.056, steel);
        for (let i = 0; i < 12; i++) {
          const a = (i * PI) / 6;
          ball(0.259 * sin(a), 0.259 * cos(a), 0.022, 0.011, 0.011, 0.011, brass);
          rod(
            0.081 * sin(a),
            0.081 * cos(a),
            0.011,
            0.215 * sin(a),
            0.215 * cos(a),
            0.011,
            0.006,
            brass,
            0.002,
          );
        }
        box(0, 0, -0.073, 0.038, 0.236, 0.042, walnut);
        for (const a of [-1, 1]) box(0, a * 0.1, -0.05, 0.043, 0.034, 0.062, iron);
      });
      const up = V(0, 1, 0);
      function equip([left, right]) {
        c.updateWorldMatrix(true, false);
        const local = (b) => c.worldToLocal(V().setFromMatrixPosition(b.matrixWorld));
        const axis = up.clone().applyQuaternion(sword.quaternion);
        sword.position.copy(socket(right, axis, 0.02, local));
        const bar = up.clone().applyQuaternion(shield.quaternion);
        shield.position
          .copy(socket(left, bar, 0.023, local))
          .sub(V(0, 0, -0.073).applyQuaternion(shield.quaternion));
      }
      return (t, w) => {
        const lift = (ease(t, 0.34, 1.39) - ease(t, 2.69, 3.85)) * w;
        place(
          shield,
          0.321 - 0.19 * lift,
          0.938 + 0.296 * lift,
          0.279 + 0.176 * lift,
          -0.152 * lift,
          0.519 - 0.46 * lift,
          -0.156,
        );
        const tilt = 0.81 - 0.5 * lift;
        sword.rotation.set(tilt, 0.04, 0.16);
        return {
          equip,
          l: grip(shield, 0, 0, -0.074, -0.07, 0, 1.06),
          lk: 1,
          r: [
            -0.308,
            0.977 + 0.138 * lift,
            0.392 - 0.046 * lift,
            -Math.tan(tilt),
            Math.tan(tilt),
            1.04,
          ],
          rk: 1,
          lean: 0.097 * lift,
          turn: -0.131 * lift,
          drop: 0.053 * lift,
          look: -0.042,
          scan: -0.144 * wave(t),
        };
      };
    }
    case 17: {
      const note = letter(c);
      const satchel = part(c, 'messenger bag', ({ box, ball, cord }) => {
        box(0, 0, 0, 0.168, 0.151, 0.073, walnut);
        box(0, 0.034, 0.042, 0.173, 0.072, 0.025, oak);
        ball(0, 0.009, 0.057, 0.009, 0.011, 0.006, brass);
        cord(
          [
            [0.075, 0.06, 0],
            [0.078, 0.163, -0.071],
            [-0.072, 0.153, -0.079],
            [-0.074, 0.06, 0],
          ],
          0.014,
          walnut,
        );
      });
      place(satchel, -0.174, 0.886, 0.164, -0.07, -0.43, -0.07);
      return (t, w) => {
        const offer = w * (ease(t, 0.67, 1.98) - ease(t, 3.05, 4)),
          lift = w * (ease(t, 0.11, 0.68) - ease(t, 3.95, 4.58));
        place(
          note,
          -0.16 + 0.1 * offer,
          0.929 + 0.221 * lift + 0.065 * offer,
          0.167 + 0.068 * lift + 0.286 * offer,
          -0.12,
          -0.349 * offer,
          0.14,
        );
        return {
          r: grip(note, -0.054, -0.019, -0.021, 0.036),
          l: [0.101, 1.056, 0.233, -0.116],
          lean: 0.186 * offer,
          turn: -0.111 * offer,
          look: 0.41 * (1 - offer),
        };
      };
    }
    case 18: {
      bench(s, 0.984);
      const ledger = book(s);
      place(ledger, 0, 0.992, 0.464);
      const pen = part(s, 'pen', ({ rod, ball }) => {
        rod(0, 0, 0, 0, 0.145, -0.115, 0.003, walnut, 0.005);
        ball(0, 0.166, -0.122, 0.013, 0.065, 0.008, paper);
      });
      return (t, w) => {
        place(
          pen,
          -0.147 + 0.086 * cycle(t * 1.52),
          1.036,
          0.46 + 0.042 * wave(t * 0.66) * w + 0.071 * (1 - w),
          -0.9 * (1 - w),
          0,
          0.096 * wave(t),
        );
        return {
          r: grip(pen, 0, 0.047, -0.036, -0.84, 0, 0.45),
          l: [0.154, 1.054, 0.397, -0.67],
          look: 0.63,
          lean: 0.291,
          turn: 0.083 * wave(t),
        };
      };
    }
    case 20: {
      bench(s, 0.935);
      part(s, 'medical tray', ({ rod, ring, box, ball }) => {
        box(0, 0.951, 0.546, 0.438, 0.027, 0.28, walnut);
        for (const a of [-1, 1]) {
          rod(0.15 * a, 0.964, 0.581, 0.15 * a, 1.063, 0.581, 0.04, 0x395846);
          rod(0.15 * a, 1.063, 0.581, 0.15 * a, 1.094, 0.581, 0.04, 0x395846, 0.019);
          rod(0.15 * a, 1.094, 0.581, 0.15 * a, 1.131, 0.581, 0.019, oak);
          ring(0.15 * a, 1.096, 0.581, 0.022, 0.004, brass);
        }
        rod(-0.09, 0.999, 0.493, 0.09, 0.999, 0.493, 0.033, paper);
      });
      const roll = part(s, 'bandage', ({ rod, ring }) => {
        rod(-0.042, 0, 0, 0.042, 0, 0, 0.036, 0xf2e9d4);
        ring(-0.042, 0, 0, 0.021, 0.004, flax, 0, PI / 2);
      });
      return (t, w) => {
        place(roll, -0.071 * w, 1.0 + 0.159 * w, 0.418 - 0.085 * w, 0, 0, 0.144 * wave(t));
        roll.scale.x = 1 + w * cycle(t);
        return {
          l: grip(roll, 0.042 * roll.scale.x, 0, 0),
          r: grip(roll, -0.042 * roll.scale.x, 0, 0),
          lean: 0.103,
          look: 0.54,
          scan: 0.117 * wave(t),
        };
      };
    }
    case 21: {
      bench(s, 0.891);
      part(s, 'board', ({ box, rod }) => {
        box(0, 0.933, 0.51, 0.855, 0.081, 0.164, pine);
        for (const a of [-1, 1]) {
          box(0.367 * a, 0.944, 0.457, 0.034, 0.168, 0.032, iron);
          rod(0.367 * a, 0.855, 0.382, 0.367 * a, 0.855, 0.506, 0.017, iron);
        }
      });
      const plane = part(s, 'plane', ({ box, rod, cord }) => {
        box(0, 0, 0, 0.218, 0.046, 0.091, oak);
        box(0, 0.032, 0, 0.069, 0.111, 0.072, iron, 0, 0, -0.374);
        cord(
          [
            [-0.091, 0.017, 0],
            [-0.075, 0.111, 0],
            [0.091, 0.074, 0],
            [0.089, 0.019, 0],
          ],
          0.017,
          walnut,
        );
        cord(
          [
            [0, 0.081, 0],
            [0.046, 0.099, 0.021],
            [0.064, 0.14, 0.012],
            [0.076, 0.154, -0.023],
          ],
          0.006,
          flax,
        );
      });
      return (t, w) => {
        const k = wave(t * 1.26);
        place(plane, k * 0.14, 0.998, 0.472);
        return {
          l: grip(plane, 0.074, 0.078, 0),
          r: grip(plane, -0.082, 0.093, 0),
          lean: 0.268,
          turn: 0.332 * k,
          look: 0.51,
        };
      };
    }
    case 23: {
      part(s, 'loom', ({ box, rod }) => {
        for (const a of [-1, 1]) {
          box(0.271 * a, 0.591, 0.557, 0.042, 1.18, 0.049, oak);
          box(0.271 * a, 0.03, 0.557, 0.064, 0.06, 0.474, walnut);
          rod(-0.276, 0.936, 0.324, 0.276, 0.936, 0.324, 0.029, pine);
        }
        rod(-0.276, 1.131, 0.564, 0.276, 1.131, 0.564, 0.029, pine);
        for (let i = 0; i < 36; i++)
          rod(i * 0.013 - 0.227, 0.937, 0.325, i * 0.013 - 0.227, 1.135, 0.564, 0.002, flax);
        for (let i = 0; i < 19; i++)
          rod(
            -0.241,
            0.935 + i * 0.005,
            0.318 + i * 0.0059,
            0.241,
            0.935 + i * 0.005,
            0.318 + i * 0.0059,
            0.0038,
            [red, red, flax, 0x3c625f, 0x3c625f][i % 5],
          );
      });
      const shuttle = part(s, 'shuttle', ({ rod }) => {
        rod(-0.075, 0, 0, 0, 0, 0, 0.005, pine, 0.023);
        rod(0, 0, 0, 0.075, 0, 0, 0.023, pine, 0.005);
        rod(-0.031, 0, 0, 0.031, 0, 0, 0.026, red);
      });
      return (t, w) => {
        const x = 0.155 * wave(t);
        place(shuttle, x, 0.983 + 0.084 * w, 0.351 + 0.047 * w);
        return {
          l: [Math.max(0.045, x + 0.044), 1.064, 0.389],
          r: [Math.min(-0.045, x - 0.044), 1.061, 0.389],
          turn: 0.18 * wave(t),
          lean: 0.215,
          look: 0.58,
        };
      };
    }
    default:
      throw Error('Unknown occupation ' + job);
  }
}
