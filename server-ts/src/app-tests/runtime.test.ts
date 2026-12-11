import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { MAX_FRAME_BYTES, RATE_LIMIT_BURST } from '../app';
import { connectDisplay, createTestRoom, joinPlayer, spawnServer, TestSocket, type TestServer } from './helpers';

// Covers the server-runtime spec: HTTP endpoints, input limits, cleanup, safe logging.
const servers: TestServer[] = [];
const sockets: TestSocket[] = [];

async function start(options: Parameters<typeof spawnServer>[0] = {}): Promise<TestServer> {
  const server = await spawnServer(options);
  servers.push(server);
  return server;
}

afterEach(async () => {
  vi.restoreAllMocks();
  for (const s of sockets.splice(0)) s.close();
  for (const s of servers.splice(0)) await s.close();
});

function staticSite(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'dog-static-'));
  writeFileSync(path.join(dir, 'index.html'), '<html>index</html>');
  writeFileSync(path.join(dir, 'sw.js'), '// sw');
  mkdirSync(path.join(dir, 'assets'));
  writeFileSync(path.join(dir, 'assets', 'app.js'), 'console.log(1)');
  return dir;
}

describe('http', () => {
  it('answers /api/health with 200 and no-store', async () => {
    const server = await start();
    const res = await fetch(`${server.httpUrl}/api/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toMatchObject({ ok: true, service: 'supposed-dog-server' });
  });

  it('serves static files with cache rules and falls back to index.html', async () => {
    const server = await start({ staticDir: staticSite() });
    const asset = await fetch(`${server.httpUrl}/assets/app.js`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('content-type')).toContain('javascript');
    expect(asset.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');

    const root = await fetch(`${server.httpUrl}/`);
    expect(await root.text()).toBe('<html>index</html>');
    expect(root.headers.get('cache-control')).toBe('no-cache');

    const join = await fetch(`${server.httpUrl}/join/ABCD`);
    expect(await join.text()).toBe('<html>index</html>');
    expect(join.headers.get('cache-control')).toBe('no-cache');
  });

  it('does not serve files outside the static directory', async () => {
    const server = await start({ staticDir: staticSite() });
    const res = await fetch(`${server.httpUrl}/..%2f..%2f..%2fetc%2fpasswd`);
    expect(await res.text()).toBe('<html>index</html>');
  });

  it('returns 404 for unknown api routes and 405 for non-GET', async () => {
    const server = await start({ staticDir: staticSite() });
    expect((await fetch(`${server.httpUrl}/api/nope`)).status).toBe(404);
    expect((await fetch(`${server.httpUrl}/`, { method: 'POST' })).status).toBe(405);
  });

  it('rejects websocket upgrades without a valid role', async () => {
    const server = await start();
    const ws = new WebSocket(`${server.url}?role=wizard`);
    const outcome = await new Promise<string>((resolve) => {
      ws.on('open', () => resolve('open'));
      ws.on('error', () => resolve('error'));
    });
    expect(outcome).toBe('error');
  });
});

describe('input limits', () => {
  it('tells the sender about malformed messages and keeps the connection', async () => {
    const server = await start();
    const display = await connectDisplay(server.url);
    sockets.push(display);
    display.sendRaw('not json');
    const error = await display.readUntilType('error');
    expect(error.code).toBe('invalid_message');
    display.send({ type: 'createRoom' });
    await display.readUntilType('roomCreated');
  });

  it('closes a connection that sends an oversized frame and leaves others unaffected', async () => {
    const server = await start();
    const display = await connectDisplay(server.url);
    const { roomCode } = await createTestRoom(display);
    const good = await joinPlayer(server.url, roomCode, 'good', 'Gus');
    const bad = await joinPlayer(server.url, roomCode, 'bad', 'Bea');
    sockets.push(display, good, bad);

    bad.sendRaw('x'.repeat(MAX_FRAME_BYTES + 10));
    expect(await bad.waitForClose()).toBe(1009);

    good.send({ type: 'heartbeat' });
    expect((await good.readUntilType('pong')).type).toBe('pong');
  });

  it('drops message floods, warns the sender once, and recovers', async () => {
    const server = await start();
    const display = await connectDisplay(server.url);
    sockets.push(display);
    for (let i = 0; i < RATE_LIMIT_BURST + 60; i += 1) display.send({ type: 'heartbeat' });

    const received: string[] = [];
    // Drain everything that arrives within a short window.
    for (;;) {
      try {
        received.push((await display.readJson(300)).type);
      } catch {
        break;
      }
    }
    expect(received.filter((t) => t === 'error')).toHaveLength(1);
    expect(received.filter((t) => t === 'pong').length).toBeLessThan(RATE_LIMIT_BURST + 60);
    expect(received.filter((t) => t === 'pong').length).toBeGreaterThanOrEqual(RATE_LIMIT_BURST - 1);

    await new Promise((resolve) => setTimeout(resolve, 200));
    display.send({ type: 'heartbeat' });
    expect((await display.readUntilType('pong')).type).toBe('pong');
  });

  it('ignores binary frames', async () => {
    const server = await start();
    const display = await connectDisplay(server.url);
    sockets.push(display);
    display.ws.send(Buffer.from([1, 2, 3]));
    display.send({ type: 'heartbeat' });
    expect((await display.readJson()).type).toBe('pong');
  });
});

describe('room lifecycle', () => {
  it('removes a room three hours after everyone disconnects', async () => {
    let now = 1_000_000;
    const server = await start({ now: () => now });
    const display = await connectDisplay(server.url);
    const { roomCode } = await createTestRoom(display);
    expect(server.app.state.rooms.has(roomCode)).toBe(true);

    display.close();
    await display.waitForClose();
    await new Promise((resolve) => setTimeout(resolve, 50));

    now += 3 * 60 * 60 * 1000 - 1000;
    server.app.tick();
    expect(server.app.state.rooms.has(roomCode)).toBe(true);

    now += 2000;
    server.app.tick();
    expect(server.app.state.rooms.has(roomCode)).toBe(false);
  });
});

describe('logging', () => {
  it('never logs tokens, names, or message bodies', async () => {
    const lines: string[] = [];
    for (const method of ['log', 'warn', 'error'] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void lines.push(args.join(' ')));
    }
    const server = await start();
    const display = await connectDisplay(server.url, 'clientId=tv&sessionToken=SECRET-SESSION-TOKEN');
    const { roomCode, hostToken } = await createTestRoom(display);
    const player = await joinPlayer(server.url, roomCode, 'p1', 'DistinctivePlayerName');
    sockets.push(display, player);
    player.sendRaw('{"type":"submitGuess","guess":"SECRET-GUESS-TEXT"');
    display.sendRaw('garbage SECRET-BODY');
    await player.readUntilType('error');

    const logged = lines.join('\n');
    for (const secret of ['SECRET-SESSION-TOKEN', hostToken, 'DistinctivePlayerName', 'SECRET-GUESS-TEXT', 'SECRET-BODY']) {
      expect(logged).not.toContain(secret);
    }
  });
});
