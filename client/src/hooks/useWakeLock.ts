import { useEffect } from 'react';

/** Keeps the screen on while the game is visible. Needs HTTPS; a refusal (low battery) is ignored. */
export function useWakeLock(): void {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let pending = false;
    let stopped = false;
    const acquire = async (): Promise<void> => {
      if (pending || (lock && !lock.released) || document.visibilityState !== 'visible') return;
      pending = true;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (stopped) await lock.release();
      } catch {
        // Retried on the next tap or when the page is shown again.
      } finally {
        pending = false;
      }
    };
    const retry = (): void => void acquire();
    retry();
    // The browser drops the lock when the page is hidden; some also want a tap first.
    document.addEventListener('visibilitychange', retry);
    document.addEventListener('pointerdown', retry);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', retry);
      document.removeEventListener('pointerdown', retry);
      void lock?.release();
    };
  }, []);
}
