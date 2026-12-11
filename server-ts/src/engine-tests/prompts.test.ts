import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PROMPT_PACK_ID,
  MAX_PLAYERS,
  MAX_ROUNDS,
  PARTY_CHAOS_PROMPT_PACK_ID
} from '../../../shared/constants';
import type { RoomSettings } from '../../../shared/protocol';
import { Room, defaultSettings } from '../engine';
import { sortedValues } from '../engine-util';
import { promptPackPrompts } from '../prompts';
import { continueAfterShow, expectEngineError, playGuessesThenVoteTruth, submitAllDrawings } from './helpers';

function normalized(prompt: string): string {
  return prompt.trim().toLowerCase();
}

function roomWithPlayerCount(count: number): Room {
  const room = new Room('DECK', 'display', 'host-token', 0);
  for (let index = 0; index < count; index += 1) {
    room.upsertPlayer(`p${index}`, `Player ${index}`, index + 1);
  }
  return room;
}

const isSubset = (a: Set<string>, b: Set<string>) => [...a].every((x) => b.has(x));
const isDisjoint = (a: Set<string>, b: Set<string>) => [...a].every((x) => !b.has(x));
const scoresOf = (room: Room) => sortedValues(room.players).map((p) => [p.id, p.score]);

function assertMaximumGameUsesPackWithoutRepeats(promptPackId: string): void {
  const room = roomWithPlayerCount(MAX_PLAYERS);
  const settings: RoomSettings = {
    ...defaultSettings(),
    rounds: MAX_ROUNDS,
    promptPackId: promptPackId as RoomSettings['promptPackId']
  };
  room.updateSettings(settings, 10);
  room.handleStartOrAdvance(20);

  const selectedPack = new Set(promptPackPrompts(promptPackId)!.map(normalized));

  for (let roundIndex = 0; roundIndex < MAX_ROUNDS; roundIndex += 1) {
    expect(room.phase).toBe('drawing');
    expect(room.currentRound).toBe(roundIndex + 1);
    expect(room.round.prompts.size).toBe(MAX_PLAYERS);

    const assignedPrompts = new Map(room.round.prompts);
    const assignedOrder = [...room.round.order];
    const usedBeforeRetry = new Set(room.usedPromptKeys);
    const scoresBeforeRetry = scoresOf(room);
    const retryAt = room.deadlineMs!;
    room.advanceIfExpired(retryAt);
    expect(room.phase).toBe('lobby');
    expect(room.currentRound).toBe(roundIndex + 1);
    expect(room.usedPromptKeys).toEqual(usedBeforeRetry);
    room.handleStartOrAdvance(retryAt + 1);
    expect(room.round.prompts).toEqual(assignedPrompts);
    expect(room.round.order).toEqual(assignedOrder);
    expect(scoresOf(room)).toEqual(scoresBeforeRetry);

    const roundPrompts = new Set([...room.round.prompts.values()].map(normalized));
    expect(roundPrompts.size).toBe(MAX_PLAYERS);
    expect(isSubset(roundPrompts, selectedPack)).toBe(true);
    expect(room.usedPromptKeys.size).toBe((roundIndex + 1) * MAX_PLAYERS);

    submitAllDrawings(room, retryAt + 2);
    for (let i = 0; i < MAX_PLAYERS; i += 1) {
      playGuessesThenVoteTruth(room, retryAt + 3);
      continueAfterShow(room);
    }
  }

  expect(room.phase).toBe('finalScores');
  expect(room.usedPromptKeys.size).toBe(MAX_PLAYERS * MAX_ROUNDS);
}

