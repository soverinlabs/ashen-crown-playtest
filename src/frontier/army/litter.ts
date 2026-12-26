import { DoubleSide, Group, Matrix4, Mesh, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, color, mix, positionGeometry, uniform, vec2, vec3 } from 'three/tsl';
import { keeps } from '../../sim/year';
import type { FrontierContext } from '../types';
import type { Ranks } from './ranks';
import type { FieldSight } from './sight';
import { brass, edge, iron, Sculpt, steel } from './sculpt';

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const leather = 0x382324,
  linen = 0xf2dab0,
  velvet = 0x142e57;
const lift = (across: number, along: number) =>
  1.23 -
  (1 - across ** 2) * (0.21 + 0.16 * Math.cos(along * 1.51)) +
  0.019 * Math.sin(along * 19 + across * 5);

function bier() {
  const work = new Sculpt();
  for (const side of [-1, 1]) {
    const east = side * 0.417;
    work.rod(0x67422c, [east, 1.23, -1.61], [east, 1.23, 1.67], 0.035, 0.03, 8);
    work.rod(steel, [east, 1.23, 1.67], [east, 1.23, 1.91], 0.064, 0.002, 6);
    for (const along of [-1.2, -1.08, 1.08, 1.2, 1.61])
      work.rod(brass, [east, 1.23, along], [east, 1.23, along + 0.044], 0.042, 0.042, 7);
  }
  work.joint = 1;
  for (let row = 0; row <= 32; row++) {
    const along = (row - 16) / 15;
    for (let col = 0; col <= 20; col++) {
      const across = col / 10 - 1;
      const skirt = Math.max(0, Math.abs(across) - 0.79) * 4.76;
      const ripple = Math.sin(along * 7 + across * 2);
      const vertex = work.point(
        [
          across * 0.533 + skirt * ripple * 0.044,
          lift(Math.min(1, Math.abs(across / 0.8)), along) -
            skirt * (0.57 + ripple * 0.038 - along ** 2 * 0.24),
          along,
        ],
        0x08122a,
        0.82 + ripple * 0.22,
      );
      if (col && row) work.quad(vertex - 22, vertex - 21, vertex, vertex - 1);
    }
  }
  work.joint = 0;
  work.rod(velvet, [0, 1.102, -0.78], [0, 1.012, 0.32], 0.235, 0.197, 12);
  work.rod(iron, [0, 1.121, -0.49], [0, 1.03, 0.078], 0.234, 0.162, 12);
  for (let plate = 0; plate < 6; plate++) {
    const along = plate * 0.072 - 0.43;
    const radius = 0.221 - plate * 0.009;
    work.rod(
      plate === 4 ? brass : steel,
      [0, 1.12, along],
      [0, 1.093, along + 0.076],
      radius,
      radius + 0.011,
      10,
    );
  }
  work.rod(iron, [0, 1.19, -0.842], [0, 1.176, -0.549], 0.136, 0.16, 10);
  work.rod(brass, [0, 1.193, -0.769], [0, 1.193, -0.73], 0.167, 0.166, 12);
  work.rod(steel, [0, 1.22, -0.72], [0, 1.24, -0.566], 0.148, 0.105, 9);
  work.rod(0x121722, [-0.117, 1.327, -0.694], [0.116, 1.327, -0.694], 0.035, 0.035, 7);
  work.rod(brass, [0, 1.351, -0.729], [0, 1.37, -0.586], 0.018, 0.009, 6);
  for (const side of [-1, 1]) {
    const knee = side * 0.118;
    work.rod(iron, [side * 0.089, 1.032, 0.023], [knee, 1.16, 0.421], 0.119, 0.088, 8);
    work.rod(steel, [knee, 1.16, 0.405], [knee, 1.109, 0.765], 0.092, 0.063, 8);
    work.rod(leather, [knee, 1.097, 0.74], [knee * 1.51, 1.253, 0.865], 0.082, 0.052, 8);
    work.rod(steel, [side * 0.187, 1.172, -0.467], [side * 0.282, 1.193, -0.318], 0.127, 0.111, 9);
    work.rod(brass, [side * 0.226, 1.19, -0.403], [side * 0.235, 1.19, -0.388], 0.132, 0.133, 10);
    work.rod(iron, [knee, 1.178, 0.38], [knee, 1.18, 0.468], 0.104, 0.087, 7);
    for (let tooth = 0; tooth < 3; tooth++)
      work.rod(
        linen,
        [side * (0.13 - tooth * 0.041), 1.238, -0.772],
        [side * (0.21 - tooth * 0.076), 1.294, -0.943 - (tooth % 2) * 0.087],
        0.039,
        0.014,
        5,
      );
  }
  work.rod(iron, [-0.234, 1.22, -0.338], [-0.155, 1.291, -0.065], 0.082, 0.067, 7);
  work.rod(edge, [-0.155, 1.301, -0.065], [0.081, 1.349, -0.208], 0.07, 0.048, 7);
  work.rod(iron, [0.236, 1.24, -0.42], [0.472, 1.294, -0.263], 0.096, 0.072, 7);
  work.rod(steel, [0.459, 1.306, -0.263], [0.578, 1.035, -0.201], 0.079, 0.051, 8);
  work.rod(iron, [0.454, 1.321, -0.265], [0.488, 1.259, -0.251], 0.095, 0.088, 8);
  work.rod(brass, [0.486, 1.26, -0.25], [0.49, 1.246, -0.249], 0.091, 0.089, 8);
  work.rod(brass, [0.566, 1.081, -0.211], [0.579, 1.048, -0.204], 0.069, 0.07, 7);
  work.rod(iron, [0.577, 1.048, -0.203], [0.598, 0.947, -0.184], 0.061, 0.054, 7);
  for (let finger = 0; finger < 4; finger++) {
    const along = -0.224 + finger * 0.028;
    work.rod(
      edge,
      [0.601, 0.959, along],
      [0.574, 0.869 + Math.abs(finger - 1) * 0.016, along],
      0.015,
      0.011,
      5,
    );
  }
  return work.finish();
}

