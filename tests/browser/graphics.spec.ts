import { expect, test } from '@playwright/test';
import type { PerspectiveCamera, WebGLRenderer } from 'three';

test('waterfront starts, walks, releases controls and leaves saves alone', async ({ page }) => {
  test.setTimeout(75000);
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
  await page.goto('/graphics/?walk=harbour');
  await expect(page.locator('#hint')).toBeVisible({ timeout: 30000 });
  expect([...required]).toEqual([]);
  const z = () => page.evaluate(() => (window as Window & { walkZ: number }).walkZ);
  await expect(page.locator('#guide')).toBeHidden();
  const menu = page.locator('#moves > button');
  const joint = (name: string) =>
    page.evaluate((suffix) => {
      const player = (
        window as Window & { waterfront: import('three').Scene }
      ).waterfront.getObjectByName('Traveller')!;
      player.updateMatrixWorld(true);
      let position: number[] = [];
      player.traverse((b) => {
        if (b.type === 'Bone' && b.name.endsWith(suffix))
          position = b.matrixWorld.elements.slice(12, 15);
      });
      return position;
    }, name);
  const stand = await joint('Head');
  expect(stand).toHaveLength(3);
  await menu.click();
  await page.locator('[value=crouch]').click();
  await expect.poll(async () => (await joint('Head'))[1]).toBeLessThan(stand[1] - 0.2);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await joint('Head'))[1]).toBeGreaterThan(stand[1] - 0.08);
  const rest = await joint('RightHand');
  await page.keyboard.press('b');
  await expect.poll(async () => (await joint('RightHand'))[1]).toBeGreaterThan(rest[1] + 0.23);
  await page.keyboard.press('j');
  await expect(menu).toContainText('Stop punch');
  await expect(menu).toContainText('Actions');
  await page.keyboard.press('g');
  await expect(menu).toContainText('Stop dance');
  await page.waitForTimeout(450);
  expect(await z()).toBeCloseTo(9, 2);
  await page.keyboard.down('w');
  await expect.poll(z).toBeLessThan(8);
  await expect(menu).toContainText('Actions');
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
  const buy = page.getByRole('button', { name: /Buy an apple for 1 gold/ });
  await buy.click();
  await expect(page.locator('#handoff')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#handoff')).toHaveCount(0);
  await page.keyboard.press('e');
  await buy.click();
  await page.keyboard.down('e');
  await expect(page.locator('#handoff')).toHaveCount(0);
  await page.keyboard.up('e');
  await expect(page.locator('#reply')).toContainText('4 gold');
  await expect(page.locator('#reply')).toContainText('One gold, please');
  await page.keyboard.press('Escape');
  await expect(page.locator('#reply')).toBeHidden();
  await face(1.4, 19.65, -2.35);
  await expect(page.locator('#action')).toContainText('Feed Ash');
  await page.locator('#action').click();
  await expect(page.locator('#reply')).toContainText('Ash takes the apple');
  await expect(page.locator('#action')).toContainText('Pet Ash');
  expect(await page.evaluate(() => ({ ...localStorage }))).toEqual({
    'campaign-probe': 'unchanged',
  });
  const counter = async (x: number, z: number, label: string) => {
    await face(x, z, -Math.PI / 2);
    await expect(page.locator('#action')).toContainText(label);
    await page.keyboard.press('r');
  };
  const drag = async (label: RegExp, receipt: string) => {
    await page.getByRole('dialog').getByRole('button', { name: label }).click();
    await page.locator('#handoff-item').dragTo(page.locator('#handoff-target'));
    await expect(page.locator('#reply')).toContainText(receipt);
    await page.keyboard.press('Escape');
    await expect(page.locator('#reply')).toBeHidden();
  };
  await counter(1.5, 3, 'Talk or trade');
  await page.getByRole('button', { name: /Mark Jug seller/ }).click();
  await expect(page.locator('#guide')).toContainText('Jug seller');
  await counter(1.4, -17.8, 'Buy a jug');
  await drag(/Buy a jug/, '3 gold left');
  await expect(page.locator('#guide')).toContainText('Dockworker');
  await counter(1.5, 3, 'Talk or trade');
  await drag(/Sell a jug/, '5 gold left');
  await expect(page.locator('#guide')).toBeHidden();
  const site = page.locator('#site');
  await face(0, 26.9, Math.PI);
  await expect(site).toContainText('Sit down');
  await page.keyboard.press('e');
  await expect(site).toContainText('Stand up');
  await expect.poll(z).toBeGreaterThan(27.5);
  await page.waitForTimeout(1150);
  const seated = await joint('Hips');
  await site.click();
  await expect(site).toContainText('Sit down');
  expect((await joint('Hips'))[1]).toBeGreaterThan(seated[1] + 0.1);
  for (const [x, z, yaw] of [
    [0, -44.4, 0],
    [16.75, 19.6, Math.PI],
  ]) {
    await face(x, z, yaw);
    await expect(site).toContainText('Toss a pebble');
    await site.click();
    await expect(site).toBeHidden();
    await expect(site).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('district walk offers five leads and directions to Customs', async ({ page }) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    const events = new EventTarget();
    Object.assign(window, { __THREE_DEVTOOLS__: events });
    events.addEventListener('observe', (event) => {
      const renderer = (event as CustomEvent<WebGLRenderer>).detail;
      if (!('isWebGLRenderer' in renderer)) return;
      const render = renderer.render.bind(renderer);
      renderer.render = (scene, camera) => {
        render(scene, camera);
        if ((camera as PerspectiveCamera).isPerspectiveCamera && scene.getObjectByName('Traveller'))
          Object.assign(window, {
            lens: camera.position,
            actor: scene.getObjectByName('Traveller')!.position,
          });
      };
    });
  });
  await page.goto('/graphics/');
  await page.locator('#hint').waitFor({ state: 'visible', timeout: 75000 });
  await expect(page.getByLabel('Restart walk as').locator('option')).toHaveCount(5);
  await page.keyboard.press('g');
  await expect(page.locator('#moves button span').first()).toContainText(/stop dance/i);
  await page.waitForTimeout(800);
  await page.keyboard.down('w');
  await expect(page.locator('#moves button span').first()).toHaveText('Actions');
  await page.keyboard.up('w');
  await page.keyboard.press('Tab');
  const scale = page.locator('#atlas-tools small');
  await expect(scale).toHaveText('Island scale');
  await expect(page.locator('#atlas .places .pin')).toHaveCount(25);
  await page.getByRole('button', { name: 'Streets', exact: true }).click();
  await expect(scale).toHaveText('Street scale');
  await expect(page.locator('#street-sheet')).toBeVisible();
  await expect(page.locator('#street-sheet .hamlets:visible')).toHaveCount(3);
  await page.getByRole('button', { name: 'Aulon', exact: true }).click();
  await expect(page.locator('#street-sheet .lanes')).toBeVisible();
  await page.getByRole('button', { name: 'Find me', exact: true }).click();
  await expect(page.locator('#district-you')).toBeVisible();
  await page
    .locator('#district-menu nav button')
    .filter({ hasText: /Customs/i })
    .first()
    .click();
  await expect(page.locator('#district-controls [title="Clear route"]')).toBeVisible();
  await page.keyboard.press('Tab');
  const route = page.locator('#district-trace');
  await expect(route).toBeVisible();
  // The road bends around working yards between centres 700 m apart.
  const roadLength = await route.evaluate((el) => (el as SVGPolylineElement).getTotalLength());
  expect(roadLength).toBeGreaterThan(700);
  expect(roadLength).toBeLessThan(900);
  await page.getByRole('button', { name: 'South Docks', exact: true }).click();
  await expect(page.locator('#street-sheet .lanes')).toBeVisible();
  await expect(page.locator('#district-goal')).toBeInViewport();
  await page.getByRole('button', { name: 'Island', exact: true }).click();
  await expect(scale).toHaveText('Island scale');
  await expect(page.locator('#district-you')).toBeInViewport();
  await page.keyboard.press('Escape');
  const pose = () =>
    page.evaluate(() => {
      const { lens, actor } = window as unknown as Record<
        'lens' | 'actor',
        { x: number; y: number; z: number }
      >;
      return { x: lens.x, y: lens.y, z: lens.z, actor: [actor.x, actor.z] };
    });
  const initial = await pose();
  await page.keyboard.press('v');
  const survey = page.locator('#survey');
  await expect(survey).toBeVisible();
  await survey.locator('nav').getByText('Island').click();
  await expect.poll(async () => (await pose()).y).toBeGreaterThan(4500);
  const island = page.locator('svg[aria-label="Ardea"]');
  await expect(island).toBeVisible();
  await expect(island.locator('image').last()).toHaveAttribute('href', /atlas-flight/);
  expect((await pose()).actor).toEqual(initial.actor);
  await island.getByText('Orestis').click();
  await expect.poll(async () => (await pose()).z).toBeLessThan(-2100);
  await expect.poll(async () => (await pose()).y).toBeLessThan(35);
  await expect(survey.getByText('Walk here')).toBeVisible();
  expect((await pose()).actor).toEqual(initial.actor);
  await survey.locator('nav').getByText('West').click();
  for (const name of ['Tarentum', 'Olive Groves', 'Grain Exchange', 'Potters’ Quarter']) {
    await expect(survey.locator('.live-pin').getByText(name)).toBeInViewport();
  }
  await survey.locator('.live-pin').getByText('Tarentum').click();
  await expect.poll(async () => (await pose()).x).toBeLessThan(-2450);
  await expect.poll(async () => (await pose()).y).toBeLessThan(65);
  expect((await pose()).actor).toEqual(initial.actor);
  await survey.locator('nav').getByText('Region').click();
  await expect.poll(async () => (await pose()).y).toBeGreaterThan(900);
  await survey.locator('.live-pin').getByText('South Docks').click();
  await expect.poll(async () => (await pose()).z).toBeGreaterThan(460);
  await expect.poll(async () => (await pose()).y).toBeLessThan(100);
  await page.mouse.move(400, 300);
  await page.mouse.wheel(0, -150);
  await expect.poll(async () => (await pose()).y).toBeLessThan(65);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -500);
  await expect(survey.getByRole('button', { name: 'Move closer' })).toBeDisabled();
  await expect.poll(async () => (await pose()).y).toBeCloseTo(19.25, 0);
  await page.keyboard.press('Equal');
  await expect(survey).toBeVisible();
  const port = await pose();
  await page.keyboard.down('d');
  await expect.poll(async () => (await pose()).x).toBeGreaterThan(port.x + 2);
  await page.keyboard.up('d');
  await page.keyboard.press('e');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect((await pose()).actor).toEqual(initial.actor);
  await page.keyboard.press('Escape');
  await expect(survey).toBeHidden();
  await expect(page.locator('#district-controls [title="Clear route"]')).toBeVisible();
  const restored = await pose();
  expect(restored.actor).toEqual(initial.actor);
  expect(restored.z).toBeCloseTo(initial.z, 1);
  expect(restored.y).toBeCloseTo(initial.y, 1);
  await page.keyboard.press('v');
  await survey.locator('nav').getByText('Island').click();
  await island.getByText('Epidaurus').click();
  await survey.getByText('Walk here').click();
  await expect(survey).toBeHidden();
  const landed = await pose();
  expect(landed.actor[0]).toBeGreaterThan(1800);
  await page.keyboard.down('w');
  await expect.poll(async () => (await pose()).actor[1]).toBeLessThan(landed.actor[1] - 0.6);
  await page.keyboard.up('w');
  expect(errors).toEqual([]);
});
