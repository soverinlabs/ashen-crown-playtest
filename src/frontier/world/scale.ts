// Survey units per metre. Only inter-town spacing changes. Streets and buildings stay life-size.
export const compression = 3;
export const unit = 0.056 * compression;

export function migratePoint(x: number, z: number) {
  if (Math.abs(x) <= 460.8 && Math.abs(z) <= 345.6) return [x, z];
  return [x / compression, z / compression];
}

// Ease out of the market at the original pace before opening up on the long roads.
export function gallop(x: number, z: number) {
  const t = Math.min(1, Math.max(0, (Math.max(Math.abs(x), Math.abs(z)) - 275) / 105));
  return 14 + 15 * t * t * (3 - 2 * t);
}
