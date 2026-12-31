// Preview trades last for this walk only. One purchase per counter.
export function visits(player, cast, horses, touch) {
  const action = document.querySelector('#action'),
    note = document.querySelector('#reply');
  const stock = new Map([
    [30, 'an apple'],
    [31, 'a loaf'],
    [28, 'a cup'],
    [34, 'oats'],
    [32, 'a jug'],
  ]);
  const pack = new Set(),
    served = new Set();
  const actors = cast
    .map(({ m }) => ({ root: m.root, id: m.person.id, motion: m.motion }))
    .concat(horses);
  const errands = {
    5: '“I check the gate and the quay. Keep an eye on the tide.”',
    7: '“We broke two cups at supper. I need replacements from the market.”',
    9: '“The tide is turning. Help me watch that mooring.”',
    10: '“Exports go to the far trestle. I bring the ship’s cargo back.”',
    11: '“The miller needs this before the next ship leaves.”',
    18: '“These nets need mending before we sail.”',
    26: '“I’m checking the catch and the fruit shipment.”',
    35: '“I’m checking how much grain each household needs.”',
    43: '“The horses by the orchard love apples. Try the fruit stall.”',
    47: '“I watch the lane between the houses. The fountain is past the arch.”',
    51: '“I take the orders from the stable to the baker.”',
    53: '“I carry letters between these houses.”',
    62: '“Bread and cups for the sick. Both stalls are here.”',
  };
  let target,
    until = 0,
    time = 0,
    coins = 5;
  function use() {
    if (!target || time < until) return;
    let line;
    if (target.update) {
      const feed = pack.has('an apple') ? 'an apple' : pack.has('oats') ? 'oats' : null;
      if (feed) pack.delete(feed);
      target.start = time;
      line = feed
        ? target.name + ' takes the ' + (feed === 'oats' ? 'oats' : 'apple') + '.'
        : target.name + ' leans in.';
    } else if (stock.has(target.id)) {
      const item = stock.get(target.id);
      served.add(target.id);
      pack.add(item);
      line =
        'Bought ' + item + ' · ' + --coins + ' ' + (coins === 1 ? 'penny' : 'pennies') + ' left';
    } else if (pack.delete('a loaf')) line = '“Thank you. I’ve been here since the tide turned.”';
    else line = errands[target.id];
    if (target.motion) {
      const p = target.root.position;
      const yaw = target.root.rotation.y;
      const side =
        (player.position.x - p.x) * Math.cos(yaw) - (player.position.z - p.z) * Math.sin(yaw);
      target.motion.conversation = { start: time, side: Math.sign(side) || 1 };
    }
    note.textContent = line;
    until = time + 2.8;
    action.hidden = true;
    note.hidden = false;
  }
  action.onpointerdown = (e) => e.stopPropagation();
  action.onclick = use;
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyE' && !e.repeat) use();
  });
  return (t, dir) => {
    time = t;
    for (const h of horses) {
      const u = t - (h.start ?? -10);
      h.update(t, Math.max(0, Math.min(1, u * 2, (2.7 - u) * 1.5)));
    }
    if (t < until) return;
    note.hidden = true;
    target = null;
    let best = -Infinity;
    for (const a of actors) {
      if (served.has(a.id)) continue;
      const stall = stock.has(a.id),
        p = a.root.position;
      const x = p.x - (stall ? Math.sign(p.x) * 1.16 : 0) - player.position.x,
        z = p.z - player.position.z;
      const d = Math.hypot(x, z),
        dot = (dir.x * x + dir.z * z) / d;
      if (d > (stall ? 3.35 : a.update ? 2.95 : 2.05) || dot < 0.84) continue;
      const score = dot - 0.043 * d;
      if (score > best) {
        target = a;
        best = score;
      }
    }
    action.hidden = !target;
    if (!target) return;
    const item = stock.get(target.id);
    const label = target.update
      ? (pack.has('an apple') || pack.has('oats') ? 'Feed ' : 'Pet ') + target.name
      : item
        ? 'Buy ' + item + ' · 1 penny'
        : pack.has('a loaf')
          ? 'Share bread'
          : 'Ask about work';
    const text = (touch ? '' : 'E  ·  ') + label;
    if (action.textContent !== text) action.textContent = text;
  };
}
