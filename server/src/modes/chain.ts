import type { DrawingDoc, Role, ScoreEntry } from '../../../shared/protocol';
import type { ModeSettings } from '../../../shared/modes';
import { sanitizeText } from '../../../shared/text';
import { EngineError, validateDrawing, type EngineEvent } from '../engine';
import type { ModeDefinition, ModeGame, ModeHost } from './types';
import { RevealCursor } from './reveal';

type Item =
  | { kind: 'text'; authorId: string; text: string }
  | { kind: 'drawing'; authorId: string; drawing: DrawingDoc }
  | { kind: 'blank'; authorId: string }
  | { kind: 'autoText'; authorId: string };

/** Points every real author in a chain earns for each vote that chain receives. */
export const POINTS_PER_VOTE = 100;
/** Points an item's author earns for each star, and how many stars a player may give. */
export const POINTS_PER_STAR = 50;
export const STARS_PER_PLAYER = 3;

const PRESETS = {
  drawAndGuess: { textLimit: 40, suggest: true },
  whispers: { textLimit: 120, suggest: false }
} as const;
type PresetId = keyof typeof PRESETS;

/** Chain index worked on by seat `seat` at `step`: a shift, so nobody repeats a chain. */
export function chainFor(seat: number, step: number, n: number): number {
  return (((seat - step) % n) + n) % n;
}

export class ChainGame implements ModeGame {
  turnToken = 1;
  deadlineMs: number | null = null;
  finished = false;
  round = 1;
  totalRounds: number;

  private ids: string[] = [];
  private chains: Item[][] = [];
  private step = 0;
  private stage: 'step' | 'reveal' | 'vote' = 'step';
  private votes = new Map<string, number>();
  /** voter id -> set of `chain:item` keys the voter starred during the reveal. */
  private stars = new Map<string, Set<string>>();
  private submitted = new Set<string>();
  /** The answer waiting for whoever just sent `sync`. */
  private reply: unknown = null;
  private thumbs: Array<DrawingDoc | null> = [];
  private suggestions = new Map<string, string>();
  private cursor = new RevealCursor(0);
  private readonly preset: PresetId;
  private readonly level: string;
  private readonly steps: number;
  private readonly drawMs: number;
  private readonly writeMs: number;
  private readonly revealMs: number | null;
  private readonly voteMs: number | null;

  constructor(private host: ModeHost, settings: ModeSettings) {
    this.preset = settings.preset === 'whispers' ? 'whispers' : 'drawAndGuess';
    this.steps = Number(settings.steps);
    this.level = typeof settings.difficulty === 'string' ? settings.difficulty : 'phrases';
    this.drawMs = Number(settings.drawSeconds) * 1000;
    this.writeMs = Number(settings.writeSeconds) * 1000;
    const reveal = Number(settings.revealSeconds);
    this.revealMs = reveal > 0 ? reveal * 1000 : null;
    const vote = Number(settings.voteSeconds ?? 30);
    this.voteMs = vote > 0 ? vote * 1000 : null;
    this.totalRounds = this.steps;
  }

  participants(): string[] {
    return this.ids;
  }

  isDrawing(playerId: string): boolean {
    return this.stage === 'step' && this.isDrawStep(this.step) && this.ids.includes(playerId) && !this.submitted.has(playerId);
  }

  start(nowMs: number): void {
    this.ids = this.host.activePlayers().map((p) => p.id);
    const n = this.ids.length;
    this.chains = this.ids.map(() => []);
    this.totalRounds = Math.min(this.steps, n);
    if (PRESETS[this.preset].suggest) {
      for (const id of this.ids) {
        const pool = this.level === 'phrases' ? this.host.prompts() : this.host.words(this.level);
        this.suggestions.set(id, pool[Math.floor(this.host.rng.random() * pool.length)]);
      }
    }
    this.beginStep(0, nowMs);
  }

