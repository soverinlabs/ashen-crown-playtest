import { Vector3, type Group } from 'three/webgpu';
import {
  escortWalk,
  kitchenTurn,
  joinedLimit,
  turnLimit,
  lanes,
  rollTurn,
  streetAid,
  newStreet,
  advanceStreet,
  streetKey,
  streetLabel,
  type StreetEncounter,
  type KitchenTurn,
  type StreetAid,
  type TurnInput,
} from '../../sim/street-turn';
import type { FrontierContext } from '../types';
import { portraitCopies } from '../world/faces';
import { wagon } from '../world/handcart';
import { harborStage, stageHeight } from '../world/harbor-stage';
import { actor, contestWagon, introHeading } from '../world/seizure';
import { rearOffset } from './wagon';
import { streetStart } from './kitchenCopy';

export type StreetTurnSnapshot = {
  cart: KitchenTurn;
  aid: StreetAid;
  encounter?: StreetEncounter;
  elapsed: number;
  escortDistance: number;
};

export function contestedTurn(ctx: FrontierContext, group: Group, encounter = false) {
  const event = newStreet(encounter);
  const aid = streetAid();
  const cart = kitchenTurn();
  cart.speed = encounter ? 0.15 : 0;
  cart.gripped = !encounter;
  let aiming = !encounter;
  const { body, roll } = wagon(false, false, true);
  const guard = actor(
    0x653447,
    0x97512d,
    true,
    false,
    'escort',
    portraitCopies(ctx.scene)('guard'),
  );
  const resist = contestWagon(guard);
  const keys = new Set<string>();
  let dragged: string[] = [];
  const contacts = Array.from({ length: 8 }, () => new Vector3());
  body.name = 'KitchenHandcart';
  guard.root.name = 'TurnGuard';
  group.add(body, guard.root);
  body.visible = guard.root.visible = false;
  let berth: ReturnType<typeof harborStage> | undefined;
  const day = () => ctx.sim.year.household?.day;
  const start = new Vector3();
  let returning = false;
  let corner = 0;
  let heading = 0;
  let stride = 0;
  let backSpeed = 0;
  let escortDistance = 0;
  function stepTo(x: number, z: number, face: number, dt: number) {
    const p = ctx.commander.position;
    const gap = Math.hypot(x - p.x, z - p.z);
    const yaw = gap > 0.01 ? Math.atan2(x - p.x, z - p.z) : face;
    const arc = Math.atan2(Math.sin(yaw - heading), Math.cos(yaw - heading));
    heading += Math.sign(arc) * Math.min(Math.abs(arc), dt * 4.8);
    if (gap <= 0.01) return Math.abs(arc) <= 0.01;
    const speed = Math.min(1.9, Math.sqrt(gap * 8)) * Math.max(0, Math.cos(arc)) ** 2;
    stride = Math.min(stride + 4 * dt, speed);
    const step = Math.min(gap, dt * stride);
    backSpeed = dt ? step / dt : 0;
    p.x += step * Math.sin(yaw);
    p.z += step * Math.cos(yaw);
    return false;
  }
  function coverTurn(dt: number) {
    const hit = lanes(cart);
    const direction = hit.pay || hit.prison ? 1 : -1;
    escortDistance = Math.min(escortWalk, Math.max(0, escortDistance + direction * dt * 1.35));
  }
  let reaching = false;
  // Follow the open side of the wheel. The guard still has both hands on the front.
  let flanking = false;
  let alongside = false;
  let kitchen = false;
  let street = 0;
  let live = false,
    elapsed = 0,
    remainder = 0;
  let releaseAge = 0;
  const originX = -260.55,
    originZ = 1.85;
  const sample = kitchenTurn();
  const correction = { x: 0, z: 0, yaw: 0 };
  const shoulder = { x: 0, z: 0, yaw: 0 };
  let offset: typeof correction | undefined;
  let againstHandle = false;
  function draw(pose = cart, clock = elapsed) {
    body.visible = true;
    guard.root.visible = !event.duty || event.duty.stage === 'done';
    const x = originX + pose.travel,
      z = originZ - pose.across;
    body.position.set(x, ctx.terrain.heightAt(x, z) + 0.5, z);
    body.rotation.y = Math.PI / 2 + pose.yaw;
    roll(pose.rolled, pose.yaw);
    // Once he reaches for the flour, streetCrew owns both hands and his
    // stride. A second pose here would reset his gait on every saved frame.
    const taking = event.stock === 'taken' || event.follow === 'cross' ||
      (event.stock === 'exposed' && event.seize > 0.45);
    if (guard.root.visible && !day()?.street && (!encounter || !taking))
      resist(body, pose.guard - pose.travel, clock, ctx.terrain.heightAt, releaseAge, event.wedged);
  }
  function present(input: TurnInput) {
    // Evaluate the next fixed tick on a copy. Sample only the fraction already
    // elapsed so the wheels, hands and guard share the frame between ticks.
    Object.assign(sample, cart);
    rollTurn(sample, input, 1 / 60, encounter ? aid : undefined);
    const t = remainder * 60;
    sample.travel = cart.travel + (sample.travel - cart.travel) * t;
    sample.across = cart.across + (sample.across - cart.across) * t;
    sample.guard = cart.guard + (sample.guard - cart.guard) * t;
    sample.rolled = cart.rolled + (sample.rolled - cart.rolled) * t;
    sample.yaw = cart.yaw + (sample.yaw - cart.yaw) * t;
    draw(sample, elapsed + remainder);
    correction.x =
      sample.travel - cart.travel - rearOffset * (Math.cos(sample.yaw) - Math.cos(cart.yaw));
    correction.z =
      cart.across - sample.across + rearOffset * (Math.sin(sample.yaw) - Math.sin(cart.yaw));
    correction.yaw = sample.yaw - cart.yaw;
    shoulder.x = correction.x;
    offset = correction;
  }
  function key(code: string, down: boolean) {
    if (!live) return;
    if (encounter) {
      if (code === 'KeyE' && down && !keys.has(code)) streetKey(event, cart);
      if (down) keys.add(code);
      else keys.delete(code);
      return;
    }
    if (code === 'KeyE' && aid.phase !== 'cover' && down && !keys.has(code)) {
      reaching = !cart.gripped && !reaching;
      if (cart.gripped) {
        heading = Math.PI / 2 + cart.yaw;
        stride = 0;
        kitchen = !encounter && cart.across > 0.45 && cart.yaw >= 0;
        street = encounter
          ? -1.38
          : originZ - cart.across - 1.4 - 1.54 * Math.max(0, Math.sin(cart.yaw));
      }
      cart.gripped = false;
    }
    if (down) keys.add(code);
    else keys.delete(code);
  }
  function contactsAtTurn() {
    ctx.terrain.solids?.civilians.push(guard.root.position);
    ctx.terrain.solids?.wagon(body.position, contacts, ctx.commander.mounted, body.rotation.y);
  }
  function update(time: number, dt: number): number | undefined {
    // Match the flour cart at the quay to its kitchen position while both
    // are out of frame. This is the same wagon the player will grip.
    const preview = !live && !day()?.turn && time < streetStart;
    if (preview && time < 3.7) {
      berth ??= harborStage(ctx);
      berth.update(time);
      body.visible = true;
      body.position.set(-10.3, stageHeight(-10.3, -86) + 0.5, -86);
      body.rotation.y = -Math.PI / 2;
    } else {
      berth?.dispose();
      berth = undefined;
      if (preview) {
        body.visible = true;
        body.position.set(originX, ctx.terrain.heightAt(originX, originZ) + 0.5, originZ);
        body.rotation.y = Math.PI / 2;
      }
    }
    if (day()?.turn && releaseAge < 9 && dt > 0) {
      elapsed += dt;
      releaseAge += dt;
      if (!returning) coverTurn(dt);
      draw();
    }
    return advance(time, dt);
  }
  function advance(time: number, dt: number): number | undefined {
    backSpeed = 0;
    if (returning) {
      const p = ctx.commander.position;
      // Stay behind the axle until clear of the wheel on the open side.
      const x = kitchen
        ? corner === 0
          ? p.x
          : corner === 1
            ? -259.3
            : corner === 2
              ? -258.36
              : corner === 3
                ? -256.5
                : start.x
        : corner < 2
          ? body.position.x - 1.45
          : corner < 4
            ? -256.1
            : start.x;
      const z = kitchen
        ? corner < 2
          ? 3.33
          : corner < 4
            ? 2.62
            : start.z
        : corner === 0
          ? p.z
          : corner < 3
            ? street
            : corner === 3
              ? 1.6
              : start.z;
      const gap = Math.hypot(x - p.x, z - p.z);
      if (gap <= 0.01 && corner < 4) {
        corner++;
        return advance(time, dt);
      }
      coverTurn(dt);
      if (!stepTo(x, z, introHeading(0), dt)) return heading;
      p.x = start.x;
      p.z = start.z;
      returning = false;
    }
    if (day()?.turn || time < streetStart) return;
    if (!live) start.copy(ctx.commander.position);
    if (document.querySelector('dialog[open]')) {
      keys.clear();
      return;
    }
    live = true;
    const pressedKey = (key: string) => keys.has(key) || dragged.includes(key);
    const input: TurnInput = {
      grip: cart.gripped,
      steer: Number(pressedKey('KeyA')) - Number(pressedKey('KeyD')),
      push: pressedKey('KeyW'),
      brace: pressedKey('KeyS'),
    };
    // Give the player time to read the two lanes. The guard still closes in.
    if (input.push || input.steer || input.brace || !input.grip) aiming = false;
    input.aiming = aiming;
    remainder += dt;
    if (encounter) {
      while (remainder >= 1 / 60) {
        // D carries the crate back. Steering the cart needs a fresh press.
        if (event.duty?.stage === 'return' && keys.delete('KeyD'))
          input.steer = Number(keys.has('KeyA'));
        advanceStreet(event, cart, aid, { ...input, grip: cart.gripped }, keys.has('KeyE'), 1 / 60);
        coverTurn(1 / 60);
        elapsed += 1 / 60;
        remainder -= 1 / 60;
      }
      draw();
      ctx.commander.position.x = event.player.x;
      ctx.commander.position.z = event.player.z;
      return event.yaw;
    }
    while (remainder >= 1 / 60) {
      rollTurn(cart, input, 1 / 60);
      coverTurn(1 / 60);
      elapsed += 1 / 60;
      remainder -= 1 / 60;
    }
    againstHandle = false;
    offset = undefined;
    const p = ctx.commander.position;
    const pressed = cart.guard - cart.travel < 1.2;
    const jam = lanes(cart);
    const wedged = pressed && input.grip && (jam.pay || jam.prison) && input.brace && !cart.speed;
    const cleared = pressed && cart.travel < 0.02 && !(input.grip && input.push);
    if (wedged || cleared) {
      draw();
      reaching = false;
      const cm = (v: number) => Math.round(v * 100);
      ctx.sim.order({
        type: 'household',
        action: `day-turn-${cm(cart.travel)}:${cm(cart.across)}:${cm(cart.yaw)}`,
      });
      live = false;
      keys.clear();
      returning = true;
      if (!flanking) {
        heading = body.rotation.y;
        kitchen = !encounter && cart.across > 0.45 && cart.yaw >= 0;
        street = encounter
          ? -1.38
          : originZ - cart.across - 1.4 - 1.54 * Math.max(0, Math.sin(cart.yaw));
      } else if (alongside) {
        corner = kitchen ? (p.x < -259.3 ? 1 : 2) : 2;
      }
      return heading;
    }
    if (remainder > 0) present(input);
    else draw();
    const axleX = originX + cart.travel,
      axleZ = originZ - cart.across,
      facing = Math.PI / 2 + cart.yaw;
    const hx = axleX - rearOffset * Math.cos(cart.yaw),
      hz = axleZ + rearOffset * Math.sin(cart.yaw);
    if (!cart.gripped && input.push && !reaching) flanking = true;
    if (flanking) {
      const rear = axleX - 1.43;
      const side = kitchen ? 3.33 : street;
      // Backtrack around the wheel before reaching for the bar.
      if (reaching && (!alongside || p.x <= rear + 0.12)) {
        alongside = false;
        againstHandle = p.x >= hx;
        p.x = Math.min(p.x, hx);
        if (Math.hypot(p.x - hx, p.z - hz) > 0.04) {
          stepTo(hx, hz, facing, dt);
          return heading;
        }
        if (!stepTo(p.x, p.z, facing, dt)) return heading;
        flanking = false;
      }
      if (flanking) {
        const before = p.x;
        if (!alongside && p.x > rear) {
          againstHandle = p.x >= hx;
          p.x = Math.max(rear, Math.min(p.x, hx));
        }
        if (input.push || reaching) {
          if (Math.abs(p.z - side) < 0.04) alongside = true;
          const target = aid.phase === 'cover' && aid.pushReady ? -254.1 : -257.8;
          // A moving handle can already have pushed us back this frame.
          // Spend only the remaining stride on walking around the wheel.
          const walkTime = Math.max(0, dt - Math.abs(p.x - before) / 1.9);
          stepTo(alongside && !reaching ? target : rear, side, facing, walkTime);
        } else stride = 0;
        return heading;
      }
    }
    // Give ground when the guard drives the released handles back into us.
    if (!cart.gripped && p.x > hx && Math.abs(p.z - hz) < 1.2) {
      againstHandle = true;
      backSpeed = (hx - p.x) / Math.max(1 / 120, dt);
      p.x = hx;
      if (!reaching) return facing;
    }
    if (reaching) {
      const distance = Math.hypot(hx - p.x, hz - p.z);
      const step = dt * 1.9;
      if (distance > step) {
        const heading = Math.atan2(hx - p.x, hz - p.z);
        p.x += step * Math.sin(heading);
        p.z += step * Math.cos(heading);
        return facing;
      }
      reaching = false;
      cart.gripped = true;
    }
    if (cart.gripped) {
      p.x = hx;
      p.z = hz;
    }
    return facing;
  }
  return {
    body,
    guard,
    encounter: encounter ? event : undefined,
    aid,
    snapshot(): StreetTurnSnapshot {
      return {
        cart: { ...cart },
        aid: { ...aid },
        elapsed,
        escortDistance,
        ...(encounter && { encounter: structuredClone(event) }),
      };
    },
    resume(data: unknown) {
      // Legacy journals only saved the held cart just before contact.
      if (!encounter || day()?.turn || !data || typeof data !== 'object') return false;
      const saved = data as StreetTurnSnapshot;
      const c = saved.cart;
      const a = saved.aid;
      const state = saved.encounter && {
        ...saved.encounter,
        rail: saved.encounter.rail === undefined ? false : saved.encounter.rail,
      };
      if (state) {
        const duty = state.duty;
        const valid = (source: object, sample: object): boolean =>
          Object.entries(sample).every(([k, v]) => {
            const value = source[k as keyof typeof source];
            if (typeof v === 'number') return Number.isFinite(value) && Math.abs(value) < 100000;
            if (v && typeof v === 'object') return !!value && valid(value, v);
            return v === null || typeof value === typeof v;
          });
        if (
          !a ||
          !c ||
          !valid(c, kitchenTurn()) ||
          !valid(a, streetAid()) ||
          !valid(state, newStreet()) ||
          (duty !== undefined && (
            !duty ||
            !['work', 'return', 'done'].includes(duty.stage) ||
            typeof duty.shared !== 'boolean' ||
            (duty.shared && duty.stage !== 'work') ||
            typeof duty.released !== 'boolean' ||
            !Number.isFinite(duty.progress) || duty.progress < 0 || duty.progress > 1 ||
            (duty.stage !== 'done' && (
              state.phase !== 'lift' || state.custody !== 'free' || state.stock !== 'exposed' ||
              state.age < 0 || state.age > 9 || c.gripped || c.travel !== 0
            ))
          )) ||
          (state.rail && (
            c.gripped || state.reaching || state.custody !== 'aboard' ||
            state.follow !== 'wheel' || !['follow', 'done'].includes(state.phase) ||
            state.nearWheel !== (state.player.z < 0) ||
            Math.abs(state.player.x - state.cage.x) > 0.44 ||
            Math.abs(state.player.z) < 1.04 || Math.abs(state.player.z) > 1.54
          )) ||
          !Number.isFinite(saved.elapsed) ||
          !Number.isFinite(saved.escortDistance) ||
          !['lift', 'contest', 'run', 'escort', 'follow', 'done'].includes(state.phase) ||
          !['held', 'free', 'escaped', 'aboard', 'bound'].includes(state.custody) ||
          !['exposed', 'safe', 'taken'].includes(state.stock) ||
          ![null, 'near', 'far'].includes(state.witness) ||
          ![null, 'push', 'cross', 'wheel'].includes(state.follow) ||
          c.travel < 0 ||
          c.travel > (state.follow === 'push' ? joinedLimit : turnLimit) ||
          Math.abs(c.yaw) > 0.86 ||
          c.across < -0.36 ||
          c.across > 2.14 ||
          state.player.x < -264 ||
          state.player.x > -249 ||
          Math.abs(state.player.z) > 5
        )
          return false;
      } else if (
        !c ||
        !a ||
        a.phase !== 'contest' ||
        a.outcome ||
        a.released ||
        a.pushReady ||
        c.gripped !== true ||
        ![
          saved.elapsed,
          saved.escortDistance,
          c.travel,
          c.across,
          c.speed,
          c.yaw,
          c.rolled,
          c.guard,
          a.age,
          a.support,
          a.worker,
          a.reaction,
          a.restraint,
          a.helper,
        ].every(Number.isFinite) ||
        saved.elapsed < 0 ||
        saved.escortDistance < 0 ||
        saved.escortDistance > escortWalk ||
        c.travel < 1.31 ||
        c.travel > 1.341 ||
        c.across < -0.36 ||
        c.across > 2.14 ||
        Math.abs(c.yaw) > 0.86 ||
        Math.abs(c.speed) > 1.42 ||
        c.guard < c.travel ||
        c.guard > 3.7 ||
        a.age < 0 ||
        a.age > 1 ||
        a.support < 0 ||
        a.support > 1 ||
        a.worker < 0 ||
        a.worker > 1 ||
        a.reaction !== 0 ||
        a.restraint !== 0 ||
        a.helper !== 0
      )
        return false;
      // Existing saves have already reached the seizure, even the cart-only format.
      delete event.duty;
      if (state) Object.assign(event, structuredClone(state));
      else {
        Object.assign(event, newStreet());
        event.phase = 'contest';
        event.cart.x = -260.55 + c.travel;
        event.cart.z = 1.85 - c.across;
        event.player.x = event.cart.x - rearOffset * Math.cos(c.yaw);
        event.player.z = event.cart.z + rearOffset * Math.sin(c.yaw);
      }
      Object.assign(cart, c);
      Object.assign(aid, a);
      elapsed = saved.elapsed;
      escortDistance = saved.escortDistance;
      reaching = flanking = alongside = returning = false;
      live = true;
      remainder = 0;
      keys.clear();
      draw();
      const p = ctx.commander.position;
      p.x = event.player.x;
      p.z = event.player.z;
      return true;
    },
    key,
    get cartOffset() {
      if (!live || !offset) return;
      // While ungripped only the retreating bar can push the shoulder. Keep
      // the lateral walk and the turn towards the handle entirely independent.
      return cart.gripped ? offset : againstHandle ? shoulder : undefined;
    },
    // A brace is not a request to walk backwards. Only a fresh S press backs away.
    leaveHandles() {
      if (!day()?.turn || live) return false;
      returning = false;
      return true;
    },
    contactsAtTurn,
    update,
    cart,
    drag(codes: string[]) { dragged = codes; },
    finish() {
      live = false;
      keys.clear();
      cart.gripped = false;
      releaseAge = 9;
    },
    clear: () => keys.clear(),
    get live() {
      return live;
    },
    get walking() {
      if (encounter && live) return !cart.gripped && event.speed > 0.001;
      return (!cart.gripped && (flanking || reaching || backSpeed !== 0)) || returning;
    },
    get walkSpeed() {
      if (encounter && live) return event.speed;
      return returning || flanking ? backSpeed : backSpeed || 1.9;
    },
    get returning() {
      return returning;
    },
    get escortDistance() {
      return escortDistance;
    },
    label() {
      const hit = lanes(cart);
      if (encounter && live) return streetLabel(event, cart);
      if (returning) {
        if (hit.pay && hit.prison) return 'Both wagons must wait for the escort.';
        if (hit.prison) return 'The pay wagon got through. Get beside Marcus before the guard returns.';
        if (hit.pay) return 'The pay wagon is exposed. The cage can pass.';
        return 'The guard cleared the road. Reach the wages before the escort.';
      }
      if (reaching) return 'Moving to the handles · E to cancel';
      if (!cart.gripped) return 'W · Slip past the guard   E · Grip the cart again';
      if (!hit.pay && !hit.prison)
        return 'Break the escort’s line   W straight for wages · W + A for Marcus · A/D Steer';
      if (hit.pay && hit.prison && cart.yaw > 0 && cart.speed > 0)
        return 'Both lanes blocked · Keep turning for Marcus or brace here';
      const target = hit.pay && hit.prison ? 'Both lanes' : hit.pay ? 'Pay wagon' : 'Prison wagon';
      return (
        target +
        (cart.speed < -0.1
          ? ' slipping   W · Push back   S · Wedge'
          : ' blocked   S · Wedge   E · Release')
      );
    },
    retain() {
      if (day()?.turn) ctx.scene.add(body, guard.root);
    },
    restore() {
      const stop = day()?.turn;
      if (!stop) return;
      if (stop.aid && aid.phase === 'done') {
        contactsAtTurn();
        return;
      }
      Object.assign(cart, stop);
      const hit = lanes(cart);
      escortDistance = hit.pay || hit.prison ? escortWalk : 0;
      releaseAge = 9;
      cart.guard = cart.travel + 1.16;
      cart.speed = 0;
      draw();
      contactsAtTurn();
    },
  };
}
