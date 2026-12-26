import { claimTime, type Village } from '../sim/holdings';
import { glow, oval, TAU, type Ink } from './year-land';

export function hamlet(
  ink: Ink,
  site: Village,
  tick: number,
  time: number,
  colors: Record<Village['owner'], string>,
) {
  const burned = tick < site.burnedUntil;
  const color = colors[site.owner];
  ink.save();
  ink.beginPath();
  ink.ellipse(4, 2, 58, 34, 0, 0, TAU);
  ink.strokeStyle = burned ? '#bc6641' : color;
  ink.globalAlpha = site.owner === 'neutral' && !burned ? 0.35 : 0.7;
  ink.lineWidth = 2;
  ink.setLineDash([7, 6]);
  ink.stroke();
  ink.restore();
  ink.save();
  ink.font = '600 13px Georgia, serif';
  ink.textAlign = 'center';
  ink.lineWidth = 3.5;
  ink.strokeStyle = '#11191ccc';
  ink.strokeText(site.name, 4, 52);
  ink.fillStyle = burned ? '#ffb38f' : '#f4e7c6';
  ink.fillText(site.name, 4, 52);
  ink.restore();
  if (burned) {
    glow(ink, -5, 3, 22, '#ff5212c0');
    for (let index = 0; index < 9; index++) {
      const age = (index / 9 + time * 0.4) % 1;
      const drift = 12 * Math.cos(index * 4) + 14 * age;
      oval(
        ink,
        drift,
        -6 - age * 50,
        5 + age * 9,
        7 + age * 8,
        `rgba(35,32,36,${0.72 - age * 0.7})`,
      );
      oval(ink, drift - 7, 8 - age * 26, 1.5, 2, index % 2 ? '#ffe691' : '#fe7424');
    }
    return;
  }
  if (site.taking !== 'neutral') {
    const fraction = site.raidSeconds
      ? site.raidSeconds / site.raidLimit
      : site.seconds / claimTime(site);
    for (const [amount, stroke] of [
      [1, '#152129'],
      [fraction, colors[site.taking]],
    ] as const) {
      ink.beginPath();
      ink.ellipse(4, 2, 58, 34, 0, -TAU / 4, (amount - 0.25) * TAU);
      ink.strokeStyle = stroke;
      ink.lineWidth = 4;
      ink.stroke();
    }
  }
}