  action(playerId: string, action: string, payload: unknown, nowMs: number): EngineEvent {
    if (action === 'revealBack' || action === 'revealSkip') {
      this.requireReveal();
      this.requireHost(playerId);
      if (action === 'revealBack') this.cursor.back(nowMs);
      else this.cursor.skip();
      this.afterReveal(nowMs);
      return 'snapshot';
    }
    if (action === 'star') {
      this.toggleStar(playerId, payload);
      return 'snapshot';
    }
    if (action === 'sync') {
      this.reply = this.voteData(payload);
      return 'reply';
    }
    if (action === 'vote') {
      this.castVote(playerId, payload, nowMs);
      return 'snapshot';
    }
    if (this.stage !== 'step') {
      throw new EngineError('invalid_phase', 'The chain is being revealed.');
    }
    const seat = this.ids.indexOf(playerId);
    if (seat < 0) {
      throw new EngineError('not_round_player', 'You joined after this game started. Watch this one.');
    }
    if (this.submitted.has(playerId)) {
      throw new EngineError('duplicate_submission', 'Already submitted for this step.');
    }
    const wantsDrawing = this.isDrawStep(this.step);
    const body = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
    let item: Item;
    if (action === 'submitDrawing' && wantsDrawing) {
      const drawing = body.drawing as DrawingDoc | undefined;
      if (!drawing || !Array.isArray(drawing.strokes)) {
        throw new EngineError('invalid_message', 'Drawing was not understood.');
      }
      validateDrawing(drawing);
      item = { kind: 'drawing', authorId: playerId, drawing };
    } else if (action === 'submitText' && !wantsDrawing) {
      const text = sanitizeText(typeof body.text === 'string' ? body.text : '', this.textLimit());
      if (text === '') {
        throw new EngineError('empty_guess', 'Write something before submitting.');
      }
      item = { kind: 'text', authorId: playerId, text };
    } else {
      throw new EngineError('invalid_phase', wantsDrawing ? 'This step is a drawing.' : 'This step is writing.');
    }
    this.chains[chainFor(seat, this.step, this.ids.length)].push(item);
    this.submitted.add(playerId);
    this.turnToken += 1;
    this.advanceIfDone(nowMs);
    return 'snapshot';
  }

  advance(nowMs: number): EngineEvent {
    if (this.stage === 'vote') {
      this.finishVote();
      return 'phaseChanged';
    }
    if (this.stage !== 'reveal') {
      throw new EngineError('invalid_phase', 'Wait for everyone to finish this step.');
    }
    this.cursor.next(nowMs);
    this.afterReveal(nowMs);
    return 'phaseChanged';
  }

  shift(ms: number): void {
    if (this.deadlineMs !== null) this.deadlineMs += ms;
    this.cursor?.shift(ms);
  }

  tick(nowMs: number): EngineEvent | null {
    if (this.stage === 'vote') {
      if (this.deadlineMs !== null && nowMs >= this.deadlineMs) {
        this.finishVote();
        return 'phaseChanged';
      }
      return null;
    }
    if (this.stage === 'reveal') {
      if (this.cursor.tick(nowMs)) {
        this.afterReveal(nowMs);
        return 'snapshot';
      }
      return null;
    }
    if (this.deadlineMs !== null && nowMs >= this.deadlineMs) {
      this.finishStep(nowMs);
      return 'phaseChanged';
    }
    return null;
  }

  rosterChanged(nowMs: number): EngineEvent | null {
    if (this.stage === 'vote') {
      if (this.allVoted()) this.finishVote();
      return this.finished ? 'phaseChanged' : 'playerListChanged';
    }
    if (this.stage !== 'step') return null;
    const before = this.step;
    this.advanceIfDone(nowMs);
    return this.step !== before || this.stage !== 'step' ? 'phaseChanged' : 'playerListChanged';
  }

  view(viewerId: string | null, role: Role): unknown {
    const n = this.ids.length;
    if (this.stage === 'vote') {
      const seat = viewerId === null ? -1 : this.ids.indexOf(viewerId);
      return {
        stage: 'vote',
        chains: this.chains.map((chain, index) => this.voteCard(chain, index)),
        voted: this.votes.size,
        total: n,
        waiting: this.ids.filter((id) => !this.votes.has(id) && this.host.player(id)?.connected).map((id) => this.name(id)),
        mine: seat >= 0 && role !== 'display' ? this.votes.get(viewerId as string) ?? null : null,
        ownChain: seat >= 0 && role !== 'display' ? seat : null,
        canControl: viewerId !== null && role === 'player' && this.host.isHost(viewerId)
      };
    }
    if (this.stage === 'reveal') {
      const { chain, upto } = this.revealPosition();
      const mine = viewerId !== null && role !== 'display' ? this.stars.get(viewerId) : undefined;
      const items = this.chains[chain].slice(0, upto + 1).map((item, i) => ({
        ...(this.publicItem(item) as object),
        own: item.authorId === viewerId,
        starred: mine?.has(`${chain}:${i}`) ?? false
      }));
      return {
        starsLeft: viewerId !== null && role !== 'display' ? STARS_PER_PLAYER - (mine?.size ?? 0) : 0,
        stage: 'reveal',
        chainIndex: chain,
        chains: n,
        ownerName: this.name(this.ids[chain]),
        items,
        index: this.cursor.index,
        count: this.cursor.count,
        canControl: viewerId !== null && role === 'player' && this.host.isHost(viewerId)
      };
    }
    const kind = this.isDrawStep(this.step) ? 'drawing' : 'text';
    const common = { stage: 'step', step: this.step, steps: this.totalRounds, kind, preset: this.preset };
    const seat = viewerId === null ? -1 : this.ids.indexOf(viewerId);
    if (seat < 0 || role === 'display') {
      return { ...common, submitted: this.submitted.size, total: n, playing: seat >= 0 };
    }
    const previous =
      this.step === 0 ? null : this.publicItem(this.chains[chainFor(seat, this.step, n)][this.step - 1]);
    return {
      ...common,
      submitted: this.submitted.size,
      total: n,
      mine: this.submitted.has(viewerId as string),
      previous,
      textLimit: this.textLimit(),
      suggestion: this.step === 0 ? this.suggestions.get(viewerId as string) ?? null : null
    };
  }

