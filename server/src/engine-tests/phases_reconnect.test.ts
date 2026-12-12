import { describe, expect, it } from 'vitest';
import { MAX_PLAYERS, ROOM_TTL_MS } from '../../../shared/constants';
import { Room } from '../engine';
import {
  continueAfterShow,
  customSettings,
  drawing,
  expectEngineError,
  nonArtistIds,
  playGuessesThenVoteTruth,
  reachGuessing,
  reachVoting,
  roomWithPlayers,
  submitAllDrawings,
  truthOptionId
} from './helpers';

const values = (m: Map<string, string>): Set<string> => new Set(m.values());
const isDisjoint = (a: Set<string>, b: Set<string>): boolean => [...a].every((x) => !b.has(x));
// Rust Room derives Clone; a shallow copy suffices for read-only expiry checks.
const cloneRoom = (room: Room): Room => Object.assign(Object.create(Room.prototype), room) as Room;

describe('phases_reconnect', () => {
  it('starts_drawing_with_unique_prompts', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    expect(room.phase).toBe('drawing');
    expect(room.round.prompts.size).toBe(3);
    expect(room.round.order.length).toBe(3);
    expect(room.deadlineMs).toBe(100 + 75_000);
  });

  it('blocks_duplicate_draw_guess_and_vote_submissions', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const drawingToken = room.turnToken;
    room.submitDrawing('p1', drawingToken, drawing(), 200);
    expectEngineError(() => room.submitDrawing('p1', drawingToken, drawing(), 201), 'duplicate_submission');

    room.submitDrawing('p2', drawingToken, drawing(), 202);
    room.submitDrawing('p3', drawingToken, drawing(), 203);
    expect(room.phase).toBe('guessing');

    const guessToken = room.turnToken;
    const voters = nonArtistIds(room);
    room.submitGuess(voters[0], guessToken, 'first fake', 300);
    expectEngineError(() => room.submitGuess(voters[0], guessToken, 'second fake', 301), 'duplicate_submission');

    room.submitGuess(voters[1], guessToken, 'other fake', 302);
    expect(room.phase).toBe('voting');

    const voteToken = room.turnToken;
    const truth = truthOptionId(room);
    room.submitVote(voters[0], voteToken, truth, 400);
    expectEngineError(() => room.submitVote(voters[0], voteToken, truth, 401), 'duplicate_submission');
  });

  it('drawing_disconnect_advances_when_connected_players_are_done', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const token = room.turnToken;
    room.submitDrawing('p1', token, drawing(), 200);
    room.submitDrawing('p2', token, drawing(), 201);
    room.markDisconnected('p3', 202);
    const event = room.advanceIfReady(202);
    expect(event).toBe('phaseChanged');
    expect(room.phase).toBe('guessing');
    expect(room.round.drawings.size).toBe(2);
  });

  it('guessing_counts_only_connected_non_artists', () => {
    const room = roomWithPlayers();
    reachGuessing(room, 100);
    const voters = nonArtistIds(room);
    room.markDisconnected(voters[1], 250);
    const event = room.submitGuess(voters[0], room.turnToken, 'only connected fake', 300);
    expect(event).toBe('phaseChanged');
    expect(room.phase).toBe('voting');
    expect(room.round.guesses.size).toBe(1);
  });

  it('voting_counts_only_connected_non_artists', () => {
    const room = roomWithPlayers();
    const voters = reachVoting(room, 100);
    room.markDisconnected(voters[1], 350);
    const event = room.submitVote(voters[0], room.turnToken, truthOptionId(room), 400);
    expect(event).toBe('phaseChanged');
    expect(room.phase).toBe('results');
    expect(room.round.votes.size).toBe(1);
  });

  it('disconnected_players_cannot_submit_current_turn_actions', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    room.markDisconnected('p3', 150);
    expectEngineError(() => room.submitDrawing('p3', room.turnToken, drawing(), 151), 'not_connected');

    room.upsertPlayer('p3', 'Linus', 160);
    submitAllDrawings(room, 200);
    const voters = nonArtistIds(room);
    room.markDisconnected(voters[0], 250);
    expectEngineError(() => room.submitGuess(voters[0], room.turnToken, 'late fake', 251), 'not_connected');

    room.submitGuess(voters[1], room.turnToken, 'connected fake', 252);
    expect(room.phase).toBe('voting');
    expectEngineError(() => room.submitVote(voters[0], room.turnToken, truthOptionId(room), 253), 'not_connected');
  });

  it('results_deadline_auto_advances_to_next_artist', () => {
    const room = roomWithPlayers();
    room.updateSettings(customSettings(), 50);
    room.handleStartOrAdvance(100);
    submitAllDrawings(room, 200);
    const artist = room.round.currentArtistId!;
    playGuessesThenVoteTruth(room, 300);
    const deadline = room.deadlineMs!;
    expect(deadline).not.toBeNull();
    const event = room.advanceIfExpired(deadline);
    expect(event).toBe('phaseChanged');
    expect(room.phase).toBe('guessing');
    expect(room.round.currentArtistId).not.toBe(artist);
  });

  it('results_continue_reveals_all_submitted_drawings_before_next_round', () => {
    const room = roomWithPlayers();
    room.updateSettings(customSettings(), 50);
    room.handleStartOrAdvance(100);
    submitAllDrawings(room, 200);

    const revealedArtists = new Set<string>();
    for (let i = 0; i < 3; i++) {
      expect(room.phase).toBe('guessing');
      revealedArtists.add(room.round.currentArtistId!);
      playGuessesThenVoteTruth(room, 300);
      continueAfterShow(room);
    }

    expect(revealedArtists.size).toBe(3);
    expect(room.phase).toBe('drawing');
    expect(room.currentRound).toBe(2);
  });

  it('reconnect_keeps_player_slot', () => {
    const room = roomWithPlayers();
    room.markDisconnected('p1', 10);
    expect(room.players.get('p1')!.connected).toBe(false);
    room.upsertPlayer('p1', 'Ada Again', 20);
    const player = room.players.get('p1')!;
    expect(player.connected).toBe(true);
    expect(player.name).toBe('Ada');
    expect(room.players.size).toBe(3);
  });

  it('reconnect_during_drawing_then_submit_advances', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const token = room.turnToken;
    room.submitDrawing('p1', token, drawing(), 200);
    room.markDisconnected('p2', 201);
    room.upsertPlayer('p2', 'Grace', 202);
    expect(room.players.get('p2')!.spectator).toBe(false);
    room.submitDrawing('p2', token, drawing(), 203);
    room.submitDrawing('p3', token, drawing(), 204);
    expect(room.phase).toBe('guessing');
    expect(room.round.drawings.size).toBe(3);
  });

  it('round_transition_keeps_a_disconnected_players_slot_and_score', () => {
    const room = roomWithPlayers();
    room.settings.rounds = 2;
    room.handleStartOrAdvance(100);
    submitAllDrawings(room, 200);

    for (let reveal = 0; reveal < 3; reveal++) {
      playGuessesThenVoteTruth(room, 300 + reveal * 100);
      if (reveal === 2) {
        room.markDisconnected('p3', 550);
      }
      continueAfterShow(room);
    }

    expect(room.phase).toBe('drawing');
    expect(room.currentRound).toBe(2);
    const retained = room.players.get('p3')!;
    expect(retained).toBeDefined();
    expect(retained.connected).toBe(false);
    expect(retained.spectator).toBe(true);
    expect(retained.score).toBeGreaterThan(0);
    const retainedScore = retained.score;
    expect(room.round.prompts.has('p3')).toBe(false);
    expect(room.round.order.includes('p3')).toBe(false);

    room.upsertPlayer('p3', 'Linus Back', 900);
    expect(room.players.get('p3')!.score).toBe(retainedScore);
    expect(room.players.get('p3')!.spectator).toBe(true);
    expectEngineError(() => room.submitDrawing('p3', room.turnToken, drawing(), 901), 'spectator');

    const roundToken = room.turnToken;
    room.submitDrawing('p1', roundToken, drawing(), 902);
    room.submitDrawing('p2', roundToken, drawing(), 903);
    expect(room.phase).toBe('guessing');
    expectEngineError(() => room.submitGuess('p3', room.turnToken, 'late fake', 904), 'spectator');

    playGuessesThenVoteTruth(room, 905);
    expect(room.round.result!.perfectTruth).toBe(true);
    expect(room.finalScores().find((s) => s.playerId === 'p3')?.score).toBe(retainedScore);
  });

  it('party_start_rejects_one_connected_player', () => {
    const room = roomWithPlayers();
    room.markDisconnected('p2', 10);
    room.markDisconnected('p3', 11);
    expectEngineError(() => room.handleStartOrAdvance(100), 'not_enough_players');
    expect(room.phase).toBe('lobby');
  });

  it('party_start_rejects_one_connected_player', () => {
    const room = roomWithPlayers();
    room.markDisconnected('p2', 10);
    room.markDisconnected('p3', 11);
    expectEngineError(() => room.handleStartOrAdvance(100), 'not_enough_players');
    expect(room.phase).toBe('lobby');
  });

  it('practice_accepts_exactly_one_player_and_scores_nothing', () => {
    const room = roomWithPlayers();
    room.markDisconnected('p2', 10);
    room.markDisconnected('p3', 11);
    room.handleStartPractice(100);
    expect(room.gameMode).toBe('practice');
    expect(room.snapshot(100).totalRounds).toBe(1);
    const event = room.submitDrawing('p1', room.turnToken, drawing(), 200);
    expect(event).toBe('phaseChanged');
    expect(room.phase).toBe('results');
    expect(room.round.guesses.size).toBe(0);
    expect(room.round.votes.size).toBe(0);
    const result = room.round.result!;
    expect(result.artistId).toBe('p1');
    expect(result.breakdown.length).toBe(1);
    expect(result.correctVoterNames.length).toBe(0);
    expect((result.scoreEvents ?? []).length).toBe(0);
    expect(result.scoreDeltas.every((d) => d.delta === 0)).toBe(true);

    continueAfterShow(room);
    expect(room.phase).toBe('finalScores');
    const replayUnlockMs = room.deadlineMs!;
    expect(replayUnlockMs).not.toBeNull();
    expectEngineError(() => room.handleStartPractice(replayUnlockMs - 1), 'final_scores_locked');
    expect(room.phase).toBe('finalScores');
    room.handleStartPractice(replayUnlockMs);
    expect(room.phase).toBe('drawing');
    expect(room.currentRound).toBe(1);
    expect(room.gameMode).toBe('practice');
  });

  it('practice_rejects_more_than_one_connected_phone', () => {
    const room = roomWithPlayers();
    room.markDisconnected('p3', 10);
    expectEngineError(() => room.handleStartPractice(100), 'practice_requires_one_player');
    expect(room.phase).toBe('lobby');
  });

  it('blank_practice_retry_can_be_abandoned_for_a_fresh_party_game', () => {
    const room = roomWithPlayers();
    room.markDisconnected('p2', 10);
    room.markDisconnected('p3', 11);
    room.handleStartPractice(100);
    const practicePrompts = values(room.round.prompts);
    room.players.get('p1')!.score = 123;

    room.advanceIfExpired(room.deadlineMs!);
    room.upsertPlayer('p2', 'Grace', 200);
    room.upsertPlayer('p3', 'Linus', 201);
    room.handleStartOrAdvance(300);

    const partyPrompts = values(room.round.prompts);
    expect(room.phase).toBe('drawing');
    expect(room.gameMode).toBe('party');
    expect(room.currentRound).toBe(1);
    expect(partyPrompts.size).toBe(3);
    expect(isDisjoint(practicePrompts, partyPrompts)).toBe(true);
    expect(room.usedPromptKeys.size).toBe(4);
    expect(room.pendingDrawingRetry).toBeNull();
    expect([...room.players.values()].every((p) => p.score === 0)).toBe(true);
  });

  it('blank_party_retry_can_be_abandoned_for_a_fresh_practice_game', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const partyPrompts = values(room.round.prompts);
    room.players.get('p1')!.score = 123;

    room.advanceIfExpired(room.deadlineMs!);
    room.markDisconnected('p2', 200);
    room.markDisconnected('p3', 201);
    room.handleStartPractice(300);

    const practicePrompts = values(room.round.prompts);
    expect(room.phase).toBe('drawing');
    expect(room.gameMode).toBe('practice');
    expect(room.currentRound).toBe(1);
    expect(practicePrompts.size).toBe(1);
    expect(isDisjoint(partyPrompts, practicePrompts)).toBe(true);
    expect(room.usedPromptKeys.size).toBe(4);
    expect(room.pendingDrawingRetry).toBeNull();
    expect(room.players.size).toBe(1);
    expect(room.players.get('p1')!.score).toBe(0);
  });

  it('late_joiner_remains_a_spectator_during_practice', () => {
    const room = roomWithPlayers();
    room.markDisconnected('p2', 10);
    room.markDisconnected('p3', 11);
    room.handleStartPractice(100);

    room.upsertPlayer('p4', 'Spectator', 150);

    expect(room.players.get('p4')!.spectator).toBe(true);
    expect(room.round.prompts.has('p4')).toBe(false);
  });

  it('start_prunes_disconnected_lobby_players', () => {
    const room = roomWithPlayers();
    room.upsertPlayer('p4', 'Margaret', 2);
    room.markDisconnected('p4', 10);
    room.handleStartOrAdvance(100);
    expect(room.phase).toBe('drawing');
    expect(room.players.size).toBe(3);
    expect(room.players.has('p4')).toBe(false);
    expect(room.round.order.length).toBe(3);
  });

  it('drawing_timeout_without_submissions_suspends_the_round_in_lobby', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const event = room.advanceIfExpired(100 + room.settings.drawSeconds * 1000);
    expect(event).toBe('phaseChanged');
    expect(room.phase).toBe('lobby');
    expect(room.currentRound).toBe(1);
    expect(room.deadlineMs).toBeNull();
    expect(room.pendingDrawingRetry).not.toBeNull();
  });

  it('drawing_timeout_with_partial_submissions_enters_guessing', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const token = room.turnToken;
    room.submitDrawing('p1', token, drawing(), 200);
    room.submitDrawing('p2', token, drawing(), 201);
    const deadline = room.deadlineMs!;
    room.advanceIfExpired(deadline);
    expect(room.phase).toBe('guessing');
    expect(room.round.drawings.size).toBe(2);
    const artist = room.round.currentArtistId!;
    expect(room.round.drawings.has(artist)).toBe(true);
    expect(room.round.drawings.has('p3')).toBe(false);
  });

  it('drawing_deadline_without_connected_guessers_goes_straight_to_results', () => {
    for (const artistStaysConnected of [false, true]) {
      const room = roomWithPlayers();
      room.handleStartOrAdvance(100);
      room.submitDrawing('p1', room.turnToken, drawing(), 200);
      for (const playerId of ['p1', 'p2', 'p3']) {
        if (playerId !== 'p1' || !artistStaysConnected) {
          room.markDisconnected(playerId, 201);
        }
      }
      const deadline = room.deadlineMs!;
      expect(room.advanceIfExpired(deadline)).toBe('phaseChanged');
      expect(room.phase).toBe('results');
      const result = room.round.result!;
      expect(result.artistId).toBe('p1');
      expect((result.scoreEvents ?? []).length).toBe(0);
      expect(room.deadlineMs!).toBeGreaterThan(deadline);
      expectEngineError(() => room.handleStartOrAdvance(deadline), 'results_locked');
    }
  });

  it('guessing_deadline_with_a_fake_and_no_connected_voters_finishes_immediately', () => {
    const room = roomWithPlayers();
    reachGuessing(room, 100);
    const voters = nonArtistIds(room);
    room.submitGuess(voters[0], room.turnToken, 'a fake', 300);
    for (const voter of voters) {
      room.markDisconnected(voter, 301);
    }
    const deadline = room.deadlineMs!;
    expect(room.advanceIfExpired(deadline)).toBe('phaseChanged');
    expect(room.phase).toBe('results');
    expect(room.round.votingOptions.length).toBe(2);
    expect((room.round.result!.scoreEvents ?? []).length).toBe(0);
  });

  it('results_manual_and_automatic_continue_skip_turns_with_no_connected_guessers', () => {
    for (const automatic of [false, true]) {
      for (const artistStaysConnected of [false, true]) {
        const room = roomWithPlayers();
        reachGuessing(room, 100);
        playGuessesThenVoteTruth(room, 300);
        const nextArtist = room.round.order[room.round.currentIndex];
        for (const playerId of ['p1', 'p2', 'p3']) {
          if (playerId !== nextArtist || !artistStaysConnected) {
            room.markDisconnected(playerId, 401);
          }
        }
        const nowMs = automatic ? room.deadlineMs! : room.round.presentation!.continueAtMs;
        if (automatic) {
          expect(room.advanceIfExpired(nowMs)).toBe('phaseChanged');
        } else {
          expect(room.handleStartOrAdvance(nowMs)).toBe('phaseChanged');
        }
        expect(room.phase).toBe('results');
        const result = room.round.result!;
        expect(result.artistId).toBe(nextArtist);
        expect((result.scoreEvents ?? []).length).toBe(0);
        expect(room.deadlineMs!).toBeGreaterThan(nowMs);
        expect(room.round.currentIndex).toBe(2);
        expectEngineError(() => room.handleStartOrAdvance(nowMs), 'results_locked');
      }
    }
  });

  it('guessing_timeout_without_guesses_auto_finishes_and_awards_nothing', () => {
    const room = roomWithPlayers();
    reachGuessing(room, 100);
    const event = room.advanceIfExpired(200 + room.settings.guessSeconds * 1000);
    expect(event).toBe('phaseChanged');
    expect(room.phase).toBe('results');
    expect(room.round.votes.size).toBe(0);
    const result = room.round.result!;
    expect(result.nobodyFoundIt).toBe(false);
    expect(result.perfectTruth).toBe(false);
    expect((result.scoreEvents ?? []).length).toBe(0);
    expect(result.scoreDeltas.every((d) => d.delta === 0)).toBe(true);
  });

  it('all_eligible_guessers_disconnect_advances_via_ready', () => {
    const room = roomWithPlayers();
    reachGuessing(room, 100);
    for (const voter of nonArtistIds(room)) {
      room.markDisconnected(voter, 250);
    }
    const event = room.advanceIfReady(251);
    expect(event).toBe('phaseChanged');
    expect(room.phase).toBe('results');
  });

  it('room_expires_only_after_everyone_disconnects_and_ttl_passes', () => {
    const room = roomWithPlayers();
    expect(room.isExpired(ROOM_TTL_MS + 1)).toBe(false);
    room.markDisconnected('display', 10);
    room.markDisconnected('p1', 11);
    room.markDisconnected('p2', 12);
    expect(room.lastActiveMs).toBe(12);
    room.markDisconnected('p3', 13);
    // last_active_ms stays at 12 because everyone was already disconnected at 13
    expect(room.lastActiveMs).toBe(12);
    expect(room.isExpired(12 + ROOM_TTL_MS)).toBe(false);
    expect(room.isExpired(12 + ROOM_TTL_MS + 1)).toBe(true);
  });

  it('room_expiry_clock_starts_from_last_player_disconnect_not_from_each_disconnect', () => {
    const room = new Room('CODE', 'display', 'host', 0);
    room.upsertPlayer('p1', 'Alice', 1000);
    room.upsertPlayer('p2', 'Bob', 2000);
    room.upsertPlayer('p3', 'Charlie', 3000);

    room.markDisconnected('display', 100_000);
    room.markDisconnected('p1', 200_000);
    room.markDisconnected('p2', 300_000);

    const lastConnectedActivity = room.lastActiveMs;
    room.markDisconnected('p3', 400_000);

    // markDisconnected should not update lastActiveMs when only disconnected clients remain
    expect(room.lastActiveMs).toBe(lastConnectedActivity);
    // Room should not expire exactly at TTL boundary
    expect(room.isExpired(lastConnectedActivity + ROOM_TTL_MS)).toBe(false);
    // Room should expire TTL+1 after the last moment when any client was still connected
    expect(room.isExpired(lastConnectedActivity + ROOM_TTL_MS + 1)).toBe(true);
  });

  it('all_disconnected_between_rounds_timer_quiesces_until_a_player_reconnects', () => {
    const room = roomWithPlayers();
    room.updateSettings(customSettings(), 50);
    room.handleStartOrAdvance(100);
    submitAllDrawings(room, 200);

    for (let reveal = 0; reveal < 3; reveal++) {
      playGuessesThenVoteTruth(room, 300 + reveal * 100);
      if (reveal < 2) {
        continueAfterShow(room);
      }
    }
    expect(room.phase).toBe('results');
    expect(room.currentRound).toBe(1);

    room.markDisconnected('display', 800);
    room.markDisconnected('p1', 801);
    room.markDisconnected('p2', 802);
    room.markDisconnected('p3', 803);
    const lastPlayerActivity = room.lastActiveMs;
    const deadline = room.deadlineMs!;
    expect(deadline).not.toBeNull();

    for (const tick of [deadline, deadline + 1_000, deadline + 2_000]) {
      expect(room.advanceIfExpired(tick)).toBeNull();
    }

    expect(room.phase).toBe('results');
    expect(room.deadlineMs).toBeNull();
    expect(room.lastActiveMs).toBe(lastPlayerActivity);
    const abandonedRoom = cloneRoom(room);
    expect(abandonedRoom.isExpired(lastPlayerActivity + ROOM_TTL_MS + 1)).toBe(true);

    const reconnectAt = deadline + 3_000;
    room.upsertPlayer('p1', 'Ada', reconnectAt);
    expect(room.deadlineMs).toBe(reconnectAt);
    expect(room.advanceIfExpired(reconnectAt)).toBe('phaseChanged');
    expect(room.phase).toBe('drawing');
    expect(room.currentRound).toBe(2);
    expect(room.round.prompts.size).toBe(1);
  });

  it('final_scores_unlock_deadline_does_not_starve_room_expiry', () => {
    const room = roomWithPlayers();
    const settings = customSettings();
    settings.rounds = 1;
    room.updateSettings(settings, 50);
    room.handleStartOrAdvance(100);
    submitAllDrawings(room, 200);

    for (let reveal = 0; reveal < 3; reveal++) {
      playGuessesThenVoteTruth(room, 300 + reveal * 100);
      continueAfterShow(room);
    }
    expect(room.phase).toBe('finalScores');
    const unlockDeadline = room.deadlineMs!;
    expect(unlockDeadline).not.toBeNull();

    room.markDisconnected('display', 800);
    room.markDisconnected('p1', 801);
    room.markDisconnected('p2', 802);
    room.markDisconnected('p3', 803);
    const lastPlayerActivity = room.lastActiveMs;

    for (const tick of [unlockDeadline, unlockDeadline + 1_000]) {
      expect(room.advanceIfExpired(tick)).toBeNull();
    }

    expect(room.lastActiveMs).toBe(lastPlayerActivity);
    expect(room.isExpired(lastPlayerActivity + ROOM_TTL_MS + 1)).toBe(true);
  });

  it('display_disconnect_alone_does_not_expire_room', () => {
    const room = roomWithPlayers();
    room.markDisconnected('display', 10);
    expect(room.isExpired(10 + ROOM_TTL_MS + 1)).toBe(false);
    room.markDisconnected('p1', 11);
    room.markDisconnected('p2', 12);
    room.markDisconnected('p3', 13);
    expect(room.isExpired(14 + ROOM_TTL_MS)).toBe(true);
  });

  it('upsert_rejects_ninth_seat_but_allows_existing_reconnect', () => {
    const room = new Room('FULL', 'display', 'host-token', 0);
    for (let i = 0; i < MAX_PLAYERS; i++) {
      room.upsertPlayer(`p${i}`, `Player${i}`, i);
    }
    expect(room.players.get('p0')!.spectator).toBe(false);
    expectEngineError(() => room.upsertPlayer('extra', 'Nope', 100), 'room_full');
    room.markDisconnected('p0', 101);
    room.upsertPlayer('p0', 'Back', 102);
    expect(room.players.get('p0')!.connected).toBe(true);
    expect(room.players.get('p0')!.name).toBe('Player0');
    expect(room.players.size).toBe(MAX_PLAYERS);
  });

  it('late_join_as_spectator_allowed', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    room.upsertPlayer('spec', 'Spectator', 150);
    const spectator = room.players.get('spec')!;
    expect(spectator.spectator).toBe(true);
    expect(spectator.connected).toBe(true);
    expect(room.round.prompts.has('spec')).toBe(false);
    expect(room.snapshot(160).players.some((p) => p.id === 'spec' && p.spectator)).toBe(true);
  });

  it('spectator_cannot_submit', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    room.upsertPlayer('spec', 'Spectator', 150);
    let token = room.turnToken;
    expectEngineError(() => room.submitDrawing('spec', token, drawing(), 160), 'spectator');
    submitAllDrawings(room, 200);
    token = room.turnToken;
    expectEngineError(() => room.submitGuess('spec', token, 'nope', 210), 'spectator');
    const voters = nonArtistIds(room);
    room.submitGuess(voters[0], token, 'fake one', 220);
    room.submitGuess(voters[1], token, 'fake two', 221);
    expectEngineError(() => room.submitVote('spec', room.turnToken, truthOptionId(room), 230), 'spectator');
  });

  it('connected_progress_ignores_spectators', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    room.upsertPlayer('spec', 'Spectator', 150);
    submitAllDrawings(room, 200);
    const voters = nonArtistIds(room);
    expect(voters.length).toBe(2);
    playGuessesThenVoteTruth(room, 300);
    expect(room.snapshot(500).finalScores.some((e) => e.playerId === 'spec')).toBe(false);
  });

  it('late_join_during_drawing_is_spectator_until_next_round', () => {
    const room = roomWithPlayers();
    room.settings.rounds = 2;
    room.handleStartOrAdvance(100);
    room.upsertPlayer('p4', 'Spect', 200);
    expect(room.players.get('p4')!.spectator).toBe(true);
    expect(room.round.prompts.has('p4')).toBe(false);
    expect(room.round.order.includes('p4')).toBe(false);

    submitAllDrawings(room, 300);
    expect(room.phase).toBe('guessing');
    expect(() => room.submitGuess('p4', room.turnToken, 'nope', 400)).toThrow();

    for (let i = 0; i < 3; i++) {
      playGuessesThenVoteTruth(room, 500);
      continueAfterShow(room);
    }

    expect(room.phase).toBe('drawing');
    expect(room.players.get('p4')!.spectator).toBe(false);
    expect(room.round.prompts.has('p4')).toBe(true);
    expect(room.round.order.includes('p4')).toBe(true);
  });

  it('late_join_during_an_empty_round_retry_waits_as_a_spectator', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const assignedPrompts = new Map(room.round.prompts);
    room.advanceIfExpired(room.deadlineMs!);
    expect(room.phase).toBe('lobby');

    room.upsertPlayer('p4', 'Spect', 200);
    expect(room.players.get('p4')!.spectator).toBe(true);

    room.handleStartOrAdvance(300);
    expect(room.round.prompts).toEqual(assignedPrompts);
    expect(room.round.prompts.has('p4')).toBe(false);
    expect(room.round.order.includes('p4')).toBe(false);
  });

  it('connected_replacement_can_resume_when_every_assigned_player_left', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const assignedPrompts = values(room.round.prompts);
    const usedPrompts = new Set(room.usedPromptKeys);
    room.advanceIfExpired(room.deadlineMs!);

    for (const playerId of ['p1', 'p2', 'p3']) {
      room.markDisconnected(playerId, 200);
    }
    room.upsertPlayer('p4', 'New Player', 201);
    expect(room.players.get('p4')!.spectator).toBe(true);

    room.handleStartOrAdvance(300);

    expect(room.phase).toBe('drawing');
    expect(room.players.get('p4')!.spectator).toBe(false);
    expect(assignedPrompts.has(room.round.prompts.get('p4')!)).toBe(true);
    expect(room.usedPromptKeys).toEqual(usedPrompts);
    expect(room.round.prompts.size).toBe(3);

    room.submitDrawing('p4', room.turnToken, drawing(), 301);
    expect(room.phase).not.toBe('drawing');
  });

  it('start_drawing_round_failure_does_not_promote_or_prune', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    room.upsertPlayer('spec', 'Spec', 150);
    expect(room.players.get('spec')!.spectator).toBe(true);
    expect(room.players.size).toBe(4);

    for (const playerId of ['p1', 'p2', 'p3', 'spec']) {
      room.markDisconnected(playerId, 200);
    }
    room.phase = 'finalScores';
    room.currentRound = 1;
    room.deadlineMs = null;

    const err = expectEngineError(() => room.handleStartOrAdvance(300), 'not_enough_players');
    expect(err.code).toBe('not_enough_players');
    expect(room.phase).toBe('finalScores');
    expect(room.players.size).toBe(4);
    expect(room.players.get('spec')!.spectator).toBe(true);
    expect(room.players.get('p1')!.connected).toBe(false);
  });
});
