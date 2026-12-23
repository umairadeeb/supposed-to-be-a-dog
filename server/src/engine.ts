import {
  ALLOWED_REACTIONS,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  DEADLINE_EXTENSION_SECONDS,
  DEFAULT_DRAW_SECONDS,
  DEFAULT_GUESS_SECONDS,
  DEFAULT_PROMPT_PACK_ID,
  DEFAULT_RESULTS_SECONDS,
  DEFAULT_TOTAL_ROUNDS,
  DEFAULT_VOTE_SECONDS,
  MAX_DRAW_SECONDS,
  MAX_GUESS_LEN,
  MAX_GUESS_SECONDS,
  MAX_NAME_LEN,
  MAX_PLAYERS,
  MAX_POINTS_PER_STROKE,
  MAX_RESULTS_SECONDS,
  MAX_ROUNDS,
  MAX_STROKES,
  MAX_VOTE_SECONDS,
  MIN_DRAW_SECONDS,
  MIN_GUESS_SECONDS,
  MIN_PLAYERS,
  MIN_RESULTS_SECONDS,
  MIN_ROUNDS,
  MIN_VOTE_SECONDS,
  PRACTICE_PLAYERS,
  REACTION_COOLDOWN_MS,
  ROOM_TTL_MS
} from '../../shared/constants';
import type {
  DrawingDoc,
  GameMode,
  GamePhase,
  PlayerPublic,
  PromptPackId,
  ResultPresentation,
  RoomSettings,
  RoomSnapshot,
  RoundResult,
  ScoreEntry,
  ScoreEvent,
  ScoreEventKind,
  VotingOption
} from '../../shared/protocol';
import { promptPackPrompts, SAFE_PROMPTS } from './prompts';
import { AVATARS, isAvatarId, type AvatarId } from '../../shared/avatars';
import { BIRD_RIDE_MS, CAT_ATTACK_MS, CAT_COOLDOWN_MS, isThrowItem, MAX_BIRDS, MAX_CAT_ATTACKS, THROW_COOLDOWN_MS, type ThrowItem } from '../../shared/protocol';
import { SOUND_GAP_MS, soundById } from '../../shared/sounds';
import { wordsFor } from './words';
import { PACK_MAX_ENTRIES, PACK_MIN_ENTRIES, cleanPack } from '../../shared/packs';
import { getServerPack, listServerPacks } from './packs';
import { DEFAULT_MODE_ID, MODES, defaultModeSettings, isModeId, modeMeta, normalizeModeSettings } from '../../shared/modes';
import type { ModeId, ModeSettings } from '../../shared/protocol';
import { getModeDefinition, modeAvailable } from './modes/registry';
import type { ModeGame, ModeHost } from './modes/types';
import { cmp, sortedEntries, sortedKeys, sortedValues } from './engine-util';
import { rng, shuffle } from './rng';
import { gameAwards, presentation, recordAwards, type AwardStats } from './show';

// Port of server/src/engine.rs (fork baseline 694bcd0). Method names are camelCase
// versions of the Rust ones; Result<T, EngineError> becomes "throw EngineError".

const FINAL_SCORES_CELEBRATION_SECONDS = 3;
const LOBBY_SEAT_RECLAIM_AFTER_MS = 60_000;

export interface Player {
  id: string;
  name: string;
  score: number;
  connected: boolean;
  spectator: boolean;
  joinedAtMs: number;
  disconnectedAtMs: number | null;
  lastReactionMs: number;
  sessionToken: string;
  hasPlayed: boolean;
  avatar: AvatarId;
  /** Last throw per item, for the per-button cooldown. */
  lastThrowMs: Partial<Record<ThrowItem, number>>;
}

export interface RoundState {
  prompts: Map<string, string>;
  drawings: Map<string, DrawingDoc>;
  order: string[];
  currentIndex: number;
  currentArtistId: string | null;
  guesses: Map<string, string>;
  votes: Map<string, string>;
  votingOptions: VotingOption[];
  result: RoundResult | null;
  presentation: ResultPresentation | null;
}

export function emptyRound(): RoundState {
  return {
    prompts: new Map(),
    drawings: new Map(),
    order: [],
    currentIndex: 0,
    currentArtistId: null,
    guesses: new Map(),
    votes: new Map(),
    votingOptions: [],
    result: null,
    presentation: null
  };
}

export interface PendingDrawingRetry {
  promptPackId: string;
  prompts: Map<string, string>;
  order: string[];
}

export interface PendingScoreEvent {
  kind: ScoreEventKind;
  playerId: string;
  points: number;
  relatedPlayerId: string | null;
}

export type EngineEvent = 'snapshot' | 'phaseChanged' | 'playerListChanged' | 'finalScores' | 'stream' | 'reply';

export class EngineError extends Error {
  constructor(
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = 'EngineError';
  }
}

export function defaultSettings(): RoomSettings {
  return {
    rounds: DEFAULT_TOTAL_ROUNDS,
    drawSeconds: DEFAULT_DRAW_SECONDS,
    guessSeconds: DEFAULT_GUESS_SECONDS,
    voteSeconds: DEFAULT_VOTE_SECONDS,
    resultsSeconds: DEFAULT_RESULTS_SECONDS,
    promptPackId: DEFAULT_PROMPT_PACK_ID as PromptPackId
  };
}

/** Long enough for a phone to be unlocked again before its game is dropped. */
export const ABANDONED_AFTER_MS = 10 * 60_000;

export class Room {
  private soundButtons = true;
  private soundBusyUntilMs = 0;
  private soundPhase: string | null = null;
  code: string;
  hostToken: string;
  phase: GamePhase = 'lobby';
  gameMode: GameMode = 'party';
  players = new Map<string, Player>();
  hostPlayerId: string | null = null;
  private firstHostId: string | null = null;
  displays = new Set<string>();
  settings: RoomSettings = defaultSettings();
  modeId: ModeId = DEFAULT_MODE_ID;
  /** Running game of a non-drawful mode; drawful state lives in `round` below. */
  game: ModeGame | null = null;
  private modeSettings = new Map<ModeId, ModeSettings>();
  private turnBase = 0;
  currentRound = 0;
  turnToken = 0;
  deadlineMs: number | null = null;
  deadlineExtensionUsed = false;
  round: RoundState = emptyRound();
  usedPromptKeys = new Set<string>();
  pendingDrawingRetry: PendingDrawingRetry | null = null;
  private pausedAtMs: number | null = null;
  currentRoundPromptViewers = new Set<string>();
  retiredScores = new Map<string, ScoreEntry>();
  awardStats = new Map<string, AwardStats>();
  createdAtMs: number;
  lastActiveMs: number;

  /** Displays attached by room code to a phone-created room: they watch but cannot control. */
  viewerDisplays = new Set<string>();
  /** True when a phone created the room; no display owns it. */
  createdByPhone: boolean;
  /** Creator's choice: will a shared screen be used? Only changes lobby hints. */
  hostScreen: boolean;
  customPack: string[] = [];
  customPackDropped = 0;
  /** 'none' (built-in), 'custom', or 'server:<name>'. */
  promptChoice = 'none';
  mixBuiltin = false;

  constructor(
    code: string,
    displayId: string | null,
    hostToken: string,
    nowMs: number,
    options: { createdByPhone?: boolean; hostScreen?: boolean } = {}
  ) {
    this.code = code;
    this.hostToken = hostToken;
    this.createdByPhone = options.createdByPhone ?? false;
    this.hostScreen = options.hostScreen ?? true;
    if (displayId !== null) {
      this.displays.add(displayId);
    }
    this.createdAtMs = nowMs;
    this.lastActiveMs = nowMs;
  }

  touch(nowMs: number): void {
    this.lastActiveMs = nowMs;
  }

  addDisplay(displayId: string, nowMs: number): void {
    this.touch(nowMs);
    this.displays.add(displayId);
  }

  addViewerDisplay(displayId: string, nowMs: number): void {
    this.touch(nowMs);
    this.viewerDisplays.add(displayId);
  }

  upsertPlayer(playerId: string, name: string, nowMs: number): void {
    const existing = this.players.get(playerId)?.sessionToken;
    const sessionToken = existing ? existing : `legacy:${playerId}`;
    this.upsertPlayerWithSession(playerId, sessionToken, name, nowMs);
  }

