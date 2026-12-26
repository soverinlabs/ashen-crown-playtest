import type { Seat } from '../../sim/year';

export const dies = {
  redreach: {
    dye: '#81372b',
    mark: 'M-12 12H12L8 8V-4L11 -7V-14H6V-9H2V-14H-2V-9H-6V-14H-11V-7L-8 -4V8ZM-2 12V4Q0 0 2 4V12ZM-1 -5H1V-1H-1Z',
    crown: 'M-32 -9L-43 -40L-25 -29L-25 -51L-9 -32L-2 -56L6 -33L22 -47L20 -22Q-10 -26 -32 -9Z',
    face: 'M-26 19L-29 -13Q-11 -29 16 -23L22 -12L21 -6L31 6L24 8L24 15L19 24L6 29L7 40L-30 36Z',
    hair: 'M-32 -8Q-7 -28 20 -21L13 -17L-5 -13L-12 5L-5 14L13 10L23 10L29 17L17 15L23 19L21 35L15 31L7 49L3 38L-6 44L-18 24L-36 14L-28 7L-38 8Z',
    cuts: 'M-14 5Q-12 22 7 37M-10 12Q-3 20 2 31M-5 16Q10 16 13 29M14 21L15 27M-27 0L-21 17M-31 8L-24 5M-19 -6L-15 -11',
  },
  elderfen: {
    dye: '#355948',
    mark: 'M-1 14V4Q-15 5 -14 -8Q-5 -7 -1 0Q-9 -8 0 -16Q9 -8 1 0Q5 -7 14 -8Q15 5 1 4V14L7 16H-7Z',
    crown:
      'M-29 -8Q-49 -28 -29 -48Q-33 -29 -16 -28L-14 -53L-6 -33Q-1 -50 10 -52L5 -32Q18 -41 26 -39L14 -19Z',
    face: 'M-21 21L-26 -11Q-14 -32 14 -22L20 -10L19 -4L25 4L20 6L21 10L18 12Q22 20 11 22L4 23L0 38L-20 38Z',
    hair: 'M14 -20Q1 -4 -10 -3Q-3 11 -19 22L-9 37Q-32 34 -22 51Q-51 37 -32 13Q-49 1 -36 -16Q-32 -33 -5 -31Z',
    cuts: 'M-34 33Q-35 23 -26 14T-24 -6Q-19 -18 3 -20M-33 -4Q-39 6 -29 11M-29 39Q-33 31 -25 24M-23 16Q-14 11 -16 1M-25 -12Q-10 -10 -4 -18',
  },
  glasscourt: {
    dye: '#344f64',
    mark: 'M0 -17L13 0L0 17L-13 0ZM0 -11L-8 0L0 11L8 0ZM0 -6L4 0L0 6L-4 0Z',
    crown: 'M-35 -16L-16 -48L-11 -33L1 -58L8 -35L17 -43L25 -13L1 -19L-7 -9Z',
    face: 'M-20 35L-26 -15L21 -21L23 -10L21 -4L29 4L22 6L23 12L20 15L20 22L5 22L9 39Z',
    hair: 'M-34 -18L21 -20L5 -12L-3 0L-8 19L-2 40L-18 37L-36 49L-32 23L-46 43Z',
    cuts: 'M-36 26L-28 -11L4 -17M-30 28L-21 -7L-7 -11M-22 30L-16 2M-12 19L-11 27',
  },
  saltmere: {
    dye: '#365258',
    mark: 'M0 -17L4 -6H2V7Q10 5 11 -4L7 -3L14 -12L16 -1L13 -3Q13 9 0 15Q-13 9 -13 -3L-16 -1L-14 -12L-7 -3L-11 -4Q-10 5 -2 7V-6H-4Z',
    crown:
      'M-33 -15L-46 -28L-32 -27L-39 -42L-18 -31L-8 -49L-5 -31Q9 -50 23 -40L12 -33L28 -31L16 -18Z',
    face: 'M-30 26L-29 -12Q-11 -30 16 -20L24 -13L21 -6L30 2L29 7L23 8L25 17L16 30L-4 28L-1 41Z',
    hair: 'M-34 -16Q-16 -29 19 -19L-4 -12L-9 4L-1 14Q18 4 25 12L30 21L17 14L23 22L17 39L7 34L-2 32L-21 12Q-41 23 -45 8L-34 6L-41 -3Z',
    cuts: 'M-29 -9L-9 -16M-36 3L-22 -10M-13 14L4 26L12 30M-3 17L10 22M10 17L16 24M-28 9L-36 14',
  },
  highmere: {
    dye: '#765022',
    mark: 'M-16 12L-8 -6L-5 1L0 -15L5 1L8 -6L16 12ZM0 -6L-4 7L0 4L4 7Z',
    crown: 'M-32 -8L-27 -34Q-12 -52 9 -39L26 -30L16 -22L19 -12Q1 -22 -32 -8Z',
    face: 'M-22 29L-21 -18L16 -20L22 -13L20 -5L27 5L22 7L22 11L19 13Q21 19 15 21L4 22L2 37Z',
    hair: 'M-32 -12L17 -20Q1 -13 -10 2L-13 28L-25 19L-34 37L-33 12Q-52 -9 -32 -12Z',
    cuts: 'M-33 -6Q-25 11 -28 23M-28 -8L-20 12M-18 -8L-15 9M-37 3L-34 7',
  },
};

export const dye = (seat: Seat) => dies[seat.id].dye;
export const device = (seat: Seat) => dies[seat.id].mark;
export const ivory =
  'M0 0L-12 -19L-4 -15L-5 -25L0 -32L5 -25L4 -15L12 -19ZM0 -9L2 -22L0 -25L-2 -22Z';
