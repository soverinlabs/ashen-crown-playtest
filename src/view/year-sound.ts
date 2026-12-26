import type { Senses } from '../brain';
import { rank } from '../sim/captains';

export class Horn {
  private audio?: AudioContext;
  muted = false;
  wake() {
    if (!window.AudioContext || this.muted) return;
    this.audio ??= new AudioContext();
    if (this.audio.state === 'suspended') void this.audio.resume();
  }
  play(cue: 'order' | 'hit' | 'loss' | 'oath' | 'crown' | 'error') {
    const audio = this.audio;
    if (this.muted || !audio || audio.state !== 'running') return;
    const notes = {
      order: [196, 294],
      hit: [88, 52],
      loss: [220, 147, 98],
      oath: [294, 392],
      crown: [196, 294, 392, 494, 587],
      error: [123, 110],
    }[cue];
    const drum = cue === 'hit',
      slow = cue === 'loss' || cue === 'crown';
    notes.forEach((tone, index) => {
      const start = audio.currentTime + index * (slow ? 0.2 : drum ? 0.025 : 0.075);
      const length = slow ? 0.9 : drum ? 0.14 : 0.35;
      const source = audio.createOscillator(),
        volume = audio.createGain();
      source.type = drum ? 'sine' : 'triangle';
      source.frequency.setValueAtTime(tone, start);
      source.frequency.exponentialRampToValueAtTime(tone * (drum ? 0.27 : 0.99), start + length);
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(drum ? 0.18 : 0.075, start + 0.009);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + length);
      source.connect(volume).connect(audio.destination);
      source.start(start);
      source.stop(start + length);
    });
  }
}

/** What the valley sounds like right now; the war's state decides it, the view only listens. */
export type Air = {
  rain: number;
  blizzard: number;
  season: 0 | 1 | 2;
  dusk: boolean;
  fighting: number;
  burning: number;
  paused: boolean;
};
type Bed = { gain: GainNode; filter: BiquadFilterNode };

// A living valley under the war: wind, river, birds and crickets by season, fires and battle din.
export class Valley {
  private audio?: AudioContext;
  private master?: GainNode;
  private beds?: Record<'wind' | 'river' | 'din' | 'fire', Bed>;
  private next = {
    bird: 0,
    cricket: 0,
    crackle: 0,
    clash: 0,
    bar: 0,
    sighted: 0,
    thud: 0,
    owl: 0,
    wolf: 0,
    moan: 0,
  };
  private tick = 0;
  private wraiths = 0;
  private grain?: AudioBuffer;
  private bar = 0;
  muted = false;

