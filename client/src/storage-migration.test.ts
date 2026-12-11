import { describe, expect, it } from 'vitest';
import { migrateLegacyStorage } from './storage-migration';

function fakeStore(initial: Record<string, string>) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k)
  };
}

const OLD_KEYS = [
  'client-id',
  'session-token',
  'name',
  'host-token-ABCD',
  'active-host-room',
  'active-player-room',
  'pending-rename',
  'turn-draft',
  'audio',
  'sound',
  'podium'
];

describe('migrateLegacyStorage', () => {
  it.each(OLD_KEYS)('moves draw-party-%s to supposed-dog-%s', (suffix) => {
    const store = fakeStore({ [`draw-party-${suffix}`]: 'v' });
    migrateLegacyStorage([store], { name: '' });
    expect(store.map.get(`supposed-dog-${suffix}`)).toBe('v');
    expect(store.map.has(`draw-party-${suffix}`)).toBe(false);
  });

  it('keeps the new value when both keys exist and deletes the old key', () => {
    const store = fakeStore({ 'draw-party-name': 'old', 'supposed-dog-name': 'new' });
    migrateLegacyStorage([store], { name: '' });
    expect(store.map.get('supposed-dog-name')).toBe('new');
    expect(store.map.has('draw-party-name')).toBe(false);
  });

  it('leaves unrelated keys alone', () => {
    const store = fakeStore({ other: 'x' });
    migrateLegacyStorage([store], { name: '' });
    expect(store.map.get('other')).toBe('x');
  });

  it('renames the tab recovery window name', () => {
    const win = { name: 'draw-party-tab:abc' };
    migrateLegacyStorage([], win);
    expect(win.name).toBe('supposed-dog-tab:abc');
  });
});
