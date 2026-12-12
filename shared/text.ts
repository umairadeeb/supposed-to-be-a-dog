/**
 * Cleans free text from a player: strips control characters, collapses whitespace, trims and
 * cuts to `maxLength` characters. Returns '' when nothing usable is left.
 */
export function sanitizeText(text: string, maxLength: number): string {
  const cleaned = text
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...cleaned].slice(0, maxLength).join('');
}