  scores(): ScoreEntry[] {
    return [];
  }

  private isDrawStep(step: number): boolean {
    return step % 2 === 1;
  }

  private textLimit(): number {
    return PRESETS[this.preset].textLimit;
  }

  private name(id: string): string {
    return this.host.player(id)?.name ?? 'Player';
  }

  private publicItem(item: Item | undefined): unknown {
    if (!item) return { kind: 'blank', authorName: '' };
    const authorName = this.name(item.authorId);
    switch (item.kind) {
      case 'text':
        return { kind: 'text', authorName, text: item.text };
      case 'drawing':
        return { kind: 'drawing', authorName, drawing: item.drawing };
      default:
        return { kind: item.kind, authorName };
    }
  }

  private beginStep(step: number, nowMs: number): void {
    this.step = step;
    this.stage = 'step';
    this.submitted.clear();
    this.round = step + 1;
    this.deadlineMs = nowMs + (this.isDrawStep(step) ? this.drawMs : this.writeMs);
    this.turnToken += 1;
    this.advanceIfDone(nowMs);
  }

  /** Everyone who is still connected has submitted. */
  private advanceIfDone(nowMs: number): void {
    if (this.stage !== 'step') return;
    const waiting = this.ids.some((id) => !this.submitted.has(id) && this.host.player(id)?.connected);
    if (!waiting) this.finishStep(nowMs);
  }

  private finishStep(nowMs: number): void {
    const n = this.ids.length;
    this.ids.forEach((id, seat) => {
      if (this.submitted.has(id)) return;
      const kind = this.isDrawStep(this.step) ? 'blank' : 'autoText';
      this.chains[chainFor(seat, this.step, n)].push({ kind, authorId: id });
    });
    if (this.step + 1 < this.totalRounds) {
      this.beginStep(this.step + 1, nowMs);
      return;
    }
    this.stage = 'reveal';
    this.cursor = new RevealCursor(this.chains.reduce((sum, c) => sum + c.length, 0), this.revealMs);
    this.cursor.start(nowMs);
    this.deadlineMs = this.cursor.deadline;
    this.turnToken += 1;
  }

  private revealPosition(): { chain: number; upto: number } {
    let index = Math.min(this.cursor.index, this.cursor.count - 1);
    for (let chain = 0; chain < this.chains.length; chain += 1) {
      const length = this.chains[chain].length;
      if (index < length) return { chain, upto: index };
      index -= length;
    }
    const last = this.chains.length - 1;
    return { chain: last, upto: this.chains[last].length - 1 };
  }

  private afterReveal(nowMs: number): void {
    this.turnToken += 1;
    this.deadlineMs = this.cursor.deadline;
    if (!this.cursor.done) return;
    if (this.voteMs === null) {
      this.payOut();
      this.finished = true;
      this.deadlineMs = null;
      return;
    }
    this.stage = 'vote';
    this.votes.clear();

    this.deadlineMs = nowMs + this.voteMs;
    this.allVotedOrFinish();
  }

  /** Nobody could vote (everyone left): skip straight to the end. */
  private allVotedOrFinish(): void {
    if (this.allVoted()) this.finishVote();
  }

  private castVote(playerId: string, payload: unknown, nowMs: number): void {
    if (this.stage !== 'vote') throw new EngineError('invalid_phase', 'Voting is not open.');
    const seat = this.ids.indexOf(playerId);
    if (seat < 0) throw new EngineError('not_round_player', 'You joined after this game started. Watch this one.');
    const chain = (payload as { chain?: unknown } | null)?.chain;
    if (typeof chain !== 'number' || !Number.isInteger(chain) || chain < 0 || chain >= this.chains.length) {
      throw new EngineError('invalid_message', 'Pick one of the chains.');
    }
    if (chain === seat) throw new EngineError('own_guess', 'You cannot vote for the chain you started.');
    this.votes.set(playerId, chain);
    this.turnToken += 1;
    if (this.allVoted()) this.finishVote();
    void nowMs;
  }

  /** Every connected player has a vote in. */
  private allVoted(): boolean {
    return this.ids.every((id) => this.votes.has(id) || !this.host.player(id)?.connected);
  }

  /** Each vote gives every real author in the chosen chain POINTS_PER_VOTE. */
  private finishVote(): void {
    this.payOut();
    this.finished = true;
    this.deadlineMs = null;
    this.turnToken += 1;
  }

