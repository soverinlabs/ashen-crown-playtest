const { chromium } = require('playwright');
const fs = require('fs');
const mode = process.argv[2] || 'a';
(async () => {
  const b = await chromium.launch({ channel: 'chrome' });
  try {
    const p = await b.newPage({ viewport: { width: 1400, height: 875 } });
    p.on('pageerror', (e) => console.log(e.stack));
    p.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 1500));
    });
    p.on('response', (r) => {
      if (r.status() >= 400) console.log(r.url(), r.status());
    });
    await p.goto('http://127.0.0.1:5960/graphics/?capture');
    await p.waitForFunction(() => window.ready, null, { timeout: 90000 });
    {
      const f = fs.openSync(mode + '.bin', 'w');
      await p.exposeFunction('writePart', (a) => fs.writeSync(f, Buffer.from(a, 'base64')));
      await p.evaluate(async () => {
        const { dx, dz, end, start } = await import('/graphics/corridor.js');
        cam.position.set(0, 1.66, 9);
        cam.rotation.set(-0.06, -0.49, 0, 'YXZ');
        draw(6, true);
        let data = new Float32Array(9 * 120000),
          i = 0;
        const flush = async () => {
          const raw = new Uint8Array(data.buffer, 0, 4 * i);
          let a = '';
          for (let j = 0; j < raw.length; j += 16384)
            a += String.fromCharCode(...raw.subarray(j, j + 16384));
          await window.writePart(btoa(a));
          i = 0;
        };
        const meshes = [];
        scene.updateMatrixWorld(true);
        const buildings = scene.getObjectByName('Aulon and South Docks');
        if (!buildings?.children.length) throw Error('Missing district');
        for (const block of buildings.children)
          block.children[0].traverse((o) => {
            if (o.isMesh && !o.material.transparent && !o.material.alphaTest) meshes.push(o);
          });
        for (const group of scene.children)
          if (group.name === 'Regional piers' || group.name.includes('Market'))
            group.traverse((o) => {
              if (o.isMesh && !o.material.transparent && !o.material.alphaTest) meshes.push(o);
            });
        const v = cam.position.clone(),
          mat = cam.matrix.clone();
        for (const o of meshes) {
          const g = o.geometry,
            pos = g.attributes.position,
            idx = g.index;
          if (!pos) continue;
          for (let n = 0; n < (o.isInstancedMesh ? o.count : 1); n++) {
            if (o.isInstancedMesh) {
              o.getMatrixAt(n, mat);
              mat.premultiply(o.matrixWorld);
            } else mat.copy(o.matrixWorld);
            for (let j = 0; j + 2 < (idx ? idx.count : pos.count); j += 3) {
              v.fromBufferAttribute(pos, idx ? idx.getX(j) : j).applyMatrix4(mat);
              // The port occupies the lower slice of the shared city texture.
              if (v.z > start + 16 && v.z < end - 16) continue;
              const tx = v.z > end - 16 ? dx : 0,
                tz = v.z > end - 16 ? dz : 0;
              if (Math.abs(v.x - tx) > 128 || Math.abs(v.z - tz) > 128 || v.y > 32) continue;
              for (let k = 0; k < 3; k++) {
                if (k) v.fromBufferAttribute(pos, idx ? idx.getX(j + k) : j + k).applyMatrix4(mat);
                data[i++] = v.x - tx;
                data[i++] = v.y;
                data[i++] = v.z - tz;
              }
              if (i === data.length) await flush();
            }
          }
        }
        if (i) await flush();
      });
      fs.closeSync(f);
      console.log('triangles', fs.statSync(mode + '.bin').size / 36);
    }
  } catch (error) {
    process.exitCode = 1;
    throw error;
  } finally {
    setTimeout(() => process.exit(process.exitCode ?? 0), 3000).unref();
    await Promise.race([b.close(), new Promise((resolve) => setTimeout(resolve, 2500))]);
  }
})();