function shuttle() {
  const silk = new Sculpt();
  for (const strand of [-1, 0, 1])
    for (let row = 0; row <= 44; row++) {
      const along = row / 44;
      for (const side of [-1, 1]) {
        const vertex = silk.point([side * (strand ? 0.008 : 0.026), along, strand], brass);
        if (row && side === 1) silk.quad(vertex - 3, vertex - 2, vertex, vertex - 1);
      }
    }
  return silk.finish();
}

function rescue() {
  const group = new Group();
  const paint = attribute<'vec4'>('pigment', 'vec4').rgb;
  const night = attribute<'float'>('joint', 'float');
  const material = new MeshStandardNodeMaterial({ side: DoubleSide, roughness: 0.56 });
  const sky = positionGeometry.zy.add(positionGeometry.x.mul(0.49)).mul(11);
  const cell = sky.floor().dot(vec2(43.13, 78.31));
  const hash = cell.sin().mul(12951.571).fract();
  const offset = vec2(cell.add(13).sin(), cell.add(29).sin())
    .mul(1471.389)
    .fract()
    .mul(0.61)
    .add(0.195);
  const centre = sky.fract().sub(offset).abs();
  const radius = centre.length().add(centre.x.min(centre.y).mul(1.7));
  const stars = radius.mul(hash.mul(23).sub(34)).exp().mul(hash.pow(4).mul(12));
  const mist = sky.y.add(sky.x.mul(0.54).sin().mul(1.3)).mul(0.88).cos().add(1).pow(3);
  material.colorNode = paint;
  material.emissiveNode = mix(
    vec3(0),
    color(0x162f58).mul(mist.mul(0.24).add(0.29)).add(color(0xffebcc).mul(stars)),
    night,
  );
  material.alphaHash = true;
  const body = new Mesh(bier(), material);
  body.castShadow = true;
  group.add(body);
  const threads = [-1, 1].map((side) => {
    const end = uniform(new Vector3());
    const age = uniform(0);
    const silk = new MeshStandardNodeMaterial({ side: DoubleSide, roughness: 0.8 });
    const along = positionGeometry.y;
    const bow = along.mul(Math.PI).sin();
    const splitting = positionGeometry.z.mul(
      bow,
      along.mul(8).add(age.mul(-6)).sin().mul(0.085).add(0.15),
    );
    silk.positionNode = mix(vec3(side * 0.417, 1.23, -0.96), end, along).add(
      vec3(
        positionGeometry.x.add(bow.mul(side, 0.59), splitting),
        bow.mul(along.mul(11).add(age.mul(-9)).sin().mul(0.28).add(0.34)).add(splitting.mul(0.41)),
        bow.mul(0.68).sub(splitting),
      ),
    );
    silk.colorNode = color(0xc89b5b);
    silk.emissiveNode = color(0xf8af52).mul(along.mul(38).sub(age.mul(17)).sin().add(1.3));
    const mesh = new Mesh(shuttle(), silk);
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, end, age, side };
  });
  return { group, threads, body };
}

