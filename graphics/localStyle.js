import { clusters, end, start, west } from './corridor.js';
import { westSites, westernNames } from './westGeo.js';

// Local linen colours and dominant tree mesh in sheltered stands.
// Use the existing fitted clothes and instanced crowns.
const styles = {
  olive: [0x869348, 2],
  grain: [0xd2a549, 3],
  potters: [0xb05c38, 0],
  tarentum: [0x457d93, 0],
  crossing: [0x925e40, 1],
  inlet: [0x439480, 3],
  woodland: [0x668051, 0],
  aulon: [0x954853, 0],
  orchard: [0x779447, 2],
  saw: [0xaf7845, 1],
  vines: [0x884867, 3],
  docks: [0x44769c, 0],
};
for (const [name, [trim, tree]] of Object.entries(styles))
  styles[name] = Object.freeze({ name, trim, tree });

export function localStyle(x, z) {
  if (x > west(z)) {
    if (z <= start) return styles.aulon;
    if (z >= end) return styles.docks;
    if (z < (clusters[0] + clusters[1]) / 2) return styles.orchard;
    return z < (clusters[1] + clusters[2]) / 2 ? styles.saw : styles.vines;
  }
  let nearest = Infinity,
    style = styles.woodland;
  for (let i = 0; i < westSites.length; i++) {
    const [, a, b] = westSites[i],
      d = (x - a) ** 2 + (z - b) ** 2;
    const name = westernNames[i];
    if (d < nearest && d < (name === 'tarentum' ? 320 : 205) ** 2) {
      nearest = d;
      style = styles[name];
    }
  }
  return style;
}
