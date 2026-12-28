import { districtX, districtZ } from '../../sim/intake-road';
import { MathUtils, type PerspectiveCamera, Vector3 } from 'three/webgpu';
import type { StreetEncounter } from '../../sim/street-turn';

function setLine(line: HTMLElement, words: string) {
  const at = words.indexOf(' · ');
  if (at < 0) {
    line.textContent = words;
    return;
  }
  const name = document.createElement('b');
  name.textContent = words.slice(0, at);
  line.replaceChildren(name, words.slice(at));
}

export function streetDirector(host: HTMLElement, camera: PerspectiveCamera) {
  const panel = document.createElement('div');
  panel.className = 'ard-beat';
  const line = document.createElement('span');
  line.setAttribute('role', 'status');
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.textContent = 'Skip';
  panel.append(line, skip);
  panel.hidden = true;
  host.append(panel);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const position = new Vector3();
  const facing = camera.quaternion.clone();
  const seen = new Set<string>();
  let age = 0, previous = 0;
  function close() {
    panel.hidden = true;
    delete panel.dataset.beat;
  }
  skip.onclick = close;
  return {
    get blocking() { return !panel.hidden; },
    get costAge() { return panel.dataset.beat === 'cost' ? age : 0; },
    close,
    resume(e?: StreetEncounter) {
      if (!e?.duty) return;
      seen.add('kitchen');
      if (e.duty.stage === 'done') seen.add('seizure');
    },
    frame(e: StreetEncounter | undefined, leaving: boolean, now: number, ground: number, carrier?: Vector3) {
      if (!e?.duty) return close();
      const beat = leaving ? 'cost' : e.duty.stage === 'done' ? 'seizure' : 'kitchen';
      if (!seen.has(beat)) {
        seen.add(beat);
        panel.dataset.beat = beat;
        panel.hidden = false;
        previous = now;
        age = 0;
        const safe = e.stock === 'safe';
        setLine(line, beat === 'kitchen'
          ? 'Porter · Help me get this crate to the counter. That last sack is tomorrow’s bread.'
          : beat === 'seizure'
            ? 'Marcus · They’re taking the flour for unpaid wages. Push the cart between us. Hold them back!'
            : (e.custody === 'aboard' ? 'Marcus is bound for Riverside prison. ' : 'Marcus slipped the escort. ') +
              (safe ? 'The flour could buy the kitchen back. It would cost the last batch.' : 'The watch took the flour. There’s nothing left to barter.'));
      }
      if (panel.hidden) return;
      if (!document.hidden && !document.querySelector('dialog[open]'))
        age += Math.min(0.1, Math.max(0, now - previous));
      previous = now;
      const duration = leaving ? 6.4 : 4.2;
      if (age >= duration) return close();
      if (reduced.matches) return;
      const blend = MathUtils.smoothstep(age, 0, 0.65) * MathUtils.smoothstep(duration - age, 0, 0.85);
      // Keep the line of action fixed. Settle on the shared grip, open out
      // toward the escort, then follow the actual owner of the flour.
      const settle = MathUtils.smoothstep(age, 0.65, 3.05);
      let x: number, z: number, distance: number, slide: number;
      if (beat === 'kitchen') {
        x = (e.worker.x + e.player.x) / 2;
        z = (e.worker.z + e.player.z) / 2;
        distance = 4.1 - 0.85 * settle;
        slide = 0.53 - 0.26 * settle;
      } else if (beat === 'seizure') {
        const reveal = 0.12 + 0.38 * settle;
        x = MathUtils.lerp(e.marcus.x, e.holder.x, reveal);
        z = MathUtils.lerp(e.marcus.z, e.holder.z, reveal);
        distance = Math.max(4.3 + 1.65 * settle, (6 + 1.35 * settle) / camera.aspect);
        slide = 0.53 - 0.32 * settle;
      } else {
        const rescue = e.stock === 'safe' && e.follow === 'cross';
        const focus = e.custody === 'aboard' ? e.cage : rescue && carrier ? carrier : e.marcus;
        const goods = e.stock !== 'safe' ? e.thief : rescue && !carrier ? e.marcus : e.cart;
        const pan = rescue && carrier ? MathUtils.smoothstep(age, 2.95, 4.12) : MathUtils.smoothstep(age, 2.1, 4.7);
        const span = Math.hypot(focus.x - goods.x, focus.z - goods.z);
        x = MathUtils.lerp(focus.x, goods.x, pan);
        z = MathUtils.lerp(focus.z, goods.z, pan);
        distance = 4.5 + Math.min(3, span * 0.35) * 4 * pan * (1 - pan);
        slide = 0.43 - 0.14 * pan;
      }
      const d = Math.max(distance, 6 / camera.aspect);
      position.copy(camera.position);
      facing.copy(camera.quaternion);
      camera.position.set(x + d * slide, ground + d * 0.69, z - d);
      camera.lookAt(x, ground + 0.95, z);
      camera.position.lerp(position, 1 - blend);
      camera.quaternion.slerp(facing, 1 - blend);
    },
  };
}

