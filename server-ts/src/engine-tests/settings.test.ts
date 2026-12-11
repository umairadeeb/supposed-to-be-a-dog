import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PROMPT_PACK_ID,
  MAX_DRAW_SECONDS,
  MAX_GUESS_SECONDS,
  MAX_RESULTS_SECONDS,
  MAX_ROUNDS,
  MAX_VOTE_SECONDS,
  MIN_DRAW_SECONDS,
  MIN_GUESS_SECONDS,
  MIN_RESULTS_SECONDS,
  MIN_ROUNDS,
  MIN_VOTE_SECONDS,
  PARTY_CHAOS_PROMPT_PACK_ID
} from '../../../shared/constants';
import type { RoomSettings } from '../../../shared/protocol';
import { defaultSettings } from '../engine';
import { customSettings, drawing, expectEngineError, nonArtistIds, roomWithPlayers } from './helpers';

describe('settings', () => {
  it('snapshot_includes_settings_and_server_clock', () => {
    const room = roomWithPlayers();
    const snapshot = room.snapshot(12345);
    expect(snapshot.settings).toEqual(defaultSettings());
    expect(snapshot.settings.rounds).toBe(2);
    expect(snapshot.settings.drawSeconds).toBe(75);
    expect(snapshot.settings.guessSeconds).toBe(30);
    expect(snapshot.settings.voteSeconds).toBe(20);
    expect(snapshot.settings.resultsSeconds).toBe(14);
    expect(snapshot.gameMode).toBe('party');
    expect(snapshot.deadlineExtensionAvailable).toBe(false);
    expect(snapshot.serverNowMs).toBe(12345);
    expect(snapshot.totalRounds).toBe(defaultSettings().rounds);
  });

  it('updates_settings_in_lobby_and_uses_custom_deadlines', () => {
    const room = roomWithPlayers();
    room.updateSettings(customSettings(), 50);
    expect(room.settings).toEqual(customSettings());

    room.handleStartOrAdvance(100);
    expect(room.deadlineMs).toBe(100 + 60_000);
    const drawingToken = room.turnToken;
    room.submitDrawing('p1', drawingToken, drawing(), 200);
    room.submitDrawing('p2', drawingToken, drawing(), 200);
    room.submitDrawing('p3', drawingToken, drawing(), 200);
    expect(room.phase).toBe('guessing');
    expect(room.deadlineMs).toBe(200 + 20_000);

    const voters = nonArtistIds(room);
    const guessToken = room.turnToken;
    room.submitGuess(voters[0], guessToken, 'fake one', 300);
    room.submitGuess(voters[1], guessToken, 'fake two', 300);
    expect(room.phase).toBe('voting');
    expect(room.deadlineMs).toBe(300 + 15_000);
  });

  it('rejects_settings_update_after_lobby', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    expectEngineError(() => room.updateSettings(customSettings(), 101), 'invalid_phase');
    expect(room.settings).toEqual(defaultSettings());
  });

  it('drawing_retry_allows_timer_changes_and_reuses_its_assignments', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const assignedPrompts = new Map(room.round.prompts);
    room.advanceIfExpired(room.deadlineMs!);
    expect(room.phase).toBe('lobby');

    const longerTimer: RoomSettings = { ...room.settings };
    longerTimer.drawSeconds += 15;
    room.updateSettings({ ...longerTimer }, 201);
    room.handleStartOrAdvance(300);
    expect(room.settings).toEqual(longerTimer);
    expect(room.round.prompts).toEqual(assignedPrompts);
    expect(room.deadlineMs).toBe(300 + longerTimer.drawSeconds * 1000);
  });

  it('prompt_pack_change_abandons_a_blank_retry_without_erasing_prompt_history', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    const usedPrompts = new Set(room.usedPromptKeys);
    room.players.get('p1')!.score = 123;
    room.advanceIfExpired(room.deadlineMs!);

    const invalidPack = { ...room.settings, promptPackId: 'unknown' } as unknown as RoomSettings;
    expectEngineError(() => room.updateSettings(invalidPack, 199), 'invalid_prompt_pack');
    expect(room.pendingDrawingRetry).not.toBeNull();
    expect(room.currentRound).toBe(1);

    const changedPack: RoomSettings = {
      ...room.settings,
      promptPackId: PARTY_CHAOS_PROMPT_PACK_ID as RoomSettings['promptPackId']
    };
    expect(room.updateSettings({ ...changedPack }, 200)).toBe('snapshot');
    expect(room.settings).toEqual(changedPack);
    expect(room.pendingDrawingRetry).toBeNull();
    expect(room.currentRound).toBe(0);
    expect(room.usedPromptKeys).toEqual(usedPrompts);

    room.handleStartOrAdvance(300);
    expect(room.phase).toBe('drawing');
    expect(room.currentRound).toBe(1);
    expect([...room.players.values()].every((p) => p.score === 0)).toBe(true);
  });

  it('prompt_pack_change_makes_connected_turnover_players_eligible_in_the_fresh_lobby', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    room.advanceIfExpired(room.deadlineMs!);

    for (const id of ['p1', 'p2', 'p3']) {
      room.markDisconnected(id, 200);
    }
    ['p4', 'p5', 'p6'].forEach((id, index) => {
      room.upsertPlayer(id, `Replacement ${index}`, 201 + index);
      expect(room.players.get(id)!.spectator).toBe(true);
    });
    expect([...room.players.values()].filter((p) => p.connected && !p.spectator).length).toBe(0);

    const changedPack: RoomSettings = {
      ...room.settings,
      promptPackId: PARTY_CHAOS_PROMPT_PACK_ID as RoomSettings['promptPackId']
    };
    room.updateSettings(changedPack, 210);

    expect(room.phase).toBe('lobby');
    expect(room.pendingDrawingRetry).toBeNull();
    for (const id of ['p4', 'p5', 'p6']) {
      const replacement = room.players.get(id)!;
      expect(replacement.connected).toBe(true);
      expect(replacement.spectator).toBe(false);
    }

    room.handleStartOrAdvance(300);
    expect(room.phase).toBe('drawing');
    expect(room.round.prompts.size).toBe(3);
    for (const id of ['p4', 'p5', 'p6']) {
      expect(room.round.prompts.has(id)).toBe(true);
    }
  });

  it('clamps_legacy_numeric_settings_and_rejects_invalid_prompt_pack', () => {
    const room = roomWithPlayers();

    const unknownPack = { ...customSettings(), promptPackId: 'unknown' } as unknown as RoomSettings;
    expectEngineError(() => room.updateSettings(unknownPack, 50), 'invalid_prompt_pack');

    const legacyLow: RoomSettings = {
      rounds: 0,
      drawSeconds: 30,
      guessSeconds: 15,
      voteSeconds: 10,
      resultsSeconds: 5,
      promptPackId: DEFAULT_PROMPT_PACK_ID as RoomSettings['promptPackId']
    };
    room.updateSettings(legacyLow, 51);
    expect(room.settings.rounds).toBe(MIN_ROUNDS);
    expect(room.settings.drawSeconds).toBe(MIN_DRAW_SECONDS);
    expect(room.settings.guessSeconds).toBe(MIN_GUESS_SECONDS);
    expect(room.settings.voteSeconds).toBe(MIN_VOTE_SECONDS);
    expect(room.settings.resultsSeconds).toBe(MIN_RESULTS_SECONDS);

    const legacyHigh = {
      rounds: 12,
      drawSeconds: 180,
      guessSeconds: 120,
      voteSeconds: 90,
      resultsSeconds: 30,
      promptPackId: `  ${PARTY_CHAOS_PROMPT_PACK_ID}  `
    } as unknown as RoomSettings;
    room.updateSettings(legacyHigh, 52);
    expect(room.settings.rounds).toBe(MAX_ROUNDS);
    expect(room.settings.drawSeconds).toBe(MAX_DRAW_SECONDS);
    expect(room.settings.guessSeconds).toBe(MAX_GUESS_SECONDS);
    expect(room.settings.voteSeconds).toBe(MAX_VOTE_SECONDS);
    expect(room.settings.resultsSeconds).toBe(MAX_RESULTS_SECONDS);
    expect(room.settings.promptPackId).toBe(PARTY_CHAOS_PROMPT_PACK_ID);
  });
});
