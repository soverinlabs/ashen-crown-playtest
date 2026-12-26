import {
  CanvasTexture,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedInterleavedBuffer,
  InterleavedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshStandardNodeMaterial,
  RepeatWrapping,
  type BufferGeometry,
} from 'three/webgpu';
import {
  Fn,
  mat4,
  normalLocal,
  transformNormal,
  attribute,
  cameraPosition,
  color,
  mix,
  normalWorld,
  positionGeometry,
  positionLocal,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  varying,
  vec2,
  vec3,
} from 'three/tsl';
import type { Troop } from '../../sim/troops';
import { sunward } from '../world/light';
import { sight } from '../world/sight';
import { beam, engine, mounted, ranged, soldier, type Role } from './sculpt';
import type { Soldier } from './effects';
import type { Colours } from './colours';

type Formation = {
  spacing: number;
  impact: number;
  grime: number;
  gather: number;
};

function patina() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const brush = canvas.getContext('2d')!;
  brush.fillStyle = '#858585';
  brush.fillRect(0, 0, 256, 256);
  let seed = 835;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let stroke = 0; stroke < 6300; stroke++) {
    const length = stroke < 500 ? 5 + random() * 34 : 1 + random() ** 5 * 13;
    brush.fillStyle = random() < 0.55 ? '#110a0563' : '#fff6dd61';
    brush.setTransform(1, random() - 0.5, 0, 1, random() * 256, random() * 256);
    brush.fillRect(0, 0, length, stroke < 500 ? length * random() * 0.37 : random() + 0.45);
  }
  brush.resetTransform();
  for (let thread = 0; thread < 256; thread += 3) {
    brush.fillStyle = '#f6ede32b';
    brush.fillRect(0, thread, 256, 1);
    brush.fillStyle = '#17090631';
    brush.fillRect(thread, 0, 1, 256);
  }
  for (let dent = 0; dent < 115; dent++) {
    const radius = 2 + random() * 8;
    brush.setTransform(1, 0, random() - 0.5, 0.72, random() * 256, random() * 256);
    const pit = brush.createRadialGradient(0, -radius * 0.24, 0, 0, 0, radius);
    pit.addColorStop(0, '#48281678');
    pit.addColorStop(0.66, '#70431760');
    pit.addColorStop(0.82, '#91c9fb75');
    pit.addColorStop(1, '#80808000');
    brush.fillStyle = pit;
    brush.fillRect(-radius, -radius, radius * 2, radius * 2);
  }
  const map = new CanvasTexture(canvas);
  map.wrapS = map.wrapT = RepeatWrapping;
  return map;
}

