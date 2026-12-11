import { describe, expect, it } from 'vitest';
import type { WebSocket } from 'ws';
import { AppState, personalizeSnapshot } from '../app';
import { Room } from '../engine';
import { buildHealthResponse, cacheControlFor } from '../http';
import { envWithLegacy } from '../main';
import { parseClientMessage } from '../messages';
import { Connection, deliverMany, MAX_BUFFERED_BYTES, OutboundTarget } from '../session';
import { drawingValue } from './helpers';

function stubSocket() {
  const sent: string[] = [];
  let closed = 0;
  const socket = {
    readyState: 1,
    bufferedAmount: 0,
    send: (data: string) => void sent.push(data),
    close: () => void (closed += 1)
  };
  return { socket, sent, closes: () => closed, ws: socket as unknown as WebSocket };
}

describe('pick_env', () => {
  it('pick_env_prefers_new_then_legacy', () => {
    expect(envWithLegacy({ NEW: 'new', OLD: 'old' }, 'NEW', 'OLD')).toBe('new');
    expect(envWithLegacy({ OLD: 'old' }, 'NEW', 'OLD')).toBe('old');
    expect(envWithLegacy({}, 'NEW', 'OLD')).toBeUndefined();
  });
});

describe('messages', () => {
  it('set_name_request_id_remains_optional_for_older_clients', () => {
    const message = parseClientMessage(JSON.stringify({ type: 'setName', name: 'Ada' }));
    expect(message).not.toBeNull();
    expect(message).toMatchObject({ type: 'setName', name: 'Ada' });
    expect((message as { requestId?: string | null }).requestId ?? null).toBeNull();
  });
});

describe('connection retirement', () => {
  it('retiring_the_current_connection_marks_its_player_disconnected', () => {
    const roomCode = 'ABCD';
    const clientId = 'slow-player';
    const now = Date.now();
    const state = new AppState(() => now);
    const room = new Room(roomCode, 'display', 'host-token', now);
    const connection = new Connection(clientId, 'player', 'slow-player-session', stubSocket().ws);
    const session = connection.key;
    room.upsertPlayerWithSession(clientId, 'slow-player-session', 'Ada', now);
    connection.roomCode = roomCode;
    state.rooms.set(roomCode, room);
    state.connections.set(clientId, connection);

    // Same steps as the app's disconnectClient.
    const removed = state.removeConnection(session);
    deliverMany(state.disconnectRoomMember(removed!.roomCode!, session.clientId));

    const snapshot = state.rooms.get(roomCode)!.snapshot(now);
    expect(snapshot.players.find((p) => p.id === clientId)?.connected).toBe(false);
    expect(state.connections.has(clientId)).toBe(false);
  });
});

describe('http', () => {
  it('cache_policy_matches_shell_assets_and_network_routes', () => {
    expect(cacheControlFor('/')).toBe('no-cache');
    expect(cacheControlFor('/sw.js')).toBe('no-cache');
    expect(cacheControlFor('/join/ABCD')).toBe('no-cache');
    expect(cacheControlFor('/join')).toBe('no-cache');
    expect(cacheControlFor('/api/health')).toBe('no-store');
    expect(cacheControlFor('/assets/index.js')).toBe('public, max-age=31536000, immutable');
  });

  it('health_response_prefers_railway_metadata_and_trims_values', () => {
    const values: Record<string, string> = {
      RAILWAY_GIT_COMMIT_SHA: '  railway-sha  ',
      GIT_SHA: 'fallback-sha',
      RAILWAY_GIT_BRANCH: 'main',
      RAILWAY_DEPLOYMENT_ID: 'deployment-123',
      RAILWAY_ENVIRONMENT_NAME: 'production'
    };
    const response = buildHealthResponse(values);
    expect(response.gitSha).toBe('railway-sha');
    expect(response.gitBranch).toBe('main');
    expect(response.deploymentId).toBe('deployment-123');
    expect(response.environmentName).toBe('production');
  });

  it('health_response_omits_missing_metadata_fields', () => {
    const value = JSON.parse(JSON.stringify(buildHealthResponse({})));
    expect(value.ok).toBe(true);
    expect(value.service).toBe('supposed-dog-server');
    expect(value.gitSha).toBeUndefined();
    expect(value.deploymentId).toBeUndefined();
  });
});

describe('snapshots', () => {
  it('personalized_voting_snapshot_marks_each_duplicate_coauthor_only_for_self', () => {
    const room = new Room('ABCD', 'display', 'host-token', 0);
    ['p1', 'p2', 'p3'].forEach((id, index) => room.upsertPlayer(id, `Player ${index}`, index + 1));
    room.handleStartOrAdvance(100);
    const drawingToken = room.turnToken;
    for (const id of ['p1', 'p2', 'p3']) room.submitDrawing(id, drawingToken, drawingValue(), 200);
    const artistId = room.round.currentArtistId!;
    const voters = [...room.players.keys()].filter((id) => id !== artistId);
    const guessingToken = room.turnToken;
    room.submitGuess(voters[0], guessingToken, 'Same fake', 300);
    room.submitGuess(voters[1], guessingToken, ' same   FAKE ', 301);
    expect(room.phase).toBe('voting');
    const mergedOptionId = room.round.votingOptions.find((o) => !o.isCorrect)!.id;
    const base = room.snapshot(302);

    for (const voterId of voters) {
      const snapshot = personalizeSnapshot(room, base, voterId, 'player');
      const option = snapshot.votingOptions.find((o) => o.id === mergedOptionId)!;
      expect(option.authorPlayerId).toBe(voterId);
      expect(option.authorName).toBe(room.players.get(voterId)?.name);
      expect(snapshot.votingOptions.every((o) => !o.isCorrect)).toBe(true);
    }

    for (const [clientId, role] of [
      [artistId, 'player'],
      ['display', 'display']
    ] as const) {
      const snapshot = personalizeSnapshot(room, base, clientId, role);
      expect(snapshot.votingOptions.every((o) => o.authorPlayerId == null && o.authorName == null)).toBe(true);
    }
  });
});

describe('session', () => {
  it('bounded_delivery_retires_only_the_slow_connection', () => {
    const slow = stubSocket();
    const healthy = stubSocket();
    const slowTarget = new OutboundTarget(slow.ws);
    const healthyTarget = new OutboundTarget(healthy.ws);

    // The slow socket accepts one message, then its buffer is over the limit.
    slow.socket.send = (data: string) => {
      slow.sent.push(data);
      slow.socket.bufferedAmount = MAX_BUFFERED_BYTES + 1;
    };

    deliverMany([
      [slowTarget, { type: 'pong', nowMs: 1 }],
      [slowTarget, { type: 'pong', nowMs: 2 }],
      [healthyTarget, { type: 'pong', nowMs: 3 }]
    ]);

    expect(slow.sent.map((s) => JSON.parse(s))).toEqual([{ type: 'pong', nowMs: 1 }]);
    expect(slow.sent).toHaveLength(1);
    expect(slow.closes()).toBe(1);
    expect(healthy.sent.map((s) => JSON.parse(s))).toEqual([{ type: 'pong', nowMs: 3 }]);
    expect(healthy.closes()).toBe(0);
  });
});
