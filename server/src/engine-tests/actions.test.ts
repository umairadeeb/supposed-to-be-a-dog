import { describe, expect, it } from 'vitest';
import { DEADLINE_EXTENSION_SECONDS } from '../../../shared/constants';
import { Room } from '../engine';
import {
  drawing,
  expectEngineError,
  fakeOptionIdFor,
  nonArtistIds,
  reachGuessing,
  reachVoting,
  roomWithPlayers,
  submitAllDrawings,
  truthOptionId
} from './helpers';

const LATE_MESSAGE = 'Time is up for this turn. Wait for the next action.';

function cloneRoom(room: Room): Room {
  return structuredClone(room);
}

describe('actions', () => {
  it('rejects stale guess in drawing phase', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    expectEngineError(() => room.submitGuess('p1', room.turnToken, 'too soon', 101), 'invalid_phase');
  });

  it('rejects stale same phase turn token', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const staleToken = Math.max(0, room.turnToken - 1);
    expectEngineError(() => room.submitDrawing('p1', staleToken, drawing(), 200), 'stale_turn');
  });

  it('drawing submission obeys deadline boundary', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const turnToken = room.turnToken;
    const deadline = room.deadlineMs!;
    expect(deadline).not.toBeNull();

    room.submitDrawing('p1', turnToken, drawing(), deadline - 1);
    const before = cloneRoom(room);

    for (const nowMs of [deadline, deadline + 1]) {
      const error = expectEngineError(() => room.submitDrawing('p2', turnToken, drawing(), nowMs), 'deadline_expired');
      expect(error.message).toBe(LATE_MESSAGE);
      expect(room).toEqual(before);
    }
  });

  it('guess submission obeys deadline boundary', () => {
    const room = roomWithPlayers();
    reachGuessing(room, 100);
    const voters = nonArtistIds(room);
    const turnToken = room.turnToken;
    const deadline = room.deadlineMs!;
    expect(deadline).not.toBeNull();

    room.submitGuess(voters[0], turnToken, 'before the buzzer', deadline - 1);
    const before = cloneRoom(room);

    for (const nowMs of [deadline, deadline + 1]) {
      const error = expectEngineError(
        () => room.submitGuess(voters[1], turnToken, 'after the buzzer', nowMs),
        'deadline_expired'
      );
      expect(error.message).toBe(LATE_MESSAGE);
      expect(room).toEqual(before);
    }
  });

  it('artist cannot guess during guessing phase', () => {
    const room = roomWithPlayers();
    reachGuessing(room, 100);
    const artist = room.round.currentArtistId!;
    expectEngineError(() => room.submitGuess(artist, room.turnToken, 'nope', 300), 'artist_action');
  });

  it('artist cannot vote on own drawing', () => {
    const room = roomWithPlayers();
    reachVoting(room, 100);
    const artist = room.round.currentArtistId!;
    expectEngineError(() => room.submitVote(artist, room.turnToken, truthOptionId(room), 401), 'artist_action');
  });

  it('vote rejects unknown option id', () => {
    const room = roomWithPlayers();
    const voters = reachVoting(room, 100);
    expectEngineError(() => room.submitVote(voters[0], room.turnToken, 'missing-option', 402), 'invalid_vote');
  });

  it('vote rejects own fake answer', () => {
    const room = roomWithPlayers();
    const voters = reachVoting(room, 100);
    expectEngineError(
      () => room.submitVote(voters[0], room.turnToken, fakeOptionIdFor(room, voters[0]), 403),
      'own_guess'
    );
  });

  it('vote submission obeys deadline boundary without late scoring', () => {
    const room = roomWithPlayers();
    const voters = reachVoting(room, 100);
    const turnToken = room.turnToken;
    const deadline = room.deadlineMs!;
    expect(deadline).not.toBeNull();
    const truth = truthOptionId(room);

    room.submitVote(voters[0], turnToken, truth, deadline - 1);
    const before = cloneRoom(room);

    for (const nowMs of [deadline, deadline + 1]) {
      const error = expectEngineError(() => room.submitVote(voters[1], turnToken, truth, nowMs), 'deadline_expired');
      expect(error.message).toBe(LATE_MESSAGE);
      expect(room).toEqual(before);
    }
  });

  it('vote rejected outside voting phase', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    expectEngineError(() => room.submitVote('p1', room.turnToken, 'option-0', 101), 'invalid_phase');
  });

  it('start or advance rejected during drawing', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    expectEngineError(() => room.handleStartOrAdvance(102), 'invalid_phase');
  });

  it('deadline can be extended once per timed turn', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const originalDeadline = room.deadlineMs!;
    const turnToken = room.turnToken;
    expect(room.snapshot(101).deadlineExtensionAvailable).toBe(true);

    room.extendDeadline(turnToken, 200);

    expect(room.deadlineMs).toBe(originalDeadline + 30_000);
    expect(room.snapshot(201).deadlineExtensionAvailable).toBe(false);
    expectEngineError(() => room.extendDeadline(turnToken, 202), 'deadline_extension_used');
  });

  it('stale deadline extension cannot extend or consume the next turn', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const drawingTurnToken = room.turnToken;

    submitAllDrawings(room, 200);
    expect(room.phase).toBe('guessing');
    const guessingTurnToken = room.turnToken;
    const before = cloneRoom(room);

    expectEngineError(() => room.extendDeadline(drawingTurnToken, 201), 'stale_turn');
    expect(room).toEqual(before);
    room.extendDeadline(guessingTurnToken, 202);
    expect(room.deadlineMs).toBe(before.deadlineMs! + DEADLINE_EXTENSION_SECONDS * 1000);
  });

  it('deadline extension resets for each guessing and voting turn', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const drawingTurnToken = room.turnToken;
    room.extendDeadline(drawingTurnToken, 150);
    submitAllDrawings(room, 200);
    expect(room.phase).toBe('guessing');
    expect(room.snapshot(201).deadlineExtensionAvailable).toBe(true);

    const guessingTurnToken = room.turnToken;
    room.extendDeadline(guessingTurnToken, 202);
    const voters = nonArtistIds(room);
    const token = room.turnToken;
    room.submitGuess(voters[0], token, 'fake one', 203);
    room.submitGuess(voters[1], token, 'fake two', 204);

    expect(room.phase).toBe('voting');
    expect(room.snapshot(205).deadlineExtensionAvailable).toBe(true);
  });

  it('expired or untimed phase cannot be extended', () => {
    const room = roomWithPlayers();
    expectEngineError(() => room.extendDeadline(room.turnToken, 50), 'invalid_phase');
    room.handleStartOrAdvance(100);
    const turnToken = room.turnToken;
    const deadline = room.deadlineMs!;

    expectEngineError(() => room.extendDeadline(turnToken, deadline), 'deadline_expired');
  });

  it('drawing rejected during voting', () => {
    const room = roomWithPlayers();
    reachVoting(room, 200);
    expectEngineError(() => room.submitDrawing('p1', room.turnToken, drawing(), 300), 'invalid_phase');
  });

  it('set name requires joined player', () => {
    const room = roomWithPlayers();
    expectEngineError(() => room.setName('ghost', 'Nope', 103), 'not_joined');
  });

  it('empty guess is rejected', () => {
    const room = roomWithPlayers();
    reachGuessing(room, 100);
    const voters = nonArtistIds(room);
    expectEngineError(() => room.submitGuess(voters[0], room.turnToken, '   ', 300), 'empty_guess');
  });

  it('stale guess token fails after phase advances', () => {
    const room = roomWithPlayers();
    reachGuessing(room, 100);
    const voters = nonArtistIds(room);
    const stale = room.turnToken;
    room.markDisconnected(voters[1], 310);
    room.submitGuess(voters[0], stale, 'only one', 320);
    expect(room.phase).not.toBe('guessing');
    expectEngineError(() => room.submitGuess(voters[0], stale, 'late', 330), 'invalid_phase');
  });

  it('voting snapshot redacts correctness and authors', () => {
    const room = roomWithPlayers();
    reachVoting(room, 100);
    const snap = room.snapshot(500);
    expect(snap.votingOptions.length).toBeGreaterThan(0);
    for (const option of snap.votingOptions) {
      expect(option.isCorrect).toBe(false);
      expect(option.authorPlayerId ?? null).toBeNull();
      expect(option.authorName ?? null).toBeNull();
    }
    expect(room.round.votingOptions.some((o) => o.isCorrect)).toBe(true);
  });
});