function shader(
  clock: ReturnType<typeof uniform<'float'>>,
  now: ReturnType<typeof uniform<'float'>>,
) {
  const material = new MeshStandardNodeMaterial({ side: DoubleSide });
  const rig = attribute<'vec4'>('rig', 'vec4'),
    pose = attribute<'vec4'>('pose', 'vec4'),
    bearing = attribute<'vec4'>('bearing', 'vec4');
  const paint = attribute<'vec4'>('pigment', 'vec4');
  const file = attribute<'vec4'>('formation', 'vec4');
  const action = attribute<'vec4'>('action', 'vec4');
  const intent = attribute<'vec4'>('intent', 'vec4');
  const gesture = attribute<'vec4'>('gesture', 'vec4');
  const block = gesture.x,
    rest = gesture.y,
    cheer = gesture.z,
    settle = gesture.w;
  const tired = intent.x,
    signal = intent.y,
    ready = intent.z.max(0),
    vulnerable = intent.z.negate().max(0);
  const enemy = pose.w.sub(1).clamp();
  const variation = bearing.z,
    live = bearing.w;
  const row = file.x.abs().floor();
  const close = smoothstep(0.21, 0.94, now.sub(file.y)).mul(Math.PI).sin().max(0).mul(file.z);
  const phase = pose.x.add(
    variation.mul(file.x.lessThan(0).select(0.63, 1.26)),
    row.mul(0.52),
    close.mul(-6),
  );
  const pace = pose.y.max(close.mul(2).clamp());
  const elapsed = now.sub(action.x);
  const stroke = elapsed.sub(variation.mul(0.08));
  const windup = smoothstep(0, 0.14, stroke).mul(
    smoothstep(0.14, 0.29, stroke).oneMinus(),
    action.z,
    pose.z.greaterThan(0).select(1, 0),
  );
  const front = smoothstep(0.1, 2.2, row).oneMinus();
  const stumble = pose.z.equal(-5).select(1, 0);
  const duck = pose.z.equal(-2).select(1, 0);
  const running = stumble.add(duck);
  const drawing = pose.z.equal(-1).select(1, 0);
  const kneel = pose.z.equal(-6).select(action.z, 0);
  const crew = pose.z.equal(-3).select(1, 0);
  const shelter = pose.z.equal(-4).select(1, 0).mul(action.z);
  const brace = pose.z.max(0).mul(variation.mul(0.45).add(0.52));
  const tension = smoothstep(-0.4, -0.045, elapsed)
    .mul(smoothstep(0, 0.1, elapsed).oneMinus())
    .max(ready.mul(0.83));
  const recovery = smoothstep(-0.45, -0.08, elapsed).mul(
    smoothstep(0.05, 0.57, elapsed).oneMinus(),
  );
  const attack = drawing
    .mul(recovery)
    .add(
      brace,
      brace
        .oneMinus()
        .mul(smoothstep(0, 1.18, row).oneMinus(), pose.z.greaterThan(0).select(1, 0), action.z),
    );
  const wave = now.sub(action.y, row.mul(0.103), variation.mul(0.22)).mul(0.74).clamp();
  const impact = wave.sqrt().mul(Math.PI).sin().mul(1.32).div(row.mul(0.56).add(1));
  const buckle = file.w;
  const dress = impact.negate().mul(front, file.x.greaterThanEqual(0).select(1, 0));
  const metal = rig.w.clamp();
  const skin = rig.w.negate().clamp();
  const shield = rig.y.negate().sub(1).max(0);
  const bow = rig.y.negate().clamp().sub(shield);
  const breath = clock.mul(2.4).add(variation.mul(32)).sin().mul(tired.mul(0.023).add(0.014), live);
  const joint = attribute<'float'>('joint', 'float');
  const elbowLift = joint.equal(15).select(1, 0);
  // Elbow rings (15) otherwise move with the plain body (0).
  const body = joint.equal(15).select(0, joint);
  const helping = joint.equal(11).select(1, 0).mul(duck, action.z, rig.y.clamp());
  const chain = joint.equal(6).select(1, 0).mul(positionGeometry.y.mul(-1.22).add(2.39).clamp());
  const rider = file.x.lessThan(0).select(1, 0);
  const gather = rider.mul(action.y.clamp());
  const rein = joint.equal(5).select(1, 0);
  const bit = smoothstep(0.35, 1.5, positionGeometry.z);
  const horseLeg = joint.equal(3).or(joint.equal(4)).select(1, 0);
  const fore = joint.equal(3).select(1, 0);
  // Pin the hip, articulate the knee, and keep the whole sole together at toe-off.
  const leg = rig.x.mul(pace, horseLeg.oneMinus(), rider.oneMinus());
  const ankle = positionGeometry.y.mul(-3.125).add(1.5).clamp();
  const thigh = positionGeometry.y.mul(-2.1739).add(2.0435).clamp();
  const knee = thigh.sub(ankle);
  const passing = phase.cos().mul(rig.x).max(0);
  const lift = passing.mul(passing, leg.abs());
  const stride = leg.mul(ankle.add(knee.mul(0.5)));
  const lead = file.x.abs().fract().lessThan(0.05).select(0.62, -0.62);
  const cycle = phase.add(horseLeg.mul(fore.mul(2.86).add(rig.x.mul(lead))));
  const reach = smoothstep(0.11, 1.17, positionGeometry.y).oneMinus().mul(horseLeg, pace);
  const kick = cycle.cos().max(0).mul(reach);
  const flex = positionGeometry.y.sub(0.57).abs().mul(-2.4).add(1).clamp();
  const seat = rider.mul(
    pace,
    body.lessThan(1.5).or(joint.equal(10)).select(1, 0).add(rein.mul(bit.oneMinus())),
    smoothstep(1.36, 2.5, positionGeometry.y),
  );
  const neck = joint
    .equal(2)
    .select(1, 0)
    .mul(smoothstep(0.48, 1.4, positionGeometry.z))
    .add(rein.mul(bit))
    .mul(pace);
  const stirrup = rider.mul(
    body.equal(0).select(1, 0),
    pace,
    smoothstep(0.8, 1.48, positionGeometry.y).oneMinus(),
  );
  const weight = phase.sin().mul(0.135).add(0.13);
  const load = horseLeg.mul(
    pace,
    cycle.cos().negate().max(0),
    smoothstep(0.1, 0.26, positionGeometry.y),
    smoothstep(0.28, 0.64, positionGeometry.y).oneMinus(),
  );
  const ripple = clock
    .mul(5.7)
    .add(positionGeometry.x.mul(9), rig.z.mul(-5.8), variation.mul(18), phase.sin().mul(0.56))
    .sin();
  const flutter = rig.z.mul(live, ripple.mul(0.103).add(pace.mul(0.19), variation.mul(0.113)));
  const lance = rig.y.sub(1).max(0);
  const bowing = kneel.mul(
    body.lessThan(2).select(1, 0),
    smoothstep(0.77, 1.77, positionGeometry.y.sub(rider.mul(0.62))),
  );
  const streamer = rig.z.mul(lance, pace);
  const drag = stumble.mul(joint.equal(7).select(1, 0));
  const check = pose.z.greaterThan(0).select(1, 0).mul(attack.oneMinus());
  const thrust = attack.mul(rig.y.clamp());
  const waiting = check.mul(rig.y.clamp(), lance.oneMinus(), smoothstep(0, 1.2, row));
  const angle = thrust
    .mul(lance.mul(-0.74).add(1.31))
    .add(
      rig.y
        .clamp()
        .mul(ready.mul(lance.mul(-0.53).add(1.06)).add(tired.mul(0.39), signal.mul(0.44))),
      windup.mul(rig.y.clamp(), -0.48),
      shield.mul(ready.mul(-0.185).add(tired.mul(0.39), vulnerable.mul(0.74))),
      rig.y.clamp().mul(live, variation.sub(0.48), 0.18, attack.oneMinus(), check.oneMinus()),
      lance.mul(pace, phase.sin().mul(0.103).add(variation.mul(0.26), 0.036)),
      lance.mul(gather, -0.34),
      waiting.mul(variation.mul(0.22).add(1.63)),
      check.mul(rig.y.clamp(), lance.oneMinus(), -0.285),
      lance.mul(check, -1.21),
      kneel.mul(rig.y.clamp(), lance.mul(-0.85).add(1.37)),
      bow.mul(drawing, recovery.mul(-0.89).add(0.56)),
      shield.mul(buckle.mul(-0.73).add(stumble.mul(-0.35), duck.mul(-0.21))),
      shield.mul(shelter, -0.84),
      shield.mul(block, -0.62),
      rig.y.clamp().mul(cheer, lance.mul(-0.24).sub(0.22)),
      shield.mul(cheer, -0.35),
      rig.y.clamp().mul(settle, 0.19),
      rig.y.clamp().mul(rest, 0.23),
      shield.mul(rest, -0.16),
      running.mul(rig.y.clamp(), duck.mul(-0.29).sub(0.82)),
    );
  const handHeight = positionGeometry.y.sub(lance.mul(0.62).add(1.21));
  const handReach = positionGeometry.z.sub(0.29);
  const swing = angle.sin(),
    shortening = angle.cos().sub(1);
  const heel = positionGeometry.z.sub(rig.x.mul(0.116), 0.065);
  const pitch = phase.sin().mul(rig.x, 0.28).sub(0.18);
  const stance = positionGeometry.y.sub(0.82).clamp().mul(attack, 0.19);
  const plant = rig.x.mul(
    attack.add(signal.max(0).mul(rider.oneMinus())),
    positionGeometry.y.oneMinus().clamp(),
    0.175,
  );
  const arrow = joint.equal(12);
  const string = arrow.select(
    positionGeometry.z.sub(0.135).div(0.792).oneMinus().clamp(),
    smoothstep(0.14, 0.34, positionGeometry.z).oneMinus(),
  );
  const draw = bow.mul(tension, string);
  const drawingArm = joint.equal(9).select(1, 0).mul(drawing);
  const elbow = drawingArm.mul(
    bow.oneMinus(),
    smoothstep(1.21, 1.41, positionGeometry.y).oneMinus(),
  );
  const throwBack = smoothstep(0, 0.12, elapsed).mul(smoothstep(0.24, 0.49, elapsed).oneMinus());
  const nock = smoothstep(0.21, 0.54, elapsed).mul(smoothstep(0.82, 1.22, elapsed).oneMinus());
  const wrist = drawingArm.mul(bow);
  const curve = bow.mul(tension, positionGeometry.y.sub(1.28).abs().pow(2), 0.29);
  const shoulder = mix(smoothstep(0.65, 1.64, positionGeometry.y), 0.54, running.mul(shield));
  const pull = crew.mul(smoothstep(0.32, 1.19, positionGeometry.y));
  const hands = smoothstep(0.14, 0.39, positionGeometry.z);
  const look = drawing.mul(
    action.z,
    smoothstep(-0.27, 0.06, elapsed),
    smoothstep(0.37, 0.96, elapsed).oneMinus(),
  );
  const glance = varying(
    clock
      .mul(1.47)
      .add(variation.mul(89))
      .sin()
      .sub(0.58)
      .max(0)
      .mul(variation.lessThan(0.5).select(-1.29, 1.29))
      .add(look.mul(1.58))
      .add(signal.min(0).mul(1.65))
      .mul(joint.equal(1).select(1, 0), live),
  );
  const forward = phase
    .sin()
    .mul(stride, 0.354, horseLeg.oneMinus())
    .add(
      shoulder.mul(signal.max(0), 0.24),
      shield.mul(ready, 0.25),
      rider.mul(tired, rein, bit.oneMinus(), 0.11),
      cycle.sin().mul(reach, gather.mul(-0.21).add(0.49)),
      load.mul(-0.075),
      streamer.mul(-0.65),
      kick.mul(flex, fore.mul(0.5).sub(0.24)),
      kick.mul(fore, flex.oneMinus(), -0.18),
      seat.mul(weight.mul(0.86).add(0.23).sub(gather.mul(0.51))),
      stirrup.mul(phase.cos(), -0.098),
      bowing.mul(rider.mul(0.29).add(0.46)),
      neck.mul(weight.mul(0.71).sub(gather.mul(0.21))),
      lift.mul(knee, variation.mul(0.035).add(0.154)),
      leg.mul(ankle, -0.116),
      swing.mul(handHeight),
      chain.mul(action.z, 0.87),
      pull.mul(action.z, hands.mul(0.16).add(0.36)),
      crew.mul(shoulder, 0.19),
      shortening.mul(handReach),
      thrust.mul(lance.oneMinus(), 0.093),
      attack.mul(0.12, positionGeometry.y.clamp()),
      stance,
      plant,
      buckle.mul(rig.x, positionGeometry.y.oneMinus().clamp(), 0.31),
      draw.mul(-0.105),
      curve.negate(),
      elbow.mul(tension.mul(-0.37).sub(throwBack.mul(0.48), nock.mul(0.23))),
      wrist.mul(throwBack.mul(-0.42).sub(nock.mul(0.47))),
      glance.sin().mul(positionGeometry.x, -1),
      glance.cos().sub(1).mul(positionGeometry.z),
      running.mul(shoulder, variation.mul(0.1).add(0.26)),
      helping.mul(-0.1),
      running.mul(shoulder, positionGeometry.x, phase.sin(), 0.5),
      shield.mul(running, -0.44),
      drag.mul(-0.21),
      shield.mul(buckle, 0.37),
      shield.mul(windup, 0.12),
      buckle.mul(shoulder, -0.24),
      shield.mul(attack, 0.106),
      shield.mul(block, 0.24),
      shoulder.mul(block, -0.13),
      shoulder.mul(rest, 0.055),
      shoulder.mul(settle, 0.12),
      shoulder.mul(cheer, -0.09),
      elbowLift.mul(cheer, 0.15),
      positionGeometry.y.clamp().mul(pace, 0.07),
      breath,
      flutter.negate(),
      dress,
    );
  const up = lift
    .mul(ankle.mul(heel.mul(pitch).add(0.126)).add(knee.mul(0.065)))
    .add(
      horseLeg.mul(
        intent.w,
        positionGeometry.z,
        smoothstep(0.04, 0.74, positionGeometry.y).oneMinus(),
      ),
      shoulder.mul(tired.mul(-0.13).sub(vulnerable.mul(0.18), signal.max(0).mul(0.106))),
      rein.mul(tired, bit.oneMinus(), -0.151),
      shield.mul(ready, 0.16),
      kick.mul(0.31),
      bowing.mul(-0.49),
      kneel.mul(rider.oneMinus(), positionGeometry.y.clamp(), -0.24),
      seat.mul(weight.mul(-0.87).sub(0.024).add(gather.mul(0.11))),
      stirrup.mul(phase.sin().add(1), 0.053),
      load.mul(-0.058),
      streamer.mul(0.79),
      neck.mul(weight.mul(-0.84).add(gather.mul(0.132))),
      chain.mul(action.z, action.z, 0.21),
      shield.mul(shelter, 0.46),
      pull.mul(hands, action.x),
      pull.mul(hands.oneMinus(), action.z.abs().mul(-0.14).sub(0.16)),
      shelter.mul(shoulder, -0.21),
      rider.mul(phase.cos(), pace, positionGeometry.y.clamp(), 0.077),
      phase.sin().abs().mul(0.061, pace, positionGeometry.y.clamp()),
      breath.mul(positionGeometry.y),
      shortening.mul(handHeight),
      swing.mul(handReach).negate(),
      attack.mul(-0.105, positionGeometry.y.clamp()),
      shield.mul(attack, 0.153),
      shield.mul(block, 0.28),
      shoulder.mul(block, -0.14),
      shield.mul(rest, 0.11),
      shoulder.mul(settle, -0.105),
      shoulder.mul(cheer, 0.085),
      elbowLift.mul(cheer, 0.24),
      rig.y.abs().clamp().mul(cheer, 0.39),
      stance.mul(-0.29),
      draw.mul(0.31),
      wrist.mul(throwBack.mul(0.32).add(nock.mul(0.48))),
      elbow.mul(tension.mul(0.26).add(throwBack.mul(0.31), nock.mul(0.56))),
      buckle.mul(shoulder, -0.39),
      shield.mul(stumble.mul(-0.29).add(duck.mul(-0.14))),
      drag.mul(-0.19),
      running.mul(shoulder, phase.cos().mul(0.06).sub(0.12, duck.mul(0.095))),
      helping.mul(-0.14),
      rig.z.mul(variation.sub(0.5), 0.24, live),
      flutter.mul(0.34),
      ripple.mul(rig.z, lance, 0.14),
    );
  const sway = phase
    .cos()
    .mul(pace, 0.041)
    .add(
      flutter.mul(0.52),
      elbow.mul(tension.add(throwBack), 0.15),
      wrist.mul(throwBack.mul(0.24).sub(nock.mul(0.12))),
      shield.mul(attack, 0.149),
      shoulder.mul(rest, 0.094),
      elbowLift.mul(cheer, positionGeometry.x, 0.52),
      shield.mul(block, 0.14),
      shield.mul(ready, 0.151),
      thrust.mul(lance.oneMinus(), 0.184),
      stirrup.mul(positionGeometry.x, phase.cos(), -0.081),
      glance.sin().mul(positionGeometry.z),
      glance.cos().sub(1).mul(positionGeometry.x),
      buckle.mul(shoulder, variation.sub(0.5), 0.51),
      running.mul(shield, -0.2),
      helping.mul(0.129),
      stumble.mul(phase.mul(0.5).sin(), shoulder, 0.19),
      running.mul(shoulder, phase.sin(), 0.105),
    );
  const planted = joint
    .equal(8)
    .select(1, 0)
    .mul(smoothstep(0.14, 0.22, positionGeometry.z));
  const transform = mat4(
    attribute<'vec4'>('basisX', 'vec4'),
    attribute<'vec4'>('basisY', 'vec4'),
    attribute<'vec4'>('basisZ', 'vec4'),
    attribute<'vec4'>('origin', 'vec4'),
  );
  const offset = mix(
    vec3(
      forward.mul(bearing.x).add(sway.mul(bearing.y)),
      up,
      forward.mul(bearing.y).sub(sway.mul(bearing.x)),
    ),
    vec3(bearing.x.mul(pose.y, 0.07), action.z, bearing.y.mul(pose.y, 0.07)),
    planted,
  );
  material.positionNode = Fn(() => {
    normalLocal.assign(transformNormal(normalLocal, transform));
    return transform.mul(positionLocal).xyz.add(offset);
  })();
  const dye = mix(color(0x366a99), color(0x601421), enemy);
  const lining = mix(color(0xf3e5ca), color(0x17141b), enemy);
  const coat = mix(color(0x17131a), color(0x583225), smoothstep(0.18, 0.92, variation));
  const pigment = mix(
    vec3(1),
    mix(dye, mix(lining, coat, paint.w.sub(2).clamp()), paint.w.sub(1).clamp()),
    paint.w.clamp(),
  );
  const surface = texture(
    patina(),
    vec2(
      positionGeometry.x.add(positionGeometry.z.mul(0.67)),
      positionGeometry.y.add(positionGeometry.z.mul(0.31)),
    )
      .mul(1.57)
      .add(variation),
  );
  const grain = mix(surface.r, surface.r.mul(0.14).add(0.42), paint.w.sub(2).clamp());
  const wear = grain.mul(0.88).add(variation.mul(0.31), 0.413);
  const visible = grain
    .add(positionGeometry.y.mul(0.1))
    .greaterThanEqual(pose.w.sub(enemy.mul(2)).mul(1.55))
    .and(arrow.not().or(elapsed.greaterThanEqual(-0.41).and(elapsed.lessThan(0))));
  material.maskNode = visible.and(joint.notEqual(14).or(action.z.greaterThan(0)));
  const fought = action.w;
  const height = positionGeometry.y.add(grain.sub(0.49).mul(1.28));
  const mud = smoothstep(0.02, 0.37, height.sub(fought.mul(0.67))).oneMinus();
  const stain = smoothstep(0.58, 0.7, grain.add(fought.mul(0.1))).mul(
    fought,
    smoothstep(0.55, 1.52, height).oneMinus(),
  );
  const faded = mix(pigment, vec3(0.47, 0.43, 0.36), paint.w.clamp().mul(grain.pow(3), 0.38));
  const occlusion = smoothstep(-0.75, 0.18, normalWorld.y).mul(0.54).add(0.46);
  const dyed = paint.rgb.mul(faded, wear, variation.mul(0.38).add(0.78), occlusion);
  const finish = mix(mix(dyed, color(0x451511), stain), color(0x493324).mul(grain), mud.mul(0.91));
  const shaft = joint.equal(10).select(1, 0).mul(front.oneMinus());
  const torn = joint
    .greaterThanEqual(13)
    .select(1, 0)
    .mul(action.z, smoothstep(2.21, 2.56, positionGeometry.z.abs()));
  const wood = positionGeometry.xy.sub(vec2(0.044, 0.96));
  const fibre = wood.length().mul(154).add(wood.x.mul(16), grain.mul(7)).sin();
  const split = wood.y.add(wood.x.mul(0.59), grain.sub(0.5).mul(0.07)).abs();
  material.colorNode = mix(
    finish.mul(bowing.mul(-0.82).add(1), shaft.mul(-0.61).add(1)),
    color(0xe0b076),
    torn.mul(fibre.mul(0.16).add(0.59), smoothstep(0.003, 0.018, split)),
  );
  const view = cameraPosition.sub(positionWorld).normalize();
  const sheen = normalWorld.dot(view).abs().oneMinus().pow(3);
  const dent = surface.b.sub(grain).mul(metal, 0.71);
  const reflection = view
    .negate()
    .reflect(
      normalWorld
        .add(
          vec3(dent.add(glance.mul(normalWorld.z)), dent.negate(), glance.mul(normalWorld.x, -1)),
        )
        .normalize(),
    );
  const horizon = reflection.y.add(grain.sub(0.5).mul(0.38));
  const sky = mix(
    vec3(0.061, 0.044, 0.034),
    vec3(0.31, 0.43, 0.61),
    smoothstep(-0.09, 0.18, horizon),
  ).mul(horizon.abs().mul(-0.78).add(1));
  const corona = reflection.distance(sunward).sub(0.098).abs().mul(-25).exp();
  const polish = metal.mul(
    mud.oneMinus(),
    stain.oneMinus(),
    occlusion,
    wear,
    bowing.oneMinus(),
    shaft.oneMinus(),
  );
  const glint = sky
    .mul(paint.rgb.add(0.025), 1.12)
    .add(
      vec3(1.55, 0.92, 0.51).mul(corona, glance.abs().add(0.2)),
      vec3(0.083, 0.13, 0.18).mul(sheen),
    );
  material.emissiveNode = dyed
    .mul(0.065)
    .add(
      glint.mul(polish),
      mix(
        mix(vec3(0.022, 0.048, 0.088), vec3(0.09, 0.024, 0.018), enemy).mul(
          sheen,
          shaft.oneMinus(),
        ),
        paint.rgb.mul(vec3(0.28, 0.2, 0.16)),
        skin,
      ),
    );
  material.roughnessNode = polish.mul(-0.51).add(0.94).clamp(0.35, 1);
  material.metalnessNode = metal.mul(mud.oneMinus(), 0.72);
  const guard = material.clone();
  guard.maskNode = sight.and(visible);
  return { field: material, guard };
}

