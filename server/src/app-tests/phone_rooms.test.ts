import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { clientSource, originAllowed, JOIN_FAILURES_BEFORE_BLOCK, JOIN_BLOCK_MS } from '../app';
import { connectDisplay, joinPlayer, joinPlayerWithSnapshot, spawnServer, TestSocket, type TestServer } from './helpers';

const servers: TestServer[] = [];
const sockets: TestSocket[] = [];
afterEach(async () => {
  for (const s of sockets.splice(0)) s.close();
  for (const s of servers.splice(0)) await s.close();
});
const start = async (options: Parameters<typeof spawnServer>[0] = {}): Promise<TestServer> => {
  const server = await spawnServer(options);
  servers.push(server);
  return server;
};

async function phoneCreates(server: TestServer, id: string, hostScreen: boolean) {
  const phone = await TestSocket.connect(`${server.url}?role=player&clientId=${id}&sessionToken=${id}-s`);
  sockets.push(phone);
  phone.send({ type: 'createRoom', name: 'Hosty', hostScreen });
  const created = await phone.readUntilType('roomCreated');
  return { phone, roomCode: created.snapshot.roomCode as string, created };
}

describe('phone-created rooms', () => {
  it('lets a phone create a room and become its host, with the screen choice recorded', async () => {
    const server = await start();
    const { created } = await phoneCreates(server, 'host1', false);
    expect(created.hostToken).toBe('');
    expect(created.snapshot.hostScreen).toBe(false);
    expect(created.snapshot.players).toHaveLength(1);
    expect(created.snapshot.players[0]).toMatchObject({ name: 'Hosty', isHost: true });
  });

  it('plays a phone-only game: others join by code, host starts', async () => {
    const server = await start();
    const { phone, roomCode } = await phoneCreates(server, 'host1', false);
    const b = await joinPlayer(server.url, roomCode, 'b1', 'Bo');
    const c = await joinPlayer(server.url, roomCode, 'c1', 'Cy');
    sockets.push(b, c);
    phone.send({ type: 'startGame' });
    const started = await b.readUntilPhase('drawing');
    expect(started.snapshot.phase).toBe('drawing');
  });

  it('lets a TV attach by code as a viewer that cannot control the game', async () => {
    const server = await start();
    const { roomCode } = await phoneCreates(server, 'host1', true);
    const tv = await TestSocket.connect(`${server.url}?role=display&room=${roomCode}&clientId=tv1&sessionToken=t`);
    sockets.push(tv);
    const snapshot = await tv.readUntilType('roomSnapshot');
    expect(snapshot.snapshot.roomCode).toBe(roomCode);
    tv.send({ type: 'startGame' });
    expect((await tv.readUntilType('error')).code).toBe('not_authorized');
    expect(server.app.state.rooms.get(roomCode)?.displays.size).toBe(0);
    expect(server.app.state.rooms.get(roomCode)?.viewerDisplays.size).toBe(1);
  });

  it('keeps the game going when the TV leaves and rejoins mid-game', async () => {
    const server = await start();
    const { phone, roomCode } = await phoneCreates(server, 'host1', true);
    const b = await joinPlayer(server.url, roomCode, 'b1', 'Bo');
    const c = await joinPlayer(server.url, roomCode, 'c1', 'Cy');
    const tv = await TestSocket.connect(`${server.url}?role=display&room=${roomCode}&clientId=tv1&sessionToken=t`);
    sockets.push(b, c, tv);
    phone.send({ type: 'startGame' });
    await b.readUntilPhase('drawing');
    tv.close();
    await tv.waitForClose();
    const tv2 = await TestSocket.connect(`${server.url}?role=display&room=${roomCode}&clientId=tv1&sessionToken=t`);
    sockets.push(tv2);
    expect((await tv2.readUntilPhase('drawing')).snapshot.phase).toBe('drawing');
  });

  it('does not count a viewer TV as a player seat', async () => {
    const server = await start();
    const { roomCode } = await phoneCreates(server, 'host1', true);
    const tv = await TestSocket.connect(`${server.url}?role=display&room=${roomCode}&clientId=tv1&sessionToken=t`);
    sockets.push(tv);
    const snap = await tv.readUntilType('roomSnapshot');
    expect(snap.snapshot.players).toHaveLength(1);
  });

  it('passes the host role on when the creating phone leaves', async () => {
    const server = await start();
    const { phone, roomCode } = await phoneCreates(server, 'host1', false);
    const b = await joinPlayer(server.url, roomCode, 'b1', 'Bo');
    sockets.push(b);
    phone.close();
    await phone.waitForClose();
    for (let i = 0; i < 12; i += 1) {
      const m = await b.readJson();
      const players = m.players ?? m.snapshot?.players;
      if (players?.find((p: { id: string }) => p.id === 'b1')?.isHost) return;
    }
    throw new Error('host was not transferred');
  });

  it('still lets a display create a room and the first phone become host', async () => {
    const server = await start();
    const tv = await connectDisplay(server.url);
    sockets.push(tv);
    tv.send({ type: 'createRoom' });
    const created = await tv.readUntilType('roomCreated');
    expect(created.hostToken).toHaveLength(36);
    const { socket, snapshot } = await joinPlayerWithSnapshot(server.url, created.snapshot.roomCode, 'first', 'First');
    sockets.push(socket);
    expect(snapshot.snapshot.players.find((x: { id: string }) => x.id === 'first').isHost).toBe(true);
  });

  it('refuses a second room from a phone already in one, and floods of creations', async () => {
    const server = await start();
    const { phone } = await phoneCreates(server, 'host1', false);
    phone.send({ type: 'createRoom', name: 'Again' });
    expect((await phone.readUntilType('error')).code).toBe('session_in_use');

    let blocked = false;
    for (let i = 0; i < 9 && !blocked; i += 1) {
      const p = await TestSocket.connect(`${server.url}?role=player&clientId=flood${i}&sessionToken=f${i}`);
      sockets.push(p);
      p.send({ type: 'createRoom', name: `F${i}`, hostScreen: false });
      const reply = await p.readJson();
      blocked = reply.type === 'error' && reply.code === 'too_many_rooms';
    }
    // Same source address: the seventh creation in a minute is refused (one was made above).
    expect(blocked).toBe(true);
  });
});

