import { hills, keeps, mills, woods } from '../../sim/year';
import type { Point } from './camera';
import type { Intel } from './survey';

export const east = (site: Point) => 720 + 10 * site.x;
export const south = (site: Point) => 450 + 10 * site.z;
export const gates = {
  player: { x: keeps.player.x - 37 / 5, z: 0 },
  enemy: { x: keeps.enemy.x + 37 / 5, z: 0 },
};
export const ink = '#402d1b';
export const compass = { x: 51, z: -34 };
export const paint = { player: '#1b4365', enemy: '#912e20', neutral: '#674b29' };
export const current = (height: number) =>
  720 + Math.sin(height / 39) * 3 + Math.cos(height / 14) * 1.5;
export const nameX = (site: Point) =>
  east(site) + (Math.abs(site.x) < 9 ? Math.sign(site.x) * 46 : 0);

function penitent(pen: CanvasRenderingContext2D, offering: boolean) {
  pen.save();
  pen.translate(offering ? 1404 : 35, offering ? 30 : 620);
  pen.scale(offering ? -1 : 1, 1);
  pen.strokeStyle = '#382614';
  function cut(shape: string, shade = 0) {
    const path = new Path2D(shape);
    pen.save();
    pen.fillStyle = ['#e5ca91', '#c7a36a', '#997447', '#624629'][shade];
    pen.fill(path);
    pen.lineWidth = 1.2;
    pen.stroke(path);
    pen.clip(path);
    pen.lineWidth = 0.55;
    for (let row = -130; row < 350; row += shade ? 2.7 : 4.5) {
      pen.beginPath();
      pen.moveTo(0, row);
      pen.bezierCurveTo(52, row - 33, 107, row - 31, 280, row - 128);
      if (shade >= 2) {
        pen.moveTo(0, row);
        pen.lineTo(260, row + 124);
      }
      pen.stroke();
    }
    pen.restore();
  }
  cut(
    'M-8 217L19 123Q23 89 64 85L115 107L137 170Q177 158 208 193L217 222L154 209L105 223L39 207Z',
    2,
  );
  cut('M33 207L63 115L104 103L127 172L189 178L150 191L79 182L60 203L65 173Z', 1);
  cut('M66 101Q51 57 80 43Q123 28 133 78L129 87L135 106L126 104L118 122L106 131L98 156L84 119Z', 1);
  cut('M86 79L117 82L129 87L121 92L135 106L124 102L119 111L106 105L98 94L91 99Z');
  cut('M79 80L92 83L97 106L112 116L124 108L117 128L107 138L94 158L95 137L80 116L78 137L63 98Z', 3);
  cut('M54 80L52 37L72 59L75 13L92 50L108 7L112 52L142 24L130 65L155 53L136 86Q96 65 54 80Z', 1);
  cut('M54 80Q89 62 136 86L132 92Q94 73 54 87Z');
  cut('M74 62L75 18L84 57ZM95 57L108 12L106 57ZM119 62L141 26L128 68Z', 3);
  cut('M6 149Q27 70 75 97L104 140L80 135L40 144Z', 1);
  cut('M8 146Q38 123 103 140L105 147Q53 132 4 156Z');
  if (offering) {
    cut('M42 147L69 137L107 169L167 147L173 165L109 201L88 197Z', 1);
    cut('M78 143L113 168L165 145L169 153L104 181Z');
    cut('M157 148L178 126L179 134L175 143L211 145L237 130L231 145L211 157L173 164L162 160Z');
    cut('M151 147L160 141L177 167L166 174Z', 2);
  } else {
    cut('M166 112L174 109L184 113L180 199L174 217L168 201Z');
    cut('M168 113L171 65L164 57L174 45L184 57L178 66L181 113Z', 2);
    cut('M137 109L172 105L213 110L217 120L176 115L133 122Z');
    cut('M38 148L74 137L89 155L141 101L153 119L94 189L74 190Z', 1);
    cut('M133 108L154 87L180 84L194 108L188 107L178 96L182 109L174 110L167 98L165 110L144 120Z');
    cut('M121 115L132 103L151 124L142 135Z', 2);
  }
  pen.lineWidth = 1.3;
  pen.stroke(
    new Path2D(
      'M112 87L123 92L113 92M101 110L107 129L100 141M89 113L91 131M58 150L86 184L100 188M25 145Q56 131 89 139M36 129Q53 105 73 111',
    ),
  );
  pen.restore();
}

