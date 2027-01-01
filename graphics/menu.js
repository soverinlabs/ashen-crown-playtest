import { createActions } from './actions.js';

export function actionMenu(player) {
  const pose = createActions(player);
  const bar = document.querySelector('#moves');
  const toggle = bar.querySelector('button');
  const list = bar.querySelector('div');
  const buttons = [...list.querySelectorAll('button')];
  const shortcuts = ['KeyJ', 'KeyB', 'KeyC', 'KeyG'];
  let current = '',
    desired = '',
    elapsed = 0,
    weight = 0;
  function expand(show) {
    list.hidden = !show;
    toggle.setAttribute('aria-expanded', String(show));
  }
  function choose(name) {
    desired = name;
    toggle.querySelector('span').textContent = name ? 'Stop ' + name : 'Actions';
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.value === name)));
    expand(false);
  }
  function select(button) {
    choose(desired === button.value ? '' : button.value);
  }
  toggle.onclick = () => (desired ? choose('') : expand(list.hidden));
  buttons.forEach(
    (button) =>
      (button.onclick = () => {
        select(button);
        toggle.focus({ preventScroll: true });
      }),
  );
  addEventListener('pointerdown', (e) => {
    if (e.target.id === 'ride') reset();
    if (!bar.contains(e.target)) expand(false);
  });
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyH') reset();
    if (player.root.userData.riding || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'Escape' || e.code === 'KeyE' || e.code === 'KeyR') choose('');
    if (e.code === 'KeyM') expand(list.hidden);
    const index = shortcuts.indexOf(e.code);
    if (index >= 0) select(buttons[index]);
  });
  function reset() {
    choose('');
    current = '';
    weight = elapsed = 0;
  }
  addEventListener('blur', reset);
  document
    .querySelectorAll('#site, #action')
    .forEach((button) => button.addEventListener('click', reset));
  document.addEventListener('visibilitychange', reset);
  return (dt, moving) => {
    if (moving && (desired || !list.hidden)) choose('');
    if (!current && desired) {
      current = desired;
      elapsed = 0;
    }
    if (!current) return;
    elapsed += dt;
    if (current === 'punch' && elapsed >= 0.72 && desired === current) choose('');
    weight = Math.max(
      0,
      Math.min(1, weight + dt * (desired === current ? (current === 'punch' ? 10 : 4) : -7)),
    );
    if (!weight) {
      current = '';
      return;
    }
    pose(current, elapsed, weight * weight * (3 - 2 * weight));
  };
}
