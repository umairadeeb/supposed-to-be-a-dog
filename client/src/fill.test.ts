import { describe, expect, it } from 'vitest';
import { floodFill, hexToRgb } from './fill';

const W = 9;
const H = 7;

/** White picture with a black box outline from (2,1) to (6,5). */
function boxed(gap = false): Uint8ClampedArray {
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 1; y <= 5; y += 1) {
    for (let x = 2; x <= 6; x += 1) {
      const edge = x === 2 || x === 6 || y === 1 || y === 5;
      if (edge && !(gap && x === 6 && y === 3)) data.set([0, 0, 0, 255], (y * W + x) * 4);
    }
  }
  return data;
}

const red = (data: Uint8ClampedArray, x: number, y: number): boolean =>
  data[(y * W + x) * 4] === 255 && data[(y * W + x) * 4 + 1] === 0;

describe('floodFill', () => {
  it('stays inside a closed shape', () => {
    const data = boxed();
    floodFill(data, W, H, 4, 3, [255, 0, 0]);
    expect(red(data, 4, 3)).toBe(true);
    expect(red(data, 0, 0)).toBe(false);
    expect(red(data, 8, 6)).toBe(false);
  });

  it('floods out through a gap', () => {
    const data = boxed(true);
    floodFill(data, W, H, 4, 3, [255, 0, 0]);
    expect(red(data, 0, 0)).toBe(true);
  });

  it('fills the whole blank canvas including corners', () => {
    const data = new Uint8ClampedArray(W * H * 4).fill(255);
    floodFill(data, W, H, W - 1, H - 1, [255, 0, 0]);
    expect(red(data, 0, 0)).toBe(true);
    expect(red(data, W - 1, 0)).toBe(true);
  });

  it('reads hex colors', () => {
    expect(hexToRgb('#1982c4')).toEqual([25, 130, 196]);
  });
});
