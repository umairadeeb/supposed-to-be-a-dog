import { beforeAll, describe, expect, it } from 'vitest';
import type { DrawingDoc } from '../../../shared/protocol';
import { Room } from '../engine';
import { chainFor } from '../modes/chain';
import { registerBuiltinModes } from '../modes/index';
import { drawing, emptyDrawing, expectEngineError } from './helpers';

beforeAll(registerBuiltinModes);

function chainRoom(count: number, settings: Record<string, unknown> = {}): Room {
  const room = new Room('ABCD', 'display', 'tok', 0);
  for (let i = 1; i <= count; i += 1) room.upsertPlayer(`p${i}`, `P${i}`, 1);
  room.setMode('chain', 2);
  room.updateModeSettings('chain', { revealSeconds: 0, ...settings }, 3);
  room.handleStartOrAdvance(10);
  return room;
}

const ids = (n: number): string[] => Array.from({ length: n }, (_, i) => `p${i + 1}`);

function view(room: Room, id: string): any {
  return room.modeView(id, 'player');
}

/** Everyone submits what the current step asks for. */
function submitStep(room: Room, n: number, now: number, skip: string[] = []): void {
  const kind = view(room, 'p1').kind;
  for (const id of ids(n)) {
    if (skip.includes(id)) continue;
    if (kind === 'drawing') room.modeAction(id, 'submitDrawing', { drawing: drawing() }, now);
    else room.modeAction(id, 'submitText', { text: `word from ${id}` }, now);
  }
}

describe('chain rotation', () => {
  it('covers every chain once per step and never repeats a chain for a player (n 3..20)', () => {
    for (let n = 3; n <= 20; n += 1) {
      for (let k = 2; k <= n; k += 1) {
        const seen = ids(n).map(() => new Set<number>());
        for (let step = 0; step < k; step += 1) {
          const used = new Set<number>();
          for (let seat = 0; seat < n; seat += 1) {
            const chain = chainFor(seat, step, n);
            expect(seen[seat].has(chain)).toBe(false);
            seen[seat].add(chain);
            used.add(chain);
            if (step === 0) expect(chain).toBe(seat);
            else expect(chain).not.toBe(seat);
          }
          expect(used.size).toBe(n);
        }
      }
    }
  });
});