  upsertPlayerWithSession(
    playerId: string,
    sessionToken: string,
    name: string,
    nowMs: number,
    preferredAvatar?: unknown
  ): void {
    const known = this.players.get(playerId);
    if (known && known.sessionToken !== sessionToken) {
      throw new EngineError('invalid_player_session', 'This player identity belongs to another device.');
    }

    this.touch(nowMs);
    if (!this.players.has(playerId) && this.players.size >= MAX_PLAYERS) {
      this.makeRoomForPendingRetryPlayer(playerId);
      this.makeRoomForFreshLobbyPlayer(nowMs);
    }
    const hasRetryAssignment = this.pendingDrawingRetry?.prompts.has(playerId) ?? false;
    const joiningAsSpectator =
      (this.phase !== 'lobby' || this.pendingDrawingRetry !== null) &&
      !this.players.has(playerId) &&
      !hasRetryAssignment;

    // Spectators consume MAX_PLAYERS seats (same roster cap as active players).
    if (!this.players.has(playerId) && this.players.size >= MAX_PLAYERS) {
      throw new EngineError('room_full', `Rooms are capped at ${MAX_PLAYERS} players.`);
    }

    const player = this.players.get(playerId);
    if (player) {
      // Reconnect is identity recovery, not an implicit rename. The canonical name only
      // changes through setName, where collision handling can be applied deliberately.
      player.connected = true;
      player.disconnectedAtMs = null;
    } else {
      const restored = this.retiredScores.get(playerId) ?? null;
      this.retiredScores.delete(playerId);
      const requestedName = restored ? restored.name : name;
      const canonicalName = this.availablePlayerName(requestedName, null);
      this.players.set(playerId, {
        id: playerId,
        name: canonicalName,
        score: restored ? restored.score : 0,
        connected: true,
        spectator: joiningAsSpectator,
        joinedAtMs: nowMs,
        disconnectedAtMs: null,
        lastReactionMs: 0,
        sessionToken,
        hasPlayed: restored !== null,
        avatar: this.availableAvatar(restored?.avatar ?? preferredAvatar),
        lastThrowMs: {}
      });
    }
    this.ensureHost();
    this.syncPause(nowMs);
  }

  private makeRoomForFreshLobbyPlayer(nowMs: number): void {
    if (this.phase !== 'lobby' || this.currentRound !== 0 || this.pendingDrawingRetry !== null) {
      return;
    }
    let departed: Player | null = null;
    for (const player of sortedValues(this.players)) {
      if (
        player.connected ||
        player.disconnectedAtMs === null ||
        Math.max(0, nowMs - player.disconnectedAtMs) < LOBBY_SEAT_RECLAIM_AFTER_MS
      ) {
        continue;
      }
      // min_by_key (disconnected_at_ms, joined_at_ms, id); ties keep the first (sorted by id).
      if (
        departed === null ||
        player.disconnectedAtMs < (departed.disconnectedAtMs as number) ||
        (player.disconnectedAtMs === departed.disconnectedAtMs &&
          (player.joinedAtMs < departed.joinedAtMs ||
            (player.joinedAtMs === departed.joinedAtMs && cmp(player.id, departed.id) < 0)))
      ) {
        departed = player;
      }
    }
    if (departed) {
      this.players.delete(departed.id);
    }
  }

  private makeRoomForPendingRetryPlayer(replacementId: string): void {
    // Someone who has already seen a prompt this round cannot safely inherit another
    // player's prompt: they could identify the transferred truth during voting.
    if (this.currentRoundPromptViewers.has(replacementId)) {
      return;
    }
    const retry = this.pendingDrawingRetry;
    if (!retry) {
      return;
    }
    const departedId = retry.order.find((id) => {
      const p = this.players.get(id);
      return p !== undefined && !p.connected;
    });
    if (departedId === undefined) {
      return;
    }
    const departed = this.players.get(departedId);
    if (!departed) {
      return;
    }
    const prompt = retry.prompts.get(departedId);
    if (prompt === undefined) {
      return;
    }
    this.players.delete(departedId);
    retry.prompts.delete(departedId);
    retry.prompts.set(replacementId, prompt);
    this.currentRoundPromptViewers.add(replacementId);
    const slot = retry.order.indexOf(departedId);
    if (slot >= 0) {
      retry.order[slot] = replacementId;
    }
    if (departed.hasPlayed) {
      this.retiredScores.set(departed.id, {
        playerId: departed.id,
        name: departed.name,
        score: departed.score,
        avatar: departed.avatar
      });
    }
  }

  setName(playerId: string, name: string, nowMs: number): void {
    this.touch(nowMs);
    const player = this.players.get(playerId);
    if (!player) {
      throw new EngineError('not_joined', 'Join the room before setting a name.');
    }
    player.name = this.availablePlayerName(name, playerId);
  }

  setAvatar(playerId: string, avatar: unknown, nowMs: number): void {
    this.touch(nowMs);
    const player = this.players.get(playerId);
    if (!player) {
      throw new EngineError('not_joined', 'Join the room before picking a face.');
    }
    if (!isAvatarId(avatar)) {
      throw new EngineError('invalid_avatar', 'That face is not available.');
    }
    if ([...this.players.values()].some((other) => other.id !== playerId && other.avatar === avatar)) {
      throw new EngineError('avatar_taken', 'Someone else already has that face.');
    }
    player.avatar = avatar;
  }

  /** The preferred face if it is free, else a random free one (there are more faces than seats). */
  private availableAvatar(preferred: unknown): AvatarId {
    const taken = new Set([...this.players.values()].map((p) => p.avatar));
    if (isAvatarId(preferred) && !taken.has(preferred)) return preferred;
    const free = AVATARS.filter((a) => !taken.has(a.id));
    return free[Math.floor(rng.random() * free.length)].id;
  }

  /** Returns null when the throw is ignored (wrong phase, cooling down, gone). */
  submitThrow(
    playerId: string,
    item: unknown,
    nowMs: number
  ): { playerId: string; name: string; item: ThrowItem; atMs: number } | null {
    this.touch(nowMs);
    if (!isThrowItem(item)) {
      throw new EngineError('invalid_throw', 'You cannot throw that.');
    }
    const player = this.players.get(playerId);
    if (!player) {
      throw new EngineError('not_joined', 'Join the room before throwing things.');
    }
    if (this.phase !== 'finalScores' || !player.connected) return null;
    const last = player.lastThrowMs[item];
    const cooldown = item === 'bird' ? BIRD_RIDE_MS + THROW_COOLDOWN_MS : item === 'cat' ? CAT_COOLDOWN_MS : THROW_COOLDOWN_MS;
    if (last !== undefined && nowMs - last < cooldown) return null;
    if (item === 'bird') {
      const flying = [...this.players.values()].filter((p) => nowMs - (p.lastThrowMs.bird ?? -BIRD_RIDE_MS) < BIRD_RIDE_MS);
      if (flying.length >= MAX_BIRDS) return null;
    }
    if (item === 'cat') {
      const attacking = [...this.players.values()].filter((p) => nowMs - (p.lastThrowMs.cat ?? -CAT_ATTACK_MS) < CAT_ATTACK_MS);
      if (attacking.length >= MAX_CAT_ATTACKS) return null;
    }
    player.lastThrowMs[item] = nowMs;
    return { playerId, name: player.name, item, atMs: nowMs };
  }

  setSoundButtons(on: boolean, nowMs: number): EngineEvent {
    this.touch(nowMs);
    if (this.phase !== 'lobby') {
      throw new EngineError('invalid_phase', 'Room settings can only be changed in the lobby.');
    }
    this.soundButtons = on;
    return 'snapshot';
  }

  /** Anyone in a running game who is not busy drawing. */
  canPlaySounds(playerId: string): boolean {
    const player = this.players.get(playerId);
    if (!player?.connected || !this.soundButtons || this.pausedAtMs !== null) return false;
    if (this.phase === 'lobby' || this.phase === 'finalScores') return false;
    if (this.phase === 'drawing') return !this.round.prompts.has(playerId) || this.round.drawings.has(playerId);
    return !(this.game?.isDrawing?.(playerId) ?? false);
  }

  /** One sound at a time for the whole room. Returns null when the press is ignored. */
  playSound(
    playerId: string,
    sound: unknown,
    nowMs: number
  ): { playerId: string; name: string; sound: string; atMs: number } | null {
    this.touch(nowMs);
    const found = soundById(sound);
    if (!found) {
      throw new EngineError('invalid_sound', 'There is no such sound.');
    }
    if (!this.canPlaySounds(playerId)) return null;
    // A new phase cuts the sound off on every screen, so it also frees the lock.
    if (this.soundPhase === this.phase && nowMs < this.soundBusyUntilMs) return null;
    this.soundPhase = this.phase;
    this.soundBusyUntilMs = nowMs + found.ms + SOUND_GAP_MS;
    return { playerId, name: this.players.get(playerId)!.name, sound: found.id, atMs: nowMs };
  }

