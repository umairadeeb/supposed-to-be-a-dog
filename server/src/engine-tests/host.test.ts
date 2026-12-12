import { describe, expect, it } from 'vitest';
import { Room } from '../engine';
import { expectEngineError } from './helpers';

describe('host', () => {
  it('first player becomes host and reassigns on disconnect', () => {
    const room = new Room('HOST', 'display', 'host-token', 0);
    const isHost = (id: string, at: number) => room.snapshot(at).players.find((p) => p.id === id)!.isHost;

    room.upsertPlayer('p1', 'Ada', 1);
    expect(room.hostPlayerId).toBe('p1');
    expect(room.playerCanControl('p1')).toBe(true);
    expect(isHost('p1', 1)).toBe(true);

    room.upsertPlayer('p2', 'Grace', 2);
    expect(room.hostPlayerId).toBe('p1');
    expect(room.playerCanControl('p2')).toBe(false);
    expect(isHost('p2', 2)).toBe(false);

    room.markDisconnected('p1', 3);
    expect(room.hostPlayerId).toBe('p2');
    expect(room.playerCanControl('p2')).toBe(true);
    expect(isHost('p2', 3)).toBe(true);
  });

  it('the first host gets the seat back when it reconnects', () => {
    const room = new Room('HOST', 'display', 'host-token', 0);
    room.upsertPlayer('p1', 'Ada', 1);
    room.upsertPlayer('p2', 'Grace', 2);
    room.markDisconnected('p1', 3);
    expect(room.hostPlayerId).toBe('p2');
    room.upsertPlayer('p1', 'Ada', 4);
    expect(room.hostPlayerId).toBe('p1');
    expect(room.playerCanControl('p2')).toBe(false);
  });

  it('host succession uses join order not player id order', () => {
    const room = new Room('HOST', 'display', 'host-token', 0);
    room.upsertPlayer('p1', 'Ada', 1);
    room.upsertPlayer('p3', 'Linus', 2);
    room.upsertPlayer('p2', 'Grace', 3);

    room.markDisconnected('p1', 4);
    expect(room.hostPlayerId).toBe('p3');
    expect(room.playerCanControl('p3')).toBe(true);
  });

  it('reconnecting a player requires its original session token', () => {
    const room = new Room('HOST', 'display', 'host-token', 0);
    room.upsertPlayerWithSession('p1', 'private-session', 'Ada', 1);
    room.markDisconnected('p1', 2);

    expectEngineError(
      () => room.upsertPlayerWithSession('p1', 'attacker-session', 'Mallory', 3),
      'invalid_player_session'
    );
    const player = room.players.get('p1')!;
    expect(player.name).toBe('Ada');
    expect(player.connected).toBe(false);
  });
});
