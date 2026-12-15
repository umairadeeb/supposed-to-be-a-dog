import { describe, expect, it } from 'vitest';
import { DROP_TIMES, pathAt } from './Bird';

describe('bird flight path', () => {
  it('interpolates between the keyframe points', () => {
    expect(pathAt(0)).toEqual([-14, 55]);
    expect(pathAt(1)).toEqual([114, 8]);
    expect(pathAt(0.22)).toEqual([50, 19]);
  });

  it('only drops poop while the bird is over the stage', () => {
    for (const time of DROP_TIMES) {
      const [x] = pathAt(time);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(100);
    }
  });
});