describe('join protection', () => {
  it('cools a source down after repeated wrong room codes, then recovers', async () => {
    let now = 1_000_000;
    const server = await start({ now: () => now });
    for (let i = 0; i < JOIN_FAILURES_BEFORE_BLOCK; i += 1) {
      const s = await TestSocket.connect(`${server.url}?role=player&room=ZZ${String.fromCharCode(65 + i)}Z&clientId=g${i}`);
      sockets.push(s);
      expect((await s.readUntilType('error')).code).toBe('room_not_found');
    }
    const blocked = await TestSocket.connect(`${server.url}?role=player&room=ABCD&clientId=late`);
    sockets.push(blocked);
    expect((await blocked.readUntilType('error')).code).toBe('too_many_attempts');

    now += JOIN_BLOCK_MS + 1;
    const again = await TestSocket.connect(`${server.url}?role=player&room=ABCD&clientId=later`);
    sockets.push(again);
    expect((await again.readUntilType('error')).code).toBe('room_not_found');
  });
});

describe('origin and source checks', () => {
  it('allows same-origin and listed origins, refuses others', () => {
    expect(originAllowed(undefined, 'game.lan:3000', [])).toBe(true);
    expect(originAllowed('http://game.lan:3000', 'game.lan:3000', [])).toBe(true);
    expect(originAllowed('http://evil.example', 'game.lan:3000', [])).toBe(false);
    expect(originAllowed('https://party.example', 'game.lan:3000', ['https://party.example'])).toBe(true);
    expect(originAllowed('not a url', 'game.lan:3000', [])).toBe(false);
  });

  it('refuses a cross-origin websocket upgrade', async () => {
    const server = await start();
    const ws = new WebSocket(`${server.url}?role=player`, { headers: { Origin: 'http://evil.example' } });
    const outcome = await new Promise<string>((resolve) => {
      ws.on('open', () => resolve('open'));
      ws.on('error', () => resolve('error'));
    });
    expect(outcome).toBe('error');
  });

  it('uses X-Forwarded-For only when the proxy is trusted', () => {
    expect(clientSource('10.0.0.1', '203.0.113.9, 10.0.0.1', true)).toBe('203.0.113.9');
    expect(clientSource('10.0.0.1', '203.0.113.9', false)).toBe('10.0.0.1');
    expect(clientSource(undefined, undefined, false)).toBe('unknown');
  });
});

