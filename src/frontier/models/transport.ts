type Manifest = {
  revision: string;
  wasm: string;
  files: { name: string; bytes: number }[];
  parts: string[];
  bytes: number;
};

export async function transport(root: string, progress: (fraction: number) => void) {
  const manifest: Manifest = await (await fetch(root + 'manifest.json')).json();
  const base = `${root}${manifest.revision}/resolve/main/`;
  const sizes = new Map(manifest.files.map((file) => [file.name, file.bytes]));
  let fetched = sizes.get('web-llm.js') ?? 0;
  async function file(name: string, signal?: AbortSignal) {
    if (!sizes.has(name) || !/^[\w.-]+$/.test(name)) throw Error('Unknown reader file');
    const response = await fetch(`${root}${name}?v=${manifest.revision}`, {
      signal,
      redirect: 'error',
    });
    if (!response.ok) throw Error(`Missing reader file: ${name}`);
    const bytes = await response.arrayBuffer();
    if (bytes.byteLength !== sizes.get(name)) throw Error(`Incomplete reader file: ${name}`);
    fetched += bytes.byteLength;
    progress((fetched / manifest.bytes) * 0.99);
    return new Uint8Array(bytes);
  }
  function lazyResponse(request: Request) {
    if (!request.url.startsWith(base)) throw Error('Reader file outside checkpoint');
    const name = request.url.slice(base.length);
    const pieces = name === 'params_shard_0.bin' ? manifest.parts : [name];
    let next = 0;
    return new Response(
      new ReadableStream(
        {
          async pull(controller) {
            controller.enqueue(await file(pieces[next++], request.signal));
            if (next === pieces.length) controller.close();
          },
        },
        { highWaterMark: 0 },
      ),
    );
  }
  const open = caches.open.bind(caches);
  caches.open = async (scope) => {
    const cache = await open(scope);
    if (scope.startsWith('webllm/'))
      cache.match = async (input) => lazyResponse(new Request(input));
    return cache;
  };
  const wasm = (new URL(root).hostname === 'localhost' ? root : base) + manifest.wasm;
  return {
    base,
    wasm,
    fetched: () => fetched,
    restore: () => {
      caches.open = open;
    },
  };
}