  private availablePlayerName(requestedName: string, excludedPlayerId: string | null): string {
    const base = sanitizeName(requestedName);
    const reserved = new Set<string>();
    for (const player of this.players.values()) {
      if (excludedPlayerId !== player.id) {
        reserved.add(normalizeText(player.name));
      }
    }
    if (!reserved.has(normalizeText(base))) {
      return base;
    }
    for (let number = 2; ; number += 1) {
      const suffix = ` ${number}`;
      const availableBaseChars = Math.max(0, MAX_NAME_LEN - [...suffix].length);
      const candidate = `${[...base].slice(0, availableBaseChars).join('')}${suffix}`;
      if (!reserved.has(normalizeText(candidate))) {
        return candidate;
      }
    }
  }

  updateSettings(settings: RoomSettings, nowMs: number): EngineEvent {
    this.touch(nowMs);
    if (this.phase !== 'lobby') {
      throw new EngineError('invalid_phase', 'Room settings can only be changed in the lobby.');
    }
    const normalized = normalizeRoomSettings(settings);
    const packChangedDuringRetry =
      this.pendingDrawingRetry !== null && this.pendingDrawingRetry.promptPackId !== normalized.promptPackId;
    if (packChangedDuringRetry) {
      this.abandonPendingDrawingRetry();
    }
    this.settings = normalized;
    return 'snapshot';
  }

  /** Before the first round a removed player leaves the lobby; during a game they are only disconnected and may come back. */
  kickPlayer(playerId: string, nowMs: number): void {
    if (!this.players.has(playerId)) {
      throw new EngineError('player_not_found', 'That player already left.');
    }
    if (this.phase === 'lobby' && this.currentRound === 0) {
      this.players.delete(playerId);
    }
    this.markDisconnected(playerId, nowMs);
  }

  setHostScreen(on: boolean): EngineEvent {
    this.hostScreen = on;
    return 'snapshot';
  }

  markDisconnected(clientId: string, nowMs: number): void {
    this.displays.delete(clientId);
    this.viewerDisplays.delete(clientId);
    const player = this.players.get(clientId);
    if (player) {
      if (player.connected) {
        player.disconnectedAtMs = nowMs;
      }
      player.connected = false;
    }
    if (this.displays.size > 0 || this.viewerDisplays.size > 0 || [...this.players.values()].some((p) => p.connected)) {
      this.touch(nowMs);
    }
    this.ensureHost();
    this.syncPause(nowMs);
  }

  /**
   * The first phone to take the host seat keeps it. While it is away someone else steps in
   * (earliest join among active phones, else any connected), but the first host gets the seat
   * back as soon as it reconnects, so a phone that locks its screen does not lose the room.
   */
  ensureHost(): void {
    if (this.firstHostId !== null && !this.players.has(this.firstHostId)) {
      this.firstHostId = null;
    }
    if (this.firstHostId !== null && this.players.get(this.firstHostId)?.connected) {
      this.hostPlayerId = this.firstHostId;
      return;
    }
    if (this.hostPlayerId !== null && this.players.get(this.hostPlayerId)?.connected) {
      return;
    }
    this.hostPlayerId = this.pickNextHostId();
    this.firstHostId ??= this.hostPlayerId;
  }

  private pickNextHostId(): string | null {
    const earliest = (spectatorsOk: boolean): string | null => {
      let best: Player | null = null;
      for (const player of sortedValues(this.players)) {
        if (player.connected && (spectatorsOk || !player.spectator)) {
          if (best === null || player.joinedAtMs < best.joinedAtMs) {
            best = player;
          }
        }
      }
      return best ? best.id : null;
    };
    return earliest(false) ?? earliest(true);
  }

  playerCanControl(playerId: string): boolean {
    return this.hostPlayerId === playerId && (this.players.get(playerId)?.connected ?? false);
  }

  playerSessionMatches(playerId: string, sessionToken: string): boolean {
    const player = this.players.get(playerId);
    return player === undefined || player.sessionToken === sessionToken;
  }

  /** Lobby (or final scores) only: choose which game this room plays. */
  setMode(modeId: ModeId, nowMs: number): EngineEvent {
    this.touch(nowMs);
    if (!isModeId(modeId) || !modeAvailable(modeId)) {
      throw new EngineError('invalid_mode', 'That game mode is not available.');
    }
    if (this.phase !== 'lobby' && this.phase !== 'finalScores') {
      throw new EngineError('invalid_phase', 'The game mode can only be changed in the lobby.');
    }
    if (this.phase === 'finalScores') {
      this.ensureFinalScoresUnlocked(nowMs);
      this.resetToLobby();
    }
    if (modeId !== this.modeId && this.pendingDrawingRetry !== null) {
      this.abandonPendingDrawingRetry();
    }
    this.modeId = modeId;
    return 'snapshot';
  }

  updateModeSettings(modeId: ModeId, raw: unknown, nowMs: number): EngineEvent {
    this.touch(nowMs);
    if (!isModeId(modeId) || !modeAvailable(modeId)) {
      throw new EngineError('invalid_mode', 'That game mode is not available.');
    }
    if (this.phase !== 'lobby') {
      throw new EngineError('invalid_phase', 'Mode settings can only be changed in the lobby.');
    }
    this.modeSettings.set(modeId, normalizeModeSettings(modeId, raw));
    return 'snapshot';
  }

  settingsForMode(modeId: ModeId): ModeSettings {
    return this.modeSettings.get(modeId) ?? defaultModeSettings(modeId);
  }

  allModeSettings(): Record<string, ModeSettings> {
    const out: Record<string, ModeSettings> = {};
    for (const meta of MODES) {
      if (modeAvailable(meta.id)) {
        out[meta.id] = this.settingsForMode(meta.id);
      }
    }
    return out;
  }

  /** Takes the pending live-stream payload a mode queued during its last action, if any. */
  takeModeStream(): unknown {
    return this.game?.takeStream?.() ?? null;
  }

  /** What `viewerId` may see of the running mode (null outside a mode game). */
  setCustomPack(raw: unknown, nowMs: number): EngineEvent {
    this.touch(nowMs);
    if (this.phase !== 'lobby' && this.phase !== 'finalScores') {
      throw new EngineError('invalid_phase', 'Prompts can only be changed in the lobby.');
    }
    const { entries, dropped } = cleanPack(raw);
    if (entries.length < PACK_MIN_ENTRIES) {
      throw new EngineError('pack_too_small', `A pack needs at least ${PACK_MIN_ENTRIES} different entries.`);
    }
    if (entries.length > PACK_MAX_ENTRIES) {
      throw new EngineError('pack_too_large', `A pack can hold at most ${PACK_MAX_ENTRIES} entries.`);
    }
    this.customPack = entries;
    this.customPackDropped = dropped;
    this.promptChoice = 'custom';
    return 'snapshot';
  }

  setPromptSource(choice: string, mix: boolean, nowMs: number): EngineEvent {
    this.touch(nowMs);
    if (this.phase !== 'lobby' && this.phase !== 'finalScores') {
      throw new EngineError('invalid_phase', 'Prompts can only be changed in the lobby.');
    }
    const known =
      choice === 'none' || (choice === 'custom' && this.customPack.length > 0) || getServerPack(choice) !== undefined;
    if (!known) {
      throw new EngineError('invalid_prompt_pack', 'That prompt pack is not available.');
    }
    this.promptChoice = choice;
    this.mixBuiltin = mix;
    return 'snapshot';
  }

  /** Prompts for this room: the chosen custom or server pack, plus `builtin` when mixed in. */
  promptPool(builtin: readonly string[]): readonly string[] {
    const chosen =
      this.promptChoice === 'custom' ? this.customPack : getServerPack(this.promptChoice)?.entries ?? null;
    if (!chosen || chosen.length === 0) return builtin;
    if (!this.mixBuiltin) return chosen;
    const seen = new Set(chosen.map((entry) => entry.toLocaleLowerCase()));
    return [...chosen, ...builtin.filter((entry) => !seen.has(entry.toLocaleLowerCase()))];
  }

  modeView(viewerId: string | null, role: 'display' | 'player'): unknown {
    return this.game ? this.game.view(viewerId, role) : null;
  }

  /** Client message for the running mode (drawing strokes, guesses, ...). */
  modeAction(playerId: string, action: string, payload: unknown, nowMs: number): EngineEvent {
    if (this.phase !== 'inGame' || !this.game) {
      throw new EngineError('invalid_phase', 'No game is running.');
    }
    if (action !== 'sync') this.ensureNotPaused();
    this.touch(nowMs);
    // Anyone watching (spectators, the TV) may ask for the live-drawing catch-up.
    if (action !== 'sync') this.ensureActivePlayer(playerId, 'Only connected players can play.');
    const event = this.game.action(playerId, action, payload, nowMs);
    this.syncFromGame(nowMs);
    return event;
  }

  /** A mode failed unexpectedly: end its game and return the room to the lobby. */
  abortGame(nowMs: number): void {
    this.touch(nowMs);
    this.resetToLobby();
  }

  /** The host stopped the game: drop it and return everyone to the lobby. */
  endGame(nowMs: number): EngineEvent {
    this.touch(nowMs);
    this.resetToLobby();
    return 'phaseChanged';
  }

