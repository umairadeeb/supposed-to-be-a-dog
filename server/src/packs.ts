import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { PACK_MAX_BYTES, PACK_MIN_ENTRIES, cleanPack, parsePackText } from '../../shared/packs';
import { log } from './log';

export interface ServerPack {
  id: string;
  name: string;
  entries: string[];
}

const MAX_FILES = 50;
let packs: ServerPack[] = [];

export function setServerPacks(next: ServerPack[]): void {
  packs = next;
}

export function listServerPacks(): readonly ServerPack[] {
  return packs;
}

export function getServerPack(id: string): ServerPack | undefined {
  return packs.find((pack) => pack.id === id);
}

/**
 * Reads `.txt` and `.json` pack files that sit directly in `dir`. Anything odd (symlink,
 * directory, oversized, too few entries, unreadable) is skipped and logged by file name only.
 */
export function loadServerPacks(dir: string | undefined): ServerPack[] {
  if (!dir) return [];
  let root: string;
  let names: string[];
  try {
    root = realpathSync(dir);
    names = readdirSync(root).sort();
  } catch {
    log.warn('prompt pack directory unreadable');
    return [];
  }
  const loaded: ServerPack[] = [];
  for (const file of names) {
    if (loaded.length >= MAX_FILES) break;
    const ext = path.extname(file).toLowerCase();
    if (ext !== '.txt' && ext !== '.json') continue;
    const full = path.join(root, file);
    try {
      const info = lstatSync(full);
      if (!info.isFile() || info.isSymbolicLink() || info.size > PACK_MAX_BYTES) {
        log.warn('prompt pack skipped', { file, reason: 'not a small regular file' });
        continue;
      }
      const { entries } = cleanPack(parsePackText(readFileSync(full, 'utf8')));
      if (entries.length < PACK_MIN_ENTRIES) {
        log.warn('prompt pack skipped', { file, reason: 'too few entries' });
        continue;
      }
      const base = path.basename(file, ext);
      loaded.push({ id: `server:${base}`, name: base, entries: entries.slice(0, 500) });
    } catch {
      log.warn('prompt pack skipped', { file, reason: 'unreadable' });
    }
  }
  return loaded;
}
