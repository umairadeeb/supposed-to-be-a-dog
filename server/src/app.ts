import { registerBuiltinModes } from './modes/index';
import { loadServerPacks, setServerPacks } from './packs';
import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import type {
  ModeId,
  GamePhase,
  Role,
  RoomSettings,
  RoomSnapshot,
  ServerMessage,
  DrawingDoc
} from '../../shared/protocol';
import { EngineError, Room, generateRoomCode, type EngineEvent } from './engine';
import { createRequestHandler } from './http';
import { log } from './log';
import { parseClientMessage, type ClientMessage } from './messages';
import { Connection, deliverMany, SessionKey, type OutboundMessage } from './session';

/** Largest valid message is a full drawing (about 0.8 MB); anything bigger is rejected by ws. */
export const MAX_FRAME_BYTES = 1024 * 1024;
/** Per-connection token bucket: heartbeats and submissions stay far below this. */
export const RATE_LIMIT_BURST = 40;
export const RATE_LIMIT_PER_SECOND = 20;
const MAINTENANCE_INTERVAL_MS = 1000;
const SILENT_SOCKET_MS = 45_000;
const UUID_RE = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32})$/i;

export interface AppOptions {
  staticDir: string;
  now?: () => number;
  env?: Record<string, string | undefined>;
  /** Tests drive maintenance by hand. */
  autoMaintenance?: boolean;
}

/** Hobby-sized ceiling so a flood of creations cannot exhaust memory. */
export const MAX_ROOMS = 200;
/** Wrong-room-code guesses allowed per source per window before a cool-down. */
export const JOIN_FAILURES_BEFORE_BLOCK = 10;
export const JOIN_WINDOW_MS = 60_000;
export const JOIN_BLOCK_MS = 60_000;
const MAX_ROOM_CREATIONS_PER_MINUTE = 6;

interface Attempts {
  failures: number;
  windowStart: number;
  blockedUntil: number;
}

interface WsQuery {
  room: string | null;
  role: Role;
  clientId: string | null;
  sessionToken: string | null;
  hostToken: string | null;
}

export class AppState {
  rooms = new Map<string, Room>();
  connections = new Map<string, Connection>();
  private attempts = new Map<string, Attempts>();
  private creations = new Map<string, number[]>();

  constructor(readonly now: () => number) {}

  /** True while this source is cooling down after too many wrong room codes. */
  isBlocked(source: string): boolean {
    const entry = this.attempts.get(source);
    return entry !== undefined && this.now() < entry.blockedUntil;
  }

  recordJoinFailure(source: string): void {
    const now = this.now();
    let entry = this.attempts.get(source);
    if (!entry || now - entry.windowStart > JOIN_WINDOW_MS) {
      entry = { failures: 0, windowStart: now, blockedUntil: 0 };
      this.attempts.set(source, entry);
    }
    entry.failures += 1;
    if (entry.failures >= JOIN_FAILURES_BEFORE_BLOCK) {
      entry.blockedUntil = now + JOIN_BLOCK_MS;
      entry.failures = 0;
      entry.windowStart = now;
    }
  }

  /** At most a few room creations per source per minute. */
  allowCreation(source: string): boolean {
    const now = this.now();
    const recent = (this.creations.get(source) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= MAX_ROOM_CREATIONS_PER_MINUTE) {
      this.creations.set(source, recent);
      return false;
    }
    recent.push(now);
    this.creations.set(source, recent);
    return true;
  }

  pruneAttempts(): void {
    const now = this.now();
    for (const [source, entry] of this.attempts) {
      if (now > entry.blockedUntil && now - entry.windowStart > JOIN_WINDOW_MS) this.attempts.delete(source);
    }
    for (const [source, times] of this.creations) {
      if (!times.some((t) => now - t < 60_000)) this.creations.delete(source);
    }
  }

  connection(session: SessionKey): Connection | undefined {
    const conn = this.connections.get(session.clientId);
    return conn && conn.matches(session) ? conn : undefined;
  }

  removeConnection(session: SessionKey): Connection | undefined {
    const conn = this.connection(session);
    if (conn) {
      this.connections.delete(session.clientId);
    }
    return conn;
  }

