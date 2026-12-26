import type { Senses } from '../brain';
import type { Pos } from '../sim/types';
import { parleyRules } from '../sim/parley';
import { rainCenter, worldRules } from '../sim/world';
import { glow, line, oval, px, py, shape, type Ink } from './year-land';

type Scene = NonNullable<Senses['world']>;

export function weatherBand(ink: Ink, world: Scene, tick: number, time: number) {
  const { rain, blizzard } = world;
  if (!rain && !blizzard) return;
  const center = rain
    ? rainCenter(rain, tick)
    : 80 * ((tick - blizzard!.start) / (blizzard!.end - blizzard!.start) - 0.5);
  const depth = rain ? worldRules.rain.width * 12 : 290;
  const top = center * 12 - depth / 2;
  const wash = ink.createLinearGradient(0, top, 0, top + depth);
  wash.addColorStop(0, 'transparent');
  wash.addColorStop(0.18, rain ? '#28568180' : '#e3f6ff85');
  wash.addColorStop(0.82, rain ? '#173b5d91' : '#f0faff88');
  wash.addColorStop(1, 'transparent');
  ink.save();
  ink.fillStyle = wash;
  ink.fillRect(-900, top, 1800, depth);
  ink.beginPath();
  for (let index = 0; index < 420; index++) {
    const left = ((index * 317 + time * (rain ? 73 : 285)) % 1800) - 900;
    const height = top + ((index * 173 + time * (rain ? 375 : 96)) % (depth - 13));
    ink.moveTo(left, height);
    ink.lineTo(left + (rain ? 3 : 12), height + (rain ? 13 : 3));
  }
  ink.strokeStyle = rain ? '#aadaff9c' : '#ffffffd9';
  ink.lineWidth = rain ? 1.5 : 2.6;
  ink.stroke();
  ink.restore();
}

function label(ink: Ink, text: string, height: number) {
  ink.font = 'bold 15px system-ui';
  ink.textAlign = 'center';
  const width = ink.measureText(text).width + 14;
  ink.fillStyle = '#151f23eb';
  ink.fillRect(-width / 2, height - 16, width, 22);
  ink.fillStyle = '#ffdf97';
  ink.fillText(text, 0, height);
}

function stockade(ink: Ink, world: Scene, tick: number, time: number) {
  oval(ink, 0, 3, 48, 25, '#302820');
  oval(ink, 0, 0, 45, 22, '#85673d');
  for (let index = 0; index < 32; index++) {
    const angle = (index * Math.PI) / 16;
    const left = 40 * Math.cos(angle),
      base = 19 * Math.sin(angle);
    if (base > 0 && Math.abs(left) < 10) continue;
    const tip = base - (world.returns ? 4 : 18);
    shape(
      ink,
      '#40291e',
      left - 4,
      base,
      left - 4,
      tip,
      left,
      tip - 5,
      left + 4,
      tip,
      left + 4,
      base,
    );
    line(ink, '#bc8147', 3, left - 1, base, left - 1, tip);
  }
  if (!world.returns) {
    shape(ink, '#ae492e', -23, -9, 0, -42, 23, -9);
    shape(ink, '#582b25', -9, -9, 0, -32, 9, -9);
    glow(ink, 0, 4, 18, '#ff8733ff');
    for (const unit of world.garrison) {
      const across = (unit.x - world.hold.x) * 14;
      const base = 7 + (unit.z - world.hold.z) * 5;
      shape(ink, '#9a3726', across - 7, base, across, base - 22, across + 7, base);
      oval(ink, across, base - 16, 5, 6, '#291f1e');
      line(ink, '#ffbd67', 2, across - 3, base - 15, across + 3, base - 15);
    }
    for (let index = 0; index < 9; index++) {
      const age = (time * 0.37 + index / 9) % 1;
      oval(
        ink,
        10 + age * 24,
        -14 - age * 74,
        3 + age * 10,
        5 + age * 9,
        `rgba(218,213,198,${0.55 * (1 - age)})`,
      );
    }
  }
  label(
    ink,
    world.returns ? `Cleared · ${world.returns - tick}s` : `Bandit hold · ${world.garrison.length}`,
    world.hold.z < 0 ? 44 : -51,
  );
}

