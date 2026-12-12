import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { connectDisplay, createTestRoom, joinPlayer, spawnServer, type TestServer, type TestSocket } from './helpers';

let server: TestServer;
const sockets: TestSocket[] = [];
beforeEach(async () => {
  server = await spawnServer();
});
afterEach(async () => {
  for (const s of sockets.splice(0)) s.close();
  await server.close();
});

describe('skribbl over WebSocket', () => {
  it('relays the artist strokes live to guessers and the TV, and lets the TV ask for a catch-up', async () => {
    const display = await connectDisplay(server.url, 'clientId=tvs&sessionToken=s');
    const { roomCode } = await createTestRoom(display);
    const players = [
      await joinPlayer(server.url, roomCode, 'sa', 'Ada'),
      await joinPlayer(server.url, roomCode, 'sb', 'Bo'),
      await joinPlayer(server.url, roomCode, 'sc', 'Cy')
    ];
    sockets.push(display, ...players);
    players[0].send({ type: 'setMode', modeId: 'skribbl' });
    players[0].send({ type: 'startGame' });
    const started = await players[0].readUntilPhase('inGame');
    const artistId = started.snapshot.modeView.artistId as string;
    const artist = players.find((_, i) => ['sa', 'sb', 'sc'][i] === artistId) as TestSocket;
    const guesser = players.find((p) => p !== artist) as TestSocket;

    artist.send({ type: 'modeAction', action: 'chooseWord', payload: { index: 0 } });
    await guesser.readUntilPhase('inGame');
    artist.send({
      type: 'modeAction',
      action: 'stroke',
      payload: { id: 1, color: '#000000', size: 4, points: [[1, 1], [20, 20]] }
    });
    const live = await guesser.readUntilType('modeStream');
    expect(live.data).toMatchObject({ kind: 'batch', seq: 1, id: 1 });
    expect((await display.readUntilType('modeStream', 60)).data).toMatchObject({ seq: 1 });

    display.send({ type: 'modeAction', action: 'sync' });
    expect((await display.readUntilType('modeStream', 60)).data).toMatchObject({ kind: 'sync', seq: 1 });
  });
});
