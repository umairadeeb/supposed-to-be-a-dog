import { beforeAll, describe, expect, it } from 'vitest';
import { Room } from '../engine';
import { registerBuiltinModes } from '../modes/index';
import { WORD_LEVELS, wordsFor } from '../words';

beforeAll(registerBuiltinModes);

describe('Live Draw word lists', () => {
  it('are single lowercase words, unique across levels, and big enough', () => {
    const seen = new Set<string>();
    for (const [level, words] of Object.entries(WORD_LEVELS)) {
      expect(words.length, level).toBeGreaterThanOrEqual(60);
      for (const word of words) {
        expect(word, `${level}:${word}`).toMatch(/^[a-z]{3,14}$/);
        expect(seen.has(word), `duplicate ${word}`).toBe(false);
        seen.add(word);
      }
    }
  });

  it('mixed is every level and a bad level falls back to easy', () => {
    expect(wordsFor('mixed')).toHaveLength(seenCount());
    expect(wordsFor('nonsense')).toBe(WORD_LEVELS.easy);
    expect(wordsFor(undefined)).toBe(WORD_LEVELS.easy);
  });
});

function seenCount(): number {
  return Object.values(WORD_LEVELS).reduce((sum, words) => sum + words.length, 0);
}

function trio(settings: Record<string, unknown>): Room {
  const room = new Room('ABCD', 'display', 'tok', 0);
  for (const id of ['p1', 'p2', 'p3']) room.upsertPlayer(id, id.toUpperCase(), 1);
  room.setMode('skribbl', 2);
  room.updateModeSettings('skribbl', settings, 3);
  room.handleStartOrAdvance(10);
  return room;
}

describe('Live Draw difficulty', () => {
  it('offers only words of the chosen level, never phrases', () => {
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const room = trio({ difficulty: level });
      const offered = (room.modeView('p1', 'player') as { words?: string[] }).words ?? (room.modeView('p2', 'player') as { words?: string[] }).words ?? (room.modeView('p3', 'player') as { words?: string[] }).words;
      expect(offered, level).toHaveLength(3);
      for (const word of offered!) expect(WORD_LEVELS[level]).toContain(word);
    }
  });

  it('defaults to easy and a custom pack replaces the built-in words', () => {
    const room = trio({});
    const view = ['p1', 'p2', 'p3'].map((id) => room.modeView(id, 'player') as { words?: string[] }).find((v) => v.words)!;
    for (const word of view.words!) expect(WORD_LEVELS.easy).toContain(word);
    const custom = new Room('ABCD', 'display', 'tok', 0);
    for (const id of ['p1', 'p2', 'p3']) custom.upsertPlayer(id, id.toUpperCase(), 1);
    custom.setMode('skribbl', 2);
    custom.setCustomPack(Array.from({ length: 12 }, (_, i) => `custom${String.fromCharCode(97 + i)}`), 3);
    custom.setPromptSource('custom', false, 4);
    custom.handleStartOrAdvance(10);
    const v = ['p1', 'p2', 'p3'].map((id) => custom.modeView(id, 'player') as { words?: string[] }).find((x) => x.words)!;
    for (const word of v.words!) expect(word).toMatch(/^custom/);
  });
});