// Which way the wagon faces, from how it moved since the last frame (view state only).
let heading = { x: 0, dir: 1 };

function caravan(ink: Ink, wagon: NonNullable<Scene['wagon']>, time: number) {
  const colors = {
    redreach: '#a8342e',
    elderfen: '#217252',
    highmere: '#793d93',
    saltmere: '#32619c',
    glasscourt: '#bd8b2d',
  };
  const origin = wagon.route.place;
  const trim = colors[origin];
  if (Math.abs(wagon.x - heading.x) > 0.001)
    heading = { x: wagon.x, dir: wagon.x > heading.x ? 1 : -1 };
  const step = time * 5;
  oval(ink, 8, 4, 54, 10, '#18202399');
  ink.save();
  ink.scale(heading.dir, 1);
  // Two oxen under a yoke, the far one a little higher and darker.
  line(ink, '#4a3020', 3, 18, -12, 36, -15);
  for (const [ahead, rise, shade, dark] of [
    [45, -3, '#55392a', '#3a271c'],
    [39, 0, '#7d5a3c', '#553a27'],
  ] as const) {
    for (const [leg, phase] of [
      [-8, 0],
      [-5, Math.PI],
      [6, Math.PI],
      [9, 0],
    ] as const) {
      const swing = Math.sin(step + phase) * 2.2;
      line(ink, dark, 2.4, ahead + leg, -9 + rise, ahead + leg + swing, rise);
    }
    line(
      ink,
      dark,
      1.4,
      ahead - 12,
      -15 + rise,
      ahead - 14 + Math.sin(step * 0.7) * 1.2,
      -7 + rise,
    );
    oval(ink, ahead, -14 + rise, 12.5, 7.5, shade);
    oval(ink, ahead - 3, -19 + rise, 6, 3, shade);
    oval(ink, ahead + 13, -16 + rise, 4.8, 4.2, shade);
    oval(ink, ahead + 16.5, -14.5 + rise, 2.4, 2.2, dark);
    line(ink, '#efe4c8', 1.5, ahead + 11.5, -19.5 + rise, ahead + 10, -22.5 + rise);
    line(ink, '#efe4c8', 1.5, ahead + 14, -19.5 + rise, ahead + 15.5, -22.5 + rise);
  }
  // Wagon bed, barrel and wheels.
  ink.fillStyle = '#6a3d22';
  ink.fillRect(-26, -21, 46, 13);
  line(ink, '#4c2a17', 1, -26, -15, 20, -15);
  oval(ink, -27, -16, 5, 7, '#8a5a32');
  line(ink, '#4c2a17', 1, -31, -16, -23, -16);
  for (const across of [-15, 11]) {
    oval(ink, across, -6, 9.5, 9.5, '#2a211d');
    oval(ink, across, -6, 7, 7, '#a5713f');
    for (let spoke = 0; spoke < 4; spoke++) {
      const turn = -step * 0.6 + (spoke * Math.PI) / 4;
      line(
        ink,
        '#5a3b24',
        1.4,
        across + Math.cos(turn) * 6.5,
        -6 + Math.sin(turn) * 6.5,
        across - Math.cos(turn) * 6.5,
        -6 - Math.sin(turn) * 6.5,
      );
    }
    oval(ink, across, -6, 2.4, 2.4, '#3a281c');
  }
  // Canvas cover over hoops, with the court's colour across it.
  const cloth = ink.createLinearGradient(0, -48, 0, -20);
  cloth.addColorStop(0, '#fbf1d4');
  cloth.addColorStop(1, '#d9c79c');
  ink.fillStyle = cloth;
  ink.beginPath();
  ink.moveTo(-24, -21);
  ink.lineTo(-24, -34);
  ink.quadraticCurveTo(-23, -49, -10, -49);
  ink.lineTo(6, -49);
  ink.quadraticCurveTo(19, -49, 18, -34);
  ink.lineTo(18, -21);
  ink.closePath();
  ink.fill();
  ink.fillStyle = trim;
  ink.fillRect(-24, -33, 42, 5);
  for (const hoop of [-14, -3, 8]) line(ink, '#b8a476', 1, hoop, -48, hoop, -22);
  // The drover with a lantern, and the court banner at the back.
  oval(ink, 21, -26, 3.4, 5, '#4d5a44');
  oval(ink, 21, -33, 2.6, 2.6, '#e8c39d');
  shape(ink, '#3b2c20', 17, -34, 25, -34, 22.5, -38, 19.5, -38);
  line(ink, '#3b2c20', 1.4, 24, -27, 29, -31);
  glow(ink, 29, -29, 9, '#ffcf7acc');
  oval(ink, 29, -29, 1.8, 2.2, '#ffe6a3');
  line(ink, '#301d19', 2.4, -22, -21, -22, -64);
  const wind = 3 * Math.sin(time * 4);
  shape(ink, trim, -22, -63, -42, -62 + wind, -36, -54, -42, -45 + wind, -22, -46);
  ink.restore();
  // Name and health, kept upright whichever way the wagon faces.
  const name = wagon.pressing
    ? `Plunder · ${Math.min(wagon.pressing, parleyRules.plunder.seconds)}/${parleyRules.plunder.seconds}s`
    : `${origin[0].toUpperCase() + origin.slice(1)} caravan`;
  ink.font = 'bold 13px system-ui';
  ink.textAlign = 'center';
  const wide = Math.max(ink.measureText(name).width + 14, 70);
  ink.fillStyle = '#151f23e0';
  ink.fillRect(-wide / 2, 10, wide, 25);
  ink.fillStyle = '#ffdf97';
  ink.fillText(name, 0, 23);
  const share = Math.max(0, Math.min(1, wagon.hp / worldRules.caravan.hp));
  ink.fillStyle = '#0b1214';
  ink.fillRect(-wide / 2 + 6, 27, wide - 12, 4);
  ink.fillStyle = share > 0.5 ? '#9fd36b' : share > 0.25 ? '#e8c25a' : '#e9654e';
  ink.fillRect(-wide / 2 + 6, 27, (wide - 12) * share, 4);
}

