// Pre-rename browser data used the `draw-party-` prefix. Move it so players keep their
// seat and name across the rename. Remove this file once old keys are no longer in the wild.
const OLD_PREFIX = 'draw-party-';
const NEW_PREFIX = 'supposed-dog-';

type KeyStore = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>;

export function migrateLegacyStorage(stores: KeyStore[], win: { name: string } = window): void {
  for (const store of stores) {
    try {
      const oldKeys: string[] = [];
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (key?.startsWith(OLD_PREFIX)) {
          oldKeys.push(key);
        }
      }
      for (const oldKey of oldKeys) {
        const newKey = NEW_PREFIX + oldKey.slice(OLD_PREFIX.length);
        const value = store.getItem(oldKey);
        if (value !== null && store.getItem(newKey) === null) {
          store.setItem(newKey, value);
        }
        store.removeItem(oldKey);
      }
    } catch {
      // A browser that blocks storage has nothing to migrate.
    }
  }
  if (win.name.startsWith(`${OLD_PREFIX}tab:`)) {
    win.name = NEW_PREFIX + win.name.slice(OLD_PREFIX.length);
  }
}

export function migrateLegacyBrowserData(): void {
  try {
    migrateLegacyStorage([localStorage, sessionStorage]);
  } catch {
    // Storage access itself can throw in locked-down browsers.
  }
}