const cuts = {
  player: 'M0 0Q9 -3 17 0T36 0L26 8L36 17Q27 20 17 17T0 17Z',
  enemy: 'M0 0Q10 -2 19 2L39 10L18 18Q9 15 0 17Z',
  neutral: 'M0 0Q8 -3 18 0L20 16Q8 13 0 17Z M4 4L14 4L15 11L4 11Z',
};
const tincture = { player: '#104e98', enemy: '#b31e26', neutral: '#f4dca7' };
const flags = new Map<string, Path2D>();
const bound = 'M0 -3L17 -1L13 9L18 23L9 19L1 24L3 9Z';
const binding = 'M-2 6L17 11M-2 11L17 6';
export function pennon(
  pen: CanvasRenderingContext2D,
  oath: Seat['oath'],
  left: number,
  top: number,
  size: number,
  guarded = false,
) {
  pen.save();
  pen.translate(left, top);
  pen.scale(size, size);
  const cut = guarded ? bound : cuts[oath];
  if (!flags.has(cut)) flags.set(cut, new Path2D(cut));
  const path = flags.get(cut)!;
  pen.lineJoin = 'round';
  pen.strokeStyle = '#fff1ca';
  pen.lineWidth = 3.7;
  pen.stroke(path);
  pen.fillStyle = tincture[oath];
  pen.fill(path, 'evenodd');
  pen.lineWidth = 1.4;
  pen.strokeStyle = '#291e1a';
  pen.stroke(path);
  if (guarded) {
    pen.lineWidth = 2.4;
    pen.strokeStyle = '#ffe2a0';
    pen.stroke(new Path2D(binding));
  } else if (oath !== 'neutral') {
    pen.fillStyle = oath === 'player' ? '#fff1d7' : '#2a1112';
    pen.fillRect(5, 0, 4, 16);
    pen.fillRect(11, 0, 1, 16);
  }
  pen.restore();
}
export function courtFlag(seat: Seat) {
  if (seat.guard !== 'neutral')
    return `<svg class="fr-pennon" viewBox="-2 -4 44 28" aria-hidden="true"><path d="${bound}" fill="${tincture[seat.guard]}" stroke="#fff1ca"/><path d="${binding}" stroke="#ffe2a0" stroke-width="3"/></svg>`;
  return `<svg class="fr-pennon" viewBox="-2 -4 44 26" aria-hidden="true"><path d="${cuts[seat.oath]}" fill="${tincture[seat.oath]}" fill-rule="evenodd" stroke="#fff1ca"/>${seat.oath === 'neutral' ? '' : `<path d="M6 0V16M10 0V16" stroke="${seat.oath === 'player' ? '#fff1d7' : '#2a1112'}" stroke-width="2"/>`}</svg>`;
}
export function seal(seat: Seat) {
  return `<svg viewBox="-25 -25 50 50" aria-hidden="true" fill="none" stroke="currentColor">
    <circle r="23" fill="${dye(seat)}"/><circle r="20" stroke-dasharray="1 2" stroke-width="2"/><circle r="18" stroke-width=".6"/>
    <path d="${dies[seat.id].mark}" fill="currentColor" stroke="none" fill-rule="evenodd"/></svg>`;
}

export function frontispiece(seat: Seat) {
  const die = dies[seat.id];
  const rays = Array.from(
    { length: 96 },
    (_, index) => `<path transform="rotate(${index * 3.75})" d="M0 -64V-${index % 4 ? 77 : 124}"/>`,
  ).join('');
  return `<svg viewBox="-168 -69 336 138" class="fr-print" aria-hidden="true" stroke="currentColor" fill="none">
    <defs><pattern id="fr-burin" width="3" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(26)"><path d="M0 0V4" stroke-width="1.1"/></pattern></defs>
    <g stroke-width=".65">${rays}<path d="M-168 0H168M-145 -4H145M-145 4H145"/><circle r="63" fill="#f2d8a3"/><circle r="60" stroke-width="2" stroke-dasharray=".7 2.1"/><circle r="57"/></g>
    <g stroke-linejoin="round" transform="translate(0 2) rotate(-6)" fill="#ecd19e">
    <path d="M-43 33Q-33 24 -17 22L8 28L34 41Q-5 73 -43 33Z" fill="currentColor"/>
    <path d="${die.face}"/><path d="M-17 -13L11 -15L2 -7L9 -5L3 9L14 16L-2 30L-21 22Z" fill="url(#fr-burin)" stroke="none"/>
    <path d="M6 -6Q12 -12 21 -8L16 -5L11 -6ZM11 -4L18 -3L16 0Z" fill="currentColor"/>
    <path d="M14 2L18 1M19 0L23 5L18 4M19 8L14 10L22 10M15 13L19 13M-8 11L2 20L8 19" stroke-width=".8" fill="none"/>
    <path d="${die.hair}" fill="currentColor"/><path d="${die.crown}"/><path d="${die.crown}" fill="url(#fr-burin)"/>
    <path d="M-31 -13Q-8 -27 17 -23L18 -18Q-7 -20 -30 -7Z" fill="currentColor"/>
    <path d="${die.cuts}M-27 -12Q-4 -23 15 -21M-35 33Q-17 33 -4 49M-35 37L-17 46M5 49L23 41" stroke="#eccc95" stroke-width="1.2" fill="none"/>
    <path d="M-7 -21L-2 -29L4 -22L-1 -14Z"/><circle cx="-1" cy="-22" r="2" fill="currentColor"/>
    <path d="M-15 4L-9 12L-15 23L-21 12Z"/><circle cx="-15" cy="12" r="2.5" fill="currentColor"/></g>
    <g transform="translate(82 29)" color="#ffe3a4">${seal(seat).replace('<svg ', '<svg x="-26" y="-26" width="52" height="52" ')}</g></svg>`;
}
