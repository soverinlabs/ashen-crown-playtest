export const lastCall = 30 * 60;
export const cityClose = 37 * 60;
export const dayEnd = 40 * 60;

export function advanceDay(seconds: number, dt: number, frozen: boolean) {
  if (frozen || !Number.isFinite(dt) || dt <= 0) return seconds;
  return Math.min(dayEnd, seconds + dt);
}

export function dayReading(seconds: number) {
  const left = Math.ceil((seconds < cityClose ? cityClose : dayEnd) - seconds);
  const clock = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  return seconds >= dayEnd
    ? 'Day ended'
    : (seconds >= cityClose ? 'Return' : seconds >= lastCall ? 'Last call' : 'Port closes in') +
        ' · ' +
        clock;
}
