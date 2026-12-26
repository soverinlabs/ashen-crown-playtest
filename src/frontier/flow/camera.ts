import { unit, compression } from '../world/scale';
import { MathUtils, Vector3 } from 'three/webgpu';
import { SCALE, type FrontierContext } from '../types';
import { clearance } from './clearance';
import { span } from '../../sim/year';
import { warehouseApproach } from '../../sim/payroll';

export type Point = { x: number; z: number };
const { clamp, lerp, smoothstep, damp } = MathUtils;
const home = { x: -190, z: 18, yaw: -0.63, height: 56 };
export const duration = 19.2;
const eye = 1.72;

export function rig(ctx: FrontierContext) {
  const { camera, terrain, canvas } = ctx;
  const keys = new Set<string>();
  const target = { ...home, vista: 1 };
  const pose = { ...target };
  const ray = new Vector3();
  const clear = clearance(ctx);
  const focusPoint = new Vector3();
  const hybrid = !!terrain.solids;
  let queen = false;
  let survey: Point | undefined;
  let alignment = 0;
  let returning = false;
  let anchor: Point | undefined;
  function leaveSurvey() {
    survey = anchor = undefined;
    returning = false;
    alignment = 0;
    if (terrain.island) {
      terrain.island.view = undefined;
      terrain.island.altitude = 0;
    }
  }
  function inspect(x: number, z: number) {
    returning = false;
    survey = { x: clamp(x, -546 / unit, 574 / unit), z: clamp(z, -363 / unit, 277 / unit) };
    target.x = survey.x;
    target.z = survey.z;
    target.height = Math.max(44, target.height);
  }
  let lead = 0;
  let crossingFocus = 0;
  let laneOffset = 0;
  let streetFocus = 0;
  let useStreetDefault = false;
  let orderView = false;
  let returningBearing = false;
  let priorHeading = ctx.commander?.heading;
  let priorMount = ctx.commander?.mounted;
  let mountAge = Infinity;
  let aligningMount = false;
  let followFloor: number | undefined;
  let pullIn = 0;
  let roofTarget = 0;
  const levels = [14, 20, 44, 138];
  function center(snap = false, street = false) {
    if (street) levels[0] = 4.5;
    snap ||= !!survey;
    if (snap) {
      laneOffset = 0;
      followFloor = undefined;
      returningBearing = false;
      priorMount = ctx.commander.mounted;
      mountAge = Infinity;
      aligningMount = false;
    }
    leaveSurvey();
    queen = true;
    still = unfolded = following = locked = exploring = false;
    target.vista = 0;
    target.yaw = Math.PI / 2 - (ctx.commander.heading ?? Math.PI / 2);
    target.height = levels[street || (ctx.sim.year.openCampaign && snap) ? 0 : 1];
    useStreetDefault = hybrid && !street && target.height === 14;
    target.x = ctx.commander.position.x;
    target.z = ctx.commander.position.z;
    tracking = true;
    if (snap) Object.assign(pose, target);
  }
  let edgeX = 0;
  let edgeY = 0;
  let impact = 0;
  let tracking = false;
  let exploring = false;
  let following = false;
  let locked = false;
  let unfolded = false;
  let spread = 0;
  let chartYaw = -Math.PI / 2;
  let still = false;
  let landing: { position: Vector3; pitch: number; fov: number } | undefined;

  function lens(fov: number) {
    if (camera.fov === fov) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  function face(yaw: number, pitch: number) {
    camera.rotation.set(-pitch, -Math.PI / 2 - yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
  }

  function horizon(seconds: number, wound?: Point) {
    clear();
    ctx.mode = 'cinematic';
    const drift = Math.sin(seconds * 0.048);
    if (wound) {
      const keep = ctx.sim.year.end === 'keep';
      if (keep) {
        const side = Math.sign(wound.x);
        const fallen = ctx.toWorld(wound, 0, focusPoint);
        const travel = smoothstep(seconds, 0, 6);
        const gate = 39 - 19 * travel;
        const east = fallen.x + side * (37 - gate);
        const north = side * (3.8 - 2.6 * travel);
        const height = Math.max(terrain.heightAt(east, north) + 2.1, fallen.y + 6 - 3 * travel);
        camera.position.set(east, height, north);
        lens(45);
        face(
          Math.atan2(-north, side * gate) - 0.235 * smoothstep(seconds, 1.4, 4.6),
          Math.atan2(height - fallen.y - 4.7, gate),
        );
        return;
      }
      const bearing = ctx.sim.year.winner === 'player' ? -0.095 : 0.57;
      const yaw = bearing + 0.087 * drift;
      const range = 83 - 8 * drift;
      const place = ctx.toWorld(wound, 12, focusPoint);
      const east = place.x - range * Math.cos(yaw);
      const north = place.z - range * Math.sin(yaw);
      const height = Math.max(place.y + 9, terrain.heightAt(east, north) + 12);
      camera.position.set(east, height, north);
      lens(50);
      face(yaw - 0.28, Math.atan2(height - place.y, range));
      return;
    }
    camera.position.set(-271 + 19 * drift, 69 + 4 * drift, 92 - 14 * drift);
    lens(51);
    const season = Math.min(2, Math.floor(ctx.sim.year.tick / span(ctx.sim.year)));
    face(-0.61 + 0.027 * drift + season * 0.16, 0.01 + 0.009 * drift);
  }

  function flight(seconds: number, localStart = ctx.sim.year.openCampaign) {
    ctx.mode = 'cinematic';
    const frame = (
      east: number,
      height: number,
      north: number,
      yaw: number,
      pitch: number,
      fov: number,
    ) => {
      camera.position.set(east, Math.max(terrain.heightAt(east, north) + eye, height), north);
      clear();
      lens(fov);
      face(yaw, pitch);
    };
    if (localStart) {
      if (seconds < 3.8) {
        frame(
          3 - seconds * 1.7,
          6 + seconds * 0.85,
          -108 + seconds * 5,
          1.68 + seconds * 0.066,
          0.073 + seconds * 0.019,
          50,
        );
        return 'river';
      }
      if (!landing) {
        center(true);
        update(0, 0);
        landing = { position: camera.position.clone(), pitch: -camera.rotation.x, fov: camera.fov };
        ctx.mode = 'cinematic';
      }
      const u = (seconds - 3.8) / 9.2;
      const tail = (1 - u) ** 2;
      const arc = Math.sin(Math.PI * tail);
      frame(
        landing.position.x + 112 * tail,
        landing.position.y + 39 * tail + 10 * arc,
        landing.position.z + 48 * tail + 12 * arc,
        pose.yaw + Math.atan2(Math.sin(-2.75 - pose.yaw), Math.cos(-2.75 - pose.yaw)) * tail,
        lerp(landing.pitch, 0.29, tail),
        lerp(landing.fov, 53, tail),
      );
      return 'valley';
    }
    if (seconds < 4.85) {
      const drift = seconds / 4.85;
      frame(
        157 - 42 * drift,
        31 + 3 * drift,
        -20 + 8 * drift,
        0.052 - 0.034 * drift,
        -0.049 + 0.018 * drift,
        42,
      );
      return 'keep';
    } else if (seconds < 8.8) {
      const drift = 1 - (1 - smoothstep(seconds, 4.85, 7.55)) ** 2;
      frame(
        -12 - 42 * drift - (seconds - 4.85) * 2,
        112 - 8 * drift,
        -166 + 55 * drift,
        -0.322 - 0.025 * drift,
        -0.159 - 0.013 * drift,
        38,
      );
      return 'crown';
    } else if (seconds < 11.9) {
      const drift = (seconds - 8.8) / 3.1;
      frame(
        2 - 11 * drift,
        2.2 + 2 * drift ** 3,
        -123 + 31 * drift,
        1.48 - 0.35 * drift,
        -0.064 + 0.038 * drift,
        55,
      );
      return 'river';
    } else {
      const drift = (seconds - 11.9) / (duration - 11.9);
      const travel = drift * (1 + drift - drift * drift);
      const arc = Math.sin(travel * Math.PI);
      if (!landing) {
        update(0, 0);
        landing = { position: camera.position.clone(), pitch: -camera.rotation.x, fov: camera.fov };
        ctx.mode = 'cinematic';
      }
      frame(
        lerp(-54, landing.position.x, travel),
        lerp(25, landing.position.y, travel) + 27 * arc,
        lerp(-14, landing.position.z, travel) + 31 * arc,
        lerp(-0.69, home.yaw, travel),
        lerp(0.414, landing.pitch, travel) + 0.105 * arc,
        lerp(55, landing.fov, travel),
      );
      return 'valley';
    }
  }

  function reset(view: Partial<typeof home> = {}) {
    leaveSurvey();
    laneOffset = 0;
    queen = false;
    following = false;
    Object.assign(target, home, view, { vista: 0 });
    Object.assign(pose, target);
  }

  function focus(pos: Point, follow = false, lock = false) {
    leaveSurvey();
    queen = false;
    exploring = false;
    locked = lock;
    still = false;
    following = follow;
    unfolded = false;
    tracking = true;
    target.vista = 0;
    target.x = pos.x * SCALE;
    target.z = pos.z * SCALE;
    target.height = clamp(target.height, follow ? (lock ? 11 : eye) : 24, 72);
  }

  function turnTo(yaw: number) {
    target.yaw = pose.yaw + Math.atan2(Math.sin(yaw - pose.yaw), Math.cos(yaw - pose.yaw));
  }

  function frameHost(units: Point[], objective?: Point) {
    const middle = units.reduce(
      (point, unit) => ({
        x: point.x + unit.x / units.length,
        z: point.z + unit.z / units.length,
      }),
      { x: 0, z: 0 },
    );
    if (objective) {
      turnTo(Math.atan2(objective.z - middle.z, objective.x - middle.x) - Math.PI / 2);
      middle.x = (middle.x + objective.x) / 2;
      middle.z = (middle.z + objective.z) / 2;
      units = [...units, objective];
    }
    const radius = Math.max(
      ...units.map((unit) => Math.hypot(unit.x - middle.x, unit.z - middle.z)),
    );
    focus(middle);
    target.height = clamp(
      42 + radius * SCALE * (objective ? Math.max(1.65, 2.6 / ctx.camera.aspect) : 1.28),
      48,
      maxHeight(),
    );
    if (!objective && Math.abs(middle.x) < 9) turnTo(0.12);
  }

  function watch(pos: Point, from: Point) {
    focus(pos);
    target.height = 12;
    turnTo(Math.atan2(pos.z - from.z, pos.x - from.x));
  }

  function returnHome() {
    leaveSurvey();
    queen = false;
    still = false;
    following = false;
    unfolded = false;
    tracking = true;
    Object.assign(target, home, { vista: 1 });
    turnTo(home.yaw);
  }

  function maxHeight() {
    if (terrain.island && queen)
      return !terrain.island.overviewReady
        ? 300
        : Math.max(11600, 20700 / camera.aspect) / compression;
    const width = 308 * Math.abs(Math.sin(pose.yaw)) + 166 * Math.abs(Math.cos(pose.yaw));
    const depth = 308 * Math.abs(Math.cos(pose.yaw)) + 166 * Math.abs(Math.sin(pose.yaw));
    return Math.max(width / camera.aspect, depth) * 2.3;
  }

  function overview() {
    reset({ x: 0, z: 0, yaw: -Math.PI / 2 });
    pose.height = target.height = maxHeight();
  }

  function update(dt: number, time: number, encounter?: Point) {
    if (!spread) {
      const north = -Math.PI / 2 - pose.yaw;
      chartYaw = pose.yaw + Math.atan2(Math.sin(north), Math.cos(north));
    }
    if (!still) spread = clamp(spread + (unfolded ? 1 : -1) * dt * 0.84, 0, 1);
    const held = (code: string) => Number(keys.has(code));
    const forward = hybrid ? 0 : held('KeyW') - held('KeyS') - edgeY;
    const right = hybrid ? 0 : held('KeyD') - held('KeyA') + edgeX;
    // Keep the remote tiles until the overview hides the trip back to the rider.
    if (returning && pose.height > 1100) leaveSurvey();
    let crossing = 0;
    let personal = 0;
    let closeRide = 0;
    if (queen && !survey) {
      const { position, heading, speed, reversing } = ctx.commander;
      // Mounting switches heading to the mare immediately. Ease the camera
      // around the stirrup instead of sweeping the nearest roof across it.
      if (ctx.commander.mounted !== priorMount) {
        priorMount = ctx.commander.mounted;
        aligningMount = !!priorMount && target.height < 44;
        mountAge = aligningMount ? 0 : Infinity;
      }
      mountAge += dt;
      const day = ctx.sim.year.household?.day;
      if (useStreetDefault && target.height === 14 && day?.arrestSeen) {
        // Close the ordinary walking view only in the seizure street. Start
        // easing back before a rider accelerates or the player leaves the block.
        closeRide = encounter
          ? 1 - smoothstep(Math.hypot(position.x - encounter.x, position.z - encounter.z), 3, 7)
          : 0;
        personal =
          (1 - smoothstep(Math.hypot(position.x + 243, position.z), 23, 33)) *
          (1 - smoothstep(speed, 3, 6)) *
          (1 - (1 - closeRide) * (ctx.commander.saddleRise ?? Number(!!ctx.commander.mounted)));
        if (day.stage === 'safe' && day.grainOrder) {
          // The two receivers stay on opposite shoulders after control returns.
          crossing = personal * (1 - smoothstep(Math.hypot(position.x + 230, position.z), 2.6, 5));
        }
      }
      // Hold the street axis as Veyra doubles back from the latch. Both carts
      // still occupy this view while Marcus speaks after the lever is raised.
      if (
        levels[0] === 14 &&
        (day?.stage === 'follow' || day?.stage === 'lead') &&
        day.blockedAt !== undefined
      ) {
        const elapsed =
          day.clearedAt === undefined
            ? 0
            : ctx.sim.year.tick + ctx.sim.alpha - Math.max(day.clearedAt, day.resolved ?? 0);
        crossing =
          (1 - smoothstep(Math.hypot(position.x + 230.2, position.z), 5, 8)) *
          (1 - smoothstep(elapsed, 3.25, 4.65));
      }
      if (crossing) returningBearing = true;
      else if (target.height < 90 && (aligningMount || speed > 0.04 || heading !== priorHeading)) {
        const turn = Math.PI / 2 - heading - target.yaw;
        const delta = Math.atan2(Math.sin(turn), Math.cos(turn));
        // Rejoin the player's steering at a walking turn rate. A full reversal
        // would otherwise sweep the roof edge across the frame on one update.
        const limit = aligningMount ? 0.96 * dt : returningBearing ? 2.15 * dt : Math.PI;
        target.yaw += clamp(delta, -limit, limit);
        if (Math.abs(delta) <= limit) aligningMount = returningBearing = false;
      }
      priorHeading = heading;
      lead = damp(
        lead,
        (1 - MathUtils.smoothstep(target.height, 44, 120)) * speed * (reversing ? -0.18 : 0.18),
        6,
        dt,
      );
      target.x = lerp(position.x + Math.sin(heading) * lead, -230.2, crossing * 0.8);
      target.z = lerp(position.z + Math.cos(heading) * lead, 0, crossing * 0.8);
    }
    if (hybrid) target.height = Math.max(levels[0], target.height);
    const wholeValley = target.height >= maxHeight() - 0.5;
    target.yaw += (held('KeyE') - held('KeyQ')) * dt * 1.45;
    const turnAngle = target.yaw - pose.yaw;
    target.yaw = pose.yaw + Math.atan2(Math.sin(turnAngle), Math.cos(turnAngle));
    pose.yaw = damp(pose.yaw, target.yaw, queen ? 7 : tracking ? 5 : 12, dt);
    const highest = maxHeight();
    if (wholeValley) target.height = highest;
    else target.height = Math.min(highest, target.height);
    const saddle = queen ? (ctx.commander.saddleRise ?? Number(!!ctx.commander.mounted)) : 0;
    // Looking down to give orders must not discard the player's chosen zoom.
    const framing = orderView ? Math.max(target.height, levels[1]) : target.height;
    streetFocus = damp(streetFocus, personal, 3, dt);
    pose.height = Math.exp(
      damp(
        Math.log(pose.height),
        Math.log(
          framing -
            5.2 * streetFocus * (1 - crossing) * (1 - smoothstep(framing, 14, 20)) -
            4 * crossing * (1 - smoothstep(framing, 14, 20)) +
            saddle * 2.5 * (1 - closeRide * streetFocus) * (1 - smoothstep(framing, 20, 44)),
        ),
        queen ? 9 : tracking ? 5 : 10,
        dt,
      ),
    );
    const { height } = pose;
    alignment = damp(alignment, survey ? 1 : 0, 9, dt);
    const north =
      terrain.island && queen ? lerp(smoothstep(height, 460, 4500 / compression), 1, alignment) : 0;
    const bearing = lerp(pose.yaw, chartYaw, north);
    // Look past the warehouse awning from the open side of the loading lane.
    // Keep the steering axis and the lift to tactical view continuous.
    const lane =
      hybrid && queen && !survey
        ? (1 - smoothstep(Math.abs(pose.x - warehouseApproach.x), 4, 11)) *
          (1 - smoothstep(Math.abs(pose.z - warehouseApproach.z), 0.75, 4)) *
          (1 - smoothstep(height, 24, 44)) *
          smoothstep(Math.cos(bearing), 0.25, 0.95)
        : 0;
    laneOffset = damp(laneOffset, 0.3 * lane, 6, dt);
    const yaw = bearing - laneOffset;
    const speed =
      (dt * (5 + height * 1.85) * (held('ShiftLeft') + 1)) /
      Math.max(1, Math.hypot(forward, right));
    const east = Math.cos(yaw);
    const south = Math.sin(yaw);
    if (!queen) target.x = clamp(target.x + (forward * east - right * south) * speed, -290, 290);
    if (!queen) target.z = clamp(target.z + (forward * south + right * east) * speed, -230, 230);
    if (forward || right || held('KeyE') || held('KeyQ')) steer();
    const overview = survey
      ? 0
      : terrain.island && queen
        ? terrain.island.overviewReady
          ? smoothstep(height / highest, 0.05, 1)
          : 0
        : smoothstep(height / highest, 0.6, 1);
    pose.x = damp(
      pose.x,
      lerp(target.x, terrain.island && queen ? 14 / unit : 0, overview),
      queen ? 10 : tracking ? 5 : 14,
      dt,
    );
    pose.z = damp(
      pose.z,
      lerp(target.z, terrain.island && queen ? -43 / unit : 0, overview),
      queen ? 10 : tracking ? 5 : 14,
      dt,
    );
    if (terrain.island && queen) {
      terrain.island.view = survey;
      terrain.island.altitude = height;
    }
    const surveyPitch = MathUtils.degToRad(58 + 30 * smoothstep(height, 44, 450));
    // At the street hitch the parked mare stands behind an awning at the
    // ordinary walking pitch. Keep both silhouettes clear as Veyra closes.
    const hitch = terrain.solids?.mare;
    const actor = ctx.commander.position;
    const nearHitch =
      hitch && streetFocus
        ? streetFocus * (1 - smoothstep(Math.hypot(actor.x - hitch.x, actor.z - hitch.z), 5, 9))
        : 0;
    const pitch = lerp(
      hybrid
        ? MathUtils.degToRad(
            43 -
              11 * (1 - smoothstep(height, 7, 14)) * (1 - nearHitch) +
              (terrain.island ? -4 : 6) * smoothstep(height, 14, 20) +
              (terrain.island ? 3 : 6) * smoothstep(height, 20, 44) +
              (terrain.island ? 23 : 10) * smoothstep(height, 44, 138) +
              10 * smoothstep(height, 138, 355) +
              13 * north,
          )
        : 0.05 + Math.atan(height / 101) * 0.99 + 0.075 * overview,
      surveyPitch,
      alignment,
    );
    const back = Math.min(height / Math.tan(pitch), 4 + height * 3.1);
    let reach = Math.min(
      back,
      locked && following ? height * 2.45 + 3 : Infinity,
      terrain.island
        ? Infinity
        : (307 + Math.sign(east) * pose.x) / Math.max(0.001, Math.abs(east)),
      terrain.island
        ? Infinity
        : (Math.max(197, Math.abs(pose.z) + 12) + Math.sign(south) * pose.z) /
            Math.max(0.001, Math.abs(south)),
    );
    // Shorten the boom before a high roof fills the view. Keep the same steering axis.
    if (queen && !survey && terrain.solids && spread === 0 && height < 138) {
      let obstruction = 0;
      const hero = ctx.commander.position;
      const mare = ctx.commander.mounted && saddle < 1 ? terrain.solids.mare : undefined;
      // Resolve the near edge of sloped gables at the roof grid's spacing.
      // Trace from knee height to 2 m below the eye so even a turning
      // camera clears the ridge before it crops the actor's silhouette.
      const span = Math.min(1, 32 / height);
      const samples = Math.ceil(reach * span * 4);
      // During a turn, trace the arc the damped camera will sweep. This starts
      // shortening the boom before the centre ray crosses a narrow roof edge.
      // On the walk to the stirrup, the target bearing itself is rate-limited.
      // Inspect the actual upcoming turn so the boom can clear the eaves
      // before they pass between Veyra and the mare.
      const turn = (aligningMount ? Math.PI / 2 - ctx.commander.heading : target.yaw) - bearing;
      const arc = aligningMount
        ? clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -0.42, 0.42)
        : clamp(turn, -0.36, 0.36);
      const steps = Math.abs(arc) < 0.01 ? 0 : Math.ceil(Math.abs(arc) / 0.09);
      for (let j = 0; j <= steps; j++) {
        const ahead = steps ? (arc * j) / steps : 0;
        const dx = reach * Math.cos(yaw + ahead);
        const dz = reach * Math.sin(yaw + ahead);
        for (let i = 1; i <= samples; i++) {
          const t = (i / samples) * span;
          const pull = terrain.solids.obstruction(
            hero.x - dx * t,
            hero.z - dz * t,
            hero.y + 0.5,
            (height - 2.5) * t,
          );
          obstruction = Math.max(obstruction, pull);
          if (mare) {
            const cover = terrain.solids.obstruction(
              lerp(mare.x, pose.x - dx, t),
              lerp(mare.z, pose.z - dz, t),
              hero.y + 0.25,
              (height - 2.25) * t,
            );
            obstruction = Math.max(obstruction, cover);
          }
        }
      }
      const required = obstruction * (1 - smoothstep(height, 88, 138));
      // Ease changes in boom velocity too, especially when reversing the turn.
      // On mount two new sightlines appear at once. Feed their first pull
      // into the boom gradually, before the rider turns under the awning.
      // A glancing roof contact moves the eye farther on a long boom. Filter
      // that brief pull while retaining the close rider's clearance response.
      const response = lerp(16, 11, smoothstep(height, 14, 28));
      roofTarget = damp(roofTarget, required, response * smoothstep(mountAge, 0, 0.055), dt);
      pullIn = damp(pullIn, roofTarget, roofTarget > pullIn ? 6 : 3, dt);
      reach *= 1 - Math.min(0.88, pullIn);
    } else roofTarget = pullIn = 0;
    const xEye = pose.x - reach * east;
    const zEye = pose.z - reach * south;
    const floor = terrain.heightAt(xEye, zEye);
    // Follow the bank, not the submerged riverbed or individual bumps.
    const surface = Math.max(0, terrain.heightAt(pose.x, pose.z));
    followFloor = queen ? damp(followFloor ?? surface, surface, 7, dt) : undefined;
    const ground = queen
      ? followFloor!
      : lerp(floor, terrain.heightAt(pose.x, pose.z), smoothstep(height, 3, 45));
    const breath = (1 - smoothstep(height, 2, 14)) * 0.021;
    impact *= Math.exp(-dt * 5);
    camera.position.set(
      xEye,
      Math.max(eye, floor + eye, ground + height + breath * Math.sin(time * 1.7)),
      zEye,
    );
    clear(
      focusPoint.set(pose.x, ground + 1.5, pose.z),
      (queen || exploring || (following && (locked || keys.has('Space')))) && spread === 0,
      exploring,
      queen,
      dt,
    );
    pose.vista = damp(pose.vista, target.vista, 3.4, dt);
    const nearClip = hybrid && queen ? Math.max(0.75, height * 0.035) : 0.1;
    const far = terrain.island && queen && height > 260 ? 80000 : 3000;
    if (camera.near !== nearClip || camera.far !== far) {
      camera.far = far;
      camera.near = nearClip;
      camera.updateProjectionMatrix();
    }
    lens(
      lerp(
        hybrid ? 42 + 13 * smoothstep(height, 44, 210) : 68 - 13 * smoothstep(height, 2, 240),
        69,
        pose.vista,
      ),
    );
    // Look farther up the street without moving the camera or changing the lens.
    crossingFocus = damp(crossingFocus, crossing, 9, dt);
    const lookAhead =
      hybrid && queen ? MathUtils.degToRad(5.5) * (1 - smoothstep(height, 20, 60)) : 0;
    const angle =
      lerp(pitch, 0.229, pose.vista) +
      Math.atan2(camera.position.y - ground, reach) -
      Math.atan2(height, back) -
      (queen ? 0.052 * (1 - overview) : 0) -
      lookAhead * (1 - crossingFocus);
    const flatten = smoothstep(spread, 0, 0.44);
    if (spread > 0) {
      const altitude = (Math.max(72 / camera.aspect, 45) * SCALE) / Math.tan((55 * Math.PI) / 360);
      camera.position.lerp(focusPoint.set(0, altitude, 0), flatten);
      lens(lerp(camera.fov, 55, flatten));
    }
    face(
      lerp(yaw, chartYaw, flatten),
      lerp(
        lerp(angle, surveyPitch, alignment) +
          impact * Math.sin(29 * time) +
          breath * 0.055 * Math.cos(time * 1.7),
        Math.PI / 2,
        flatten,
      ),
    );
    ctx.mode = height < 8 ? 'ground' : 'table';
  }

  function groundAt(clientX: number, clientY: number, survey = false) {
    const origin = camera.position;
    ray
      .set((clientX / innerWidth) * 2 - 1, 1 - (clientY / innerHeight) * 2, 0.5)
      .unproject(camera)
      .sub(origin)
      .normalize();
    let near = 0;
    const above = (distance: number) =>
      origin.y + ray.y * distance >
      terrain.heightAt(origin.x + ray.x * distance, origin.z + ray.z * distance);
    for (let far = 0.5; far < (terrain.island ? 80000 : 2000); far += Math.max(0.6, far * 0.045)) {
      if (above(far)) {
        near = far;
        continue;
      }
      for (let pass = 0; pass < 11; pass++) {
        const middle = (near + far) / 2;
        if (above(middle)) near = middle;
        else far = middle;
      }
      return ctx.toSim(ray.multiplyScalar(far).add(origin));
    }
    return survey ? ctx.toSim(ray.multiplyScalar(1200).add(origin)) : null;
  }

  function crest(point: Point, lift = 0.15) {
    const eye = camera.position;
    const end = ctx.toWorld(point, lift, ray);
    const east = end.x - eye.x,
      south = end.z - eye.z;
    const steps = Math.ceil(Math.hypot(east, south) / 2);
    let highest = end.y - eye.y;
    let edge = 1;
    if (eye.y < 95)
      for (let step = 1; step < steps; step++) {
        const along = step / steps;
        const elevation =
          (terrain.heightAt(eye.x + east * along, eye.z + south * along) - eye.y) / along;
        if (elevation > highest) {
          highest = elevation;
          edge = along;
        }
      }
    return edge === 1 ? point : ctx.toSim({ x: eye.x + east * edge, z: eye.z + south * edge });
  }

  function steer() {
    leaveSurvey();
    queen = false;
    exploring = false;
    locked = false;
    following = false;
    tracking = false;
    target.vista = 0;
  }

  function rotate(delta: number) {
    aligningMount = false;
    steer();
    target.yaw += delta * 0.006;
  }

  function zoom(event: WheelEvent, mapped?: Point) {
    useStreetDefault = false;
    still = false;
    event.preventDefault();
    if (!queen) steer();
    const pixels = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode ? 600 : 1);
    const factor = Math.exp(clamp(pixels, -175, 175) * 0.0032);
    if (queen && terrain.island?.overviewReady && !unfolded && !spread) {
      if (factor < 1) returning = false;
      const moved = !anchor || Math.hypot(event.clientX - anchor.x, event.clientY - anchor.z) > 32;
      const offCenter =
        Math.hypot(event.clientX - innerWidth / 2, event.clientY - innerHeight / 2) > 48;
      if (factor < 1 && moved && (survey || (pose.height > 130 && offCenter))) {
        // Hold the chosen ground point through inertial wheel events.
        const point = groundAt(event.clientX, event.clientY);
        if (point) {
          inspect(point.x * SCALE, point.z * SCALE);
          anchor = { x: event.clientX, z: event.clientY };
        }
      }
      if (factor > 1) {
        anchor = undefined;
        returning = !!survey && target.height * factor >= maxHeight();
      }
    }
    if (
      !(queen && terrain.island) &&
      factor > 1 &&
      (spread > 0 || target.height * factor > maxHeight() + 0.1)
    ) {
      unfolded = true;
      target.height = maxHeight();
    }
    if (unfolded && factor < 1) {
      unfolded = false;
      const point = mapped ?? groundAt(event.clientX, event.clientY);
      if (point) {
        target.x = clamp(point.x * SCALE, -290, 290);
        target.z = clamp(point.z * SCALE, -230, 230);
      }
    } else if (!queen && factor < 1 && pose.height > 23) {
      const point = mapped ?? groundAt(event.clientX, event.clientY);
      if (point && Math.abs(point.x) <= 58 && Math.abs(point.z) <= 30) {
        target.x = lerp(target.x, point.x * SCALE, 1 - factor);
        target.z = lerp(target.z, point.z * SCALE, 1 - factor);
      }
    }
    target.height = clamp(
      target.height * factor,
      survey ? 44 : hybrid ? levels[0] : event.altKey ? eye : 20,
      maxHeight(),
    );
  }

  function stop() {
    locked = false;
    following = false;
    clear();
    keys.clear();
    edgeX = edgeY = 0;
  }
  canvas.addEventListener('pointermove', (event) => {
    const border = (pos: number, size: number) => (pos < 12 ? -1 : pos > size - 12 ? 1 : 0);
    edgeX = event.buttons ? 0 : border(event.clientX, innerWidth);
    edgeY = event.buttons ? 0 : border(event.clientY, innerHeight);
  });
  canvas.addEventListener('pointerleave', () => {
    edgeX = edgeY = 0;
  });
  window.addEventListener('blur', stop);
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  return {
    center,
    yaw: () => (queen && spread > 0 ? target.yaw : pose.yaw),
    followingQueen: () => queen && !survey,
    surveying: () => !!survey,
    trackMovement() {
      if (survey) center(true);
      else if (!queen || unfolded || spread > 0 || target.height >= maxHeight() * 0.94) center();
    },
    wide: () => pose.height >= 115,
    steering: () => queen && !survey && target.height < 90,
    orders(raised: boolean) {
      orderView = raised;
    },
    scale: (i: number) => {
      useStreetDefault = false;
      if (survey) center(true);
      if (i === 4) {
        if (hybrid && terrain.island && !queen) center();
        unfolded = !(queen && terrain.island);
        target.height = maxHeight();
      } else {
        unfolded = false;
        target.height = levels[i];
      }
      still = false;
    },
    locked: () => locked,
    unfollow: () => {
      locked = following = false;
    },
    overview,
    whole: () => pose.height >= maxHeight() * 0.94 || spread > 0,
    ink: () => smoothstep(spread, 0.48, 1),
    table(direction?: 'out' | 'in') {
      overview();
      unfolded = direction !== 'in';
      spread = unfolded ? 0 : 1;
      update((direction === 'in' ? 0.29 : direction === 'out' ? 0.74 : 1) / 0.84, 0);
      still = !!direction;
    },
    horizon,
    reset,
    returnHome,
    flight,
    focus,
    explore(point: Point) {
      focus(point);
      exploring = true;
      const border = Math.abs(point.z) > 30;
      target.height = border ? (Math.abs(point.x) < 40 ? 18 : 21) : 24;
      turnTo(
        border
          ? point.x > 0
            ? Math.PI + Math.sign(point.z) * 0.23
            : -Math.sign(point.z) * 0.73
          : point.x > 0
            ? 2.8
            : 0.34,
      );
    },
    frameHost,
    turnTo,
    watch,
    update,
    groundAt,
    crest,
    pan(dx: number, dy: number) {
      if (unfolded) return;
      if (queen && terrain.island?.overviewReady && (survey || pose.height > 90)) {
        const start = survey ?? pose;
        const scale =
          (2 * pose.height * Math.tan(MathUtils.degToRad(camera.fov / 2))) / canvas.clientHeight;
        anchor = undefined;
        inspect(start.x - dx * scale, start.z - dy * scale);
        return;
      }
      steer();
      const scale = (pose.height * (hybrid ? 1.05 : 1.65)) / Math.max(1, canvas.clientHeight);
      const east = Math.cos(pose.yaw),
        south = Math.sin(pose.yaw);
      target.x = clamp(target.x + (dy * east + dx * south) * scale, -290, 290);
      target.z = clamp(target.z + (dy * south - dx * east) * scale, -230, 230);
    },
    rotate,
    zoom,
    keys,
    stop,
    strike: () => {
      impact = 0.008;
    },
  };
}
