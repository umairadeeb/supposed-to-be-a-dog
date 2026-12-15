import { CANVAS_HEIGHT, CANVAS_WIDTH } from '../../../shared/constants';
import type { DrawingDoc, Role, ScoreEntry } from '../../../shared/protocol';
import type { ModeSettings } from '../../../shared/modes';
import { sanitizeText } from '../../../shared/text';
import { EngineError, type EngineEvent } from '../engine';
import { shuffle } from '../rng';
import type { ModeDefinition, ModeGame, ModeHost } from './types';

// All tuning lives here so a playtest only edits one block.
export const CHOOSE_MS = 15_000;
export const SUMMARY_MS = 6_000;
export const ARTIST_GRACE_MS = 10_000;
export const WORD_CHOICES = 3;
export const MAX_GUESS_LENGTH = 40;
export const MAX_BATCH_POINTS = 64;
export const MAX_BATCHES_PER_SECOND = 20;
export const MAX_POINTS_PER_TURN = 6000;
export const MAX_STROKES_PER_TURN = 300;
export const MAX_FEED = 30;
const HINT_STEPS = [
  { at: 0.4, share: 0.25 },
  { at: 0.7, share: 0.5 }
] as const;

/** Points for a correct guess: more for early guesses and for being among the first. */
export function guesserPoints(remainingFraction: number, orderIndex: number): number {
  const fraction = Math.min(1, Math.max(0, remainingFraction));
  return Math.max(10, 50 + Math.round(150 * fraction) - 15 * orderIndex);
}

/** The artist earns by how many of the guessers got it. */
export function artistPoints(correct: number, guessers: number): number {
  return guessers === 0 ? 0 : Math.round((100 * correct) / guessers);
}

export function normalizeGuess(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function distanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
}

interface Stroke {
  id: number;
  color: string;
  size: number;
  points: Array<[number, number]>;
  fill?: boolean;
}

type Stage = 'choose' | 'draw' | 'summary';

interface Turn {
  artistId: string;
  words: string[];
  word: string;
  stage: Stage;
  strokes: Stroke[];
  pointCount: number;
  seq: number;
  recent: number[];
  warned: boolean;
  correct: string[];
  gained: Map<string, number>;
  feed: Array<{ name: string; text?: string; correct?: boolean }>;
  feedback: Map<string, 'wrong' | 'close' | 'correct'>;
  guessed: Map<string, Set<string>>;
  hintOrder: number[];
  hintsShown: number;
  drawStartMs: number;
  goneSince: number | null;
}

export class SkribblGame implements ModeGame {
  turnToken = 1;
  deadlineMs: number | null = null;
  finished = false;
  round = 1;
  totalRounds: number;

  private ids: string[] = [];
  private turnNumber = -1;
  private turns = 0;
  private turn: Turn | null = null;
  private stream: unknown = null;
  private readonly rounds: number;
  private readonly drawMs: number;
  private readonly hints: boolean;
  private readonly level: string;
  private pool: string[];

  constructor(private host: ModeHost, settings: ModeSettings) {
    this.rounds = Number(settings.rounds);
    this.drawMs = Number(settings.drawSeconds) * 1000;
    this.hints = settings.hints !== false;
    this.level = typeof settings.difficulty === 'string' ? settings.difficulty : 'easy';
    this.totalRounds = this.rounds;
    this.pool = this.usableWords();
  }

  private usableWords(): string[] {
    return shuffle(this.host.words(this.level).filter((w) => w.length >= 3 && w.length <= 30));
  }

  participants(): string[] {
    return this.ids;
  }

  start(nowMs: number): void {
    if (this.pool.length < WORD_CHOICES) {
      throw new EngineError('pack_too_small', 'This prompt pack has too few short entries for this game.');
    }
    this.ids = this.host.activePlayers().map((p) => p.id);
    this.turns = this.rounds * this.ids.length;
    this.nextTurn(nowMs);
  }

  action(playerId: string, action: string, payload: unknown, nowMs: number): EngineEvent {
    const turn = this.turn;
    if (!turn) throw new EngineError('invalid_phase', 'No turn is running.');
    if (action === 'sync') {
      this.stream = { kind: 'sync', seq: turn.seq, strokes: turn.strokes };
      return 'stream';
    }
    if (!this.ids.includes(playerId)) {
      throw new EngineError('spectator', 'You joined after this game started. Watch this one.');
    }
    const body = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
    switch (action) {
      case 'chooseWord':
        return this.chooseWord(turn, playerId, body.index, nowMs);
      case 'stroke':
        return this.stroke(turn, playerId, body, nowMs);
      case 'clear':
        return this.clear(turn, playerId);
      case 'guess':
        return this.guess(turn, playerId, body.text, nowMs);
      default:
        throw new EngineError('invalid_message', 'Unknown action.');
    }
  }

