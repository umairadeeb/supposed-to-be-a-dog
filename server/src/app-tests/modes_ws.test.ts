import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MODES, type ModeMeta } from '../../../shared/modes';
import { chainMode } from '../modes/chain';
import { registerMode } from '../modes/registry';
import type { ModeGame } from '../modes/types';
import { connectDisplay, createTestRoom, joinPlayer, spawnServer, type TestServer, type TestSocket } from './helpers';

// A mode that fails on its first timer tick, to prove one broken game cannot take the server down.
class BoomGame implements ModeGame {
  turnToken = 1;
  deadlineMs: number | null = 0;
  finished = false;
  round = 1;
  totalRounds = 1;
  participants = (): string[] => [];
  start(): void {}
  action(): never {
    throw new Error('boom');
  }
  advance = (): 'snapshot' => 'snapshot';
  tick(): never {
    throw new Error('boom');
  }
  shift(): void {}
  rosterChanged = (): null => null;
  view = (): unknown => ({ ok: true });
  scores = (): never[] => [];
}
const meta: ModeMeta = { id: 'chain', name: 'Boom', description: '', minPlayers: 3, maxPlayers: 20, settings: [] };

let server: TestServer;
const sockets: TestSocket[] = [];
const realIndex = MODES.findIndex((m) => m.id === 'chain');
const realMeta = MODES[realIndex];
beforeEach(async () => {
  server = await spawnServer(); // registers the built-in modes
  // Swap the real chain mode for the failing one for the length of each test.
  (MODES as ModeMeta[])[realIndex] = meta;
  registerMode({ id: 'chain', create: () => new BoomGame() });
});
afterEach(async () => {
  for (const s of sockets.splice(0)) s.close();
  await server.close();
  (MODES as ModeMeta[])[realIndex] = realMeta;
  registerMode(chainMode);
});

async function roomWithThree(): Promise<{ display: TestSocket; players: TestSocket[]; roomCode: string }> {
  const display = await connectDisplay(server.url, `clientId=tv${Math.random()}&sessionToken=s`);
  const { roomCode } = await createTestRoom(display);
  const players = [
    await joinPlayer(server.url, roomCode, `a${roomCode}`, 'Ada'),
    await joinPlayer(server.url, roomCode, `b${roomCode}`, 'Bo'),
    await joinPlayer(server.url, roomCode, `c${roomCode}`, 'Cy')
  ];
  sockets.push(display, ...players);
  return { display, players, roomCode };
}

describe('mode messages', () => {
  it('lets the host phone pick a mode and refuses guests', async () => {
    const { players } = await roomWithThree();
    players[2].send({ type: 'setMode', modeId: 'chain' });
    expect((await players[2].readUntilType('error')).code).toBe('not_authorized');

    players[0].send({ type: 'setMode', modeId: 'chain' });
    for (let i = 0; i < 12; i += 1) {
      const message = await players[0].readJson();
      if (message.snapshot?.modeId === 'chain') return;
    }
    throw new Error('never saw modeId chain');
  });

  it('sends the mode view in snapshots once a game runs', async () => {
    const { players } = await roomWithThree();
    players[0].send({ type: 'setMode', modeId: 'chain' });
    players[0].send({ type: 'startGame' });
    const started = await players[1].readUntilPhase('inGame');
    expect(started.snapshot.modeView).toEqual({ ok: true });
  });

  it('returns a failing game to the lobby without touching other rooms', async () => {
    const one = await roomWithThree();
    const two = await roomWithThree();
    one.players[0].send({ type: 'setMode', modeId: 'chain' });
    one.players[0].send({ type: 'startGame' });
    await one.players[1].readUntilPhase('inGame');

    server.app.tick(); // BoomGame throws on its first timer check
    const back = await one.players[1].readUntilPhase('lobby');
    expect(back.snapshot.phase).toBe('lobby');
    expect((await one.players[1].readUntilType('error')).code).toBe('game_failed');

    two.players[0].send({ type: 'heartbeat' });
    expect((await two.players[0].readUntilType('pong')).type).toBe('pong');
  });
});