  /**
   * Freezes a running game while too few phones are connected, and moves every timer
   * forward by the time spent frozen once they are back. True when that state changed.
   */
  private syncPause(nowMs: number): boolean {
    const needed = this.gameMode === 'practice' && !this.game ? 1 : MIN_PLAYERS;
    const short = this.phase !== 'lobby' && this.phase !== 'finalScores' && this.activePlayers().length < needed;
    if (short === (this.pausedAtMs !== null)) return false;
    if (short) {
      this.pausedAtMs = nowMs;
      return true;
    }
    const pausedMs = nowMs - (this.pausedAtMs as number);
    this.pausedAtMs = null;
    if (this.deadlineMs !== null) this.deadlineMs += pausedMs;
    this.game?.shift(pausedMs);
    const shown = this.round.presentation;
    if (shown) {
      this.round.presentation = {
        ...shown,
        startedAtMs: shown.startedAtMs + pausedMs,
        tallyAtMs: shown.tallyAtMs + pausedMs,
        spotlightAtMs: shown.spotlightAtMs + pausedMs,
        truthAtMs: shown.truthAtMs + pausedMs,
        scoresAtMs: shown.scoresAtMs + pausedMs,
        continueAtMs: shown.continueAtMs + pausedMs
      };
    }
    return true;
  }

  private ensureNotPaused(): void {
    if (this.pausedAtMs !== null) {
      throw new EngineError('game_paused', 'The game is paused until another player is back.');
    }
  }

  private resetToLobby(): void {
    this.pausedAtMs = null;
    this.game = null;
    this.phase = 'lobby';
    this.currentRound = 0;
    this.deadlineMs = null;
    this.deadlineExtensionUsed = false;
    this.turnToken += 1;
    this.round = emptyRound();
    this.pendingDrawingRetry = null;
    this.currentRoundPromptViewers.clear();
    this.awardStats.clear();
    this.promoteSpectators();
  }

  private modeHost(): ModeHost {
    return {
      activePlayers: () => this.activePlayers().map((p) => ({ id: p.id, name: p.name })),
      player: (id) => this.players.get(id),
      isHost: (id) => this.hostPlayerId === id,
      prompts: () => this.promptPool(SAFE_PROMPTS),
      words: (level) => this.promptPool(wordsFor(level)),
      addScore: (id, points) => {
        const player = this.players.get(id);
        if (player) player.score += points;
      },
      rng
    };
  }

  private startModeGame(nowMs: number): void {
    const definition = getModeDefinition(this.modeId);
    if (!definition) {
      throw new EngineError('invalid_mode', 'That game mode is not available.');
    }
    const meta = modeMeta(this.modeId);
    const connectedCount = [...this.players.values()].filter((p) => p.connected).length;
    if (connectedCount < meta.minPlayers) {
      throw new EngineError('not_enough_players', `Need at least ${meta.minPlayers} players to start ${meta.name}.`);
    }
    if (connectedCount > meta.maxPlayers) {
      throw new EngineError('too_many_players', `${meta.name} supports up to ${meta.maxPlayers} players.`);
    }
    // A fresh game with the phones currently present, like a drawful lobby start.
    for (const [id, player] of [...this.players.entries()]) {
      if (!player.connected) this.players.delete(id);
    }
    this.promoteSpectators();
    this.retiredScores.clear();
    this.awardStats.clear();
    for (const player of this.players.values()) {
      player.score = 0;
      player.hasPlayed = true;
    }
    this.turnBase = this.turnToken + 1;
    const game = definition.create(this.modeHost(), this.settingsForMode(this.modeId));
    game.start(nowMs); // may refuse (for example a pack that is too small) before anything changes
    this.game = game;
    this.phase = 'inGame';
    this.syncFromGame(nowMs);
  }

  private syncFromGame(nowMs: number): void {
    const game = this.game;
    if (!game) return;
    this.turnToken = this.turnBase + game.turnToken;
    this.deadlineMs = game.deadlineMs;
    this.currentRound = game.round;
    if (game.finished && this.phase !== 'finalScores') {
      this.phase = 'finalScores';
      this.deadlineMs = deadlineAfter(nowMs, FINAL_SCORES_CELEBRATION_SECONDS);
    }
  }

  private modeStartOrAdvance(nowMs: number): EngineEvent {
    if (this.phase === 'lobby') {
      this.startModeGame(nowMs);
      return 'phaseChanged';
    }
    if (this.phase === 'finalScores') {
      this.ensureFinalScoresUnlocked(nowMs);
      this.startModeGame(nowMs);
      return 'phaseChanged';
    }
    if (this.phase === 'inGame' && this.game) {
      const event = this.game.advance(nowMs);
      this.syncFromGame(nowMs);
      return event;
    }
    throw new EngineError('invalid_phase', 'The game cannot be advanced right now.');
  }

  handleStartOrAdvance(nowMs: number): EngineEvent {
    this.ensureNotPaused();
    this.touch(nowMs);
    if (this.modeId !== 'drawful') {
      return this.modeStartOrAdvance(nowMs);
    }
    switch (this.phase) {
      case 'lobby':
        this.startDrawingRound(nowMs, 'party');
        return 'phaseChanged';
      case 'finalScores':
        this.ensureFinalScoresUnlocked(nowMs);
        this.startDrawingRound(nowMs, 'party');
        return 'phaseChanged';
      case 'results': {
        if (this.round.presentation && nowMs < this.round.presentation.continueAtMs) {
          throw new EngineError('results_locked', 'Let the reveal land before continuing.');
        }
        if (this.advanceAfterResults(nowMs)) {
          return 'finalScores';
        }
        this.advanceIfReady(nowMs);
        return 'phaseChanged';
      }
      default:
        throw new EngineError(
          'invalid_phase',
          'The game can only be started or advanced from lobby, results, or final scores.'
        );
    }
  }

  handleStartPractice(nowMs: number): EngineEvent {
    this.touch(nowMs);
    if (this.modeId !== 'drawful') {
      throw new EngineError('invalid_mode', 'Practice is only available in the Fake It mode.');
    }
    switch (this.phase) {
      case 'lobby':
        this.startDrawingRound(nowMs, 'practice');
        return 'phaseChanged';
      case 'finalScores':
        this.ensureFinalScoresUnlocked(nowMs);
        this.startDrawingRound(nowMs, 'practice');
        return 'phaseChanged';
      default:
        throw new EngineError('invalid_phase', 'Practice can only be started from the lobby or final scores.');
    }
  }

  extendDeadline(turnToken: number, nowMs: number): EngineEvent {
    this.ensureTurnToken(turnToken);
    if (this.phase === 'lobby' || this.phase === 'results' || this.phase === 'finalScores' || this.phase === 'inGame') {
      throw new EngineError(
        'invalid_phase',
        'Only an active drawing, guessing, or voting timer can be extended.'
      );
    }
    if (this.deadlineMs === null) {
      throw new EngineError('missing_deadline', 'This turn does not have an active deadline.');
    }
    if (nowMs >= this.deadlineMs) {
      throw new EngineError('deadline_expired', 'Time is already up for this turn.');
    }
    if (this.deadlineExtensionUsed) {
      throw new EngineError('deadline_extension_used', 'This turn has already received extra time.');
    }
    this.touch(nowMs);
    this.deadlineMs = deadlineAfter(this.deadlineMs, DEADLINE_EXTENSION_SECONDS);
    this.deadlineExtensionUsed = true;
    return 'snapshot';
  }

  submitDrawing(playerId: string, turnToken: number, drawing: DrawingDoc, nowMs: number): EngineEvent {
    if (this.phase !== 'drawing') {
      throw new EngineError('invalid_phase', 'Drawings are only accepted during drawing.');
    }
    this.ensureTurnToken(turnToken);
    this.ensureSubmissionBeforeDeadline(nowMs);
    this.touch(nowMs);
    this.ensureActivePlayer(playerId, 'Only connected players can submit drawings.');
    if (!this.round.prompts.has(playerId)) {
      throw new EngineError(
        'not_round_player',
        'You rejoined after prompts were assigned. Watch this drawing round, then play the next one.'
      );
    }
    validateDrawing(drawing);
    if (this.round.drawings.has(playerId)) {
      throw new EngineError('duplicate_submission', 'Drawing already submitted.');
    }
    this.round.drawings.set(playerId, drawing);
    return this.advanceIfReady(nowMs) ?? 'snapshot';
  }