describe('chain game', () => {
  it('plays a 3-player game through the reveal to final scores', () => {
    const room = chainRoom(3);
    expect(room.phase).toBe('inGame');
    expect(view(room, 'p1')).toMatchObject({ stage: 'step', step: 0, steps: 3, kind: 'text' });
    submitStep(room, 3, 20);
    // Step 1: draw, and each player sees the previous player's word, not their own.
    const v = view(room, 'p2');
    expect(v).toMatchObject({ kind: 'drawing', step: 1 });
    expect(v.previous).toMatchObject({ kind: 'text', text: 'word from p1' });
    submitStep(room, 3, 30);
    expect(view(room, 'p1')).toMatchObject({ kind: 'text', step: 2 });
    expect(view(room, 'p1').previous.kind).toBe('drawing');
    submitStep(room, 3, 40);
    expect(view(room, 'p1').stage).toBe('reveal');
    // The reveal is stepped by the host only.
    expectEngineError(() => room.modeAction('p2', 'revealSkip', {}, 50), 'unauthorized');
    for (let i = 0; i < 9; i += 1) room.handleStartOrAdvance(50 + i);
    expect(view(room, 'p1').stage).toBe('vote');
    expect(room.phase).toBe('inGame');
    // Everyone votes (nobody for their own chain), which ends the game.
    room.modeAction('p1', 'vote', { chain: 1 }, 70);
    room.modeAction('p2', 'vote', { chain: 0 }, 70);
    room.modeAction('p3', 'vote', { chain: 0 }, 70);
    expect(room.phase).toBe('finalScores');
  });

  describe('favourite vote', () => {
    function toVote(count = 3, settings: Record<string, unknown> = {}): Room {
      const room = chainRoom(count, settings);
      for (let step = 0; step < count; step += 1) submitStep(room, count, 20 + step);
      room.modeAction('p1', 'revealSkip', {}, 50);
      return room;
    }
    const score = (room: Room, id: string): number => room.players.get(id)?.score ?? 0;

    it('lists each chain by its first and last word, hiding drawings', () => {
      const room = toVote();
      const v = view(room, 'p2');
      expect(v).toMatchObject({ stage: 'vote', total: 3, voted: 0, mine: null, ownChain: 1, canControl: false });
      expect(v.chains[0]).toMatchObject({ index: 0, ownerName: 'P1', first: 'word from p1' });
      expect(v.chains[0].last).toMatch(/^word from/);
      // Only a rough thumbnail of one drawing per story travels with the list.
      expect(v.open ?? null).toBeNull();
      expect(room.modeView(null, 'display')).toMatchObject({ stage: 'vote', mine: null, ownChain: null });
    });

    it('rejects own chain, bad chains and votes outside the vote', () => {
      const room = toVote();
      expectEngineError(() => room.modeAction('p1', 'vote', { chain: 0 }, 60), 'own_guess');
      expectEngineError(() => room.modeAction('p1', 'vote', { chain: 3 }, 60), 'invalid_message');
      expectEngineError(() => room.modeAction('p1', 'vote', { chain: 'x' }, 60), 'invalid_message');
      expectEngineError(() => room.modeAction('p1', 'vote', { chain: 1.5 }, 60), 'invalid_message');
      const early = chainRoom(3);
      expectEngineError(() => early.modeAction('p1', 'vote', { chain: 1 }, 20), 'invalid_phase');
    });

    it('lets a voter change their vote until the vote closes, and a spectator cannot vote', () => {
      const room = toVote();
      room.upsertPlayer('late', 'Late', 55);
      expectEngineError(() => room.modeAction('late', 'vote', { chain: 0 }, 60), 'spectator');
      room.modeAction('p1', 'vote', { chain: 1 }, 60);
      room.modeAction('p1', 'vote', { chain: 2 }, 61);
      expect(view(room, 'p1')).toMatchObject({ voted: 1, mine: 2 });
    });

    it('pays every real author of a voted chain once per vote, and skips placeholders', () => {
      const room = toVote();
      room.modeAction('p2', 'vote', { chain: 0 }, 60);
      room.modeAction('p3', 'vote', { chain: 0 }, 60);
      room.modeAction('p1', 'vote', { chain: 2 }, 60);
      // Every chain has one item from each of the 3 players, so each vote pays all three.
      expect(room.phase).toBe('finalScores');
      expect(['p1', 'p2', 'p3'].map((id) => score(room, id))).toEqual([300, 300, 300]);
    });

    it('closes at the deadline and the host can end it early', () => {
      const room = toVote();
      room.modeAction('p2', 'vote', { chain: 0 }, 60);
      room.advanceIfExpired(50 + 30_000 + 1);
      expect(room.phase).toBe('finalScores');
      expect(score(room, 'p1')).toBe(100);
      const early = toVote();
      early.handleStartOrAdvance(60);
      expect(early.phase).toBe('finalScores');
    });

    it('stars: reveal items give 50 to their author, never your own, max 3, toggled', () => {
      const room = chainRoom(5);
      for (let step = 0; step < 5; step += 1) submitStep(room, 5, 20 + step);
      // Chain 0 items are written by p1, p2, p3, p4, p5 in order; only shown items can be starred.
      expectEngineError(() => room.modeAction('p1', 'star', { index: 0 }, 50), 'own_guess');
      expectEngineError(() => room.modeAction('p1', 'star', { index: 1 }, 50), 'invalid_message');
      room.modeAction('p5', 'star', { index: 0 }, 50);
      expect(view(room, 'p5')).toMatchObject({ starsLeft: 2 });
      expect(view(room, 'p5').items[0]).toMatchObject({ starred: true, own: false });
      expect(view(room, 'p1').items[0]).toMatchObject({ starred: false, own: true });
      room.modeAction('p5', 'star', { index: 0 }, 51);
      expect(view(room, 'p5').starsLeft).toBe(3);
      room.modeAction('p5', 'star', { index: 0 }, 52);
      for (let i = 0; i < 3; i += 1) room.handleStartOrAdvance(53 + i);
      room.modeAction('p5', 'star', { index: 1 }, 60);
      room.modeAction('p5', 'star', { index: 2 }, 60);
      expect(view(room, 'p5').starsLeft).toBe(0);
      expectEngineError(() => room.modeAction('p5', 'star', { index: 3 }, 61), 'no_stars_left');
      room.modeAction('p1', 'revealSkip', {}, 62);
      expectEngineError(() => room.modeAction('p5', 'star', { index: 0 }, 63), 'invalid_phase');
      // p1, p2 and p3 each got one star from p5 (50); nobody voted yet, so only stars pay.
      room.handleStartOrAdvance(64);
      expect(room.phase).toBe('finalScores');
      expect([1, 2, 3, 4, 5].map((n) => room.players.get(`p${n}`)?.score)).toEqual([50, 50, 50, 0, 0]);
    });

    it('ends when the only player who has not voted disconnects', () => {
      const room = toVote();
      room.modeAction('p1', 'vote', { chain: 1 }, 60);
      room.modeAction('p2', 'vote', { chain: 0 }, 60);
      room.markDisconnected('p3', 61);
      room.advanceIfReady(62);
      expect(room.phase).toBe('finalScores');
    });

    it('skips the vote when voteSeconds is 0', () => {
      const room = toVote(3, { voteSeconds: 0 });
      expect(room.phase).toBe('finalScores');
      expect(score(room, 'p1')).toBe(0);
    });
  });

  it('shows the start word first, then reveals one item at a time', () => {
    const room = chainRoom(3);
    submitStep(room, 3, 20);
    submitStep(room, 3, 30);
    submitStep(room, 3, 40);
    const first = view(room, 'p1');
    expect(first).toMatchObject({ stage: 'reveal', chainIndex: 0, index: 0, count: 9, canControl: true });
    expect(first.items).toHaveLength(1);
    room.handleStartOrAdvance(50);
    expect(view(room, 'p1').items).toHaveLength(2);
    room.modeAction('p1', 'revealBack', {}, 51);
    expect(view(room, 'p1').items).toHaveLength(1);
    expect(view(room, 'p2').canControl).toBe(false);
  });

  it('fills placeholders for a player who never submits and moves on at the deadline', () => {
    const room = chainRoom(3);
    submitStep(room, 3, 20, ['p3']);
    expect(view(room, 'p1').step).toBe(0);
    room.advanceIfExpired(10 + 40_000 + 1);
    expect(view(room, 'p1').step).toBe(1);
    // p3 wrote nothing; p1 at step 1 works on chain 2 (p3's) and sees the placeholder.
    expect(view(room, 'p1').previous).toMatchObject({ kind: 'autoText' });
  });

  it('rejects the wrong kind of submission, duplicates, blanks and invalid drawings', () => {
    const room = chainRoom(3);
    expectEngineError(() => room.modeAction('p1', 'submitDrawing', { drawing: drawing() }, 20), 'invalid_phase');
    expectEngineError(() => room.modeAction('p1', 'submitText', { text: '   ' }, 20), 'empty_guess');
    room.modeAction('p1', 'submitText', { text: 'dog' }, 20);
    expectEngineError(() => room.modeAction('p1', 'submitText', { text: 'cat' }, 21), 'duplicate_submission');
    submitStep(room, 3, 22, ['p1']);
    expect(view(room, 'p1').kind).toBe('drawing');
    expectEngineError(() => room.modeAction('p1', 'submitDrawing', { drawing: emptyDrawing() as DrawingDoc }, 30), 'blank_drawing');
  });

  it('cuts text to the preset limit and strips control characters', () => {
    const room = chainRoom(3);
    room.modeAction('p1', 'submitText', { text: `a\u0000b${'x'.repeat(100)}` }, 20);
    submitStep(room, 3, 21, ['p1']);
    // p2 sees p1's word at step 1.
    expect(view(room, 'p2').previous.text).toHaveLength(40);
    expect(view(room, 'p2').previous.text.startsWith('a b')).toBe(true);
  });

  it('whispers allows longer text than draw and guess', () => {
    const room = chainRoom(3, { preset: 'whispers' });
    expect(view(room, 'p1')).toMatchObject({ preset: 'whispers', textLimit: 120, suggestion: null });
    expect(view(chainRoom(3), 'p1')).toMatchObject({ textLimit: 40 });
    expect(typeof view(chainRoom(3), 'p1').suggestion).toBe('string');
  });

  it('caps steps at the number of players and supports 20 players', () => {
    const room = chainRoom(20, { steps: 8 });
    expect(view(room, 'p1').steps).toBe(8);
    expect(chainRoom(3, { steps: 8 }).modeView('p1', 'player')).toMatchObject({ steps: 3 });
  });

  it('a disconnected player does not stall the step', () => {
    const room = chainRoom(3);
    room.markDisconnected('p3', 15);
    submitStep(room, 3, 20, ['p3']);
    expect(view(room, 'p1').step).toBe(1);
  });

  it('a late joiner can watch but not play, and never sees private drawings on the display view', () => {
    const room = chainRoom(3);
    room.upsertPlayer('late', 'Late', 20);
    expectEngineError(() => room.modeAction('late', 'submitText', { text: 'hi' }, 21), 'spectator');
    submitStep(room, 3, 22);
    const display = room.modeView(null, 'display') as any;
    expect(display).not.toHaveProperty('previous');
    expect(display).toMatchObject({ stage: 'step', step: 1 });
  });
});
