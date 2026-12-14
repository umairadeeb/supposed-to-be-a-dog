// @vitest-environment node
/// <reference types="node" />
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readBuildId } from '../build-id';

const sha = '0123456789abcdef0123456789abcdef01234567';
const dirs: string[] = [];

function gitDir(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'build-id-'));
  dirs.push(dir);
  mkdirSync(join(dir, 'refs/heads'), { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true })));

describe('readBuildId', () => {
  it('follows a branch ref', () => {
    const dir = gitDir({ HEAD: 'ref: refs/heads/main\n', 'refs/heads/main': `${sha}\n` });
    expect(readBuildId(dir)).toBe('0123456');
  });

  it('falls back to packed refs', () => {
    const dir = gitDir({ HEAD: 'ref: refs/heads/main\n', 'packed-refs': `# pack-refs\n${sha} refs/heads/main\n` });
    expect(readBuildId(dir)).toBe('0123456');
  });

  it('reads a detached HEAD', () => {
    expect(readBuildId(gitDir({ HEAD: `${sha}\n` }))).toBe('0123456');
  });

  it('says dev without usable git data', () => {
    expect(readBuildId('/no/such/dir')).toBe('dev');
    expect(readBuildId(gitDir({ HEAD: 'ref: refs/heads/gone\n' }))).toBe('dev');
  });
});
