import type { FrontierContext } from '../types';
import type { actor } from './seizure';

// A command camera can be prepared before South Hollow is visited. Resolve
// the actual escort only when the player takes command, not during preload.
export const gateEscorts = new WeakMap<FrontierContext, ReturnType<typeof actor>>();
export const gateFamilies = new WeakMap<FrontierContext, ReturnType<typeof actor>[]>();