class Batch {
  mesh: Mesh<InstancedBufferGeometry, MeshStandardNodeMaterial>;
  transforms: InstancedInterleavedBuffer;
  motion: InstancedInterleavedBuffer;
  pose: InterleavedBufferAttribute;
  bearing: InterleavedBufferAttribute;
  formation: InterleavedBufferAttribute;
  action: InterleavedBufferAttribute;
  intent: InterleavedBufferAttribute;
  gesture: InterleavedBufferAttribute;
  constructor(
    scene: Group,
    shape: BufferGeometry,
    material: MeshStandardNodeMaterial,
    shadows: boolean,
    capacity: number,
  ) {
    this.motion = new InstancedInterleavedBuffer(new Float32Array(capacity * 24), 24).setUsage(
      DynamicDrawUsage,
    );
    this.pose = new InterleavedBufferAttribute(this.motion, 4, 0);
    this.bearing = new InterleavedBufferAttribute(this.motion, 4, 4);
    shape.setAttribute('pose', this.pose);
    shape.setAttribute('bearing', this.bearing);
    this.formation = new InterleavedBufferAttribute(this.motion, 4, 8);
    this.action = new InterleavedBufferAttribute(this.motion, 4, 12);
    this.intent = new InterleavedBufferAttribute(this.motion, 4, 16);
    this.gesture = new InterleavedBufferAttribute(this.motion, 4, 20);
    shape.setAttribute('gesture', this.gesture);
    shape.setAttribute('intent', this.intent);
    shape.setAttribute('formation', this.formation);
    shape.setAttribute('action', this.action);
    // InstancedMesh keys WebGPU shaders by object UUID. Geometry attributes
    // let every troop variant share the same shader when detail changes.
    this.transforms = new InstancedInterleavedBuffer(new Float32Array(capacity * 16), 16).setUsage(
      DynamicDrawUsage,
    );
    const geometry = new InstancedBufferGeometry();
    geometry.setIndex(shape.index);
    for (const [name, data] of Object.entries(shape.attributes)) geometry.setAttribute(name, data);
    ['basisX', 'basisY', 'basisZ', 'origin'].forEach((name, i) => {
      geometry.setAttribute(name, new InterleavedBufferAttribute(this.transforms, 4, 4 * i));
    });
    geometry.instanceCount = 0;
    const mesh = (this.mesh = new Mesh(geometry, material));
    mesh.frustumCulled = false;
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    scene.add(mesh);
  }

