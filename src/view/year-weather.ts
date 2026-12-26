// The sky over the valley: drifting cloud shadows, pollen, fireflies, snow, rain and blizzards.
// It reads named state only and never changes the rules. Math.random is fine here: this is the view.

export type Sky = {
  season: 0 | 1 | 2;
  dusk: boolean;
  /** 0 to 1, how hard it is raining (a rain front from the world schedule) */
  rain: number;
  /** 0 to 1, how hard a winter blizzard is blowing */
  blizzard: number;
  paused: boolean;
};
/** Where the camera is looking, in screen pixels, so cloud shadows move with the ground. */
export type Look = { x: number; y: number; scale: number };

type Mote = { x: number; y: number; z: number; phase: number; size: number };

const CLOUDS = 6;
// Each effect owns its own run of motes so they never pull on each other's.
const POLLEN = 0,
  FIREFLY = 80,
  SNOW = 140,
  RAIN = 560,
  MOTES = 900;

export class Weather {
  readonly canvas = document.createElement('canvas');
  private ink = this.canvas.getContext('2d')!;
  private reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private motes: Mote[] = [];
  private clouds = Array.from({ length: CLOUDS }, (_, index) => ({
    x: Math.random() * 2400 - 1200,
    y: Math.random() * 1400 - 700,
    width: 420 + Math.random() * 380,
    depth: 0.42 + Math.random() * 0.2,
    speed: 7 + index * 1.6,
  }));
  private last = 0;
  private air = { rain: 0, blizzard: 0, snow: 0, dusk: 0, pollen: 0 };

  constructor(below: HTMLCanvasElement) {
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.style.pointerEvents = 'none';
    below.after(this.canvas);
    for (let index = 0; index < MOTES; index++)
      this.motes.push({
        x: Math.random(),
        y: Math.random(),
        z: 0.35 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        size: Math.random(),
      });
  }

  private fit() {
    const density = Math.min(2, devicePixelRatio || 1);
    const width = Math.round(innerWidth * density),
      depth = Math.round(innerHeight * density);
    if (this.canvas.width !== width || this.canvas.height !== depth) {
      this.canvas.width = width;
      this.canvas.height = depth;
    }
    this.ink.setTransform(density, 0, 0, density, 0, 0);
  }

  draw(sky: Sky, now: number, look: Look = { x: 0, y: 0, scale: 1 }) {
    const seconds = now / 1000;
    const dt = Math.min(0.1, Math.max(0, seconds - this.last));
    this.last = seconds;
    const step = sky.paused || this.reduced ? 0 : dt;
    const ease = (from: number, to: number, rate: number) =>
      from + (to - from) * (1 - Math.exp(-dt * rate));
    const air = this.air;
    air.rain = ease(air.rain, sky.rain, 0.8);
    air.blizzard = ease(air.blizzard, sky.blizzard, 0.8);
    air.snow = ease(air.snow, sky.season === 2 ? 1 : 0, 0.5);
    air.dusk = ease(air.dusk, sky.dusk ? 1 : 0, 0.6);
    air.pollen = ease(air.pollen, sky.season === 0 ? 1 : sky.season === 1 ? 0.45 : 0, 0.5);
    this.fit();
    const ink = this.ink,
      width = innerWidth,
      depth = innerHeight;
    ink.clearRect(0, 0, width, depth);

    // Cloud shadows slide over the ground and move with it when the camera pans.
    const shade = (sky.season === 2 ? 0.07 : 0.13) * (1 - air.dusk * 0.7) + air.rain * 0.08;
    for (const cloud of this.clouds) {
      cloud.x += cloud.speed * step;
      cloud.y += cloud.speed * 0.32 * step;
      if (cloud.x > 1400) {
        cloud.x -= 2800;
        cloud.y = Math.random() * 1400 - 700;
      }
      if (cloud.y > 800) cloud.y -= 1600;
      const left = width / 2 + (cloud.x - look.x) * look.scale,
        top = depth / 2 + (cloud.y - look.y) * look.scale;
      const radius = cloud.width * look.scale;
      if (left < -radius || left > width + radius || top < -radius || top > depth + radius)
        continue;
      ink.save();
      ink.translate(left, top);
      ink.scale(1, cloud.depth);
      const fill = ink.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius);
      fill.addColorStop(0, `rgba(8,18,28,${shade})`);
      fill.addColorStop(0.55, `rgba(8,18,28,${shade * 0.6})`);
      fill.addColorStop(1, 'rgba(8,18,28,0)');
      ink.fillStyle = fill;
      ink.beginPath();
      ink.arc(0, 0, radius, 0, Math.PI * 2);
      ink.fill();
      ink.restore();
    }

    // Dusk: a warm glow low in the sky that cools toward the top.
    if (air.dusk > 0.01) {
      const glow = ink.createLinearGradient(0, 0, 0, depth);
      glow.addColorStop(0, `rgba(40,44,92,${0.22 * air.dusk})`);
      glow.addColorStop(0.55, `rgba(255,140,70,${0.07 * air.dusk})`);
      glow.addColorStop(1, `rgba(255,120,60,${0.12 * air.dusk})`);
      ink.fillStyle = glow;
      ink.fillRect(0, 0, width, depth);
    }

