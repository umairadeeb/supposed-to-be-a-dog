import { beforeAll, describe, expect, it } from 'vitest';
import { Room } from '../engine';
import { registerBuiltinModes } from '../modes/index';
import { artistPoints, guesserPoints, normalizeGuess, SUMMARY_MS } from '../modes/skribbl';
import { expectEngineError } from './helpers';

beforeAll(registerBuiltinModes);

function game(count = 3, settings: Record<string, unknown> = {}): Room {
  const room = new Room('ABCD', 'display', 'tok', 0);
  for (let i = 1; i <= count; i += 1) room.upsertPlayer(`p${i}`, `P${i}`, 1);
  room.setMode('skribbl', 2);
  room.updateModeSettings('skribbl', { rounds: 1, ...settings }, 3);
  room.handleStartOrAdvance(10);
  return room;
}
const view = (room: Room, id: string | null, role: 'player' | 'display' = 'player'): any => room.modeView(id, role);
const artistOf = (room: Room): string => view(room, 'p1').artistId;
function startDrawing(room: Room, now = 20): string {
  const artist = artistOf(room);
  room.modeAction(artist, 'chooseWord', { index: 0 }, now);
  return view(room, artist).word;
}
const stroke = (id: number, n = 2): any => ({
  id,
  color: '#112233',
  size: 4,
  points: Array.from({ length: n }, (_, i) => [10 + i, 20 + i])
});

describe('scoring and normalisation', () => {
  it('scores guessers by time and order, and the artist by share', () => {
    expect(guesserPoints(1, 0)).toBe(200);
    expect(guesserPoints(0.5, 0)).toBe(125);
    expect(guesserPoints(0.5, 2)).toBe(95);
    expect(guesserPoints(0, 30)).toBe(10);
    expect(artistPoints(0, 4)).toBe(0);
    expect(artistPoints(2, 4)).toBe(50);
    expect(artistPoints(19, 19)).toBe(100);
    expect(artistPoints(1, 0)).toBe(0);
  });

  it('folds case, accents, spacing and punctuation', () => {
    expect(normalizeGuess('  Café   Crème! ')).toBe('cafe creme');
    expect(normalizeGuess('ÉCLAIR')).toBe('eclair');
  });
});

describe('skribbl turns', () => {
  it('offers three words only to the artist, then hides the word from guessers', () => {
    const room = game();
    const artist = artistOf(room);
    const other = artist === 'p1' ? 'p2' : 'p1';
    expect(view(room, artist).words).toHaveLength(3);
    expect(view(room, other).words).toBeUndefined();
    const word = startDrawing(room);
    expect(view(room, artist).word).toBe(word);
    const guesserView = view(room, other);
    expect(guesserView.word).toBeUndefined();
    expect(guesserView.mask).toMatch(/^[_ ]+$/);
    expect(JSON.stringify(room.modeView(null, 'display'))).not.toContain(word);
  });

  it('picks a word at random when the artist does not choose in time', () => {
    const room = game();
    room.advanceIfExpired(10 + 15_001);
    expect(view(room, 'p1').stage).toBe('draw');
  });

  it('accepts a correct guess, hides it from others, and ends early when all guessed', () => {
    const room = game();
    const artist = artistOf(room);
    const word = startDrawing(room);
    const [a, b] = ['p1', 'p2', 'p3'].filter((id) => id !== artist);
    room.modeAction(a, 'guess', { text: 'nonsense' }, 21);
    room.modeAction(a, 'guess', { text: word.toUpperCase() }, 22);
    const feed = view(room, b).feed;
    expect(feed).toContainEqual({ name: expect.any(String), correct: true });
    expect(JSON.stringify(feed)).not.toContain(word);
    expectEngineError(() => room.modeAction(a, 'guess', { text: 'again' }, 23), 'duplicate_submission');
    room.modeAction(b, 'guess', { text: word }, 24);
    expect(view(room, a).stage).toBe('summary');
    expect(room.players.get(a)?.score).toBeGreaterThan(0);
    expect(room.players.get(artist)?.score).toBe(100);
  });

  it('rejects artist guesses, empty and duplicate guesses; keeps near misses private', () => {
    const room = game();
    const artist = artistOf(room);
    const word = startDrawing(room);
    const guesser = ['p1', 'p2', 'p3'].find((id) => id !== artist) as string;
    expectEngineError(() => room.modeAction(artist, 'guess', { text: 'x' }, 21), 'own_guess');
    expectEngineError(() => room.modeAction(guesser, 'guess', { text: '  ' }, 21), 'empty_guess');
    room.modeAction(guesser, 'guess', { text: 'zzzzz qqq' }, 22);
    expectEngineError(() => room.modeAction(guesser, 'guess', { text: 'ZZZZZ  QQQ' }, 23), 'duplicate_guess');
    if (word.length >= 5) {
      const near = word.slice(0, -1);
      room.modeAction(guesser, 'guess', { text: near }, 24);
      expect(view(room, guesser).feedback).toBe('close');
      const other = ['p1', 'p2', 'p3'].find((id) => id !== artist && id !== guesser) as string;
      expect(JSON.stringify(view(room, other).feed)).not.toContain(near);
    }
  });

  it('ends the turn at the deadline, then plays on and finishes after every artist drew', () => {
    const room = game(3);
    for (let turn = 0; turn < 3; turn += 1) {
      const now = 20 + turn * 1_000_000;
      startDrawing(room, now);
      room.advanceIfExpired(now + 80_001);
      expect(view(room, 'p1').stage).toBe('summary');
      room.advanceIfExpired(now + 80_001 + SUMMARY_MS + 1);
    }
    expect(room.phase).toBe('finalScores');
  });

  it('skips an artist who is disconnected when their turn starts', () => {
    const room = game(3);
    const first = artistOf(room);
    const next = ['p1', 'p2', 'p3'][(['p1', 'p2', 'p3'].indexOf(first) + 1) % 3];
    room.markDisconnected(next, 15);
    startDrawing(room);
    room.advanceIfExpired(20 + 80_001);
    room.advanceIfExpired(20 + 80_001 + SUMMARY_MS + 1);
    expect(view(room, first).artistId).not.toBe(next);
    expect(view(room, first).artistId).not.toBe(first);
  });

  it('ends the turn with no artist score when the artist stays away', () => {
    const room = game(3);
    const artist = artistOf(room);
    startDrawing(room);
    room.markDisconnected(artist, 30);
    room.advanceIfReady(30);
    room.advanceIfExpired(30 + 10_001);
    expect(view(room, 'p1', 'player').stage === 'summary' || view(room, 'p2').stage === 'summary').toBe(true);
    expect(room.players.get(artist)?.score).toBe(0);
  });

  it('reveals hint letters over time but never more than half', () => {
    const room = game(3, { drawSeconds: 100 });
    const artist = artistOf(room);
    const word = startDrawing(room, 0);
    const other = ['p1', 'p2', 'p3'].find((id) => id !== artist) as string;
    const letters = [...word].filter((c) => /\p{L}/u.test(c)).length;
    expect(view(room, other).mask.replace(/[^_]/g, '')).toHaveLength(letters);
    room.advanceIfExpired(45_000);
    room.advanceIfExpired(75_000);
    const shown = [...view(room, other).mask].filter((c) => /\p{L}/u.test(c)).length;
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThanOrEqual(Math.floor(letters / 2));
  });

  it('a late joiner cannot guess', () => {
    const room = game();
    startDrawing(room);
    room.upsertPlayer('late', 'Late', 25);
    expectEngineError(() => room.modeAction('late', 'guess', { text: 'hi' }, 26), 'spectator');
  });
});