  finish() {
    const { mesh } = this;
    mesh.visible = mesh.geometry.instanceCount > 0;
    if (!mesh.visible) return;
    for (const buffer of [this.transforms, this.motion]) {
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, mesh.geometry.instanceCount * (buffer === this.motion ? 24 : 16));
      buffer.needsUpdate = true;
    }
  }
}

type Figure = Troop | 'engine' | 'beam' | 'guard';

export class Ranks {
  private group = new Group();
  private batches: Batch[] = [];
  private variants: Record<string, Batch[]> = {};
  private clock = uniform(0);
  private now = uniform(0);
  private materials = shader(this.clock, this.now);
  constructor(parent: Group) {
    parent.add(this.group);
    this.batchFor('warden', 1, false, false, 'porter');
    for (const kind of ['warden', 'levy', 'commander', 'moth', 'kiln'] as const) {
      for (const enemy of [false, true]) {
        for (const detail of [0, 1, 2]) {
          this.batchFor(kind, detail, enemy, false);
          this.batchFor(kind, detail, enemy, true);
          this.batchFor(kind, detail, enemy, false, 'bearer');
        }
      }
    }
    // Avoid repeated WebKit compilation for troop variants. Warm one mesh per
    // pipeline layout. Batch.finish restores visibility before the first draw.
    const layouts = new Set<string>();
    for (const { mesh } of this.batches) {
      const key = [mesh.material.uuid, mesh.receiveShadow].join(':');
      mesh.visible = !layouts.has(key);
      layouts.add(key);
    }
  }

