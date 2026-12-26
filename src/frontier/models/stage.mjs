import { createHash } from 'node:crypto';
import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const checkpoint = 'reader-4b-browser';
const wasm = 'Qwen3.5-4B-q4f16_1_cs1k-webgpu.wasm';
const target = join('public', 'models', checkpoint);
const manifest = join(target, 'manifest.json');
const source = join('..', 'models', checkpoint);
const chunk = 36 * 1024 * 1024;

export function stageReader() {
  try {
    if (!existsSync(source)) return existsSync(manifest);
    const runtime = createRequire(import.meta.url).resolve('@mlc-ai/web-llm');
    const tensors = JSON.parse(readFileSync(join(source, 'tensor-cache.json'), 'utf8'));
    const inputs = [
      ...tensors.records.map(({ dataPath, nbytes }) => [dataPath, nbytes]),
      ['mlc-chat-config.json'],
      ['tensor-cache.json'],
      ['tokenizer.json'],
      [wasm],
      ['web-llm.js'],
    ].map(([name, expected]) => {
      const path =
        name === 'web-llm.js' ? runtime : join(name === wasm ? '../models/libs' : source, name);
      const { size, mtimeMs } = statSync(path);
      if (expected && size !== expected) throw Error(`Incomplete ${name}`);
      return { name, path, size, mtimeMs };
    });
    const revision = createHash('sha256').update(JSON.stringify(inputs)).digest('hex').slice(0, 16);
    if (existsSync(manifest)) {
      const current = JSON.parse(readFileSync(manifest, 'utf8'));
      if (
        current.revision === revision &&
        current.files.every(
          ({ name, bytes }) =>
            statSync(join(target, name), { throwIfNoEntry: false })?.size === bytes,
        )
      )
        return true;
    }
    mkdirSync(target, { recursive: true });
    const files = [];
    const parts = [];
    for (const { name, path, size } of inputs) {
      if (size < 40_000_000) {
        copyFileSync(path, join(target, name));
        files.push({ name, bytes: size });
        continue;
      }
      if (name !== 'params_shard_0.bin') throw Error(`Oversized ${name}`);
      const handle = openSync(path, 'r');
      const buffer = Buffer.allocUnsafe(chunk);
      try {
        for (let offset = 0; offset < size; offset += chunk) {
          const piece = buffer.subarray(0, Math.min(chunk, size - offset));
          if (readSync(handle, piece) !== piece.length) throw Error(`Short read: ${name}`);
          const part = `${name}.${parts.length}`;
          writeFileSync(join(target, part), piece);
          parts.push(part);
          files.push({ name: part, bytes: piece.length });
        }
      } finally {
        closeSync(handle);
      }
    }
    const bytes = files.reduce((sum, file) => sum + file.bytes, 0);
    writeFileSync(`${manifest}.tmp`, JSON.stringify({ revision, wasm, bytes, parts, files }));
    renameSync(`${manifest}.tmp`, manifest);
    return true;
  } catch (error) {
    console.warn('Frontier: written orders only.', error.message);
    return false;
  }
}
