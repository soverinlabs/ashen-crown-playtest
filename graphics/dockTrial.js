import { Vector3 } from 'three';
import { dockSim } from './dockSim.js';
import { dockActors } from './dockActors.js';
import { dockLife } from './dockLife.js';
import './dockTrial.css';

export async function dockTrial(ctx) {
  const { cam, layout, trialMode, params, area } = ctx;
  const features = new Set(trialMode === 'plus' ? ['motion', 'place', 'sound'] : [trialMode]);
  const { state: s, order, step } = dockSim(layout, params.get('patrol') !== '0');
  s.muted = params.has('mute');
  const [actors, life] = await Promise.all([
    dockActors({ ...ctx, features }),
    dockLife({ ...ctx, features }),
  ]);
  const ui = document.createElement('section');
  ui.id = 'command';
  const button = (id, label) => '<button data-act="' + id + '">' + label + '</button>';
  const buttons = (rows) => rows.map((row) => button(...row)).join('');
  ui.innerHTML = `<header>${button('focus', 'South Docks')} <span></span> <button data-act="clerk" hidden>Wages</button> ${button('toggle', 'Explore')}</header>
 <div class="desk"><svg width="100%" height="100%"><polyline/><polyline/><line/></svg>
 <aside>${buttons([
   ['one', 'I'],
   ['two', 'II'],
   ['post', 'Wages'],
   ['short', 'Lane'],
   ['long', 'Detour'],
   ['yard', 'Shelter'],
   ['patrol', 'Patrol'],
 ])}</aside>
 <footer><div role="status"></div><nav></nav></footer></div><dialog aria-label="Cassian’s orders"></dialog>`;
  document.body.append(ui);
  const get = (q) => ui.querySelector(q),
    modal = get('dialog'),
    footer = get('footer'),
    desk = get('.desk');
  let company = 1,
    started = false,
    expanded = true,
    previous = 0,
    hint = '',
    drag = null,
    last = '';
  const focus = () => {
    expanded = true;
    const { gate, yard } = s.points;
    cam.userData.focusDocks(gate.x, (gate.z + yard.z) / 2 + 2, Math.max(56, 55 / cam.aspect));
  };
  function dialog(title, body, options) {
    modal.innerHTML =
      '<small>SOUTH DOCKS　 /　 TIME PAUSED</small><h2>' +
      title +
      '</h2><p>' +
      body +
      '</p>' +
      buttons(options) +
      button('back', 'Back');
    modal.showModal();
  }
  const selected = () => (company === 1 ? s.one : s.two);
  function send(action, route) {
    hint = '';
    order(action, company, route);
    cam.userData.operation = s.active;
  }
  function choose(id) {
    modal.close();
    if (id === 'back') return;
    if (id === 'toggle') {
      if (expanded && !s.active) {
        expanded = false;
        const { x, z } = ctx.player.root.position;
        cam.userData.focusDocks(x, z, 0);
      } else focus();
      return;
    }
    if (id === 'focus') return focus();
    if (id === 'sound') {
      s.muted = !s.muted;
      last = '';
      return;
    }
    if (id === 'start') {
      started = true;
      hint = 'Drag I or II to Lane or Detour. Second Company needs wages first.';
      return;
    }
    if (!started) return;
    if (id === 'one' || id === 'two') {
      company = id === 'one' ? 1 : 2;
      send('preview');
      return;
    }
    if (id === 'clerk') id = 'post';
    if (id === 'post') {
      if (s.paid || s.sailing || s.ended) {
        return dialog(
          'Collection post',
          s.paid
            ? 'Second Company can march. The ship’s crew still needs wages.'
            : s.sailing
              ? 'The ship’s crew has the silver. No wages remain for Second Company.'
              : 'The evacuation has ended. No further advances are available.',
          [],
        );
      }
      const offers = [];
      if (s.terms === 'none')
        offers.push(['crown', 'Pledge the crown share'], ['both', 'Request both shares']);
      else if (s.terms === 'both' && !s.town) offers.push(['town', 'Ask the town for its share']);
      else offers.push(s.admitted ? ['close', 'Close the gate'] : ['admit', 'Admit the collector']);
      return dialog(
        'Pay Second Company',
        'Elena controls the crown’s port fees. The town controls its own share. Darian will advance the wages against future fees when his collector delivers the purse. Crown fees alone repay him slowly. Giving him the town share too costs you the gate guards. Either deal spends the crew’s pay and strands the ship.',
        offers,
      );
    }
    if (id === 'short' || id === 'long') return send('escort', id);
    if (id === 'yard') {
      hint = 'Escort the families here. Drag a company to Lane or Detour.';
      return;
    }
    if (id === 'patrol') {
      hint =
        'The patrol can intercept families on the lane. Take the detour or reinforce the escort.';
      return;
    }
    const warning = {
      iria: 'Iria can cover the gate. Her guards will leave the inland road exposed.',
      grain:
        'Send food to the families. This uses grain from stores and leaves the unpaid company at the docks.',
      march: 'Send this company inland. It will leave the harbour defence.',
      withdraw: 'End the evacuation now. Families still on the road will be left behind.',
      sail: 'Ask the crew to leave port. They may refuse if their pay went to the soldiers.',
      admit: 'Once the collector hands over the pay, closing the gate cannot undo the loan.',
    };
    if (warning[id]) return dialog('Confirm order', warning[id], [['ok-' + id, 'Confirm']]);
    send(id.replace(/^ok-/, ''));
  }
  ui.onclick = (e) => {
    const id = e.target.dataset.act;
    if (id) choose(id);
  };
  const aside = get('aside');
  aside.onpointerdown = (e) => {
    const id = e.target.dataset.act;
    if (!started || !['one', 'two'].includes(id)) return;
    drag = { id, x: e.clientX, y: e.clientY };
    e.target.setPointerCapture(e.pointerId);
  };
  const guide = get('line');
  aside.onpointermove = (e) => {
    if (!drag) return;
    for (const [k, v] of Object.entries({ x1: drag.x, y1: drag.y, x2: e.clientX, y2: e.clientY }))
      guide.setAttribute(k, v);
    guide.style.display = '';
  };
  aside.onpointercancel = () => {
    drag = null;
    guide.style.display = 'none';
  };
  aside.onpointerup = (e) => {
    if (!drag) return;
    guide.style.display = 'none';
    const { id, x, y } = drag;
    drag = null;
    if (Math.hypot(x - e.clientX, y - e.clientY) < 6) return;
    company = id === 'one' ? 1 : 2;
    for (const route of ['short', 'long']) {
      const box = get('[data-act=' + route + ']').getBoundingClientRect();
      if (Math.hypot(box.x + box.width / 2 - e.clientX, box.y + box.height / 2 - e.clientY) < 45) {
        send('escort', route);
        aside.onclick = (ev) => ev.stopPropagation();
        setTimeout(() => (aside.onclick = null), 0);
        return;
      }
    }
  };
  const v = new Vector3();
  function project(p) {
    v.set(p.x, layout.height(p.x, p.z) + 2, p.z).project(cam);
    return [Math.round(((1 + v.x) * innerWidth) / 2), Math.round(((1 - v.y) * innerHeight) / 2)];
  }
  const pins = [...aside.children],
    lines = [...ui.querySelectorAll('polyline')];
  function frame(t) {
    const dt = Math.max(0, t - previous);
    previous = t;
    actors(t, dt, s);
    life?.(t, dt, s);
    ui.hidden = area.menu.paused() || area.crowd.locked();
    const visible = expanded && !!cam.userData.survey;
    desk.hidden = !visible;
    document.body.classList.toggle('directing', visible);
    const sec = Math.max(0, Math.ceil(s.deadline - s.time));
    const status = !started
      ? params.get('as')
      : (s.ended ? 'Closed' : Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0')) +
        ' · ' +
        s.safe +
        '/3 safe';
    if (get('header span').textContent !== status) get('header span').textContent = status;
    if (!cam.userData.survey) expanded = false;
    const toggle = visible ? (s.active ? 'Recenter' : 'Explore') : 'Orders';
    if (get('[data-act=toggle]').textContent !== toggle)
      get('[data-act=toggle]').textContent = toggle;
    const pos = ctx.player.root.position;
    const clerk = get('[data-act=clerk]');
    clerk.hidden =
      !started || !!cam.userData.survey || Math.hypot(pos.x - s.clerk.x, pos.z - s.clerk.z) > 4.5;
    if (!clerk.hidden) {
      const label = s.paid
        ? 'Paid'
        : s.admitted
          ? 'Collector coming'
          : s.terms === 'none'
            ? 'Wages'
            : s.terms === 'both' && !s.town
              ? 'Ask town'
              : 'Admit collector';
      if (clerk.textContent !== label) clerk.textContent = label;
    }
    if (!visible) return;
    cam.updateMatrixWorld();
    const distant = cam.position.y > 130;
    aside.hidden = distant;
    get('svg').style.display = distant ? 'none' : '';
    if (!distant) {
      pins.forEach((pin) => {
        const id = pin.dataset.act,
          p = s.points[id] || s[id];
        pin.hidden =
          (id === 'patrol' && !s.patrol.visible) || (!started && id !== 'yard' && id !== 'post');
        if (pin.hidden) return;
        const [x, py] = project(p);
        const y = py - (id === 'patrol' ? 40 : id === 'two' ? -28 : 0);
        pin.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-100%)';
      });
      lines.forEach((line, i) =>
        line.setAttribute('points', s.routes[i ? 'long' : 'short'].map(project).join(' ')),
      );
    }
    const msg = !started
      ? 'Commander, get three families to shelter. Only First Company will leave before payday. Keep the port guarded.'
      : hint || s.message;
    const text = !started
      ? msg
      : (s.crew ? '' : 'Crew unpaid · ') +
        (s.covered ? 'Gate guarded' : 'Gate exposed') +
        '   ·   ' +
        (s.paid ? 'Paid' : 'Wages due') +
        '   ·   ' +
        msg;
    if (footer.firstChild.textContent !== text) footer.firstChild.textContent = text;
    const key = [
      started,
      company,
      s.paid,
      s.terms,
      s.town,
      s.admitted,
      s.grain,
      s.loan.status,
      s.ended,
      s.muted,
      s.strength,
      s.one.status,
      s.two.status,
    ].join();
    if (key === last) return;
    last = key;
    const menu = !started
      ? [['start', 'Begin evacuation']]
      : [
          ['one', 'I (' + s.strength[0] + ') · ' + s.one.status],
          ['two', 'II (' + s.strength[1] + ') · ' + s.two.status],
        ];
    if (started) {
      if (!s.ended) {
        if (!s.paid)
          menu.push([
            'post',
            s.terms === 'none'
              ? 'Wage terms'
              : s.terms === 'both' && !s.town
                ? 'Ask town'
                : s.admitted
                  ? 'Gate open'
                  : 'Admit collector',
          ]);
        menu.push(['short', 'Lane'], ['long', 'Detour']);
        if (s.loan.status === 'ready') menu.push(['iria', 'Call Iria']);
        if (s.grain === 'none') menu.push(['grain', 'Food']);
        if (selected().status === 'escorting') menu.push(['retreat', 'Retreat']);
      }
      menu.push(['hold', 'Hold gate'], ['march', 'March'], ['sail', 'Sail']);
      if (!s.ended) menu.push(['withdraw', 'End']);
    }
    if (features.has('sound')) menu.push(['sound', s.muted ? 'Unmute' : 'Mute']);
    footer.lastChild.innerHTML = buttons(menu);
    footer
      .querySelector('[data-act=' + (company === 1 ? 'one' : 'two') + ']')
      ?.setAttribute('aria-pressed', 'true');
  }

  return {
    frame,
    focus,
    state: s,
    paused: () => modal.open,
    step(dt) {
      if (started && !document.hidden && !area.menu.paused()) step(dt);
      cam.userData.operation = s.active;
    },
  };
}
