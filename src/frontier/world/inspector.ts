import type { Group } from 'three/webgpu';
import { part } from '../ride/actor';
import { actor } from './seizure';

// The army inspector wears the same ivory-and-gold sleeve at both postings.
// Raise that sleeve to answer the rider, then again to halt the jailer.
export function armyInspector(head?: Group) {
  const man = actor(0xc12b20, 0xb46f48, true, false, 'escort', head);
  part(man.hand, (b) => {
    b.rod(0xffecbb, [0, -0.13, 0], [0, -0.274, 0], 0.115, 0.1, 14);
    for (const y of [-0.13, -0.266])
      b.rod(0xf8ac28, [0, y, 0], [0, y - 0.024, 0], 0.119, 0.116, 14);
  }).name = 'InspectorBand';
  return man;
}
