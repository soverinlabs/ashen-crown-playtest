import './year-opening.css';
import { warGoal } from './year-chronicle';
import type { Senses } from '../brain';
import type { Pos } from '../sim/types';
import { keeps } from '../sim/year';

// The opening of The next war: the camera crosses the valley under a few title cards, then settles
// on Dawn Keep. The war waits, paused, while it plays and after it ends. Any key, a click or the
// Skip button ends it at once.

export type Beat = { pos: Pos; zoom: number; title: string; line: string; seconds: number };

export function openingBeats(info: Senses): Beat[] {
  const court = info.seats.find((seat) => seat.id === 'glasscourt') ?? info.seats[0];
  const village = info.villages?.find((site) => site.id === 'hazelwick') ?? keeps.player;
  return [
    {
      pos: { x: 0, z: 0 },
      zoom: 1.16,
      title: 'The crown of the Vale lies empty',
      line: 'One year, three seasons, two claimants.',
      seconds: 3.6,
    },
    {
      pos: keeps.enemy,
      zoom: 1.75,
      title: 'Queen Veyra holds Dusk Keep',
      line: 'She plays by your rules and sees only what her scouts see.',
      seconds: 3.4,
    },
    {
      pos: court,
      zoom: 1.5,
      title: 'Five courts will choose a ruler',
      line: warGoal,
      seconds: 3.4,
    },
    {
      pos: village,
      zoom: 1.9,
      title: 'Ten villages feed whoever holds them',
      line: 'Farms, woods and quarries. Claim them, improve them, guard them.',
      seconds: 3.4,
    },
    {
      pos: { x: -26, z: -2 },
      zoom: 1.43,
      title: 'Dawn Keep is yours',
      line: 'Bran, Nessa and Tove await your orders.',
      seconds: 2.8,
    },
  ];
}

export class Opening {
  readonly element = document.createElement('div');
  private index = -1;
  private endsAt = 0;
  private finished = false;

  constructor(
    parent: HTMLElement,
    private beats: Beat[],
    private focus: (pos: Pos, zoom: number) => void,
    private settle: () => void,
    private done: () => void,
  ) {
    this.element.id = 'opening';
    this.element.innerHTML =
      '<div class="opening-card"><small></small><h2></h2><p></p></div><button type="button">Skip · Space</button>';
    this.element.querySelector('button')!.addEventListener('click', () => this.skip());
    parent.append(this.element);
    parent.classList.add('opening');
    this.next();
  }

  get active() {
    return !this.finished;
  }

  /** Called every frame. Beats keep wall-clock time so the cards and the camera stay together. */
  step() {
    if (!this.finished && performance.now() >= this.endsAt) this.next();
  }

  /** Ends the opening at once with the camera already home, so the first order lands where it looks. */
  skip() {
    if (this.finished) return;
    this.settle();
    this.finish();
  }

  private next() {
    this.index++;
    if (this.index >= this.beats.length) return this.finish();
    const beat = this.beats[this.index];
    this.focus(beat.pos, beat.zoom);
    this.endsAt = performance.now() + beat.seconds * 1000;
    const card = this.element.querySelector('.opening-card')!;
    card.classList.remove('shown');
    void (card as HTMLElement).offsetWidth;
    card.querySelector('small')!.textContent = `${this.index + 1} of ${this.beats.length}`;
    card.querySelector('h2')!.textContent = beat.title;
    card.querySelector('p')!.textContent = beat.line;
    (card as HTMLElement).style.animationDuration = `${beat.seconds}s`;
    card.classList.add('shown');
  }

  private finish() {
    this.finished = true;
    this.element.parentElement?.classList.remove('opening');
    this.element.classList.add('gone');
    setTimeout(() => this.element.remove(), 700);
    this.done();
  }
}
