import type { AnimationClip } from 'three/webgpu';

// The shipped 24 Hz clips omit the wrap sample, except the mare's walk
// and Veyra's run. The latter has a slightly different final pose.
export function closeStride(clip: AnimationClip, rig: string) {
  if (!['walk', 'run', 'canter'].includes(clip.name)) return clip;
  const replace = rig === 'veyra' ? clip.name === 'run' : clip.name === 'walk';
  for (const track of clip.tracks) {
    const width = track.getValueSize();
    const { values, times } = track;
    if (!replace) {
      track.times = new Float32Array(times.length + 1);
      track.times.set(times);
      track.times[times.length] = clip.duration + 1 / 24;
      track.values = new Float32Array(values.length + width);
      track.values.set(values);
    }
    track.values.set(values.subarray(0, width), track.values.length - width);
  }
  return clip.resetDuration();
}
