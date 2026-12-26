// Reads a reader's fixed instructions once and reuses that reading for every later request.
//
// WebLLM re-reads the whole prompt for every request. A reader's prompt is about 900 tokens of fixed instructions and
// examples followed by a short player message, so re-reading the fixed part is nearly all of each order's time. This
// keeps the model's state just after the fixed part in a spare sequence. When a new request's fixed part matches a
// saved one token for token, that state is copied into the live sequence and only the player's message is read.
//
// Qwen3.5 mixes attention layers (a paged cache of keys and values) with linear-attention layers (a running state that
// can't be rolled back), so both caches are recreated with room for saved copies, and copied with TVM's
// kv_state_fork_sequence, which WebLLM's compiled code already carries.
//
// Built against WebLLM 0.2.89's in-page engine (MLCEngine) and its LLMChatPipeline: kvCache, rnnState,
// resetKVCache() and getInputData(). Text-only conversations; anything else is passed through untouched.

const LIVE = 0;
// Cache room kept free for the player's message and the answer when deciding whether a reading fits.
const ANSWER_ROOM = 512;

// Copying a saved state means copying from one part of a cache buffer to another part of the same buffer, which
// WebGPU refuses ("Source and destination are the same buffer"), and the refusal voids the whole batch of GPU work
// around it. Route such copies through a scratch buffer, in the same command encoder so the order of work is kept.
function allowCopiesWithinABuffer(gpu) {
  if (!gpu || gpu.copiesWithinABuffer) return;
  const copy = gpu.deviceCopyWithinGPU;
  let scratch;
  gpu.deviceCopyWithinGPU = function (from, fromOffset, to, toOffset, nbytes) {
    const buffer = this.gpuBufferFromPtr(from);
    if (buffer !== this.gpuBufferFromPtr(to))
      return copy.call(this, from, fromOffset, to, toOffset, nbytes);
    if (!scratch || scratch.size < nbytes) {
      // An older, smaller scratch buffer may still be used by unsubmitted work, so it is left for the GPU to free.
      scratch = this.device.createBuffer({
        size: Math.ceil(nbytes / 4) * 4,
        usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
      });
    }
    if (!this.pendingEncoder) this.pendingEncoder = this.device.createCommandEncoder();
    this.pendingEncoder.copyBufferToBuffer(buffer, fromOffset, scratch, 0, nbytes);
    this.pendingEncoder.copyBufferToBuffer(scratch, 0, buffer, toOffset, nbytes);
  };
  gpu.copiesWithinABuffer = true;
}

/**
 * @param {object} engine an MLCEngine with the model loaded
 * @param {string} modelId
 * @param {{ slots?: number }} [options] how many different instruction sets to keep (one per reader)
 *
 * Call again after every model reload: a reload builds a new pipeline.
 */