  submitGuess(playerId: string, turnToken: number, guess: string, nowMs: number): EngineEvent {
    if (this.phase !== 'guessing') {
      throw new EngineError('invalid_phase', 'Guesses are only accepted during guessing.');
    }
    this.ensureTurnToken(turnToken);
    this.ensureSubmissionBeforeDeadline(nowMs);
    this.touch(nowMs);
    this.ensureActiveNonArtist(playerId);
    if (this.round.guesses.has(playerId)) {
      throw new EngineError('duplicate_submission', 'Guess already submitted.');
    }
    this.round.guesses.set(playerId, sanitizeGuess(guess));
    return this.advanceIfReady(nowMs) ?? 'snapshot';
  }

  submitVote(playerId: string, turnToken: number, optionId: string, nowMs: number): EngineEvent {
    if (this.phase !== 'voting') {
      throw new EngineError('invalid_phase', 'Votes are only accepted during voting.');
    }
    this.ensureTurnToken(turnToken);
    this.ensureSubmissionBeforeDeadline(nowMs);
    this.touch(nowMs);
    this.ensureActiveNonArtist(playerId);
    if (this.round.votes.has(playerId)) {
      throw new EngineError('duplicate_submission', 'Vote already submitted.');
    }
    const option = this.round.votingOptions.find((candidate) => candidate.id === optionId);
    if (!option) {
      throw new EngineError('invalid_vote', 'That voting option is not available.');
    }
    if (this.fakeAuthorIdsForOption(option).includes(playerId)) {
      throw new EngineError('own_guess', 'Players cannot vote for their own fake answer.');
    }
    this.round.votes.set(playerId, optionId);
    return this.advanceIfReady(nowMs) ?? 'snapshot';
  }

  advanceIfReady(nowMs: number): EngineEvent | null {
    if (this.pausedAtMs !== null) return null;
    if (this.game && this.phase === 'inGame') {
      const event = this.game.rosterChanged(nowMs);
      this.syncFromGame(nowMs);
      return event;
    }
    let advanced = false;
    for (;;) {
      if (this.phase === 'drawing' && this.connectedDrawersDone()) {
        this.touch(nowMs);
        this.beginGuessing(nowMs);
      } else if (this.phase === 'guessing' && this.connectedGuessersDone()) {
        this.touch(nowMs);
        this.beginVoting(nowMs);
      } else if (this.phase === 'voting' && this.connectedVotersDone()) {
        this.touch(nowMs);
        this.finishVoting(nowMs);
      } else {
        break;
      }
      advanced = true;
    }
    return advanced ? 'phaseChanged' : null;
  }

  advanceIfExpired(nowMs: number): EngineEvent | null {
    const pauseChanged = this.syncPause(nowMs);
    if (this.pausedAtMs !== null) {
      if (nowMs - this.pausedAtMs < ABANDONED_AFTER_MS) return pauseChanged ? 'playerListChanged' : null;
      this.abandonPendingDrawingRetry();
      this.resetToLobby();
      return 'phaseChanged';
    }
    if (this.game && this.phase === 'inGame') {
      const event = this.game.tick(nowMs);
      this.syncFromGame(nowMs);
      if (event) this.touch(nowMs);
      return event;
    }
    if (this.deadlineMs === null || nowMs < this.deadlineMs) {
      return null;
    }
    let event: EngineEvent | null;
    switch (this.phase) {
      case 'drawing':
        if (this.round.drawings.size === 0) {
          this.resetToLobbyAfterEmptyDrawingTimeout();
        } else {
          this.beginGuessing(nowMs);
        }
        event = 'phaseChanged';
        break;
      case 'guessing':
        this.beginVoting(nowMs);
        event = 'phaseChanged';
        break;
      case 'voting':
        this.finishVoting(nowMs);
        event = 'phaseChanged';
        break;
      case 'results':
        event = this.advanceAfterResults(nowMs) ? 'finalScores' : 'phaseChanged';
        break;
      default:
        return null;
    }
    this.advanceIfReady(nowMs);
    this.touch(nowMs);
    return event;
  }

  submitReaction(
    playerId: string,
    emoji: string,
    nowMs: number
  ): { playerId: string; name: string; emoji: string; atMs: number } | null {
    this.touch(nowMs);
    if (this.phase !== 'guessing' && this.phase !== 'voting' && this.phase !== 'results') {
      return null;
    }
    if (!isAllowedReaction(emoji)) {
      throw new EngineError('invalid_reaction', 'That reaction is not available.');
    }
    const player = this.players.get(playerId);
    if (!player) {
      throw new EngineError('not_joined', 'Join the room before reacting.');
    }
    if (!player.connected) {
      return null;
    }
    // lastReactionMs == 0 means never reacted; do not treat epoch as a prior reaction.
    if (player.lastReactionMs > 0 && Math.max(0, nowMs - player.lastReactionMs) < REACTION_COOLDOWN_MS) {
      return null;
    }
    player.lastReactionMs = nowMs;
    return { playerId, name: player.name, emoji, atMs: nowMs };
  }

  isExpired(nowMs: number): boolean {
    return (
      this.displays.size === 0 &&
      this.viewerDisplays.size === 0 &&
      [...this.players.values()].every((p) => !p.connected) &&
      Math.max(0, nowMs - this.lastActiveMs) > ROOM_TTL_MS
    );
  }

  snapshot(serverNowMs: number): RoomSnapshot {
    const currentArtistId = this.round.currentArtistId;
    const currentArtistName = currentArtistId ? (this.players.get(currentArtistId)?.name ?? null) : null;
    const currentDrawing = currentArtistId ? (this.round.drawings.get(currentArtistId) ?? null) : null;

    const votingOptions: VotingOption[] =
      this.phase === 'voting'
        ? this.round.votingOptions.map((option) => ({
            id: option.id,
            text: option.text,
            authorPlayerId: null,
            authorName: null,
            isCorrect: false
          }))
        : this.round.votingOptions.map((option) => ({ ...option }));

    return {
      screenAttached: this.displays.size + this.viewerDisplays.size > 0,
      soundButtons: this.soundButtons,
      roomCode: this.code,
      phase: this.phase,
      gameMode: this.gameMode,
      players: this.publicPlayers(),
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
      settings: { ...this.settings },
      serverNowMs,
      currentRound: this.currentRound,
      totalRounds: this.totalRounds(),
      turnToken: this.turnToken,
      // No countdown (and so no auto-submit) on any screen while paused.
      deadlineMs: this.pausedAtMs === null ? this.deadlineMs : null,
      deadlineExtensionAvailable: this.pausedAtMs === null && this.deadlineExtensionAvailable(serverNowMs),
      paused: this.pausedAtMs !== null,
      currentArtistId,
      currentArtistName,
      currentDrawing,
      votingOptions,
      nailedIt: false,
      roundResult: this.round.result,
      resultPresentation: this.phase === 'results' ? this.round.presentation : null,
      gameAwards:
        this.phase === 'finalScores' && this.gameMode === 'party'
          ? gameAwards(this.awardStats, this.finalScores())
          : [],
      finalScores: this.finalScores(),
      drawingSubmittedIds: sortedKeys(this.round.drawings),
      guessSubmittedIds: sortedKeys(this.round.guesses),
      voteSubmittedIds: sortedKeys(this.round.votes),
      modeId: this.modeId,
      modeView: null,
      modeSettings: this.allModeSettings(),
      hostScreen: this.hostScreen,
      promptSource: {
        choice: this.promptChoice,
        mix: this.mixBuiltin,
        customCount: this.customPack.length,
        customDropped: this.customPackDropped,
        server: listServerPacks().map((pack) => ({ id: pack.id, name: pack.name, count: pack.entries.length }))
      }
    };
  }

  promptForPlayer(playerId: string): string | null {
    return this.round.prompts.get(playerId) ?? null;
  }

  playerNailedIt(playerId: string): boolean {
    if (this.phase !== 'voting') {
      return false;
    }
    const artistId = this.round.currentArtistId;
    if (artistId === null) {
      return false;
    }
    const correctAnswer = this.round.prompts.get(artistId);
    const guess = this.round.guesses.get(playerId);
    const optionId = this.round.votes.get(playerId);
    if (correctAnswer === undefined || guess === undefined || optionId === undefined) {
      return false;
    }
    return (
      normalizeAnswer(guess) === normalizeAnswer(correctAnswer) &&
      this.round.votingOptions.some((option) => option.id === optionId && option.isCorrect)
    );
  }

  playerAuthoredVotingOption(playerId: string, optionId: string): boolean {
    const option = this.round.votingOptions.find((candidate) => candidate.id === optionId);
    return option !== undefined && this.fakeAuthorIdsForOption(option).includes(playerId);
  }

