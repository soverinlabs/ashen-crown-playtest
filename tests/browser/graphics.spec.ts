import { expect, test } from '@playwright/test';
import type { PerspectiveCamera, WebGLRenderer } from 'three';

test('waterfront starts, walks, releases controls and leaves saves alone', async ({ page }) => {
  const errors: string[] = [];
  const required = new Set([
    'mare.glb',
    'barrel.glb',
    'crate.glb',
    'bucket.glb',
    'pavement.png',
    'skyfield.png',
    'clearance.png',
    'relief.webp',
  ]);
  page.on('response', (response) => {
    if (response.ok()) required.delete(new URL(response.url()).pathname.split('/').pop()!);
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem('campaign-probe', 'unchanged');
    const events = new EventTarget();
    Object.assign(window, { __THREE_DEVTOOLS__: events });
    events.addEventListener('observe', (event) => {
      const renderer = (event as CustomEvent<WebGLRenderer>).detail;
      if (!('isWebGLRenderer' in renderer)) return;
      const render = renderer.render.bind(renderer);
      renderer.render = (scene, camera) => {
        render(scene, camera);
        if ((camera as PerspectiveCamera).isPerspectiveCamera)
          Object.assign(window, {
            walkZ: scene.getObjectByName('Traveller')?.position.z,
            walkCamera: camera,
            waterfront: scene,
          });
      };
    });
  });
  await page.goto('/graphics/');
  await expect(page.locator('#hint')).toBeVisible({ timeout: 30000 });
  expect([...required]).toEqual([]);
  const z = () => page.evaluate(() => (window as Window & { walkZ: number }).walkZ);
  await page.keyboard.down('w');
  await expect.poll(z).toBeLessThan(8);
  await page.keyboard.up('w');
  await page.waitForTimeout(100);
  const stopped = await z();
  await page.waitForTimeout(300);
  expect(await z()).toBeCloseTo(stopped, 2);
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({
    'campaign-probe': 'unchanged',
  });
  // Place the camera at the fruit counter, then at the orchard hitch.
  const face = (x: number, z: number, yaw: number) =>
    page.evaluate(
      ([x, z, yaw]) => {
        const { walkCamera, waterfront } = window as Window & {
          walkCamera: PerspectiveCamera;
          waterfront: import('three').Scene;
        };
        const player = waterfront.getObjectByName('Traveller')!;
        player.position.set(x, 0, z);
        player.rotation.y = yaw + Math.PI;
        walkCamera.rotation.set(-0.13, yaw, 0);
      },
      [x, z, yaw],
    );
  expect(
    await page.evaluate(() => {
      let covers = 0;
      (window as Window & { waterfront: import('three').Scene }).waterfront.traverse((o) => {
        if (o.name === 'Dry bilge' && o.parent?.name === 'Tender') covers++;
      });
      return covers;
    }),
  ).toBe(2);
  await face(0, -23.8, -Math.PI / 2);
  await page.keyboard.down('w');
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as Window & { waterfront: import('three').Scene }).waterfront.getObjectByName(
            'Traveller',
          )!.position.x,
      ),
    )
    .toBeGreaterThan(2);
  await page.keyboard.up('w');
  await face(-1.4, 5.2, Math.PI / 2);
  await expect(page.locator('#action')).toContainText('Buy an apple');
  await page.keyboard.press('e');
  await expect(page.locator('#reply')).toContainText('4 pennies');
  await face(1.4, 19.65, -2.35);
  await expect(page.locator('#action')).toContainText('Feed Ash');
  await page.locator('#action').click();
  await expect(page.locator('#reply')).toContainText('Ash takes the apple');
  await expect(page.locator('#action')).toContainText('Pet Ash');
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({
    'campaign-probe': 'unchanged',
  });
  expect(errors).toEqual([]);
});
