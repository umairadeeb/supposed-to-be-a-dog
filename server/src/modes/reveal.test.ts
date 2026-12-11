import { describe, expect, it } from 'vitest';
import { RevealCursor } from './reveal';

describe('RevealCursor', () => {
  it('steps, goes back and stops at the ends', () => {
    const c = new RevealCursor(2);
    c.start(0);
    c.back(0);
    expect(c.index).toBe(0);
    c.next(0);
    c.next(0);
    expect(c.done).toBe(true);
    c.next(0);
    expect(c.index).toBe(2);
  });

  it('skip finishes at once', () => {
    const c = new RevealCursor(5, 1000);
    c.start(0);
    c.skip();
    expect(c.done).toBe(true);
    expect(c.deadline).toBeNull();
  });

  it('auto-advances only after the step time', () => {
    const c = new RevealCursor(3, 1000);
    c.start(0);
    expect(c.tick(999)).toBe(false);
    expect(c.tick(1000)).toBe(true);
    expect(c.index).toBe(1);
    expect(c.deadline).toBe(2000);
  });

  it('handles an empty reveal', () => {
    const c = new RevealCursor(0, 1000);
    c.start(0);
    expect(c.done).toBe(true);
    expect(c.tick(5000)).toBe(false);
  });
});