  private startDrawingRound(nowMs: number, requestedMode: GameMode | null): void {
    const abandoningRetryForNewMode =
      this.phase === 'lobby' &&
      this.pendingDrawingRetry !== null &&
      requestedMode !== null &&
      requestedMode !== this.gameMode;
    if (this.phase === 'lobby' && this.pendingDrawingRetry !== null && !abandoningRetryForNewMode) {
      this.resumePendingDrawingRound(nowMs);
      return;
    }

    const nextMode = requestedMode ?? this.gameMode;
    const builtinPack = promptPackPrompts(this.settings.promptPackId);
    const promptPack = builtinPack ? this.promptPool(builtinPack) : undefined;
    if (!promptPack) {
      throw new EngineError('invalid_prompt_pack', 'That prompt pack is not available.');
    }
    const connectedCount = [...this.players.values()].filter((p) => p.connected).length;
    if (requestedMode === 'party' && connectedCount < MIN_PLAYERS) {
      throw new EngineError('not_enough_players', `Need at least ${MIN_PLAYERS} players to start Party mode.`);
    }
    if (requestedMode === 'practice' && connectedCount !== PRACTICE_PLAYERS) {
      throw new EngineError('practice_requires_one_player', 'Practice mode requires exactly one connected phone.');
    }
    if (requestedMode === null && connectedCount < PRACTICE_PLAYERS) {
      throw new EngineError('not_enough_players', 'Need at least one connected player to continue.');
    }
    if (promptPack.length < connectedCount) {
      throw new EngineError(
        'prompt_pack_exhausted',
        'The selected prompt pack cannot supply a unique prompt for every player.'
      );
    }
    let availablePrompts = promptPack.filter((prompt) => !this.usedPromptKeys.has(normalizeText(prompt)));
    if (availablePrompts.length < connectedCount) {
      this.usedPromptKeys.clear();
      availablePrompts = [...promptPack];
    }

    if (abandoningRetryForNewMode) {
      // Switching modes explicitly starts a fresh game. Keep prompt history so phones do
      // not immediately receive prompts seen during the abandoned blank drawing round.
      this.abandonPendingDrawingRetry();
    }

    if (this.phase === 'results') {
      // Keep the game roster, scores, and reconnect credentials stable between rounds.
      // Party mode promotes connected late-join spectators. Practice mode preserves
      // spectator status. Disconnected players sit this whole round out even if they
      // reconnect, then return on the next drawing round.
      for (const player of this.players.values()) {
        player.spectator = nextMode === 'party' ? !player.connected : player.spectator || !player.connected;
      }
    } else {
      // A lobby start or Play Again begins a fresh game with the phones currently present.
      for (const [id, player] of [...this.players.entries()]) {
        if (!player.connected) {
          this.players.delete(id);
        }
      }
      this.promoteSpectators();
    }

    if (this.currentRound === 0 || this.phase === 'finalScores') {
      this.currentRound = 1;
      this.retiredScores.clear();
      this.awardStats.clear();
      for (const player of this.players.values()) {
        player.score = 0;
        player.hasPlayed = false;
      }
    } else {
      this.currentRound += 1;
    }

    this.gameMode = nextMode;
    this.phase = 'drawing';
    this.turnToken += 1;
    this.deadlineMs = deadlineAfter(nowMs, this.settings.drawSeconds);
    this.deadlineExtensionUsed = false;
    this.round = emptyRound();

    const playerIds = shuffle(this.activePlayers().map((p) => p.id));
    this.round.order = [...playerIds];
    this.currentRoundPromptViewers = new Set(playerIds);

    availablePrompts = shuffle(availablePrompts);
    for (let i = 0; i < Math.min(playerIds.length, availablePrompts.length); i += 1) {
      const playerId = playerIds[i];
      const prompt = availablePrompts[i];
      this.usedPromptKeys.add(normalizeText(prompt));
      this.round.prompts.set(playerId, prompt);
      const player = this.players.get(playerId);
      if (player) {
        player.hasPlayed = true;
      }
    }
  }

  private resumePendingDrawingRound(nowMs: number): void {
    const retry = this.pendingDrawingRetry;
    if (!retry) {
      throw new EngineError('missing_retry', 'No drawing round is waiting.');
    }
    const connectedAssignedCount = [...retry.prompts.keys()].filter(
      (id) => this.players.get(id)?.connected ?? false
    ).length;
    const disconnectedAssignments = retry.order.filter((id) => !(this.players.get(id)?.connected ?? false));
    const connectedReplacements = sortedValues(this.players)
      .filter((p) => p.connected && !retry.prompts.has(p.id) && !this.currentRoundPromptViewers.has(p.id))
      .map((p): [number, string] => [p.joinedAtMs, p.id])
      .sort((a, b) => a[0] - b[0] || cmp(a[1], b[1]));
    const replacementCount = Math.min(disconnectedAssignments.length, connectedReplacements.length);
    if (connectedAssignedCount + replacementCount < PRACTICE_PLAYERS) {
      throw new EngineError(
        'not_enough_players',
        'At least one player needs to reconnect or join before retrying this round.'
      );
    }

    this.pendingDrawingRetry = null;
    const pairs = Math.min(disconnectedAssignments.length, connectedReplacements.length);
    for (let i = 0; i < pairs; i += 1) {
      const departedId = disconnectedAssignments[i];
      const replacementId = connectedReplacements[i][1];
      const prompt = retry.prompts.get(departedId);
      if (prompt === undefined) {
        continue;
      }
      retry.prompts.delete(departedId);
      retry.prompts.set(replacementId, prompt);
      this.currentRoundPromptViewers.add(replacementId);
      const slot = retry.order.indexOf(departedId);
      if (slot >= 0) {
        retry.order[slot] = replacementId;
      }
      const departed = this.players.get(departedId);
      if (departed) {
        departed.spectator = true;
      }
      const replacement = this.players.get(replacementId);
      if (replacement) {
        replacement.spectator = false;
      }
    }
    this.phase = 'drawing';
    this.turnToken += 1;
    this.deadlineMs = deadlineAfter(nowMs, this.settings.drawSeconds);
    this.deadlineExtensionUsed = false;
    this.round = { ...emptyRound(), prompts: retry.prompts, order: retry.order };
    for (const playerId of this.round.prompts.keys()) {
      const player = this.players.get(playerId);
      if (player) {
        player.hasPlayed = true;
      }
    }
  }

  private beginGuessing(nowMs: number): void {
    const artistId = this.nextArtistWithDrawing();
    if (artistId === null) {
      throw new EngineError('no_drawings', 'No drawings were submitted before the timer ended.');
    }
    this.phase = 'guessing';
    this.turnToken += 1;
    this.deadlineMs = deadlineAfter(nowMs, this.settings.guessSeconds);
    this.deadlineExtensionUsed = false;
    this.round.currentArtistId = artistId;
    this.round.guesses.clear();
    this.round.votes.clear();
    this.round.votingOptions = [];
    this.round.result = null;
  }

  private beginVoting(nowMs: number): void {
    const artistId = this.round.currentArtistId;
    if (artistId === null) {
      throw new EngineError('missing_artist', 'No drawing is active.');
    }
    const correctAnswer = this.round.prompts.get(artistId);
    if (correctAnswer === undefined) {
      throw new EngineError('missing_prompt', 'No prompt is active.');
    }

    const normalizedCorrectAnswer = normalizeAnswer(correctAnswer);
    const options: VotingOption[] = [
      { id: '', text: correctAnswer, authorPlayerId: null, authorName: null, isCorrect: true }
    ];
    const nailedItPlayerIds: string[] = [];
    const fakeGroups = new Map<string, { guess: string; authorIds: string[] }>();

    for (const [playerId, guess] of sortedEntries(this.round.guesses)) {
      const normalizedGuess = normalizeAnswer(guess);
      if (normalizedGuess === normalizedCorrectAnswer) {
        nailedItPlayerIds.push(playerId);
        continue;
      }
      const group = fakeGroups.get(normalizedGuess) ?? { guess, authorIds: [] };
      group.authorIds.push(playerId);
      fakeGroups.set(normalizedGuess, group);
    }

    for (const { guess, authorIds } of sortedValues(fakeGroups)) {
      const primaryAuthorId = authorIds[0];
      if (primaryAuthorId === undefined) {
        throw new EngineError('missing_author', 'A fake answer has no author.');
      }
      options.push({
        id: '',
        text: guess,
        authorPlayerId: primaryAuthorId,
        authorName: this.players.get(primaryAuthorId)?.name ?? null,
        isCorrect: false
      });
    }

    const shuffled = shuffle(options);
    shuffled.forEach((option, index) => {
      option.id = `option-${index}`;
    });
    this.round.votingOptions = shuffled;
    this.round.votes.clear();
    const correctOption = shuffled.find((option) => option.isCorrect);
    if (!correctOption) {
      throw new EngineError('missing_truth', 'No correct voting option exists.');
    }
    for (const playerId of nailedItPlayerIds) {
      this.round.votes.set(playerId, correctOption.id);
    }
    if (shuffled.length < 2) {
      this.finishVoting(nowMs);
      return;
    }
    this.phase = 'voting';
    this.turnToken += 1;
    this.deadlineMs = deadlineAfter(nowMs, this.settings.voteSeconds);
    this.deadlineExtensionUsed = false;
  }

