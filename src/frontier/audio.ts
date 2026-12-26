// Chrome can block the main thread for seconds opening the default output.
// Start that work alongside graphics setup. Keep the regular path for other browsers.
let output: AudioContext | undefined;
let unavailable = false;

export async function warmAudio() {
  if (!window.AudioContext || !('setSinkId' in AudioContext.prototype)) return;
  let pending: AudioContext | undefined;
  try {
    const options = { latencyHint: 'interactive', sinkId: { type: 'none' } } as const;
    pending = new AudioContext(options);
    await (pending as AudioContext & { setSinkId(id: string): Promise<void> }).setSinkId('');
    if (!output) {
      output = pending;
      return;
    }
  } catch {
    // A device policy may prevent switching. Fall back to the default output.
  }
  await pending?.close().catch(() => {});
}

export function gameAudio() {
  if (!window.AudioContext || unavailable) return;
  try {
    return (output ??= new AudioContext());
  } catch {
    // Audio is optional. A failed device must not prevent movement or loading.
    unavailable = true;
  }
}
