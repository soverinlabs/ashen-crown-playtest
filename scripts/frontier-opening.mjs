// Exercise both mandatory interactions before probing the street.
export async function reachStreet(page) {
  await page.locator('.ard-clasp-mark').click({ timeout: 90000 });
  await page.locator('.ard-copy-mark').click({ timeout: 90000 });
  await page.locator('.ard-look').waitFor({ timeout: 60000 });
}

export async function chooseHome(page) {
  if (!(await page.locator('.ard-look').isVisible())) await reachStreet(page);
  const task = page.locator('.ard-task');
  for (let i = 0; i < 3; ++i) await page.keyboard.press('t');
  await task.filter({ hasText: /Save Mum’s kitchen/ }).waitFor();
  // Steer around the rear of the pay wagon and approach the overturned cart.
  const keys = page.keyboard;
  await keys.down('a');
  try {
    await page.waitForFunction(() => {
      const { heading } = window.__FRONTIER__.commander;
      return Math.sin(heading) < -0.72 && Math.cos(heading) < 0;
    }, null, { timeout: 6000 });
  } finally {
    await keys.up('a');
  }
  await keys.down('w');
  try {
    await task.locator('.ard-act').filter({ hasText: /lift Livia/ }).waitFor({ timeout: 6000 });
  } finally {
    await keys.up('w');
  }
  await page.waitForTimeout(400);
  return task;
}
