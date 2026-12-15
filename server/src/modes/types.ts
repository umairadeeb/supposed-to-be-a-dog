import type { ModeId, ModeSettings, Role, ScoreEntry } from '../../../shared/protocol';
import type { EngineEvent } from '../engine';
import type { rng } from '../rng';

/** What a running game may ask of its room. The room owns seats, host, reconnect and cleanup. */
export interface ModeHost {
  /** Connected, non-spectator players in id order. */
  activePlayers(): Array<{ id: string; name: string }>;
  player(id: string): { id: string; name: string; connected: boolean; spectator: boolean } | undefined;
  addScore(id: string, points: number): void;
  /** True when this player is the room host (steps the reveal on phones). */
  isHost(id: string): boolean;
  rng: typeof rng;
  /** The prompts this room draws from (built-in, custom or server pack), in no particular order. */
  prompts(): readonly string[];
  /** Single drawable words for a level (easy, medium, hard, mixed); a custom or server pack replaces them. */
  words(level: string): readonly string[];
}

export interface ModeGame {
  /** Increases on every visible step so stale submissions can be rejected. */
  readonly turnToken: number;
  readonly deadlineMs: number | null;
  readonly finished: boolean;
  readonly round: number;
  readonly totalRounds: number;
  /** True while this player has a canvas in front of them; they get no sound buttons. */
  isDrawing?(playerId: string): boolean;
  /** Ids of everyone playing (not just watching) in this game. */
  participants(): string[];
  start(nowMs: number): void;
  /** A client sent a mode action. Throw EngineError for anything invalid. */
  action(playerId: string, action: string, payload: unknown, nowMs: number): EngineEvent;
  /** The host asked to continue (next reveal step, next round). */
  advance(nowMs: number): EngineEvent;
  /** Timer check; return an event if anything changed. */
  tick(nowMs: number): EngineEvent | null;
  /** Move every running timer later by `ms` (the game was paused that long). */
  shift(ms: number): void;
  /** A player connected or disconnected. */
  rosterChanged(nowMs: number): EngineEvent | null;
  /** What this viewer may see. Never include another player's secrets. */
  view(viewerId: string | null, role: Role): unknown;
  /** Live data queued by the last `action` (returned with event 'stream'), sent to everyone in the room. */
  takeStream?(): unknown;
  /** Final ranking when finished. */
  scores(): ScoreEntry[];
}

export interface ModeDefinition {
  id: ModeId;
  create(host: ModeHost, settings: ModeSettings): ModeGame;
}
