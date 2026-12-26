import { MathUtils, Vector3, type Object3D } from 'three/webgpu';
import { shipmentFork, type Point } from '../../sim/payroll';
import type { RouteOperation } from '../../sim/route-operation';
import { boatman, runnerPost, runnerTurn, sabinaPost, sabinaReply } from '../../sim/shipment';
import type { FrontierContext } from '../types';
import { portraitCopies } from './faces';
import { Carving } from './paint';
import { actor } from './seizure';

const sea = 0x008876,
  gilt = 0xffd25d;
const { smoothstep, clamp } = MathUtils;

// The same gold wave identifies the carrier, her runner and the purchased load.
function seal(name: string) {
  const c = new Carving();
  c.block(sea, 0, 0, 0, 0.38, 0.33, 0.026);
  for (const side of [-1, 1]) {
    c.block(gilt, 0, side * 0.15, 0, 0.38, 0.025, 0.032);
    for (let i = 0; i < 8; i++) {
      const y = (j: number) => 0.057 * Math.sin((j * Math.PI) / 4);
      c.beam(
        gilt,
        [i * 0.044 - 0.176, y(i), side * 0.015],
        [(i + 1) * 0.044 - 0.176, y(i + 1), side * 0.015],
        0.039,
      );
    }
  }
  const mesh = c.mesh();
  mesh.name = name;
  mesh.castShadow = true;
  return mesh;
}

