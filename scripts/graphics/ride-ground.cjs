const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
    p.on('pageerror', console.error);
    await p.goto(new URL('/graphics/?capture=1&as=Cassian', process.argv[2]).href);
    await p.waitForFunction(() => window.ready, null, { timeout: 120000 });
    console.log(
      await p.evaluate(async () => {
        const { berths } = await import('/graphics/boarding.js'),
          { move, axis, clusters } = await import('/graphics/corridor.js'),
          { sites } = await import('/graphics/islandSites.js');
        const pos = player.root.position,
          btn = document.querySelector('#ride'),
          log = [];
        let t = 0;
        function advance(n, z = 0) {
          for (let i = 0; i < n; i++) follow(1 / 60, (t += 1 / 60), 0, z / 60);
        }
        function place(x, z) {
          pos.set(x, layout.height(x, z), z);
          player.root.rotation.y = Math.PI;
          cam.rotation.set(-0.25, 0, 0, 'YXZ');
          advance(1);
        }
        place(...berths[0]);
        btn.click();
        if (!btn.textContent.includes('Return to land')) throw Error('Ship');
        for (const [name, x, z] of [
          ['Aulon', 42, -37],
          ['port', ...move(-44, 84)],
          ['road', axis(clusters[1]), clusters[1]],
          ...sites.map((s) => [s.name, s.x, s.z]),
        ]) {
          place(x, z);
          if (!layout.open(x, z)) throw Error(name + ' is closed');
          btn.click();
          advance(200);
          if (!btn.textContent.includes('Dismount')) throw Error(name + ' ' + btn.textContent);
          advance(90, -14);
          const end = pos.z;
          advance(45, 6.4);
          if (!layout.open(pos.x, pos.z) || pos.z <= end || end >= z)
            throw Error(name + ' failed ' + [end, z, pos.z]);
          log.push([name, Math.round(z - end), +(pos.z - end).toFixed(2)]);
          btn.click();
          advance(70);
          if (follow.ride.active()) throw Error(name + ' blocked dismount');
        }
        return log;
      }),
    );
  } finally {
    await b.close();
  }
})();
