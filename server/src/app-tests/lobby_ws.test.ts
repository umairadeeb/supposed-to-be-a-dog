import { afterEach, describe, expect, it } from 'vitest';
import { connectDisplay, createTestRoom, joinPlayer, spawnServer, type TestServer } from './helpers';

let server: TestServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

const settings = (rounds: number, draw: number, guess: number, vote: number, results: number) => ({
  type: 'updateRoomSettings',
  settings: {
    rounds,
    drawSeconds: draw,
    guessSeconds: guess,
    voteSeconds: vote,
    resultsSeconds: results,
    promptPackId: 'safe-party'
  }
});

describe('lobby websocket', () => {
  it('websocket_display_updates_lobby_settings_and_players_are_rejected', async () => {
    server = await spawnServer();
    const display = await connectDisplay(server.url, 'clientId=display');
    const { roomCode, snapshot } = await createTestRoom(display);
    expect(snapshot.settings.rounds).toBe(2);
    expect(snapshot.serverNowMs).toBeGreaterThan(0);

    display.send(settings(3, 60, 20, 15, 12));
    const updated = await display.readUntilSettingsRounds(3);
    expect(updated.snapshot.settings.drawSeconds).toBe(60);
    expect(updated.snapshot.settings.promptPackId).toBe('safe-party');

    // A cached client from the previous release can still send its former timer minima.
    // The server accepts the message and broadcasts the normalized safe settings.
    display.send(settings(1, 30, 15, 10, 5));
    const legacyLow = await display.readUntilSettingsRounds(1);
    expect(legacyLow.snapshot.settings.drawSeconds).toBe(45);
    expect(legacyLow.snapshot.settings.guessSeconds).toBe(20);
    expect(legacyLow.snapshot.settings.voteSeconds).toBe(15);
    expect(legacyLow.snapshot.settings.resultsSeconds).toBe(10);

    const player = await (await import('./helpers')).TestSocket.connect(
      `${server.url}?role=player&room=${roomCode}&clientId=p1`
    );
    player.send({ type: 'joinRoom', roomCode, name: 'Ada' });
    const joined = await player.readUntilType('roomSnapshot');
    expect(joined.snapshot.players[0].isHost).toBe(true);

    // Host phone can update settings.
    player.send(settings(12, 180, 120, 90, 30));
    const hostUpdated = await player.readUntilSettingsRounds(3);
    expect(hostUpdated.snapshot.settings.rounds).toBe(3);
    expect(hostUpdated.snapshot.settings.drawSeconds).toBe(120);
    expect(hostUpdated.snapshot.settings.guessSeconds).toBe(60);
    expect(hostUpdated.snapshot.settings.voteSeconds).toBe(40);
    expect(hostUpdated.snapshot.settings.resultsSeconds).toBe(15);

    const guest = await joinPlayer(server.url, roomCode, 'p2', 'Grace');
    guest.send(settings(2, 60, 20, 15, 12));
    const error = await guest.readUntilType('error');
    expect(error.code).toBe('not_authorized');

    for (const s of [player, guest, display]) s.close();
  });
});
