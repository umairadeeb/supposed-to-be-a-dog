import { describe, expect, it } from 'vitest';
import { MAX_PLAYERS } from '../../../shared/constants';
import { Room } from '../engine';
import { expectEngineError } from './helpers';

function fullLobby(): Room {
  const room = new Room('FULL', 'display', 'host-token', 0);
  for (let index = 0; index < MAX_PLAYERS; index += 1) {
    room.upsertPlayer(`p${index}`, `Player ${index}`, index);
  }
  return room;
}

describe('lobby seats', () => {
  it('full_fresh_lobby_reclaims_only_one_seat_at_the_grace_boundary', () => {
    const room = fullLobby();
    room.markDisconnected('p0', 100);
    room.markDisconnected('p1', 100);
    expectEngineError(() => room.upsertPlayer('new', 'New', 60_099), 'room_full');
    expect(room.players.has('p0')).toBe(true);

    room.upsertPlayer('new', 'New', 60_100);
    expect(room.players.size).toBe(MAX_PLAYERS);
    expect(room.players.has('p0')).toBe(false);
    expect(room.players.has('p1')).toBe(true);
    expect(room.players.get('new')!.spectator).toBe(false);
    expect(room.players.get('new')!.disconnectedAtMs).toBeNull();
  });

  it('lobby_reclaims_by_disconnect_time_then_join_time_then_id', () => {
    const room = fullLobby();
    room.markDisconnected('p0', 200);
    room.markDisconnected('p1', 100);
    room.markDisconnected('p2', 100);
    room.markDisconnected('p3', 100);
    room.players.get('p2')!.joinedAtMs = 0;
    room.players.get('p3')!.joinedAtMs = 0;
    ['p2', 'p3', 'p1', 'p0'].forEach((removedId, index) => {
      room.upsertPlayer(`new-${index}`, 'New', 60_200);
      expect(room.players.has(removedId)).toBe(false);
      expect(room.players.size).toBe(MAX_PLAYERS);
    });
  });

  it('duplicate_disconnect_keeps_grace_start_and_reconnect_resets_it', () => {
    const room = fullLobby();
    room.markDisconnected('p0', 100);
    room.markDisconnected('p0', 200);
    expect(room.players.get('p0')!.disconnectedAtMs).toBe(100);

    room.upsertPlayer('p0', 'Back', 60_100);
    expect(room.players.get('p0')!.disconnectedAtMs).toBeNull();
    expect(room.players.get('p0')!.name).toBe('Player 0');
    expectEngineError(() => room.upsertPlayer('new', 'New', 60_100), 'room_full');
    room.markDisconnected('p0', 60_101);
    expectEngineError(() => room.upsertPlayer('new', 'New', 120_100), 'room_full');
    room.upsertPlayer('new', 'New', 120_101);
    expect(room.players.has('p0')).toBe(false);
  });

  it('wrong_session_cannot_reconnect_or_reclaim_an_existing_identity', () => {
    const room = fullLobby();
    room.markDisconnected('p0', 100);
    expectEngineError(
      () => room.upsertPlayerWithSession('p0', 'wrong-token', 'New', 60_100),
      'invalid_player_session'
    );
    expect(room.players.get('p0')!.disconnectedAtMs).toBe(100);
    expect(room.players.get('p0')!.connected).toBe(false);
    expect(room.players.size).toBe(MAX_PLAYERS);
  });

  it('lobby_keeps_departed_players_when_capacity_is_available', () => {
    const room = fullLobby();
    room.players.delete('p7');
    room.markDisconnected('p0', 100);
    room.upsertPlayer('new', 'New', 60_100);
    expect(room.players.has('p0')).toBe(true);
    expect(room.players.size).toBe(MAX_PLAYERS);
  });

  it('active_game_keeps_departed_seats_past_lobby_grace_period', () => {
    const room = fullLobby();
    room.handleStartOrAdvance(100);
    room.markDisconnected('p0', 101);
    expectEngineError(() => room.upsertPlayer('new', 'New', 60_101), 'room_full');
    expect(room.players.has('p0')).toBe(true);
    expect(room.round.prompts.has('p0')).toBe(true);
  });

  it('missing_legacy_disconnect_timestamp_does_not_reclaim_a_seat', () => {
    const room = fullLobby();
    // Rust deserializes a missing disconnected_at_ms to None; TS has no serde, so model that as null.
    const player = { ...room.players.get('p0')!, connected: false, disconnectedAtMs: null };
    expect(player.disconnectedAtMs).toBeNull();
    room.players.set('p0', player);
    expectEngineError(() => room.upsertPlayer('new', 'New', 100_000), 'room_full');
  });
});
