import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { stageReader } from './src/frontier/models/stage.mjs';
const basePort = Number(process.env.ASHEN_PORT || 5180);
const proxy = {
  '/courier/infer': {
    target: `http://127.0.0.1:${basePort + 2}`,
    rewrite: () => '/v1/chat/completions',
  },
  '/council/infer': {
    target: `http://127.0.0.1:${basePort + 1}`,
    rewrite: () => '/v1/chat/completions',
  },
};
export default defineConfig(({ mode }) => ({
  // Existing strategy browser specs use the root on their isolated test server.
  plugins:
    mode === 'test'
      ? [
          {
            name: 'strategy-fixture',
            transformIndexHtml: {
              order: 'pre',
              handler: (html, ctx) =>
                ctx.path === '/index.html' &&
                !ctx.originalUrl?.startsWith('/graphics') &&
                !ctx.originalUrl?.startsWith('/trial')
                  ? readFileSync('strategy.html', 'utf8')
                  : html,
            },
          },
        ]
      : [],
  define: { __READER_STAGED__: stageReader() },
  build: { rolldownOptions: { input: ['index.html', 'frontier.html'] } },
  optimizeDeps: { exclude: ['@mlc-ai/web-llm'] },
  server: {
    hmr: mode === 'test' ? false : undefined,
    proxy,
    watch: {
      ignored: [
        '**/test-results/**',
        '**/playwright-report/**',
        '**/artifacts/**',
        '**/next/shots/**',
        '**/public/models/**',
        '**/dist/models/**',
        '**/.local/**',
      ],
    },
  },
  preview: { proxy },
}));
