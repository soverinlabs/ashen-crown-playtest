import { Group, MathUtils, Vector3, type Object3D } from 'three/webgpu';
import { serviceNumber } from '../../sim/ardea-evidence';
import { familyContact, serviceSlip, type Payroll } from '../../sim/payroll';
import type { FrontierContext } from '../types';
import type { Solid } from '../ride/solids';
import { Carving } from './paint';
import { streetHelena } from './seizure';

const { smoothstep } = MathUtils;

export function helenaPresent(ctx: FrontierContext, s: Payroll) {
  const mother = streetHelena.get(ctx)?.root;
  if (!mother) return false;
  let node: Object3D | null = mother;
  while (node && node !== ctx.scene && node.visible) node = node.parent;
  if (node !== ctx.scene) return false;
  const { x, z } = familyContact(s);
  return Math.hypot(mother.position.x - x, mother.position.z - z) <= 0.05;
}

function record() {
  const page = new Carving();
  page.block(0xffedc8, 0, -0.18, 0, 0.32, 0.37, 0.012);
  for (let i = 0; i < 6; i++)
    page.block(0x553421, -0.015, -0.055 - i * 0.046, 0.008, 0.21 - (i % 3) * 0.023, 0.012, 0.005);
  page.beam(0xb92517, [-0.13, -0.21, 0.012], [0.115, -0.12, 0.012], 0.018);
  page.block(0x922210, 0.103, -0.304, 0.009, 0.068, 0.068, 0.013);
  return page.mesh();
}

// The army keeps its original. Veyra raises her own copy beside it, then
// shows that same copy to Helena if she chooses to keep the substitution quiet.
export function familyLedger(ctx: FrontierContext, site: Group) {
  const { x, z } = serviceSlip;
  const frame = new Carving();
  for (const side of [-1, 1]) {
    frame.block(0x54351f, side * 0.22, 0.54, 0, 0.083, 1.1, 0.11);
    frame.block(0x55321d, side * 0.22, 0.059, 0, 0.104, 0.118, 0.53);
  }
  frame.block(0x704626, 0, 0.42, 0, 0.51, 0.085, 0.07);
  frame.block(0x704626, 0, 1.05, 0, 0.65, 0.105, 0.5);
  frame.block(0xb89860, 0, 1.31, -0.12, 0.44, 0.048, 0.072);
  frame.block(0x66381e, 0, 1.18, -0.13, 0.4, 0.24, 0.08);
  const desk = frame.mesh();
  desk.name = 'IntakeLedger';
  desk.position.set(x, ctx.terrain.heightAt(x, z), z);
  const original = record(),
    copy = record();
  original.name = 'TomasSlip';
  original.position.set(0, 1.33, -0.078);
  original.rotation.x = -0.88;
  desk.add(original);
  copy.name = 'PresentedKitchenCopy';
  desk.visible = copy.visible = false;
  site.add(desk, copy);
  const receiver = new Vector3();
  let solid: Solid | undefined, wrist: Object3D | undefined;
  let read = false,
    promised = false,
    displaySide = 0,
    age = Infinity;
  function sync() {
    const end = displaySide ? 1.59 : 1.21;
    copy.visible = !!wrist && age < end;
    if (!copy.visible || !wrist) return;
    wrist.localToWorld(copy.position.set(0, 8, 0));
    // The top of the page stays pinched in the moving palm as it tilts up.
    copy.rotation.set(displaySide ? -0.62 : -0.31, ctx.commander.heading + Math.PI, 0.12, 'YXZ');
    copy.scale.setScalar(smoothstep(age, 0, 0.19) * (1 - smoothstep(age, end - 0.3, end)));
  }
  function place(parent: Group, evidence: Payroll['evidence']) {
    if (desk.parent !== parent) parent.add(desk);
    desk.visible = evidence?.sources.kitchen === serviceNumber;
    if (desk.visible) solid ??= ctx.terrain.solids?.add('crate', x - 0.1, z, 0.29, 1.35, x + 0.1);
    if (solid) solid.active = desk.visible;
  }
  function draw(s: Payroll, dt: number, reset: boolean, right?: Object3D, left?: Object3D) {
    place(site, s.evidence);
    const mother = streetHelena.get(ctx);
    const p = ctx.commander.position;
    const compared = s.evidence?.sources.slip === serviceNumber;
    const agreed = s.evidence?.decision === 'bargain';
    if (reset) age = Infinity;
    else if ((compared && !read) || (agreed && !promised)) {
      age = 0;
      if (agreed && mother) receiver.copy(mother.root.position);
      else original.localToWorld(receiver.set(0, -0.1, 0.12));
      const sin = Math.sin(ctx.commander.heading),
        cos = Math.cos(ctx.commander.heading);
      const nearLeft = !!left && (!right || (receiver.x - p.x) * cos > (receiver.z - p.z) * sin);
      wrist = nearLeft ? left : right;
      displaySide = agreed ? (nearLeft ? 1 : -1) : 0;
      if (displaySide) {
        // Let Helena read over Veyra's shoulder line. Reaching directly at
        // her chest hides both hands when they stand less than a metre apart.
        const side = displaySide * 0.62;
        receiver.set(
          p.x + cos * side + sin * 0.29,
          p.y + (ctx.commander.mounted ? 2.06 : 1.52),
          p.z - sin * side + cos * 0.29,
        );
      }
      if (wrist)
        ctx.handling = {
          action: nearLeft ? 'purse-left' : 'purse-right',
          receiver,
          start: ctx.time,
        };
    }
    read = compared;
    promised = agreed;
    age += dt;
    if (ctx.handling?.receiver === receiver) {
      // Sustain the existing reach long enough to compare both pages.
      const pose = age - MathUtils.clamp(age - 0.28, 0, displaySide ? 0.91 : 0.53);
      if (pose >= 0.68) ctx.handling = undefined;
      else ctx.handling.start = ctx.time - pose;
    }
    if (!mother || !desk.visible || !helenaPresent(ctx, s)) return;
    const at = mother.root.position;
    const crowd = ctx.terrain.solids?.civilians;
    if (!crowd?.includes(at)) crowd?.push(at);
    const near = 1 - smoothstep(Math.hypot(p.x - at.x, p.z - at.z), 1.8, 5.5);
    const signal = agreed ? smoothstep(age, 0.63, 1.08) * (1 - smoothstep(age, 1.91, 2.48)) : 0;
    if (!near && !signal && mother.root.parent !== ctx.scene) return;
    const yaw = Math.atan2(p.x - at.x, p.z - at.z);
    const delta = yaw - mother.root.rotation.y;
    mother.root.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * near;
    // Helena reads the raised page, nods, then signals with her outside arm,
    // opposite the paper. Her local right points to Veyra's left.
    const rightSignal = displaySide > 0;
    const lift = signal * 2.56;
    const wait = near * (compared && !agreed ? 1.25 : 0);
    mother.pose(ctx.time, false, rightSignal ? 0 : lift, rightSignal ? lift : wait);
    if (signal) {
      const arm = (rightSignal ? mother.hand : mother.otherHand).parent!;
      arm.rotation.z += displaySide * 0.88 * signal;
    }
    const reading = displaySide && age < 0.95;
    const look = reading ? receiver : p;
    const nod = agreed ? 0.34 * Math.sin(Math.PI * smoothstep(age, 0.52, 1.29)) : 0;
    mother.watch(look.x, look.z, near, nod);
  }
  return { draw, sync, receiver, place };
}
