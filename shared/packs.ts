import { sanitizeText } from './text';

// Custom prompt packs: one validation path for host-sent and server-file packs.
export const PACK_MIN_ENTRIES = 10;
export const PACK_MAX_ENTRIES = 500;
export const PACK_ENTRY_MAX_CHARS = 60;
export const PACK_MAX_BYTES = 32 * 1024;

export interface CleanedPack {
  entries: string[];
  /** Blank, duplicate or non-text items that were left out. */
  dropped: number;
}

/** Trims, cuts to the entry limit, removes blanks and case-insensitive duplicates. */
export function cleanPack(raw: unknown): CleanedPack {
  const items = Array.isArray(raw) ? raw : [];
  const seen = new Set<string>();
  const entries: string[] = [];
  let dropped = 0;
  for (const item of items) {
    const text = typeof item === 'string' ? sanitizeText(item, PACK_ENTRY_MAX_CHARS) : '';
    const key = text.toLocaleLowerCase();
    if (text === '' || seen.has(key)) {
      dropped += 1;
      continue;
    }
    seen.add(key);
    entries.push(text);
  }
  return { entries, dropped };
}

/** Reads a pasted or imported file: a JSON array of strings, or one entry per line. */
export function parsePackText(text: string): unknown[] {
  const trimmed = text.trim();
  if (trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Not JSON after all: fall through and treat it as lines.
    }
  }
  return text.split(/\r?\n/);
}
