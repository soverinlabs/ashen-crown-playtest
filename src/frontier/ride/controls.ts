export const movementKey = (code: string) => /^(Arrow(Up|Left|Right|Down)|Key[WASD])$/.test(code);

// A press and release can both arrive between rendered frames. Finish one short
// step in that case, but let a new direction or a focus change interrupt it.
export function controls() {
  const held = new Set<string>();
  let tap = '';
  let remaining = 0;
  return {
    press(code: string) {
      held.add(code);
      if (movementKey(code)) {
        tap = code;
        remaining = /^(Arrow(Left|Right)|Key[AD])$/.test(code) ? 0.08 : 0.15;
      }
    },
    release(code: string) {
      held.delete(code);
    },
    clear() {
      held.clear();
      tap = '';
      remaining = 0;
    },
    down: (...codes: string[]) => codes.some((code) => held.has(code) || code === tap),
    advance(dt: number) {
      remaining -= dt;
      if (remaining <= 0) tap = '';
    },
  };
}