  advance(nowMs: number): EngineEvent {
    if (this.turn?.stage !== 'summary') {
      throw new EngineError('invalid_phase', 'Wait for this turn to finish.');
    }
    this.nextTurn(nowMs);
    return 'phaseChanged';
  }

  shift(ms: number): void {
    if (this.deadlineMs !== null) this.deadlineMs += ms;
  }

  tick(nowMs: number): EngineEvent | null {
    const turn = this.turn;
    if (!turn || this.finished) return null;
    if (turn.stage === 'draw' && this.artistGone(turn, nowMs)) {
      this.endTurn(turn, nowMs, false);
      return 'phaseChanged';
    }
    if (this.deadlineMs === null || nowMs < this.deadlineMs) {
      return this.revealHint(turn, nowMs) ? 'snapshot' : null;
    }
    if (turn.stage === 'choose') {
      this.beginDrawing(turn, turn.words[Math.floor(this.host.rng.random() * turn.words.length)], nowMs);
    } else if (turn.stage === 'draw') {
      this.endTurn(turn, nowMs, true);
    } else {
      this.nextTurn(nowMs);
    }
    return 'phaseChanged';
  }

  rosterChanged(nowMs: number): EngineEvent | null {
    const turn = this.turn;
    if (!turn || turn.stage !== 'draw') return 'playerListChanged';
    const gone = !this.host.player(turn.artistId)?.connected;
    turn.goneSince = gone ? turn.goneSince ?? nowMs : null;
    if (this.everyoneGuessed(turn)) {
      this.endTurn(turn, nowMs, true);
      return 'phaseChanged';
    }
    return 'playerListChanged';
  }

  takeStream(): unknown {
    const data = this.stream;
    this.stream = null;
    return data;
  }

  view(viewerId: string | null, role: Role): unknown {
    const turn = this.turn;
    if (!turn) return null;
    const artist = this.host.player(turn.artistId)?.name ?? 'Player';
    const common = {
      stage: turn.stage,
      artistId: turn.artistId,
      artistName: artist,
      turn: this.turnNumber + 1,
      turns: this.turns,
      seq: turn.seq
    };
    if (turn.stage === 'choose') {
      return viewerId === turn.artistId && role === 'player' ? { ...common, words: turn.words } : common;
    }
    if (turn.stage === 'summary') {
      return {
        ...common,
        word: turn.word,
        drawing: this.document(turn),
        gained: this.names(turn.gained)
      };
    }
    const knows = viewerId !== null && role === 'player' && (viewerId === turn.artistId || turn.correct.includes(viewerId));
    return {
      ...common,
      word: knows ? turn.word : undefined,
      mask: knows ? undefined : this.mask(turn),
      feed: turn.feed,
      correctCount: turn.correct.length,
      guesserCount: this.guessers(turn).length,
      feedback: viewerId ? turn.feedback.get(viewerId) ?? null : null,
      isArtist: viewerId === turn.artistId
    };
  }

  scores(): ScoreEntry[] {
    return [];
  }

  private names(gained: Map<string, number>): Array<{ name: string; points: number }> {
    return [...gained].map(([id, points]) => ({ name: this.host.player(id)?.name ?? 'Player', points }));
  }

  private guessers(turn: Turn): string[] {
    return this.ids.filter((id) => id !== turn.artistId && this.host.player(id)?.connected);
  }

  private everyoneGuessed(turn: Turn): boolean {
    const guessers = this.guessers(turn);
    return guessers.length > 0 && guessers.every((id) => turn.correct.includes(id));
  }

  isDrawing(playerId: string): boolean {
    return this.turn?.artistId === playerId && (this.turn.stage === 'choose' || this.turn.stage === 'draw');
  }

  private artistGone(turn: Turn, nowMs: number): boolean {
    const gone = !this.host.player(turn.artistId)?.connected;
    if (!gone) {
      turn.goneSince = null;
      return false;
    }
    turn.goneSince ??= nowMs;
    return nowMs - turn.goneSince >= ARTIST_GRACE_MS;
  }

