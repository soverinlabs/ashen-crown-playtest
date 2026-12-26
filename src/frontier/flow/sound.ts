import { gameAudio } from '../audio';
import { SCALE, type FrontierContext } from '../types';
import type { Point } from './camera';
import type { Intel } from './survey';

export function sound(ctx: FrontierContext) {
  let mix: ReturnType<typeof orchestra> | undefined;
  let context: AudioContext | undefined;

  function unlock() {
    context ??= gameAudio();
    if (!context) return;
    mix ??= orchestra(ctx, context);
    mix.resume();
  }
  function prelude() {
    context ??= gameAudio();
    if (!context) return;
    if (context.state === 'running') unlock();
    else
      context.onstatechange = () => {
        if (context?.state === 'running' && !mix) unlock();
      };
  }
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) mix?.suspend();
    else mix?.resume();
  });
  return {
    prelude,
    suspend: () => mix?.suspend(),
    resume: () => mix?.resume(),
    skip: () => ctx.emit('stop-voice', null),
    order: (attack: boolean) => mix?.horn(attack),
    claim: () => mix?.bells(),
    street: (cue: 'step' | 'paint' | 'cart' | 'whistle') => mix?.street(cue),
    oath: () => mix?.oath(),
    crossing: (river: boolean) => mix?.crossing(river),
    riders: (pos: Point) => mix?.riders(pos),
    contact: (info: Intel, clash: boolean) => mix?.contact(info, clash),
    finale: (victory: boolean) => mix?.finale(victory),
    update: (info: Intel) => mix?.update(info),
  };
}