  private finishVoting(nowMs: number): void {
    const artistId = this.round.currentArtistId;
    if (artistId === null) {
      throw new EngineError('missing_artist', 'No drawing is active.');
    }
    const correctAnswer = this.round.prompts.get(artistId);
    if (correctAnswer === undefined) {
      throw new EngineError('missing_prompt', 'No prompt is active.');
    }

    const breakdownByOption = new Map<string, string[]>();
    const correctVoterNames: string[] = [];
    const pendingScoreEvents: PendingScoreEvent[] = [];

    for (const [voterId, optionId] of sortedEntries(this.round.votes)) {
      const voterName = this.players.get(voterId)?.name ?? 'Unknown';
      const names = breakdownByOption.get(optionId) ?? [];
      names.push(voterName);
      breakdownByOption.set(optionId, names);

      const option = this.round.votingOptions.find((item) => item.id === optionId);
      if (!option) {
        continue;
      }
      if (option.isCorrect) {
        correctVoterNames.push(voterName);
        if (this.gameMode === 'party') {
          pendingScoreEvents.push({
            kind: 'foundTruth',
            playerId: voterId,
            points: 200,
            relatedPlayerId: artistId
          });
          pendingScoreEvents.push({
            kind: 'artistClarity',
            playerId: artistId,
            points: 100,
            relatedPlayerId: voterId
          });
        }
      } else if (this.gameMode === 'party') {
        const authorIds = this.fakeAuthorIdsForOption(option);
        const authorCount = authorIds.length;
        if (authorCount > 0) {
          const basePoints = Math.trunc(50 / authorCount);
          const remainder = 50 % authorCount;
          authorIds.forEach((authorId, index) => {
            pendingScoreEvents.push({
              kind: 'fooledPlayer',
              playerId: authorId,
              points: basePoints + (index < remainder ? 1 : 0),
              relatedPlayerId: voterId
            });
          });
        }
      }
    }

    const eligibleVoterIds = sortedKeys(this.round.prompts).filter(
      (id) => id !== artistId && (this.round.votes.has(id) || (this.players.get(id)?.connected ?? false))
    );
    const nobodyFoundIt =
      this.round.votes.size > 0 && correctVoterNames.length === 0 && eligibleVoterIds.length > 0;
    const perfectTruth =
      eligibleVoterIds.length > 0 &&
      eligibleVoterIds.every((voterId) => {
        const optionId = this.round.votes.get(voterId);
        return (
          optionId !== undefined &&
          this.round.votingOptions.some((option) => option.id === optionId && option.isCorrect)
        );
      });

    if (nobodyFoundIt && this.gameMode === 'party') {
      pendingScoreEvents.push({ kind: 'nobodyFoundIt', playerId: artistId, points: 50, relatedPlayerId: null });
    }
    if (perfectTruth && this.gameMode === 'party') {
      for (const voterId of eligibleVoterIds) {
        pendingScoreEvents.push({
          kind: 'perfectTruth',
          playerId: artistId,
          points: 25,
          relatedPlayerId: voterId
        });
      }
    }

    const { deltaByPlayer, events: scoreEvents } = applyScoreEvents(this.players, pendingScoreEvents);

    recordAwards(this.awardStats, scoreEvents);
    const breakdown = this.round.votingOptions.map((option) => ({
      optionId: option.id,
      optionText: option.text,
      voterNames: breakdownByOption.get(option.id) ?? [],
      isCorrect: option.isCorrect,
      authorName: option.isCorrect
        ? null
        : this.fakeAuthorIdsForOption(option)
            .map((id) => this.players.get(id)?.name)
            .filter((name): name is string => name !== undefined)
            .join(' & ')
    }));

    const artistName = this.players.get(artistId)?.name ?? 'Unknown';
    const scoreDeltas = sortedValues(this.players).map((player) => ({
      playerId: player.id,
      name: player.name,
      delta: deltaByPlayer.get(player.id) ?? 0,
      scoreAfter: player.score
    }));

    const { show, deadline } = presentation(breakdown, nowMs, this.settings.resultsSeconds);
    this.round.presentation = show;
    this.round.result = {
      artistId,
      artistName,
      correctAnswer,
      correctVoterNames,
      breakdown,
      scoreDeltas,
      scoreEvents,
      nobodyFoundIt,
      perfectTruth
    };
    this.phase = 'results';
    this.turnToken += 1;
    this.deadlineMs = deadline;
    this.deadlineExtensionUsed = false;
  }

  private resetToLobbyAfterEmptyDrawingTimeout(): void {
    this.pendingDrawingRetry = {
      promptPackId: this.settings.promptPackId,
      prompts: this.round.prompts,
      order: this.round.order
    };
    this.phase = 'lobby';
    this.deadlineMs = null;
    this.deadlineExtensionUsed = false;
    this.turnToken += 1;
    this.round = emptyRound();
  }

  private abandonPendingDrawingRetry(): void {
    this.pendingDrawingRetry = null;
    this.currentRound = 0;
    this.currentRoundPromptViewers.clear();
    // The hidden retry made new arrivals spectators so they could not join its preserved
    // assignment. Once that assignment is abandoned, this is a fresh lobby again and every
    // connected phone must count toward Party / Practice readiness.
    this.promoteSpectators();
  }

  private advanceAfterResults(nowMs: number): boolean {
    if (this.hasNextArtistWithDrawing()) {
      this.beginGuessing(nowMs);
      return false;
    }
    if (this.currentRound >= this.totalRounds()) {
      this.phase = 'finalScores';
      this.deadlineMs = deadlineAfter(nowMs, FINAL_SCORES_CELEBRATION_SECONDS);
      this.deadlineExtensionUsed = false;
      return true;
    }
    this.startDrawingRound(nowMs, null);
    return false;
  }