  private nextTurn(nowMs: number): void {
    for (;;) {
      this.turnNumber += 1;
      if (this.turnNumber >= this.turns) {
        this.finished = true;
        this.deadlineMs = null;
        this.turnToken += 1;
        return;
      }
      const artistId = this.ids[this.turnNumber % this.ids.length];
      this.round = Math.floor(this.turnNumber / this.ids.length) + 1;
      if (!this.host.player(artistId)?.connected) continue;
      break;
    }
    const artistId = this.ids[this.turnNumber % this.ids.length];
    const words: string[] = [];
    while (words.length < WORD_CHOICES) {
      if (this.pool.length === 0) this.pool = this.usableWords();
      words.push(this.pool.pop() as string);
    }
    this.turn = {
      artistId,
      words,
      word: '',
      stage: 'choose',
      strokes: [],
      pointCount: 0,
      seq: 0,
      recent: [],
      warned: false,
      correct: [],
      gained: new Map(),
      feed: [],
      feedback: new Map(),
      guessed: new Map(),
      hintOrder: [],
      hintsShown: 0,
      drawStartMs: nowMs,
      goneSince: null
    };
    this.deadlineMs = nowMs + CHOOSE_MS;
    this.turnToken += 1;
  }

  private chooseWord(turn: Turn, playerId: string, index: unknown, nowMs: number): EngineEvent {
    if (turn.stage !== 'choose' || playerId !== turn.artistId) {
      throw new EngineError('invalid_phase', 'You cannot choose a word now.');
    }
    if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= turn.words.length) {
      throw new EngineError('invalid_message', 'Pick one of the offered words.');
    }
    this.beginDrawing(turn, turn.words[index], nowMs);
    return 'phaseChanged';
  }

  private beginDrawing(turn: Turn, word: string, nowMs: number): void {
    turn.word = word;
    turn.stage = 'draw';
    turn.drawStartMs = nowMs;
    const letterIndexes = [...word].flatMap((ch, i) => (/\p{L}|\p{N}/u.test(ch) ? [i] : []));
    turn.hintOrder = shuffle(letterIndexes);
    this.deadlineMs = nowMs + this.drawMs;
    this.turnToken += 1;
  }

  private stroke(turn: Turn, playerId: string, body: Record<string, unknown>, nowMs: number): EngineEvent {
    if (turn.stage !== 'draw' || playerId !== turn.artistId) {
      throw new EngineError('not_artist', 'Only the artist can draw.');
    }
    const { id, color, size, points } = body;
    const fill = body.fill === true;
    if (
      typeof id !== 'number' || !Number.isInteger(id) ||
      typeof color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(color) ||
      typeof size !== 'number' || !(size >= 1 && size <= 32) ||
      !Array.isArray(points) || points.length === 0 || points.length > MAX_BATCH_POINTS
    ) {
      throw new EngineError('invalid_message', 'Stroke was not understood.');
    }
    const clean: Array<[number, number]> = [];
    for (const p of points) {
      if (!Array.isArray(p) || p.length !== 2) throw new EngineError('invalid_message', 'Stroke was not understood.');
      const [x, y] = p as [unknown, unknown];
      if (typeof x !== 'number' || typeof y !== 'number' || !(x >= 0 && x < CANVAS_WIDTH && y >= 0 && y < CANVAS_HEIGHT)) {
        throw new EngineError('point_out_of_bounds', 'Drawing point is outside the canvas.');
      }
      clean.push([Math.round(x), Math.round(y)]);
    }
    turn.recent = turn.recent.filter((t) => nowMs - t < 1000);
    const last = turn.strokes[turn.strokes.length - 1];
    const startsStroke = !last || last.id !== id;
    if (
      turn.recent.length >= MAX_BATCHES_PER_SECOND ||
      turn.pointCount + clean.length > MAX_POINTS_PER_TURN ||
      (startsStroke && turn.strokes.length >= MAX_STROKES_PER_TURN)
    ) {
      if (!turn.warned) {
        turn.warned = true;
        throw new EngineError('rate_limited', 'Drawing too fast. Some strokes were skipped.');
      }
      return 'stream';
    }
    turn.recent.push(nowMs);
    turn.pointCount += clean.length;
    if (startsStroke) turn.strokes.push({ id, color, size, points: clean, ...(fill ? { fill } : {}) });
    else last.points.push(...clean);
    turn.seq += 1;
    this.stream = { kind: 'batch', seq: turn.seq, id, color, size, points: clean, ...(fill ? { fill } : {}) };
    return 'stream';
  }

  private clear(turn: Turn, playerId: string): EngineEvent {
    if (turn.stage !== 'draw' || playerId !== turn.artistId) {
      throw new EngineError('not_artist', 'Only the artist can draw.');
    }
    turn.strokes = [];
    turn.seq += 1;
    this.stream = { kind: 'clear', seq: turn.seq };
    return 'stream';
  }

  private guess(turn: Turn, playerId: string, raw: unknown, nowMs: number): EngineEvent {
    if (turn.stage !== 'draw') throw new EngineError('invalid_phase', 'No guessing right now.');
    if (playerId === turn.artistId) throw new EngineError('own_guess', 'The artist cannot guess.');
    if (turn.correct.includes(playerId)) throw new EngineError('duplicate_submission', 'You already got it.');
    const text = sanitizeText(typeof raw === 'string' ? raw : '', MAX_GUESS_LENGTH);
    const guess = normalizeGuess(text);
    if (guess === '') throw new EngineError('empty_guess', 'Enter a guess before submitting.');
    const seen = turn.guessed.get(playerId) ?? new Set<string>();
    if (seen.has(guess)) throw new EngineError('duplicate_guess', 'You already tried that.');
    seen.add(guess);
    turn.guessed.set(playerId, seen);
    const name = this.host.player(playerId)?.name ?? 'Player';
    const target = normalizeGuess(turn.word);
    this.turnToken += 1;
    if (guess === target) {
      const remaining = Math.max(0, (this.deadlineMs ?? nowMs) - nowMs) / this.drawMs;
      const points = guesserPoints(remaining, turn.correct.length);
      turn.correct.push(playerId);
      turn.gained.set(playerId, points);
      this.host.addScore(playerId, points);
      turn.feedback.set(playerId, 'correct');
      turn.feed.push({ name, correct: true });
      if (this.everyoneGuessed(turn)) this.endTurn(turn, nowMs, true);
      return 'phaseChanged';
    }
    const close = target.length >= 5 && distanceAtMostOne(guess, target);
    turn.feedback.set(playerId, close ? 'close' : 'wrong');
    // A near miss is private so it cannot leak the word.
    turn.feed.push(close ? { name } : { name, text });
    if (turn.feed.length > MAX_FEED) turn.feed.shift();
    return 'snapshot';
  }

  private endTurn(turn: Turn, nowMs: number, award: boolean): void {
    if (award) {
      const points = artistPoints(turn.correct.length, this.guessers(turn).length);
      if (points > 0) {
        turn.gained.set(turn.artistId, points);
        this.host.addScore(turn.artistId, points);
      }
    }
    turn.stage = 'summary';
    this.deadlineMs = nowMs + SUMMARY_MS;
    this.turnToken += 1;
  }

  private document(turn: Turn): DrawingDoc {
    return {
      width: CANVAS_WIDTH,
      height: CANVAS_HEIGHT,
      strokes: turn.strokes.map((s) => ({
        color: s.color,
        size: s.size,
        ...(s.fill ? { fill: true } : {}),
        points: s.points.length >= 2 ? s.points.map(([x, y]) => ({ x, y })) : [...s.points, s.points[0]].map(([x, y]) => ({ x, y }))
      }))
    };
  }

  /** Reveals another letter when the timer passes a hint step; true when the mask changed. */
  private revealHint(turn: Turn, nowMs: number): boolean {
    if (!this.hints || turn.stage !== 'draw') return false;
    const elapsed = (nowMs - turn.drawStartMs) / this.drawMs;
    const total = turn.hintOrder.length;
    let want = 0;
    for (const step of HINT_STEPS) if (elapsed >= step.at) want = Math.floor(total * step.share);
    want = Math.min(want, Math.floor(total / 2));
    if (want <= turn.hintsShown) return false;
    turn.hintsShown = want;
    this.turnToken += 1;
    return true;
  }

  /** "_ _ _  _ _" with the hint letters revealed so far. */
  private mask(turn: Turn): string {
    const shown = new Set(turn.hintOrder.slice(0, turn.hintsShown));
    return [...turn.word].map((ch, i) => (/\p{L}|\p{N}/u.test(ch) ? (shown.has(i) ? ch : '_') : ch)).join('');
  }
}

export const skribblMode: ModeDefinition = {
  id: 'skribbl',
  create: (host, settings) => new SkribblGame(host, settings)
};