export function etching(info: Intel, road: (left: number, top: number) => void) {
  const paper = document.createElement('canvas');
  paper.className = 'fr-vellum';
  paper.width = 2160;
  paper.height = 1350;
  const pen = paper.getContext('2d')!;
  pen.scale(1.5, 1.5);
  let seed = 3023;
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const line = (...coords: number[]) => {
    pen.beginPath();
    for (let index = 0; index < coords.length; index += 2)
      pen.lineTo(coords[index], coords[index + 1]);
    pen.stroke();
  };
  function circle(left: number, top: number, radius: number, fill?: string) {
    pen.beginPath();
    pen.arc(left, top, radius, 0, 2 * Math.PI);
    if (fill) {
      pen.fillStyle = fill;
      pen.fill();
    }
    pen.stroke();
  }
  const ground = pen.createRadialGradient(600, 370, 40, 700, 420, 862);
  ground.addColorStop(0, '#eddcb2');
  ground.addColorStop(0.61, '#dabe87');
  ground.addColorStop(0.86, '#ba915a');
  ground.addColorStop(1, '#79502b');
  pen.fillStyle = ground;
  pen.fillRect(0, 0, 1440, 900);
  for (const size of [150, 54, 18, 6, 1]) {
    const grain = document.createElement('canvas');
    grain.width = Math.ceil(paper.width / size);
    grain.height = Math.ceil(paper.height / size);
    const brush = grain.getContext('2d')!;
    const data = brush.createImageData(grain.width, grain.height);
    const bytes = new Uint32Array(data.data.buffer);
    for (let index = 0; index < bytes.length; index++)
      bytes[index] = ((roll() * 256) << 24) | 0x183750;
    brush.putImageData(data, 0, 0);
    pen.globalCompositeOperation = 'overlay';
    pen.globalAlpha = size === 1 ? 0.33 : 0.145;
    pen.drawImage(grain, 0, 0, 1440, 900);
  }
  pen.globalCompositeOperation = 'source-over';
  pen.globalAlpha = 1;
  pen.save();
  pen.beginPath();
  pen.rect(25, 25, 1390, 850);
  pen.clip();
  pen.strokeStyle = ink;
  pen.lineWidth = 0.65;
  pen.lineJoin = 'round';
  for (const left of [355, 720, 1085]) {
    const fold = pen.createLinearGradient(left - 36, 0, left + 44, 0);
    fold.addColorStop(0, '#41180600');
    fold.addColorStop(0.43, '#41180621');
    fold.addColorStop(0.46, '#fff4c52e');
    fold.addColorStop(1, '#fff4ce00');
    pen.fillStyle = fold;
    pen.fillRect(left - 36, 0, 80, 900);
  }
  pen.globalAlpha = 0.18;
  for (let index = 0; index < 9700; index++) {
    const left = roll() * 1440;
    const top = roll() * 900;
    line(left, top, left + 1 + roll() ** 5 * 8, top - roll());
  }
  for (let index = 0; index < 24; index++) {
    const angle = (index * Math.PI) / 12;
    line(
      east(compass),
      south(compass),
      east(compass) + Math.cos(angle) * 1500,
      south(compass) + Math.sin(angle) * 1500,
    );
  }
  pen.globalAlpha = 1;
  function peak(left: number, top: number, size: number) {
    pen.save();
    pen.translate(left, top);
    const flank = (step: number) => step * (0.65 + 0.09 * Math.cos(step * 0.19)) + roll() * 2;
    const ridge = (step: number) => step * 0.19 * Math.sin(step * 0.16) + step * 0.19;
    pen.beginPath();
    for (let step = size; step >= 0; step -= 2) pen.lineTo(-flank(step), step - size);
    for (let step = 0; step <= size; step += 2) pen.lineTo(flank(step), step - size);
    const tint = pen.createLinearGradient(0, -size, 0, 0);
    tint.addColorStop(0, '#f3e6bf');
    tint.addColorStop(0.82, '#d2b886');
    tint.addColorStop(1, '#d2b88600');
    pen.fillStyle = tint;
    pen.fill();
    pen.stroke();
    for (let step = 2; step < size; step += 1.5) {
      const middle = ridge(step);
      const height = step - size;
      pen.globalAlpha = 0.92 - (step / size) ** 3 * 0.78;
      line(
        middle,
        height,
        middle * 0.48 - step * 0.18,
        height + 3,
        -flank(step) + 1,
        height + step * 0.22,
      );
      if (roll() < 0.36) line(middle + roll() * 3, height, flank(step) - 2, height + 5);
    }
    pen.restore();
  }
  for (const base of [114, 842]) {
    for (let row = 0; row < 3; row++) {
      if (base === 842 && row === 2) penitent(pen, false);
      for (let left = -15; left < 1490; left += 12 + roll() * 26) {
        const wave = Math.sin(left * 0.018 + row) * 17 + Math.cos(left * 0.026) * 11;
        const gap = Math.min(1, Math.abs(left - 720) / 200);
        peak(left, base + wave + (row - 1) * 26 + roll() * 18, (26 + roll() * 76) * gap);
      }
    }
  }
  for (const hill of hills) {
    for (let row = 0; row < 3; row++) {
      for (let column = -2; column <= 2; column++) {
        peak(east(hill) + column * 26 + roll() * 18, south(hill) + row * 17, 22 + roll() * 38);
      }
    }
  }
  const [red, elder, glass, salt, high] = info.seats;
  const [hazel, rye, grey, slate, fen, barley, chalk, alder, thorn, gold] = info.villages!;
  const north = { x: 0, z: -14 },
    lower = { x: 0, z: 14 };
  const fork = { x: -37.4, z: -1.8 },
    bend = { x: 37.4, z: 1.8 };
  for (const path of [
    [
      fork,
      hazel,
      red,
      rye,
      { x: -13.6, z: -16.2 },
      { x: -3.6, z: -14 },
      north,
      { x: 3.6, z: -14 },
      salt,
      chalk,
      mills.enemy,
      keeps.enemy,
    ],
    [
      bend,
      thorn,
      high,
      gold,
      { x: 13.6, z: 16.2 },
      { x: 3.6, z: 14 },
      lower,
      { x: -3.6, z: 14 },
      elder,
      grey,
      mills.player,
      keeps.player,
    ],
    [rye, grey],
    [chalk, gold],
    [slate, elder, fen, north],
    [alder, salt, glass, barley, lower],
    [gates.player, keeps.player, fork, { x: -26.2, z: -11.6 }, { x: -15.4, z: -11.4 }, fen],
    [gates.enemy, keeps.enemy, bend, { x: 26.2, z: 11.6 }, { x: 15.4, z: 11.4 }, barley],
  ]) {
    pen.beginPath();
    pen.moveTo(east(path[0]), south(path[0]));
    for (const [index, end] of path.slice(1).entries()) {
      const start = path[index];
      const across = east(end) - east(start),
        down = south(end) - south(start);
      const bend = (from: number, length: number, offset: number, progress: number) => {
        const remaining = 1 - progress;
        return (
          from +
          3 * remaining * remaining * progress * (length * 0.35 + offset * 0.16) +
          3 * remaining * progress * progress * (length * 0.64 - offset * 0.11) +
          progress ** 3 * length
        );
      };
      const steps = Math.ceil(Math.hypot(across, down) / 2);
      for (let step = 1; step <= steps; step++) {
        const left = bend(east(start), across, down, step / steps);
        const top = bend(south(start), down, -across, step / steps);
        pen.lineTo(left, top);
        road(left, top);
      }
    }
    pen.strokeStyle = '#774525bb';
    pen.lineWidth = 5;
    pen.stroke();
    pen.strokeStyle = '#d6af74';
    pen.lineWidth = 2.7;
    pen.stroke();
  }
  pen.strokeStyle = ink;
  pen.lineWidth = 0.8;
  function tree(left: number, top: number, size: number) {
    pen.save();
    pen.translate(left, top);
    pen.scale(size, size);
    pen.fillStyle = '#8b9166';
    const pine = new Path2D('M0 -17L-4 -9L-2 -10L-6 -4L-3 -5L-7 0L0 -1L6 0L3 -5L5 -4L2 -10L4 -9Z');
    pen.fill(pine);
    pen.stroke(pine);
    line(0, -14, 0, 3);
    line(-4, -2, 0, -6, -3, -5, 0, -9, -2, -9, 0, -12);
    line(-6, 3, 3, 3);
    pen.restore();
  }
  for (const forest of [
    ...woods,
    { x: -49, z: 12 },
    { x: 46, z: -14 },
    { x: -49, z: -17 },
    { x: 49, z: 15 },
  ]) {
    const wash = pen.createRadialGradient(
      east(forest),
      south(forest),
      8,
      east(forest),
      south(forest),
      108,
    );
    wash.addColorStop(0, '#314e3b78');
    wash.addColorStop(1, '#314e3b00');
    pen.fillStyle = wash;
    pen.fillRect(east(forest) - 110, south(forest) - 110, 220, 220);
    const trees = Array.from({ length: 128 }, () => ({
      left: east(forest) + (roll() - roll()) * 109,
      top: south(forest) + (roll() - roll()) * 68,
    }));
    for (const pine of trees.sort((first, second) => first.top - second.top))
      tree(pine.left, pine.top, 0.48 + roll() * 0.65);
  }
  pen.beginPath();
  for (let height = 0; height < 901; height += 2) pen.lineTo(current(height), height);
  pen.strokeStyle = '#344d4b';
  pen.lineWidth = 50;
  pen.stroke();
  pen.strokeStyle = '#708783';
  pen.lineWidth = 47;
  pen.stroke();
  for (let offset = -34; offset <= 34; offset += 2) {
    pen.lineWidth = 0.75;
    pen.strokeStyle =
      Math.abs(offset) > 24 ? '#5a4125a8' : roll() > 0.55 ? '#e3dfb296' : '#263e379c';
    pen.beginPath();
    for (let height = 0; height < 904; height += 4) {
      const left = current(height) + offset + Math.sin(height / 8 + offset * 0.28) + roll() * 1.8;
      if (roll() < 0.17) pen.moveTo(left, height);
      else pen.lineTo(left, height);
    }
    pen.stroke();
  }
  pen.strokeStyle = ink;
  pen.lineWidth = 1;
  for (const ford of [north, lower]) {
    const top = south(ford);
    for (let left = 686; left < 754; left += 4) {
      pen.fillStyle = roll() < 0.5 ? '#c5a367' : '#d6b881';
      pen.fillRect(left, top - 7, 4, 14);
      pen.strokeRect(left, top - 7 + roll(), 4, 14);
    }
    line(684, top - 5, 756, top - 5);
    line(684, top + 5, 756, top + 5);
  }
  pen.textAlign = 'center';
  function label(text: string, left: number, top: number, font: string) {
    pen.save();
    pen.font = `${font} Baskerville, Palatino, Georgia`;
    pen.strokeStyle = '#e9d2a1';
    pen.lineWidth = 4;
    pen.strokeText(text, left, top);
    pen.fillStyle = '#312116';
    pen.fillText(text, left, top);
    pen.restore();
  }
  function town(site: Point, name: string, size: number) {
    pen.save();
    pen.translate(east(site), south(site));
    pen.scale(size, size);
    pen.save();
    pen.strokeStyle = '#49311ca8';
    pen.lineWidth = 0.85;
    for (let row = 0; row < 21; row++) {
      const depth = Math.sin(row * 0.157) * 31;
      line(row * 2 - 22, 7, row * 2 - 22 + depth, 7 - depth * 0.55);
    }
    pen.restore();
    pen.fillStyle = '#d7bb83';
    for (const offset of [-14, 12, 0, -7, 7]) {
      const roof = offset === 0 ? -27 : -8 - roll() * 10;
      pen.fillStyle = '#e5d0a1';
      pen.fillRect(offset - 5, roof, 10, 7 - roof);
      pen.strokeRect(offset - 5, roof, 10, 7 - roof);
      pen.fillStyle = ink;
      pen.beginPath();
      pen.moveTo(offset - 7, roof);
      pen.lineTo(offset, roof - 10);
      pen.lineTo(offset + 7, roof);
      pen.fill();
      for (let row = roof + 2; row < 4; row += 5) {
        pen.fillRect(offset - 3, row, 1.8, 3);
        pen.fillRect(offset + 1, row, 1, 3);
      }
      for (let row = roof + 1; row < 6; row += 2) line(offset - 5, row, offset - 1, row - 1);
    }
    pen.fillStyle = '#c6a06a';
    pen.fillRect(-22, 0, 44, 9);
    pen.strokeRect(-22, 0, 44, 9);
    pen.fillStyle = ink;
    pen.fillRect(-3, 2, 6, 8);
    for (let post = -22; post < 22; post += 4) pen.fillRect(post, -2, 2, 3);
    for (let row = 2; row < 10; row += 2) line(-22, row, -6, row - 1);
    pen.restore();
    label(
      name,
      nameX(site),
      south(site) + size * 10 + 20,
      size < 0.8 ? 'italic 18px' : size > 1.1 ? 'small-caps bold 26px' : 'small-caps bold 22px',
    );
  }
  for (const site of info.villages!) town(site, site.name, 0.49);
  for (const site of info.seats) town(site, site.name, 0.99);
  town(gates.player, 'Ardea Keep', 1.43);
  town(gates.enemy, 'Pharah Keep', 1.43);
  pen.save();
  penitent(pen, true);
  pen.translate(east(compass), south(compass));
  pen.scale(0.76, 0.76);
  circle(0, 0, 60, '#d5b579');
  circle(0, 0, 57);
  circle(0, 0, 46);
  circle(0, 0, 42);
  for (let tick = 0; tick < 96; tick++) {
    line(0, -46, 0, tick % 4 ? -50 : -57);
    pen.rotate(Math.PI / 48);
  }
  for (let spoke = 0; spoke < 16; spoke++) {
    const length = spoke % 2 ? 35 : spoke % 4 ? 55 : 77;
    const point = new Path2D(`M-6 -12L0 -${length}L6 -12L0 0Z`);
    pen.fillStyle = '#eed9a5';
    pen.fill(point);
    pen.stroke(point);
    pen.fillStyle = ink;
    pen.fill(new Path2D(`M-6 -12L0 -${length}V0Z`));
    pen.rotate(Math.PI / 8);
  }
  circle(0, 0, 16, ink);
  circle(2, -1, 12, '#efd595');
  circle(-1, -3, 11, ink);
  for (const [index, letter] of ['N', 'E', 'S', 'W'].entries())
    label(
      letter,
      Math.sin((index * Math.PI) / 2) * 89,
      6 - Math.cos((index * Math.PI) / 2) * 89,
      'bold 18px',
    );
  pen.restore();
  pen.restore();
  pen.strokeStyle = ink;
  for (const edge of [15, 19, 25]) {
    pen.lineWidth = edge === 19 ? 3 : 1;
    pen.strokeRect(edge, edge, 1440 - edge * 2, 900 - edge * 2);
  }
  for (let index = 0; index < 4; index++) {
    pen.save();
    pen.translate(index % 2 ? 1415 : 25, index > 1 ? 875 : 25);
    pen.scale(index % 2 ? -1 : 1, index > 1 ? -1 : 1);
    pen.fillStyle = ink;
    pen.fill(
      new Path2D('M0 0H124Q41 3 34 16L12 12L16 34Q3 41 0 124ZM16 16Q43 17 51 51Q17 43 16 16Z'),
    );
    circle(28, 28, 6, '#e4c38a');
    pen.restore();
  }
  const shadow = pen.createRadialGradient(650, 400, 245, 725, 438, 840);
  shadow.addColorStop(0, '#44200600');
  shadow.addColorStop(0.64, '#36170510');
  shadow.addColorStop(1, '#240e008c');
  pen.fillStyle = shadow;
  pen.fillRect(0, 0, 1440, 900);
  return paper;
}
