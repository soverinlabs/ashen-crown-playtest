import { move } from './corridor.js';

const point = (east, south) => {
  const [x, z] = move(east, south);
  return { x, z };
};
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angle = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const unit = (start, yaw = 0) => ({
  ...start,
  yaw,
  moving: false,
  status: 'ready',
  visible: true,
  path: [],
});
const assign = (a, status, path = []) => {
  a.status = status;
  a.path = path;
  a.moving = false;
};
const dt = 1 / 30;
function walk(a, speed) {
  a.moving = false;
  let left = speed * dt;
  while (a.path.length && left > 0) {
    const b = a.path[0],
      d = distance(a, b);
    if (d > 0.001) {
      a.yaw = angle(a, b);
      a.moving = true;
    }
    if (d > left) {
      a.x += ((b.x - a.x) * left) / d;
      a.z += ((b.z - a.z) * left) / d;
      return false;
    }
    a.x = b.x;
    a.z = b.z;
    left -= d;
    a.path.shift();
  }
  if (!a.path.length) a.moving = false;
  return !a.path.length;
}

// Local coordinates are measured along the traversable quay and warehouse lanes.
// Gate is the defence boundary. Both inland approaches reach the same yard.
export function dockSim(layout, contested = true) {
  const berth = point(-24, 83),
    gate = point(-40, 83),
    post = point(-34, 82),
    yard = point(-52, 53);
  const short = point(-40, 68),
    long = point(-53, 68);
  const routes = {
    short: [
      berth,
      gate,
      point(-44, 68),
      short,
      point(-42, 65),
      point(-43, 55),
      point(-52, 55),
      yard,
    ],
    long: [berth, gate, point(-44, 68), long, point(-53, 55), yard],
  };
  const outside = point(-42, 76),
    recipient = point(-35.2, 82);
  const one = unit(point(-29, 83), -Math.PI / 2),
    two = unit(point(-38.7, 85), -Math.PI / 2);
  const guard = unit(point(-41, 81), Math.PI),
    collector = unit(outside),
    clerk = unit(post, -Math.PI / 2);
  const patrol = unit(point(-31, 68), -Math.PI / 2),
    loan = unit(yard),
    cart = unit(point(-52, 55));
  const families = [-25, -23, -21].map((x, i) => ({
    ...unit(point(x, 84), -Math.PI / 2),
    refuge: point(-52.7 + i * 1.2, 51.5),
  }));
  patrol.visible = false;
  assign(patrol, contested ? 'advancing' : 'absent', contested ? [short] : []);
  const s = {
    points: { gate, post, short, long, yard, berth },
    routes,
    one,
    two,
    collector,
    patrol,
    guard,
    clerk,
    loan,
    cart,
    families,
    message: 'Company one can march. Company two will defend the quay until paid.',
    time: 0,
    deadline: 390,
    safe: 0,
    paid: false,
    terms: 'none',
    admitted: false,
    town: false,
    guards: 'town',
    grain: 'none',
    ended: false,
    strength: [3, 3],
    covered: true,
    active: false,
    lastSeen: null,
    clash: 0,
    handoff: 0,
    crew: true,
    sailing: false,
    army: true,
    contested,
  };
  let elapsed = 0,
    tick = 0,
    fight = 0;
  const say = (text) => (s.message = text);
  const companies = [one, two];
  // A redirect retraces only to the nearest accessible junction on the selected lane.
  function clear(a, b) {
    const n = Math.ceil(distance(a, b) * 4);
    for (let i = 1; i <= n; i++)
      if (!layout.open(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n)) return false;
    return true;
  }
  function course(a, route, back = false) {
    const path = routes[route];
    let nearest = 0,
      d = Infinity;
    path.forEach((b, i) => {
      if (distance(a, b) < d && clear(a, b)) {
        d = distance(a, b);
        nearest = i;
      }
    });
    if (back) return path.slice(0, nearest + 1).reverse();
    if (
      nearest < path.length - 1 &&
      distance(a, path[nearest + 1]) <= distance(path[nearest], path[nearest + 1]) &&
      clear(a, path[nearest + 1])
    )
      nearest++;
    return path.slice(nearest);
  }
  function update() {
    s.active = !s.ended && (!!s.clash || companies.some((a) => a.status === 'escorting'));
    s.army = companies.some(
      (a) => distance(a, gate) < 13 && ['holding', 'ready', 'returning'].includes(a.status),
    );
    s.covered = s.army || s.guards !== 'none';
  }
  function finish() {
    s.ended = true;
    s.clash = 0;
    s.admitted = s.paid;
    s.handoff = +s.paid;
    for (const a of [...families, one, two, patrol, collector])
      if (a.path.length || a.status === 'escorting') assign(a, 'stopped');
    return say(
      s.safe +
        ' of 3 families sheltered. ' +
        (s.paid ? 'Company two can march.' : 'Company two is still owed wages.'),
    );
  }
  function order(action, n = 1, route = 'short') {
    const a = companies[n - 1];
    if (!a || !Object.hasOwn(routes, route)) return say('Select a company and a route.');
    if (action === 'preview')
      return say(
        n === 2 && !s.paid
          ? 'Company two will hold the docks. Pay the missing wages before ordering a march.'
          : 'Company ' + n + ' can march now.',
      );
    if (action === 'sail') {
      if (!s.crew) return say('Darian spent the crew money on wages. The crew refuses to sail.');
      if (s.admitted || s.terms !== 'none')
        return say('Darian has reserved the crew money for the wage agreement.');
      s.sailing = true;
      return say('The crew accepts. Darian’s silver is committed to sailing.');
    }
    if (s.ended && !['march', 'hold'].includes(action))
      return say('Evacuation closed. Try a march or a sailing order.');
    if (action === 'withdraw') {
      finish();
      update();
      return s.message;
    }
    if (['crown', 'both', 'town', 'admit', 'close'].includes(action)) {
      if (s.paid) return say('The soldiers have already received the silver.');
      if (s.sailing) return say('Darian has committed his silver to the crew.');
      if (action === 'close') {
        if (!s.admitted) return say('Access already closed.');
        s.admitted = false;
        s.handoff = 0;
        assign(collector, 'returning', [gate, outside]);
        return say('Access revoked. The silver remains with Darian.');
      }
      if (s.admitted) return say('The collector is on the way. Close the gate to stop payment.');
      if (action === 'town') {
        if (s.terms !== 'both') return say('The crown offer needs no town revenue.');
        s.town = true;
        return say('The town agrees. Its guards lose funding when the silver changes hands.');
      }
      if (action === 'admit') {
        if (s.terms === 'none' || (s.terms === 'both' && !s.town))
          return say('The guards need agreement from every owner of the fees.');
        s.admitted = true;
        assign(collector, 'approaching', [gate, recipient]);
        return say('The guard admits Darian’s collector. The soldiers await the purse.');
      }
      s.terms = action;
      s.town = false;
      return say(
        action === 'crown'
          ? 'Elena offers crown fees. Darian accepts slower repayment and will spend the crew money.'
          : 'Elena offers crown fees. Darian wants town fees too. Only the town can agree.',
      );
    }
    if (action === 'iria') {
      if (loan.status !== 'ready') return say('Iria already committed her road guards.');
      assign(loan, 'moving', [point(-52, 68), point(-44, 68), point(-43, 81)]);
      return say('Iria sends her guards from the yard. Fewer escorts remain inland.');
    }
    if (action === 'grain') {
      if (s.grain !== 'none') return say('Mara already committed this grain.');
      s.grain = 'moving';
      assign(cart, 'moving', [point(-52, 68), point(-44, 68), gate, berth]);
      return say('Mara sends seed grain to the quay. It cannot pay the army.');
    }
    if (!['escort', 'march', 'hold', 'retreat'].includes(action)) return s.message;
    if (n === 2 && !s.paid && ['escort', 'march'].includes(action)) return order('preview', n);
    if (!s.strength[n - 1]) return say('No soldiers remain in this company.');
    if (s.clash === n) {
      s.clash = 0;
      fight = 0;
    }
    if (action === 'escort') {
      const open = families.filter((f) => f.status !== 'safe');
      if (!open.length) return say('All families have reached shelter.');
      let group = open.filter((f) => !f.owner || f.owner === n);
      if (!group.length) group = open.slice(-1);
      for (const [i, f] of group.entries()) {
        f.owner = n;
        f.start = s.time + i * 3.5;
        assign(f, 'following', [...course(f, route), f.refuge]);
      }
      assign(a, 'escorting', [...course(a, route), point(n === 1 ? -53 : -50, 54)]);
    } else {
      for (const f of families)
        if (f.owner === n) {
          f.owner = 0;
          assign(f, 'waiting');
        }
      if (action === 'march')
        assign(a, 'marching', [...course(a, route), point(n === 1 ? -53 : -50, 54)]);
      else {
        const back = course(a, a.route || route, true);
        if (action === 'hold') assign(a, 'returning', [...back.slice(0, -1), gate]);
        else assign(a, 'returning', back);
      }
    }
    a.route = route;
    update();
    return say(
      'Company ' +
        n +
        ' • ' +
        {
          escort: 'Escort via the ' + route + ' route.',
          march: 'March inland.',
          hold: 'Hold the gate.',
          retreat: 'Fall back to the berth.',
        }[action],
    );
  }

  function advance() {
    s.time = ++tick * dt;
    if (!s.ended && tick >= s.deadline * 30) finish();
    if (collector.path.length || (s.admitted && !s.paid)) {
      guard.yaw = angle(guard, collector);
      if (walk(collector, 1.15) && s.admitted) {
        collector.yaw = angle(collector, clerk);
        s.handoff = Math.min(1, s.handoff + dt / 2.4);
        if (s.handoff === 1) {
          s.paid = true;
          s.crew = false;
          assign(collector, 'paid');
          if (s.terms === 'both') {
            guard.visible = false;
            s.guards = loan.status === 'holding' ? 'Iria' : 'none';
          }
          say('The soldiers have their wages. Company two can now march. The crews have no pay.');
        }
      }
    }
    if (loan.status === 'moving' && walk(loan, 1.4)) {
      assign(loan, 'holding');
      s.guards = 'Iria';
      say('Iria’s guards have reached the gate.');
    }
    if (s.grain === 'moving' && walk(cart, 1.2)) {
      assign(cart, 'delivered');
      s.grain = 'delivered';
      say('Grain delivered to the quay. The wage agreement is unchanged.');
    }
    if (patrol.status === 'advancing' && walk(patrol, 1.05)) assign(patrol, 'blocking');
    if (patrol.status === 'fleeing' && walk(patrol, 2)) assign(patrol, 'gone');
    if (contested && patrol.status !== 'gone') {
      patrol.visible = companies.some(
        (a) => distance(a, patrol) < 12 && !layout.hiddenByWall?.(a, patrol, distance(a, patrol)),
      );
      if (patrol.visible) s.lastSeen = { x: patrol.x, z: patrol.z, time: s.time };
    } else patrol.visible = false;
    for (const [i, a] of companies.entries()) {
      if (!a.path.length) {
        a.moving = false;
        continue;
      }
      if (
        !s.ended &&
        ['escorting', 'marching'].includes(a.status) &&
        patrol.status === 'blocking' &&
        distance(a.path[0], patrol) < distance(a, patrol) &&
        distance(a, patrol) < 2.1
      ) {
        a.moving = false;
        a.yaw = angle(a, patrol);
        patrol.yaw = angle(patrol, a);
        if (!s.clash) {
          s.clash = i + 1;
          say('The rival patrol holds the warehouse crossing. Redirect or fight.');
        }
        if (s.clash === i + 1 && (fight += dt) > 8) {
          assign(patrol, 'fleeing', [point(-31, 68)]);
          s.strength[i]--;
          s.clash = 0;
          fight = 0;
          say('The crossing is clear. One soldier fell.');
        }
        continue;
      }
      if (walk(a, a.status === 'escorting' ? 1.1 : 1.6)) {
        if (a.status === 'returning') assign(a, 'holding');
        else if (a.status === 'marching') assign(a, 'inland');
      }
    }
    for (const f of families) {
      f.moving = false;
      if (f.status !== 'following' || s.time < f.start || s.clash === f.owner) continue;
      if (walk(f, 0.93)) {
        assign(f, 'safe');
        f.owner = 0;
        if (++s.safe === 3) finish();
        else say(s.safe + ' of 3 families sheltered.');
      }
    }
    update();
  }
  function step(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    elapsed += seconds;
    while (tick < Math.floor(elapsed * 30 + 1e-7)) advance();
  }
  return { state: s, order, step };
}