    const wind = 18 + air.blizzard * 260 + air.rain * 60;
    const motes = this.motes;

    // Spring and summer: pollen and seed fluff in the light; fireflies at summer dusk.
    if (air.pollen > 0.02) {
      const count = Math.round(70 * air.pollen * (1 - air.rain));
      for (let index = 0; index < count; index++) {
        const mote = motes[POLLEN + index];
        mote.x +=
          ((wind * 0.25 + Math.sin(seconds * 0.6 + mote.phase) * 9) * step * mote.z) / width;
        mote.y += ((Math.cos(seconds * 0.5 + mote.phase) * 7 - 3) * step * mote.z) / depth;
        mote.x = (mote.x + 1) % 1;
        mote.y = (mote.y + 1) % 1;
        const shine = 0.35 + 0.35 * Math.sin(seconds * 1.7 + mote.phase);
        ink.fillStyle = `rgba(255,244,205,${shine * air.pollen * mote.z * (1 - air.dusk)})`;
        ink.beginPath();
        ink.arc(mote.x * width, mote.y * depth, 0.8 + mote.size * 1.3 * mote.z, 0, Math.PI * 2);
        ink.fill();
      }
    }
    if (sky.season === 1 && air.dusk > 0.05) {
      for (let index = FIREFLY; index < SNOW; index++) {
        const mote = motes[index];
        const blink = Math.max(0, Math.sin(seconds * (0.8 + mote.size) + mote.phase * 3)) ** 6;
        if (blink < 0.02) continue;
        const left = (mote.x + Math.sin(seconds * 0.21 + mote.phase) * 0.03 + 1) % 1;
        const top = 0.35 + ((mote.y + Math.cos(seconds * 0.17 + mote.phase) * 0.02 + 1) % 1) * 0.6;
        const glow = ink.createRadialGradient(
          left * width,
          top * depth,
          0,
          left * width,
          top * depth,
          12 * mote.z,
        );
        glow.addColorStop(0, `rgba(222,255,140,${0.9 * blink * air.dusk})`);
        glow.addColorStop(1, 'rgba(222,255,140,0)');
        ink.fillStyle = glow;
        ink.fillRect(left * width - 13, top * depth - 13, 26, 26);
      }
    }

    // Winter: snow in three depths, thick and sideways in a blizzard.
    if (air.snow > 0.02) {
      const count = Math.round((110 + air.blizzard * 310) * air.snow);
      for (let index = 0; index < count; index++) {
        const mote = motes[SNOW + index];
        const fall = (22 + 48 * mote.z) * (1 + air.blizzard * 1.6);
        mote.y += (fall * step) / depth;
        mote.x += ((wind * mote.z + Math.sin(seconds + mote.phase) * 12) * step) / width;
        if (mote.y > 1) {
          mote.y -= 1;
          mote.x = Math.random();
        }
        mote.x = (mote.x + 1) % 1;
        const size = (0.8 + mote.size * 1.9) * mote.z * (1 + air.blizzard * 0.4);
        ink.fillStyle = `rgba(244,250,255,${(0.45 + 0.45 * mote.z) * air.snow})`;
        ink.beginPath();
        if (air.blizzard > 0.3)
          ink.ellipse(mote.x * width, mote.y * depth, size * 2.6, size * 0.8, 0.25, 0, Math.PI * 2);
        else ink.arc(mote.x * width, mote.y * depth, size, 0, Math.PI * 2);
        ink.fill();
      }
      if (air.blizzard > 0.01) {
        const haze = ink.createLinearGradient(0, 0, width, depth);
        haze.addColorStop(0, `rgba(226,238,248,${0.46 * air.blizzard})`);
        haze.addColorStop(0.5, `rgba(226,238,248,${0.2 * air.blizzard})`);
        haze.addColorStop(1, `rgba(226,238,248,${0.5 * air.blizzard})`);
        ink.fillStyle = haze;
        ink.fillRect(0, 0, width, depth);
      }
    }

    // Rain fronts: a grey cast and slanting streaks.
    if (air.rain > 0.02) {
      ink.fillStyle = `rgba(20,34,46,${0.16 * air.rain})`;
      ink.fillRect(0, 0, width, depth);
      ink.strokeStyle = `rgba(200,218,232,${0.42 * air.rain})`;
      ink.lineWidth = 1;
      ink.beginPath();
      const count = Math.round(320 * air.rain);
      for (let index = 0; index < count; index++) {
        const mote = motes[RAIN + index];
        mote.y += ((700 + 500 * mote.z) * step) / depth;
        mote.x += (wind * 2 * step) / width;
        if (mote.y > 1) {
          mote.y -= 1;
          mote.x = Math.random();
        }
        mote.x = (mote.x + 1) % 1;
        const left = mote.x * width,
          top = mote.y * depth,
          length = 10 + 14 * mote.z;
        ink.moveTo(left, top);
        ink.lineTo(left - length * 0.22, top - length);
      }
      ink.stroke();
    }
  }
}