  disconnectRoomMember(roomCode: string, clientId: string): OutboundMessage[] {
    const room = this.rooms.get(roomCode);
    if (!room) {
      return [];
    }
    const now = this.now();
    room.markDisconnected(clientId, now);
    let event: EngineEvent;
    try {
      event = room.advanceIfReady(now) ?? 'playerListChanged';
    } catch (error) {
      if (!(error instanceof EngineError)) throw error;
      log.warn('disconnect readiness advance failed', { roomCode, code: error.code });
      event = 'playerListChanged';
    }
    return this.roomMessages(roomCode, event);
  }

  roomMessages(roomCode: string, event: EngineEvent): OutboundMessage[] {
    const room = this.rooms.get(roomCode);
    if (!room) {
      return [];
    }
    if (event === 'reply') return [];
    if (event === 'stream') {
      const data = room.takeModeStream();
      if (data === null) return [];
      const streamed: OutboundMessage[] = [];
      for (const conn of this.connections.values()) {
        if (conn.roomCode === roomCode) streamed.push([conn.outbound, { type: 'modeStream', data }]);
      }
      return streamed;
    }
    const base = room.snapshot(this.now());
    const messages: OutboundMessage[] = [];
    for (const [clientId, conn] of this.connections) {
      if (conn.roomCode !== roomCode) {
        continue;
      }
      const snapshot = personalizeSnapshot(room, base, clientId, conn.role);
      let eventMessage: ServerMessage;
      switch (event) {
        case 'phaseChanged':
          eventMessage = { type: 'phaseChanged', snapshot };
          break;
        case 'finalScores':
          eventMessage = { type: 'finalScores', scores: snapshot.finalScores };
          break;
        case 'playerListChanged':
          eventMessage = { type: 'playerListChanged', players: snapshot.players };
          break;
        case 'snapshot':
          eventMessage = { type: 'roomSnapshot', snapshot };
          break;
      }
      messages.push([conn.outbound, eventMessage]);
      messages.push([conn.outbound, { type: 'roomSnapshot', snapshot }]);

      if (snapshot.phase === 'drawing' && conn.role === 'player') {
        const prompt = room.promptForPlayer(clientId);
        if (prompt !== null) {
          messages.push([conn.outbound, { type: 'promptAssigned', prompt }]);
        }
      }
      if (snapshot.phase === 'guessing' || snapshot.phase === 'voting') {
        if (snapshot.currentArtistId && snapshot.currentArtistName && snapshot.currentDrawing) {
          messages.push([
            conn.outbound,
            {
              type: 'drawingReveal',
              artistId: snapshot.currentArtistId,
              artistName: snapshot.currentArtistName,
              drawing: snapshot.currentDrawing
            }
          ]);
        }
      }
      if (snapshot.phase === 'voting') {
        messages.push([conn.outbound, { type: 'votingOptions', options: snapshot.votingOptions }]);
      }
      if (snapshot.phase === 'results' && snapshot.roundResult) {
        messages.push([conn.outbound, { type: 'roundResult', result: snapshot.roundResult }]);
      }
    }
    return messages;
  }

  targetedError(session: SessionKey, code: string, message: string): OutboundMessage[] {
    const conn = this.connection(session);
    return conn ? [[conn.outbound, { type: 'error', code, message }]] : [];
  }

  queueSnapshotForConnection(session: SessionKey, snapshot: RoomSnapshot): void {
    const conn = this.connection(session);
    if (!conn) {
      return;
    }
    const room = conn.roomCode ? this.rooms.get(conn.roomCode) : undefined;
    const personalized = room ? personalizeSnapshot(room, snapshot, session.clientId, conn.role) : snapshot;
    conn.outbound.deliver({ type: 'roomSnapshot', snapshot: personalized });
  }
}

export function personalizeSnapshot(room: Room, snapshot: RoomSnapshot, clientId: string, role: Role): RoomSnapshot {
  if (room.game) {
    snapshot = { ...snapshot, modeView: room.modeView(clientId, role) };
  }
  if (role === 'player') {
    snapshot = { ...snapshot, canPlaySounds: room.canPlaySounds(clientId) };
  }
  if (snapshot.phase !== 'voting' || role !== 'player') {
    return snapshot;
  }
  const playerName = snapshot.players.find((p) => p.id === clientId)?.name ?? null;
  return {
    ...snapshot,
    nailedIt: room.playerNailedIt(clientId),
    votingOptions: snapshot.votingOptions.map((option) =>
      room.playerAuthoredVotingOption(clientId, option.id)
        ? { ...option, authorPlayerId: clientId, authorName: playerName }
        : { ...option }
    )
  };
}

