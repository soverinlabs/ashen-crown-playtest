import { expect, test, vi } from 'vitest';
import { Group, Scene, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { seizure } from '../src/frontier/world/seizure';
import * as faces from '../src/frontier/world/faces';
import type { FrontierContext } from '../src/frontier/types';
for (const covered of [false, true])
  test(
    covered
      ? 'a successful screen takes Marcus to the yard upright'
      : 'the guard reaches after Marcus and loses him behind the shop',
    () => {
      const scene = new Scene(),
        kitchen = new Group(),
        head = new Group();
      kitchen.name = 'HelenaKitchen';
      scene.add(kitchen);
      head.position.y = 1.48;
      const spy = vi
        .spyOn(faces, 'streetFaces')
        .mockReturnValueOnce({ marcus: head, helena: new Group() });
      const day = {
        stage: 'follow',
        blockedAt: 8,
        began: 0,
        resolved: 0,
        acceptedAt: -5,
        toldHelenaAt: 17,
        turn: { across: 1.42, yaw: 0.88, travel: 1.8 },
        keyTakenAt: undefined as number | undefined,
        unlockedAt: undefined as number | undefined,
      };
      const sim = { year: { tick: 0, household: { day } }, alpha: 0 };
      const hero = new Vector3(-235.72, 0, -0.48);
      const cast = seizure({
        sim,
        scene,
        terrain: { heightAt: () => 0 },
        camera: new PerspectiveCamera(),
        commander: { position: hero },
      } as unknown as FrontierContext);
      spy.mockRestore();
      const p = scene.getObjectByName('Marcus')!;
      const g = scene.getObjectByName('PrisonEscort0')!;
      const feet = ['LeftBoot', 'RightBoot'].map((s) => p.getObjectByName(s)!);
      const pos = () => head.getWorldPosition(new Vector3());
      day.keyTakenAt = 15;
      day.unlockedAt = 16;
      if (covered) Object.assign(day, { coveredAt: 19.6 });
      const draw = (elapsed: number) => {
        sim.year.tick = 16 + Math.floor(elapsed);
        sim.alpha = elapsed % 1;
        cast.draw(45);
      };
      const side = g.children.find(
        (o) => o.position.x < -0.13 && o.position.y > 1.1 && o.position.y < 1.45,
      )!;
      const boots = ['LeftBoot', 'RightBoot'].map((name) => g.getObjectByName(name)!);
      const previous = [new Vector3(), new Vector3(), new Vector3()];
      const rear = scene.getObjectByName('PrisonEscort1')!;
      const rearArm = rear.children[g.children.indexOf(side)];
      let recovery = 0,
        reach = 0,
        peak = 0;
      for (let i = 0; i <= 324; i++) {
        draw(i / 60);
        if (i === 244) {
          recovery = side.rotation.z;
          expect(Math.abs(rearArm.rotation.z)).toBeLessThan(0.1);
        }
        if (i === 276) reach = side.rotation.z;
        if (i < (covered ? 215 : 301)) continue;
        const pose = [
          ...boots.map((b) => b.getWorldPosition(new Vector3())),
          side.localToWorld(new Vector3(0, -0.625, 0.084)),
        ];
        for (const [j, v] of pose.entries()) {
          if (i >= (covered ? 216 : 302)) peak = Math.max(peak, v.distanceTo(previous[j]));
          previous[j].copy(v);
        }
      }
      // The pursuit must decelerate through the last stride, even at the latest legal screen.
      expect(peak).toBeLessThan(0.08);
      if (covered) {
        // A close pass on either side makes the guard turn away. Pausing
        // alongside his shoulder must not keep adding roll to his chest.
        for (const sign of [-1, 1]) {
          const prev = hero.clone();
          hero.copy(g.position).add(new Vector3(0.67 * sign, 0, 0).applyQuaternion(g.quaternion));
          draw(5.4);
          const rotations = g.children.map((part) => part.quaternion.clone());
          draw(5.4);
          for (const [index, part] of g.children.entries())
            expect(part.quaternion.angleTo(rotations[index])).toBeLessThan(0.00001);
          hero.copy(prev);
        }
      }
      draw(6.1);
      if (covered) expect(recovery).toBeLessThan(side.rotation.z - 0.7);
      else expect(reach).toBeLessThan(side.rotation.z - 0.74);
      draw(10.42);
      const origin = p.position.clone(),
        upright = pos().y;
      const planted = feet.map((foot) => foot.getWorldPosition(new Vector3()));
      let drift = 0;
      for (let i = 1; i <= 90; i++) {
        draw(10.42 + i / 60);
        for (const [j, foot] of feet.entries()) {
          const current = foot.getWorldPosition(new Vector3());
          if (current.y < 0.0801 && planted[j].y < 0.0801)
            drift = Math.max(drift, current.distanceTo(planted[j]));
          planted[j].copy(current);
        }
      }
      expect(drift).toBeLessThan(0.001);
      expect(p.position.distanceTo(origin)).toBeLessThan(0.00001);
      if (covered) {
        expect(p.position.x).toBeCloseTo(-221.1);
        expect(Math.abs(p.rotation.y)).toBeLessThan(0.01);
        expect(Math.abs(pos().y - upright)).toBeLessThan(0.05);
      } else {
        expect(p.position.x).toBeCloseTo(-242);
        expect(p.rotation.y).toBeGreaterThan(2.6);
        const ducked = pos().y;
        expect(ducked).toBeLessThan(upright - 0.32);
        draw(12.47);
        expect(pos().y).toBeGreaterThan(ducked + 0.1);
        draw(13.25);
        const low = pos();
        draw(13.25);
        expect(pos().distanceTo(low)).toBeLessThan(0.001);
      }
    },
  );