// The two intakes share a sightline from the market. Keep walking, steering,
// and the convoy clock live. Stop framing immediately on manual camera input.
export function prisonView(host: HTMLElement, camera: PerspectiveCamera) {
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'ard-skip-view';
  skip.hidden = true;
  skip.textContent = 'Skip view';
  host.append(skip);
  const position = new Vector3();
  const facing = camera.quaternion.clone();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let start: number | undefined;
  function leave() {
    skip.hidden = true;
    window.removeEventListener('wheel', leave);
    window.removeEventListener('pointerdown', leave);
    window.removeEventListener('keydown', interrupt);
  }
  function interrupt(event: KeyboardEvent) {
    if (['Escape', 'Space', 'KeyM'].includes(event.code)) leave();
  }
  skip.onclick = leave;
  return (active: boolean, now: number, player: Vector3) => {
    if (start === undefined) {
      if (!active || reduced.matches || Math.abs(player.x + 190) > 4 || Math.abs(player.z - districtZ - 15) > 4) return;
      start = now;
      skip.hidden = false;
      window.addEventListener('wheel', leave, { passive: true });
      window.addEventListener('pointerdown', leave);
      window.addEventListener('keydown', interrupt);
    }
    if (skip.hidden) return;
    const t = now - start;
    if (!active || t >= 6 || player.z < districtZ - 5 || player.x < districtX - 225) return leave();
    const blend = MathUtils.smoothstep(t, 0, 1.6) * MathUtils.smoothstep(6 - t, 0, 1.5);
    position.copy(camera.position);
    facing.copy(camera.quaternion);
    // Establish the district behind the two gates before closing on intake.
    const wide = 1 - MathUtils.smoothstep(t, 1.8, 5.2);
    const h = player.y;
    camera.position.set(player.x - 4.5 - 5 * wide, h + 7.5 + 13 * wide, districtZ + 6 + 8 * wide);
    camera.lookAt((player.x + districtX - 208) / 2, h + 1.6, districtZ - 6.4 - 6.5 * wide);
    camera.position.lerp(position, 1 - blend);
    camera.quaternion.slerp(facing, 1 - blend);
    camera.updateMatrixWorld();
  };
}

// A live cut back to intake. The operation owns custody and the player stays
// at the crate. Loading an already settled operation must never replay it.
export function riversideReaction(host: HTMLElement, camera: PerspectiveCamera) {
  const panel = document.createElement('div');
  panel.className = 'ard-beat';
  const line = document.createElement('span');
  line.setAttribute('role', 'status');
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.textContent = 'Return to yard';
  panel.append(line, skip);
  panel.hidden = true;
  host.append(panel);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let elapsed = 0;
  let released = false;
  let locked = false;
  function close() {
    panel.hidden = true;
    delete panel.dataset.beat;
  }
  skip.onclick = close;
  return {
    close,
    get active() { return !panel.hidden; },
    start(free: boolean, expired = false) {
      locked = expired;
      elapsed = 0;
      released = free;
      setLine(line, expired
        ? 'Riverside · The clerk takes Marcus’s pay key. The seal is too late. You keep your gold.'
        : free
        ? 'Riverside · The guard takes the gold. Marcus walks free. The weapons leave no paper trail.'
        : 'Riverside · Marcus stays in chains. The list and the crate number can put the weapons in the Watch’s hands.');
      panel.dataset.beat = 'intake';
      panel.hidden = false;
    },
    frame(dt: number, ground: number) {
      if (panel.hidden) return;
      elapsed += dt;
      if (elapsed >= (locked ? 8.2 : released ? 5.6 : 4.4)) return close();
      if (locked) {
        // Keep the rear door, the walk round the axle and the holding grille in view.
        camera.clearViewOffset();
        camera.position.set(districtX - 213.74, ground + 2.56, districtZ - 8.65);
        const axle = reduced.matches ? 0 : MathUtils.smoothstep(elapsed, 1.65, 2.96);
        const grille = reduced.matches ? 0 : MathUtils.smoothstep(elapsed, 2.96, 6.88);
        camera.lookAt(
          districtX - 213.04 + 0.48 * axle,
          ground + 1.04,
          districtZ - 12.83 - 2.75 * grille,
        );
        camera.updateMatrixWorld();
        return;
      }
      // Stay inside the two gate towers, looking back toward the wagon.
      const step = released ? (reduced.matches ? 0.5 : MathUtils.smoothstep(elapsed, 1, 4.5)) : 0;
      const z = districtZ - 11.8 + step * 4.6;
      camera.clearViewOffset();
      // Let the gate fall away on release. Hold on the chain if he stays.
      const hold = released || reduced.matches ? 0 : MathUtils.smoothstep(elapsed, 0.68, 3.55);
      camera.position.set(
        districtX - 215.65 + 0.26 * hold,
        ground + 2.65 - 0.27 * hold,
        z + (released && reduced.matches ? 4.8 : 3.25) - 0.35 * hold,
      );
      camera.lookAt(districtX - 213.7 + step, ground + 1.08, z);
      camera.updateMatrixWorld();
    },
  };
}
