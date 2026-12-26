import { type Carving, type Point, tau } from './paint';

export function stair(
  walls: Carving,
  timber: Carving,
  lamps: Carving,
  east: number,
  north: number,
  radius: number,
  level: number,
  exposed: boolean,
) {
  const inside = radius - 0.88;
  const tread = (step: number, distance: number, height: number): Point => {
    const angle = (step * tau) / 31 + 0.82;
    return [east + Math.cos(angle) * distance, height, north + Math.sin(angle) * distance];
  };
  const wood = 0x68452f;
  const stone = 0x9a8c75;
  const foot = level - (exposed ? 3.45 : 1.75);
  walls.lathe(
    0x393539,
    east,
    north,
    [
      [level, inside],
      [foot, inside],
      [foot, 0],
    ],
    16,
  );
  for (let plank = -4; plank <= 4; plank++) {
    const width = inside * 0.17;
    timber.block(
      plank % 2 ? wood : 0x855f40,
      east + plank * width,
      foot + 0.13,
      north - inside * 0.39,
      width - 0.05,
      0.25,
      inside * (1.1 - Math.abs(plank) * 0.09),
    );
  }
  const start = exposed ? 0 : -12;
  for (let step = start; step < 17; step++) {
    const height = level - 0.11 - Math.max(0, step) * 0.21;
    if (height < foot) break;
    const reach = step < 0 ? 0 : inside * 0.49;
    const front = tread(step, reach, height);
    const edge = tread(step, inside + 0.12, height);
    const back = tread(step + 1, reach, height);
    const rim = tread(step + 1, inside + 0.12, height);
    walls.face(step % 3 ? stone : 0x786e63, front, edge, rim, back);
    walls.face(
      0x635444,
      back,
      rim,
      [rim[0], height - 0.26, rim[2]],
      [back[0], height - 0.26, back[2]],
    );
    if (step >= 0)
      walls.face(0x4e4943, front, back, [back[0], foot, back[2]], [front[0], foot, front[2]]);
  }
  if (!exposed) {
    for (let step = 8; step < 19; step++)
      walls.face(
        stone,
        [east, level, north],
        tread(step, inside + 0.12, level),
        tread(step + 1, inside + 0.12, level),
      );
    for (let step = 0; step < 8; step++) {
      const anchor = tread(step, inside * 0.49, level - step * 0.21);
      const end = tread(step + 1, inside * 0.49, level - (step + 1) * 0.21);
      walls.face(
        0x857b68,
        [east, level, north],
        [anchor[0], level, anchor[2]],
        [end[0], level, end[2]],
      );
      if (step % 2 === 0) timber.block(wood, anchor[0], level + 0.39, anchor[2], 0.19, 1.26, 0.19);
      timber.beam(wood, [anchor[0], level + 0.94, anchor[2]], [end[0], level + 0.94, end[2]], 0.17);
    }
    for (let board = 0; board < 5; board++)
      timber.block(
        board % 2 ? wood : 0x7b593f,
        ...tread(-0.3 - board * 0.43, inside * 0.72, level + 0.018),
        inside * 0.48,
        0.13,
        0.34,
        0.82 - board * 0.09,
      );
  }
  const flame = foot + 0.72;
  timber.lathe(
    0x322a24,
    east,
    north - 1,
    [
      [foot, 0.36],
      [flame, 0.55],
    ],
    7,
  );
  lamps.lathe(
    0xff7425,
    east,
    north - 1,
    [
      [flame, 0.38],
      [flame + 0.27, 0.26],
      [flame + (exposed ? 0.86 : 0.52), 0, 0, 0.19],
    ],
    7,
  );
}
