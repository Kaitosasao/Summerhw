import { attachHeart, summariseHeart, type HeartSample } from '@/domain/heart';
import type { DayKey, HealthDay, Id, Measurement, WorkoutHeart } from '@/domain/types';
import { db, withDatabase } from './db';

export type DayValues = Partial<Pick<HealthDay, 'restingHr' | 'hrvMs' | 'sleepMin'>>;

/**
 * Save what Google sent. A day the user typed in keeps those numbers; Google
 * only fills in what's missing there.
 */
export async function saveGoogleDays(days: ReadonlyMap<DayKey, DayValues>): Promise<void> {
  await withDatabase(() =>
    db.transaction('rw', db.healthDays, async () => {
      for (const [day, values] of days) {
        const old = await db.healthDays.get(day);
        const next: HealthDay = old ?? { day, restingHr: null, hrvMs: null, sleepMin: null, source: 'google', updatedAt: 0 };
        const mine = next.source === 'manual';
        const pick = (key: keyof DayValues) => (mine && next[key] !== null ? next[key] : (values[key] ?? next[key]));
        await db.healthDays.put({ ...next, restingHr: pick('restingHr'), hrvMs: pick('hrvMs'), sleepMin: pick('sleepMin'), updatedAt: Date.now() });
      }
    }),
  );
}

export async function saveManualDay(day: DayKey, values: Required<DayValues>): Promise<void> {
  await withDatabase(async () => {
    if (values.restingHr === null && values.hrvMs === null && values.sleepMin === null) await db.healthDays.delete(day);
    else await db.healthDays.put({ day, ...values, source: 'manual', updatedAt: Date.now() });
  });
}

/** Weigh-ins from Google, except on days where the user logged one here. */
export async function saveGoogleWeights(weights: ReadonlyMap<DayKey, number>): Promise<void> {
  await withDatabase(() =>
    db.transaction('rw', db.measurements, async () => {
      const own = new Set((await db.measurements.where('kind').equals('weight').toArray()).filter((m) => m.source === 'manual').map((m) => m.day));
      await db.measurements.bulkPut(
        [...weights]
          .filter(([day]) => !own.has(day))
          .map(([day, value]): Measurement => ({ id: `google:weight:${day}`, kind: 'weight', customName: null, day, value, note: '', source: 'google', updatedAt: Date.now() })),
      );
    }),
  );
}

/** Heart rate for one workout: the line, and the peak around each set. */
export async function saveWorkoutHeart(workoutId: Id, samples: readonly HeartSample[]): Promise<boolean> {
  return await withDatabase(() =>
    db.transaction('rw', db.workouts, db.workoutHearts, async () => {
      const workout = await db.workouts.get(workoutId);
      if (!workout || workout.status !== 'done') return false;
      const heart = summariseHeart(workout, samples, Date.now());
      if (!heart) return false;
      await db.workoutHearts.put(heart);
      // Imported workouts don't know when each set was done.
      if (workout.source === 'app') await db.workouts.put(attachHeart(workout, samples));
      return true;
    }),
  );
}

export async function loadWorkoutHearts(): Promise<Map<Id, WorkoutHeart>> {
  const all = await withDatabase(() => db.workoutHearts.toArray());
  return new Map(all.map((h) => [h.workoutId, h]));
}

/** Remove everything that came from Google. What the user typed in stays. */
export async function deleteGoogleData(): Promise<void> {
  await withDatabase(() =>
    db.transaction('rw', db.healthDays, db.measurements, db.workoutHearts, db.workouts, async () => {
      await db.healthDays.filter((d) => d.source === 'google').delete();
      await db.measurements.filter((m) => m.source === 'google').delete();
      const ids = (await db.workoutHearts.toArray()).map((h) => h.workoutId);
      await db.workoutHearts.clear();
      for (const w of await db.workouts.bulkGet(ids)) {
        if (w) await db.workouts.put({ ...w, entries: w.entries.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, heart: null })) })) });
      }
    }),
  );
}
