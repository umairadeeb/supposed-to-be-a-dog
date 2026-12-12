import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./party.css', import.meta.url), 'utf8');

function token(name: string): string {
  const match = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!match) throw new Error(`token --${name} missing`);
  return match[1];
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('party palette contrast (WCAG AA, 4.5:1 for text)', () => {
  const pairs: Array<[string, string, string]> = [
    ['text-primary', 'party-panel', 'body text on panels'],
    ['text-primary', 'party-bg', 'body text on the page'],
    ['text-secondary', 'party-panel', 'secondary text on panels'],
    ['text-secondary', 'party-bg', 'secondary text on the page'],
    ['text-tertiary', 'party-panel', 'tertiary text on panels'],
    ['party-ink', 'party-yellow', 'primary button label'],
    ['party-yellow', 'party-panel', 'room code on panels'],
    ['status-success', 'party-panel', 'success text'],
    ['status-danger', 'party-panel', 'error text']
  ];
  it.each(pairs)('%s on %s (%s)', (fg, bg) => {
    expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
  });
});
