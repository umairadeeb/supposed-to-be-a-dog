import { afterEach, describe, expect, it } from 'vitest';
import {
  TestSocket,
  connectDisplay,
  createTestRoom,
  drawingValue,
  joinPlayer,
  joinPlayerWithSnapshot,
  spawnServer,
  type Json,
  type TestServer
} from './helpers';

let server: TestServer | undefined;
const sockets: TestSocket[] = [];

async function start(): Promise<string> {
  server = await spawnServer();
  return server.url;
}

// Track every socket so afterEach can close them.
function track<T extends TestSocket>(s: T): T {
  sockets.push(s);
  return s;
}
const display = async (url: string, query?: string) => track(await connectDisplay(url, query));
const player = async (url: string, room: string, id: string, name: string) => track(await joinPlayer(url, room, id, name));

afterEach(async () => {
  for (const s of sockets.splice(0)) s.close();
  await server?.close();
  server = undefined;
});

describe('websocket rooms', () => {
  it('websocket_end_game_is_host_only_and_can_close_the_room', async () => {
    const url = await start();
    const d = await display(url);
    const { roomCode } = await createTestRoom(d);
    const host = await player(url, roomCode, 'host-phone', 'Ada');
    const guest = await player(url, roomCode, 'guest-phone', 'Ben');

    guest.send({ type: 'endGame', close: true });
    expect((await guest.readUntilType('error')).code).toBe('not_authorized');

    host.send({ type: 'startGame' });
    await d.readUntilPhase('drawing');
    d.send({ type: 'endGame', close: false });
    await d.readUntilPhase('lobby');

    host.send({ type: 'endGame', close: true });
    await guest.readUntilType('roomClosed', 40);
    await d.readUntilType('roomClosed', 40);
    expect(server!.app.state.rooms.size).toBe(0);
  });

  it('websocket_invalid_reclaim_does_not_reserve_a_disconnected_player_id', async () => {
    const url = await start();
    const d = await display(url);
    const { roomCode } = await createTestRoom(d);
    const host = await player(url, roomCode, 'host-phone', 'Ada');

    host.send({ type: 'leaveRoom' });
    await d.readUntilType('playerListChanged');

    const attacker = track(
      await TestSocket.connect(`${url}?role=player&room=${roomCode}&clientId=host-phone&sessionToken=attacker-session`)
    );
    const error = await attacker.readUntilType('error');
    expect(error.code).toBe('invalid_player_session');

    const restored = await player(url, roomCode, 'host-phone', 'Ada');
    restored.send({
      type: 'updateRoomSettings',
      settings: { rounds: 3, drawSeconds: 60, guessSeconds: 20, voteSeconds: 15, resultsSeconds: 12, promptPackId: 'safe-party' }
    });
    const updated = await restored.readUntilSettingsRounds(3);
    expect(updated.snapshot.settings.rounds).toBe(3);
  });

  it('websocket_display_cannot_squat_a_disconnected_player_id', async () => {
    const url = await start();
    const d = await display(url);
    const { roomCode } = await createTestRoom(d);
    const host = await player(url, roomCode, 'host-phone', 'Ada');

    host.send({ type: 'leaveRoom' });
    await d.readUntilType('playerListChanged');

    const attacker = track(
      await TestSocket.connect(`${url}?role=display&room=${roomCode}&clientId=host-phone&sessionToken=attacker-session`)
    );
    const error = await attacker.readUntilType('error');
    expect(error.code).toBe('invalid_player_session');

    const restored = await player(url, roomCode, 'host-phone', 'Ada');
    restored.send({ type: 'startPractice' });
    const phase = await restored.readUntilType('phaseChanged');
    expect(phase.snapshot.phase).toBe('drawing');
    expect(phase.snapshot.gameMode).toBe('practice');
  });

  it('websocket_replacement_cannot_change_rooms_before_joining', async () => {
    const url = await start();
    const displayA = await display(url, 'clientId=display-a&sessionToken=display-a-session');
    const { roomCode: roomA } = await createTestRoom(displayA);
    const playerA = await player(url, roomA, 'player', 'Ada');
    await displayA.readUntilType('playerListChanged');

    const displayB = await display(url, 'clientId=display-b&sessionToken=display-b-session');
    const { roomCode: roomB } = await createTestRoom(displayB);

    const playerB = track(
      await TestSocket.connect(`${url}?role=player&room=${roomB}&clientId=player&sessionToken=player-session`)
    );
    const error = await playerB.readUntilType('error');
    expect(error.code).toBe('session_in_use');

    playerA.send({ type: 'heartbeat' });
    const pong = await playerA.readUntilType('pong');
    expect(typeof pong.nowMs).toBe('number');
  });

  it('websocket_join_into_another_room_disconnects_the_old_room_player', async () => {
    const url = await start();
    const displayA = await display(url, 'clientId=display-a&sessionToken=display-a-session');
    const { roomCode: roomA } = await createTestRoom(displayA);
    const p = await player(url, roomA, 'player', 'Ada');
    await displayA.readUntilType('playerListChanged');

    const displayB = await display(url, 'clientId=display-b&sessionToken=display-b-session');
    const { roomCode: roomB } = await createTestRoom(displayB);

    p.send({ type: 'joinRoom', roomCode: roomB, name: 'Ada' });
    await p.readUntilType('roomSnapshot');

    const disconnected = await displayA.readUntilType('playerListChanged');
    expect(disconnected.players[0].connected).toBe(false);
  });

  it('websocket_late_join_becomes_spectator_and_receives_room_updates', async () => {
    const url = await start();
    const d = await display(url, 'clientId=display');
    const { roomCode } = await createTestRoom(d);
    const p1 = await player(url, roomCode, 'p1', 'Ada');
    const p2 = await player(url, roomCode, 'p2', 'Grace');
    const p3 = await player(url, roomCode, 'p3', 'Linus');

    d.send({ type: 'startGame' });
    const phase = await d.readUntilType('phaseChanged');
    const turnToken = phase.snapshot.turnToken;

    const late = track(await TestSocket.connect(`${url}?role=player&room=${roomCode}&clientId=p4`));
    late.send({ type: 'joinRoom', roomCode, name: 'Margaret' });
    const joined = await late.readUntilType('roomSnapshot');
    const spectator = joined.snapshot.players.find((x: Json) => x.id === 'p4')?.spectator;
    expect(spectator).toBe(true);

    for (const p of [p1, p2, p3]) {
      p.send({ type: 'submitDrawing', turnToken, drawing: drawingValue() });
    }

    const update = await late.readUntilType('phaseChanged');
    expect(update.snapshot.phase).toBe('guessing');
  });

  it('websocket_nailed_it_marker_is_private_and_the_correct_vote_is_locked', async () => {
    const url = await start();
    const d = await display(url, 'clientId=display');
    const { roomCode } = await createTestRoom(d);
    const p1 = await player(url, roomCode, 'p1', 'Ada');
    const p2 = await player(url, roomCode, 'p2', 'Grace');
    const p3 = await player(url, roomCode, 'p3', 'Linus');

    d.send({ type: 'startGame' });
    const drawing = await d.readUntilPhase('drawing');
    const drawingToken = drawing.snapshot.turnToken;
    const p1Prompt = (await p1.readUntilType('promptAssigned')).prompt as string;
    const p2Prompt = (await p2.readUntilType('promptAssigned')).prompt as string;
    const p3Prompt = (await p3.readUntilType('promptAssigned')).prompt as string;

    for (const p of [p1, p2, p3]) {
      p.send({ type: 'submitDrawing', turnToken: drawingToken, drawing: drawingValue() });
    }
    const guessing = await d.readUntilPhase('guessing');
    const guessingToken = guessing.snapshot.turnToken;
    const artistId = guessing.snapshot.currentArtistId as string;
    await p1.readUntilPhase('guessing');
    await p2.readUntilPhase('guessing');
    await p3.readUntilPhase('guessing');

    let nailer: TestSocket, otherVoter: TestSocket, nailerId: string, nailerName: string, truth: string;
    switch (artistId) {
      case 'p1':
        [nailer, otherVoter, nailerId, nailerName, truth] = [p2, p3, 'p2', 'Grace', p1Prompt];
        break;
      case 'p2':
        [nailer, otherVoter, nailerId, nailerName, truth] = [p1, p3, 'p1', 'Ada', p2Prompt];
        break;
      case 'p3':
        [nailer, otherVoter, nailerId, nailerName, truth] = [p1, p2, 'p1', 'Ada', p3Prompt];
        break;
      default:
        throw new Error('unexpected artist');
    }
    nailer.send({ type: 'submitGuess', turnToken: guessingToken, guess: truth });
    otherVoter.send({ type: 'submitGuess', turnToken: guessingToken, guess: 'a carefully unrelated fake' });

    const nailedVoting = await nailer.readUntilPhase('voting');
    const otherVoting = await otherVoter.readUntilPhase('voting');
    const displayVoting = await d.readUntilPhase('voting');
    expect(nailedVoting.snapshot.nailedIt).toBe(true);
    expect(otherVoting.snapshot.nailedIt).toBe(false);
    expect(displayVoting.snapshot.nailedIt).toBe(false);
    expect(Array.isArray(nailedVoting.snapshot.voteSubmittedIds)).toBe(true);
    expect(nailedVoting.snapshot.voteSubmittedIds.length).toBeGreaterThan(0);
    expect(Array.isArray(nailedVoting.snapshot.votingOptions)).toBe(true);
    for (const option of nailedVoting.snapshot.votingOptions) {
      expect(option.isCorrect).toBe(false);
      expect(option.authorPlayerId ?? null).toBeNull();
    }

    const { socket, snapshot } = await joinPlayerWithSnapshot(url, roomCode, nailerId, nailerName);
    track(socket);
    expect(snapshot.snapshot.nailedIt).toBe(true);
  });

  it('websocket_player_dropout_during_drawing_does_not_stall_room', async () => {
    const url = await start();
    const d = await display(url, 'clientId=display');
    const { roomCode } = await createTestRoom(d);
    const p1 = await player(url, roomCode, 'p1', 'Ada');
    const p2 = await player(url, roomCode, 'p2', 'Grace');
    const p3 = await player(url, roomCode, 'p3', 'Linus');

    d.send({ type: 'startGame' });
    const phase = await d.readUntilType('phaseChanged');
    expect(phase.snapshot.phase).toBe('drawing');
    const turnToken = phase.snapshot.turnToken;

    p3.close();

    for (const p of [p1, p2]) {
      p.send({ type: 'submitDrawing', turnToken, drawing: drawingValue() });
    }

    const next = await d.readUntilType('phaseChanged');
    expect(next.snapshot.phase).toBe('guessing');
  });
});
