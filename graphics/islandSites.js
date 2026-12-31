import { surveyPoint, westRoads } from './westGeo.js';
import routes from '../docs/island-routes.json' with { type: 'json' };

// Survey coordinates, local occupation, cloth dye and dominant crown.
const towns = [
  ['Naupactos', 249, 341, 'Fishing port', 0x368588, 0],
  ['Orestis', 427, 165, 'Mountain mines', 0x875338, 1],
  ['Epidaurus', 824, 341, 'Spring orchards', 0x778741, 2],
  ['Sabratha', 880, 403, 'Caravan yards', 0xb96c39, 3],
  ['Salt pans', 175, 144, 'Salt drying', 0x61888d, 2],
  ['Grain market', 351, 325, 'Grain exchange', 0xc79640, 3],
  ['North pass', 679, 205, 'Mountain patrol', 0x666e81, 1],
  ['Beacon hill', 881, 158, 'Watch fires', 0x9f4936, 1],
  ['West landing', 775, 445, 'Freight', 0x487887, 0],
  ['Hill church', 260, 243, 'Pilgrims', 0x744f75, 1],
  ['Parish farms', 328.6, 317.3, 'Farming', 0x859451, 3],
  ['Cloth market', 745, 375, 'Weaving', 0x923759, 2],
  ['Shipyards', 820, 386, 'Shipbuilding', 0x386883, 0],
  ['Horse market', 866, 471, 'Horses', 0xb67239, 3],
  ['Ferry port', 734, 514, 'Ferries', 0x40817c, 0],
  ['Riverside church', 638, 428, 'Pilgrims', 0x715081, 2],
  ['Sheep market', 372, 246, 'Shepherds', 0x82754e, 3],
  ['Salt warehouses', 137, 212, 'Salt shipping', 0x638b92, 0],
  ['Abbey fields', 229, 207, 'Farming', 0x727e4b, 2],
];
export const sites = towns.map(([name, u, v, trade, trim, tree], i) => {
  const [x, z] = surveyPoint(u, v);
  return Object.freeze({
    name,
    u,
    v,
    x,
    z,
    trade,
    trim,
    tree,
    id: name.toLowerCase().replaceAll(' ', '-'),
    major: i < 4,
  });
});
// In walking order. Site indices also key resident identities, so never reorder towns.
export const eastRoad = ['riverside-church', 'cloth-market', 'epidaurus'].map((id) =>
  sites.find((s) => s.id === id),
);
export const arteries = routes.roads.flatMap((points, id) =>
  id === 22 || westRoads.some((road) => road.id === id)
    ? []
    : [{ id, width: id < 12 ? 5.4 : 4.2, points: points.map(([u, v]) => surveyPoint(u, v)) }],
);

// The survey leaves a gap under the high-road junction symbol.
// Continue the physical track through it so planting and the map agree.
arteries.find((r) => r.id === 7).points.push(arteries.find((r) => r.id === 8).points[0]);

// The shipping channel separates the textile road from the shipyards.
// Both the navigation graph and the deck take their landings from this line.
export const crossing = [
  [1696, -504],
  [1752, -448],
];
arteries.push({
  id: routes.roads.length,
  width: 5.2,
  points: [
    arteries.find((r) => r.id === 49).points.at(-1),
    [1276, -530],
    [1322, -550],
    [1397, -538],
    [1486, -526],
    [1560, -540],
    [1628, -540],
    [1676, -524],
    ...crossing,
    [1777, -440],
    arteries.find((r) => r.id === 23).points.at(-1),
  ],
});

// The old northern market lane carries freight down to the deep-water berth.
arteries.push({
  id: routes.roads.length + 1,
  width: 5.6,
  points: [
    [2295, -399],
    [2270, -438],
    [2220, -490],
    [2216, -554],
  ],
});