  private noise(audio: AudioContext, brown: boolean) {
    const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let index = 0; index < data.length; index++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[index] = brown ? last * 3.5 : white;
    }
    return buffer;
  }
  private bed(
    audio: AudioContext,
    buffer: AudioBuffer,
    type: BiquadFilterType,
    hz: number,
    q = 0.7,
  ) {
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = 0.6 + Math.random() * 0.5;
    const filter = audio.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    const gain = audio.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.master!);
    source.start();
    return { gain, filter };
  }
  wake() {
    if (!window.AudioContext || this.muted) return;
    if (!this.audio) {
      const audio = (this.audio = new AudioContext());
      this.master = audio.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(audio.destination);
      const buffer = this.noise(audio, false);
      this.beds = {
        wind: this.bed(audio, this.noise(audio, true), 'lowpass', 420),
        river: this.bed(audio, buffer, 'bandpass', 700, 0.5),
        din: this.bed(audio, buffer, 'bandpass', 1700, 1.4),
        fire: this.bed(audio, buffer, 'highpass', 2600),
      };
    }
    if (this.audio.state === 'suspended') void this.audio.resume();
  }
  mute(muted: boolean) {
    this.muted = muted;
    if (this.master && this.audio)
      this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.audio.currentTime, 0.2);
  }
  private tone(
    hz: number,
    to: number,
    start: number,
    length: number,
    loud: number,
    type: OscillatorType = 'sine',
  ) {
    const audio = this.audio!;
    const source = audio.createOscillator(),
      volume = audio.createGain();
    source.type = type;
    source.frequency.setValueAtTime(hz, start);
    source.frequency.exponentialRampToValueAtTime(to, start + length);
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(loud, start + length * 0.15);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(volume).connect(this.master!);
    source.start(start);
    source.stop(start + length + 0.02);
  }
  // A plucked string: two detuned voices through a soft filter, like a lute in the next room.
  private pluck(hz: number, start: number, loud: number, length = 1.8) {
    const audio = this.audio!;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, start);
    filter.frequency.exponentialRampToValueAtTime(700, start + length);
    const volume = audio.createGain();
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(loud, start + 0.008);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + length);
    filter.connect(volume).connect(this.master!);
    for (const [type, detune] of [
      ['triangle', -4],
      ['sine', 5],
    ] as const) {
      const voice = audio.createOscillator();
      voice.type = type;
      voice.frequency.value = hz;
      voice.detune.value = detune;
      voice.connect(filter);
      voice.start(start);
      voice.stop(start + length + 0.05);
    }
  }
  // Steel on steel: inharmonic partials that ring briefly, like two blades meeting.
  private clash(start: number, loud: number) {
    const audio = this.audio!;
    const volume = audio.createGain();
    volume.gain.setValueAtTime(loud, start);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
    volume.connect(this.master!);
    for (const hz of [1187, 1733, 2651, 3420]) {
      const voice = audio.createOscillator();
      voice.type = 'triangle';
      voice.frequency.setValueAtTime(hz * (0.98 + Math.random() * 0.04), start);
      voice.connect(volume);
      voice.start(start);
      voice.stop(start + 0.6);
    }
  }
  // A heavy blow: a deep falling body under a low thump of noise, like a ram on a gate.
  private boom(start: number, loud: number) {
    const audio = this.audio!;
    const body = audio.createOscillator(),
      volume = audio.createGain();
    body.frequency.setValueAtTime(72, start);
    body.frequency.exponentialRampToValueAtTime(30, start + 0.6);
    volume.gain.setValueAtTime(loud, start);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.7);
    body.connect(volume).connect(this.master!);
    body.start(start);
    body.stop(start + 0.75);
    this.burst(start, 0.25, loud * 0.8, 320, 90, 0.8);
  }
  // Thunder: a bright crack, then a long low roll.
  private thunder(start: number, size: number) {
    this.burst(start, 0.18, 0.12 * size, 3200, 700, 0.9);
    this.burst(start + 0.08, 3.2 * size, 0.1 * size, 220, 55, 0.5);
    this.burst(start + 0.9, 2 * size, 0.05 * size, 160, 60, 0.6);
  }
  // Ice giving way: sharp cracks that ping and drop in pitch.
  private crack(start: number, count: number) {
    for (let index = 0; index < count; index++) {
      const at = start + index * 0.16 + Math.random() * 0.12;
      this.burst(at, 0.05, 0.08, 4200, 1800, 4);
      this.tone(2600 - index * 260, 380, at, 0.35, 0.014);
    }
  }
  private drum(start: number, loud: number) {
    const audio = this.audio!;
    const body = audio.createOscillator(),
      volume = audio.createGain();
    body.frequency.setValueAtTime(110, start);
    body.frequency.exponentialRampToValueAtTime(48, start + 0.35);
    volume.gain.setValueAtTime(loud, start);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
    body.connect(volume).connect(this.master!);
    body.start(start);
    body.stop(start + 0.5);
  }
  // One bar of music: a chord walked as an arpeggio in D dorian, slower and lower in winter,
  // with a low drum under it while armies are fighting. Quiet by design: it sits under the valley.
  private music(air: Air, start: number) {
    const D = 146.83;
    const steps = [0, 2, 3, 5, 7, 9, 10]; // D dorian
    const note = (degree: number, octave = 0) =>
      D * 2 ** (octave + Math.floor(degree / 7) + steps[((degree % 7) + 7) % 7] / 12);
    const chords = air.season === 2 ? [0, 5, 3, 4] : [0, 6, 3, 0, 4, 6, 3, 4];
    const root = chords[this.bar % chords.length];
    const length = air.season === 2 ? 3.4 : air.dusk ? 3 : 2.6;
    const loud = air.season === 2 ? 0.022 : 0.028;
    this.pluck(note(root, -1), start, loud * 0.9, length * 1.2);
    const shape = [root, root + 2, root + 4, root + 7];
    const notes = air.season === 2 ? 3 : 4;
    for (let index = 0; index < notes; index++) {
      const pick = shape[index === 3 && Math.random() < 0.4 ? 2 : index];
      this.pluck(note(pick), start + 0.08 + index * (length / (notes + 1)), loud, 1.6);
    }
    if (this.bar % 2 === 1 && Math.random() < (air.season === 2 ? 0.35 : 0.55)) {
      const high = root + [4, 7, 9, 11][Math.floor(Math.random() * 4)];
      this.pluck(note(high, 1), start + length * 0.62, loud * 0.55, 2.2);
    }
    if (air.fighting > 2)
      for (let beat = 0; beat < 4; beat++)
        this.drum(start + beat * (length / 4), Math.min(0.09, 0.025 + air.fighting * 0.006));
    this.bar++;
    this.next.bar = start + length;
  }
  // A struck bell: inharmonic partials that ring out, like a village chapel across the fields.
  private bell(hz: number, start: number, loud: number, length = 2.6) {
    for (const [ratio, share, decay] of [
      [1, 1, 1],
      [2.0, 0.5, 0.7],
      [2.76, 0.35, 0.5],
      [5.4, 0.18, 0.3],
    ] as const)
      this.tone(hz * ratio, hz * ratio * 0.998, start, length * decay, loud * share);
  }
  // A short burst of filtered noise: hammer taps, crackle, a whoosh of flame.
  private burst(start: number, length: number, loud: number, hz: number, to: number, q = 1.2) {
    const audio = this.audio!;
    const source = audio.createBufferSource();
    source.buffer = this.grain ??= this.noise(audio, false);
    source.playbackRate.value = 0.8 + Math.random() * 0.4;
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(hz, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + length);
    const volume = audio.createGain();
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(loud, start + Math.min(0.01, length * 0.2));
    volume.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(volume).connect(this.master!);
    source.start(start, Math.random());
    source.stop(start + length + 0.02);
  }
  // A brass call: sawtooth through a lowpass that opens as the note swells.
  private horn(hz: number, start: number, length: number, loud: number) {
    const audio = this.audio!;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(300, start);
    filter.frequency.linearRampToValueAtTime(1300, start + length * 0.4);
    filter.frequency.exponentialRampToValueAtTime(400, start + length);
    const volume = audio.createGain();
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(loud, start + length * 0.25);
    volume.gain.setValueAtTime(loud, start + length * 0.7);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + length);
    filter.connect(volume).connect(this.master!);
    for (const detune of [-6, 6]) {
      const voice = audio.createOscillator();
      voice.type = 'sawtooth';
      voice.frequency.value = hz;
      voice.detune.value = detune;
      voice.connect(filter);
      voice.start(start);
      voice.stop(start + length + 0.05);
    }
  }
  // A slow swell of strings for the turn of a season.
  private swell(notes: number[], start: number, length: number, loud: number) {
    const audio = this.audio!;
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(500, start);
    filter.frequency.linearRampToValueAtTime(1800, start + length * 0.5);
    filter.frequency.linearRampToValueAtTime(600, start + length);
    const volume = audio.createGain();
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(loud, start + length * 0.45);
    volume.gain.linearRampToValueAtTime(0, start + length);
    filter.connect(volume).connect(this.master!);
    for (const hz of notes)
      for (const detune of [-8, 0, 8]) {
        const voice = audio.createOscillator();
        voice.type = 'sawtooth';
        voice.frequency.value = hz;
        voice.detune.value = detune;
        voice.connect(filter);
        voice.start(start);
        voice.stop(start + length + 0.05);
      }
  }

  /** Moments worth hearing, found by comparing two looks at the war. Only what this side can see. */
  /** A short cue when a character or the world speaks, so a voice is heard before it is read. */
  speak(who: 'veyra' | 'captain' | 'rival-captain' | 'ruler' | 'vale' | 'moment', mood = 0) {
    const audio = this.audio;
    if (!audio || this.muted) return;
    const now = audio.currentTime + 0.02;
    if (who === 'veyra') {
      // Her motif: a low minor figure on the lute over a dark swell; brighter when pleased, lower when angry.
      const root = mood > 0 ? 220 : mood < 0 ? 174.61 : 196;
      [1, 1.189, 1.498].forEach((ratio, index) =>
        this.pluck(root * ratio, now + index * 0.11, 0.028, 2.4),
      );
      this.swell([root / 2, (root / 2) * 1.498], now, 2.2, 0.02);
    } else if (who === 'captain' || who === 'rival-captain') {
      // A wooden knock and a short call: higher for yours, lower for hers.
      const hz = who === 'captain' ? 523.25 : 392;
      this.burst(now, 0.05, 0.05, 1800, 900, 3);
      this.pluck(hz, now + 0.03, 0.035, 0.6);
      this.pluck(hz * 1.335, now + 0.11, 0.028, 0.7);
    } else if (who === 'ruler') {
      this.bell(659.25, now, 0.03, 2.2);
      this.bell(987.77, now + 0.12, 0.018, 1.8);
    } else if (who === 'vale') {
      // The Vale: wind through chimes.
      this.burst(now, 0.9, 0.05, 900, 2400, 1.5);
      [1318.5, 1567.98, 1975.53].forEach((hz, index) =>
        this.bell(hz, now + 0.12 + index * 0.17, 0.02, 2),
      );
    } else {
      // A named moment: two drum strokes and a brass call.
      this.drum(now, 0.09);
      this.drum(now + 0.18, 0.07);
      this.horn(293.66, now + 0.2, 0.5, 0.035);
      this.horn(440, now + 0.42, 1.1, 0.038);
    }
  }

  notice(before: Senses, info: Senses) {
    this.tick = info.tick;
    this.wraiths = info.ashen?.bands.length ?? 0;
    const audio = this.audio;
    if (!audio || this.muted || before.tick === info.tick) return;
    const now = audio.currentTime + 0.02;
    const side = info.side;
    const was = new Map((before.villages ?? []).map((site) => [site.id, site]));
    let claimed = false,
      lost = false,
      burned = false;
    for (const site of info.villages ?? []) {
      const old = was.get(site.id);
      if (!old) continue;
      if (site.owner === side && old.owner !== side) claimed = true;
      if (old.owner === side && site.owner !== side) lost = true;
      if (info.tick < site.burnedUntil && before.tick >= old.burnedUntil) burned = true;
    }
    if (claimed) {
      this.bell(587.33, now, 0.05);
      this.bell(880, now + 0.32, 0.04);
    }
    if (lost) {
      this.bell(293.66, now, 0.05, 3.2);
      this.bell(277.18, now + 0.45, 0.04, 3.2);
    }
    if (burned) {
      this.burst(now, 1.4, 0.22, 300, 2400, 0.8);
      for (let pop = 0; pop < 7; pop++)
        this.burst(now + 0.3 + Math.random() * 1.6, 0.04, 0.14, 3200, 2600, 3);
    }
    const builtBefore = before.realm.keep?.built.length ?? 0;
    if ((info.realm.keep?.built.length ?? 0) > builtBefore) {
      for (let tap = 0; tap < 3; tap++) this.burst(now + tap * 0.17, 0.07, 0.06, 2100, 1500, 4);
      for (const [index, hz] of [293.66, 369.99, 440].entries())
        this.pluck(hz, now + 0.6 + index * 0.06, 0.03, 2.2);
    }
    const ranks = (senses: Senses) =>
      (senses.realm.captains ?? []).map((captain) => rank(captain.xp)).join();
    if (ranks(info) !== ranks(before)) {
      for (const [index, hz] of [293.66, 369.99, 440, 587.33].entries())
        this.horn(hz, now + index * 0.2, index === 3 ? 1.2 : 0.3, 0.035);
    }
    if (info.foes.length >= 2 && before.foes.length === 0 && now >= this.next.sighted) {
      this.horn(98, now, 1.8, 0.05);
      this.horn(146.83, now + 0.15, 1.6, 0.03);
      this.next.sighted = now + 40;
    }
    if (info.home < before.home - 4 && now >= this.next.thud) {
      this.tone(90, 38, now, 0.6, 0.12);
      this.burst(now, 0.5, 0.08, 900, 200, 0.7);
      this.next.thud = now + 1.2;
    }
    // Captains: a rout, a captain swayed away, one starting to waver, a reward paid; and a rival seen breaking.
    const mine = info.realm.captains ?? [],
      were = before.realm.captains ?? [];
    let routed = false,
      swayed = false,
      wavering = false,
      rewarded = false;
    mine.forEach((leader, index) => {
      const old = were[index];
      if (!old) return;
      if (leader.routUntil > info.tick && old.routUntil <= before.tick) routed = true;
      if (leader.asideUntil > info.tick && old.asideUntil <= before.tick) swayed = true;
      if (leader.loyalty <= 3 && old.loyalty > 3) wavering = true;
      if (leader.loyalty > old.loyalty && info.realm.gold <= before.realm.gold - 30)
        rewarded = true;
    });
    const fleeing = (senses: Senses) =>
      new Set(senses.foes.filter((foe) => foe.captain?.fleeing).map((foe) => foe.captain!.army));
    const rivalsFleeing = fleeing(info),
      rivalsBefore = fleeing(before);
    const rivalRouted = [...rivalsFleeing].some((army) => !rivalsBefore.has(army));
    if (routed) {
      [392, 330, 262, 196].forEach((hz, index) => this.horn(hz, now + index * 0.16, 0.28, 0.035));
      this.burst(now, 0.9, 0.06, 1200, 300, 0.7);
    }
    if (rivalRouted) {
      this.horn(293.66, now, 0.22, 0.03);
      this.horn(440, now + 0.2, 0.7, 0.032);
    }
    if (swayed) {
      this.bell(196, now, 0.04, 3.4);
      this.horn(98, now + 0.2, 2.2, 0.035);
    }
    if (wavering) {
      this.pluck(146.83, now, 0.04, 2.4);
      this.pluck(155.56, now + 0.18, 0.035, 2.4);
    }
    if (rewarded)
      for (let coin = 0; coin < 5; coin++)
        this.tone(2400 + Math.random() * 900, 2200, now + coin * 0.07, 0.18, 0.05);

    // Spies and rumours, from this side's news: a tocsin when our spy is caught, a brighter alarm when our
    // watch catches theirs, a soft rising figure when a report starts, a whisper with each rumour.
    type Line = { tick: number; text: string; caught?: boolean; rumour?: boolean };
    const fresh = (info.news as Line[]).filter((item) => item.tick > before.tick);
    // The Ashen and the broken crown.
    const heard = (part: string) => fresh.some((item) => item.text.includes(part));
    if (heard('The barrows stir') || heard('The barrows wake')) {
      // A low, beating drone under a far bell.
      this.horn(73.42, now, 4, 0.032);
      this.horn(77.78, now + 0.25, 3.6, 0.022);
      this.bell(146.83, now + 0.6, 0.03, 4.5);
    }
    if (heard('is blighted')) this.bell(207.65, now, 0.035, 3.5);
    if (heard('fell to the Ashen')) {
      this.bell(196, now, 0.05, 4.2);
      this.bell(185, now + 0.7, 0.04, 4.2);
      this.horn(65.41, now + 0.2, 3, 0.04);
    }
    if (heard('barrow') && heard('sealed the')) {
      for (const [index, hz] of [392, 493.88, 587.33, 783.99].entries())
        this.bell(hz, now + index * 0.12, 0.03, 3);
    }
    if (heard('cleansed'))
      for (const [index, hz] of [440, 554.37, 659.25].entries())
        this.pluck(hz, now + index * 0.1, 0.03);
    if (heard('shard at') || heard('shard ·')) {
      // A shard found: a high shimmer climbing.
      for (let index = 0; index < 8; index++)
        this.tone(
          1174.66 * 2 ** ((index / 12) * 2),
          1174.66 * 2 ** ((index / 12) * 2),
          now + index * 0.07,
          0.5,
          0.03,
        );
    }
    if (heard('reforged the Ashen Crown')) {
      this.swell([146.83, 220, 293.66, 369.99, 440], now, 5, 0.022);
      for (let index = 0; index < 4; index++) this.drum(now + index * 0.45, 0.05);
    }
    // The courts: war drums for a feud, a funeral bell for a ruler, a fanfare for the heir, wedding bells.
    if (heard('Feud declared') || heard('has begun.')) {
      for (let beat = 0; beat < 6; beat++)
        this.drum(now + beat * 0.32, beat % 3 === 0 ? 0.06 : 0.035);
      this.horn(110, now + 0.1, 1.6, 0.025);
    }
    if (heard('won the feud'))
      for (const [index, hz] of [293.66, 440].entries())
        this.horn(hz, now + index * 0.3, 0.9, 0.025);
    if (heard(' is dead ('))
      for (let toll = 0; toll < 3; toll++) this.bell(174.61, now + toll * 1.1, 0.045, 3.6);
    if (heard('takes the seat of'))
      for (const [index, hz] of [392, 493.88, 587.33, 783.99].entries())
        this.horn(hz, now + 2.6 + index * 0.16, index === 3 ? 1 : 0.25, 0.028);
    if (heard('sealed a marriage pact'))
      for (let ring = 0; ring < 6; ring++)
        this.bell([783.99, 659.25, 587.33][ring % 3], now + ring * 0.2, 0.025, 1.8);
    if (heard('called its banners')) this.horn(196, now, 1.4, 0.03);
    // Captains in the field: a duel opens with horns and a drum roll and rings with steel while both
    // armies wait; the winner gets a fanfare, a fallen captain a slow toll, a capture a falling lute.
    if (heard('Both armies stand still')) {
      this.horn(146.83, now, 1.2, 0.03);
      this.horn(220, now + 0.5, 1.4, 0.026);
      for (let beat = 0; beat < 10; beat++) this.drum(now + 1 + beat * 0.12, 0.02 + beat * 0.004);
    }
    const dueling = (
      info as Senses & { heroes?: { challenges: Array<{ ring: unknown }> } }
    ).heroes?.challenges.some((match) => match.ring);
    if (dueling && Math.random() < 0.6) {
      this.clash(now + Math.random() * 0.4, 0.022);
      if (Math.random() < 0.35) this.clash(now + 0.5 + Math.random() * 0.2, 0.016);
    }
    if (heard('in the duel.'))
      for (const [index, hz] of [293.66, 369.99, 440, 587.33].entries())
        this.horn(hz, now + index * 0.18, index === 3 ? 1.1 : 0.3, 0.026);
    if (heard(' was killed.') || heard(' executed ')) {
      for (let toll = 0; toll < 4; toll++) this.bell(130.81, now + toll * 1.4, 0.04, 4);
      this.horn(98, now + 0.3, 3, 0.02);
    }
    if (heard(' captured '))
      [392, 329.63, 261.63, 196].forEach((hz, index) =>
        this.pluck(hz, now + index * 0.2, 0.03, 1.6),
      );
    // While a side holds all three shards, a heartbeat drum counts the reforging down.
    const crown = (info as Senses & { relics?: { crown?: { side: string; start: number } | null } })
      .relics?.crown;
    if (crown) {
      const left = 60 - (info.tick - crown.start);
      this.drum(now, left <= 10 ? 0.07 : 0.045);
      if (left <= 10) this.drum(now + 0.28, 0.05);
    }
    // The living land: thunder when lightning strikes, a roar of flame, the river rising, ice that cracks.
    if (heard('Lightning struck') || heard('Lightning set')) this.thunder(now, 1);
    if (heard(' alight.')) {
      this.burst(now + 0.2, 1.6, 0.09, 260, 2400, 0.7);
      this.burst(now + 0.5, 2.4, 0.05, 1400, 500, 0.9);
    }
    if (heard(' is ash.')) this.burst(now, 2.2, 0.04, 700, 160, 0.6);
    if (heard('River floods at')) this.thunder(now + 0.4, 0.5);
    if (heard('The river has flooded')) {
      this.burst(now, 3.5, 0.09, 180, 900, 0.5);
      this.burst(now + 0.8, 3, 0.05, 1200, 2600, 0.6);
      this.horn(82.41, now + 0.3, 2.6, 0.02);
    }
    if (heard('The flood broke the')) {
      this.boom(now, 0.07);
      for (let snap = 0; snap < 4; snap++)
        this.burst(now + 0.1 + snap * 0.13, 0.08, 0.08, 1300 - snap * 180, 700, 3);
    }
    if (heard('Ice cracking')) this.crack(now, 5);
    if (heard('The ice broke.')) {
      this.crack(now, 3);
      this.burst(now + 0.5, 1.8, 0.08, 400, 140, 0.7);
    }
    // Sieges: a ram's beat on the gate, the crash when it gives, a tower coming down, the sally horn,
    // bow strings from the towers, hammers fitting ladders.
    type Wall = { gate: { hp: number }; towers: Array<{ hp: number; fired: number }> };
    const walls = (senses: Senses) =>
      (senses as Senses & { siege?: { home: Wall; rival: Wall } }).siege;
    const after = walls(info),
      prior = walls(before);
    if (after && prior) {
      for (const key of ['home', 'rival'] as const) {
        if (after[key].gate.hp < prior[key].gate.hp && after[key].gate.hp > 0)
          this.boom(now, key === 'home' ? 0.08 : 0.06);
        for (const tower of after[key].towers)
          if (tower.fired > before.tick && tower.hp > 0)
            this.burst(now + Math.random() * 0.3, 0.12, 0.03, 2400, 600, 4);
      }
    }
    if (heard('keep is broken.')) {
      this.boom(now, 0.12);
      this.burst(now + 0.05, 1.6, 0.14, 900, 120, 0.6);
      for (let snap = 0; snap < 6; snap++)
        this.burst(now + 0.15 + Math.random() * 0.9, 0.07, 0.07, 1600, 800, 3);
    }
    if (heard('A tower falls')) {
      this.boom(now, 0.1);
      this.burst(now + 0.1, 2.6, 0.1, 500, 70, 0.5);
    }
    if (heard('sallies from the gate')) {
      for (const [index, hz] of [196, 246.94, 293.66].entries())
        this.horn(hz, now + index * 0.22, index === 2 ? 1.4 : 0.3, 0.03);
      for (let beat = 0; beat < 6; beat++) this.drum(now + 0.7 + beat * 0.14, 0.045);
    }
    if (heard('Siege camp at')) {
      this.horn(98, now, 2.4, 0.03);
      for (let beat = 0; beat < 4; beat++) this.drum(now + 0.4 + beat * 0.6, 0.05);
    }
    if (heard('fitted ladders'))
      for (let tap = 0; tap < 5; tap++) this.burst(now + tap * 0.15, 0.06, 0.06, 900, 600, 5);
    if (heard('A tower stands again'))
      [293.66, 392].forEach((hz, index) => this.bell(hz, now + index * 0.3, 0.025, 2.4));
    if (fresh.some((item) => item.caught)) {
      for (let ring = 0; ring < 4; ring++) this.bell(698.46, now + ring * 0.22, 0.03, 1.4);
      this.tone(80, 40, now + 0.9, 0.5, 0.08);
    } else if (fresh.some((item) => item.text.startsWith('Caught a spy'))) {
      for (let ring = 0; ring < 3; ring++) this.bell(880, now + ring * 0.16, 0.042, 1.2);
    } else if (fresh.some((item) => item.text.startsWith('Spy reporting'))) {
      [440, 554.37, 659.25].forEach((hz, index) => this.pluck(hz, now + index * 0.09, 0.025, 1.4));
    }
    if (fresh.some((item) => item.rumour)) {
      this.burst(now, 0.6, 0.05, 2600, 4200, 2.5);
      this.pluck(1174.66, now + 0.15, 0.018, 1.8);
    }

    if (!before.winner && info.winner) {
      if (info.winner === side) {
        // Bells from every court, then the horns.
        [587.33, 739.99, 880, 1174.66].forEach((hz, index) =>
          this.bell(hz, now + index * 0.28, 0.036, 3.4),
        );
        [293.66, 369.99, 440, 587.33, 440, 587.33].forEach((hz, index) =>
          this.horn(hz, now + 1.2 + index * 0.24, index === 5 ? 2.4 : 0.32, 0.032),
        );
        this.swell([73.42, 146.83, 185, 220, 293.66], now + 1.2, 6, 0.016);
      } else {
        this.horn(73.42, now, 3.2, 0.04);
        this.horn(69.3, now + 1.6, 3.6, 0.04);
        this.bell(220, now + 0.4, 0.04, 4.2);
        this.swell([73.42, 87.31, 110, 146.83], now + 0.8, 7, 0.016);
      }
    }
    for (const turn of [480, 960])
      if (before.tick < turn && info.tick >= turn)
        this.swell(
          turn === 960 ? [73.42, 110, 174.61, 220] : [73.42, 146.83, 185, 220],
          now,
          5,
          0.024,
        );
  }

  listen(air: Air) {
    const audio = this.audio,
      beds = this.beds;
    if (!audio || !beds || this.muted || audio.state !== 'running') return;
    const now = audio.currentTime;
    const quiet = air.paused ? 0.45 : 1;
    const wobble = 0.5 + 0.5 * Math.sin(now * 0.23) * Math.sin(now * 0.071);
    const level = (bed: Bed, value: number) =>
      bed.gain.gain.setTargetAtTime(value * quiet, now, 0.6);
    level(
      beds.wind,
      [0.05, 0.035, 0.11][air.season] * (0.6 + wobble) + air.rain * 0.04 + air.blizzard * 0.08,
    );
    beds.wind.filter.frequency.setTargetAtTime(
      (air.season === 2 ? 520 : 340) + 380 * wobble + air.rain * 1100 + air.blizzard * 540,
      now,
      0.8,
    );
    level(beds.river, air.season === 2 ? 0.01 : air.season === 0 ? 0.055 : 0.035);
    level(beds.din, Math.min(0.09, air.fighting * 0.008));
    level(beds.fire, Math.min(0.05, air.burning * 0.02));
    if (air.paused) return;
    if (now > this.next.bar - 0.15) this.music(air, Math.max(now, this.next.bar));
    // Night falls late in each season and the next opens at dawn (as drawn by the valley's life layer).
    const day = this.tick % 480;
    const night = this.tick < 1440 && (day >= 430 || (this.tick >= 480 && day < 20));
    const dawn = this.tick >= 480 && day >= 10 && day < 70;
    if (air.season < 2 && !air.dusk && !night && now > this.next.bird) {
      const base = 2300 + Math.random() * 1800;
      const notes = 2 + Math.floor(Math.random() * 4);
      for (let index = 0; index < notes; index++)
        this.tone(base, base * (0.8 + Math.random() * 0.5), now + index * 0.11, 0.09, 0.012);
      // The dawn chorus: birds call more often as the season opens.
      this.next.bird = now + (dawn ? 0.5 + Math.random() * 1.2 : 1.5 + Math.random() * 4);
    }
    if (this.wraiths && now > this.next.moan) {
      // Wraiths in sight: two cold voices sliding down against each other.
      for (const [index, start] of [220, 233.08].entries()) {
        const voice = audio.createOscillator(),
          volume = audio.createGain();
        voice.type = 'sine';
        voice.frequency.setValueAtTime(start, now + index * 0.3);
        voice.frequency.exponentialRampToValueAtTime(start * 0.6, now + index * 0.3 + 2.6);
        volume.gain.setValueAtTime(0, now + index * 0.3);
        volume.gain.linearRampToValueAtTime(0.02, now + index * 0.3 + 0.8);
        volume.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.3 + 2.8);
        voice.connect(volume).connect(this.master!);
        voice.start(now + index * 0.3);
        voice.stop(now + index * 0.3 + 2.9);
      }
      this.next.moan = now + Math.max(4, 11 - this.wraiths * 1.5) + Math.random() * 4;
    }
    if (night && air.season < 2 && now > this.next.owl) {
      // An owl: two soft hoots, the second longer.
      const pitch = 360 + Math.random() * 40;
      this.tone(pitch, pitch * 0.94, now, 0.32, 0.03);
      this.tone(pitch * 0.98, pitch * 0.9, now + 0.45, 0.7, 0.032);
      this.next.owl = now + 6 + Math.random() * 7;
    }
    if (night && air.season === 2 && now > this.next.wolf) {
      // A wolf far off in the winter night: a long rising and falling howl.
      const voice = audio.createOscillator(),
        volume = audio.createGain(),
        shake = audio.createOscillator(),
        depth = audio.createGain();
      voice.frequency.setValueAtTime(380, now);
      voice.frequency.linearRampToValueAtTime(640, now + 0.9);
      voice.frequency.linearRampToValueAtTime(560, now + 2.4);
      voice.frequency.linearRampToValueAtTime(420, now + 3.2);
      shake.frequency.value = 5.5;
      depth.gain.value = 9;
      shake.connect(depth).connect(voice.frequency);
      volume.gain.setValueAtTime(0, now);
      volume.gain.linearRampToValueAtTime(0.022, now + 0.5);
      volume.gain.linearRampToValueAtTime(0.018, now + 2.4);
      volume.gain.exponentialRampToValueAtTime(0.0001, now + 3.3);
      voice.connect(volume).connect(this.master!);
      voice.start(now);
      shake.start(now);
      voice.stop(now + 3.4);
      shake.stop(now + 3.4);
      this.next.wolf = now + 14 + Math.random() * 16;
    }
    if (air.season === 1 && (air.dusk || night) && now > this.next.cricket) {
      for (let index = 0; index < 6; index++)
        this.tone(4400, 4300, now + index * 0.045, 0.03, 0.006, 'square');
      this.next.cricket = now + 0.6 + Math.random() * 0.9;
    }
    if (air.burning && now > this.next.crackle) {
      this.tone(900 + Math.random() * 900, 200, now, 0.04, 0.03, 'sawtooth');
      this.next.crackle = now + 0.05 + Math.random() * 0.35;
    }
    if (air.fighting && now > this.next.clash) {
      const ring = 1800 + Math.random() * 1600;
      this.tone(ring, ring * 0.97, now, 0.22, 0.012, 'triangle');
      this.tone(ring * 1.48, ring * 1.4, now, 0.15, 0.007, 'triangle');
      this.next.clash = now + Math.max(0.12, 1.4 / air.fighting) + Math.random() * 0.4;
    }
  }
}
