import { defaultPrefs } from '@/domain/exercises';
import type { CustomExercise, ExercisePrefs, Id } from '@/domain/types';
import { db, withDatabase } from './db';

/** Change how an exercise is set up: rest, increment, note, muscles, archive... */
export async function updateExercisePrefs(
  exerciseId: Id,
  change: Partial<Omit<ExercisePrefs, 'exerciseId' | 'updatedAt'>>,
): Promise<void> {
  await withDatabase(() =>
    db.transaction('rw', db.exercisePrefs, async () => {
      const before = (await db.exercisePrefs.get(exerciseId)) ?? defaultPrefs(exerciseId);
      await db.exercisePrefs.put({ ...before, ...change, exerciseId, updatedAt: Date.now() });
    }),
  );
}

/** Add or change an exercise the user made. */
export async function saveCustomExercise(exercise: CustomExercise): Promise<void> {
  await withDatabase(() => db.exercises.put(exercise));
}

/**
 * Delete an exercise the user made. If it was ever logged or is in a routine
 * it's only hidden, because old workouts still need its name.
 */
export async function removeCustomExercise(id: Id): Promise<'deleted' | 'hidden'> {
  return await withDatabase(() =>
    db.transaction('rw', db.exercises, db.exercisePrefs, db.workouts, db.routines, db.rehabPlans, async () => {
      const logged = await db.workouts.where('exerciseIds').equals(id).count();
      const planned = (await db.routines.toArray()).some((r) => r.items.some((i) => i.exerciseId === id));
      const prescribed = (await db.rehabPlans.toArray()).some((p) =>
        p.phases.some(
          (phase) =>
            phase.limits.some((l) => l.exerciseId === id) ||
            phase.prescriptions.some((x) => x.exerciseId === id),
        ),
      );
      if (logged > 0 || planned || prescribed) {
        const before = (await db.exercisePrefs.get(id)) ?? defaultPrefs(id);
        await db.exercisePrefs.put({ ...before, archived: true, updatedAt: Date.now() });
        return 'hidden';
      }
      await db.exercises.delete(id);
      await db.exercisePrefs.delete(id);
      return 'deleted';
    }),
  );
}
