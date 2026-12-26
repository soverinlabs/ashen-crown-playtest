declare const __READER_STAGED__: boolean;

declare module '*brain/browser/reuse.js' {
  export function reuseInstructions(
    engine: import('@mlc-ai/web-llm').MLCEngine,
    model: string,
    options: { slots: number },
  ): {
    stats: { requests: number; saved: number; reused: number; tokensNotReread: number };
  };
}
