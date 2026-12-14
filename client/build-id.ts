/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Short commit SHA read straight from a `.git` folder, so the Docker build needs no git binary. */
export function readBuildId(gitDir: string): string {
  const read = (file: string): string => {
    try {
      return readFileSync(join(gitDir, file), 'utf8').trim();
    } catch {
      return '';
    }
  };
  let sha = read('HEAD');
  if (sha.startsWith('ref: ')) {
    const ref = sha.slice(5);
    const packed = read('packed-refs').split('\n').find((line) => line.endsWith(` ${ref}`));
    sha = read(ref) || (packed?.split(' ')[0] ?? '');
  }
  return /^[0-9a-f]{40,}$/.test(sha) ? sha.slice(0, 7) : 'dev';
}
