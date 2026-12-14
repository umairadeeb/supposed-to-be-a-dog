import { beforeAll, describe, expect, it } from 'vitest';
import { normalizeModeSettings } from '../../../shared/modes';
import { registerBuiltinModes } from '../modes';
import { thumbnail } from '../modes/chain';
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
    expect(view('p1')).toMatchObject({ stage: 'vote' });
    expect(view('p1').waiting).toHaveLength(3);
    // Drawings stay out of the snapshot and are handed to the asker only.
    expect(JSON.stringify(view('p1'))).not.toContain('strokes');
    const ask = (payload: unknown) => {
      expect(room.modeAction('p1', 'sync', payload, now + 1)).toBe('reply');
      return room.takeModeStream() as Record<string, any>;
    };
    expect(ask(undefined)).toMatchObject({ kind: 'voteThumbs' });
    expect(ask(undefined).thumbs).toHaveLength(3);
    expect(ask({ story: 1 })).toMatchObject({ kind: 'voteStory', index: 1 });
    expect(ask({ story: 1 }).items.length).toBeGreaterThan(0);
    expect(() => ask({ story: 99 })).toThrow();
  });
});

describe('vote thumbnails', () => {
  it('stay small however much was drawn', () => {
    const points = Array.from({ length: 2000 }, (_, i) => ({ x: i % 900, y: i % 700 }));
    const strokes = Array.from({ length: 80 }, () => ({ color: '#111111', size: 6, points }));
    const small = thumbnail({ width: 1024, height: 768, strokes });
    expect(small.strokes.length).toBeGreaterThan(0);
    expect(small.strokes.reduce((sum, s) => sum + s.points.length, 0)).toBeLessThanOrEqual(240);
  });
});
