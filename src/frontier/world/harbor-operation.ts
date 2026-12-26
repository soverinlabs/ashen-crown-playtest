import { Group, MathUtils, Vector3 } from 'three/webgpu';
import {
  harborSites,
  holdingSignal,
  landingOffer,
  pilotPost,
  millHands,
  watchRelief,
  type Harbor,
} from '../../sim/harbor-operation';
import type { FrontierContext } from '../types';
import { brass, edge, iron } from '../army/sculpt';
import { part } from '../ride/actor';
import { portraitCopies } from './faces';
import { actor } from './seizure';
import { armyInspector } from './inspector';
import { gateEscorts, gateFamilies } from './watch-escort';
import { deckPoint, harborStage, stageHeight } from './harbor-stage';

const { smoothstep, lerp } = MathUtils;
const colors = { Watch: 0x126cc8, Army: 0xc32113, Merchants: 0x008968 };
const gold = 0xffcf57;
type Person = ReturnType<typeof actor>;

// Cloth and gold hem share the same folds. Hoist the victor's colours at the
// actual post the two companies fight over.
function signal(root: Group) {
  const { x, z } = harborSites.signal;
  const staff = new Group();
  staff.position.set(x, stageHeight(x, z), z - 0.91);
  root.add(staff);
  part(staff, (b) => {
    b.rod(0x623922, [0, 0, 0], [0, 4.15, 0], 0.096, 0.05, 14);
    for (const y of [0.04, 0.43, 2.74, 4.06])
      b.rod(brass, [0, y, 0], [0, y + 0.08, 0], 0.12, 0.12, 12);
    b.rod(gold, [0, 4.14, 0], [0, 4.46, 0], 0.115, 0, 10);
    b.rod(0xecd09e, [0.095, 0.32, 0], [0.095, 4.03, 0], 0.014);
  });
  const flags = Object.entries({ ...colors, Neutral: 0xede1c1 }).map(([name, cloth]) => {
    const flag = part(staff, (b) => {
      for (let i = 0; i <= 18; i++) {
        for (let j = 0; j <= 12; j++) {
          const p = b.point(
            [i * 0.107, -j * 0.098 - (0.12 * i) / 18, 0],
            j === 0 || j === 12 || i === 18 || Math.abs(i - 8) + Math.abs(j - 6) <= 3
              ? gold
              : cloth,
          );
          if (i && j) b.quad(p - 14, p - 13, p, p - 1);
        }
      }
    });
    flag.name = 'HarborFlag' + name;
    return flag;
  });
  return (city: Harbor['city'], time: number, finish: number) => {
    for (const flag of flags) {
      flag.visible = flag.name === 'HarborFlag' + (city ?? 'Neutral');
      if (!flag.visible) continue;
      flag.position.y = 2.38 + 1.63 * smoothstep(finish, 0, 1.25);
      const pos = flag.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        pos.setZ(i, x * (0.17 * Math.sin(x * 4.5 - time * 5 + pos.getY(i) * 0.32) - 0.14));
      }
      pos.needsUpdate = true;
      flag.geometry.computeVertexNormals();
    }
  };
}

function kit(person: Person, color: number) {
  person.patrol();
  const shield = part(
    person.otherHand,
    (b) => {
      b.rod(iron, [0, 0, 0], [0, 0, 0.09], 0.34, 0.38, 24);
      b.rod(brass, [0, 0, 0.09], [0, 0, 0.13], 0.38, 0.38, 24);
      b.rod(color, [0, 0, 0.13], [0, 0, 0.165], 0.349, 0.345, 24);
      for (let i = 0; i < 8; i++) {
        const x = Math.sin((i * Math.PI) / 4),
          y = Math.cos((i * Math.PI) / 4);
        b.rod(gold, [0, 0, 0.174], [0.225 * x, 0.225 * y, 0.174], 0.05, 0.002, 6);
        b.rod(brass, [0.31 * x, 0.31 * y, 0.166], [0.31 * x, 0.31 * y, 0.187], 0.015, 0.013);
      }
      b.rod(brass, [0, 0, 0.175], [0, 0, 0.235], 0.087, 0.04, 14);
    },
    0,
    -0.625,
    0.084,
  );
  shield.rotation.set(0.8, -0.2, 0);
  const pike = part(
    person.hand,
    (b) => {
      b.rod(0x593225, [0, -0.62, 0], [0, 1.69, 0], 0.031, 0.023, 8);
      b.rod(brass, [0, 1.52, 0], [0, 1.71, 0], 0.039, 0.038, 10);
      b.rod(edge, [0, 1.7, 0], [0, 1.81, 0], 0.04, 0.085, 5);
      b.rod(edge, [0, 1.81, 0], [0, 2.1, 0], 0.085, 0.001, 5);
      for (const side of [-1, 1]) {
        const a = b.point([0, 1.54, 0], gold),
          c = b.point([side * 0.3, 1.3, 0], color),
          d = b.point([0, 1.14, 0], color);
        b.quad(a, c, d, a);
      }
    },
    0,
    -0.625,
    0.084,
  );
  pike.rotation.x = 0.9;
}

