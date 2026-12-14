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

describe('Draw Chain voting view', () => {
  it('shows a story card to all and the full story only to whoever opened it', () => {
    const room = roomWithPlayers();
    room.setMode('chain', 2);
    room.handleStartOrAdvance(3);
    let now = 4;
    const view = (id: string) => room.modeView(id, 'player') as Record<string, any>;
    while (view('p1').stage === 'step') {
      now += 200_000;
      room.advanceIfExpired(now);
    }
    while (view('p1').stage === 'reveal') room.handleStartOrAdvance((now += 10));
    expect(view('p1')).toMatchObject({ stage: 'vote', open: null });
    expect(view('p1').waiting).toHaveLength(3);
    room.modeAction('p1', 'peek', { chain: 1 }, now + 1);
    expect(view('p1').open.index).toBe(1);
    expect(view('p1').open.items.length).toBeGreaterThan(0);
    expect(view('p2').open).toBeNull();
    room.modeAction('p1', 'peek', { chain: null }, now + 2);
    expect(view('p1').open).toBeNull();
    expect(() => room.modeAction('p1', 'peek', { chain: 99 }, now + 3)).toThrow();
  });
});
