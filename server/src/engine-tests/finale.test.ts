import { describe, expect, it } from 'vitest';
import { AVATARS } from '../../../shared/avatars';
import { MAX_PLAYERS } from '../../../shared/constants';
import { isPromptPackId, PROMPT_PACK_OPTIONS } from '../../../shared/protocol';
import { Room } from '../engine';
import { promptPackPrompts } from '../prompts';
import { wordsFor } from '../words';
import { expectEngineError, roomWithPlayers } from './helpers';

const faces = (room: Room) => room.snapshot(5).players.map((p) => p.avatar);

describe('player faces', () => {
  it('gives every seat a different face, even in a full room', () => {
    const room = new Room('ABCD', 'display', 'token', 0);
    for (let i = 0; i < MAX_PLAYERS; i += 1) room.upsertPlayerWithSession(`p${i}`, `s${i}`, `P${i}`, 1, 'selfiecat');
    expect(new Set(faces(room)).size).toBe(MAX_PLAYERS);
    expect(faces(room).filter((face) => face === 'selfiecat')).toHaveLength(1);
  });

  it('gives a free face to a player whose saved face was removed', () => {
    const room = new Room('ABCD', 'display', 'token', 0);
    room.upsertPlayerWithSession('p1', 's1', 'P1', 1, 'potato');
    expect(AVATARS.map((avatar) => avatar.id)).toContain(faces(room)[0]);
  });

  it('refuses a taken or unknown face and keeps the choice on reconnect', () => {
    const room = roomWithPlayers();
    // Faces are dealt at random, so pick one nobody was given.
    const free = AVATARS.find((a) => !faces(room).includes(a.id))!.id;
    room.setAvatar('p1', free, 2);
    expectEngineError(() => room.setAvatar('p2', free, 3), 'avatar_taken');
    expectEngineError(() => room.setAvatar('p2', '../etc', 3), 'invalid_avatar');
    expectEngineError(() => room.setAvatar('nobody', AVATARS[1].id, 3), 'not_joined');
    room.markDisconnected('p1', 4);
    room.upsertPlayer('p1', 'Ada', 5);
    expect(room.snapshot(5).players.find((p) => p.id === 'p1')?.avatar).toBe(free);
  });
});

describe('throwing things', () => {
  const finished = () => {
    const room = roomWithPlayers();
    room.phase = 'finalScores';
    return room;
  };

  it('only works on the final results screen', () => {
    expect(roomWithPlayers().submitThrow('p1', 'egg', 10)).toBeNull();
    expect(finished().submitThrow('p1', 'egg', 10)).toMatchObject({ item: 'egg', name: 'Ada' });
  });

  it('cools down each button separately for two seconds', () => {
    const room = finished();
    expect(room.submitThrow('p1', 'egg', 1000)).not.toBeNull();
    expect(room.submitThrow('p1', 'egg', 2999)).toBeNull();
    expect(room.submitThrow('p1', 'tomato', 2999)).not.toBeNull();
    expect(room.submitThrow('p2', 'egg', 2999)).not.toBeNull();
    expect(room.submitThrow('p1', 'egg', 3000)).not.toBeNull();
  });

  it('rejects unknown items and strangers', () => {
    expectEngineError(() => finished().submitThrow('p1', 'brick', 10), 'invalid_throw');
    expectEngineError(() => finished().submitThrow('nobody', 'egg', 10), 'not_joined');
  });
});

describe('word packs for children', () => {
  it('offers each level as a Fake It prompt pack', () => {
    for (const level of ['easy', 'medium', 'hard', 'mixed']) {
      expect(promptPackPrompts(`words-${level}`)).toEqual(wordsFor(level));
    }
    for (const { id } of PROMPT_PACK_OPTIONS) {
      expect(isPromptPackId(id)).toBe(true);
      expect(promptPackPrompts(id)?.length).toBeGreaterThanOrEqual(MAX_PLAYERS);
    }
    expect(promptPackPrompts('words-toString')).toBeUndefined();
    expect(promptPackPrompts('toString')).toBeUndefined();
  });
});
