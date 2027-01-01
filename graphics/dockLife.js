import { dx, dz } from './corridor.js';
import { batchKit } from './port.js';
import { gameAudio } from '../src/frontier/audio.ts';

// Local survey coordinates in ground.js, main freight quay. Leave the walking
// surface and its workstations untouched. All new solids are outboard or
// along the seaward rail, clear of the handoff at the landward end.
function freight(scene, mats) {
  const { bar, box, clothPanel, flat, wood, finish } = batchKit(scene, mats);
  const { sin, cos, PI } = Math;
  const hemp = 0xab8653,
    oak = 0x997556,
    tar = 0x56412f,
    flax = 0xcaa571;
  const cord = (a, b, r = 0.016, c = hemp) => bar(a, b, r, c, flat, 5);
  function curve(n, point, r, color) {
    for (let i = 0; i < n; i++) cord(point(i / n), point((i + 1) / n), r, color);
  }

  // Cantilever the canvas from the outer beam, with no posts in the lane.
  const left = -19.3,
    right = -16.55;
  for (const x of [left, right]) {
    bar([x, -0.3, 86.86], [x, 2.72, 86.86], 0.083, oak, wood, 8);
    bar([x, 1.81, 86.86], [x, 2.34, 86.36], 0.057, oak, wood);
    bar([x, 2.6, 87.12], [x, 2.29, 86.12], 0.061, oak, wood);
    for (const y of [0.04, 0.17, 1.78, 2.53, 2.59, 2.65])
      bar([x, y, 86.86], [x, y + 0.047, 86.86], 0.096, y < 1 ? tar : hemp, flat, 8);
  }
  for (const [z, h] of [
    [86.21, 2.34],
    [87.04, 2.62],
  ])
    bar([left - 0.16, h, z], [right + 0.16, h, z], 0.052, oak, wood);
  // Faded indigo, a pair of woven borders and a short, scalloped drip edge.
  const sheet = (u, v) => {
    const fold = sin(u * PI),
      edge = sin(u * PI * 7) ** 2;
    return [
      left + (right - left) * u,
      2.406 + 0.28 * v - sin(v * PI) * (0.11 * fold + 0.058 * edge),
      86.21 + 0.83 * v,
    ];
  };
  const hem = (u) => {
    const [x, y, z] = sheet(u, 0);
    return [x, y - 0.16 - 0.09 * sin(u * PI * 7) ** 2, z - 0.047 - 0.024 * sin(u * PI * 14)];
  };
  for (let i = 0; i < 28; i++) {
    const u = i / 28,
      v = (i + 1) / 28;
    const dye = [1, 3, 24, 26].includes(i)
      ? flax
      : [0x436973, 0x3c606d, 0x346070, 0x446a74][Math.floor(i / 4) % 4];
    for (let j = 0; j < 6; j++) {
      const a = j / 6,
        b = (j + 1) / 6;
      clothPanel(dye, sheet(u, a), sheet(v, a), sheet(v, b), sheet(u, b));
    }
    clothPanel(dye, sheet(u, 0), sheet(v, 0), hem(v), hem(u));
    cord(hem(u), hem(v), 0.009, flax);
  }
  // Hanging rolls of spare canvas on the aft rack above the crates.
  for (const x of [left, right]) bar([x, 1.09, 86.86], [x, 1.09, 86.43], 0.05, tar, wood);
  function bolt(x, y, z, len, r, dye) {
    const a = x - len / 2,
      b = x + len / 2;
    bar([a, y, z], [b, y, z], r, dye, flat, 12);
    for (const s of [a + 0.18, b - 0.21])
      bar([s, y, z], [s + 0.045, y, z], r + 0.007, tar, flat, 12);
    for (const s of [-1, 1]) {
      const p = x + s * (len / 2 + 0.003);
      curve(
        22,
        (t) => [p, y + 0.88 * r * t * sin(t * 11), z + 0.88 * r * t * cos(t * 11)],
        0.006,
        hemp,
      );
    }
  }
  bolt(-17.92, 1.285, 86.59, 3.11, 0.15, flax);
  bolt(-17.9, 1.563, 86.59, 3.05, 0.126, 0xb65d3b);
  for (const x of [left, right])
    for (const offset of [-0.04, 0.04])
      curve(
        13,
        (t) => [x + offset, 1.412 + 0.29 * cos(t * PI * 2), 86.59 + 0.18 * sin(t * PI * 2)],
        0.016,
        hemp,
      );

  // Wet timbers and irregular tide marks on the piles. Cordage between
  // piles sits to seaward so the full width of the timber deck stays open.
  for (let j = 0; j <= 4; j++) {
    const x = -35.78 + j * 5.39;
    for (const z of [81.14, 86.86]) {
      bar([x, -1.82, z], [x, -0.89, z], 0.145, 0x4a5040, wood, 10);
      for (let k = 0; k < 10; k++) {
        const angle = (k * PI) / 5;
        const p = [
          x + 0.14 * cos(angle),
          -0.91 - 0.15 * sin(k * 2.3 + x) ** 2,
          z + 0.14 * sin(angle),
        ];
        bar(p, [p[0], p[1] + 0.048, p[2]], 0.025, k % 3 ? 0x72694d : 0xb69f77, flat, 5, 0.012);
      }
    }
  }
  // Two drying nets, with cork floats above the weighted lower line.
  for (const [x, sag] of [
    [-30.39, 0.32],
    [-25, 0.22],
  ]) {
    const net = (u, v) => {
      const dip = sin(u * PI);
      return [
        x + 5.39 * u,
        0.34 - sag * dip - v * (0.68 + 0.16 * dip + 0.065 * sin(u * 13)),
        87 + 0.17 * dip + 0.046 * sin(19 * u) * v,
      ];
    };
    for (const v of [0, 1]) curve(24, (t) => net(t, v), v ? 0.012 : 0.024, v ? tar : hemp);
    for (let i = 0; i < 24; i++) {
      const u = i / 24;
      if (i % 3 === 1)
        bar(net(u, 0), net(u + 0.022, 0), 0.062, i % 2 ? 0xcf8744 : flax, wood, 8, 0.052);
      for (const sign of [-1, 1]) {
        const a = i + (sign === 1 ? 0 : 1);
        for (let j = 0; j < 3; j++) {
          const k = a + j * sign;
          if (k >= 0 && k <= 24 && k + sign >= 0 && k + sign <= 24)
            cord(net(k / 24, j / 3), net((k + sign) / 24, (j + 1) / 3), 0.008, 0x705d43);
        }
      }
    }
  }
  // Breast lines terminate at the merchant's rail, sampled from the same
  // hull stations as port.js. Neither line crosses the boarding gate.
  for (const sign of [-1, 1]) {
    const u = 0.5 + (sign * 9) / 32;
    const w =
      2.28 * (0.008 + 0.992 * sin(PI * Math.min(0.5, u) * 0.999) ** 0.69) * (1 - 0.37 * u ** 6);
    const end = [
      -11 - w * (0.29 + 0.71 * sin(1.83)),
      0.64 + 0.72 * (2 * u - 1) ** 4 + 0.29 * u,
      84 + 15.3 * (u - 0.5),
    ];
    const post = [-14.22, 0.33, 84 + 2.86 * sign];
    curve(
      11,
      (t) => [
        post[0] + (end[0] - post[0]) * t,
        post[1] + (end[1] - post[1]) * t - 0.27 * sin(PI * t),
        post[2] + (end[2] - post[2]) * t,
      ],
      0.032,
      hemp,
    );
  }
  // The derrick's static drum has two belaying points. Wrap the wood
  // inside its iron flanges, leaving the original running fall clear.
  for (const side of [-1, 1]) {
    const hub = -21.7 + 0.61 * side;
    bar([hub, 1.2, 81.49], [hub + 0.055 * side, 1.2, 81.49], 0.086, 0x9e7742, flat, 10);
    for (let j = 0; j < 7; j++) {
      const x = -21.7 + side * (0.179 + 0.047 * j);
      bar(
        [x, 1.2, 81.49],
        [x + 0.042 * side, 1.2, 81.49],
        0.168,
        j % 2 ? 0x926947 : hemp,
        flat,
        12,
      );
    }
  }
  const quay = finish('South Docks • dry store, nets and moorings');
  quay.position.set(dx, 0, dz);

  // Attach the suspended load to the existing, stationary iron sheave.
  // Everything below the hook swings as one rigid load. No tide bob on it.
  for (const x of [-0.57, 0.57])
    for (const z of [-0.38, 0.38]) cord([0, 0, 0], [x, -1.61, z], 0.022, hemp);
  for (let i = -2; i <= 2; i++) box(0, -1.61, 0.16 * i, 1.21, 0.08, 0.154, oak);
  for (const x of [-0.43, 0.43]) box(x, -1.7, 0, 0.119, 0.1, 0.82, tar);
  for (const z of [-0.172, 0.172]) bolt(0, -1.406, z, 0.91, 0.164, flax);
  bolt(0, -1.141, 0, 0.72, 0.157, 0x925141);
  const sling = finish('South Docks • cloth sling');
  sling.position.set(dx - 21.7, 1.89, dz + 79.49);
  return (t, range) => {
    quay.visible = sling.visible = range < 240;
    sling.rotation.z = 0.018 * sin(2.41 * t);
    sling.rotation.x = 0.026 * sin(2.55 * t + 0.4);
    sling.rotation.y = 0.055 * cos(0.72 * t);
  };
}

