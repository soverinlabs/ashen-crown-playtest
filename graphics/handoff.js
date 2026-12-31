import * as T from 'three';

// The market bakes all its stock into one mesh. Keep the moving piece separate.
export function goods(item) {
  const model = new T.Group();
  function part(geometry, color, x = 0, y = 0) {
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness: 0.65 }));
    mesh.position.set(x, y, 0);
    model.add(mesh);
    return mesh;
  }
  const oval = (x, y, z) => new T.SphereGeometry(1, 32, 20).scale(x, y, z);
  if (item === 'an apple') {
    part(oval(0.39, 0.36, 0.39), 0xce3221, 0, -0.06);
    part(new T.CylinderGeometry(0.023, 0.032, 0.23).rotateZ(-0.22), 0x624123, 0, 0.34);
    part(oval(0.16, 0.045, 0.08).rotateZ(0.28), 0x76a23c, 0.14, 0.38);
  } else if (item === 'a loaf') {
    part(oval(0.52, 0.21, 0.25), 0xc16a27);
    for (let i = -1; i <= 1; i++)
      part(oval(0.035, 0.074, 0.2).rotateY(-0.25), 0xf6c477, 0.19 * i, 0.14 - 0.02 * Math.abs(i));
  } else {
    const jug = item === 'a jug',
      oats = item === 'oats';
    const profile = jug
      ? [
          [0, -0.46],
          [0.23, -0.46],
          [0.34, -0.23],
          [0.31, 0.06],
          [0.15, 0.23],
          [0.14, 0.4],
          [0.18, 0.45],
          [0.12, 0.45],
          [0.1, 0.23],
          [0, 0.1],
        ]
      : [
          [0, -0.31],
          [0.23, -0.31],
          [0.31, -0.18],
          [0.38, 0.25],
          [0.33, 0.25],
          [0.27, -0.2],
          [0, -0.2],
        ];
    const glaze = jug ? 0xae532a : oats ? 0x986036 : 0x397477;
    part(
      new T.LatheGeometry(
        profile.map(([x, y]) => new T.Vector2(x, y)),
        32,
      ),
      glaze,
    );
    part(
      new T.TorusGeometry(jug ? 0.155 : 0.36, 0.022, 8, 32).rotateX(Math.PI / 2),
      0xe7b468,
      0,
      jug ? 0.445 : 0.24,
    );
    if (oats) part(oval(0.34, 0.13, 0.34), 0xecbd67, 0, 0.2).name = 'grain';
    else
      part(
        new T.TorusGeometry(0.17, 0.041, 8, 24).scale(0.83, 1.2, 1),
        glaze,
        jug ? 0.25 : 0.37,
        jug ? 0.15 : 0.01,
      );
  }
  return model;
}

