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
    expect(room.phase).toBe('finalScores');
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
