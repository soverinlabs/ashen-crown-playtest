import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const local = join(homedir(), 'instagram-studio/production/bin/ffmpeg');
export const ffmpeg = process.env.ASHEN_FFMPEG || (existsSync(local) ? local : 'ffmpeg');

// Require decodable motion footage. Container duration alone can survive a truncated file.
export function videoSeconds(path) {
  const progress = execFileSync(
    ffmpeg,
    [
      '-nostdin',
      '-v',
      'error',
      '-xerror',
      '-protocol_whitelist',
      'file',
      '-i',
      path,
      '-map',
      '0:v:0',
      '-an',
      '-progress',
      'pipe:1',
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const frames = Number([...progress.matchAll(/^frame=(\d+)/gm)].at(-1)?.[1]);
  const seconds = Number([...progress.matchAll(/^out_time_us=(\d+)/gm)].at(-1)?.[1]) / 1e6;
  if (!(frames > 1 && seconds > 0)) throw Error('Expected moving footage');
  return seconds;
}