type Passage = ReturnType<typeof rescue> & {
  start: Vector3;
  birth: number;
  name: string;
  yaw: number;
  pole: Matrix4;
};

export class Litters {
  private passing: Passage[] = [];
  private pool = [rescue()];
  private at = new Vector3();
  constructor(
    private ctx: FrontierContext,
    parent: Group,
  ) {
    parent.add(this.pool[0].group);
  }
  ready() {
    for (const rig of this.pool) rig.group.removeFromParent();
  }
  carry(start: Vector3, birth: number, name: string) {
    const rig = this.pool.pop() ?? rescue();
    const home = this.ctx.toWorld(keeps.player);
    const pole = new Matrix4().setPosition(start);
    this.passing.push({
      ...rig,
      start: start.clone(),
      birth,
      name,
      yaw: Math.atan2(home.x - start.x, home.z - start.z),
      pole,
    });
    this.ctx.scene.add(rig.group);
    return pole;
  }
  draw(now: number, ranks: Ranks, sight: FieldSight) {
    for (let index = this.passing.length - 1; index >= 0; index--) {
      const passage = this.passing[index];
      const { start, birth, name, group, yaw, threads, body } = passage;
      const age = now - birth;
      if (
        age >= 2.66 ||
        !sight.intel.heroes?.litters.some((item) => item.owner === 'player' && item.name === name)
      ) {
        group.removeFromParent();
        this.pool.push(passage);
        this.passing.splice(index, 1);
        continue;
      }
      const step = Math.max(0, age - 0.37) * 2.56;
      const phase = age * 10.8;
      const fade = clamp((age - 2.03) / 0.63);
      const sway = 0.11 * Math.sin(phase * 0.5);
      const sidestep = sway - 0.87 * Math.sin(Math.min(age * 1.9, Math.PI / 2));
      const east = Math.sin(yaw),
        north = Math.cos(yaw);
      const pos = group.position.copy(start);
      pos.x += step * east + sidestep * north;
      pos.z += step * north - sidestep * east;
      pos.y = this.ctx.terrain.heightAt(pos.x, pos.z) + Math.abs(Math.sin(phase)) * 0.049;
      group.rotation.set(0, yaw, sway * 0.34, 'YXZ');
      body.position.y = -0.44 * (1 - clamp(age * 2.5));
      body.material.opacity = clamp(age * 4.2) * (1 - fade);
      group.updateMatrixWorld();
      for (const { mesh, end, age: elapsed, side } of threads) {
        mesh.visible = age < 1.61;
        if (mesh.visible) {
          this.at
            .set(3.57 * Math.max(0.11, 1 - age * 0.83), 4.44 + side * 1.09, 0)
            .applyMatrix4(passage.pole);
          end.value
            .copy(group.worldToLocal(this.at))
            .lerp(this.at.set(side * 0.417, 1.23, -0.96), clamp((age - 1.07) / 0.54));
          elapsed.value = age;
        }
        const depth = side * 1.32 - 0.19;
        const x = pos.x + east * depth,
          z = pos.z + north * depth;
        const ground = this.ctx.terrain.heightAt(x, z);
        ranks.add(
          'warden',
          1,
          x,
          ground,
          z,
          yaw,
          1,
          side > 0 ? 0.63 : 0.2,
          false,
          phase,
          0.85,
          0,
          0,
          fade,
          0,
          -10,
          undefined,
          undefined,
          'porter',
        );
      }
    }
  }
}
