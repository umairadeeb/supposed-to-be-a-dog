// Bot soak: ROOMS rooms of PLAYERS bots each play a full game against a running server.
// Usage: node scripts/soak/soak.mjs [ws://127.0.0.1:3000/ws] [rooms] [players] ; prints server RSS if SERVER_PID is set.
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../server-ts/package.json', import.meta.url));
const WebSocket = require('ws');

const url = process.argv[2] ?? 'ws://127.0.0.1:3000/ws';
const ROOMS = Number(process.argv[3] ?? 5);
const PLAYERS = Number(process.argv[4] ?? 8);
const drawing = {
  width: 1024,
  height: 768,
  strokes: Array.from({ length: 40 }, (_, s) => ({
    color: '#112233',
    size: 6,
    points: Array.from({ length: 150 }, (_, i) => ({ x: (i * 6 + s) % 1000, y: (i * 4 + s * 3) % 700 }))
  }))
};

const rss = () => (process.env.SERVER_PID ? Number(execSync(`ps -o rss= -p ${process.env.SERVER_PID}`)) / 1024 : NaN);
let peakRss = 0;
const sampler = setInterval(() => (peakRss = Math.max(peakRss, rss() || 0)), 200);

function bot(roomCode, id, onFinal) {
  const ws = new WebSocket(`${url}?role=player&room=${roomCode}&clientId=${id}&sessionToken=${id}-s`);
  let lastToken = -1;
  ws.on('open', () => ws.send(JSON.stringify({ type: 'joinRoom', roomCode, name: id })));
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (process.env.DEBUG && m.type === 'error') console.log('error', id, m.code, m.message);
    const s = m.snapshot;
    if (!s) return;
    const me = s.players.find((p) => p.id === id);
    // The server picks the host (first phone to join), so ask it rather than assuming.
    const isHost = Boolean(me?.isHost);
    if (process.env.DEBUG && isHost) console.log(Date.now() % 1000000, id, s.phase, s.turnToken, 'sub', s.drawingSubmittedIds.length, s.guessSubmittedIds.length, s.voteSubmittedIds.length);
    // finalScores keeps the previous turn token, so check it before the duplicate guard.
    if (s.phase === 'finalScores') return onFinal();
    if (s.turnToken === lastToken) return;
    const send = (msg) => ws.send(JSON.stringify({ ...msg, turnToken: s.turnToken }));
    if (s.phase === 'lobby' && isHost && s.players.length === PLAYERS) {
      lastToken = s.turnToken;
      // Shortest game: 1 round, minimum timers.
      ws.send(JSON.stringify({ type: 'updateRoomSettings', settings: { rounds: 1, drawSeconds: 45, guessSeconds: 20, voteSeconds: 15, resultsSeconds: 10, promptPackId: 'safe-party' } }));
      ws.send(JSON.stringify({ type: 'startGame' }));
    } else if (s.phase === 'drawing' && !s.drawingSubmittedIds.includes(id)) {
      lastToken = s.turnToken;
      send({ type: 'submitDrawing', drawing });
    } else if (s.phase === 'guessing' && s.currentArtistId !== id) {
      lastToken = s.turnToken;
      send({ type: 'submitGuess', guess: `bluff ${id} ${s.turnToken}` });
    } else if (s.phase === 'voting' && s.currentArtistId !== id) {
      lastToken = s.turnToken;
      const opt = s.votingOptions.find((o) => o.authorPlayerId !== id);
      if (opt) send({ type: 'submitVote', optionId: opt.id });
    } else if (s.phase === 'results' && isHost && me) {
      lastToken = s.turnToken;
      const at = s.resultPresentation?.continueAtMs ?? 0;
      setTimeout(() => ws.send(JSON.stringify({ type: 'startGame' })), Math.max(0, at - Date.now() + 50));
    }
  });
  return ws;
}

async function room(n) {
  const display = new WebSocket(`${url}?role=display&clientId=tv${n}&sessionToken=tv${n}-s`);
  const created = await new Promise((resolve) => {
    display.on('open', () => display.send(JSON.stringify({ type: 'createRoom' })));
    display.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m.type === 'roomCreated') resolve(m.snapshot.roomCode);
    });
  });
  await new Promise((resolve) => {
    let done = false;
    const sockets = [];
    for (let i = 0; i < PLAYERS; i += 1) {
      sockets.push(bot(created, `r${n}p${i}`, () => {
        if (!done) {
          done = true;
          sockets.forEach((s) => s.close());
          display.close();
          resolve();
        }
      }));
    }
  });
}

const started = Date.now();
const before = process.env.SERVER_PID ? execSync(`ps -o cputime= -p ${process.env.SERVER_PID}`).toString().trim() : 'n/a';
await Promise.race([
  Promise.all(Array.from({ length: ROOMS }, (_, n) => room(n))),
  new Promise((_, reject) => setTimeout(() => reject(new Error('soak timed out after 240s')), 240_000))
]);
clearInterval(sampler);
const after = process.env.SERVER_PID ? execSync(`ps -o cputime= -p ${process.env.SERVER_PID}`).toString().trim() : 'n/a';
console.log(`rooms=${ROOMS} players=${PLAYERS} wall=${((Date.now() - started) / 1000).toFixed(1)}s peakRssMB=${peakRss.toFixed(0)} cpuTime ${before} -> ${after}`);
process.exit(0);
