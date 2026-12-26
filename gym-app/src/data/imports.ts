import { newId } from '@/domain/ids';
import { guessMetric, importKey, toWorkouts, type ImportedLog } from '@/domain/importLogs';
import type { CustomExercise, Exercise, Id } from '@/domain/types';
import { db, withDatabase } from './db';

/** How many of these workouts are already on the phone from an earlier import. */
export async function countKnown(log: ImportedLog): Promise<number> {
  const keys = log.workouts.map((w) => importKey(log.source, w));
  return await withDatabase(() => db.workouts.where('importKey').anyOf(keys).count());
}

/**
 * Add the workouts of a Strong or Hevy file. `chosen` says which exercise each
 * name means; names without one become the user's own exercises. Workouts that
 * were imported before are skipped.
 */
export async function importLog(
  log: ImportedLog,
  chosen: ReadonlyMap<string, Id>,
  exercises: ReadonlyMap<Id, Exercise>,
): Promise<{ added: number; skipped: number; created: number }> {
  const fresh = new Map<string, CustomExercise>();
  for (const w of log.workouts) {
    for (const e of w.entries) {
      if (chosen.has(e.name) || fresh.has(e.name)) continue;
      const sets = log.workouts.flatMap((x) => x.entries.filter((y) => y.name === e.name).flatMap((y) => y.sets));
      fresh.set(e.name, {
        id: newId(),
        name: e.name,
        equipment: 'other',
        metric: guessMetric(e.name, sets),
        compound: false,
        unilateral: false,
        muscles: {},
        bar: null,
        aliases: [],
        cue: '',
        createdAt: Date.now(),
      });
    }
  }
  const idFor = (name: string): Id => chosen.get(name) ?? (fresh.get(name) as CustomExercise).id;
  const made = new Map([...fresh.values()].map((e) => [e.id, e]));
  const workouts = toWorkouts(log, idFor, (id) => exercises.get(id)?.metric ?? made.get(id)?.metric ?? 'weightReps');

  return await withDatabase(() =>
    db.transaction('rw', db.workouts, db.exercises, async () => {
      const known = new Set(
        (await db.workouts.where('importKey').anyOf(workouts.map((w) => w.importKey as string)).toArray()).map((w) => w.importKey),
      );
      const add = workouts.filter((w) => !known.has(w.importKey));
      const used = new Set(add.flatMap((w) => w.exerciseIds));
      const create = [...made.values()].filter((e) => used.has(e.id));
      await db.exercises.bulkPut(create);
      await db.workouts.bulkPut(add);
      return { added: add.length, skipped: workouts.length - add.length, created: create.length };
    }),
  );
}