function performer(root: Group, name: string, person: Person) {
  const body = person.root;
  body.name = name;
  root.add(body);
  let placed = false;
  return {
    person,
    hide() {
      body.visible = false;
      placed = false;
    },
    put(
      x: number,
      z: number,
      facing: number,
      time: number,
      dt: number,
      left = 0,
      right = 0,
      y = stageHeight(x, z),
      aboard = false,
      deckStep = 0,
    ) {
      // Walking on a moving ship depends on displacement relative to its planks.
      const dx = deckStep ? 0 : x - body.position.x,
        dz = deckStep || z - body.position.z;
      const walk = !aboard && placed && Math.hypot(dx, dz) > 0.00001;
      const yaw = walk ? Math.atan2(dx, dz) : facing;
      const delta = yaw - body.rotation.y;
      if (!placed) person.resetStride();
      body.rotation.y = placed
        ? body.rotation.y + Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-12 * dt))
        : yaw;
      body.visible = true;
      body.position.set(x, y, z);
      if (dt > 0 || !placed) person.pose(time, walk, left, right);
      placed = true;
    },
  };
}

// A short length of slack between each pair in the file. Reel it back
// toward the holder on release, independently of the other prisoner's lead.
function lead(root: Group, name: string, captive: Person) {
  const rope = part(root, (b) => {
    const point = (i: number): [number, number, number] => [
      0,
      -0.105 * Math.sin((i * Math.PI) / 8),
      i / 8,
    ];
    for (let i = 0; i < 8; i++) b.rod(0xdcad63, point(i), point(i + 1), 0.033);
    for (const i of [0, 7]) b.rod(iron, point(i), point(i + 1), 0.052);
  });
  rope.name = name;
  const end = new Vector3();
  return (holder: Group | Person['hand'], hand: boolean, release: number) => {
    const gather = smoothstep(release, 0, 0.29);
    rope.visible = gather < 1 && captive.root.visible;
    if (!rope.visible) return;
    if (hand) rope.position.set(0, -0.625, 0.084);
    else rope.position.set(0, 0.95, -0.17);
    root.worldToLocal(holder.localToWorld(rope.position));
    // The prisoner's hand is a forearm pivot, unlike the jailer's shoulder.
    captive.hand.localToWorld(end.set(0, -0.25, 0.072));
    rope.lookAt(end);
    rope.scale.set(1, 1 - gather, (1 - gather) * rope.position.distanceTo(root.worldToLocal(end)));
  };
}

// An amnesty can free Marcus at settlement even if the column stayed captive.
function released(h: Harbor) {
  return h.wasCaptive && !h.captive;
}

