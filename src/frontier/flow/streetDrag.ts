export function dragKeys(
  kind: 'crate' | 'cart',
  dx: number,
  dy: number,
  forwardX: number,
  forwardY: number,
): string[] {
  const distance = Math.hypot(dx, dy);
  const axis = Math.hypot(forwardX, forwardY);
  if (distance <= 12 || !axis) return [];
  const along = (dx * forwardX + dy * forwardY) / axis;
  if (kind === 'crate') return along > 12 ? ['KeyD'] : [];

  // Drag the rear handles. A shifts them toward +Z as the nose swings toward -Z.
  const across = (dy * forwardX - dx * forwardY) / axis;
  // The oblique arrest camera tilts a straight street push by about 28 degrees.
  const deadZone = distance * 0.55;
  const keys: string[] = [];
  if (Math.abs(along) > deadZone) keys.push(along > 0 ? 'KeyW' : 'KeyS');
  if (Math.abs(across) > deadZone) keys.push(across > 0 ? 'KeyA' : 'KeyD');
  return keys;
}
