export function trace() {
  const legs = [1000, 16000];
  return {
    marks: { cold: 1000, coldEnd: 12900, warmJump: 14200, warm: 16000, warmEnd: 27900 },
    frames: legs.flatMap((start) =>
      Array.from({ length: 1191 }, (_, i) => [
        start + i * 10,
        2079.3 - (48.66 * i) / 1190,
        121.8 - (10 * i) / 1190,
        i,
        1920,
        1080,
        1,
      ]),
    ),
    inputs: legs.flatMap((t) => [
      [t + 1, 'ShiftLeft', 19],
      [t + 2, 'ArrowUp', 18],
    ]),
    hidden: [] as unknown[],
    errors: [],
    source: 'raf',
    uncapped: false,
    recording: false,
    viewport: { width: 1920, height: 1080 },
  };
}
