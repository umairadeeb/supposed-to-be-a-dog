import { describe, expect, it } from 'vitest';
import { MAX_NAME_LEN } from '../../../shared/constants';
import { Room } from '../engine';
import { roomWithPlayers } from './helpers';

function emptyRoom(): Room {
  return new Room('NAME', 'display', 'host-token', 0);
}

describe('names', () => {
  it('case_insensitive_join_collisions_suffix_only_the_new_player', () => {
    const room = emptyRoom();
    room.upsertPlayer('p1', 'Ada', 1);
    room.upsertPlayer('p2', 'ada', 2);
    room.upsertPlayer('p3', 'ADA', 3);

    expect(room.players.get('p1')!.name).toBe('Ada');
    expect(room.players.get('p2')!.name).toBe('ada 2');
    expect(room.players.get('p3')!.name).toBe('ADA 3');
  });

  it('reconnect_preserves_canonical_name_and_disconnected_name_stays_reserved', () => {
    const room = emptyRoom();
    room.upsertPlayerWithSession('p1', 'p1-session', 'Ada', 1);
    room.markDisconnected('p1', 2);

    room.upsertPlayer('p2', 'aDa', 3);
    expect(room.players.get('p2')!.name).toBe('aDa 2');

    room.upsertPlayerWithSession('p1', 'p1-session', 'Mallory', 4);
    expect(room.players.get('p1')!.name).toBe('Ada');
    expect(room.players.get('p1')!.connected).toBe(true);
  });

  it('explicit_rename_excludes_self_and_never_renumbers_existing_players', () => {
    const room = emptyRoom();
    room.upsertPlayer('p1', 'Ada', 1);
    room.upsertPlayer('p2', 'Grace', 2);

    room.setName('p2', 'ADA', 3);
    expect(room.players.get('p1')!.name).toBe('Ada');
    expect(room.players.get('p2')!.name).toBe('ADA 2');

    room.setName('p2', 'ada', 4);
    expect(room.players.get('p1')!.name).toBe('Ada');
    expect(room.players.get('p2')!.name).toBe('ada 2');
  });

  it('spectators_also_reserve_case_insensitive_names', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    room.upsertPlayer('p4', 'ada', 101);
    room.upsertPlayer('p5', 'ADA', 102);

    expect(room.players.get('p4')!.spectator).toBe(true);
    expect(room.players.get('p5')!.spectator).toBe(true);
    expect(room.players.get('p4')!.name).toBe('ada 2');
    expect(room.players.get('p5')!.name).toBe('ADA 3');
  });

  it('suffix_truncates_a_max_length_name_without_exceeding_the_limit', () => {
    const room = emptyRoom();
    const uppercase = 'A'.repeat(MAX_NAME_LEN);
    const lowercase = 'a'.repeat(MAX_NAME_LEN);
    room.upsertPlayer('p1', uppercase, 1);
    room.upsertPlayer('p2', uppercase, 2);
    room.upsertPlayer('p3', lowercase, 3);

    const second = room.players.get('p2')!.name;
    const third = room.players.get('p3')!.name;
    expect(second).toBe(`${'A'.repeat(MAX_NAME_LEN - 2)} 2`);
    expect(third).toBe(`${'a'.repeat(MAX_NAME_LEN - 2)} 3`);
    expect([...second].length).toBe(MAX_NAME_LEN);
    expect([...third].length).toBe(MAX_NAME_LEN);
  });
});