export function disposeGoods(model) {
  model.removeFromParent();
  for (const mesh of model.children) {
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
}

export function handoff(cam, scene, player) {
  let current;
  function start(m, item, confirm, buying = false) {
    if (current) return;
    const model = goods(item);
    scene.add(model);
    const ui = document.createElement('div');
    ui.id = 'handoff';
    ui.style.cssText = 'position:fixed;inset:0;z-index:10;touch-action:none';
    ui.innerHTML = `
      <div id="handoff-target" style="position:absolute;transform:translate(-50%,-50%);border-radius:50%;border:2px dashed #ffe1a2;width:78px;height:78px;background:#43291345;box-shadow:0 0 14px #140e0788,inset 0 0 12px #20100088"></div>
      <div id="handoff-item" style="position:absolute;transform:translate(-50%,-50%);border-radius:50%;border:2px solid #ffe7ad;width:70px;height:70px;box-shadow:0 0 12px #251707,inset 0 0 12px #25170780;cursor:grab"></div>
      <div style="position:absolute;left:50%;bottom:5%;transform:translateX(-50%);width:max-content;max-width:94vw;box-sizing:border-box;text-align:center;padding:8px 12px;background:#1d130fea;border:1px solid #aa824a">
        <span role="status"></span>
        <button id="handoff-cancel" style="color:#ffdfac;font:inherit;background:none;border:0;text-decoration:underline;cursor:pointer;padding:7px">Cancel · Esc</button>
      </div>`;
    const grip = ui.querySelector('#handoff-item'),
      target = ui.querySelector('#handoff-target');
    ui.querySelector('span').textContent =
      'Drag the ' + item.replace(/^an? /, '') + ' to the ring or hold E';
    document.body.append(ui);
    const inputs = new AbortController();
    const options = { signal: inputs.signal, capture: true };
    const from = new T.Vector2(),
      to = new T.Vector2(),
      position = new T.Vector2();
    let drag,
      held = false,
      progress = 0;
    function finish(ok) {
      if (inputs.signal.aborted) return;
      inputs.abort();
      ui.remove();
      current = null;
      if (ok) {
        model.visible = false;
        confirm(model);
      } else disposeGoods(model);
    }
    function cancel() {
      finish(false);
    }
    ui.querySelector('button').onclick = cancel;
    ui.onpointerdown = (e) => e.stopPropagation();
    window.addEventListener('blur', cancel, { signal: inputs.signal });
    document.addEventListener('visibilitychange', cancel, options);
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        e.stopImmediatePropagation();
        if (e.code === 'Escape') cancel();
        if (e.code === 'Tab') {
          e.preventDefault();
          ui.querySelector('button').focus();
        }
        if (e.code === 'KeyE' && !e.repeat && !drag) held = true;
      },
      options,
    );
    window.addEventListener(
      'keyup',
      (e) => {
        if (e.code === 'KeyE') held = false;
      },
      options,
    );
    grip.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0 || drag || held) return;
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX - position.x, y: e.clientY - position.y };
      grip.style.cursor = 'grabbing';
    };
    grip.onpointermove = (e) => {
      if (drag?.id === e.pointerId) position.set(e.clientX - drag.x, e.clientY - drag.y);
    };
    grip.onpointerup = (e) => {
      if (drag?.id !== e.pointerId) return;
      grip.onpointermove(e);
      if (position.distanceTo(to) <= 46 || Math.hypot(e.clientX - to.x, e.clientY - to.y) <= 41)
        finish(true);
      else grip.onpointercancel(e);
    };
    grip.onpointercancel = grip.onlostpointercapture = (e) => {
      if (drag?.id !== e.pointerId) return;
      drag = null;
      grip.style.cursor = 'grab';
    };
    const point = new T.Vector3();
    function project(actor, out) {
      actor.root.getWorldPosition(point);
      point.y += 1.1;
      point.project(cam);
      out.set(
        T.MathUtils.clamp(((1 + point.x) * innerWidth) / 2, 48, innerWidth - 48),
        T.MathUtils.clamp(((1 - point.y) * innerHeight) / 2, 49, innerHeight * 0.71),
      );
    }
    function place(el, p) {
      el.style.left = p.x + 'px';
      el.style.top = p.y + 'px';
    }
    current = (dt) => {
      cam.updateMatrixWorld();
      const self = buying ? to : from,
        other = buying ? from : to;
      project(player, self);
      project(m, other);
      // In a straight chase view both torsos can project to the same point.
      if (self.distanceTo(other) < 140)
        self.x =
          other.x > innerWidth / 2
            ? Math.max(48, other.x - 140)
            : Math.min(innerWidth - 48, other.x + 140);
      if (!drag) {
        progress = held ? progress + dt / 0.65 : 0;
        if (progress >= 1) return finish(true);
        position.lerpVectors(from, to, progress);
      }
      place(target, to);
      place(grip, position);
      target.style.borderStyle = position.distanceTo(to) <= 46 ? 'solid' : 'dashed';
      // Render just in front of the camera so a shoulder cannot hide the grip.
      model.position
        .set((position.x * 2) / innerWidth - 1, 1 - (position.y * 2) / innerHeight, 0)
        .applyMatrix4(cam.projectionMatrixInverse);
      model.position.multiplyScalar(-0.45 / model.position.z).applyMatrix4(cam.matrixWorld);
      model.scale.setScalar((54 * 0.9) / (innerHeight * cam.projectionMatrix.elements[5]));
      model.quaternion.copy(cam.quaternion);
      model.rotateX(0.37);
      model.rotateY(0.23 - (0.44 * position.distanceTo(from)) / from.distanceTo(to));
    };
    current(0);
  }
  return {
    start,
    frame(dt) {
      current?.(dt);
    },
    get active() {
      return !!current;
    },
  };
}
