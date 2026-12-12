import { PACK_MAX_ENTRIES } from '../../shared/packs';

export const SAVED_PACK_KEY = 'supposed-dog-custom-pack';

/** The host's last custom pack, kept only in this browser. Empty when none or unreadable. */
export function readSavedPack(storage?: Pick<Storage, 'getItem'>): string[] {
  try {
    const parsed: unknown = JSON.parse((storage ?? localStorage).getItem(SAVED_PACK_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, PACK_MAX_ENTRIES) : [];
  } catch {
    return [];
  }
}

export function writeSavedPack(entries: string[], storage?: Pick<Storage, 'setItem'>): void {
  try {
    (storage ?? localStorage).setItem(SAVED_PACK_KEY, JSON.stringify(entries));
  } catch {
    // Saving is a convenience; the pack still works for this game.
  }
}