  private nextArtistWithDrawing(): string | null {
    while (this.round.currentIndex < this.round.order.length) {
      const candidate = this.round.order[this.round.currentIndex];
      this.round.currentIndex += 1;
      if (this.round.drawings.has(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  private hasNextArtistWithDrawing(): boolean {
    return this.round.order.slice(this.round.currentIndex).some((id) => this.round.drawings.has(id));
  }

  private promoteSpectators(): void {
    for (const player of this.players.values()) {
      player.spectator = false;
    }
  }

  private ensureActiveNonArtist(playerId: string): void {
    this.ensureActivePlayer(playerId, 'Only connected players can submit.');
    if (!this.round.prompts.has(playerId)) {
      throw new EngineError('not_round_player', 'Watch this round, then join the next drawing round.');
    }
    if (this.round.currentArtistId === playerId) {
      throw new EngineError('artist_action', 'The artist skips this step.');
    }
  }

  private ensureActivePlayer(playerId: string, disconnectedMessage: string): void {
    this.ensureConnectedPlayer(playerId, disconnectedMessage);
    if (this.players.get(playerId)?.spectator) {
      throw new EngineError('spectator', 'Spectators can watch but cannot submit.');
    }
  }

  private ensureConnectedPlayer(playerId: string, disconnectedMessage: string): void {
    const player = this.players.get(playerId);
    if (!player) {
      throw new EngineError('not_joined', 'Only joined players can submit.');
    }
    if (!player.connected) {
      throw new EngineError('not_connected', disconnectedMessage);
    }
  }

  private ensureTurnToken(turnToken: number): void {
    this.ensureNotPaused();
    if (this.turnToken !== turnToken) {
      throw new EngineError('stale_turn', 'That submission belongs to an old turn.');
    }
  }

  private ensureSubmissionBeforeDeadline(nowMs: number): void {
    if (this.deadlineMs !== null && nowMs >= this.deadlineMs) {
      throw new EngineError('deadline_expired', 'Time is up for this turn. Wait for the next action.');
    }
  }

  private fakeAuthorIdsForOption(option: VotingOption): string[] {
    if (option.isCorrect) {
      return [];
    }
    const normalizedOption = normalizeAnswer(option.text);
    return sortedEntries(this.round.guesses)
      .filter(([, guess]) => normalizeAnswer(guess) === normalizedOption)
      .map(([playerId]) => playerId);
  }

  private eligibleVoterCount(): number {
    return this.activePlayers().filter(
      (p) => this.round.prompts.has(p.id) && this.round.currentArtistId !== p.id
    ).length;
  }

  private connectedDrawersDone(): boolean {
    const drawers = this.activePlayers().filter((p) => this.round.prompts.has(p.id));
    return drawers.length > 0 && drawers.every((p) => this.round.drawings.has(p.id));
  }

  private connectedGuessersDone(): boolean {
    return this.eligibleVoterCount() === 0 || this.connectedSubmissionsDone(this.round.guesses);
  }

  private connectedVotersDone(): boolean {
    return this.eligibleVoterCount() === 0 || this.connectedSubmissionsDone(this.round.votes);
  }

  private connectedSubmissionsDone(submissions: Map<string, string>): boolean {
    return this.activePlayers()
      .filter((p) => this.round.prompts.has(p.id) && this.round.currentArtistId !== p.id)
      .every((p) => submissions.has(p.id));
  }

  publicPlayers(): PlayerPublic[] {
    return sortedValues(this.players).map((player) => ({
      id: player.id,
      name: player.name,
      score: player.score,
      connected: player.connected,
      spectator: player.spectator,
      isHost: this.hostPlayerId === player.id,
      avatar: player.avatar
    }));
  }

  finalScores(): ScoreEntry[] {
    const scoresByPlayer = new Map(this.retiredScores);
    for (const player of this.players.values()) {
      if (player.hasPlayed) {
        scoresByPlayer.set(player.id, {
          playerId: player.id,
          name: player.name,
          score: player.score,
          avatar: player.avatar
        });
      }
    }
    return sortedValues(scoresByPlayer).sort((a, b) => b.score - a.score || cmp(a.name, b.name));
  }

  totalRounds(): number {
    if (this.game) return this.game.totalRounds;
    return this.gameMode === 'party' ? this.settings.rounds : 1;
  }

  private deadlineExtensionAvailable(nowMs: number): boolean {
    const timedPhase = this.phase === 'drawing' || this.phase === 'guessing' || this.phase === 'voting';
    return timedPhase && !this.deadlineExtensionUsed && this.deadlineMs !== null && nowMs < this.deadlineMs;
  }

  private ensureFinalScoresUnlocked(nowMs: number): void {
    if (this.deadlineMs !== null && nowMs < this.deadlineMs) {
      throw new EngineError('final_scores_locked', 'Let the final scores land before starting again.');
    }
  }

  private activePlayers(): Player[] {
    return sortedValues(this.players).filter(isActive);
  }
}

function isActive(player: Player): boolean {
  return player.connected && !player.spectator;
}

export function generateRoomCode(existing: Set<string>): string {
  for (;;) {
    let code = '';
    for (let i = 0; i < 4; i += 1) {
      code += String.fromCharCode(65 + Math.floor(rng.random() * 26));
    }
    if (!existing.has(code)) {
      return code;
    }
  }
}

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

function normalizeRoomSettings(input: RoomSettings): RoomSettings {
  const settings: RoomSettings = {
    promptPackId: input.promptPackId.trim() as PromptPackId,
    rounds: clamp(input.rounds, MIN_ROUNDS, MAX_ROUNDS),
    drawSeconds: clamp(input.drawSeconds, MIN_DRAW_SECONDS, MAX_DRAW_SECONDS),
    guessSeconds: clamp(input.guessSeconds, MIN_GUESS_SECONDS, MAX_GUESS_SECONDS),
    voteSeconds: clamp(input.voteSeconds, MIN_VOTE_SECONDS, MAX_VOTE_SECONDS),
    resultsSeconds: clamp(input.resultsSeconds, MIN_RESULTS_SECONDS, MAX_RESULTS_SECONDS)
  };
  validateRoomSettings(settings);
  return settings;
}

const inRange = (value: number, min: number, max: number): boolean => value >= min && value <= max;

export function validateRoomSettings(settings: RoomSettings): void {
  if (!inRange(settings.rounds, MIN_ROUNDS, MAX_ROUNDS)) {
    throw new EngineError('invalid_settings', `Rounds must be between ${MIN_ROUNDS} and ${MAX_ROUNDS}.`);
  }
  if (!inRange(settings.drawSeconds, MIN_DRAW_SECONDS, MAX_DRAW_SECONDS)) {
    throw new EngineError(
      'invalid_settings',
      `Drawing time must be between ${MIN_DRAW_SECONDS} and ${MAX_DRAW_SECONDS} seconds.`
    );
  }
  if (!inRange(settings.guessSeconds, MIN_GUESS_SECONDS, MAX_GUESS_SECONDS)) {
    throw new EngineError(
      'invalid_settings',
      `Guessing time must be between ${MIN_GUESS_SECONDS} and ${MAX_GUESS_SECONDS} seconds.`
    );
  }
  if (!inRange(settings.voteSeconds, MIN_VOTE_SECONDS, MAX_VOTE_SECONDS)) {
    throw new EngineError(
      'invalid_settings',
      `Voting time must be between ${MIN_VOTE_SECONDS} and ${MAX_VOTE_SECONDS} seconds.`
    );
  }
  if (!inRange(settings.resultsSeconds, MIN_RESULTS_SECONDS, MAX_RESULTS_SECONDS)) {
    throw new EngineError(
      'invalid_settings',
      `Results time must be between ${MIN_RESULTS_SECONDS} and ${MAX_RESULTS_SECONDS} seconds.`
    );
  }
  if (!promptPackPrompts(settings.promptPackId)) {
    throw new EngineError('invalid_prompt_pack', 'That prompt pack is not available.');
  }
}

function deadlineAfter(nowMs: number, seconds: number): number {
  return nowMs + seconds * 1000;
}

function isAllowedReaction(emoji: string): boolean {
  return (ALLOWED_REACTIONS as readonly string[]).includes(emoji);
}

function applyScoreEvents(
  players: Map<string, Player>,
  pending: PendingScoreEvent[]
): { deltaByPlayer: Map<string, number>; events: ScoreEvent[] } {
  const deltaByPlayer = new Map<string, number>();
  for (const id of players.keys()) {
    deltaByPlayer.set(id, 0);
  }
  const events: ScoreEvent[] = [];
  for (const event of pending) {
    const relatedPlayerName = event.relatedPlayerId ? (players.get(event.relatedPlayerId)?.name ?? null) : null;
    const player = players.get(event.playerId);
    if (!player) {
      continue;
    }
    player.score += event.points;
    deltaByPlayer.set(event.playerId, (deltaByPlayer.get(event.playerId) ?? 0) + event.points);
    events.push({
      kind: event.kind,
      playerId: player.id,
      name: player.name,
      points: event.points,
      relatedPlayerId: event.relatedPlayerId,
      relatedPlayerName
    });
  }
  return { deltaByPlayer, events };
}

const takeChars = (text: string, count: number): string => [...text].slice(0, count).join('');

export function sanitizeName(name: string): string {
  const trimmed = name.trim();
  return takeChars(trimmed === '' ? 'Player' : trimmed, MAX_NAME_LEN);
}

export function sanitizeGuess(guess: string): string {
  const trimmed = guess.trim();
  if (trimmed === '') {
    throw new EngineError('empty_guess', 'Enter a guess before submitting.');
  }
  return takeChars(trimmed, MAX_GUESS_LEN);
}

export function validateDrawing(drawing: DrawingDoc): void {
  if (drawing.width !== CANVAS_WIDTH || drawing.height !== CANVAS_HEIGHT) {
    throw new EngineError('invalid_drawing_size', 'Drawing uses an unsupported canvas size.');
  }
  if (drawing.strokes.length === 0) {
    throw new EngineError('blank_drawing', 'Draw at least one stroke before submitting.');
  }
  if (drawing.strokes.length > MAX_STROKES) {
    throw new EngineError('drawing_too_large', 'Drawing has too many strokes.');
  }
  for (const stroke of drawing.strokes) {
    validateStroke(stroke);
  }
}

function validateStroke(stroke: DrawingDoc['strokes'][number]): void {
  if (stroke.points.length > MAX_POINTS_PER_STROKE) {
    throw new EngineError('stroke_too_large', 'A stroke has too many points.');
  }
  if (stroke.points.length < 2) {
    throw new EngineError('stroke_too_short', 'A stroke needs at least two points.');
  }
  if (stroke.fill && stroke.points.length !== 2) {
    throw new EngineError('invalid_drawing', 'A fill marks one spot.');
  }
  if (stroke.size === 0 || stroke.size > 32) {
    throw new EngineError('invalid_brush', 'Brush size is outside the allowed range.');
  }
  if (!isValidColor(stroke.color)) {
    throw new EngineError('invalid_color', 'Stroke color must be a hex color.');
  }
  for (const { x, y } of stroke.points) {
    if (x >= CANVAS_WIDTH || y >= CANVAS_HEIGHT) {
      throw new EngineError('point_out_of_bounds', 'Drawing point is outside the canvas.');
    }
  }
}

function isValidColor(color: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(color);
}

export function normalizeAnswer(text: string): string {
  return normalizeText(text.replace(/[‘’]/g, "'"));
}

export function normalizeText(text: string): string {
  return text
    .normalize('NFC')
    .split(/\s+/)
    .filter((part) => part !== '')
    .join(' ')
    .toLowerCase();
}