describe('live strokes', () => {
  it('relays batches in order, builds the final drawing, and shows it in the summary', () => {
    const room = game();
    const artist = artistOf(room);
    startDrawing(room);
    expect(room.modeAction(artist, 'stroke', stroke(1, 3), 30)).toBe('stream');
    expect(room.takeModeStream()).toMatchObject({ kind: 'batch', seq: 1, id: 1 });
    room.modeAction(artist, 'stroke', stroke(1, 2), 31); // same id: appends
    room.modeAction(artist, 'stroke', stroke(2, 2), 32);
    expect(room.takeModeStream()).toMatchObject({ seq: 3, id: 2 });
    room.advanceIfExpired(20 + 80_001);
    const summary = view(room, artist);
    expect(summary.stage).toBe('summary');
    expect(summary.drawing.strokes).toHaveLength(2);
    expect(summary.drawing.strokes[0].points).toHaveLength(5);
  });

  it('rejects non-artists and out-of-range points', () => {
    const room = game();
    const artist = artistOf(room);
    startDrawing(room);
    const other = ['p1', 'p2', 'p3'].find((id) => id !== artist) as string;
    expectEngineError(() => room.modeAction(other, 'stroke', stroke(1), 30), 'not_artist');
    expectEngineError(() => room.modeAction(artist, 'stroke', { ...stroke(1), points: [[5000, 1]] }, 30), 'point_out_of_bounds');
    expectEngineError(() => room.modeAction(artist, 'stroke', { ...stroke(1), color: 'red' }, 30), 'invalid_message');
  });

  it('drops floods after warning once', () => {
    const room = game();
    const artist = artistOf(room);
    startDrawing(room);
    for (let i = 0; i < 20; i += 1) room.modeAction(artist, 'stroke', stroke(1), 1000);
    expectEngineError(() => room.modeAction(artist, 'stroke', stroke(1), 1000), 'rate_limited');
    expect(room.modeAction(artist, 'stroke', stroke(1), 1000)).toBe('stream');
    room.takeModeStream();
    expect(room.takeModeStream()).toBeNull();
  });

  it('catches a reconnecting client up with the log and honours clear', () => {
    const room = game();
    const artist = artistOf(room);
    startDrawing(room);
    room.modeAction(artist, 'stroke', stroke(1), 30);
    room.modeAction(artist, 'stroke', stroke(2), 31);
    const other = ['p1', 'p2', 'p3'].find((id) => id !== artist) as string;
    room.modeAction(other, 'sync', {}, 32);
    expect(room.takeModeStream()).toMatchObject({ kind: 'sync', seq: 2, strokes: [{ id: 1 }, { id: 2 }] });
    room.modeAction(artist, 'clear', {}, 33);
    expect(room.takeModeStream()).toMatchObject({ kind: 'clear', seq: 3 });
    room.modeAction(other, 'sync', {}, 34);
    expect(room.takeModeStream()).toMatchObject({ kind: 'sync', strokes: [] });
  });

  it('supports 20 players', () => {
    const room = game(20);
    expect(view(room, 'p1').turns).toBe(20);
  });
});
