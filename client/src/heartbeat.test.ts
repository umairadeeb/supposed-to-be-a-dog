import { describe, expect, it } from 'vitest';
import { beatIntervalMs, needsToAct } from './heartbeat';
import type { RoomSnapshot } from './protocol';

const snapshot = (over: Partial<Record<keyof RoomSnapshot, unknown>>) =>
  ({ phase: 'drawing', players: [{ id: 'a' }, { id: 'w', spectator: true }], drawingSubmittedIds: [], guessSubmittedIds: [], ...over }) as unknown as RoomSnapshot;

describe('heartbeat', () => {
  it('speeds up as the deadline nears', () => {
    expect(beatIntervalMs(20_000)).toBe(1200);
    expect(beatIntervalMs(10_000)).toBe(780);
    expect(beatIntervalMs(0)).toBe(360);
  });

  it('beats only for screens that are still waiting on', () => {
    expect(needsToAct(snapshot({}), false, 'a')).toBe(true);
    expect(needsToAct(snapshot({ drawingSubmittedIds: ['a'] }), false, 'a')).toBe(false);
    expect(needsToAct(snapshot({}), false, 'w')).toBe(false);
    expect(needsToAct(snapshot({ paused: true }), true, '')).toBe(false);
    expect(needsToAct(snapshot({ phase: 'voting' }), true, '')).toBe(false);
    expect(needsToAct(snapshot({ phase: 'guessing', currentArtistId: 'a' }), false, 'a')).toBe(false);
  });

  it('follows Draw Chain steps and Live Draw guessers', () => {
    const chain = (mine: boolean) => snapshot({ phase: 'inGame', modeView: { stage: 'step', mine } });
    expect(needsToAct(chain(false), false, 'a')).toBe(true);
    expect(needsToAct(chain(true), false, 'a')).toBe(false);
    const live = (word?: string) => snapshot({ phase: 'inGame', modeView: { stage: 'draw', isArtist: false, word } });
    expect(needsToAct(live(), false, 'a')).toBe(true);
    expect(needsToAct(live('dog'), false, 'a')).toBe(false);
  });
});
