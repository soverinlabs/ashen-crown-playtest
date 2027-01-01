const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    const out = process.argv[3] || 'rts-review';
    fs.mkdirSync(out, { recursive: true });
    const errors = [];
    p.on('pageerror', (e) => {
      console.error(e);
      errors.push(e.message);
    });
    const shot = async (name) => {
      await p.waitForTimeout(1250);
      await p.screenshot({ path: out + '/' + name + '.jpg', quality: 93 });
      console.log(
        name,
        await p
          .locator('body')
          .innerText()
          .then((s) => s.slice(0, 170)),
      );
    };
    const scroll = async (delta) => {
      await p.mouse.move(640, 400);
      await p.mouse.wheel(0, delta);
    };
    const route = p.getByRole('button', { name: /Set walking route/ });
    const nav = p.locator('#survey nav');
    const press = (name) => nav.getByRole('button', { name, exact: true }).click();
    await p.goto(
      (process.argv[2] || 'http://localhost:5994/graphics/') + '?place=sabratha&as=Darian&view=rts',
    );
    await p.locator('#load').waitFor({ state: 'detached', timeout: 95000 });
    await shot('01-start');
    await scroll(-320);
    await shot('02-street');
    await p.locator('#district-controls').waitFor({ timeout: 4000 });
    await p.keyboard.down('w');
    await p.waitForTimeout(1400);
    await p.keyboard.up('w');
    await p.keyboard.press('v');
    await shot('03-walk');
    assert(await p.locator('#district-controls').isVisible());
    await scroll(300);
    await shot('04-return');
    await press('Island');
    await p.waitForTimeout(1400);
    await shot('05-island');
    assert(!(await route.isVisible()));
    await press('Aulon');
    await p.waitForTimeout(1400);
    await shot('06-aulon');
    await press('Move closer');
    await p.waitForTimeout(600);
    await press('Move closer');
    await shot('07-town');
    assert(await route.isVisible());
    await scroll(-320);
    await p.waitForTimeout(950);
    assert(await nav.isVisible());
    await press('Find hero');
    await p.waitForTimeout(2300);
    await scroll(-320);
    await p.waitForTimeout(1900);
    await shot('08-street');
    assert(!(await nav.isVisible()));
    await scroll(300);
    await shot('09-return');
    await press('Sabratha');
    await p.waitForTimeout(1400);
    await shot('10-desert');
    await press('Freight pier');
    await p.waitForTimeout(2100);
    await shot('10-pier');
    await route.click({ timeout: 5000 });
    await shot('11-route');
    await p.waitForTimeout(1100);
    await scroll(-320);
    await p.waitForTimeout(2000);
    await shot('12-guide');
    const text = await p.locator('#district-controls b').innerText();
    assert.match(text, /Sabratha freight pier · [23][0-9]{2} m/);
    await scroll(300);
    await p.waitForTimeout(1400);
    await press('Harbour orders');
    await scroll(-320);
    await shot('13-orders');
    assert(await nav.isVisible());
    await Promise.all([
      p.waitForEvent('framenavigated'),
      p.getByText('Pay guards first', { exact: false }).click(),
    ]);
    await p.locator('#load').waitFor({ state: 'detached', timeout: 95000 });
    await shot('14-strike');
    assert(p.url().includes('economy=crisis'));
    await press('Harbour orders');
    await shot('15-unpaid');
    assert((await p.locator('#district-title').textContent()).includes('Unpaid crews'));
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
