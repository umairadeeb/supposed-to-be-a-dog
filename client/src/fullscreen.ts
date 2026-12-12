// Full screen for phone drawing. Browsers only allow it from a tap, so it is armed when a
// pad appears and starts on the player's first touch. iPhone Safari has no full screen for
// web pages; installing the game to the home screen is the only way there (manifest asks for it).
const OPT_OUT_KEY = 'supposed-dog-no-fullscreen';

export const LANDSCAPE_PHONE_QUERY = '(orientation: landscape) and (max-height: 520px)';

export function fullscreenSupported(): boolean {
  return typeof document !== 'undefined' && document.fullscreenEnabled === true;
}

export function isFullscreen(): boolean {
  return document.fullscreenElement !== null;
}

function optedOut(): boolean {
  try {
    return sessionStorage.getItem(OPT_OUT_KEY) === '1';
  } catch {
    return false;
  }
}

function setOptedOut(value: boolean): void {
  try {
    if (value) sessionStorage.setItem(OPT_OUT_KEY, '1');
    else sessionStorage.removeItem(OPT_OUT_KEY);
  } catch {
    // Private mode: the choice just will not stick.
  }
}

export async function enterFullscreen(): Promise<void> {
  if (!fullscreenSupported() || isFullscreen()) return;
  setOptedOut(false);
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    // Android Chrome honours this only while full screen.
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape');
  } catch {
    // Refused (no tap, or the browser says no): the game stays playable without it.
  }
}

export async function exitFullscreen(): Promise<void> {
  setOptedOut(true);
  try {
    screen.orientation.unlock?.();
    if (isFullscreen()) await document.exitFullscreen();
  } catch {
    // Already out.
  }
}

/** Start full screen on the next tap when a phone is held sideways. Returns a disarm function. */
export function armFullscreenOnTap(): () => void {
  if (!fullscreenSupported()) return () => undefined;
  const onTap = (): void => {
    if (!window.matchMedia(LANDSCAPE_PHONE_QUERY).matches || isFullscreen() || optedOut()) return;
    void enterFullscreen();
  };
  document.addEventListener('pointerup', onTap, { capture: true });
  return () => document.removeEventListener('pointerup', onTap, { capture: true });
}
