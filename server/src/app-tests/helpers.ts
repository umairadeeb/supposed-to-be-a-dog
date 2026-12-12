import { expect } from 'vitest';
import WebSocket from 'ws';
import { createApp, type App } from '../app';

export interface TestServer {
  app: App;
  /** ws://127.0.0.1:PORT/ws */
  url: string;
  httpUrl: string;
  close(): Promise<void>;
}

/** Starts the real app (HTTP + WebSocket) on a random port. Maintenance is manual: call app.tick(). */
export async function spawnServer(options: { now?: () => number; staticDir?: string } = {}): Promise<TestServer> {
  const app = createApp({ staticDir: options.staticDir ?? '/nonexistent', now: options.now, autoMaintenance: false });
  await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const address = app.server.address();
  if (!address || typeof address === 'string') throw new Error('no address');
  return {
    app,
    url: `ws://127.0.0.1:${address.port}/ws`,
    httpUrl: `http://127.0.0.1:${address.port}`,
    close: () => app.close()
  };
}

export type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A test client that queues every message so tests can read in order, like the Rust TestSocket. */
export class TestSocket {
  readonly ws: WebSocket;
  private queue: Json[] = [];
  private waiters: Array<() => void> = [];
  closed = false;
  closeCode: number | null = null;

  constructor(ws: WebSocket) {
    this.ws = ws;
    ws.on('message', (data, isBinary) => {
      if (!isBinary) {
        this.queue.push(JSON.parse(data.toString()));
        this.wake();
      }
    });
    ws.on('close', (code) => {
      this.closed = true;
      this.closeCode = code;
      this.wake();
    });
  }

  private wake(): void {
    const waiters = this.waiters;
    this.waiters = [];
    for (const w of waiters) w();
  }

  static async connect(url: string): Promise<TestSocket> {
    const ws = new WebSocket(url);
    const socket = new TestSocket(ws);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
    });
    return socket;
  }

  send(message: Json): void {
    this.ws.send(JSON.stringify(message));
  }

  sendRaw(text: string): void {
    this.ws.send(text);
  }

  /** Next JSON message; fails after timeoutMs (default 1000, like the Rust helper). */
  async readJson(timeoutMs = 1000): Promise<Json> {
    const deadline = Date.now() + timeoutMs;
    while (this.queue.length === 0) {
      if (this.closed) throw new Error('websocket closed');
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error('timed out waiting for websocket message');
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, remaining);
        this.waiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
    return this.queue.shift();
  }

  /** True if nothing arrives within timeoutMs. */
  async expectSilence(timeoutMs = 150): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, timeoutMs));
    expect(this.queue).toEqual([]);
  }

  async readUntilType(type: string, limit = 10): Promise<Json> {
    for (let i = 0; i < limit; i += 1) {
      const value = await this.readJson();
      if (value.type === type) return value;
    }
    throw new Error(`did not receive websocket message type ${type}`);
  }

  async readUntilPhase(phase: string): Promise<Json> {
    for (let i = 0; i < 20; i += 1) {
      const value = await this.readJson();
      if (value.snapshot?.phase === phase) return value;
    }
    throw new Error(`did not receive websocket snapshot for phase ${phase}`);
  }

  async readUntilSettingsRounds(rounds: number): Promise<Json> {
    for (let i = 0; i < 10; i += 1) {
      const value = await this.readJson();
      if (value.snapshot?.settings?.rounds === rounds) return value;
    }
    throw new Error(`did not receive websocket snapshot with ${rounds} rounds`);
  }

  /** Resolves with the close code once the server closes this socket. */
  async waitForClose(timeoutMs = 1000): Promise<number> {
    const deadline = Date.now() + timeoutMs;
    while (!this.closed) {
      if (Date.now() > deadline) throw new Error('timed out waiting for close');
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    return this.closeCode as number;
  }

  close(): void {
    this.ws.close();
  }
}

export function drawingValue(): Json {
  return {
    width: 1024,
    height: 768,
    strokes: [{ color: '#111111', size: 6, points: [{ x: 1, y: 1 }, { x: 30, y: 35 }] }]
  };
}

export async function connectDisplay(url: string, query = 'clientId=display&sessionToken=display-session'): Promise<TestSocket> {
  return TestSocket.connect(`${url}?role=display&${query}`);
}

export async function createTestRoom(display: TestSocket): Promise<{ roomCode: string; hostToken: string; snapshot: Json }> {
  display.send({ type: 'createRoom' });
  const created = await display.readUntilType('roomCreated');
  expect(created.hostToken).toHaveLength(36);
  return { roomCode: created.snapshot.roomCode, hostToken: created.hostToken, snapshot: created.snapshot };
}

export async function joinPlayerWithSnapshot(
  url: string,
  roomCode: string,
  clientId: string,
  name: string
): Promise<{ socket: TestSocket; snapshot: Json }> {
  const socket = await TestSocket.connect(
    `${url}?role=player&room=${roomCode}&clientId=${clientId}&sessionToken=${clientId}-session`
  );
  socket.send({ type: 'joinRoom', roomCode, name });
  const snapshot = await socket.readUntilType('roomSnapshot');
  return { socket, snapshot };
}

export async function joinPlayer(url: string, roomCode: string, clientId: string, name: string): Promise<TestSocket> {
  return (await joinPlayerWithSnapshot(url, roomCode, clientId, name)).socket;
}

export function playerName(message: Json, playerId: string): string | undefined {
  const players = message.players ?? message.snapshot?.players;
  return Array.isArray(players) ? players.find((p: Json) => p.id === playerId)?.name : undefined;
}