export async function dockLife({ scene, cam, mats, features }) {
  const place = features.has('place') && freight(scene, mats);
  const sound = features.has('sound') && dockSounds(cam);
  return (t, dt, state) => {
    const range = Math.hypot(cam.position.x - dx + 24, cam.position.z - dz - 84, cam.position.y);
    if (place) place(t, range);
    if (sound) sound(t, dt, state, range);
  };
}

// No audio context at module load. The campaign and preview use the same
// singleton. Consume state changes even when muted or high over the island.
function dockSounds(cam) {
  let ctx,
    master,
    wash,
    previousPaid,
    previousClash,
    previousTime,
    busyUntil = 0;
  function unlock() {
    ctx ??= gameAudio();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    if (master) return;
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    // Two softly filtered bands, moving independently, avoid an audible
    // loop point or hundreds of transient voices for individual ripples.
    const stream = ctx.createBufferSource();
    const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let seed = 2149;
    for (let i = 0; i < data.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      data[i] = seed / 2147483648 - 1;
    }
    stream.buffer = noise;
    stream.loop = true;
    wash = ctx.createGain();
    wash.gain.value = 0;
    wash.connect(master);
    for (const [hz, q] of [
      [390, 0.72],
      [1390, 1.5],
    ]) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = hz;
      filter.Q.value = q;
      stream.connect(filter).connect(wash);
    }
    stream.start();
  }
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && master) master.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
  });
  function ring(pos, coin) {
    const now = ctx.currentTime;
    if (!pos || busyUntil > now) return;
    const x = pos.x - cam.position.x,
      z = pos.z - cam.position.z;
    const dist = Math.hypot(x, z, cam.position.y - 1);
    if (dist > 65) return;
    const right = cam.matrixWorld.elements;
    const pan = ctx.createStereoPanner();
    pan.pan.value = (0.78 * (x * right[0] + z * right[2])) / Math.max(1, dist);
    pan.connect(master);
    busyUntil = now + 0.38;
    // Finite damped partials of a coin cluster or a shield rim.
    const tones = coin
      ? [
          [1498, 0],
          [2856, 0.009],
          [1950, 0.051],
          [3603, 0.072],
          [799, 0.095],
        ]
      : [
          [163, 0],
          [407, 0],
          [764, 0.004],
          [1153, 0.013],
          [2157, 0.016],
        ];
    tones.forEach(([hz, delay], i) => {
      const at = now + delay;
      const wave = ctx.createOscillator(),
        amp = ctx.createGain();
      const level = (coin ? 0.069 : 0.11) / ((1 + i * 0.5) * (1 + dist * 0.054));
      wave.frequency.value = hz;
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(level, at + 0.002);
      amp.gain.exponentialRampToValueAtTime(0.00001, at + 0.25);
      wave.connect(amp).connect(pan);
      wave.start(at);
      wave.stop(at + 0.26);
    });
  }
  return (t, dt, state, range) => {
    const continuous = state.time >= previousTime && state.time - previousTime < 0.35;
    const coin = continuous && !previousPaid && state.paid;
    const clash = continuous && !previousClash && state.clash;
    previousTime = state.time;
    previousPaid = state.paid;
    previousClash = state.clash;
    if (!master || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const on = !state.muted && !document.hidden;
    master.gain.setTargetAtTime(on ? 0.62 : 0, now, 0.022);
    if (!on) return;
    const ripple = 0.5 + 0.3 * Math.sin(t * 1.17) + 0.2 * Math.sin(t * 2.9 + 0.61);
    wash.gain.setTargetAtTime(Math.max(0, 1 - range / 95) * (0.026 + 0.053 * ripple), now, 0.16);
    if (coin) ring(state.clerk, true);
    if (clash) ring(state.patrol, false);
  };
}
