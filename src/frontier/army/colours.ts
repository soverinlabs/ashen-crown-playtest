import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  DynamicDrawUsage,
  Matrix4,
  Mesh,
  MeshStandardNodeMaterial,
  Raycaster,
  Vector2,
  Vector3,
} from 'three/webgpu';
import { attribute, color, mix, smoothstep } from 'three/tsl';
import { captains, rank, rivals, type Captain } from '../../sim/captains';
import { mood } from '../../sim/loyalty';
import type { FrontierContext } from '../types';
import type { FieldSight } from './sight';
import type { Silk } from './standards';

export type Colours = {
  name: string;
  cut: number;
  grade: ReturnType<typeof rank>;
  specialty: Captain['specialty'];
  wounds: number;
  loose: boolean;
  moving: boolean;
};

export function colours(
  leader?: Captain,
  foe?: NonNullable<FieldSight['intel']['foes'][number]['captain']>,
): Colours | undefined {
  const person = leader ?? foe?.banner;
  if (!person || leader?.away || foe?.absent) return;
  const name = leader?.name ?? foe!.name;
  return {
    name,
    cut: person.temper,
    grade: rank(person.xp),
    specialty: leader?.specialty ?? null,
    wounds: person.wounds,
    loose: (leader ? mood(leader) : foe?.mood) === 'wavering',
    moving: !!leader?.moving,
  };
}

export function hem(cut: number, across: number) {
  const rim = Math.abs(across);
  if (cut === 0) return 1 - rim * 0.55;
  if (cut === 1) return 0.52 + rim * 0.48 - 0.09 * Math.sin(rim * Math.PI * 2);
  return rim < 0.2 || rim > 0.61 ? 1 - rim * 0.09 : 0.48;
}

const rows = 16,
  columns = 16,
  capacity = 12;
const vertices = (rows + 1) * (columns + 1);
const gold = new Color(0xe4ae5c),
  boneWhite = new Color(0xffedc6),
  red = new Color(0xab2332),
  black = new Color(0x211720),
  blue = new Color(0x123969);

