import { describe, expect, it } from 'vitest';
import { SAVED_PACK_KEY, readSavedPack, writeSavedPack } from './saved-pack';

function fakeStorage(): Pick<Storage, 'getItem' | 'setItem'> {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('saved pack', () => {
  it('round-trips and survives cleared or broken storage', () => {
    const storage = fakeStorage();
    expect(readSavedPack(storage)).toEqual([]);
    writeSavedPack(['a', 'b'], storage);
    expect(readSavedPack(storage)).toEqual(['a', 'b']);
    storage.setItem(SAVED_PACK_KEY, '{oops');
    expect(readSavedPack(storage)).toEqual([]);
    storage.setItem(SAVED_PACK_KEY, JSON.stringify(['ok', 5, null]));
    expect(readSavedPack(storage)).toEqual(['ok']);
  });

  it('never throws when storage is unavailable', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      }
    };
    expect(readSavedPack(broken)).toEqual([]);
    expect(() => writeSavedPack(['a'], broken)).not.toThrow();
  });
});
