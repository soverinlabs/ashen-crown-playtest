import { transport } from './transport';
import type { ChatCompletionMessageParam } from '@mlc-ai/web-llm';
import { reuseInstructions } from '../../../brain/browser/reuse.js';
import orders from '../../../brain/reader2.json';
import { SHE_GBNF, sheMessages } from '../../brain/she';
import type { RequestLine, WorkerReply } from './provider';

const model = 'reader-4b-browser';
const root = new URL(`/models/${model}/`, location.origin).href;
const send = (reply: WorkerReply) => postMessage(reply);
const template = {
  system_template: '<|im_start|>system\n{system_message}<|im_end|>\n',
  system_message: '',
  add_role_after_system_message: true,
  roles: { user: '<|im_start|>user', assistant: '<|im_start|>assistant', tool: '<|im_start|>tool' },
  role_templates: {
    user: '{user_message}',
    assistant: '{assistant_message}',
    tool: '{tool_message}',
  },
  seps: ['<|im_end|>\n'],
  role_content_sep: '\n',
  role_empty_sep: '\n<think>\n\n</think>\n\n',
  stop_str: ['<|im_end|>'],
  stop_token_ids: [248044, 248046],
};

async function boot() {
  const adapter = await navigator.gpu?.requestAdapter();
  if (
    !adapter?.features.has('shader-f16') ||
    adapter.limits.maxStorageBufferBindingSize < 317849600
  )
    throw Error('Insufficient WebGPU adapter');
  const runtime = root + 'web-llm.js';
  const { CreateMLCEngine }: typeof import('@mlc-ai/web-llm') = await import(runtime);
  const files = await transport(root, (progress) => send({ type: 'progress', progress }));
  const engine = await CreateMLCEngine(
    model,
    {
      appConfig: {
        cacheBackend: 'cache',
        model_list: [
          {
            model: files.base,
            model_id: model,
            model_lib: files.wasm,
            overrides: { context_window_size: 4096 },
          },
        ],
      },
    },
    { conv_template: template, temperature: 0 },
  ).finally(files.restore);
  const reuse = reuseInstructions(engine, model, { slots: 2 });
  send({
    type: 'ready',
    bytes: files.fetched(),
    transfer: performance
      .getEntriesByType('resource')
      .reduce((sum, entry) => sum + (entry as PerformanceResourceTiming).transferSize, 0),
  });
  onmessage = async ({ data }: MessageEvent<RequestLine>) => {
    const { kind, words } = data;
    const messages: ChatCompletionMessageParam[] =
      kind === 'she'
        ? sheMessages(words)
        : [
            { role: 'system', content: orders.long },
            ...orders.shots.flatMap(([user, assistant]): ChatCompletionMessageParam[] => [
              { role: 'user', content: user },
              { role: 'assistant', content: assistant },
            ]),
            { role: 'user', content: words },
          ];
    try {
      const answer = await engine.chat.completions.create({
        messages,
        temperature: 0,
        max_tokens: kind === 'she' ? 30 : 160,
        response_format: { type: 'grammar', grammar: kind === 'she' ? SHE_GBNF : orders.gbnf },
      });
      send({
        type: 'answer',
        text: answer.choices[0].message.content?.trim() ?? '',
        stats: reuse.stats,
      });
    } catch (error) {
      fail(error);
    }
  };
}

function fail(error: unknown) {
  send({ type: 'failed', reason: String(error) });
}
void boot().catch(fail);
