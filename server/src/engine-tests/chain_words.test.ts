import { beforeAll, describe, expect, it } from 'vitest';
import { normalizeModeSettings } from '../../../shared/modes';
import { registerBuiltinModes } from '../modes';
import { wordsFor } from '../words';
import { roomWithPlayers } from './helpers';

beforeAll(() => registerBuiltinModes());

function suggestion(difficulty: unknown): string {
  const room = roomWithPlayers();
  room.setMode('chain', 2);
  room.updateModeSettings('chain', { difficulty } as never, 3);
  room.handleStartOrAdvance(4);
  return (room.modeView('p1', 'player') as { suggestion: string }).suggestion;
}

describe('Draw Chain word difficulty', () => {
  it('suggests single words from the chosen level', () => {
    expect(wordsFor('easy')).toContain(suggestion('easy'));
    expect(wordsFor('hard')).toContain(suggestion('hard'));
  });

  it('keeps party phrases by default and for bad values', () => {
    expect(suggestion('phrases')).toContain(' ');
    expect(normalizeModeSettings('chain', { difficulty: 'nope' }).difficulty).toBe('phrases');
  });
});