export class Pennons {
  private geometry = new BufferGeometry();
  private position = new BufferAttribute(new Float32Array(vertices * capacity * 3), 3).setUsage(
    DynamicDrawUsage,
  );
  private dye = new BufferAttribute(new Float32Array(vertices * capacity * 3), 3).setUsage(
    DynamicDrawUsage,
  );
  private weave = new BufferAttribute(new Float32Array(vertices * capacity * 3), 3).setUsage(
    DynamicDrawUsage,
  );
  private mesh: Mesh;
  private ray = new Raycaster();
  private cursor = new Vector2();
  private at = new Vector3();
  private owners: (Silk | undefined)[] = [];
  private history = new Map<string, { cut: number; at: Vector3 }>();
  private rise = new Vector3();
  private shift = new Vector3();
  constructor(private ctx: FrontierContext) {
    const faces = [];
    for (let index = 0; index < capacity * vertices; index++) {
      if (index % (columns + 1) === columns || index % vertices >= rows * (columns + 1)) continue;
      const next = index + columns + 1;
      faces.push(index, next, next + 1, index, next + 1, index + 1);
    }
    this.geometry.setIndex(faces);
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('dye', this.dye);
    this.geometry.setAttribute('weave', this.weave);
    const material = new MeshStandardNodeMaterial({
      side: DoubleSide,
      flatShading: true,
      roughness: 0.91,
    });
    const silk = attribute<'vec3'>('weave', 'vec3');
    const bend = silk.x.add(silk.y.abs().mul(0.49)).sub(0.92).abs();
    const chevron = smoothstep(0.117, 0.134, bend)
      .oneMinus()
      .add(smoothstep(0.009, 0.021, bend.sub(0.208).abs()).oneMinus());
    const grain = silk.y.mul(213).sin().add(silk.x.mul(161).sin()).mul(0.044).add(1);
    const yarn = mix(
      attribute<'vec3'>('dye', 'vec3'),
      mix(color(blue), color(red), silk.z),
      chevron,
    ).mul(grain);
    material.colorNode = yarn;
    material.emissiveNode = yarn.mul(0.48);
    this.mesh = new Mesh(this.geometry, material);
    this.mesh.frustumCulled = false;
    ctx.scene.add(this.mesh);
  }
  begin() {
    this.owners.length = 0;
  }
  remember(person: Colours, foot: Vector3) {
    const memory = this.history.get(person.name);
    if (memory) memory.at.copy(foot);
    else this.history.set(person.name, { cut: person.cut, at: foot.clone() });
  }
  rest(sight: FieldSight) {
    const { heroes, realm } = sight.intel;
    if (!heroes) return;
    for (const leader of realm.captains ?? []) {
      const last = this.history.get(leader.name);
      if (last && leader.away?.kind === 'captive') this.fold(last.at, last.cut, true, false);
    }
    for (const prisoner of heroes.prisoners) {
      const last = this.history.get(prisoner.name);
      if (last) this.fold(last.at, last.cut, true, true);
    }
    for (const cairn of heroes.cairns) {
      const enemy = cairn.side === 'enemy';
      const cut =
        this.history.get(cairn.name)?.cut ??
        (enemy ? rivals : captains).findIndex((person) => person.name === cairn.name);
      this.fold(this.ctx.toWorld(cairn), cut, false, enemy);
    }
  }
  private fold(at: Vector3, cut: number, bound: boolean, enemy: boolean) {
    if (this.owners.length === capacity || at.distanceToSquared(this.ctx.camera.position) > 85 ** 2)
      return;
    let vertex = this.owners.length * vertices;
    this.owners.push(undefined);
    const ground = this.ctx.terrain.heightAt(at.x, at.z);
    for (let row = 0; row <= rows; row++) {
      const across = row / 8 - 1;
      const theta = across * Math.PI;
      for (let col = 0; col <= columns; col++) {
        const along = col / columns,
          reach = along * hem(cut, across);
        const rope = col === 5 || col === 7;
        const radius = 0.148 - (rope ? 0.046 : 0) + along * 0.036;
        const dx = bound ? radius * Math.cos(theta) : across * (0.22 + reach * 0.17);
        const dy = bound
          ? 0.72 - reach * 0.65
          : 0.031 + 0.28 * Math.exp(-reach * 6) + 0.028 * Math.sin(theta * 3 + along);
        const dz = bound ? radius * Math.sin(theta) : reach * 1.22;
        this.position.setXYZ(vertex, at.x + dx, ground + dy, at.z + dz);
        this.weave.setXYZ(vertex, -1, across, Number(enemy));
        const shade =
          bound && rope
            ? gold
            : col === columns - 1 || col === 2
              ? enemy
                ? red
                : blue
              : enemy
                ? black
                : boneWhite;
        this.dye.setXYZ(vertex++, shade.r * 0.52, shade.g * 0.52, shade.b * 0.52);
      }
    }
  }
  add(owner: Silk, person: Colours, pole: Matrix4, enemy: boolean, time: number) {
    if (this.owners.length === capacity) return;
    let vertex = this.owners.length * vertices;
    this.owners.push(owner);
    const field = enemy ? black : boneWhite,
      device = enemy ? red : blue;
    const slack = person.loose || person.moving;
    const vertical = this.rise.setFromMatrixColumn(pole, 1);
    const pitch = Math.max(
      0,
      Math.min(1, (this.ctx.camera.position.y - pole.elements[13] - 22) / 64),
    );
    this.shift
      .setFromMatrixColumn(this.ctx.camera.matrixWorld, 1)
      .multiplyScalar(vertical.length())
      .sub(vertical)
      .multiplyScalar(pitch);
    for (let row = 0; row <= rows; row++) {
      const across = row / 8 - 1;
      const length = hem(person.cut, across) * (person.cut === 0 ? 3.47 : 2.83);
      for (let col = 0; col <= columns; col++) {
        const along = col / columns,
          fly = along * length;
        const phase = time * 5.1 - fly * 2.8 + across * 0.67 + person.cut;
        const ripple = Math.sin(phase) + 0.31 * Math.sin(phase * 2.37);
        const drape = slack ? 0.67 : 0.054;
        const drop = across * (0.64 + pitch * 0.43) - fly * drape + ripple * fly * 0.039;
        this.at
          .set(
            -fly * (slack ? 0.55 : 1),
            5.42 + drop,
            ripple * 0.059 * fly + Math.sin(fly * 1.9) * 0.135,
          )
          .applyMatrix4(pole)
          .addScaledVector(this.shift, drop);
        const patch = person.grade !== 'Captain' && col >= 9 && col < 13 && row > 3 && row < 8;
        const color =
          row === 0 || row === rows || col === columns || col === 1
            ? gold
            : patch
              ? (row + col) % 2
                ? gold
                : device
              : col === 14
                ? device
                : field;
        const shade = (0.95 + ripple * 0.23) * (row % 2 ? 1.26 : 1.08);
        this.position.setXYZ(vertex, this.at.x, this.at.y, this.at.z);
        this.weave.setXYZ(vertex, fly, across, Number(enemy));
        this.dye.setXYZ(vertex++, color.r * shade, color.g * shade, color.b * shade);
      }
    }
  }
  finish() {
    this.mesh.visible = !!this.owners.length;
    this.geometry.setDrawRange(0, this.owners.length * rows * columns * 6);
    this.geometry.boundingSphere = null;
    if (!this.owners.length) return;
    for (const buffer of [this.position, this.dye, this.weave]) {
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, this.owners.length * vertices * 3);
      buffer.needsUpdate = true;
    }
  }
  pick(left: number, top: number) {
    if (!this.mesh.visible) return;
    const rect = this.ctx.canvas.getBoundingClientRect();
    this.cursor.set(
      ((left - rect.left) * 2) / rect.width - 1,
      1 - ((top - rect.top) * 2) / rect.height,
    );
    this.ray.setFromCamera(this.cursor, this.ctx.camera);
    for (const hit of this.ray.intersectObject(this.mesh, false)) {
      if (hit.faceIndex == null) continue;
      const owner = this.owners[Math.floor(hit.faceIndex / (rows * columns * 2))];
      if (owner) return owner;
    }
  }
}
