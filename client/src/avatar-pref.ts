const KEY = 'supposed-dog-avatar';

/** The face this phone picked last time; sent on join, the server keeps it if it is free. */
export function preferredAvatar(): string | undefined {
  try {
    return localStorage.getItem(KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export function rememberAvatar(avatar: string): void {
  try {
    localStorage.setItem(KEY, avatar);
  } catch {
    // Without storage the server just hands out a free face.
  }
}
