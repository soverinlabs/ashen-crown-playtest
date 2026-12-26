import { compass, current, east, etching, gates, nameX, south } from './engrave';
import type { Intel } from './survey';

const width = 720,
  height = 450;
const index = (left: number, top: number) => (top >> 1) * width + (left >> 1);

export function riverPlate(info: Intel) {
  const arrival = new Float32Array(width * height).fill(255);
  const paper = etching(info, (left, top) => {
    const pixel = index(left, top);
    arrival[pixel] = 16 + Math.abs(left - 720) * 0.226;
  });
  for (let row = 0; row < height; row++) {
    const bank = current(row * 2);
    arrival[index(bank, row * 2)] = 1 + Math.abs(row - 225) * 0.035;
  }
  for (const direction of [1, -1]) {
    for (let row = direction > 0 ? 1 : height - 2; row >= 0 && row < height; row += direction) {
      for (
        let column = direction > 0 ? 1 : width - 2;
        column >= 0 && column < width;
        column += direction
      ) {
        const pixel = row * width + column;
        const previous = pixel - direction * width;
        arrival[pixel] = Math.min(
          arrival[pixel],
          arrival[pixel - direction] + 1,
          arrival[previous] + 1,
          arrival[previous - direction] + 1.37,
          arrival[previous + direction] + 1.37,
        );
      }
    }
  }
  const timing = new Uint8Array(arrival.length);
  for (let row = 0; row < height; row++)
    for (let column = 0; column < width; column++) {
      const pixel = row * width + column;
      const fibers =
        Math.sin(column * 0.12 + Math.sin(row * 0.21)) * 4 +
        Math.sin(row * 0.09 + column * 0.055) * 6 +
        Math.sin(row * 0.87 + column * 0.59) * 1.3;
      const cost = arrival[pixel];
      const radius = Math.hypot(column - east(compass) / 2, row - south(compass) / 2);
      const turn = cost < 160 ? cost : 160 + (cost - 160) * 0.37;
      timing[pixel] =
        radius < 42
          ? 254 - Math.floor(radius * 0.42)
          : Math.max(1, Math.min(233, turn + fibers * Math.min(1, cost / 60)));
    }
  for (const site of [...info.villages!, ...info.seats, ...Object.values(gates)]) {
    const size = 'owner' in site ? 0.6 : 'oath' in site ? 1 : 1.48;
    const across = east(site),
      down = south(site);
    const turn = Math.floor(24 + Math.abs(site.x) * 2.28);
    for (let top = down - 110; top < down + 90; top += 2)
      for (let left = across - 122; left < across + 122; left += 2) {
        const pixel = index(left, top);
        const roof = Math.hypot(
          (left - across) / (size < 1 ? 53 : 52 * size),
          (top - down + 14) / (size < 1 ? 56 : 65 * size),
        );
        const label = Math.hypot(
          (left - nameX(site)) / (size < 1 ? 61 : 75 * size),
          (top - down - 19) / 29,
        );
        const weight = Math.max(0, Math.min(1, (1.23 - Math.min(roof, label)) * 4));
        timing[pixel] = Math.round(timing[pixel] + weight * (turn - timing[pixel]));
      }
  }
  const sheet = document.createElement('canvas');
  sheet.className = 'fr-vellum';
  sheet.width = paper.width;
  sheet.height = paper.height;
  const pen = sheet.getContext('2d')!;
  const mask = document.createElement('canvas');
  mask.width = width;
  mask.height = height;
  const brush = mask.getContext('2d')!;
  const image = brush.createImageData(width, height);
  const pixels = new Uint32Array(image.data.buffer);
  let phase = 0;
  function reveal(amount: number) {
    const next = Math.round(amount * 255);
    if (next === phase) return;
    phase = next;
    if (!phase) {
      pen.clearRect(0, 0, sheet.width, sheet.height);
      return;
    }
    pen.globalCompositeOperation = 'copy';
    pen.drawImage(paper, 0, 0);
    if (phase === 255) return;
    for (let pixel = 0; pixel < timing.length; pixel++) {
      const age = phase - timing[pixel];
      const coverage = Math.min(255, Math.max(0, Math.round(128 + age * 12)));
      pixels[pixel] = (coverage << 24) | 0xffffff;
    }
    brush.putImageData(image, 0, 0);
    pen.globalCompositeOperation = 'destination-in';
    pen.drawImage(mask, 0, 0, sheet.width, sheet.height);
  }
  const at = (left: number, top: number) =>
    left < 0 || top < 0 || left >= 1440 || top >= 900 ? -1 : phase - timing[index(left, top)];
  return { sheet, paper, reveal, at };
}
