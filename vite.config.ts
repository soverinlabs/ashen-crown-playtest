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
  define: { __READER_STAGED__: stageReader() },
  build: { rolldownOptions: { input: ['index.html', 'frontier.html', 'graphics/index.html'] } },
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
