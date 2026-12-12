import { beforeAll, describe, expect, it } from 'vitest';
import { Room } from '../engine';
import { registerBuiltinModes } from '../modes/index';
import { drawing, nonArtistIds, truthOptionId } from './helpers';

beforeAll(registerBuiltinModes);

function pair(): Room {
  const room = new Room('ABCD', 'display', 'tok', 0);
  room.upsertPlayer('p1', 'Ada', 1);
  room.upsertPlayer('p2', 'Grace', 1);
  return room;
}

describe('two players is enough', () => {
  it('Fake It plays a full round to the end', () => {
    const room = pair();
    room.updateSettings({ ...room.settings, rounds: 1 } as never, 5);
    room.handleStartOrAdvance(10);
    const token = room.turnToken;
    room.submitDrawing('p1', token, drawing(), 20);
    room.submitDrawing('p2', token, drawing(), 21);
    expect(room.phase).toBe('guessing');
    const [guesser] = nonArtistIds(room);
    room.submitGuess(guesser, room.turnToken, 'my fake', 30);
    // The only voter can pick the truth or nobody else's fake, so the round still resolves.
    expect(room.phase).toBe('voting');
    room.submitVote(guesser, room.turnToken, truthOptionId(room), 40);
    expect(room.phase).toBe('results');
  });

  it('Draw Chain plays 2 steps and the vote picks the other chain', () => {
    const room = pair();
    room.setMode('chain', 2);
    room.updateModeSettings('chain', { revealSeconds: 0 }, 3);
    room.handleStartOrAdvance(10);
    for (const id of ['p1', 'p2']) room.modeAction(id, 'submitText', { text: `w ${id}` }, 20);
    for (const id of ['p1', 'p2']) room.modeAction(id, 'submitDrawing', { drawing: drawing() }, 30);
    expect((room.modeView('p1', 'player') as any).stage).toBe('reveal');
    room.modeAction('p1', 'revealSkip', {}, 40);
    room.modeAction('p1', 'vote', { chain: 1 }, 50);
    room.modeAction('p2', 'vote', { chain: 0 }, 50);
    expect(room.phase).toBe('finalScores');
  });

  it('Live Draw starts with two players', () => {
    const room = pair();
    room.setMode('skribbl', 2);
    room.handleStartOrAdvance(10);
    expect(room.phase).toBe('inGame');
  });
});
