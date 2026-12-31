import { expect, test } from '@playwright/test';
import type { PerspectiveCamera, WebGLRenderer } from 'three';

test('waterfront starts, walks, releases controls and leaves saves alone', async ({ page }) => {
  const errors: string[] = [];
  const required = new Set([
    'barrel.glb',
    'crate.glb',
    'bucket.glb',
    'pavement.png',
    'skyfield.png',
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
          Object.assign(window, { walkZ: camera.position.z });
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
  expect(errors).toEqual([]);
});
