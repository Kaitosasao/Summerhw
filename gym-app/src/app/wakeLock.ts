import { useEffect } from 'react';

/** Keep the screen on while `active`. The phone drops this when the app is hidden, so ask again. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const ask = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped) void next.release();
        else lock = next;
      } catch {
        // Low power mode or no permission. The screen then dims as usual.
      }
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    // The first request can be refused before the first tap.
    window.addEventListener('click', ask);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', ask);
      window.removeEventListener('click', ask);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
}
