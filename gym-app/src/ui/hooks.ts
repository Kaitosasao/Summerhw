import { useEffect, useState, useSyncExternalStore } from 'react';
import { dayKey } from '@/domain/dates';
import type { DayKey } from '@/domain/types';

/** Current time, refreshed every `intervalMs` and when the app comes back into view. */
export function useNow(intervalMs: number, active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, intervalMs);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [intervalMs, active]);
  return now;
}

/** Today's date. Changes at midnight, also if the app was asleep. */
export function useToday(): DayKey {
  return useSyncExternalStore(
    (notify) => {
      const timer = window.setInterval(notify, 30_000);
      document.addEventListener('visibilitychange', notify);
      return () => {
        window.clearInterval(timer);
        document.removeEventListener('visibilitychange', notify);
      };
    },
    () => dayKey(),
  );
}

/** True while the condition has held for `ms`, to avoid flashing a loading state. */
export function useDelayed(condition: boolean, ms = 300): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!condition) return;
    const timer = window.setTimeout(() => setLate(true), ms);
    return () => {
      window.clearTimeout(timer);
      setLate(false);
    };
  }, [condition, ms]);
  return condition && late;
}

/** An address for bytes from the database, cleaned up when no longer shown. */
export function useBlobUrl(bytes: ArrayBuffer | null | undefined, mime: string): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!bytes) return;
    const next = URL.createObjectURL(new Blob([bytes], { type: mime }));
    // The address has to be made and cleaned up in step with the bytes on screen.
    // oxlint-disable-next-line react/set-state-in-effect
    setUrl(next);
    return () => {
      URL.revokeObjectURL(next);
      setUrl(null);
    };
  }, [bytes, mime]);
  return url;
}