  private batchFor(
    kind: Figure,
    detail: number,
    enemy: boolean,
    alternate: boolean,
    role?: Role,
    officer?: Colours,
  ) {
    const kit = officer
      ? `${kind}${role ?? ''}:${officer.cut}:${officer.grade}:${officer.specialty}:${Math.min(3, officer.wounds)}`
      : role
        ? kind + role
        : kind;
    const variants = (this.variants[kit] ??= []);
    const key = detail * 2 + Number(alternate) + (enemy ? 8 : 0);
    if (variants[key]) return variants[key];
    const shape =
      kind === 'engine'
        ? engine()
        : kind === 'beam'
          ? beam()
          : soldier(kind === 'guard' ? 'archer' : kind, detail, alternate, role, enemy, officer);
    const capacity = detail === 2 ? 384 : detail ? 1024 : 2048;
    const machine = kind === 'engine' || kind === 'beam';
    const batch = new Batch(
      this.group,
      shape,
      kind === 'guard' ? this.materials.guard : this.materials.field,
      detail === 1 || detail === 2,
      machine || officer ? 8 : role ? 256 : kind === 'guard' ? 48 : capacity,
    );
    variants[key] = batch;
    this.batches.push(batch);
    return batch;
  }

  begin(time: number, now: number) {
    this.clock.value = time;
    this.now.value = now;
    for (const batch of this.batches) batch.mesh.geometry.instanceCount = 0;
  }

