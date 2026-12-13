import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MODES, type ModeMeta } from '../../../shared/modes';
import { MAX_PLAYERS } from '../../../shared/constants';
import type { Role, ScoreEntry } from '../../../shared/protocol';
import { EngineError, Room, type EngineEvent } from '../engine';
import { skribblMode } from '../modes/skribbl';
import { registerMode } from '../modes/registry';
import type { ModeGame, ModeHost } from '../modes/types';
import { customSettings, expectEngineError, roomWithPlayers } from './helpers';

// A minimal mode proves the framework: it can be added without touching room core.
// 'skribbl' is borrowed as the id; the real mode replaces this stub later.
const stubMeta: ModeMeta = {
  id: 'skribbl',
  name: 'Echo',
  description: 'test mode',
  minPlayers: 3,
  maxPlayers: 20,
  settings: [{ key: 'target', label: 'Target', type: 'number', min: 1, max: 5, step: 1, default: 2 }]
};

class EchoGame implements ModeGame {
  turnToken = 1;
  deadlineMs: number | null = null;
  finished = false;
  round = 1;
  totalRounds = 1;
  private ready = new Set<string>();
  private ids: string[] = [];
  static throwOnTick = false;
  constructor(private host: ModeHost, private settings: Record<string, number | string | boolean>) {}
  participants(): string[] {
    return this.ids;
  }
  start(nowMs: number): void {
    this.ids = this.host.activePlayers().map((p) => p.id);
    this.deadlineMs = nowMs + 10_000;
  }
  action(playerId: string, action: string): EngineEvent {
    if (action !== 'ready') throw new EngineError('bad_action', 'unknown');
    if (!this.ids.includes(playerId)) throw new EngineError('not_round_player', 'watching');
    this.ready.add(playerId);
    this.host.addScore(playerId, 10);
    if (this.ready.size >= Number(this.settings.target)) this.finish();
    this.turnToken += 1;
    return 'snapshot';
  }
  advance(): EngineEvent {
    return 'snapshot';
  }
  tick(nowMs: number): EngineEvent | null {
    if (EchoGame.throwOnTick) throw new Error('boom');
    if (this.deadlineMs !== null && nowMs >= this.deadlineMs) {
      this.finish();
      return 'phaseChanged';
    }
    return null;
  }
  shift(): void {}

  rosterChanged(): EngineEvent | null {
    return 'playerListChanged';
  }
  view(viewerId: string | null, role: Role): unknown {
    // Only the viewer's own readiness is visible.
    return { role, mine: viewerId !== null && this.ready.has(viewerId), secret: viewerId === 'p1' ? 'only-p1' : undefined };
  }
  scores(): ScoreEntry[] {
    return [];
  }
  private finish(): void {
    this.finished = true;
    this.deadlineMs = null;
  }
}

const realIndex = MODES.findIndex((m) => m.id === 'skribbl');
const realMeta = MODES[realIndex];
beforeEach(() => {
  // Swap the real skribbl mode for the stub for the length of each test.
  (MODES as ModeMeta[])[realIndex] = stubMeta;
  registerMode({ id: 'skribbl', create: (host, settings) => new EchoGame(host, settings) });
  EchoGame.throwOnTick = false;
});
afterEach(() => {
  (MODES as ModeMeta[])[realIndex] = realMeta;
  registerMode(skribblMode);
});