export function shipmentScene(ctx: FrontierContext) {
  const portrait = portraitCopies(ctx.scene);
  const sabina = actor(sea, 0xd9966b, false, false, 'parent', portrait('baker'));
  const oarsman = actor(0x266060, 0x8d563c, false, false, 'parent', portrait('puller'));
  const runner = actor(sea, 0xb57748, false, false, 'parent', portrait('driver'));
  sabina.root.name = 'Sabina';
  oarsman.root.name = 'SabinaCrew';
  runner.root.name = 'ShipmentWitness';
  const pass = seal('FamilyBerth');
  pass.position.set(0, -0.33, 0.12);
  sabina.hand.add(pass);
  const tally = seal('RunnerTally');
  tally.position.set(0, -0.33, 0.064);
  tally.scale.setScalar(0.69);
  runner.hand.add(tally);
  const freight = seal('SabinaFreight');
  freight.rotation.x = -Math.PI / 2;
  // Rest the plaque against the lashings above the lid hardware.
  freight.position.y = 1.171;
  freight.scale.setScalar(1.83);
  const paddle = new Carving();
  paddle.beam(0x7f4620, [-0.31, 0, 0], [2.19, 0, 0], 0.094);
  paddle.block(sea, 1.83, 0, 0, 0.81, 0.31, 0.138);
  for (const x of [-0.24, 0.12, 0.7, 1.52, 2.15])
    paddle.block(gilt, x, 0, 0, 0.085, x > 1 ? 0.32 : 0.114, x > 1 ? 0.15 : 0.116);
  const oar = paddle.mesh();
  oar.name = 'CrewBarrier';
  oar.castShadow = true;
  const contacts = Array.from({ length: 6 }, () => new Vector3());
  ctx.scene.add(sabina.root, oarsman.root, runner.root, oar);
  sabina.root.visible = oarsman.root.visible = runner.root.visible = oar.visible = false;
  const captain = { ...sabinaPost };
  const crew = { ...boatman };
  const lastLeg = { x: sabinaPost.x + 1, z: -5.8 };
  oarsman.root.rotation.y = Math.PI / 2;
  oar.rotation.order = 'YXZ';
  oar.rotation.y = Math.PI / 2;
  let time = 0,
    sidestep = 0,
    bar = 0,
    offer = 0,
    surrender = 0;
  let previous: RouteOperation | undefined;
  function place(root: Object3D, point: Point) {
    const { x, z } = point;
    root.position.set(x, ctx.terrain.heightAt(x, z), z);
    ctx.terrain.solids?.civilians.push(root.position);
  }
  function face(root: Object3D, target: Point, blend: number) {
    const turn =
      Math.atan2(target.x - root.position.x, target.z - root.position.z) - root.rotation.y;
    root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * blend;
  }
  return (route: RouteOperation | undefined, dt: number, cart: Object3D, forkPreview: boolean) => {
    const deal = route?.shipment;
    const reset = previous !== route;
    previous = route;
    const p = ctx.commander.position;
    time += dt;
    if (freight.parent !== cart) cart.add(freight);
    freight.visible =
      forkPreview ||
      (!!deal && !!route?.loaded && route.loading === 0 && deal.status !== 'delivered');
    const reply = deal?.status === 'reported';
    const granted = !!deal?.berth;
    const refusal = reply && !granted;
    const step = reset ? 1 : dt;
    const blend = reset ? 1 : 1 - Math.exp(-10 * dt);
    const reaction = reply ? (deal.barProgress ?? 1) : 0;
    const screen = deal?.screen;
    const detained = screen?.action === 'held';
    const blocking = screen?.action === 'hold';
    bar = refusal
      ? reaction
      : clamp(bar + (blocking ? 1 : -1) * step * (!reply && screen ? 2 : 1), 0, 1);
    offer = clamp(offer + (granted ? 1 : -1) * step * 2.5, 0, 1);
    const block = smoothstep(bar, 0, 1);
    const answer = smoothstep(offer, 0, 1);
    const signal = smoothstep(reaction * 1.45, 0, 1);
    const clear =
      (route?.sale === 'chase' || route?.sale === 'return' || route?.sale === 'abandoned') &&
      route.inspector.x < -204;
    sidestep = clamp(sidestep + (clear ? 1 : -1) * step * 1.75, 0, 1);
    const aside = smoothstep(sidestep, 0, 1);
    captain.x = sabinaPost.x + 1.12 * aside;
    captain.z = sabinaPost.z + (sabinaReply.z - sabinaPost.z) * signal - 0.32 * aside;
    const witness = deal?.runner ?? runnerPost;
    if (reset) runner.resetStride();
    runner.root.visible = !!deal || forkPreview;
    if (runner.root.visible) {
      const retreat = !reset && Math.abs(runner.root.position.z - witness.z) > 0.0001;
      place(runner.root, witness);
      const running = deal?.status === 'running';
      const stopped = deal?.status === 'stopped';
      surrender = clamp(surrender + (stopped ? 1 : -1) * step * 3.2, 0, 1);
      const hands = smoothstep(surrender, 0, 1);
      const toward = running ? (witness.x > runnerTurn.x ? runnerTurn : lastLeg) : captain;
      face(runner.root, running || reply ? toward : stopped ? p : shipmentFork, blend);
      runner.pose(
        time,
        running || (stopped && retreat),
        2.29 * hands,
        2.16 * hands + signal * 1.52,
      );
    }
    sabina.root.visible = oarsman.root.visible = oar.visible = true;
    place(sabina.root, captain);
    face(
      sabina.root,
      clear
        ? route.inspector
        : reply && !route?.result && Math.hypot(p.x - sabinaPost.x, p.z - sabinaPost.z) > 5
          ? witness
          : p,
      blend,
    );
    sabina.pose(
      time + 1.34,
      (signal > 0 && signal < 1) || (aside > 0 && aside < 1),
      2.03 * block,
      1.84 * answer,
    );
    pass.visible = answer > 0;
    // The same crew member can block a driver or carry out Sabina's refusal.
    // Its handle follows the crewman's palm and its blade blocks the same lane.
    const x = (screen?.x ?? boatman.x) + (reply ? 0.44 * block : 0);
    const z = (screen?.z ?? boatman.z) - (reply ? 1.53 * block : 0);
    const walking = !reset && (crew.x !== x || crew.z !== z);
    crew.x = x;
    crew.z = z;
    place(oarsman.root, crew);
    oarsman.pose(time + 0.44, walking, detained ? 2.52 : 0.1, 1.22 + block * 0.3);
    oarsman.hand.localToWorld(oar.position.set(0, -0.316, 0.065));
    oar.rotation.z = ((1 - block) * Math.PI) / 2;
    for (let i = 0; i < contacts.length; i++) {
      const contact = oar.localToWorld(contacts[i].set(0.37 * (i + 1), 0, 0));
      if (contact.y < ctx.terrain.heightAt(contact.x, contact.z) + 1.78)
        ctx.terrain.solids?.civilians.push(contact);
    }
  };
}