export function worldActors(
  ink: Ink,
  world: Scene,
  tick: number,
  time: number,
  upright: (pos: Pos) => Pos,
) {
  function at(pos: Pos, paint: () => void) {
    const spot = upright(pos);
    ink.save();
    ink.translate(px(spot), py(spot));
    paint();
    ink.restore();
  }
  at(world.hold, () => stockade(ink, world, tick, time));
  const party = world.raid?.units ?? [];
  party.forEach((unit, index) =>
    at(unit, () => {
      ink.translate(index * 25 - (party.length - 1) * 12, 0);
      oval(ink, 0, 0, 15, 7, '#281a19ad');
      for (const offset of [-6, 6]) {
        line(ink, '#e6a85a', 2, offset + 4, -6, offset + 9, -29);
        shape(ink, '#77231e', offset - 7, 0, offset, -23, offset + 7, 0);
        oval(ink, offset, -17, 5, 6, '#291f1e');
        line(ink, '#ffbd67', 2, offset - 3, -16, offset + 3, -16);
        // A lit torch: flame and glow that flicker.
        const flicker = 0.75 + 0.25 * Math.sin(time * 14 + offset + index * 2);
        line(ink, '#4a3020', 2, offset - 5, -10, offset - 8, -26);
        glow(ink, offset - 8, -31, 19 * flicker, '#ff9a3ccc');
        shape(ink, '#e8582a', offset - 11, -26, offset - 8, -26 - 13 * flicker, offset - 5, -26);
        shape(ink, '#ffd36b', offset - 9.5, -26, offset - 8, -26 - 7 * flicker, offset - 6.5, -26);
      }
      if (!index) label(ink, `Raiders · ${party.length}`, -37);
    }),
  );
  if (world.wagon) at(world.wagon, () => caravan(ink, world.wagon!, time));
}
