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

describe('chain mode over WebSocket', () => {
  it('runs the first step and keeps previous items private to the right player', async () => {
    const display = await connectDisplay(server.url, 'clientId=tvc&sessionToken=s');
    const { roomCode } = await createTestRoom(display);
    const players = [
      await joinPlayer(server.url, roomCode, 'ca', 'Ada'),
      await joinPlayer(server.url, roomCode, 'cb', 'Bo'),
      await joinPlayer(server.url, roomCode, 'cc', 'Cy')
    ];
    sockets.push(display, ...players);
    players[0].send({ type: 'setMode', modeId: 'chain' });
    players[0].send({ type: 'startGame' });
    const first = await players[1].readUntilPhase('inGame');
    expect(first.snapshot.modeView).toMatchObject({ stage: 'step', kind: 'text', step: 0 });

    for (const [i, p] of players.entries()) {
      p.send({ type: 'modeAction', action: 'submitText', payload: { text: `word ${i}` } });
    }
    let view: any;
    for (let i = 0; i < 20 && view?.step !== 1; i += 1) {
      view = (await players[1].readUntilType('roomSnapshot')).snapshot.modeView;
    }
    expect(view).toMatchObject({ step: 1, kind: 'drawing', previous: { kind: 'text', text: 'word 0' } });
    let tv: any;
    for (let i = 0; i < 20 && tv?.step !== 1; i += 1) {
      tv = (await display.readUntilType('roomSnapshot')).snapshot.modeView;
    }
    expect(tv).not.toHaveProperty('previous');
  });
});
