import { describe, expect, it } from 'vitest';
import { REACTION_COOLDOWN_MS } from '../../../shared/constants';
import { expectEngineError, reachGuessing, roomWithPlayers } from './helpers';

describe('reactions', () => {
  it('submit reaction rules and cooldown', () => {
    const room = roomWithPlayers();
    expect(room.submitReaction('p1', '😂', 50)).toBeNull();

    reachGuessing(room, 100);
    expectEngineError(() => room.submitReaction('p1', '🙂', 300), 'invalid_reaction');
    expectEngineError(() => room.submitReaction('missing', '😂', 301), 'not_joined');

    // Regression: never-reacted players (lastReactionMs == 0) must be allowed immediately.
    const burst = room.submitReaction('p1', '😂', 302);
    expect(burst).not.toBeNull();
    expect(burst!.emoji).toBe('😂');
    expect(burst!.playerId).toBe('p1');
    expect(room.submitReaction('p1', '🔥', 302 + REACTION_COOLDOWN_MS - 1)).toBeNull();
    expect(room.submitReaction('p1', '🔥', 302 + REACTION_COOLDOWN_MS)).not.toBeNull();

    room.markDisconnected('p1', 900);
    expect(room.submitReaction('p1', '👏', 1000)).toBeNull();
  });
});
