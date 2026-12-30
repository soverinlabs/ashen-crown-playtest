// Proposed occupations. The first three have direct examples in v6.
export const jobs = [
  ['Farmer', 'straw', 'grain scoop', 'check a sack seam'],
  ['Captain', 'cap', 'dispatch case', 'signal a halt'],
  ['Priest', 'hood', 'parish register', 'turn a page'],
  ['Dockworker', 'wrap', 'rope', 'pay out line'],
  ['Sailor', 'cap', 'coil', 'pull a rope'],
  ['Ship captain', 'cap', 'chart', 'check bearings'],
  ['Fisher', 'straw', 'net', 'mend a knot'],
  ['Shipwright', 'wrap', 'mallet', 'fit a plank'],
  ['Warehouse keeper', 'cap', 'keys', 'work a lock'],
  ['Merchant', 'hood', 'purse', 'weigh silver'],
  ['Market vendor', 'wrap', 'basket', 'lift produce'],
  ['Miller', 'cap', 'flour scoop', 'fill a sack'],
  ['Baker', 'wrap', 'wooden paddle', 'slide a loaf'],
  ['Cart driver', 'straw', 'reins', 'brace on a turn'],
  ['Stable worker', 'wrap', 'brush', 'brush a horse'],
  ['Road guard', 'cap', 'spear', 'step aside'],
  ['Soldier', 'cap', 'shield', 'shift weight'],
  ['Messenger', 'hood', 'satchel', 'pass a letter'],
  ['Court clerk', 'cap', 'ledger', 'record a vote'],
  ['Tax collector', 'hood', 'scales', 'count coins'],
  ['Healer', 'wrap', 'bandages', 'wrap a wrist'],
  ['Carpenter', 'cap', 'plane', 'smooth a board'],
  ['Blacksmith', 'wrap', 'tongs', 'clamp a tool'],
  ['Weaver', 'hood', 'shuttle', 'draw thread'],
  ['Shepherd', 'straw', 'staff', 'plant a staff'],
];
export function resident(job, place, id) {
  let h = 2166136261;
  for (const c of JSON.stringify([job, place, id])) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let town = 2166136261;
  for (const c of JSON.stringify([job, place]))
    town = Math.imul(town ^ c.charCodeAt(0), 16777619) >>> 0;
  const rand = () => (h = (Math.imul(h, 1664525) + 1013904223) >>> 0) / 4294967296;
  const [name, hat, prop, action] = jobs[job];
  return {
    name,
    hat,
    prop,
    action,
    face: ((town % 5) + id * (1 + ((town >>> 8) % 4))) % 5,
    height: 0.93 + rand() * 0.145,
    width: 0.89 + rand() * 0.21,
    shade: Math.floor(rand() * 8),
    phase: rand(),
    wear: rand(),
    tilt: rand() * 0.22 - 0.11,
  };
}
