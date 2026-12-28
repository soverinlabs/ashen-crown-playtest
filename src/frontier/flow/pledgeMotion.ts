// Signed distances along the paper. Pulling across the wax takes time even
// with a large trackpad swipe. Relaxing the grip returns it more quickly.
export function drawPledge(at: number, pull: number, seconds: number, unfolded: boolean) {
  const aim = Math.max(unfolded ? -1 : 0, Math.min(1, pull));
  const returning = (aim - at) * at < 0;
  const speed = returning ? 4 : Math.abs(at) > 0.38 && Math.abs(at) < 0.73 ? 0.86 : 2.1;
  const step = Math.min(0.05, seconds) * speed;
  return at + Math.max(-step, Math.min(step, aim - at));
}
export function pledgeResult(at: number, unfolded: boolean) {
  if (!unfolded) return at >= 0.94 ? 'learn' : undefined;
  if (at <= -0.94) return 'records';
  if (at >= 0.94) return 'trade';
}