describe('prompts', () => {
  it('maximum_game_assigns_each_selected_pack_prompt_only_once', () => {
    for (const id of [DEFAULT_PROMPT_PACK_ID, PARTY_CHAOS_PROMPT_PACK_ID]) {
      assertMaximumGameUsesPackWithoutRepeats(id);
    }
  });

  it('invalid_selected_pack_fails_before_game_state_changes', () => {
    const room = roomWithPlayerCount(3);
    room.settings.promptPackId = 'missing-pack' as RoomSettings['promptPackId'];

    expectEngineError(() => room.handleStartOrAdvance(20), 'invalid_prompt_pack');

    expect(room.phase).toBe('lobby');
    expect(room.currentRound).toBe(0);
    expect(room.round.prompts.size).toBe(0);
    expect(room.usedPromptKeys.size).toBe(0);
  });

  it('empty_drawing_timeout_suspends_and_reuses_the_same_assignments', () => {
    const room = roomWithPlayerCount(MAX_PLAYERS);
    room.settings.rounds = MAX_ROUNDS;
    room.handleStartOrAdvance(20);
    const assignedPrompts = new Map(room.round.prompts);
    const assignedOrder = [...room.round.order];
    const usedPrompts = new Set(room.usedPromptKeys);
    const expiredToken = room.turnToken;

    room.advanceIfExpired(room.deadlineMs!);

    expect(room.phase).toBe('lobby');
    expect(room.currentRound).toBe(1);
    expect(room.usedPromptKeys).toEqual(usedPrompts);
    expect(room.round.prompts.size).toBe(0);

    room.handleStartOrAdvance(30);
    expect(room.phase).toBe('drawing');
    expect(room.currentRound).toBe(1);
    expect(room.round.prompts).toEqual(assignedPrompts);
    expect(room.round.order).toEqual(assignedOrder);
    expect(room.turnToken).toBeGreaterThan(expiredToken);
    expect(room.usedPromptKeys.size).toBe(MAX_PLAYERS);
  });

  it('full_retry_roster_can_replace_a_departed_assignment_without_growing', () => {
    const room = roomWithPlayerCount(MAX_PLAYERS);
    room.handleStartOrAdvance(20);
    const assignedPrompts = new Set(room.round.prompts.values());
    room.advanceIfExpired(room.deadlineMs!);
    const departedScorer = room.pendingDrawingRetry!.order[0];
    room.players.get(departedScorer)!.score = 123;
    for (let index = 0; index < MAX_PLAYERS; index += 1) {
      room.markDisconnected(`p${index}`, 30 + index);
    }

    room.upsertPlayer('replacement', 'Replacement', 50);

    expect(room.players.size).toBe(MAX_PLAYERS);
    expect(room.retiredScores.size).toBe(1);
    room.handleStartOrAdvance(60);
    expect(room.phase).toBe('drawing');
    expect(assignedPrompts.has(room.round.prompts.get('replacement')!)).toBe(true);
    expect(room.players.get('replacement')!.spectator).toBe(false);
    expect(room.finalScores().find((s) => s.playerId === departedScorer)?.score).toBe(123);
  });

  it('displaced_prompt_owner_cannot_inherit_another_prompt_during_retry', () => {
    const room = roomWithPlayerCount(MAX_PLAYERS);
    room.handleStartOrAdvance(20);
    room.advanceIfExpired(room.deadlineMs!);

    const departedOwner = room.pendingDrawingRetry!.order[0];
    const secondDeparture = room.pendingDrawingRetry!.order[1];
    const departedPrompt = room.pendingDrawingRetry!.prompts.get(departedOwner);
    room.players.get(departedOwner)!.score = 123;

    room.markDisconnected(departedOwner, 30);
    room.upsertPlayer('replacement-a', 'Replacement A', 31);
    expect(room.pendingDrawingRetry!.prompts.get('replacement-a')).toBe(departedPrompt);

    room.markDisconnected(secondDeparture, 32);
    expectEngineError(() => room.upsertPlayer(departedOwner, 'Returned Owner', 33), 'room_full');
    expect(room.players.has(departedOwner)).toBe(false);

    room.upsertPlayer('replacement-b', 'Replacement B', 34);
    room.handleStartOrAdvance(40);
    expect(room.round.prompts.has('replacement-a')).toBe(true);
    expect(room.round.prompts.has('replacement-b')).toBe(true);
    expect(room.round.prompts.has(departedOwner)).toBe(false);
    expect(room.finalScores().find((s) => s.playerId === departedOwner)?.score).toBe(123);

    room.advanceIfExpired(room.deadlineMs!);
    const thirdDeparture = room.pendingDrawingRetry!.order[0];
    room.markDisconnected(thirdDeparture, 50);
    expectEngineError(() => room.upsertPlayer(departedOwner, 'Returned Owner', 51), 'room_full');
    expect(room.pendingDrawingRetry!.prompts.has(departedOwner)).toBe(false);
  });

  it('play_again_preserves_prompt_history_while_unused_prompts_remain', () => {
    const room = roomWithPlayerCount(3);
    room.updateSettings({ ...defaultSettings(), rounds: 1 }, 10);
    room.handleStartOrAdvance(20);
    const firstGamePrompts = new Set([...room.round.prompts.values()].map(normalized));
    expect(room.usedPromptKeys.size).toBe(3);

    submitAllDrawings(room, 30);
    for (let i = 0; i < 3; i += 1) {
      playGuessesThenVoteTruth(room, 40);
      continueAfterShow(room);
    }
    expect(room.phase).toBe('finalScores');
    expect(room.usedPromptKeys.size).toBe(3);

    room.handleStartOrAdvance(room.deadlineMs!);

    const replayPrompts = new Set([...room.round.prompts.values()].map(normalized));
    expect(room.phase).toBe('drawing');
    expect(room.currentRound).toBe(1);
    expect(isDisjoint(firstGamePrompts, replayPrompts)).toBe(true);
    expect(isSubset(firstGamePrompts, room.usedPromptKeys)).toBe(true);
    expect(isSubset(replayPrompts, room.usedPromptKeys)).toBe(true);
    expect(room.usedPromptKeys.size).toBe(6);
  });

  it('prompt_history_rolls_over_only_when_next_full_assignment_will_not_fit', () => {
    const room = roomWithPlayerCount(3);
    const pack = promptPackPrompts(DEFAULT_PROMPT_PACK_ID)!;
    room.usedPromptKeys = new Set(pack.slice(2).map(normalized));

    room.handleStartOrAdvance(20);

    const assigned = new Set([...room.round.prompts.values()].map(normalized));
    expect(assigned.size).toBe(3);
    expect(room.usedPromptKeys).toEqual(assigned);
  });
});