export interface App {
  server: Server;
  state: AppState;
  /** One maintenance pass: expire timers and old rooms. */
  tick(): void;
  close(): Promise<void>;
}

export function createApp(options: AppOptions): App {
  registerBuiltinModes();
  setServerPacks(loadServerPacks((options.env ?? process.env).SUPPOSED_DOG_PACKS_DIR));
  const state = new AppState(options.now ?? Date.now);
  const handler = createRequestHandler(options.staticDir, options.env);
  const server = createServer((req, res) => {
    handler(req, res).catch((error: unknown) => {
      log.error('request failed', { error: error instanceof Error ? error.name : 'unknown' });
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_BYTES });
  const env = options.env ?? process.env;
  const trustProxy = env.SUPPOSED_DOG_TRUST_PROXY === '1';
  const allowedOrigins = (env.SUPPOSED_DOG_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  server.on('upgrade', (req, socket: Duplex, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const query = parseWsQuery(url);
    if (url.pathname !== '/ws' || !query) {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    if (!originAllowed(req.headers.origin, req.headers.host, allowedOrigins)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    const source = clientSource(req.socket.remoteAddress, req.headers['x-forwarded-for'], trustProxy);
    wss.handleUpgrade(req, socket, head, (ws) => {
      lastHeard.set(ws, state.now());
      ws.on('message', () => lastHeard.set(ws, state.now()));
      handleSocket(state, ws, query, source);
    });
  });

  // A locked or vanished phone can leave its socket open for minutes. Clients send a heartbeat
  // every 15 s, so a socket that has been silent for three of them is dropped.
  const lastHeard = new WeakMap<WebSocket, number>();
  const tick = (): void => {
    const now = state.now();
    for (const ws of wss.clients) {
      if (now - (lastHeard.get(ws) ?? now) >= SILENT_SOCKET_MS) ws.terminate();
    }
    maintenance(state);
  };
  const timer = options.autoMaintenance === false ? null : setInterval(tick, MAINTENANCE_INTERVAL_MS);
  timer?.unref();

  return {
    server,
    state,
    tick,
    close: () =>
      new Promise<void>((resolve) => {
        if (timer) clearInterval(timer);
        for (const client of wss.clients) client.terminate();
        wss.close();
        server.close(() => resolve());
        server.closeAllConnections();
      })
  };
}

function parseWsQuery(url: URL): WsQuery | null {
  const role = url.searchParams.get('role');
  if (role !== 'display' && role !== 'player') {
    return null;
  }
  const get = (name: string): string | null => url.searchParams.get(name);
  return {
    room: get('room'),
    role,
    clientId: get('clientId') ?? get('client_id'),
    sessionToken: get('sessionToken'),
    hostToken: get('hostToken')
  };
}

const nonBlank = (value: string | null): string | null => (value !== null && value.trim() !== '' ? value : null);

/** Same-origin only by default; extra origins come from SUPPOSED_DOG_ALLOWED_ORIGINS. Non-browser clients send no Origin. */
export function originAllowed(origin: string | undefined, host: string | undefined, allowed: string[]): boolean {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    if (host && url.host.toLowerCase() === host.toLowerCase()) return true;
    return allowed.includes(origin.toLowerCase()) || allowed.includes(url.host.toLowerCase());
  } catch {
    return false;
  }
}

/** The address used for rate limits; only trust X-Forwarded-For behind a proxy you control. */
export function clientSource(remote: string | undefined, forwarded: string | string[] | undefined, trustProxy: boolean): string {
  if (trustProxy && forwarded) {
    const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded).split(',')[0]?.trim();
    if (first) return first;
  }
  return remote ?? 'unknown';
}

function handleSocket(state: AppState, ws: WebSocket, query: WsQuery, source: string): void {
  const clientId = nonBlank(query.clientId) ?? randomUUID();
  const sessionToken = nonBlank(query.sessionToken) ?? randomUUID();
  const requestedRoom = query.room === null ? null : query.room.toUpperCase();
  const connection = new Connection(clientId, query.role, sessionToken, ws);
  connection.source = source;
  const session = connection.key;

  const rejection = admit(state, connection, query, requestedRoom, source);
  if (rejection) {
    ws.send(JSON.stringify({ type: 'error', code: rejection[0], message: rejection[1] }));
    ws.close();
    return;
  }

  let tokens = RATE_LIMIT_BURST;
  let lastRefill = Date.now();
  let warned = false;

  ws.on('message', (data: RawData, isBinary: boolean) => {
    if (isBinary) {
      return;
    }
    const nowMs = Date.now();
    tokens = Math.min(RATE_LIMIT_BURST, tokens + ((nowMs - lastRefill) / 1000) * RATE_LIMIT_PER_SECOND);
    lastRefill = nowMs;
    if (tokens < 1) {
      if (!warned) {
        warned = true;
        sendError(state, session, 'rate_limited', 'Too many messages. Slow down.');
      }
      return;
    }
    tokens -= 1;
    warned = false;

    const message = parseClientMessage(rawToString(data));
    if (!message) {
      log.warn('invalid client message');
      sendError(state, session, 'invalid_message', 'Message format was not understood.');
      return;
    }
    try {
      handleClientMessage(state, session, message);
    } catch (error) {
      log.error('message handler failed', { error: error instanceof Error ? error.name : 'unknown' });
    }
  });
  ws.on('close', () => disconnectClient(state, session));
  ws.on('error', (error) => log.warn('websocket error', { error: error.name }));
}

function rawToString(data: RawData): string {
  if (typeof data === 'string') return data;
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  return Buffer.from(data as ArrayBuffer).toString('utf8');
}

function admit(
  state: AppState,
  connection: Connection,
  query: WsQuery,
  requestedRoom: string | null,
  source: string
): [string, string] | null {
  const session = connection.key;
  const clientId = session.clientId;
  const existing = state.connections.get(clientId);

  if (existing && !existing.acceptsSessionToken(connection.sessionToken)) {
    return ['session_in_use', 'This player session is already active on another device.'];
  }
  for (const room of state.rooms.values()) {
    if (!room.playerSessionMatches(clientId, connection.sessionToken)) {
      return ['invalid_player_session', 'This player identity belongs to another device.'];
    }
  }
  if (requestedRoom !== null) {
    if (state.isBlocked(source)) {
      return ['too_many_attempts', 'Too many wrong room codes. Wait a minute and try again.'];
    }
    const room = state.rooms.get(requestedRoom);
    if (!room) {
      state.recordJoinFailure(source);
      return ['room_not_found', 'That room does not exist.'];
    }
    // A display may attach to a phone-created room by code alone, as a viewer.
    if (query.role === 'display' && !room.createdByPhone && query.hostToken !== room.hostToken) {
      return ['unauthorized_display', 'This display is not authorized for that room.'];
    }
  }

  const existingRoomCode = existing?.roomCode ?? null;
  if (existingRoomCode !== null && existingRoomCode !== requestedRoom) {
    return ['session_in_use', 'This player session is already active in another room.'];
  }
  if (existingRoomCode !== null) {
    connection.roomCode = existingRoomCode;
  }

  const transition: OutboundMessage[] = [];
  const replaced = state.connections.get(clientId);
  state.connections.set(clientId, connection);
  if (replaced) {
    if (replaced.roomCode !== requestedRoom && replaced.roomCode !== null) {
      transition.push(...state.disconnectRoomMember(replaced.roomCode, clientId));
    }
    replaced.supersede();
  }

  if (requestedRoom !== null) {
    if (query.role === 'display') {
      const now = state.now();
      const room = state.rooms.get(requestedRoom);
      if (room) {
        if (room.createdByPhone) {
          room.addViewerDisplay(clientId, now);
        } else {
          room.addDisplay(clientId, now);
        }
        const snapshot = room.snapshot(now);
        const conn = state.connection(session);
        if (conn) conn.roomCode = requestedRoom;
        state.queueSnapshotForConnection(session, snapshot);
      }
    } else if (state.connection(session)?.roomCode === requestedRoom) {
      const room = state.rooms.get(requestedRoom);
      if (room) {
        state.queueSnapshotForConnection(session, room.snapshot(state.now()));
      }
    }
  }
  deliverMany(transition);
  return null;
}

function handleClientMessage(state: AppState, session: SessionKey, message: ClientMessage): void {
  switch (message.type) {
    case 'createRoom':
      return createRoom(state, session, message.name ?? null, message.hostScreen ?? true, message.avatar);
    case 'joinRoom':
      return joinRoom(state, session, message.roomCode, message.name, message.avatar);
    case 'setAvatar':
      return mutateCurrentRoom(state, session, (room) => {
        room.setAvatar(session.clientId, message.avatar, state.now());
        return 'playerListChanged';
      });
    case 'throwItem':
      return throwItem(state, session, message.item);
    case 'playSound':
      return playSound(state, session, message.sound);
    case 'setSoundButtons':
      return controllerAction(state, session, 'Only the TV display or the host phone can change room settings.', (room) =>
        room.setSoundButtons(message.on, state.now())
      );
    case 'setName':
      return setName(state, session, message.name, message.requestId ?? null);
    case 'updateRoomSettings':
      return controllerAction(state, session, 'Only the TV display or the host phone can change room settings.', (room) =>
        room.updateSettings(message.settings as RoomSettings, state.now())
      );
    case 'startGame':
      return controllerAction(state, session, 'Only the TV display or the host phone can advance the game.', (room) =>
        room.handleStartOrAdvance(state.now())
      );
    case 'setCustomPack':
      return controllerAction(state, session, 'Only the TV display or the host phone can change prompts.', (room) =>
        room.setCustomPack(message.entries, state.now())
      );
    case 'setPromptSource':
      return controllerAction(state, session, 'Only the TV display or the host phone can change prompts.', (room) =>
        room.setPromptSource(message.choice, message.mix, state.now())
      );
    case 'setMode':
      return controllerAction(state, session, 'Only the TV display or the host phone can change the game mode.', (room) =>
        room.setMode(message.modeId as ModeId, state.now())
      );
    case 'updateModeSettings':
      return controllerAction(state, session, 'Only the TV display or the host phone can change game settings.', (room) =>
        room.updateModeSettings(message.modeId as ModeId, message.settings, state.now())
      );
    case 'modeAction':
      return mutateCurrentRoom(state, session, (room) =>
        room.modeAction(session.clientId, message.action, message.payload, state.now())
      );
    case 'startPractice':
      return controllerAction(state, session, 'Only the TV display or the host phone can start Practice.', (room) =>
        room.handleStartPractice(state.now())
      );
    case 'extendDeadline':
      return controllerAction(state, session, 'Only the TV display or the host phone can add time.', (room) =>
        room.extendDeadline(message.turnToken, state.now())
      );
    case 'submitDrawing':
      return mutateCurrentRoom(state, session, (room) =>
        room.submitDrawing(session.clientId, message.turnToken, message.drawing as DrawingDoc, state.now())
      );
    case 'submitGuess':
      return mutateCurrentRoom(state, session, (room) =>
        room.submitGuess(session.clientId, message.turnToken, message.guess, state.now())
      );
    case 'submitVote':
      return mutateCurrentRoom(state, session, (room) =>
        room.submitVote(session.clientId, message.turnToken, message.optionId, state.now())
      );
    case 'sendReaction':
      return sendReaction(state, session, message.emoji);
    case 'heartbeat':
      return sendToClient(state, session, { type: 'pong', nowMs: state.now() });
    case 'endGame':
      if (!message.close) {
        return controllerAction(state, session, 'Only the TV display or the host phone can end the game.', (room) =>
          room.endGame(state.now())
        );
      }
      return closeRoom(state, session);
    case 'leaveRoom':
      return disconnectClient(state, session);
    case 'kickPlayer':
      return kickPlayer(state, session, message.playerId);
    case 'setHostScreen':
      return controllerAction(state, session, 'Only the TV display or the host phone can change this.', (room) => room.setHostScreen(message.on));
  }
}

/** The TV or host phone removes a player: their phone goes back to the join screen, and they may join again. */
function kickPlayer(state: AppState, session: SessionKey, playerId: string): void {
  const roomCode = authorizedControllerRoomCode(state, session);
  if (roomCode === null) {
    sendError(state, session, 'not_authorized', 'Only the TV display or the host phone can remove a player.');
    return;
  }
  if (playerId === session.clientId) {
    sendError(state, session, 'cannot_kick_self', 'You cannot remove yourself.');
    return;
  }
  const room = state.rooms.get(roomCode);
  if (!room?.players.has(playerId)) {
    sendError(state, session, 'player_not_found', 'That player already left.');
    return;
  }
  const target = state.connections.get(playerId);
  if (target?.roomCode === roomCode) {
    target.roomCode = null;
    target.outbound.deliver({ type: 'kicked' });
  }
  if (room.phase === 'lobby' && room.currentRound === 0) {
    room.kickPlayer(playerId, state.now());
    deliverMany(state.roomMessages(roomCode, 'playerListChanged'));
    return;
  }
  // During a game this is the same as the phone leaving, including moving the round on.
  deliverMany(state.disconnectRoomMember(roomCode, playerId));
}

/** The host shut the room: forget it and send everyone back to their start screen. */
function closeRoom(state: AppState, session: SessionKey): void {
  const roomCode = authorizedControllerRoomCode(state, session);
  if (roomCode === null) {
    sendError(state, session, 'not_authorized', 'Only the TV display or the host phone can end the game.');
    return;
  }
  state.rooms.delete(roomCode);
  for (const conn of state.connections.values()) {
    if (conn.roomCode !== roomCode) continue;
    conn.roomCode = null;
    conn.outbound.deliver({ type: 'roomClosed' });
  }
}

function sendToClient(state: AppState, session: SessionKey, message: ServerMessage): void {
  state.connection(session)?.outbound.deliver(message);
}

function sendError(state: AppState, session: SessionKey, code: string, message: string): void {
  sendToClient(state, session, { type: 'error', code, message });
}

function sendReaction(state: AppState, session: SessionKey, emoji: string): void {
  const conn = state.connection(session);
  if (!conn || conn.role !== 'player' || conn.roomCode === null) {
    return;
  }
  const roomCode = conn.roomCode;
  const room = state.rooms.get(roomCode);
  if (!room) {
    return;
  }
  let messages: OutboundMessage[];
  try {
    const burst = room.submitReaction(session.clientId, emoji, state.now());
    messages = [];
    if (burst) {
      for (const other of state.connections.values()) {
        if (other.roomCode === roomCode) {
          messages.push([
            other.outbound,
            { type: 'reactionBurst', playerId: burst.playerId, name: burst.name, emoji: burst.emoji as never, atMs: burst.atMs }
          ]);
        }
      }
    }
  } catch (error) {
    if (!(error instanceof EngineError)) throw error;
    messages = state.targetedError(session, error.code, error.message);
  }
  deliverMany(messages);
}

function throwItem(state: AppState, session: SessionKey, item: unknown): void {
  const conn = state.connection(session);
  if (!conn || conn.role !== 'player' || conn.roomCode === null) return;
  const roomCode = conn.roomCode;
  const room = state.rooms.get(roomCode);
  if (!room) return;
  let messages: OutboundMessage[] = [];
  try {
    const burst = room.submitThrow(session.clientId, item, state.now());
    if (burst) {
      for (const other of state.connections.values()) {
        if (other.roomCode === roomCode) messages.push([other.outbound, { type: 'throwBurst', ...burst }]);
      }
    }
  } catch (error) {
    if (!(error instanceof EngineError)) throw error;
    messages = state.targetedError(session, error.code, error.message);
  }
  deliverMany(messages);
}

function playSound(state: AppState, session: SessionKey, sound: unknown): void {
  const conn = state.connection(session);
  if (!conn || conn.role !== 'player' || conn.roomCode === null) return;
  const roomCode = conn.roomCode;
  const room = state.rooms.get(roomCode);
  if (!room) return;
  let messages: OutboundMessage[] = [];
  try {
    const burst = room.playSound(session.clientId, sound, state.now());
    if (burst) {
      for (const other of state.connections.values()) {
        if (other.roomCode === roomCode) messages.push([other.outbound, { type: 'soundPlayed', ...burst }]);
      }
    }
  } catch (error) {
    if (!(error instanceof EngineError)) throw error;
    messages = state.targetedError(session, error.code, error.message);
  }
  deliverMany(messages);
}

function createRoom(
  state: AppState,
  session: SessionKey,
  name: string | null,
  hostScreen: boolean,
  avatar?: unknown
): void {
  const conn = state.connection(session);
  if (!conn) {
    return;
  }
  if (conn.role === 'player') {
    createPhoneRoom(state, session, name, hostScreen, avatar);
    return;
  }
  if (state.rooms.size >= MAX_ROOMS) {
    deliverMany(state.targetedError(session, 'server_busy', 'This server is full. Try again later.'));
    return;
  }
  const roomCode = generateRoomCode(new Set(state.rooms.keys()));
  const hostToken = randomUUID();
  const now = state.now();
  const room = new Room(roomCode, session.clientId, hostToken, now);
  const snapshot = room.snapshot(now);
  state.rooms.set(roomCode, room);
  conn.roomCode = roomCode;
  conn.outbound.deliver({ type: 'roomCreated', snapshot, hostToken });
}

/** A phone creates the room and becomes its host; a TV may attach later by code. */
function createPhoneRoom(
  state: AppState,
  session: SessionKey,
  name: string | null,
  hostScreen: boolean,
  avatar: unknown
): void {
  const conn = state.connection(session);
  if (!conn) return;
  const fail = (code: string, message: string): void => deliverMany(state.targetedError(session, code, message));
  if (conn.roomCode !== null) {
    fail('session_in_use', 'This player session is already active in another room.');
    return;
  }
  if (state.rooms.size >= MAX_ROOMS) {
    fail('server_busy', 'This server is full. Try again later.');
    return;
  }
  if (!state.allowCreation(conn.source)) {
    fail('too_many_rooms', 'Too many rooms created. Wait a minute and try again.');
    return;
  }
  const roomCode = generateRoomCode(new Set(state.rooms.keys()));
  const now = state.now();
  const room = new Room(roomCode, null, '', now, { createdByPhone: true, hostScreen });
  try {
    room.upsertPlayerWithSession(session.clientId, conn.sessionToken, name ?? 'Player', now, avatar);
  } catch (error) {
    if (!(error instanceof EngineError)) throw error;
    fail(error.code, error.message);
    return;
  }
  state.rooms.set(roomCode, room);
  conn.roomCode = roomCode;
  conn.outbound.deliver({ type: 'roomCreated', snapshot: room.snapshot(now), hostToken: '' });
  deliverMany(state.roomMessages(roomCode, 'playerListChanged'));
}

function joinRoom(state: AppState, session: SessionKey, roomCode: string, name: string, avatar?: unknown): void {
  const code = roomCode.toUpperCase();
  const conn = state.connection(session);
  if (!conn) {
    return;
  }
  const sessionToken = conn.sessionToken;
  mutateRoom(state, session, code, (room) => {
    room.upsertPlayerWithSession(session.clientId, sessionToken, name, state.now(), avatar);
    return 'playerListChanged';
  });
}

function setName(state: AppState, session: SessionKey, name: string, requestId: string | null): void {
  if (requestId !== null && !UUID_RE.test(requestId)) {
    sendError(state, session, 'invalid_message', 'Rename request ID was not understood.');
    return;
  }
  const conn = state.connection(session);
  const roomCode = conn?.roomCode ?? null;
  if (!conn || roomCode === null) {
    deliverMany(state.targetedError(session, 'not_in_room', 'Join a room first.'));
    return;
  }
  const now = state.now();
  const room = state.rooms.get(roomCode);
  let messages: OutboundMessage[];
  try {
    if (!room) {
      throw new EngineError('room_not_found', 'That room does not exist.');
    }
    room.setName(session.clientId, name, now);
    const canonicalName = room.snapshot(now).players.find((p) => p.id === session.clientId)?.name ?? null;
    messages = [];
    if (requestId !== null && canonicalName !== null) {
      messages.push([conn.outbound, { type: 'nameSet', requestId, canonicalName }]);
    }
    messages.push(...state.roomMessages(roomCode, 'playerListChanged'));
  } catch (error) {
    if (!(error instanceof EngineError)) throw error;
    messages = state.targetedError(session, error.code, error.message);
  }
  deliverMany(messages);
}

function authorizedControllerRoomCode(state: AppState, session: SessionKey): string | null {
  const conn = state.connection(session);
  const roomCode = conn?.roomCode ?? null;
  if (!conn || roomCode === null) {
    return null;
  }
  const room = state.rooms.get(roomCode);
  if (!room) {
    return null;
  }
  if (conn.role === 'display') {
    return room.displays.has(session.clientId) ? roomCode : null;
  }
  return room.playerCanControl(session.clientId) ? roomCode : null;
}

function controllerAction(
  state: AppState,
  session: SessionKey,
  deniedMessage: string,
  operation: (room: Room) => EngineEvent
): void {
  const roomCode = authorizedControllerRoomCode(state, session);
  if (roomCode === null) {
    sendError(state, session, 'not_authorized', deniedMessage);
    return;
  }
  mutateRoom(state, session, roomCode, operation);
}

function mutateCurrentRoom(state: AppState, session: SessionKey, operation: (room: Room) => EngineEvent): void {
  const roomCode = state.connection(session)?.roomCode ?? null;
  if (roomCode === null) {
    sendError(state, session, 'not_in_room', 'Join a room first.');
    return;
  }
  mutateRoom(state, session, roomCode, operation);
}

function mutateRoom(
  state: AppState,
  session: SessionKey,
  roomCode: string,
  operation: (room: Room) => EngineEvent
): void {
  const conn = state.connection(session);
  if (!conn) {
    return;
  }
  const previousRoomCode = conn.roomCode;
  let messages: OutboundMessage[];
  try {
    const room = state.rooms.get(roomCode);
    if (!room) {
      throw new EngineError('room_not_found', 'That room does not exist.');
    }
    const event = operation(room);
    messages = [];
    if (previousRoomCode !== null && previousRoomCode !== roomCode) {
      messages.push(...state.disconnectRoomMember(previousRoomCode, session.clientId));
    }
    conn.roomCode = roomCode;
    if (event === 'reply') {
      // Only the asker: bulky data such as drawings must not be resent to the whole room.
      messages.push([conn.outbound, { type: 'modeStream', data: room.takeModeStream() }]);
    } else {
      messages.push(...state.roomMessages(roomCode, event));
    }
  } catch (error) {
    if (error instanceof EngineError) {
      messages = state.targetedError(session, error.code, error.message);
    } else {
      messages = abortRoomAfterFailure(state, roomCode, error);
    }
  }
  deliverMany(messages);
}

/** A mode threw something unexpected: end that game, tell the room, leave other rooms alone. */
function abortRoomAfterFailure(state: AppState, roomCode: string, error: unknown): OutboundMessage[] {
  log.error('mode failure, returning room to lobby', { roomCode, error: error instanceof Error ? error.name : 'unknown' });
  const room = state.rooms.get(roomCode);
  if (!room) return [];
  room.abortGame(state.now());
  const messages = state.roomMessages(roomCode, 'phaseChanged');
  for (const conn of state.connections.values()) {
    if (conn.roomCode === roomCode) {
      messages.push([conn.outbound, { type: 'error', code: 'game_failed', message: 'The game hit a problem and went back to the lobby.' }]);
    }
  }
  return messages;
}

function disconnectClient(state: AppState, session: SessionKey): void {
  const removed = state.removeConnection(session);
  const roomCode = removed?.roomCode ?? null;
  if (roomCode !== null) {
    deliverMany(state.disconnectRoomMember(roomCode, session.clientId));
  }
}

function maintenance(state: AppState): void {
  const now = state.now();
  const changed: Array<[string, EngineEvent]> = [];
  for (const [roomCode, room] of state.rooms) {
    try {
      const event = room.advanceIfExpired(now);
      if (event) changed.push([roomCode, event]);
    } catch (error) {
      if (error instanceof EngineError) {
        log.warn('timer advance failed', { roomCode, code: error.code });
      } else {
        deliverMany(abortRoomAfterFailure(state, roomCode, error));
      }
    }
  }
  state.pruneAttempts();
  for (const [roomCode, room] of [...state.rooms]) {
    if (room.isExpired(now)) {
      state.rooms.delete(roomCode);
    }
  }
  for (const [roomCode, event] of changed) {
    deliverMany(state.roomMessages(roomCode, event));
  }
}

export type { GamePhase };
