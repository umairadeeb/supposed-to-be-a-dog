import { describe, expect, it } from 'vitest';
import { parseClientMessage } from './messages';

const ok = (m: unknown) => parseClientMessage(JSON.stringify(m));

describe('parseClientMessage', () => {
  it('accepts every message type', () => {
    const drawing = { width: 1024, height: 768, strokes: [{ color: '#fff', size: 4, points: [{ x: 1, y: 2 }] }] };
    const settings = { rounds: 2, drawSeconds: 75, guessSeconds: 30, voteSeconds: 20, resultsSeconds: 14, promptPackId: 'safe-party' };
    const messages = [
      { type: 'createRoom' },
      { type: 'joinRoom', roomCode: 'ABCD', name: 'Ada' },
      { type: 'setName', name: 'Ada' },
      { type: 'setName', name: 'Ada', requestId: 'x' },
      { type: 'updateRoomSettings', settings },
      { type: 'startGame' },
      { type: 'startPractice' },
      { type: 'extendDeadline', turnToken: 3 },
      { type: 'submitDrawing', turnToken: 3, drawing },
      { type: 'submitGuess', turnToken: 3, guess: 'dog' },
      { type: 'submitVote', turnToken: 3, optionId: 'o1' },
      { type: 'sendReaction', emoji: '🔥' },
      { type: 'heartbeat' },
      { type: 'leaveRoom' }
    ];
    for (const m of messages) {
      expect(ok(m), JSON.stringify(m)).toMatchObject({ type: m.type });
    }
  });

  it('rejects malformed input', () => {
    expect(parseClientMessage('not json')).toBeNull();
    expect(ok({ type: 'nope' })).toBeNull();
    expect(ok({ type: 'joinRoom', roomCode: 'ABCD' })).toBeNull();
    expect(ok({ type: 'submitGuess', turnToken: -1, guess: 'x' })).toBeNull();
    expect(ok({ type: 'submitGuess', turnToken: 1.5, guess: 'x' })).toBeNull();
    expect(ok(null)).toBeNull();
  });

  it('rejects out-of-range stroke fields like serde did', () => {
    const bad = (stroke: unknown) =>
      ok({ type: 'submitDrawing', turnToken: 1, drawing: { width: 1024, height: 768, strokes: [stroke] } });
    expect(bad({ color: '#fff', size: 256, points: [] })).toBeNull();
    expect(bad({ color: '#fff', size: 4, points: [{ x: 70000, y: 0 }] })).toBeNull();
    expect(bad({ color: '#fff', size: 4, points: [{ x: -1, y: 0 }] })).toBeNull();
  });
});
