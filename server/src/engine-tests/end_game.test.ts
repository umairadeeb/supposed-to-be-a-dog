import { describe, expect, it } from 'vitest';
import { ABANDONED_AFTER_MS, Room, validateDrawing } from '../engine';
import { emptyDrawing } from './helpers';
import { registerBuiltinModes } from '../modes/index';

registerBuiltinModes();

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

  it('pauses with one phone left and gives back the lost time', () => {
    const room = started();
    const deadline = room.deadlineMs as number;
    room.markDisconnected('b', 1000);
    expect(room.snapshot(1000)).toMatchObject({ paused: true, deadlineMs: null });
    expect(() => room.handleStartOrAdvance(2000)).toThrow(/paused/);
    room.advanceIfExpired(deadline + 1);
    expect(room.phase).toBe('drawing');
    room.upsertPlayer('b', 'Ben', 241_000);
    expect(room.snapshot(241_000)).toMatchObject({ paused: false, deadlineMs: deadline + 240_000 });
  });

  it('returns to the lobby after ten minutes paused', () => {
    const room = started();
    room.markDisconnected('b', 1000);
    room.advanceIfExpired(1000 + ABANDONED_AFTER_MS - 1);
    expect(room.phase).toBe('drawing');
    expect(room.advanceIfExpired(1000 + ABANDONED_AFTER_MS)).toBe('phaseChanged');
    expect(room.phase).toBe('lobby');
    expect(room.snapshot(1000 + ABANDONED_AFTER_MS).paused).toBe(false);
  });

  it('keeps playing when two of three phones are still there', () => {
    const room = new Room('ABCD', 'tv', 'token', 0);
    for (const id of ['a', 'b', 'c']) room.upsertPlayer(id, id, 0);
    room.handleStartOrAdvance(0);
    room.markDisconnected('c', 1000);
    expect(room.snapshot(1000).paused).toBe(false);
  });

  it.each(['skribbl', 'chain'] as const)('freezes the %s timer too', (mode) => {
    const room = new Room('ABCD', 'tv', 'token', 0);
    room.upsertPlayer('a', 'Ann', 0);
    room.upsertPlayer('b', 'Ben', 0);
    room.setMode(mode, 0);
    room.handleStartOrAdvance(0);
    const deadline = room.deadlineMs as number;
    room.markDisconnected('b', 1000);
    room.upsertPlayer('b', 'Ben', 601_000);
    room.advanceIfExpired(601_000);
    expect(room.deadlineMs).toBe(deadline + 600_000);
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
