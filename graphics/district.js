import { sites, arteries } from './islandSites.js';
import { islandTowns } from './islandTowns.js';
import { height, outer, woodland, islandGround } from './islandGround.js';
import { workFor } from './districtWork.js';
import { clotheslines } from './lines.js';
import { reserve } from './rounds.js';
import { citizens } from './citizens.js';
import { blocks } from './blocks.js';
import { landscape } from './landscape.js';
import { districtMenu } from './districtMenu.js';
import { ground, plan, quays } from './ground.js';
import { pierHeight, sabrathaPort } from './sabrathaPort.js';
import { port } from './port.js';
import { shadeStreet } from './daylight.js';
export async function district(
  scene,
  mats,
  cargo,
  wave,
  moisture,
  pad,
  layout,
  player,
  cam,
  baked,
) {
  const towns = islandTowns(sites, height, arteries);
  Object.assign(layout, {
    height: (x, z) => pierHeight(x, z) ?? height(x, z),
    outer,
    woodland,
    islandPlots: towns.plots,
    islandRoads: [...arteries, ...towns.roads],
    markets: towns.markets,
  });
  layout.obstacles.push(...towns.plots);
  layout.index();
  reserve(layout);
  const terrain = islandGround(scene, mats, layout.islandRoads, moisture, towns.plots);
  const surface = ground(scene, mats, layout, moisture, baked.relief);
  const berths = quays(layout, workFor(player.root));
  const ships = port(scene, mats, cargo, wave, (tools) => {
    berths(tools);
    sabrathaPort(tools, layout);
  });
  const city = blocks(scene, mats, cargo, [...layout.plots, ...towns.plots]);
  const breeze = clotheslines(scene, layout.plots);
  const drying = clotheslines(
    scene,
    towns.plots.filter((p) => p.village === 'cloth-market'),
  );
  layout.index();
  const trees = landscape(scene, mats, cargo, layout);
  layout.index();
  const crowd = await citizens(scene, pad, layout, player, cam, mats, cargo);
  cargo.groundContacts(pad);
  const landscapeFrame = await terrain;
  await surface;
  const menu = districtMenu(layout, player, cam);
  shadeStreet(scene, { ...baked, region: plan(layout, true) }, mats.street, moisture);
  let previous = 0;
  return {
    crowd,
    menu,
    frame(t, conditions) {
      city(cam, t);
      landscapeFrame(cam, t);
      breeze(t);
      drying(t);
      trees(cam, t, player.root.position);
      ships?.(t);
      crowd.update(t, Math.max(0, Math.min(0.05, t - previous)), conditions);
      previous = t;
      menu(crowd.paused() || player.root.userData.riding);
    },
  };
}
