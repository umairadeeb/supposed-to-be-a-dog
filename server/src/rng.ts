// Single source of randomness so tests can swap it for a seeded one.
export const rng = { random: (): number => Math.random() };

/** Fisher-Yates; returns a new array. */
export function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