export function reuseInstructions(engine, modelId, { slots = 2 } = {}) {
  const pipeline = engine.loadedModelIdToPipeline?.get(modelId);
  if (!pipeline) throw Error(`Model ${modelId} is not loaded.`);
  if (pipeline.artifact !== undefined) throw Error('Reuse supports compiled model libraries only.');
  if (pipeline.slidingWindowSize !== -1)
    throw Error('Reuse does not support sliding-window models.');
  const tvm = pipeline.tvm;
  const id = (n) => tvm.scalar(n, 'int64');
  allowCopiesWithinABuffer(tvm.lib.webGPUContext);
  tvm.beginScope();
  const fork = tvm.detachFromCurrentScope(tvm.getGlobalFunc('vm.builtin.kv_state_fork_sequence'));
  tvm.endScope();

  // WebLLM makes both caches with room for one sequence. Remake them with room for the saved copies too.
  tvm.beginScope();
  if (pipeline.kvCache !== undefined) {
    const make = pipeline.vm.getFunction('create_tir_paged_kv_cache');
    const kvCache = tvm.detachFromCurrentScope(
      make(
        tvm.makeShapeTuple([slots + 1]),
        tvm.makeShapeTuple([pipeline.contextWindowSize]),
        tvm.makeShapeTuple([pipeline.prefillChunkSize]),
        tvm.makeShapeTuple([16]),
        tvm.makeShapeTuple([0]),
      ),
    );
    pipeline.kvCache.dispose();
    pipeline.kvCache = kvCache;
  }
  if (pipeline.rnnState !== undefined) {
    const make = pipeline.vm.getFunction('create_rnn_state');
    const rnnState = tvm.detachFromCurrentScope(
      make(tvm.makeShapeTuple([slots + 1]), tvm.makeShapeTuple([pipeline.maxHistorySize])),
    );
    pipeline.rnnState.dispose();
    pipeline.rnnState = rnnState;
  }
  tvm.endScope();

  const states = () => pipeline.getActiveKVStates();
  /** @type {{ seq: number, tokens: number[], used: number }[]} */
  const saved = [];
  let clock = 0;
  let live = false;
  const stats = { requests: 0, saved: 0, reused: 0, tokensNotReread: 0 };

  // A new conversation drops only the live sequence; the saved copies stay.
  pipeline.resetKVCache = function () {
    for (const state of states()) {
      if (live) pipeline.fKVCacheRemoveSequence(state, id(LIVE));
      pipeline.fKVCacheAddSequence(state, id(LIVE));
    }
    live = true;
  };
  pipeline.resetChat();

  // Tokens before the player's message: every prompt piece except the last two (the player's message and the reply
  // header), tokenized piece by piece exactly as getInputData does.
  const fixedPart = (tokens) => {
    const pieces = pipeline.conversation.getPromptArray(pipeline.config);
    if (pieces.length < 3 || !pieces.every((piece) => typeof piece === 'string')) return undefined;
    const fixed = [...(pipeline.conversation.config.system_prefix_token_ids ?? [])];
    for (const piece of pieces.slice(0, -2)) fixed.push(...pipeline.tokenizer.encode(piece));
    if (fixed.length === 0 || fixed.length >= tokens.length) return undefined;
    return fixed.every((token, i) => token === tokens[i]) ? fixed : undefined;
  };
  const same = (a, b) => a.length === b.length && a.every((token, i) => token === b[i]);
  const drop = (slot) => {
    for (const state of states()) pipeline.fKVCacheRemoveSequence(state, id(slot.seq));
    saved.splice(saved.indexOf(slot), 1);
  };
  const oldest = () => saved.reduce((a, b) => (a.used <= b.used ? a : b));
  const freeSeq = () => {
    for (let seq = 1; ; seq++) if (!saved.some((s) => s.seq === seq)) return seq;
  };

  const readAll = pipeline.getInputData.bind(pipeline);
  pipeline.getInputData = async function () {
    const fresh = pipeline.filledKVCacheLength === 0 && !pipeline.conversation.isTextCompletion;
    const result = await readAll();
    if (!fresh) return result;
    const [inputData, , getEmbedSize] = result;
    if (!inputData.every(Array.isArray)) return result;
    const tokens = inputData.flat();
    const fixed = fixedPart(tokens);
    if (!fixed) return result;
    stats.requests++;

    let slot = saved.find((s) => same(s.tokens, fixed));
    let read;
    if (slot) {
      for (const state of states()) {
        pipeline.fKVCacheRemoveSequence(state, id(LIVE));
        fork(state, id(slot.seq), id(LIVE), id(-1));
      }
      pipeline.filledKVCacheLength = fixed.length;
      stats.reused++;
      stats.tokensNotReread += fixed.length;
      read = tokens.length - fixed.length;
    } else {
      // Saved readings and the live conversation share the cache's room for contextWindowSize tokens. Drop the least
      // recently used readings to make space; a reading too long to keep is read whole, as without reuse.
      const room = pipeline.contextWindowSize - (tokens.length - fixed.length) - ANSWER_ROOM;
      if (fixed.length > room) return result;
      const kept = () => saved.reduce((n, s) => n + s.tokens.length, 0);
      while (saved.length && (saved.length >= slots || kept() + fixed.length > room))
        drop(oldest());
      // Read the fixed part on the live sequence, then keep a copy of the state it leaves.
      for (let at = 0; at < fixed.length; at += pipeline.prefillChunkSize) {
        const chunk = fixed.slice(at, at + pipeline.prefillChunkSize);
        (await pipeline.embedAndForward([chunk], chunk.length)).dispose();
      }
      slot = { seq: freeSeq(), tokens: fixed, used: 0 };
      saved.push(slot);
      for (const state of states()) fork(state, id(LIVE), id(slot.seq), id(-1));
      stats.saved++;
      read = tokens.length;
    }
    slot.used = ++clock;
    const rest = tokens.slice(fixed.length);
    // The second value is what WebLLM reports as prompt tokens: here, the tokens actually read for this request.
    return [[rest], read, getEmbedSize];
  };

  return {
    stats,
    /** Drops every saved reading, for example when the instructions change. */
    forget() {
      while (saved.length) drop(saved[0]);
    },
  };
}
