import { expect, it } from 'vitest';
import { Scene } from 'three/webgpu';
import { harborOperation } from '../src/frontier/world/harbor-operation';
import type { FrontierContext } from '../src/frontier/types';
import { newHarbor, stepHarbor } from '../src/sim/harbor-operation';
import { newPayroll } from '../src/sim/payroll';
import { newRoute } from '../src/sim/route-operation';
import { newSignal } from '../src/sim/south-hollow';

it.each([
  ['quay', 'Watch'],
  ['quay', 'Army'],
  ['signal', 'Watch'],
  ['signal', 'Army'],
])('holds the %s with the %s and yields the losing line clear of civilians', (site, winner) => {
  const scene = new Scene();
  const draw = harborOperation({ scene } as unknown as FrontierContext);
  const route = newRoute({ ...newPayroll('expose', 4), load: 'evidence' });
  route.result = 'watch';
  route.pass = 'escort';
  const h = newHarbor({ ...newSignal(route), outcome: 'both' }, true);
  stepHarbor(h, 20, site === 'quay' ? 'KeyE' : 'KeyF');
  draw(h, 3);
  stepHarbor(h, 20, 'KeyF');
  draw(h, 0);
  expect(h.secured).toBe(site);
  const root = scene.getObjectByName('HarborBerth')!;
  const troops = root.children.filter((n) => n.visible && /^(Army|Watch)Unit/.test(n.name));
  const party = ['HarborParent', 'HarborChild', 'HarborPrisoner', 'HarborMarcus'].map((name) =>
    root.getObjectByName(name)!,
  );
  const start = troops.map((n) => n.position.clone());
  stepHarbor(h, 0, winner === 'Army' ? 'KeyF' : 'KeyE');
  expect(h.city).toBe(winner);
  let gap = Infinity;
  for (let i = 0; i < 90; i++) {
    draw(h, 1 / 30);
    for (const n of troops)
      for (const civilian of party)
        if (civilian.visible) gap = Math.min(gap, n.position.distanceTo(civilian.position));
    if (i === 0)
      troops.forEach((n, j) => expect(n.position.distanceTo(start[j])).toBeLessThan(0.1));
  }
  expect(gap).toBeGreaterThan(0.75);
  troops.forEach((n, j) => {
    const distance = n.position.distanceTo(start[j]);
    if (n.name.startsWith(winner)) expect(distance).toBeLessThan(0.01);
    else expect(distance).toBeGreaterThan(1.5);
    expect(n.position.x).toBeLessThan(-4.6);
    expect(n.position.z).toBeLessThan(-80.8);
  });
});
