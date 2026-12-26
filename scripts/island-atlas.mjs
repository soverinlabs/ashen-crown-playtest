// Run from the repository root with node scripts/island-atlas.mjs and Python with numpy, scipy and Pillow.
import { createServer } from 'vite';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
const vite = await createServer({
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  cacheDir: 'artifacts/atlas/cache',
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
});
try {
  const { Island, lots, yards, habitat, settlements, woodland, tile } = await vite.ssrLoadModule(
    '/src/frontier/world/island.ts',
  );
  const { buildingModel, buildingIndex, dyeRoof, roofVariant, modelCount } =
    await vite.ssrLoadModule('/src/frontier/world/buildings.ts');
  const { noise } = await vite.ssrLoadModule('/src/frontier/world/paint.ts');
  const data = gunzipSync(readFileSync('src/frontier/world/island.bin'));
  const field = new Island(new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2));
  const { valleyGrid } = await vite.ssrLoadModule('/src/frontier/world/valley.ts');
  const { floor: ground } = valleyGrid(field);
  const meshes = Array.from({ length: modelCount }, (_, i) => buildingModel(i).geometry);
  const variants = new Map();
  const models = [];
  // Match the material on each roof, sharing one mesh per variant.
  function atlasModel(b, site) {
    const index = buildingIndex(b, site.id, site.span);
    const g = meshes[index];
    const { roofFinish, finishMask } = g.attributes;
    const zone = habitat(b.u, b.v, b.y);
    const finish = noise(b.u * 0.23, b.v * 0.23);
    const variant = roofVariant(finish);
    const key = roofFinish ? index + '/' + zone + '/' + variant : index;
    if (variants.has(key)) return variants.get(key);
    const colors = [...g.attributes.color.array];
    if (roofFinish) {
      dyeRoof(roofFinish, 0, b.style, zone, finish);
      for (let i = 0; i < colors.length; i++)
        colors[i] *= 1 + (roofFinish.array[i % 3] - 1) * finishMask.getX(Math.floor(i / 3));
    }
    variants.set(key, models.length);
    models.push({
      points: [...g.attributes.position.array],
      colors,
      faces: [...g.index.array],
    });
    return variants.get(key);
  }
  const courts = [];
  const homes = settlements.flatMap((site) => {
    const plan = lots(field, site, ground);
    for (const yard of yards(field, site.id, plan, ground))
      courts.push({ ...yard, palm: habitat(yard.x, yard.z, yard.y) === 'desert' });
    return plan.map((b) => ({ ...b, model: atlasModel(b, site) }));
  });
  if (!courts.some((y) => y.shade) || homes.some((b) => !models[b.model]))
    throw new Error('Missing district geometry');
  console.log(courts.length, 'courts', courts.filter((y) => y.shade).length, 'shaded');
  const trees = [];
  const woods = settlements.map(({ x, z, span }) => ({ x, z, r: span * 15 + 12 }));
  function tree(x, z, y, h) {
    trees.push([Math.round(x), Math.round(z), Math.round(h)]);
  }
  for (let i = -29; i < 30; i++)
    for (let j = -19; j < 15; j++) {
      const near = woods.filter(
        (p) => Math.abs(p.x - i * tile) < 370 && Math.abs(p.z - j * tile) < 370,
      );
      woodland(field, i, j, near, ground, tree);
    }
  console.log(homes.length, 'roofs', trees.length, 'trees', field.streets.size, 'streets');
  execFileSync(process.env.PYTHON || 'python3', ['scripts/island-atlas.py'], {
    input: JSON.stringify({
      models,
      courts,
      homes,
      trees,
      roads: field.routes,
      streets: [...field.streets],
    }),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
} finally {
  await vite.close();
}
