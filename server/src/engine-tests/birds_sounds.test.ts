import { beforeAll, describe, expect, it } from 'vitest';
import { BIRD_RIDE_MS, CAT_ATTACK_MS, CAT_COOLDOWN_MS, MAX_BIRDS, MAX_CAT_ATTACKS, THROW_COOLDOWN_MS } from '../../../shared/protocol';
import { registerBuiltinModes } from '../modes';
import { emptyDrawing, expectEngineError, roomWithPlayers } from './helpers';

beforeAll(() => registerBuiltinModes());

describe('bird rides', () => {
  const finished = (players: number) => {
    const room = roomWithPlayers();
    for (let i = 4; i <= players; i += 1) room.upsertPlayer(`p${i}`, `P${i}`, 1);
    room.phase = 'finalScores';
    return room;
  };

  it('keeps one bird per player until it has landed and cooled down', () => {
    const room = finished(3);
    expect(room.submitThrow('p1', 'bird', 1000)).not.toBeNull();
    expect(room.submitThrow('p1', 'bird', 1000 + BIRD_RIDE_MS)).toBeNull();
    expect(room.submitThrow('p1', 'bird', 1000 + BIRD_RIDE_MS + THROW_COOLDOWN_MS)).not.toBeNull();
  });

  it('allows five birds in the sky at once', () => {
    const room = finished(MAX_BIRDS + 1);
    for (let i = 1; i <= MAX_BIRDS; i += 1) expect(room.submitThrow(`p${i}`, 'bird', 1000)).not.toBeNull();
    expect(room.submitThrow(`p${MAX_BIRDS + 1}`, 'bird', 1001)).toBeNull();
    expect(room.submitThrow(`p${MAX_BIRDS + 1}`, 'bird', 1000 + BIRD_RIDE_MS)).not.toBeNull();
  });
});

describe('cat attacks', () => {
  const finished = (players: number) => {
    const room = roomWithPlayers();
    for (let i = 4; i <= players; i += 1) room.upsertPlayer(`p${i}`, `P${i}`, 1);
    room.phase = 'finalScores';
    return room;
  };

  it('cools down per player', () => {
    const room = finished(3);
    expect(room.submitThrow('p1', 'cat', 1000)).not.toBeNull();
    expect(room.submitThrow('p1', 'cat', 1000 + CAT_COOLDOWN_MS - 1)).toBeNull();
    expect(room.submitThrow('p1', 'cat', 1000 + CAT_COOLDOWN_MS)).not.toBeNull();
  });

  it('allows two attacks at once, so about twelve cats', () => {
    const room = finished(MAX_CAT_ATTACKS + 1);
    for (let i = 1; i <= MAX_CAT_ATTACKS; i += 1) expect(room.submitThrow(`p${i}`, 'cat', 1000)).not.toBeNull();
    expect(room.submitThrow(`p${MAX_CAT_ATTACKS + 1}`, 'cat', 1001)).toBeNull();
    expect(room.submitThrow(`p${MAX_CAT_ATTACKS + 1}`, 'cat', 1000 + CAT_ATTACK_MS)).not.toBeNull();
  });
});

describe('sound buttons', () => {
  const drawing = () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(10);
    return room;
  };

  it('are for players who have nothing to draw', () => {
    const room = drawing();
    expect(room.canPlaySounds('p1')).toBe(false);
    expect(room.playSound('p1', 'boing', 20)).toBeNull();
    const done = { ...emptyDrawing(), strokes: [{ color: '#111111', size: 6, points: [{ x: 1, y: 1 }, { x: 9, y: 9 }] }] };
    room.submitDrawing('p1', room.turnToken, done, 30);
    expect(room.playSound('p1', 'boing', 40)).toMatchObject({ sound: 'boing', name: 'Ada' });
  });

  it('play one at a time, with a one second gap', () => {
    const room = drawing();
    room.phase = 'results';
    expect(room.playSound('p1', 'boing', 1000)).not.toBeNull();
    expect(room.playSound('p2', 'duck', 3499)).toBeNull();
    expect(room.playSound('p2', 'duck', 3500)).not.toBeNull();
    room.phase = 'guessing';
    expect(room.playSound('p3', 'meow', 3501)).not.toBeNull();
  });

  it('can be switched off in the lobby, and reject unknown names', () => {
    const room = roomWithPlayers();
    expect(room.canPlaySounds('p1')).toBe(false);
    room.setSoundButtons(false, 2);
    room.handleStartOrAdvance(10);
    room.phase = 'results';
    expect(room.playSound('p1', 'boing', 20)).toBeNull();
    expectEngineError(() => room.playSound('p1', '../x', 21), 'invalid_sound');
    expectEngineError(() => room.setSoundButtons(true, 22), 'invalid_phase');
  });

  it('are off for a Live Draw artist only', () => {
    const room = roomWithPlayers();
    room.setMode('skribbl', 2);
    room.handleStartOrAdvance(10);
    const artist = (room.modeView('p1', 'player') as { artistId: string }).artistId;
    expect(room.canPlaySounds(artist)).toBe(false);
    expect(['p1', 'p2', 'p3'].filter((id) => room.canPlaySounds(id))).toHaveLength(2);
  });
});