function orchestra(ctx: FrontierContext, audio: AudioContext) {
  const master = audio.createGain();
  const music = audio.createGain();
  master.gain.value = 0.58;
  music.connect(master);
  master.connect(audio.createDynamicsCompressor()).connect(audio.destination);
  const echo = audio.createDelay();
  echo.delayTime.value = 0.284;
  const tail = audio.createGain();
  tail.gain.value = 0.19;
  master.connect(echo).connect(tail).connect(echo);
  tail.connect(audio.destination);
  const noise = audio.createBuffer(1, audio.sampleRate * 5, audio.sampleRate);
  const data = noise.getChannelData(0);
  for (let index = 0; index < data.length; index++) data[index] = Math.random() * 2 - 1;

  function source(center: number, width: number, pan: number) {
    const breath = audio.createBufferSource();
    breath.buffer = noise;
    breath.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = center;
    filter.Q.value = width;
    const gain = audio.createGain();
    gain.gain.value = 0;
    const stereo = audio.createStereoPanner();
    stereo.pan.value = pan;
    breath.connect(filter).connect(gain).connect(stereo).connect(master);
    return { breath, filter, gain: gain.gain, pan: stereo.pan };
  }
  const wind = source(280, 0.77, -0.28);
  const reeds = source(720, 1.9, 0.55);
  const water = source(1800, 0.43, 0);
  for (const bed of [wind, reeds, water]) bed.breath.start(0, Math.random() * 5);
  const spatial = (pos: Point) => {
    const { position, matrixWorld } = ctx.camera;
    const east = pos.x * SCALE - position.x;
    const south = pos.z * SCALE - position.z;
    const distance = Math.hypot(east, south, position.y);
    return {
      pan:
        (east * matrixWorld.elements[0] + south * matrixWorld.elements[2]) / Math.max(1, distance),
      volume: 1 / (1 + distance / 65),
    };
  };

  function note(
    start: number,
    hz: number,
    end: number,
    length: number,
    strength: number,
    rise: number,
    pan = 0,
    bus = master,
    wave: OscillatorType = 'sine',
  ) {
    const voice = audio.createOscillator();
    const gain = audio.createGain();
    const stereo = audio.createStereoPanner();
    stereo.pan.value = pan;
    voice.type = wave;
    voice.frequency.setValueAtTime(hz, start);
    voice.frequency.exponentialRampToValueAtTime(end, start + length * 0.75);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(strength, start + rise);
    gain.gain.exponentialRampToValueAtTime(0.00001, start + length);
    voice.connect(gain).connect(stereo).connect(bus);
    voice.start(start);
    voice.stop(start + length);
  }
  function crunch(start: number, center: number, length: number, power: number, pan: number) {
    const hit = source(center, 0.75, pan);
    hit.gain.setValueAtTime(power, start);
    hit.gain.exponentialRampToValueAtTime(0.0001, start + length);
    hit.breath.start(start, Math.random() * 4);
    hit.breath.stop(start + length);
  }

  let lastCall = -5;
  function horn(charge: boolean) {
    const now = audio.currentTime;
    crunch(now, 1500, 0.095, 0.21, 0);
    note(now, charge ? 173 : 133, 57, 0.28, 0.23, 0.006);
    if (now - lastCall < 0.65) return;
    lastCall = now;
    for (const [index, base] of (charge ? [146.83, 220] : [110]).entries()) {
      for (const [harmonic, volume] of [0.13, 0.071, 0.045, 0.013, 0.009].entries()) {
        const pitch = base * (harmonic + 1);
        note(now + index * 0.43, pitch * 0.982, pitch, 2.6, volume, 0.19, -0.29);
      }
    }
  }
  function riders(pos: Point) {
    const { pan } = spatial(pos);
    for (let beat = 0; beat < 5; beat++) {
      for (const offset of [0, 0.09, 0.21]) {
        const start = audio.currentTime + beat * 0.45 + offset;
        const power = (1 - beat / 6) * (offset ? 0.12 : 0.24);
        note(start, 125, 43, 0.34, power, 0.012, pan);
        crunch(start, 360, 0.18, power, pan);
      }
    }
  }
  function bells() {
    for (const [index, pitch] of [440, 329.63, 293.66].entries()) {
      for (const ratio of [1, 2.01, 2.73, 4.07]) {
        note(
          audio.currentTime + index * 0.73,
          pitch * ratio,
          pitch * ratio,
          4.5 / Math.sqrt(ratio),
          0.115 / ratio,
          0.007,
          0.26,
        );
      }
    }
  }

  function crossing(river: boolean) {
    const now = audio.currentTime;
    const chord = river ? [587.33, 880, 1174.66, 1318.5] : [36.71, 73.42, 110, 146.83, 220];
    for (const [index, pitch] of chord.entries()) {
      const pan = (2 * index) / (chord.length - 1) - 1;
      const start = now + (river ? 0.21 : 0.08) * index;
      note(
        start,
        pitch * (river ? 1 : 0.972),
        pitch,
        river ? 3 : 5,
        (river ? 0.032 : 0.14) / (1 + index * 0.4),
        river ? 0.021 : 0.65,
        pan * 0.68,
        music,
      );
    }
  }

  let battleUntil = -1;
  let silenceUntil = -1;
  let nextBird = 4.3;
  let nextStep = 0;
  let nextBeat = 0;
  let beat = 0;
  function contact(info: Intel, clash: boolean) {
    const now = audio.currentTime;
    if (!info.shots.length) return;
    if (clash || battleUntil < now) {
      silenceUntil = now + (clash ? 2.65 : 1.2);
      music.gain.cancelScheduledValues(now);
      music.gain.setTargetAtTime(0, now, 0.032);
      nextBeat = silenceUntil;
    }
    battleUntil = now + 5;
    for (const shot of info.shots.slice(0, 2)) {
      const { pan, volume } = spatial(shot.to);
      const start = now + 0.31 + Math.random() * 0.055;
      const pitch = 510 + Math.random() * 290;
      crunch(start, 1350, 0.12, 0.16 * volume, pan);
      note(start, 154, 75, 0.15, 0.13 * volume, 0.006, pan, master, 'triangle');
      for (const partial of [1, 1.48, 2.32, 3.17]) {
        note(
          start,
          pitch * partial,
          pitch * partial * 0.977,
          0.31 / partial,
          (0.069 * volume) / partial,
          0.003,
          pan,
        );
      }
    }
  }
  function update(info: Intel) {
    const now = audio.currentTime;
    const inBattle = now < battleUntil;
    const hush = now < silenceUntil;
    const river = spatial({ x: 0, z: ctx.camera.position.z / SCALE });
    const gust = Math.sin(now * 0.65) * 0.5 + Math.sin(now * 0.27) * 0.5;
    wind.filter.frequency.setTargetAtTime(245 + 110 * gust, now, 0.4);
    wind.gain.setTargetAtTime(0.23 + gust * 0.08, now, 0.6);
    reeds.gain.setTargetAtTime(0.039 - gust * 0.026, now, 0.38);
    water.gain.setTargetAtTime(hush ? 0 : river.volume ** 2 * 0.17, now, 0.24);
    water.pan.setTargetAtTime(river.pan, now, 0.15);
    if (hush) return;
    music.gain.setTargetAtTime(inBattle ? 0.72 : 0.6, now, 0.64);
    if (now >= nextBeat) {
      const root = [73.42, 65.41, 55, 73.42][Math.floor(beat / 4) % 4];
      if (beat % 4 === 0 || inBattle) {
        for (const [index, ratio] of [1, 1.003, 1.5, 3, 4.01].entries()) {
          const hz = root * ratio;
          note(
            now,
            hz,
            hz * 1.002,
            inBattle ? 1.8 : 10,
            0.096 / (index + 1),
            inBattle ? 0.12 : 2.1,
            index % 2 ? -0.45 : 0.45,
            music,
            'triangle',
          );
        }
      }
      if (inBattle) note(now, 114, 39, 0.62, 0.24, 0.009, 0, music);
      const melody = [
        293.66, 0, 220, 329.63, 349.23, 0, 329.63, 0, 220, 0, 196, 164.81, 146.83, 0, 0, 0,
      ][beat % 16];
      if (melody) note(now, melody, melody * 0.998, 4.7, 0.063, 0.34, 0.17, music);
      beat++;
      nextBeat = now + (inBattle ? 0.54 : 1.46);
    }
    if (!inBattle && now >= nextBird) {
      const pan = Math.random() * 1.6 - 0.8;
      const pitch = 1570 + Math.random() * 820;
      for (let call = 0; call < 3; call++) {
        note(
          now + 0.2 * call,
          pitch + call * 130,
          pitch * (call === 2 ? 0.72 : 1.34),
          0.21,
          0.022,
          0.05,
          pan,
        );
      }
      nextBird = now + 7 + Math.random() * 12;
    }
    if (now >= nextStep) {
      const moving = info.own.filter((unit) => unit.moving);
      for (const unit of moving.slice(0, 5)) {
        const { volume, pan } = spatial(unit);
        const start = now + Math.random() * 0.095;
        const mounted = unit.kind === 'commander' || unit.kind === 'scout';
        note(start, mounted ? 104 : 137, 48, 0.26, 0.15 * volume, 0.012, pan);
        crunch(start, 460, 0.2, 0.27 * volume, pan);
        crunch(start + (mounted ? 0.14 : 0.074), mounted ? 290 : 2500, 0.13, 0.105 * volume, pan);
      }
      nextStep = now + 0.46;
    }
  }
  return {
    finale(victory: boolean) {
      const now = audio.currentTime;
      music.gain.cancelScheduledValues(now);
      music.gain.setTargetAtTime(0, now, 0.15);
      const cadence = victory
        ? [73.42, 110, 146.83, 220, 293.66, 440]
        : [220, 196, 146.83, 110, 82.41, 73.42];
      cadence.forEach((pitch, index) =>
        note(
          now + index * 0.54,
          pitch,
          pitch * 0.997,
          7,
          0.11,
          0.32,
          index % 2 ? 0.22 : -0.22,
          master,
          'triangle',
        ),
      );
    },
    resume: () => audio.resume(),
    suspend: () => audio.suspend(),
    street(cue: 'step' | 'paint' | 'cart' | 'whistle') {
      const now = audio.currentTime;
      if (cue === 'whistle') {
        note(now, 970, 1480, 0.16, 0.08, 0.025);
        return note(now + 0.14, 1480, 1070, 0.24, 0.065, 0.016);
      }
      if (cue === 'paint') return crunch(now, 940, 0.62, 0.085, 0);
      const cart = cue === 'cart';
      note(now, cart ? 164 : 106, 54, cart ? 0.38 : 0.18, cart ? 0.16 : 0.078, 0.008);
      crunch(now, cart ? 630 : 380, cart ? 0.32 : 0.16, cart ? 0.18 : 0.09, cart ? -0.28 : 0.19);
    },
    horn,
    riders,
    bells,
    oath: () => note(audio.currentTime, 82.41, 73.42, 3.6, 0.24, 0.27, 0, master, 'triangle'),
    crossing,
    contact,
    update,
  };
}