describe('mode framework', () => {
  it('defaults to drawful and rejects unknown or unavailable modes', () => {
    const room = roomWithPlayers();
    expect(room.modeId).toBe('drawful');
    expectEngineError(() => room.setMode('chain', 10), 'invalid_mode');
    expectEngineError(() => room.setMode('nope' as never, 10), 'invalid_mode');
  });

  it('only changes mode in the lobby (or after final scores)', () => {
    const room = roomWithPlayers();
    room.handleStartOrAdvance(100);
    expectEngineError(() => room.setMode('skribbl', 200), 'invalid_phase');
  });

  it('starts, runs and finishes a registered mode through the room core', () => {
    const room = roomWithPlayers();
    room.setMode('skribbl', 10);
    room.updateModeSettings('skribbl', { target: 2, junk: 'x' }, 11);
    expect(room.settingsForMode('skribbl')).toEqual({ target: 2 });

    const event = room.handleStartOrAdvance(100);
    expect(event).toBe('phaseChanged');
    expect(room.phase).toBe('inGame');
    expect(room.players.get('p1')?.hasPlayed).toBe(true);

    const token = room.turnToken;
    room.modeAction('p1', 'ready', null, 200);
    expect(room.turnToken).toBeGreaterThan(token);
    expect(room.phase).toBe('inGame');
    room.modeAction('p2', 'ready', null, 201);
    expect(room.phase).toBe('finalScores');
    expect(room.players.get('p1')?.score).toBe(10);
    expect(room.snapshot(300).finalScores.map((s) => s.playerId)).toContain('p1');
  });

  it('reports a snapshot with the mode id and saved settings', () => {
    const room = roomWithPlayers();
    room.setMode('skribbl', 10);
    const snapshot = room.snapshot(20);
    expect(snapshot.modeId).toBe('skribbl');
    expect(snapshot.modeSettings?.skribbl).toEqual({ target: 2 });
    expect(snapshot.modeView).toBeNull();
  });

  it('keeps each viewer to their own view', () => {
    const room = roomWithPlayers();
    room.setMode('skribbl', 10);
    room.handleStartOrAdvance(100);
    expect(room.modeView('p1', 'player')).toMatchObject({ secret: 'only-p1' });
    expect(JSON.stringify(room.modeView('p2', 'player'))).not.toContain('only-p1');
    expect(JSON.stringify(room.modeView(null, 'display'))).not.toContain('only-p1');
  });

  it('requires the mode minimum and rejects bad actions and spectators', () => {
    const room = new Room('ABCD', 'tv', 't', 0);
    room.upsertPlayer('p1', 'Ada', 1);
    room.setMode('skribbl', 2);
    expectEngineError(() => room.handleStartOrAdvance(3), 'not_enough_players');

    const full = roomWithPlayers();
    full.setMode('skribbl', 2);
    full.handleStartOrAdvance(10);
    expectEngineError(() => full.modeAction('p1', 'dance', null, 11), 'bad_action');
    full.upsertPlayer('late', 'Late', 12);
    expectEngineError(() => full.modeAction('late', 'ready', null, 13), 'spectator');
  });

  it('a player who never submits does not block the deadline', () => {
    const room = roomWithPlayers();
    room.setMode('skribbl', 2);
    room.handleStartOrAdvance(100);
    expect(room.advanceIfExpired(5_000)).toBeNull();
    expect(room.advanceIfExpired(10_100)).toBe('phaseChanged');
    expect(room.phase).toBe('finalScores');
  });

  it('keeps mode state across reconnect and tells the mode about roster changes', () => {
    const room = roomWithPlayers();
    room.setMode('skribbl', 2);
    room.handleStartOrAdvance(100);
    room.modeAction('p1', 'ready', null, 110);
    room.markDisconnected('p1', 120);
    expect(room.advanceIfReady(121)).toBe('playerListChanged');
    room.upsertPlayer('p1', 'Ada', 130);
    expect(room.modeView('p1', 'player')).toMatchObject({ mine: true });
  });

  it('rejects practice, deadline extension and mismatched modeAction outside a game', () => {
    const room = roomWithPlayers();
    room.setMode('skribbl', 2);
    expectEngineError(() => room.handleStartPractice(3), 'invalid_mode');
    expectEngineError(() => room.modeAction('p1', 'ready', null, 4), 'invalid_phase');
    room.handleStartOrAdvance(100);
    expectEngineError(() => room.extendDeadline(room.turnToken, 101), 'invalid_phase');
  });

  it('returns to the lobby from final scores, then can switch back to drawful', () => {
    const room = roomWithPlayers();
    room.setMode('skribbl', 2);
    room.handleStartOrAdvance(100);
    room.advanceIfExpired(10_100);
    expectEngineError(() => room.setMode('drawful', 10_200), 'final_scores_locked');
    room.setMode('drawful', 20_000);
    expect(room.phase).toBe('lobby');
    expect(room.modeId).toBe('drawful');
    room.handleStartOrAdvance(21_000);
    expect(room.phase).toBe('drawing');
  });

  it('abortGame returns a room to the lobby', () => {
    const room = roomWithPlayers();
    room.setMode('skribbl', 2);
    room.handleStartOrAdvance(100);
    room.abortGame(200);
    expect(room.phase).toBe('lobby');
    expect(room.game).toBeNull();
  });

  it('seats 20 players and refuses the 21st', () => {
    const room = new Room('ABCD', 'tv', 't', 0);
    for (let i = 0; i < MAX_PLAYERS; i += 1) room.upsertPlayer(`p${i}`, `Player ${i}`, 1);
    expect(room.players.size).toBe(20);
    expectEngineError(() => room.upsertPlayer('extra', 'Extra', 2), 'room_full');
  });

  it('keeps custom drawful settings when switching modes back and forth', () => {
    const room = roomWithPlayers();
    room.updateSettings(customSettings(), 5);
    room.setMode('skribbl', 6);
    room.setMode('drawful', 7);
    expect(room.settings.drawSeconds).toBe(60);
  });
});
