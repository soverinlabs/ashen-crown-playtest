import { gameAudio } from '../audio';
import { rearOffset } from '../flow/wagon';
import { compression, gallop, migratePoint } from '../world/scale';
import { recoverPosition } from '../world/island';
import { crossing } from '../world/ferries';
import { hasCatch } from '../../sim/market';
import { yardRecall } from '../../sim/payroll';
import { cartHandle, liftingStance, liftDuration, liftTime } from '../world/handcart';
import { loadout, restoreGear, standing, type Gear } from './gear';
import { MareGait } from './gait';
import { footing } from './footing';
import { loadingPass } from './loading-pass';
import { controls } from './controls';
import { flood } from '../world/weather';
import { moves, technique, type Move, transfer } from './transfer';
import { veil } from '../army/effects';
import { Group, MathUtils, Object3D, Vector3 } from 'three/webgpu';
import type { FrontierContext } from '../types';
import { mare, rider } from './actor';
import './ride.css';
import { forest } from './forest';
import { borderPace, width, depth } from './solids';

const { clamp, damp } = MathUtils;
const { cos, sin, PI } = Math;
const groundDistance = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
export async function mount(ctx: FrontierContext) {
  const { terrain } = ctx;
  const ground = (x: number, z: number) => terrain.solids!.floor(x, z);
  const body = new Group(),
    horse = new Group();
  const contactLayer = new Group();
  const water = (x: number, z: number) =>
    Math.abs(x) < 88.5 && (!terrain.island || Math.abs(z) < 345.6)
      ? flood.value * 0.72
      : terrain.island
        ? 0
        : -Infinity;
  const shadows = veil(contactLayer, 0x160e14, 8);
  ctx.scene.add(body, horse, contactLayer);
  body.rotation.order = horse.rotation.order = 'YXZ';
  const grid = terrain.solids!;
  grid.mare = horse.position;
  let audio: AudioContext | undefined, noise: AudioBuffer | undefined;
  function sound(kind: 'chop' | 'ring' | 'fall' | 'foot' | 'hoof' | 'splash') {
    if (!audio) return;
    const [frequency, duration, volume] = {
      chop: [820, 0.22, 0.35],
      ring: [4200, 0.12, 0.15],
      fall: [230, 1.1, 0.75],
      foot: [480, 0.1, 0.11],
      hoof: [340, 0.17, 0.24],
      splash: [1860, 0.28, 0.12],
    }[kind];
    if (!noise) {
      noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = audio.createBufferSource(),
      filter = audio.createBiquadFilter(),
      gain = audio.createGain(),
      t = audio.currentTime;
    src.buffer = noise;
    filter.frequency.setValueAtTime(frequency, t);
    filter.frequency.exponentialRampToValueAtTime(90, t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter).connect(gain).connect(audio.destination);
    src.start(t, Math.random() * 0.5, duration);
    if (kind === 'ring') {
      tone(1570, 0.42, 0.027, 1480);
      tone(2460, 0.27, 0.014, 2330);
    }
    if (kind === 'chop' || kind === 'fall') tone(kind === 'fall' ? 81 : 153, duration, 0.12, 37);
  }
  const gait = new MareGait();
  const [pose, stride, woods] = await Promise.all([
    rider(body),
    mare(horse, gait),
    forest(ctx, sound),
  ]);
  const feet = ['LeftToeBase', 'RightToeBase'].map((name) => body.getObjectByName(name)!);
  const hooves = ['frontToeL', 'frontToeR', 'rearToeL', 'rearToeR'].map((name) =>
    horse.getObjectByName(name)!,
  );
  const boots = footing(body, feet, ground);
  const shoes = footing(horse, hooves, ground, gait);
  const stamp = new Object3D();
  stamp.rotation.order = 'YXZ';
  function shade(p: Vector3, yaw: number, width: number, length: number, opacity: number) {
    const { x, z } = p;
    const dx = sin(yaw) * length * 0.35,
      dz = cos(yaw) * length * 0.35;
    const along = ground(x + dx, z + dz) - ground(x - dx, z - dz);
    const across = ground(x + dz, z - dx) - ground(x - dz, z + dx);
    stamp.position.set(x, ground(x, z) + 0.049, z);
    stamp.rotation.set(-PI / 2 - Math.atan2(along, length * 0.7), yaw, 0);
    stamp.rotateY(-Math.atan2(across, length * 0.7));
    stamp.scale.set(width, length, 1);
    shadows.put(stamp, opacity);
  }
  const clearanceBefore = new Map<Object3D, number>();
  function contacts(joints: Object3D[], yaw: number, moving: boolean, level: number) {
    for (const joint of joints) {
      joint.getWorldPosition(point);
      const clearance = point.y - ground(point.x, point.z);
      const hoof = joints === hooves;
      const previous = clearanceBefore.get(joint) ?? clearance;
      clearanceBefore.set(joint, clearance);
      if (
        moving &&
        clearance <= level &&
        previous > level &&
        ctx.time >= (hoof ? hoofTime : stepTime)
      ) {
        const wet = point.y - clearance < water(point.x, point.z);
        sound(wet ? 'splash' : hoof ? 'hoof' : 'foot');
        woods.fx.burst(
          point.x,
          Math.max(water(point.x, point.z), point.y - clearance) + 0.06,
          point.z,
          wet ? 'water' : 'dust',
          wet ? 16 : hoof ? 6 : 3,
        );
        if (hoof) {
          hoofTime = ctx.time + 0.08;
          tone(110, 0.1, 0.065, 32);
        } else stepTime = ctx.time + 0.15;
      }
      shade(point, yaw, 0.48, 0.6, 0.8 * (1 - MathUtils.smoothstep(clearance, 0.05, 0.38)));
    }
  }
  let message = '',
    until = 0;
  function notify(text: string) {
    message = text;
    until = ctx.time + 1.15;
  }
  const home = !!ctx.sim.year.breakfast;
  const start = ctx.sim.year.household
    ? new Vector3(-256.3, 0, 2.05)
    : home
      ? new Vector3(-267, 0, -2)
      : new Vector3(-200.8, 0, -66.35);
  const keys = controls();
  const point = new Vector3(),
    takeoff = new Vector3(),
    stirrup = new Vector3();
  const { down } = keys;
  const pos = ctx.commander.position;
  grid.player = pos;
  let travelAngle = PI / 2,
    facing = PI / 2,
    stepTime = 0,
    hoofTime = 0,
    stamina = 1,
    exhausted = false,
    speed = 0,
    alt = 0,
    vertical = 0,
    attack = 1,
    guard = 0,
    seat = 0;
  let mounted = false,
    calling = false,
    hit = false;
  let route: Vector3[] = [];
  const recall = new Vector3();
  let horseHeading = facing,
    side = 1;
  let tick = 0,
    hint = '';
  function tone(freq: number, length: number, volume: number, end: number) {
    if (!audio) return;
    const o = audio.createOscillator(),
      g = audio.createGain(),
      t = audio.currentTime;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(end, t + length);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(t + length);
  }
  let wasSteering = false,
    input = 0,
    wanted = facing,
    swim = 0,
    rise = 0,
    chain = 0,
    chainUntil = 0;
  let move: Move = 'cut';
  const forwardKey = () => +down('KeyW', 'ArrowUp') - +down('KeyS', 'ArrowDown');
  const sideKey = () => +down('KeyA', 'ArrowLeft') - +down('KeyD', 'ArrowRight');
  function reset() {
    until = 0;
    pos.copy(start);
    pos.y = ground(pos.x, pos.z);
    horse.position.copy(pos);
    horse.position.z += 1.85;
    horse.position.x += 0.76;
    horse.position.y = ground(horse.position.x, horse.position.z);
    ctx.commander.heading =
      facing =
      horseHeading =
        ctx.sim.year.household ? Math.atan2(-7.7, -7.05) : PI / 2 + (home ? 0 : 0.46);
  }
  reset();
  const gear = loadout();
  let draw = 0,
    equip = 0,
    pending: Move | undefined;
  function strike() {
    if (ctx.time < staggerUntil || attack < 1 || swim > 0.1 || seat !== Number(mounted)) return;

    if (ctx.time > chainUntil) chain = 0;
    pending ??= technique(forwardKey(), sideKey(), down('KeyN'), chain);
    if (pending === 'bash') {
      gear.shieldRaised = true;
      if (equip < 1) return;
    } else {
      gear.swordDrawn = true;
      if (draw < 1) return;
    }
    move = pending;
    pending = undefined;
    attack = 0;
    hit = false;
    chain = forwardKey() || sideKey() || move === 'bash' ? 0 : (chain + 1) % 3;
    chainUntil = ctx.time + moves[move].duration + 0.36;
    tone(moves[move].tone, moves[move].duration * 0.36, 0.038, 50);
  }
  // Island traversal loan for the expansion playtest. Keep ownership in the campaign.
  let exchangeTurn = 0;
  let travelTest = !!terrain.island;
  let hasHorse = !ctx.sim.year.household;
  // Park beyond the arrest escort and Helena’s two ways out of the kitchen.
  // Walk to the stirrup from the opening mark. Other mounts use normal reach.
  const hitch = { x: -252.25, z: 4.65 };
  const bend = new Vector3();
  function approachSaddle(out: Vector3, t: number) {
    return out.lerpVectors(takeoff, stirrup, t).addScaledVector(bend, Math.sin(t * PI));
  }
  const atKitchen = () => horse.position.x === hitch.x && horse.position.z === hitch.z;
  function withinReach() {
    return grid.canMount(pos, horse.position, atKitchen() ? 5.5 : 3);
  }
  function reachSaddle() {
    side =
      Math.sign(
        (pos.x - horse.position.x) * cos(horseHeading) -
          (pos.z - horse.position.z) * sin(horseHeading),
      ) || 1;
    stirrup.copy(horse.position);
    stirrup.x += cos(horseHeading) * side * 0.76;
    stirrup.z -= sin(horseHeading) * side * 0.76;
    // The wheel can obstruct the straight chord even when the actual arc is
    // clear. Check the walk Veyra will take, then the step into the saddle.
    if (
      horse.position.x === hitch.x &&
      horse.position.z === hitch.z &&
      pos.x < -255.25 &&
      pos.z < 2.95
    ) {
      if (!grid.canTransfer(stirrup, stirrup, horse.position)) return false;
      const start = new Vector3(),
        mid = new Vector3(),
        end = new Vector3();
      const clear = (offset: number) => {
        bend.set(pos.z - stirrup.z, 0, stirrup.x - pos.x).setLength(offset);
        start.copy(pos);
        for (let i = 1; i < 8; i += 2) {
          approachSaddle(mid, i / 8);
          approachSaddle(end, (i + 1) / 8);
          if (!grid.canTransfer(start, mid, end)) return false;
          start.copy(end);
        }
        return true;
      };
      if ([0.17, 0.35, 0.55, 0.8].some(clear)) return true;
      bend.set(0, 0, 0);
      return false;
    }
    return grid.canTransfer(pos, stirrup, horse.position);
  }
  function action(mountOnly = false) {
    const destination = !mountOnly && terrain.island && crossing(pos.x, pos.z);
    if (destination && seat === Number(mounted) && !alt && attack === 1) {
      const { x, z, yaw, name } = destination;
      pos.set(x, ground(x, z), z);
      facing = yaw + PI;
      if (hasHorse) {
        horse.position.copy(pos);
        if (!mounted) horse.position.addScaledVector(new Vector3(sin(yaw), 0, cos(yaw)), 2);
        horseHeading = facing;
      }
      route = [];
      calling = false;
      return notify('Arrived at ' + name);
    }
    if (!hasHorse)
      return notify(
        ctx.sim.year.household?.day
          ? 'Move to open ground to call your horse'
          : 'Finish a job from the pay office to earn a horse',
      );
    if (swim > 0.1 || attack < 1 || alt > 0 || vertical || seat !== Number(mounted)) return;
    if (!mounted && !withinReach()) {
      route = [];
      calling = true;
      tone(860, 0.36, 0.025, 1460);
      return;
    }
    if (mounted) {
      bend.set(0, 0, 0);
      const landing = [side, -side].find((i) => {
        const dx = cos(horseHeading) * i,
          dz = -sin(horseHeading) * i;
        takeoff.set(pos.x + dx * 1.38, 0, pos.z + dz * 1.38);
        stirrup.set(pos.x + dx * 0.76, 0, pos.z + dz * 0.76);
        return grid.canTransfer(pos, stirrup, takeoff);
      });
      if (!landing) {
        notify('Move to open ground to dismount');
        return;
      }
      side = landing;
      takeoff.y = ground(takeoff.x, takeoff.z);
    } else {
      takeoff.copy(pos);
      bend.set(0, 0, 0);
      if (!reachSaddle()) {
        notify('Move beside the horse to mount');
        return;
      }
    }
    stirrup.y = ground(stirrup.x, stirrup.z);
    mounted = !mounted;
    calling = false;
    speed = 0;
    tone(105, 0.14, 0.06, 42);
  }
  function press(code: string) {
    audio ??= gameAudio();
    keys.press(code);
    if (ctx.wagonPush) return;
    if (code === 'KeyN') gear.shieldRaised = true;
    if (code === 'KeyQ' && attack === 1 && !down('KeyN', 'KeyF')) {
      pending = undefined;
      if (down('ShiftLeft', 'ShiftRight')) gear.shieldRaised = !gear.shieldRaised;
      else gear.swordDrawn = !gear.swordDrawn;
    }
    if (code === 'KeyE') action();
    if (code === 'KeyF') strike();
    if (code === 'Space' && swim < 0.1 && seat === Number(mounted) && alt === 0 && vertical === 0)
      vertical = mounted ? 6.4 : 5.3;
  }
  // Resolve local exchanges without altering formation health or the strategy clock.
  let active = false,
    nextChallenge = 0,
    lastBlock = -Infinity,
    staggerUntil = 0;
  ctx.commander.melee = (soldier, enemy) => {
    if (
      !active ||
      !body.visible ||
      !ctx.sim.speed ||
      swim ||
      seat !== Number(mounted) ||
      Math.abs(pos.y - soldier.y) > 1
    )
      return;
    const d = groundDistance(pos, soldier);
    const direction = Math.atan2(soldier.x - pos.x, soldier.z - pos.z);
    if (grid.nearest(pos.x, pos.z, d, alt, direction, 0.94)) return;
    const t = ctx.time,
      front = cos(direction - facing),
      stroke = moves[move];
    const reach = mounted ? 2.1 : 1.68;
    if (
      enemy &&
      attack >= 0.44 &&
      attack < 0.68 &&
      !hit &&
      front > stroke.cone &&
      d < stroke.reach + (mounted ? 0.4 : 0)
    ) {
      hit = true;
      soldier.resolved = true;
      soldier.recoilAt = t;
      sound('ring');
      notify(move === 'bash' ? 'Shield bash' : 'Strike landed');
    }
    if (enemy && d < reach && t - soldier.recoilAt > 0.65) {
      if (t >= nextChallenge && t - soldier.challenge > 1.6) {
        soldier.challenge = t;
        soldier.resolved = false;
        nextChallenge = t + 0.78;
      }
      const age = t - soldier.challenge;
      if (!soldier.resolved && age >= 0.34 && age < 0.56) {
        soldier.resolved = true;
        if (guard > 0.52 && front > 0.35) {
          lastBlock = t;
          soldier.recoilAt = t;
          sound('ring');
          notify('Blocked');
        } else {
          staggerUntil = t + 0.28;
          speed = 0;
          tone(125, 0.21, 0.08, 32);
          notify('Hit · Face the attacker and hold G');
          grid.move(
            pos,
            direction + PI,
            0.34,
            mounted ? 0.65 : 0.32,
            alt,
            mounted || !hasHorse ? undefined : horse.position,
          );
        }
      }
    }
    const recoil =
      MathUtils.smoothstep(t - soldier.recoilAt, 0, 0.12) *
      (1 - MathUtils.smoothstep(t - soldier.recoilAt, 0.16, 0.62));
    const push = Math.max(0, (mounted ? 1.25 : 0.82) - d) + recoil * 0.74;
    if (push > 0) {
      grid.move(soldier, direction, push, 0.23, 0);
      soldier.y = ground(soldier.x, soldier.z);
    }
  };
  let lift: { until: number; finish: (ok: boolean) => void; raising?: boolean } | undefined;
  function cancelLift() {
    const task = lift;
    lift = undefined;
    if (task?.raising) {
      if (ctx.handling?.action === 'right-cart') {
        const held = Math.min(liftDuration, ctx.time - ctx.handling.start);
        ctx.handling = { action: 'lower-cart', start: ctx.time + held / 2.5 };
      }
      task.finish(false);
    }
  }
  let pushBlocked = 0;
  const handle = new Vector3();
  const approachPoint = new Vector3();
  function update(elapsed: number, t: number, yaw: number, close = true, mountedLimit?: number) {
    active = elapsed > 0;
    if (!active) return hint;
    if (!hasHorse && (ctx.sim.year.household?.day || ctx.sim.year.household?.done?.length)) {
      // Keep the kitchen lane clear. Older saves outside Ardea need a reachable mare too.
      const kitchen = !!ctx.sim.year.household.day && groundDistance(pos, start) < 0.01;
      // A passerby between the player and the hitch can delay mounting, but
      // must never cause the mare to spawn in the middle of the sprint lane.
      for (let i = 0; i < (kitchen ? 1 : 12); i++) {
        const angle = facing + PI / 2 + (i * PI) / 6;
        const x = kitchen ? hitch.x : pos.x + sin(angle) * 2.3,
          z = kitchen ? hitch.z : pos.z + cos(angle) * 2.3;
        if (!grid.free(x, z, 0.9, 0) || ground(x, z) < water(x, z)) continue;
        horse.position.set(x, ground(x, z), z);
        if (!withinReach()) continue;
        horseHeading = kitchen ? PI * 0.68 : angle - PI / 2;
        if (!kitchen && !reachSaddle()) continue;
        horse.visible = hasHorse = true;
        break;
      }
    }
    boots.reset();
    shoes.reset();
    const dt = Math.min(0.08, elapsed);
    const push = ctx.wagonPush;
    // The kitchen turn owns displacement, including guard recoil. Never feed
    // its steering input back into the normal walking controller.
    const cartSpeed = ctx.handling?.cartSpeed;
    const streetSpeed = cartSpeed ?? ctx.handling?.walkSpeed;
    if (push) {
      cancelLift();
      calling = false;
      speed = 0;
      pending = undefined;
      attack = 1;
    } else pushBlocked = 0;
    const forward = push || streetSpeed !== undefined ? 0 : forwardKey(),
      turn = push || streetSpeed !== undefined ? 0 : sideKey();
    if (swim > 0.1 || t < staggerUntil || seat !== Number(mounted)) pending = undefined;
    const handlingTime = ctx.handling ? t - ctx.handling.start : 2;
    if (
      ctx.handling?.workshop &&
      (handlingTime >= 0.98 ||
        push ||
        mounted ||
        seat ||
        forward ||
        turn ||
        pending ||
        down('KeyN', 'KeyF') ||
        attack < 1 ||
        alt ||
        vertical ||
        swim > 0.1 ||
        t < staggerUntil)
    ) {
      ctx.handling = undefined;
    }
    const exchange = ctx.handling?.workshop;
    draw = clamp(
      draw +
        ((!push && !lift?.raising && !exchange && gear.swordDrawn && swim <= 0.1 ? 1 : -1) * dt) /
          0.32,
      0,
      1,
    );
    equip = clamp(
      equip +
        ((!push && !lift?.raising && !exchange && gear.shieldRaised && swim <= 0.1 ? 1 : -1) * dt) /
          0.38,
      0,
      1,
    );
    if (!push && (pending || down('KeyF'))) strike();
    const stroke = moves[move],
      last = attack;
    attack = Math.min(1, attack + dt / stroke.duration);
    const blocking = down('KeyN') && equip > 0.8 && swim < 0.1;
    guard = damp(guard, blocking && (attack === 1 || move === 'bash') ? 1 : 0, 20, dt);
    const fast = !exhausted && down('ShiftLeft', 'ShiftRight');
    const travelling = t >= staggerUntil && seat === Number(mounted) && !!(forward || turn);
    // Follow mode steers from the rider. The map and combat keep screen-relative movement.
    const steering = close && !down('KeyN', 'KeyF') && !pending && attack === 1;
    const backing = steering && forward < 0;
    const chord = travelling ? forward * 3 + turn : 0;
    if (steering && travelling) {
      if (!input || !wasSteering) wanted = facing;
      wanted += turn * dt * (mounted ? 1.65 : 2.15);
    } else if (chord && (chord !== input || wasSteering))
      wanted = PI / 2 - yaw + Math.atan2(turn, forward);
    wasSteering = steering;
    input = chord;
    if (seat === Number(mounted)) keys.advance(dt);
    const course =
      mounted && !backing && travelling && !alt && attack === 1 && !down('KeyF')
        ? grid.steer(pos, wanted)
        : wanted;
    const delta =
      travelling && (mounted || (!down('KeyN') && !pending && attack === 1))
        ? Math.atan2(sin(course - facing), cos(course - facing))
        : 0;
    const nextFacing = facing + delta * (1 - Math.exp(-dt * (mounted ? 9 : 25)));
    if (!mounted || grid.canTurn(pos, facing, nextFacing, alt)) facing = nextFacing;
    else wanted = facing;
    if (travelling) travelAngle = steering || mounted ? facing : wanted;
    const radius = mounted ? 0.65 : 0.32;
    const limit = backing
      ? mounted
        ? -1.85
        : -1.22
      : mounted
        ? (mountedLimit ?? (fast ? (terrain.island ? gallop(pos.x, pos.z) : 14) : 6.4)) *
          Math.max(0, cos(delta))
        : fast
          ? 5.6
          : 2.15;
    const uphill = travelAngle + (backing ? PI : 0);
    const grade = ground(pos.x + sin(uphill), pos.z + cos(uphill)) - ground(pos.x, pos.z);
    const resistance =
      1 +
      Math.max(0, grade) * 0.85 +
      MathUtils.smoothstep(water(pos.x, pos.z) - ground(pos.x, pos.z), 0, 1.5) * (mounted ? 3 : 1);
    // Brake through zero. Releasing S must not flip the clip during the last backward step.
    // A rider can line up with the narrow service gate before advancing.
    const pivot = ctx.payrollTime !== undefined && steering && !forward;
    const goal =
      travelling && !pivot && !(mounted && mountedLimit === 0)
        ? (limit * (1 - 0.65 * guard) * (attack < 1 && !mounted ? 0.24 : 1)) / resistance
        : 0;
    speed = damp(speed, goal, mounted ? (speed * goal < 0 ? 11 : 6) : 24, dt);
    if (!goal && Math.abs(speed) < 0.01) speed = 0;
    const reverse = speed < 0;
    const direction = travelAngle + (reverse ? PI : 0);
    if (
      mounted &&
      fast &&
      travelling &&
      !backing &&
      speed > 8 &&
      !alt &&
      !vertical &&
      !swim &&
      Math.abs(delta) < 0.35
    ) {
      const ahead = speed * 0.32;
      const rail = grid.nearest(pos.x + sin(facing) * ahead, pos.z + cos(facing) * ahead, 0.65);
      if (rail?.kind === 'fence' && rail.height <= 1) vertical = 6.4;
    }
    const brake = terrain.island ? 1 : borderPace(pos.x, pos.z, direction, radius);
    const amount = dt * Math.abs(speed) * brake;
    if (!mounted && attack < 1 && !swim && !alt) {
      const push =
        stroke.travel *
        (MathUtils.smoothstep(attack, 0.2, 0.55) - MathUtils.smoothstep(last, 0.2, 0.55));
      grid.move(
        pos,
        facing + (push < 0 ? PI : 0),
        Math.abs(push),
        radius,
        0,
        hasHorse ? horse.position : undefined,
      );
    }
    let step = 0;
    if (push) {
      const mare = hasHorse ? horse.position : undefined;
      handle.set(push.x, pos.y, push.z);
      const gap = groundDistance(pos, handle);
      const aligned = gap < 0.08;
      if (!aligned && !grid.canTransfer(pos, handle, handle, mare)) {
        // Round the rear wheels or the driver rather than cutting through them.
        for (const [x, z] of [
          [-0.15, 1.45],
          [-0.15, -1.05],
          [-1, -1],
          [-1, -2],
          [-1, 1],
        ]) {
          approachPoint.set(push.x + x, pos.y, push.z + z);
          if (grid.canTransfer(pos, approachPoint, handle, mare)) {
            handle.copy(approachPoint);
            break;
          }
        }
      }
      const direction = Math.atan2(handle.x - pos.x, handle.z - pos.z);
      const aim = aligned ? PI / 2 : direction;
      const rotate = Math.atan2(sin(aim - facing), cos(aim - facing));
      facing += rotate * (1 - Math.exp(-dt * 14));
      push.ready = aligned && Math.abs(rotate) < 0.08 && !alt && !vertical;
      if (!aligned || gap > 0.001) {
        step = grid.move(
          pos,
          direction,
          Math.min(dt * 2.25, groundDistance(pos, handle)),
          0.32,
          0,
          mare,
        );
      } else if (push.ready && forwardKey() > 0) {
        const probe = approachPoint.copy(pos);
        const amount = dt * 1.05;
        if (grid.move(probe, PI / 2, amount, 0.32, 0, mare, false) >= amount - 1e-5) {
          push.advance(dt);
          // Holding the push key through the last step should leave Veyra at the handles.
          if (!ctx.wagonPush) {
            keys.release('ArrowUp');
            keys.release('KeyW');
            keys.advance(0.15);
          }
          step = Math.hypot(push.x - pos.x, push.z - pos.z);
          pos.set(push.x, pos.y, push.z);
        }
      }
      pushBlocked =
        !step && (gap > 0.001 || (push.ready && forwardKey() > 0)) ? pushBlocked + dt : 0;
      if (pushBlocked > 2.4 || mounted || seat) {
        push.release();
        notify('Make room behind the wagon and try again');
      }
    }
    if (ctx.handling?.action === 'lower-cart' && t >= ctx.handling.start) ctx.handling = undefined;
    if (lift) {
      const dx = (lift.raising ? liftingStance.x : cartHandle.x) - pos.x,
        dz = (lift.raising ? liftingStance.z : cartHandle.z + 0.24) - pos.z;
      const gap = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      const aligned = gap <= (lift.raising ? 0.015 : 0.87);
      const aim = lift.raising && aligned ? PI : angle;
      const turnToHandle = Math.atan2(sin(aim - facing), cos(aim - facing));
      if (
        travelling ||
        pending ||
        attack < 1 ||
        mounted ||
        alt ||
        (lift.raising && !down('KeyR'))
      ) {
        cancelLift();
      } else if (lift.raising && ctx.handling?.action === 'right-cart') {
        // Only pay once both wheels have settled. Walking away cancels the attempt.
        if (t - ctx.handling.start >= liftDuration) {
          ctx.handling = undefined;
          const task = lift;
          lift = undefined;
          task.finish(true);
        }
      } else if (t > lift.until) {
        const task = lift;
        lift = undefined;
        task.finish(false);
      } else {
        facing += turnToHandle * (1 - Math.exp(-dt * 14));
        if (!aligned)
          step = grid.move(
            pos,
            angle,
            Math.min(dt * 2.5, lift.raising ? gap : gap - 0.86),
            radius,
            0,
            hasHorse ? horse.position : undefined,
          );
        else if (Math.abs(turnToHandle) < 0.08 && lift.raising) {
          const retained =
            ctx.handling?.action === 'lower-cart'
              ? liftTime('lower-cart', t - ctx.handling.start)
              : 0;
          ctx.handling = { action: 'right-cart', start: t - retained };
        } else if (Math.abs(turnToHandle) < 0.08) {
          const task = lift;
          lift = undefined;
          task.finish(true);
        }
      }
    }
    const distance =
      step +
      grid.move(
        pos,
        direction,
        amount,
        radius,
        alt,
        mounted || !hasHorse ? undefined : horse.position,
      );
    if (!brake || distance < amount * 0.1) speed = 0;
    if (!travelTest && dt > 0) {
      const sprint = fast && distance > dt * (mounted ? 6.5 : 2.2);
      stamina = MathUtils.clamp(
        stamina + dt * (sprint ? -resistance / (mounted ? 12 : 7) : travelling ? 0.09 : 0.18),
        0,
        1,
      );
      if (!stamina) exhausted = true;
      if (stamina >= 0.55) exhausted = false;
    }
    if (vertical || alt) {
      vertical -= 16 * dt;
      alt += vertical * dt;
      // A short jump can land on a log. Let the player walk off either side.
      const surface = grid.nearest(pos.x, pos.z, radius)?.height ?? 0;
      if (alt <= surface && vertical < 0) {
        if (vertical < -1) tone(99, 0.14, 0.08, 30);
        alt = surface;
        vertical = 0;
      }
    }
    const air = vertical ? Math.min(1, alt * 2) : 0;
    const floor = ground(pos.x, pos.z),
      level = water(pos.x, pos.z),
      wet = level - floor;
    swim = MathUtils.smoothstep(wet - alt, mounted ? 1.32 : 1.04, mounted ? 1.75 : 1.47);
    pos.y = Math.max(floor + alt, level - (mounted ? 1.36 : 1.12));
    if (swim > 0.1) {
      attack = 1;
      if (distance > 0 && t >= stepTime) {
        sound('splash');
        woods.fx.burst(pos.x, level + 0.07, pos.z, 'water', 14);
        stepTime = t + 0.36;
      }
    }
    const transferring = seat !== Number(mounted);
    // Only the first 35% of the clip carries Veyra to the stirrup. Scale that
    // approach by distance so a mount from the edge of reach stays at a jog.
    const duration = mounted
      ? seat < 0.35
        ? Math.max(0.96, Math.hypot(groundDistance(takeoff, stirrup), PI * bend.length()) * 1.1)
        : 0.96
      : 0.78;
    seat = clamp(seat + ((mounted ? 1 : -1) * dt) / duration, 0, 1);
    const mount = transfer(seat);
    const ease = mount.rise;

    const previousHeading = horseHeading;
    let pace = 0,
      approach = 0;
    if (transferring) {
      point.copy(pos);
      approachSaddle(pos, mount.step).lerp(horse.position, mount.cross);
      approach = Math.min(1, groundDistance(point, pos) / dt / 5.6) * (1 - mount.rise);
      const towards = Math.atan2(pos.x - point.x, pos.z - point.z);
      const pivot = Math.atan2(sin(towards - horseHeading), cos(towards - horseHeading));
      // Approach the stirrup head-on, but step off sideways. Carrying that
      // lateral step into steering swings the camera through the next roof.
      if (mounted) {
        const angle = horseHeading + pivot * Math.min(1, approach * 2) - facing;
        facing += Math.atan2(sin(angle), cos(angle)) * (1 - Math.exp(-dt * 13));
      } else facing = horseHeading;
    } else if (mounted) {
      horse.position.copy(pos);
      horseHeading = facing;
      pace = distance / dt;
    } else if (calling) {
      const gap = groundDistance(pos, horse.position);
      if (gap < 1.85 && grid.canMount(pos, horse.position)) calling = false;
      else {
        const corner = terrain.island && yardRecall(horse.position, pos);
        const target = corner ? recall.set(corner.x, 0, corner.z) : pos;
        if (route.length && groundDistance(route[route.length - 1], horse.position) < 0.25)
          route.pop();
        // Leave room to turn before a pedestrian pins the tail against a wall.
        if (!route.length && gap > 3) {
          const ahead = Math.atan2(target.x - horse.position.x, target.z - horse.position.z);
          const reach = Math.min(2.5, gap - 1.7);
          if (grid.moveMare(point.copy(horse.position), ahead, reach) < reach - 1e-4)
            route = grid.detour(horse.position, target, horseHeading);
        }
        const next = route[route.length - 1] ?? target;
        const bearing = Math.atan2(next.x - horse.position.x, next.z - horse.position.z);
        const turn = Math.atan2(sin(bearing - horseHeading), cos(bearing - horseHeading));
        const nextHeading = horseHeading + turn * (1 - Math.exp(-dt * 10));
        // The summoned mare needs the same nose and tail clearance as a rider.
        if (!grid.canTurn(horse.position, horseHeading, nextHeading, 0)) calling = false;
        else {
          horseHeading = nextHeading;
          const step =
            Math.min(route.length ? 4 : 10, 1.6 + Math.max(0, gap - 1.85) * 2.6) *
            Math.max(0, cos(turn)) *
            dt;
          pace = grid.moveMare(horse.position, horseHeading, step) / dt;
          if (step > 0.001 && !pace && Math.abs(turn) < 0.2) {
            route = grid.detour(horse.position, target, horseHeading);
            if (!route.length) calling = false;
          }
        }
        if (!calling) notify('No route · Call from open ground');
      }
    }
    const h = horse.position;
    const horseFloor = ground(h.x, h.z),
      waterline = water(h.x, h.z);
    // The horse stays planted through the transfer. Reapply the step height
    // from the ground each frame, never add it to the previous raised hoof.
    if (!mounted || transferring) h.y = Math.max(horseFloor, waterline - 1.36);
    rise = damp(rise, mounted && alt ? 0 : grid.step(h.x, h.z, 1), 16, dt);
    h.y += rise;
    if (mounted && !transferring) pos.y = h.y;

    const strideSpeed = mounted ? distance / dt : pace;
    const yawRate = dt ? (horseHeading - previousHeading) / dt : 0;
    const bounce = stride(dt, strideSpeed, mounted ? air : 0, mounted && reverse, yawRate);
    horse.rotation.y = horseHeading;
    const off = sin(horseHeading) * 0.72,
      across = cos(horseHeading) * 0.72;

    horse.rotation.x = damp(
      horse.rotation.x,
      clamp(
        Math.atan2(ground(h.x - off, h.z - across) - ground(h.x + off, h.z + across), 1.44),
        -0.33,
        0.33,
      ),
      14,
      dt,
    );
    body.position.copy(pos);
    body.position.y += mount.lift + ease * bounce + swim * (1 - ease) * 0.55;
    body.position.x -= sin(facing) * swim * (1 - ease) * 0.9;
    body.position.z -= cos(facing) * swim * (1 - ease) * 0.9;
    body.position.x -= sin(horseHeading) * 0.105 * mount.cross;
    body.position.z -= cos(horseHeading) * 0.105 * mount.cross;
    body.rotation.x =
      -0.24 * MathUtils.smoothstep(staggerUntil - t, 0, 0.28) +
      horse.rotation.x * mount.cross +
      swim * (1 - ease) * 1.06;
    const lean = clamp(delta, -1, 1) * Math.min(Math.abs(speed) / 10, 1);
    horse.rotation.z = damp(horse.rotation.z, mounted ? -0.14 * lean : 0, 9, dt);
    body.rotation.z = damp(body.rotation.z, -0.23 * lean + side * 0.35 * mount.reach, 11, dt);
    const seller =
      exchange &&
      terrain.island?.workshops.find(
        (shop) => shop.id === exchange.id && shop.x === exchange.x && shop.z === exchange.z,
      )?.grip;
    // Turn the visible body only so the follow camera and movement heading remain steady.
    const focus = seller ?? exchange;
    const deltaYaw = focus ? Math.atan2(focus.x - pos.x, focus.z - pos.z) - facing : 0;
    const desired = focus && handlingTime < 0.68 ? Math.atan2(sin(deltaYaw), cos(deltaYaw)) : 0;
    const exchangeStep = desired - exchangeTurn;
    exchangeTurn += clamp(
      focus && handlingTime < 0.68
        ? Math.atan2(sin(exchangeStep), cos(exchangeStep))
        : exchangeStep,
      -dt * 11,
      dt * 11,
    );
    body.rotation.y = facing + exchangeTurn;
    const correction = ctx.handling?.cartOffset;
    if (correction) {
      body.position.x += correction.x;
      body.position.z += correction.z;
      body.rotation.y += correction.yaw;
    }

    pose(
      dt,
      streetSpeed === undefined
        ? approach || Math.min(1, distance / dt / (mounted ? 12 : 5.6))
        : Math.abs(streetSpeed) / 5.6,
      ease,
      air,
      attack,
      guard,
      t,
      mount,
      side,
      move,
      swim * (1 - ease),
      gear,
      gear.outfit < 0 ? standing(ctx.sim.year) : Math.min(gear.outfit, standing(ctx.sim.year)),
      MathUtils.smoothstep(draw, 0, 1),
      MathUtils.smoothstep(equip, 0, 1),
      streetSpeed === undefined ? reverse : streetSpeed < 0,
      Math.sin(PI * clamp((t - lastBlock) / 0.24, 0, 1)),
      push?.ready
        ? forwardKey() > 0 && !step
          ? 'wagon-strain'
          : 'wagon-push'
        : ctx.handling?.action,
      ctx.handling ? t - ctx.handling.start : 2,
      !!ctx.sim.year.household?.cargo?.stage,
      hasCatch(ctx.sim.year),
      exchange,
      seller,
      ctx.handling?.receiver,
      cartSpeed === undefined
        ? undefined
        : ground(pos.x + sin(facing) * rearOffset, pos.z + cos(facing) * rearOffset) - pos.y,
      ctx.handling?.castSource,
      ctx.handling?.cartOpposed,
    );
    const hoofLevel = 0.055 + 0.12 * MathUtils.smoothstep(strideSpeed, 8, 13);
    body.position.y +=
      ease *
      shoes.plant(
        dt,
        rise < 0.01 && waterline - horseFloor < 1 && (!mounted || (!alt && !vertical)),
        hoofLevel,
      );
    // Pushing already plants the feet by wheel travel. Keep terrain correction
    // without pinning an airborne boot to its previous footprint.
    boots.plant(
      dt,
      !swim && !alt && !vertical && seat === 0,
      // On the unloaded kitchen return the toe dips to 8 cm mid-swing.
      // Wait for heel strike before holding that foot in world space.
      push?.ready || cartSpeed !== undefined || (streetSpeed ?? 0) < 0
        ? 0
        : ctx.handling?.action === 'return-walk'
          ? 0.04
          : 0.085,
    );
    shadows.begin();
    if (ease < 1 && swim < 0.1) {
      shade(body.position, facing, 1.35, 1.55, (1 - ease) * (0.71 - 0.36 * air));
      contacts(feet, facing, !alt && (distance > 0 || approach > 0 || !!streetSpeed), 0.085);
    }
    if (hasHorse && waterline - horseFloor < 1) {
      shade(h, horseHeading, 1.92, 3.48, mounted ? 0.78 - 0.38 * air : 0.78);
      // Gallop toe bones sit higher above the sole than in the walk clip.
      contacts(hooves, horseHeading, mounted ? !alt && distance > 0 : pace > 0, hoofLevel);
    }
    shadows.finish();
    if (!hit && attack >= 0.44 && attack < 0.68 && alt < 0.5) {
      const contact = grid.nearest(
        pos.x,
        pos.z,
        stroke.reach + (mounted ? 0.4 : 0),
        0,
        facing,
        stroke.cone,
      );
      if (contact) {
        hit = true;
        if (move === 'bash') sound('ring');
        else notify(woods.strike(contact, pos));
      }
    }
    ctx.commander.heading = transferring && seat > 0 ? horseHeading : facing;
    ctx.commander.mounted = mounted;
    ctx.commander.saddleRise = ease;
    ctx.commander.speed = distance / dt;
    ctx.commander.reversing = reverse && distance > 0;
    if (t >= tick) {
      tick = t + 0.1;

      const edge = terrain.island
        ? terrain.island.sample(pos.x, pos.z) < -20
        : Math.abs(pos.x) > width - 3 || Math.abs(pos.z) > depth - 3;
      const contact = grid.nearest(pos.x, pos.z, mounted ? 2.12 : 1.72, 0, facing);
      hint =
        t < until
          ? message
          : contact
            ? {
                person: 'Fish seller · Stop to trade',
                trunk: '',
                pine: 'Hold F to fell this pine',
                log: 'F to split the log',
                crate: hasHorse ? 'Strike twice to break the crate' : '',
                stone: travelling && distance < amount * 0.35 ? 'Stone blocks your path' : '',
                fence:
                  contact.height > 1
                    ? ''
                    : mounted
                      ? 'Space  Jump fence'
                      : 'Mount to jump the fence',
                stump: 'Jump over the stump',
              }[contact.kind]
            : '';
      if (wet > 0.12) hint = swim > 0.1 ? 'Swimming · Steer to shore' : 'Wading';
      if (edge)
        hint = terrain.island ? 'Open sea · Turn toward shore' : 'Boundary mist · Turn back';
      const destination = terrain.island && crossing(pos.x, pos.z);
      if (destination && t >= until) hint = 'E  Ferry to ' + destination.name + ' · Free';
      if (terrain.island?.local && Math.max(Math.abs(pos.x), Math.abs(pos.z)) > 540)
        hint = 'Loading the road ahead…';
      ctx.commander.horseHint =
        !hasHorse || calling || transferring || destination || swim > 0.1 || alt || vertical
          ? undefined
          : mounted
            ? 'Dismount'
            : withinReach()
              ? 'Ride'
              : 'Call horse';
      if (!hint)
        hint = ctx.commander.horseHint
          ? 'E  ' + ctx.commander.horseHint
          : calling
            ? 'Horse approaching…'
            : 'Shift  Run';
    }
    return hint;
  }
  contactLayer.visible = body.visible = horse.visible = false;
  const stages = loadingPass(ctx.scene);
  return {
    prepareStages: stages.queue,
    // Include the mare and unlockable clothing in the loading screen shadow passes.
    warmEquipment() {
      const hidden = [horse, body, ...body.children].filter((part) => !part.visible);
      for (const part of hidden) part.visible = true;
      try {
        stages.draw(() => ctx.renderer.render(ctx.scene, ctx.camera));
      } finally {
        for (const part of hidden) part.visible = false;
      }
    },
    press,
    toggleMount: () => action(true),
    atKitchen: () => hasHorse && atKitchen(),
    notice: () => (ctx.time < until ? message : undefined),
    gear,
    keys,
    stepOnFoot(angle: number, amount: number) {
      if (mounted || seat || alt || pending || attack < 1) return 0;
      return grid.move(pos, angle, amount, 0.32, 0, hasHorse ? horse.position : undefined);
    },
    approachCart(finish: (ok: boolean) => void, raising = false) {
      lift = { until: ctx.time + 2.4, finish, raising };
    },
    stop() {
      cancelLift();
      keys.clear();
      pending = undefined;
    },
    update,
    stamina: () => stamina,
    resting: () =>
      !lift &&
      !input &&
      !pending &&
      !alt &&
      !vertical &&
      swim < 0.1 &&
      !calling &&
      attack === 1 &&
      !down('KeyN', 'KeyF') &&
      seat === Number(mounted) &&
      Math.abs(speed) < 0.35 &&
      ctx.time >= staggerUntil,
    face(angle: number) {
      ctx.commander.heading = facing = angle;
      if (mounted) wanted = angle;
    },
    show(active: boolean, practice = false, cinematic = false) {
      if (ctx.sim.year.household?.day && !practice) travelTest = false;
      if (active && (practice || !ctx.sim.year.household || travelTest)) hasHorse = true;
      const silhouette = body.getObjectByName('Obscured rider');
      // In the playable street the x-ray fills the pursuer's torso when Veyra blocks him.
      if (silhouette) silhouette.visible = !cinematic && (practice || !ctx.sim.year.household?.day);
      contactLayer.visible = body.visible = active;
      horse.visible = active && hasHorse;
    },
    render(dt: number) {
      woods.update(dt);
    },
    save: () => ({
      compression,
      porter: ctx.porter && { ...ctx.porter },
      gear: { ...gear },
      x: mounted ? horse.position.x : seat > 0 ? takeoff.x : pos.x,
      z: mounted ? horse.position.z : seat > 0 ? takeoff.z : pos.z,
      hx: horse.position.x,
      hz: horse.position.z,
      facing,
      horseHeading,
      loanMounted:
        travelTest && mounted && !!ctx.sim.year.household && !ctx.sim.year.household.done?.length,
      mounted:
        mounted &&
        (!travelTest || !ctx.sim.year.household || !!ctx.sim.year.household.done?.length),
      hasHorse:
        travelTest && ctx.sim.year.household ? !!ctx.sim.year.household.done?.length : hasHorse,
      woods: woods.state,
    }),
    restore(data: Journey) {
      if (terrain.island && data.compression === undefined) {
        const [x, z] = migratePoint(data.x, data.z);
        const [hx, hz] = migratePoint(data.hx, data.hz);
        data = { ...data, x, z, hx, hz };
      }
      if (
        ![data.x, data.z, data.hx, data.hz, data.facing, data.horseHeading].every(
          Number.isFinite,
        ) ||
        (terrain.island
          ? !terrain.island.allow(data.x, data.z) || !terrain.island.allow(data.hx, data.hz)
          : Math.max(Math.abs(data.x), Math.abs(data.hx)) > width ||
            Math.max(Math.abs(data.z), Math.abs(data.hz)) > depth)
      )
        return;
      const worker = data.porter;
      ctx.porter =
        worker &&
        Number.isInteger(worker.stop) &&
        worker.stop >= 1 &&
        worker.stop <= 3 &&
        worker.x >= -260 &&
        worker.x <= -220 &&
        Math.abs(worker.z) <= 12 &&
        ctx.terrain.solids?.free(worker.x, worker.z, 0.36, 0)
          ? { ...worker }
          : undefined;
      Object.assign(gear, restoreGear(data.gear));
      draw = Number(gear.swordDrawn);
      equip = Number(gear.shieldRaised);
      pending = undefined;
      if (data.woods) woods.restore(data.woods);
      pos.set(
        terrain.island ? data.x : clamp(data.x, -width + 0.7, width - 0.7),
        ground(data.x, data.z),
        terrain.island ? data.z : clamp(data.z, -depth + 0.7, depth - 0.7),
      );
      horse.position.set(
        terrain.island ? data.hx : clamp(data.hx, -width + 0.7, width - 0.7),
        ground(data.hx, data.hz),
        terrain.island ? data.hz : clamp(data.hz, -depth + 0.7, depth - 0.7),
      );
      if (terrain.island) {
        recoverPosition(terrain.island, pos, terrain.heightAt);
        recoverPosition(terrain.island, horse.position, terrain.heightAt);
      }
      mounted = data.mounted === true || (travelTest && data.loanMounted === true);
      // Old saves can be inside the new intake, outside the island lot registry.
      const door = ctx.scene.getObjectByName('PrisonIntake')?.position;
      if (door) {
        const clearIntake = (p: Vector3, radius: number) => {
          const cx = door.x + 1.5;
          const dx = Math.abs(p.x - cx), dz = Math.abs(p.z - door.z);
          if (Math.max(dx, dz) > 1.69 + radius) return;
          if (Math.max(dx, dz) > 1.5 && grid.free(p.x, p.z, radius, 0)) return;
          // Leave the camera room to see a rider facing away from the eaves.
          const gap = 3.15 + radius;
          const exits = [
            [cx + gap, door.z], [cx - gap, door.z],
            [cx, door.z + gap], [cx, door.z - gap],
          ];
          const distance = ([x, z]: number[]) => Math.hypot(p.x - x, p.z - z);
          for (const [x, z] of exits.sort((a, b) => distance(a) - distance(b))) {
            if (!grid.free(x, z, radius, 0) || ground(x, z) < water(x, z)) continue;
            if (!mounted && p === horse.position && Math.hypot(pos.x - x, pos.z - z) < 1.1) continue;
            p.set(x, ground(x, z), z);
            return true;
          }
        };
        const moved = clearIntake(pos, mounted ? 0.65 : 0.32);
        if (mounted && moved) horse.position.copy(pos);
        else clearIntake(horse.position, 0.65);
      }
      // Restoring a ride can also restart the robbery mid-stride.
      gait.phase = 0;
      speed = alt = vertical = 0;
      stamina = 1;
      exhausted = calling = false;
      route.length = 0;
      ctx.commander.heading = travelAngle = facing = data.facing;
      horseHeading = data.horseHeading;
      hasHorse = mounted || data.hasHorse !== false || (travelTest && !ctx.sim.year.household?.day);
      ctx.commander.mounted = mounted;
      seat = ctx.commander.saddleRise = Number(mounted);
    },
  };
}
export type Journey = {
  compression?: number;
  porter?: FrontierContext['porter'];
  gear?: Gear;
  x: number;
  z: number;
  hx: number;
  hz: number;
  facing: number;
  horseHeading: number;
  mounted: boolean;
  hasHorse?: boolean;
  loanMounted?: boolean;
  woods: Awaited<ReturnType<typeof forest>>['state'];
};
export type Hero = Awaited<ReturnType<typeof mount>>;
