import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { cleanPack, parsePackText } from '../../../shared/packs';
import { Room } from '../engine';
import { registerBuiltinModes } from '../modes/index';
import { loadServerPacks, setServerPacks } from '../packs';
import { expectEngineError } from './helpers';

beforeAll(registerBuiltinModes);
afterEach(() => setServerPacks([]));

const words = (n: number, prefix = 'thing'): string[] => Array.from({ length: n }, (_, i) => `${prefix} ${i}`);

function lobby(): Room {
  const room = new Room('ABCD', 'display', 'tok', 0);
  for (const id of ['p1', 'p2', 'p3']) room.upsertPlayer(id, id, 1);
  return room;
}

describe('cleanPack', () => {
  it('trims, cuts, drops blanks and case-insensitive duplicates, and counts the dropped', () => {
    const out = cleanPack(['  Cat ', 'cat', 'CAT', '', '   ', 7, 'x'.repeat(100)]);
    expect(out.entries).toEqual(['Cat', 'x'.repeat(60)]);
    expect(out.dropped).toBe(5);
  });

  it('parses lines and JSON arrays', () => {
    expect(parsePackText('a\r\nb\n\nc')).toEqual(['a', 'b', '', 'c']);
    expect(parsePackText('["a","b"]')).toEqual(['a', 'b']);
    expect(parsePackText('[not json')).toEqual(['[not json']);
  });
});

describe('custom pack in a room', () => {
  it('rejects too few and too many entries, and changes outside the lobby', () => {
    const room = lobby();
    expectEngineError(() => room.setCustomPack(words(9), 5), 'pack_too_small');
    expectEngineError(() => room.setCustomPack(['a', 'a', 'a', ...words(8)], 5), 'pack_too_small');
    expectEngineError(() => room.setCustomPack(words(501), 5), 'pack_too_large');
    room.setCustomPack(words(10), 5);
    room.handleStartOrAdvance(10);
    expectEngineError(() => room.setCustomPack(words(10), 20), 'invalid_phase');
  });

  it('uses the pack for drawful prompts and mixes the built-in pack in only on request', () => {
    const room = lobby();
    room.setCustomPack(words(10, 'zork'), 5);
    expect(room.promptPool(['builtin one'])).toEqual(words(10, 'zork'));
    room.setPromptSource('custom', true, 6);
    expect(room.promptPool(['builtin one'])).toContain('builtin one');
    room.setPromptSource('none', false, 7);
    expect(room.promptPool(['builtin one'])).toEqual(['builtin one']);
    room.setPromptSource('custom', false, 8);
    room.handleStartOrAdvance(10);
    expect(room.promptForPlayer('p1')).toMatch(/^zork \d$/);
  });

  it('refuses unknown packs and reports counts in the snapshot', () => {
    const room = lobby();
    expectEngineError(() => room.setPromptSource('custom', false, 5), 'invalid_prompt_pack');
    expectEngineError(() => room.setPromptSource('server:nope', false, 5), 'invalid_prompt_pack');
    room.setCustomPack([...words(10), ' ', 'thing 1'], 5);
    expect(room.snapshot(6).promptSource).toMatchObject({ choice: 'custom', customCount: 10, customDropped: 2 });
  });

  it('feeds skribbl and chain from the pack and refuses a pack with no usable short words', () => {
    const chain = lobby();
    chain.setMode('chain', 2);
    chain.setCustomPack(words(10, 'zork'), 3);
    chain.handleStartOrAdvance(10);
    expect((chain.modeView('p1', 'player') as { suggestion: string }).suggestion).toMatch(/^zork \d$/);

    const skribbl = lobby();
    skribbl.setMode('skribbl', 2);
    skribbl.setCustomPack(Array.from({ length: 10 }, (_, i) => `a very long phrase number ${i} for drawing`), 3);
    expectEngineError(() => skribbl.handleStartOrAdvance(10), 'pack_too_small');
    expect(skribbl.phase).toBe('lobby');
    skribbl.setCustomPack(words(10, 'zork'), 4);
    skribbl.handleStartOrAdvance(11);
    expect(skribbl.phase).toBe('inGame');
  });

  it('keeps the pack when the host leaves', () => {
    const room = lobby();
    room.setCustomPack(words(10), 5);
    room.markDisconnected('p1', 6);
    expect(room.customPack).toHaveLength(10);
  });
});

describe('server packs', () => {
  function dir(): string {
    return mkdtempSync(path.join(os.tmpdir(), 'packs-'));
  }

  it('does nothing when unset or missing', () => {
    expect(loadServerPacks(undefined)).toEqual([]);
    expect(loadServerPacks('/definitely/not/here')).toEqual([]);
  });

  it('loads txt and json, skips small, oversized, nested and symlinked files', () => {
    const d = dir();
    writeFileSync(path.join(d, 'animals.txt'), words(12, 'animal').join('\n'));
    writeFileSync(path.join(d, 'food.json'), JSON.stringify(words(11, 'food')));
    writeFileSync(path.join(d, 'tiny.txt'), 'a\nb');
    writeFileSync(path.join(d, 'huge.txt'), 'x\n'.repeat(40_000));
    writeFileSync(path.join(d, 'notes.md'), words(20).join('\n'));
    mkdirSync(path.join(d, 'nested.txt'));
    const outside = path.join(dir(), 'secret.txt');
    writeFileSync(outside, words(15, 'secret').join('\n'));
    symlinkSync(outside, path.join(d, 'link.txt'));
    const packs = loadServerPacks(d);
    expect(packs.map((p) => p.id)).toEqual(['server:animals', 'server:food']);
    expect(packs[0].entries).toHaveLength(12);
  });

  it('can be chosen by id and shows in the snapshot', () => {
    setServerPacks([{ id: 'server:fun', name: 'fun', entries: words(12, 'fun') }]);
    const room = lobby();
    room.setPromptSource('server:fun', false, 5);
    expect(room.promptPool(['b'])).toHaveLength(12);
    expect(room.snapshot(6).promptSource?.server).toEqual([{ id: 'server:fun', name: 'fun', count: 12 }]);
  });
});