function harborCast(ctx: FrontierContext, root: Group) {
  const portrait = portraitCopies(ctx.scene);
  const hoist = signal(root);
  let posted: ReturnType<typeof performer> | undefined;
  let home: Person['root']['parent'] = null;
  let returnFamily: (() => void) | undefined;
  function recall() {
    returnFamily?.();
    returnFamily = undefined;
    if (!posted) return;
    posted.hide();
    home?.add(posted.person.root);
    posted = undefined;
    home = null;
  }
  function company(ally: boolean) {
    const name = ally ? 'Watch' : 'Army',
      side = ally ? 1 : -1;
    const members = Array.from({ length: ally ? 7 : 5 }, (_, i) => {
      const face = ally
        ? i === 0
          ? 'captain'
          : i % 2
            ? 'guard'
            : 'puller'
        : i % 2
          ? 'jailer'
          : 'escort';
      const soldier = actor(
        colors[name],
        i % 2 ? 0xb47451 : 0x9d6042,
        true,
        false,
        i ? 'escort' : 'captain',
        portrait(face),
      );
      kit(soldier, colors[name]);
      return performer(root, name + 'Unit' + i, soldier);
    });
    const signalPost = { x: harborSites.signal.x + 1.2, z: harborSites.signal.z };
    return (h: Harbor, time: number, dt: number, finish: number) => {
      const group = ally ? h.ally : h.enemy,
        other = ally ? h.enemy : h.ally;
      // Leave its second file at the signal even if the rescue is redirected.
      const relief = ally && watchRelief(h);
      const fallsBack = ally ? h.city === 'Army' : h.city !== 'Army';
      const retreat = fallsBack ? smoothstep(finish, 0, 1.45) : 0;
      for (const [i, member] of members.entries()) {
        // The dispatched guard takes a place in the second file. Do not
        // create another guard in the harbor or add to the squad's count.
        const m = i === 3 && ally && posted ? posted : member;
        if (m !== member) member.hide();
        if (i >= group.strength) {
          m.hide();
          continue;
        }
        const file = Math.floor(i / 3);
        const anchor = relief && file > 0 ? signalPost : group;
        const near = Math.hypot(anchor.x - other.x, anchor.z - other.z);
        const clash =
          (anchor !== group || !group.moving) &&
          near < 3 &&
          h.phase !== 'settle' &&
          h.phase !== 'done';
        // Leave the gangway and lower prisoner lane clear of the ranks.
        const quay = smoothstep(anchor.x, -10.4, -6 + side * 1.2) * smoothstep(anchor.z, -90, -86);
        const lane = smoothstep(anchor.z, -83.4, -81);
        const post = smoothstep(-anchor.z, 86, 92);
        // At the berth the army can yield toward the bank. The Watch has water
        // behind it, so it must peel south, stopping short of the cargo stacks.
        const backX = retreat * (side * 1.65 * post - (ally ? 0 : 2.15) * quay);
        const backZ = retreat * (0.99 * post + (ally ? 1.58 : 0) * quay);
        const row = (i % 3) - 1;
        let x =
          anchor.x +
          side * (file * lerp(0.88, 1.45, post) - 0.42 + 0.48 * post) +
          backX +
          row * 0.17 -
          (ally ? 0.67 : 0.28) * quay;
        let z =
          anchor.z +
          row * lerp(0.94, 1.48, post) +
          lerp(0.11, 0.46, post) * file +
          1.98 * post +
          backZ +
          2.47 * quay -
          1.1 * lane;
        // The patrol approaches the side of the ramp. Turn into a line
        // across its mouth, leaving a corridor for the pilot to retreat.
        if (!ally && h.pilot) {
          const turn = smoothstep(anchor.z, -89, -85.3) * smoothstep(anchor.x, -11, -8.3);
          x = lerp(x, anchor.x - i * 0.97, turn);
          z = lerp(z, anchor.z - 1.24 + 0.21 * i, turn);
        }
        // After a blocked escort the Watch approaches the prisoners on
        // the inside of the patrol as both files turn away from the ramp.
        if (ally && h.pilot?.stage === 'blocked' && group.target === 'lane') {
          x += 0.95 * smoothstep(-anchor.x, 6.7, 9.1);
        }
        // The two squads converge west of the signal. Keep the army
        // in the outer lane until the Watch clears its path.
        if (!ally && (h.pilot || group.target === 'signal')) {
          const approach =
            smoothstep(other.z - anchor.z, -6, -4) * (1 - smoothstep(other.z - anchor.z, 4.6, 6.4));
          const away = 1 - smoothstep(anchor.z, -86.8, -84.25);
          x += Math.min(0, other.x - anchor.x - 2.07) * approach * away;
        }
        const face = Math.atan2(
          other.x - x,
          other.z + 1.98 * smoothstep(-other.z, 86, 92) + 2.47 * quay - z,
        );
        const thrust = clash ? 0.5 + 0.5 * Math.sin(time * 4.15 + i * 2.62) : 0;
        m.put(x, z, face, time + i * 0.117, dt, 0.82 + thrust * 0.54, 0.63 + thrust * 0.65);
      }
    };
  }
  const watch = company(true),
    army = company(false);
  const inspector = performer(root, 'HarborInspector', armyInspector(portrait('jailer')));
  const dockhands = (['puller', 'porter'] as const).map((face, i) => {
    const hand = actor(
      colors.Merchants,
      i ? 0x9d6042 : 0xb47451,
      true,
      false,
      'escort',
      portrait(face),
    );
    kit(hand, colors.Merchants);
    return performer(root, 'Dockhand' + i, hand);
  });
  // Match the rider's rust tunic, green shoulder wrap and brass clasp at
  // command scale. Leave the mounted rig on the road for a road replay.
  const head = portrait('baker');
  const veyra = performer(
    root,
    'HarborVeyra',
    actor(0x863f2b, 0xc58763, false, false, 'parent', head),
  );
  part(head?.parent ?? veyra.person.root, (b) => {
    b.loft(0x61752b, 24, [
      [1.215, 0.336, 0.248, -0.039],
      [1.246, 0.349, 0.256, -0.039],
      [1.337, 0.331, 0.231, -0.021],
      [1.414, 0.26, 0.191],
      [1.45, 0.158, 0.144],
      [1.49, 0.133, 0.13],
      [1.485, 0.08, 0.08],
    ]);
    b.loft(0x86963c, 24, [
      [1.394, 0.292, 0.205],
      [1.431, 0.264, 0.198],
      [1.47, 0.144, 0.138],
    ]);
    b.rod(brass, [0.078, 1.394, 0.19], [0.078, 1.394, 0.217], 0.045, 0.035);
  }).name = 'VeyraMantle';
  const marcus = performer(
    root,
    'HarborMarcus',
    actor(0x293d5a, 0xb97448, true, false, 'marcus', portrait('marcus')),
  );
  const tomas = performer(
    root,
    'HarborTomas',
    actor(0x607043, 0xb47451, false, false, 'parent', portrait('porter')),
  );
  const pilot = performer(
    root,
    'HarborPilot',
    actor(0x168978, 0x9d6042, true, false, 'parent', portrait('puller')),
  );
  const prisoner = performer(
    root,
    'HarborPrisoner',
    actor(0xb79d6d, 0xa16242, false, false, 'parent', portrait('porter')),
  );
  // The key bearer has no shield, pike or combat slot.
  const jailer = performer(
    root,
    'HarborJailer',
    actor(0x992a19, 0x9d6042, true, true, '', portrait('jailer')),
  );
  jailer.person.patrol();
  const frontLead = lead(root, 'PrisonerLead', prisoner.person);
  const rearLead = lead(root, 'MarcusLead', marcus.person);
  let mother = performer(
    root,
    'HarborParent',
    actor(0x416e65, 0xad7549, false, false, 'parent', portrait('parent')),
  );
  let child = performer(
    root,
    'HarborChild',
    actor(0xcb8539, 0xc88855, false, false, 'child', portrait('child')),
  );
  child.person.root.scale.setScalar(0.66);
  let escape = 0,
    previousWalk = 0;
  const draw = (
    h: Harbor,
    dt: number,
    time: number,
    column: number,
    rescue: number,
    finish: number,
    sailing: number,
  ) => {
    if (!posted && watchRelief(h, 'signal') && !h.neighbors) {
      const guard = gateEscorts.get(ctx);
      if (guard) {
        home = guard.root.parent;
        posted = performer(root, guard.root.name, guard);
      }
    }
    // Transfer the actual family from the barrier. A standalone harbor
    // preview has no South Hollow stage and keeps the prepared pair.
    const pair = gateFamilies.get(ctx);
    if (h.families && pair && !returnFamily) {
      const [parent, kid] = pair;
      const gate = parent.root.parent;
      const fallback = [mother, child];
      for (const unit of fallback) unit.person.root.removeFromParent();
      mother = performer(root, 'HarborParent', parent);
      child = performer(root, 'HarborChild', kid);
      returnFamily = () => {
        parent.root.name = 'HollowParent';
        kid.root.name = 'HollowChild';
        gate?.add(parent.root, kid.root);
        [mother, child] = fallback;
        root.add(mother.person.root, child.person.root);
      };
    }
    watch(h, time, dt, finish);
    army(h, time, dt, finish);
    const hands = h.dockhands ?? (landingOffer(h) ? { ...millHands, strength: 2 } : undefined);
    const ferry = h.dockhands?.target === 'lane';
    const withdraw = h.city === 'Army' ? smoothstep(finish, 0, 1.45) : 0;
    dockhands.forEach((unit, i) => {
      if (!hands || i >= hands.strength) return unit.hide();
      const x = lerp(hands.x, millHands.x, withdraw);
      const file =
        h.fedMill && h.dockhands?.target !== 'signal' ? smoothstep(-hands.x, -millHands.x, 8.3) : 0;
      const z = lerp(hands.z, millHands.z, withdraw) + (i ? 0.74 : -0.74) - 0.74 * file;
      const braced = holdingSignal(h) || ferry ? 1 : 0.25;
      const halt = ferry ? smoothstep(z, -83, -81.16) * (1 - smoothstep(rescue, 0.6, 1.65)) : 0;
      unit.put(x, z, ferry ? 0 : -Math.PI / 2, time + i * 0.217, dt, braced, braced + halt * 1.35);
    });
    // Fly the escort colours low while the guards hold the signal.
    // The settlement can still hand the port to the army.
    hoist(
      h.city ?? (holdingSignal(h) ? 'Merchants' : watchRelief(h) ? 'Watch' : null),
      time,
      finish,
    );
    const laneX = -15.8 + 3.5 * smoothstep(column, 0, 2.6);
    const insider = h.insider;
    if (insider) {
      const atLane = insider.target === 'lane';
      const halt = atLane
        ? smoothstep(insider.z, -83, -81.27) * (1 - smoothstep(rescue, 0.6, 1.65))
        : 0;
      inspector.put(
        insider.x,
        insider.z,
        Math.atan2(laneX + 1.35 - insider.x, -80.08 - insider.z),
        time,
        dt,
        0,
        2.48 * halt,
      );
      inspector.person.watch(laneX + 1.35, -80.08, 1);
    } else inspector.hide();
    // The column can be rescued even when Marcus was already free.
    escape = h.rescued ? escape + dt : 0;
    const run = smoothstep(escape, 0.18, 2.38);
    const columnClear = !h.rescued || run === 1;
    // The file waits in sight on the apron. On replay clear the previous
    // stride and facing before placing the same actors back at the ramp.
    if (h.phase === 'deploy' && dt === 0) {
      veyra.hide();
      prisoner.hide();
      jailer.hide();
      marcus.hide();
      tomas.hide();
    }
    const retreat = smoothstep(escape, 0.14, 1.16);
    const check = smoothstep(rescue, 0, 0.23) - smoothstep(rescue, 0.55, 1.12);
    const yieldArm = smoothstep(escape, 0, 0.33) - smoothstep(escape, 0.83, 1.58);
    const turn = smoothstep(column, 2.6, 2.98);
    jailer.put(
      laneX + 1.35 + 0.88 * retreat,
      -80.08 + 0.36 * retreat,
      -1.62,
      time,
      dt,
      1.99 * check + 1.24 * yieldArm * (1 - check),
      lerp(-0.47, 1.11, turn) * (1 - retreat) + 0.93 * yieldArm,
    );
    if (h.marcus?.target === 'lane' && h.marcus.z > -83 && escape < 1.65)
      jailer.person.watch(h.marcus.x, h.marcus.z, 1);
    else if (insider?.target === 'lane' && insider.z > -83 && escape < 1.65)
      jailer.person.watch(insider.x, insider.z, 1);
    else if (ferry && hands && hands.z > -83 && escape < 1.65)
      jailer.person.watch(hands.x, hands.z, 1);
    else jailer.person.watch(laneX - 0.93, -80.12, 1);

    // Let Marcus clear the file before turning west up the apron.
    const x = lerp(laneX, -16.6, run);
    const z = -80.1 - 1.12 * run * run;
    prisoner.put(x, z, h.rescued ? -Math.PI / 2 : Math.PI / 2, time, dt);
    prisoner.person.detain(1 - smoothstep(escape, 0, 0.28));
    frontLead(jailer.person.hand, true, escape);
    function board(
      unit: ReturnType<typeof performer>,
      startX: number,
      startZ: number,
      delay: number,
      side: number,
      along: number,
      ticket: boolean,
    ) {
      const p = deckPoint(sailing, time, side, along);
      const t = ticket ? MathUtils.clamp((finish - delay) / 1.82, 0, 1) : 0;
      const x = lerp(startX, p.x, t);
      // Two files. Veyra follows the child, Marcus follows the parent.
      const rampZ = -86 + Math.sign(along) * 0.39;
      const entry = unit === pilot ? 0.46 : unit === veyra ? 0.32 : 0.2;
      const leaveRamp = unit === pilot ? 0.58 : 0.65;
      const z = lerp(
        lerp(startZ, rampZ, smoothstep(t, 0, entry)),
        p.z,
        smoothstep(t, leaveRamp, 1),
      );
      const y = lerp(stageHeight(x, z), p.y, smoothstep(t, 0.66, 1));
      unit.put(x, z, t === 1 ? Math.PI : Math.PI / 2, time, dt, 0, 0, y, t === 1);
    }
    if (h.helenaPilot || (h.families && !h.sabinaBerth && h.cargo === 'army')) {
      const p = h.pilot ?? pilotPost;
      if (h.sail && h.pilot?.stage === 'safe') board(pilot, p.x, p.z, 1.1, 0.07, 2.25, true);
      else
        pilot.put(
          p.x,
          p.z,
          -Math.PI / 2,
          time,
          dt,
          0,
          !h.pilot || h.pilot.stage === 'meet' ? 1.7 : 0,
        );
    } else pilot.hide();
    if (h.families) {
      // A family without seats steps back from the gangway until cast-off.
      const room =
        h.sail && !h.boarded ? smoothstep(finish, 0, 0.46) * (1 - smoothstep(sailing, 0, 0.18)) : 0;
      // An armed landing sends the waiting passengers back up the apron.
      const denied = h.tradeRights ? smoothstep(column, 0, 2.1) : 0;
      board(
        mother,
        -4.89 - 0.62 * denied,
        -85.44 + 0.63 * room + 3.64 * denied,
        0.18,
        0.25,
        h.brothersTogether ? 1.41 : 0.37,
        h.boarded,
      );
      board(
        child,
        -4.74 - 0.67 * denied,
        -86.64 - 0.61 * room + 3.75 * denied,
        0,
        0.61,
        -0.31,
        h.boarded,
      );
    } else {
      mother.hide();
      child.hide();
    }
    const inland = h.flee ? smoothstep(finish, 0, 3.55) : 0;
    const deckStep = previousWalk - (h.walk ?? 0);
    previousWalk = h.walk ?? 0;
    if (h.walk !== undefined && h.sail && sailing > 0) {
      const p = deckPoint(sailing, time, -0.48, -0.46 - h.walk);
      veyra.put(p.x, p.z, Math.PI, time, dt, 0, 0, p.y, !deckStep, deckStep);
    } else if (h.walk !== undefined && !h.sail && (!h.flee || inland === 1)) {
      veyra.put(h.flee ? -16.55 : -5.92, -87.03 - h.walk, Math.PI, time, dt);
    } else if (h.flee) {
      veyra.put(lerp(-5.92, -16.55, inland), -87.03, -Math.PI / 2, time, dt);
    } else {
      board(veyra, -5.92, -87.03, 0.32, -0.48, -0.46, h.sail);
    }
    if (!h.brothersTogether) tomas.hide();
    if (h.brothersTogether) {
      const deny = h.tradeRights ? smoothstep(column, 0, 2.1) : 0;
      board(marcus, -5.83 - 0.7 * deny, -86 + 3.75 * deny, 0.52, 0.35, 0.39, h.boarded);
      board(tomas, -5.97 - 0.62 * deny, -84.93 + 3.64 * deny, 0.95, -0.6, 0.39, h.boarded);
      rearLead(prisoner.person.root, false, 1);
    } else if (h.marcus && (h.marcus.target === 'lane' || h.marcus.moving)) {
      const leader = h.marcus;
      const led = smoothstep(escape, 0.32, 2.67);
      const seize = smoothstep(leader.z, -82.2, -81.05) * (1 - smoothstep(escape, 0.18, 0.62));
      marcus.put(
        lerp(leader.x, -16.61, led),
        lerp(leader.z, -82.36, led),
        -Math.PI / 2,
        time,
        dt,
        0,
        2.1 * seize,
      );
      return columnClear && (!h.sail || sailing > 0) && led === 1 && (!h.flee || inland === 1);
    } else if (h.captive) {
      marcus.put(laneX - 0.93, -80.12, Math.PI / 2, time, dt);
      marcus.person.detain(1);
      rearLead(prisoner.person.root, false, 0);
    } else {
      const releaseMarcus = () => {
        if (h.wasCaptive) marcus.person.detain(1 - smoothstep(rescue, 0, 0.28));
        rearLead(prisoner.person.root, false, h.wasCaptive ? rescue : 1);
      };
      // Curve behind the watch before turning east. If ordered inland, turn
      // from the precise point reached on this curve when the player chose.
      const elapsed = h.flee ? rescue - finish : rescue;
      const r = h.wasCaptive ? MathUtils.clamp(elapsed / 3, 0, 1) : 1;
      const x = lerp(laneX - 0.93, -5.83, r * r);
      // When the pilot keeps the berth the patrol still bars the ramp.
      // Take the outside edge of the apron before turning back to board.
      const skirt = h.helenaPilot && h.pilot?.stage === 'safe' ? 0.85 * Math.sin(Math.PI * r) : 0;
      const z = lerp(-80.12, -86, r * (2 - r)) - skirt;
      if (h.flee) {
        const step = smoothstep(finish, 0, Math.hypot(x + 16.54, z + 82.96) / 3);
        marcus.put(lerp(x, -16.54, step), lerp(z, -82.96, step * step), -Math.PI / 2, time, dt);
        releaseMarcus();
        return step >= 1 && inland === 1 && columnClear;
      }
      board(
        marcus,
        x,
        z,
        h.wasCaptive ? Math.max(0.3, 3 - (rescue - finish)) : 0.3,
        -0.6,
        0.39,
        h.sail && !h.sailedAlone,
      );
      releaseMarcus();
      if (!h.sail && h.phase === 'done') return r === 1 && columnClear;
    }
    return h.flee ? inland === 1 : !h.sail || sailing > 0;
  };
  return Object.assign(draw, { recall });
}

