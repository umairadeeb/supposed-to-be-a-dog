import { describe, expect, it } from 'vitest';
import {
  continueAfterShow,
  drawing,
  expectEngineError,
  fakeOptionIdFor,
  playGuessesThenVoteTruth,
  reachGuessing,
  reachVoting,
  roomWithPlayers,
  truthOptionId
} from './helpers';

describe('show', () => {
  it('spotlight is authoritative and continue waits for the score beat', () => {
    const room = roomWithPlayers();
    const voters = reachVoting(room, 100);
    const fake = fakeOptionIdFor(room, voters[1]);
    room.submitVote(voters[0], room.turnToken, fake, 400);
    room.submitVote(voters[1], room.turnToken, truthOptionId(room), 401);
    const show = room.snapshot(402).resultPresentation!;
    expect(show.spotlightOptionId).toBe(fake);
    expect(show.startedAtMs).toBe(401);
    expect(room.deadlineMs).toBe(14_401);
    const totals = room.finalScores();
    const stats = structuredClone(room.awardStats);
    expectEngineError(() => room.handleStartOrAdvance(show.continueAtMs - 1), 'results_locked');
    expect(room.phase).toBe('results');
    room.markDisconnected(voters[0], 450);
    room.upsertPlayer(voters[0], 'Reconnected', 460);
    expect(room.snapshot(460).resultPresentation).toEqual(show);
    expect(room.finalScores()).toEqual(totals);
    expect(room.awardStats).toEqual(stats);
    expect(room.snapshot(460).gameAwards).toEqual([]);
    room.handleStartOrAdvance(show.continueAtMs);
    expect(room.phase).toBe('guessing');
    expect(room.snapshot(show.continueAtMs).resultPresentation ?? null).toBeNull();
  });

  it('all correct shortens the show and awards ties without extra points', () => {
    const room = roomWithPlayers();
    room.settings.rounds = 1;
    reachGuessing(room, 100);
    let now = 300;
    for (let i = 0; i < 3; i++) {
      playGuessesThenVoteTruth(room, now);
      const show = room.round.presentation!;
      expect(show.spotlightOptionId).toBeNull();
      expect(room.deadlineMs! - show.startedAtMs).toBe(11_200);
      expect(show.spotlightAtMs).toBe(show.truthAtMs);
      now = show.continueAtMs;
      room.handleStartOrAdvance(now);
      now += 100;
    }
    const snapshot = room.snapshot(now);
    expect(room.phase).toBe('finalScores');
    expect(snapshot.gameAwards).toHaveLength(2);
    expect(snapshot.gameAwards![0].kind).toBe('truthDetective');
    expect(snapshot.gameAwards![1].kind).toBe('picturePerfect');
    expect(snapshot.gameAwards!.every((a) => a.value === 2 && a.winners.length === 3)).toBe(true);
    expect(snapshot.finalScores!.every((s) => s.score === 650)).toBe(true);
    room.handleStartOrAdvance(room.deadlineMs!);
    expect(room.awardStats.size).toBe(0);
    expect(room.snapshot(now).gameAwards).toEqual([]);
    expect([...room.players.values()].every((p) => p.score === 0)).toBe(true);
  });

  it('practice never earns awards', () => {
    const room = roomWithPlayers();
    room.markDisconnected('p2', 10);
    room.markDisconnected('p3', 10);
    room.handleStartPractice(100);
    room.submitDrawing('p1', room.turnToken, drawing(), 200);
    expect(room.phase).toBe('results');
    continueAfterShow(room);
    expect(room.awardStats.size).toBe(0);
    expect(room.snapshot(300).gameAwards).toEqual([]);
  });
});
