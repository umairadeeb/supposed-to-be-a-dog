import { afterEach, describe, expect, it } from 'vitest';
import {
  TestSocket,
  connectDisplay,
  createTestRoom,
  drawingValue,
  joinPlayer,
  joinPlayerWithSnapshot,
  playerName,
  spawnServer,
  type TestServer
} from './helpers';

let server: TestServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

async function start(): Promise<string> {
  server = await spawnServer();
  return server.url;
}

describe('websocket sessions', () => {
  it('websocket_disambiguates_names_and_preserves_the_name_on_reconnect', async () => {
    const url = await start();
    const display = await connectDisplay(url, 'clientId=display');
    const { roomCode } = await createTestRoom(display);

    const { socket: p1, snapshot: firstJoin } = await joinPlayerWithSnapshot(url, roomCode, 'p1', 'Ada');
    expect(playerName(firstJoin, 'p1')).toBe('Ada');

    const { socket: p2, snapshot: secondJoin } = await joinPlayerWithSnapshot(url, roomCode, 'p2', 'ada');
    expect(playerName(secondJoin, 'p1')).toBe('Ada');
    expect(playerName(secondJoin, 'p2')).toBe('ada 2');

    p2.send({ type: 'setName', name: 'ada', requestId: '11111111-1111-4111-8111-111111111111' });
    const acknowledged = await p2.readUntilType('nameSet');
    expect(acknowledged.requestId).toBe('11111111-1111-4111-8111-111111111111');
    expect(acknowledged.canonicalName).toBe('ada 2');
    const renamed = await p2.readUntilType('playerListChanged');
    expect(playerName(renamed, 'p1')).toBe('Ada');
    expect(playerName(renamed, 'p2')).toBe('ada 2');

    p1.send({ type: 'leaveRoom' });
    const disconnected = await p2.readUntilType('playerListChanged');
    expect(disconnected.players.find((p: { id: string }) => p.id === 'p1')?.connected).toBe(false);

    const { snapshot: thirdJoin } = await joinPlayerWithSnapshot(url, roomCode, 'p3', 'aDa');
    expect(playerName(thirdJoin, 'p1')).toBe('Ada');
    expect(playerName(thirdJoin, 'p2')).toBe('ada 2');
    expect(playerName(thirdJoin, 'p3')).toBe('aDa 3');

    const { snapshot: reconnect } = await joinPlayerWithSnapshot(url, roomCode, 'p1', 'Mallory');
    expect(playerName(reconnect, 'p1')).toBe('Ada');
    expect(playerName(reconnect, 'p2')).toBe('ada 2');
    expect(playerName(reconnect, 'p3')).toBe('aDa 3');
  });

  it('websocket_controller_rejects_guest_duplicate_and_stale_deadline_extensions', async () => {
    const url = await start();
    const display = await connectDisplay(url, 'clientId=display');
    const { roomCode } = await createTestRoom(display);
    const host = await joinPlayer(url, roomCode, 'p1', 'Ada');
    const guest = await joinPlayer(url, roomCode, 'p2', 'Grace');
    const third = await joinPlayer(url, roomCode, 'p3', 'Linus');
    display.send({ type: 'startGame' });
    const phase = await display.readUntilType('phaseChanged');
    const originalDeadline = phase.snapshot.deadlineMs;
    const drawingTurnToken = phase.snapshot.turnToken;
    expect(typeof originalDeadline).toBe('number');
    expect(typeof drawingTurnToken).toBe('number');
    expect(phase.snapshot.deadlineExtensionAvailable).toBe(true);
    const initialSnapshot = await display.readUntilType('roomSnapshot');
    expect(initialSnapshot.snapshot.deadlineMs).toBe(originalDeadline);

    guest.send({ type: 'extendDeadline', turnToken: drawingTurnToken });
    const unauthorized = await guest.readUntilType('error');
    expect(unauthorized.code).toBe('not_authorized');

    display.send({ type: 'extendDeadline', turnToken: drawingTurnToken });
    const extended = await display.readUntilType('roomSnapshot');
    expect(extended.snapshot.deadlineMs).toBe(originalDeadline + 30_000);
    expect(extended.snapshot.deadlineExtensionAvailable).toBe(false);

    display.send({ type: 'extendDeadline', turnToken: drawingTurnToken });
    const duplicate = await display.readUntilType('error');
    expect(duplicate.code).toBe('deadline_extension_used');

    for (const player of [host, guest, third]) {
      player.send({ type: 'submitDrawing', turnToken: drawingTurnToken, drawing: drawingValue() });
    }
    const guessing = await display.readUntilType('phaseChanged');
    const guessingDeadline = guessing.snapshot.deadlineMs;
    const guessingTurnToken = guessing.snapshot.turnToken;
    expect(guessingTurnToken).not.toBe(drawingTurnToken);

    display.send({ type: 'extendDeadline', turnToken: drawingTurnToken });
    const stale = await display.readUntilType('error');
    expect(stale.code).toBe('stale_turn');

    display.send({ type: 'extendDeadline', turnToken: guessingTurnToken });
    const nextTurnExtended = await display.readUntilType('roomSnapshot');
    expect(nextTurnExtended.snapshot.deadlineMs).toBe(guessingDeadline + 30_000);
    expect(nextTurnExtended.snapshot.deadlineExtensionAvailable).toBe(false);
  });

  it('websocket_party_requires_three_but_solo_practice_starts', async () => {
    const url = await start();
    const display = await connectDisplay(url, 'clientId=display');
    const { roomCode } = await createTestRoom(display);
    await joinPlayer(url, roomCode, 'p1', 'Ada');
    display.send({ type: 'startGame' });
    const partyError = await display.readUntilType('error');
    expect(partyError.code).toBe('not_enough_players');

    display.send({ type: 'startPractice' });
    const practice = await display.readUntilType('phaseChanged');
    expect(practice.snapshot.phase).toBe('drawing');
    expect(practice.snapshot.gameMode).toBe('practice');
    expect(practice.snapshot.totalRounds).toBe(1);
  });

  it('websocket_display_reconnect_requires_host_token', async () => {
    const url = await start();
    const display = await connectDisplay(url, 'clientId=display');
    const { roomCode, hostToken } = await createTestRoom(display);
    await joinPlayer(url, roomCode, 'p1', 'Ada');
    await joinPlayer(url, roomCode, 'p2', 'Grace');
    await joinPlayer(url, roomCode, 'p3', 'Linus');

    const unauthorized = await TestSocket.connect(`${url}?role=display&room=${roomCode}&clientId=evil`);
    const error = await unauthorized.readUntilType('error');
    expect(error.code).toBe('unauthorized_display');

    const authorized = await TestSocket.connect(
      `${url}?role=display&room=${roomCode}&hostToken=${hostToken}&clientId=display-2`
    );
    const snapshot = await authorized.readUntilType('roomSnapshot');
    expect(snapshot.snapshot.phase).toBe('lobby');
    authorized.send({ type: 'startGame' });
    const phase = await authorized.readUntilType('phaseChanged');
    expect(phase.snapshot.phase).toBe('drawing');
  });

  it('websocket_replacement_closes_the_superseded_connection', async () => {
    const url = await start();
    const original = await connectDisplay(url);
    let closeReason: string | null = null;
    original.ws.on('close', (_code, reason) => {
      closeReason = reason.toString();
    });
    const { roomCode, hostToken } = await createTestRoom(original);

    const replacement = await connectDisplay(
      url,
      `room=${roomCode}&hostToken=${hostToken}&clientId=display&sessionToken=display-session`
    );
    const snapshot = await replacement.readUntilType('roomSnapshot');
    expect(snapshot.snapshot.roomCode).toBe(roomCode);

    expect(await original.waitForClose()).toBe(4001);
    expect(closeReason).toBe('superseded');

    replacement.send({ type: 'heartbeat' });
    const pong = await replacement.readUntilType('pong');
    expect(typeof pong.nowMs).toBe('number');
  });

  it('websocket_invalid_display_reattach_keeps_the_current_controller', async () => {
    const url = await start();
    const display = await connectDisplay(url);
    const { roomCode } = await createTestRoom(display);

    const invalid = await connectDisplay(
      url,
      `room=${roomCode}&hostToken=wrong&clientId=display&sessionToken=display-session`
    );
    const error = await invalid.readUntilType('error');
    expect(error.code).toBe('unauthorized_display');

    display.send({ type: 'heartbeat' });
    const pong = await display.readUntilType('pong');
    expect(typeof pong.nowMs).toBe('number');
  });

  it('websocket_same_room_replacement_keeps_disconnect_cleanup', async () => {
    const url = await start();
    const display = await connectDisplay(url);
    const { roomCode } = await createTestRoom(display);
    await joinPlayer(url, roomCode, 'player', 'Ada');
    await display.readUntilType('playerListChanged');

    const replacement = await TestSocket.connect(
      `${url}?role=player&room=${roomCode}&clientId=player&sessionToken=player-session`
    );
    await replacement.readUntilType('roomSnapshot');
    replacement.close();
    const disconnected = await display.readUntilType('playerListChanged');
    expect(disconnected.players[0].connected).toBe(false);
  });

  it('websocket_rejects_a_second_socket_that_claims_the_host_player_id', async () => {
    const url = await start();
    const display = await connectDisplay(url);
    const { roomCode } = await createTestRoom(display);
    const host = await joinPlayer(url, roomCode, 'host-phone', 'Ada');

    const attacker = await TestSocket.connect(
      `${url}?role=player&room=${roomCode}&clientId=host-phone&sessionToken=attacker-session`
    );
    const error = await attacker.readUntilType('error');
    expect(error.code).toBe('session_in_use');

    host.send({
      type: 'updateRoomSettings',
      settings: {
        rounds: 3,
        drawSeconds: 60,
        guessSeconds: 20,
        voteSeconds: 15,
        resultsSeconds: 12,
        promptPackId: 'safe-party'
      }
    });
    const updated = await host.readUntilSettingsRounds(3);
    expect(updated.snapshot.settings.rounds).toBe(3);
  });
});
