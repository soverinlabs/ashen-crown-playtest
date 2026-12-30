import curves from './attention.json';
// Apply after the base pose. Only turn the chest when hands are free.
export function notice(actor) {
  const joints = {},
    lids = [];
  actor.traverse((o) => {
    if (o.isBone) joints[o.name.replace(/^mixamorig:?/, '')] = o;
    const index = o.morphTargetDictionary?.Blink;
    if (index !== undefined) lids.push([o.morphTargetInfluences, index]);
  });
  const geo = actor.getObjectByName('Eyes').geometry,
    pos = geo.attributes.position,
    rest = pos.array.slice();
  const box = geo.boundingBox,
    cx = box.max.x - (box.max.y - box.min.y) * 0.5,
    cz = (box.min.z + box.max.z) * 0.5;
  let last = 0;
  return (time, side = 1, free = true) => {
    const f = Math.max(0, Math.min(210, time * 60)),
      i = Math.min(209, Math.floor(f));
    const read = (a) => a[i] + (a[i + 1] - a[i]) * (f - i);
    const turn = read(curves.head) * side,
      nod = read(curves.nod);
    if (free) joints.Spine2.rotateY(0.094 * read(curves.chest) * side);
    joints.Neck.rotateY(0.14 * turn);
    joints.Head.rotateY(0.31 * turn);
    joints.Head.rotateX(0.113 * nod);
    const blink = read(curves.blink);
    for (const [weights, index] of lids) weights[index] = Math.max(weights[index], blink);
    const gaze = read(curves.gaze) * side * 0.24;
    if (last !== gaze) {
      const c = Math.cos(gaze),
        s = Math.sin(gaze);
      for (let k = 0; k < rest.length; k += 3) {
        const pivot = Math.sign(rest[k]) * cx,
          x = rest[k] - pivot,
          z = rest[k + 2] - cz;
        pos.array[k] = pivot + c * x + s * z;
        pos.array[k + 2] = cz + c * z - s * x;
      }
      pos.needsUpdate = true;
      last = gaze;
    }
    actor.updateMatrixWorld(true);
  };
}
