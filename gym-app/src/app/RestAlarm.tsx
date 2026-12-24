import { useEffect } from 'react';
import { useSettings } from '@/data/stores';
import type { Workout } from '@/domain/types';
import { allowSound, beep } from './sound';
import { useWakeLock } from './wakeLock';

/** A rest that ended this long ago ended while the phone was asleep. Too late to beep. */
const TOO_LATE_MS = 4000;

/**
 * Runs during a workout, whatever screen is open: beeps when a rest is over
 * and keeps the screen on if the user wants that.
 */
export function RestAlarm({ workout }: { workout: Workout }) {
  const { timerSound, keepAwake } = useSettings();
  const endsAt = workout.rest?.endsAt ?? null;
  useWakeLock(keepAwake);

  useEffect(() => {
    // Sound has to be unlocked by a tap, and again after a phone call or a lock.
    const unlock = () => allowSound();
    window.addEventListener('click', unlock);
    return () => window.removeEventListener('click', unlock);
  }, []);

  useEffect(() => {
    if (endsAt === null || !timerSound) return;
    const wait = endsAt - Date.now();
    if (wait <= 0) return;
    const timer = window.setTimeout(() => {
      if (Date.now() - endsAt < TOO_LATE_MS) beep();
    }, wait);
    return () => window.clearTimeout(timer);
  }, [endsAt, timerSound]);

  return null;
}
