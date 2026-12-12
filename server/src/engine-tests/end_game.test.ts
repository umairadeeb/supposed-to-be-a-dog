import { describe, expect, it } from 'vitest';
import { ABANDONED_AFTER_MS, Room, validateDrawing } from '../engine';
import { emptyDrawing } from './helpers';

function started(): Room {
  const room = new Room('ABCD', 'tv', 'token', 0);
  room.upsertPlayer('a', 'Ann', 0);
  room.upsertPlayer('b', 'Ben', 0);
  room.handleStartOrAdvance(0);
  return room;
}

describe('ending a game', () => {
  it('returns to the lobby with the same players', () => {
    const room = started();
    expect(room.endGame(1)).toBe('phaseChanged');
    expect(room.phase).toBe('lobby');
    expect(room.players.size).toBe(2);
    room.handleStartOrAdvance(2);
    expect(room.phase).not.toBe('lobby');
  });

  it('drops a game nobody is left to play, after a grace period', () => {
    const room = started();
    room.markDisconnected('b', 1000);
    room.advanceIfExpired(1000);
    room.advanceIfExpired(1000 + ABANDONED_AFTER_MS - 1);
    expect(room.phase).toBe('drawing');
    expect(room.advanceIfExpired(1000 + ABANDONED_AFTER_MS)).toBe('phaseChanged');
    expect(room.phase).toBe('lobby');
  });

  it('keeps the game when the phone comes back in time', () => {
    const room = started();
    room.markDisconnected('b', 1000);
    room.advanceIfExpired(1000);
    room.upsertPlayer('b', 'Ben', 2000);
    room.advanceIfExpired(1000 + ABANDONED_AFTER_MS);
    expect(room.phase).toBe('drawing');
  });
});

const line = (count: number) => ({
  color: '#111111',
  size: 6,
  points: Array.from({ length: count }, () => ({ x: 5, y: 5 }))
});

describe('fill strokes', () => {
  const fill = { ...line(2), fill: true };

  it('accepts a fill in any hex color', () => {
    const drawing = emptyDrawing();
    drawing.strokes.push({ ...fill, color: '#8b5a2b' });
    expect(() => validateDrawing(drawing)).not.toThrow();
  });

  it.each([
    ['many points', { ...line(3), fill: true }],
    ['a color name', { ...fill, color: 'red' }]
  ])('rejects a fill with %s', (_name, stroke) => {
    const drawing = emptyDrawing();
    drawing.strokes.push(stroke);
    expect(() => validateDrawing(drawing)).toThrow();
  });
});