  private payOut(): void {
    for (const key of [...this.stars.values()].flatMap((set) => [...set])) {
      const [chain, index] = key.split(':').map(Number);
      const item = this.chains[chain]?.[index];
      if (item && (item.kind === 'text' || item.kind === 'drawing')) this.host.addScore(item.authorId, POINTS_PER_STAR);
    }
    for (const chain of this.votes.values()) {
      const authors = new Set(
        this.chains[chain].filter((item) => item.kind === 'text' || item.kind === 'drawing').map((item) => item.authorId)
      );
      for (const id of authors) this.host.addScore(id, POINTS_PER_VOTE);
    }
  }

  /** Star or unstar an item already shown in the reveal, never your own. */
  private toggleStar(playerId: string, payload: unknown): void {
    if (this.stage !== 'reveal') throw new EngineError('invalid_phase', 'Stars are given during the reveal.');
    if (this.ids.indexOf(playerId) < 0) {
      throw new EngineError('not_round_player', 'You joined after this game started. Watch this one.');
    }
    const body = (payload && typeof payload === 'object' ? payload : {}) as { index?: unknown };
    const { chain, upto } = this.revealPosition();
    const index = body.index;
    if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index > upto) {
      throw new EngineError('invalid_message', 'Pick an item that is on screen.');
    }
    const item = this.chains[chain][index];
    if (item.authorId === playerId) throw new EngineError('own_guess', 'You cannot star your own item.');
    if (item.kind !== 'text' && item.kind !== 'drawing') {
      throw new EngineError('invalid_message', 'Nothing to star there.');
    }
    const key = `${chain}:${index}`;
    const mine = this.stars.get(playerId) ?? new Set<string>();
    if (mine.has(key)) {
      mine.delete(key);
    } else {
      if (mine.size >= STARS_PER_PLAYER) throw new EngineError('no_stars_left', 'You have used all your stars.');
      mine.add(key);
    }
    this.stars.set(playerId, mine);
    this.turnToken += 1;
  }

  takeStream(): unknown {
    const reply = this.reply;
    this.reply = null;
    return reply;
  }

  /**
   * Drawings for the voting screen, fetched once by whoever needs them rather than carried in every
   * snapshot: one story in full, or a thumbnail of each story's first drawing.
   */
  private voteData(payload: unknown): unknown {
    if (this.stage !== 'vote') return null;
    const story = (payload as { story?: unknown } | null)?.story;
    if (typeof story === 'number') {
      const chain = this.chains[story];
      if (!chain) throw new EngineError('invalid_message', 'Pick one of the stories.');
      return { kind: 'voteStory', index: story, items: chain.map((item) => this.publicItem(item)) };
    }
    if (this.thumbs.length === 0) {
      this.thumbs = this.chains.map((chain) => {
        const first = chain.find((item): item is Extract<Item, { kind: 'drawing' }> => item.kind === 'drawing');
        return first ? thumbnail(first.drawing) : null;
      });
    }
    return { kind: 'voteThumbs', thumbs: this.thumbs };
  }

  /** Opening and closing words. */
  private voteCard(chain: Item[], index: number): unknown {
    const texts = chain.filter((item): item is Extract<Item, { kind: 'text' }> => item.kind === 'text');
    return {
      index,
      ownerName: this.name(this.ids[index]),
      first: texts[0]?.text ?? null,
      last: texts.length > 1 ? texts[texts.length - 1].text : null
    };
  }

  private requireReveal(): void {
    if (this.stage !== 'reveal') throw new EngineError('invalid_phase', 'Nothing to reveal yet.');
  }

  private requireHost(playerId: string): void {
    if (!this.host.isHost(playerId)) throw new EngineError('unauthorized', 'Only the host can do that.');
  }
}

/** Points kept per thumbnail. Every vote resends all of them to everyone, so this bounds the memory. */
const THUMBNAIL_POINTS = 240;

/** A rough copy of a drawing: recognisable at card size, a few kilobytes at most. */
export function thumbnail(drawing: DrawingDoc): DrawingDoc {
  const total = drawing.strokes.reduce((sum, stroke) => sum + stroke.points.length, 0);
  const every = Math.max(1, Math.ceil(total / THUMBNAIL_POINTS));
  let left = THUMBNAIL_POINTS;
  const strokes: DrawingDoc['strokes'] = [];
  for (const stroke of drawing.strokes) {
    const points = stroke.fill ? stroke.points : stroke.points.filter((_, i, all) => i % every === 0 || i === all.length - 1);
    if (points.length > left) break;
    left -= points.length;
    strokes.push({ ...stroke, points });
  }
  return { ...drawing, strokes };
}

export const chainMode: ModeDefinition = {
  id: 'chain',
  create: (host, settings) => new ChainGame(host, settings)
};
