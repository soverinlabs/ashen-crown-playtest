// Sample after queues, spacing and obstacle corrections have resolved.
export function march(
  body: { phase: number; speed: number },
  distance: number,
  elapsed: number,
  rider: boolean,
) {
  if (elapsed <= 0) return;
  const stride = rider ? 8 : 6.5;
  const travel = Math.min(distance / stride, elapsed * 1.6);
  body.phase += travel * (rider ? 10.4 : 12.4);
  body.speed += (Math.min(1, travel / elapsed) - body.speed) * -Math.expm1(-elapsed * 16);
  if (body.speed < 0.002) body.speed = 0;
}

// The new slot is a destination. A turn or a change of rank can move it several metres.
export function followSlot(
  body: { x: number; z: number; phase: number; speed: number },
  x: number,
  z: number,
  elapsed: number,
  rider: boolean,
) {
  const dx = body.x - x,
    dz = body.z - z;
  const distance = Math.sqrt(dx * dx + dz * dz);
  const limit = elapsed * (rider ? 15 : 11);
  if (distance > limit) {
    body.x = x + dx * (limit / distance);
    body.z = z + dz * (limit / distance);
  }
  march(body, Math.min(distance, limit), elapsed, rider);
}