describe('removing a player', () => {
  const room = (server: TestServer, code: string) => server.app.state.rooms.get(code)!;

  it('lets the host phone remove someone from the lobby, who can then join again', async () => {
    const server = await start();
    const { phone, roomCode } = await phoneCreates(server, 'host1', false);
    const b = await joinPlayer(server.url, roomCode, 'b1', 'Bo');
    sockets.push(b);
    phone.send({ type: 'kickPlayer', playerId: 'b1' });
    await b.readUntilType('kicked');
    expect(room(server, roomCode).players.has('b1')).toBe(false);
    b.close();
    const again = await joinPlayer(server.url, roomCode, 'b1', 'Bo');
    sockets.push(again);
    expect(room(server, roomCode).players.get('b1')?.connected).toBe(true);
  });

  it('refuses other players, removing yourself and someone who is not there', async () => {
    const server = await start();
    const { phone, roomCode } = await phoneCreates(server, 'host1', false);
    const b = await joinPlayer(server.url, roomCode, 'b1', 'Bo');
    sockets.push(b);
    b.send({ type: 'kickPlayer', playerId: 'host1' });
    expect((await b.readUntilType('error')).code).toBe('not_authorized');
    phone.send({ type: 'kickPlayer', playerId: 'host1' });
    expect((await phone.readUntilType('error')).code).toBe('cannot_kick_self');
    phone.send({ type: 'kickPlayer', playerId: 'nobody' });
    expect((await phone.readUntilType('error')).code).toBe('player_not_found');
    expect(room(server, roomCode).players.size).toBe(2);
  });

  it('lets the TV remove a player during a game, keeps their points, and lets them come back', async () => {
    const server = await start();
    const tv = await connectDisplay(server.url);
    sockets.push(tv);
    tv.send({ type: 'createRoom' });
    const roomCode = (await tv.readUntilType('roomCreated')).snapshot.roomCode as string;
    const players = await Promise.all(['a1', 'b1', 'c1', 'd1'].map((id) => joinPlayer(server.url, roomCode, id, id.toUpperCase())));
    sockets.push(...players);
    tv.send({ type: 'startGame' });
    await players[3].readUntilPhase('drawing');
    tv.send({ type: 'kickPlayer', playerId: 'd1' });
    await players[3].readUntilType('kicked');
    expect(room(server, roomCode).players.get('d1')?.connected).toBe(false);
    expect(room(server, roomCode).phase).toBe('drawing');
    players[3].close();
    const back = await joinPlayer(server.url, roomCode, 'd1', 'D1');
    sockets.push(back);
    expect(room(server, roomCode).players.get('d1')?.connected).toBe(true);
  });

  it('lets the host turn the TV reminder off and on', async () => {
    const server = await start();
    const { phone, roomCode } = await phoneCreates(server, 'host1', true);
    phone.send({ type: 'setHostScreen', on: false });
    await expect.poll(() => room(server, roomCode).hostScreen).toBe(false);
    phone.send({ type: 'setHostScreen', on: true });
    await expect.poll(() => room(server, roomCode).hostScreen).toBe(true);
    const b = await joinPlayer(server.url, roomCode, 'b1', 'Bo');
    sockets.push(b);
    b.send({ type: 'setHostScreen', on: false });
    expect((await b.readUntilType('error')).code).toBe('not_authorized');
  });
});
