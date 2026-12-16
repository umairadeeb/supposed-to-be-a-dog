import { describe, expect, it } from 'vitest';
import { FrameGuard } from './quality';

const run = (guard: FrameGuard, fps: number, seconds: number): number => {
  let drops = 0;
  for (let i = 0; i < fps * seconds; i += 1) if (guard.frame(1 / fps)) drops += 1;
  return drops;
};

describe('frame guard', () => {
  it('drops one level after two slow windows, and again if it stays slow', () => {
    const guard = new FrameGuard();
    expect(run(guard, 20, 3.9)).toBe(0);
    expect(run(guard, 20, 1)).toBe(1);
    expect(run(guard, 20, 5)).toBe(1);
  });

  it('leaves a fast device alone and forgives one slow window', () => {
    const guard = new FrameGuard();
    expect(run(guard, 60, 20)).toBe(0);
    expect(run(guard, 20, 2)).toBe(0);
    expect(run(guard, 60, 20)).toBe(0);
  });

  it('does not count time spent hidden', () => {
    const guard = new FrameGuard();
    run(guard, 60, 1);
    guard.reset();
    expect(guard.frame(600)).toBe(false);
    expect(run(guard, 60, 20)).toBe(0);
  });

  it('notices a device that needs seconds for one frame', () => {
    const guard = new FrameGuard();
    expect([3, 3, 3].map((seconds) => guard.frame(seconds))).toEqual([false, false, true]);
  });
});
