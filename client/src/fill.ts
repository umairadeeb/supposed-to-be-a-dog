// Anti-aliased line edges differ a little from the seed color (and between browsers).
const TOLERANCE = 64;

/**
 * Scanline flood fill over RGBA pixels, in place. Spreads over pixels close to the seed color,
 * then paints one pixel further so no pale halo is left along the lines.
 */
export function floodFill(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  [r, g, b]: [number, number, number]
): void {
  const seed = (y * width + x) * 4;
  const [sr, sg, sb] = [data[seed], data[seed + 1], data[seed + 2]];
  const seen = new Uint8Array(width * height);
  const matches = (p: number): boolean =>
    !seen[p] &&
    Math.abs(data[p * 4] - sr) <= TOLERANCE &&
    Math.abs(data[p * 4 + 1] - sg) <= TOLERANCE &&
    Math.abs(data[p * 4 + 2] - sb) <= TOLERANCE;
  const filled: number[] = [];
  const stack = [y * width + x];
  while (stack.length > 0) {
    let p = stack.pop() as number;
    if (!matches(p)) continue;
    const rowStart = p - (p % width);
    while (p > rowStart && matches(p - 1)) p -= 1;
    let above = false;
    let below = false;
    for (; p < rowStart + width && matches(p); p += 1) {
      seen[p] = 1;
      filled.push(p);
      const up = p >= width && matches(p - width);
      if (up && !above) stack.push(p - width);
      above = up;
      const down = p + width < seen.length && matches(p + width);
      if (down && !below) stack.push(p + width);
      below = down;
    }
  }
  const paint = (p: number): void => {
    data[p * 4] = r;
    data[p * 4 + 1] = g;
    data[p * 4 + 2] = b;
    data[p * 4 + 3] = 255;
  };
  for (const p of filled) {
    paint(p);
    if (p % width > 0) paint(p - 1);
    if (p % width < width - 1) paint(p + 1);
    if (p >= width) paint(p - width);
    if (p + width < seen.length) paint(p + width);
  }
}

export function hexToRgb(color: string): [number, number, number] {
  const value = Number.parseInt(color.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
