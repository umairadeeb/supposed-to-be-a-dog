import { expect } from 'vitest';
import { CANVAS_HEIGHT, CANVAS_WIDTH, DEFAULT_PROMPT_PACK_ID } from '../../../shared/constants';
import type { DrawingDoc, RoomSettings, Stroke, Point } from '../../../shared/protocol';
import { EngineError, Room } from '../engine';
import { sortedValues } from '../engine-util';

export function drawing(): DrawingDoc {
  return {
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
    strokes: [{ color: '#111111', size: 6, points: [{ x: 1, y: 1 }, { x: 30, y: 35 }] }]
  };
}

export function emptyDrawing(): DrawingDoc {
  return { width: CANVAS_WIDTH, height: CANVAS_HEIGHT, strokes: [] };
}

export function strokeWithPoints(points: Point[], color: string, size: number): Stroke {
  return { color, size, points };
}

export function drawingWithStrokes(strokes: Stroke[]): DrawingDoc {
  return { width: CANVAS_WIDTH, height: CANVAS_HEIGHT, strokes };
}

export function roomWithPlayers(): Room {
  const room = new Room('ABCD', 'display', 'host-token', 0);
  room.upsertPlayer('p1', 'Ada', 1);
  room.upsertPlayer('p2', 'Grace', 1);
  room.upsertPlayer('p3', 'Linus', 1);
  return room;
}

export function customSettings(): RoomSettings {
  return {
    rounds: 2,
    drawSeconds: 60,
    guessSeconds: 20,
    voteSeconds: 15,
    resultsSeconds: 10,
    promptPackId: DEFAULT_PROMPT_PACK_ID as RoomSettings['promptPackId']
  };
}

/** Asserts that `fn` throws an EngineError with the given code; returns it. */
export function expectEngineError(fn: () => unknown, code: string): EngineError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(EngineError);
    expect((error as EngineError).code).toBe(code);
    return error as EngineError;
  }
  throw new Error(`expected EngineError with code ${code}, but nothing was thrown`);
}

export function submitAllDrawings(room: Room, nowMs: number): void {
  const token = room.turnToken;
  for (const player of sortedValues(room.players)) {
    if (!player.spectator) {
      room.submitDrawing(player.id, token, drawing(), nowMs);
    }
  }
}

export function nonArtistIds(room: Room): string[] {
  const artist = room.round.currentArtistId;
  return sortedValues(room.players)
    .filter((p) => !p.spectator && artist !== p.id)
    .map((p) => p.id);
}

export function truthOptionId(room: Room): string {
  const option = room.round.votingOptions.find((o) => o.isCorrect);
  if (!option) {
    throw new Error('truth option');
  }
  return option.id;
}

export function fakeOptionIdFor(room: Room, authorId: string): string {
  const option = room.round.votingOptions.find((o) => o.authorPlayerId === authorId);
  if (!option) {
    throw new Error('fake option for author');
  }
  return option.id;
}

export function reachGuessing(room: Room, nowMs: number): void {
  room.handleStartOrAdvance(nowMs);
  submitAllDrawings(room, nowMs + 100);
  expect(room.phase).toBe('guessing');
}

export function reachVoting(room: Room, nowMs: number): string[] {
  reachGuessing(room, nowMs);
  const voters = nonArtistIds(room);
  const token = room.turnToken;
  room.submitGuess(voters[0], token, 'fake alpha', nowMs + 200);
  room.submitGuess(voters[1], token, 'fake beta', nowMs + 201);
  expect(room.phase).toBe('voting');
  return voters;
}

/** Submit unique fakes from every non-artist, then all vote for the truth option. */
export function playGuessesThenVoteTruth(room: Room, nowMs: number): void {
  const voters = nonArtistIds(room);
  const guessToken = room.turnToken;
  voters.forEach((voter, index) => {
    room.submitGuess(voter, guessToken, `fake-${index}`, nowMs);
  });
  const voteToken = room.turnToken;
  const truth = truthOptionId(room);
  for (const voter of voters) {
    room.submitVote(voter, voteToken, truth, nowMs + 100);
  }
  expect(room.phase).toBe('results');
}

export function deltasMap(room: Room): Map<string, number> {
  const result = room.round.result;
  if (!result) {
    throw new Error('no round result');
  }
  return new Map(result.scoreDeltas.map((d) => [d.playerId, d.delta]));
}

export function continueAfterShow(room: Room): void {
  expect(room.phase).toBe('results');
  const presentation = room.round.presentation;
  if (!presentation) {
    throw new Error('no presentation');
  }
  room.handleStartOrAdvance(presentation.continueAtMs);
}