function buildBerth(ctx: FrontierContext) {
  const stage = harborStage(ctx);
  stage.root.removeFromParent();
  return { stage, cast: harborCast(ctx, stage.root) };
}

// Build the rigs and the ship behind the campaign loader. Keep them
// out of the live scene and don't choose a faction or pose until the order.
const berths = new WeakMap<FrontierContext, ReturnType<typeof buildBerth>>();
export function prepareHarbor(ctx: FrontierContext) {
  if (!berths.has(ctx)) berths.set(ctx, buildBerth(ctx));
  return berths.get(ctx)!.stage.root;
}

export function harborOperation(ctx: FrontierContext) {
  let berth = berths.get(ctx);
  berths.delete(ctx);
  let time = 0,
    column = 0,
    rescue = 0,
    finish = 0;
  return (h: Harbor | undefined, dt: number) => {
    if (!h) {
      berth?.cast.recall();
      if (berth) berth.stage.root.visible = false;
      time = column = rescue = finish = 0;
      return false;
    }
    const { stage, cast } = (berth ??= buildBerth(ctx));
    if (!stage.root.parent) ctx.scene.add(stage.root);
    stage.root.visible = true;
    time += dt;
    column = h.phase === 'deploy' ? 0 : column + dt;
    rescue = released(h) ? rescue + dt : 0;
    finish = h.phase === 'done' ? finish + dt : 0;
    const sailing = h.sail
      ? smoothstep(
          finish,
          released(h)
            ? Math.max(2.2, 4.85 - (rescue - finish))
            : h.pilot?.stage === 'safe'
              ? 3
              : h.boarded && h.brothersTogether
                ? 2.83
                : 2.2,
          released(h) ? 6.7 : 5.1,
        )
      : 0;
    stage.update(time, sailing);
    return cast(h, dt, time, column, rescue, finish, sailing);
  };
}