  add(
    kind: Figure,
    detail: number,
    east: number,
    up: number,
    north: number,
    yaw: number,
    size: number,
    seed: number,
    enemy: boolean,
    phase: number,
    pace: number,
    attack: number,
    fall = 0,
    dissolve = 0,
    row = 0,
    fired = -10,
    company?: Formation,
    place?: Soldier,
    role: Role | undefined = kind === 'ram' ? 'escort' : undefined,
    effort = kind === 'engine' || kind === 'beam' ? phase : 0,
    officer?: Colours,
  ) {
    const machine = kind === 'engine' || kind === 'beam';
    const alternate = !officer && !role && !machine && seed >= 0.52;
    const batch = this.batchFor(kind, detail, enemy, alternate, role, officer);
    const { mesh, pose, bearing } = batch;
    if (mesh.geometry.instanceCount >= batch.transforms.count) return;
    const index = mesh.geometry.instanceCount++;
    batch.gesture.setXYZW(
      index,
      company && place ? place.block : 0,
      company && place ? place.rest : 0,
      company && place ? place.cheer : 0,
      company && place ? place.settle : 0,
    );
    batch.intent.setXYZW(
      index,
      place?.exertion ?? 0,
      place?.answer ?? 0,
      place?.match ?? 0,
      place?.slope ?? 0,
    );
    const forward = Math.sin(yaw),
      right = Math.cos(yaw);
    const rider = !machine && kind !== 'guard' && mounted(kind);
    const roll = fall * (rider && seed >= 0.5 ? -1.57 : 1.57);
    const upright = fall ? Math.cos(roll) * size : size;
    const tilt = fall ? Math.sin(roll) * size : 0;
    const matrix = batch.transforms.array;
    const offset = index * 16;
    const across = rider ? upright : size;
    const along = rider ? size : upright;
    matrix[offset + 15] = 1;
    matrix[offset] = right * across;
    matrix[offset + 1] = rider ? tilt : 0;
    matrix[offset + 2] = -forward * across;
    matrix[offset + 4] = (rider ? -right : forward) * tilt;
    matrix[offset + 5] = upright;
    matrix[offset + 6] = (rider ? forward : right) * tilt;
    matrix[offset + 8] = forward * along;
    matrix[offset + 9] = rider ? 0 : -tilt;
    matrix[offset + 10] = right * along;
    matrix[offset + 12] = east - matrix[offset + 4] * (rider ? 1.32 : 0.86);
    matrix[offset + 13] = up;
    matrix[offset + 14] = north - matrix[offset + 6] * (rider ? 1.32 : 0.86);
    let action = attack;
    if (role === 'crew') action = -3;
    else if (role === 'escort' && attack >= 0) action = -4;
    else if (!role && attack >= 0 && (kind === 'guard' || (!machine && ranged(kind)))) action = -1;
    pose.setXYZW(index, phase, pace, action, Number(enemy) * 2 + dissolve);
    bearing.setXYZW(index, forward, right, seed, 1 - fall);
    batch.formation.setXYZW(
      index,
      rider ? -row - (place?.leftLead ? 0.09 : 0.01) : row,
      place?.closing ?? -10,
      company && place ? place.shift * company.spacing : 0,
      place?.buckle ?? 0,
    );
    batch.action.setXYZW(
      index,
      fired,
      rider ? (company?.gather ?? 0) : (company?.impact ?? -10),
      effort,
      company?.grime ?? fall,
    );
  }

  finish() {
    for (const batch of this.batches) batch.finish();
  }
}
