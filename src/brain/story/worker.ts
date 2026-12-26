import type { War } from './counterfactual';
import { rank, verify } from './story';

self.onmessage = ({ data }: MessageEvent<War>) => {
  const ranked = rank(data);
  const deadline = performance.now() + 2000;
  self.postMessage(verify(data, ranked, () => performance.now() >= deadline));
};
