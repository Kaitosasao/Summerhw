import { dayKey } from '@/domain/dates';
import { newId } from '@/domain/ids';
import type {
  Id,
  RoutineItem,
  SuggestionLogEntry,
  Timestamp,
  Workout,
  WorkoutHeart,
} from '@/domain/types';
import {
  addEntries,
  buildEntry,
  finishWorkout as closeWorkout,
  itemsFromWorkout,
  replaceEntry,
  startWorkout as buildWorkout,
  type TrainingContext,
} from '@/domain/workoutOps';
import { db, withDatabase } from './db';
import { snapshot } from './live';
import {
  activeWorkoutStore,
  exercisesStore,
  goalsStore,
  plansStore,
  routinesStore,
  settingsStore,
} from './stores';

/**
 * Reading and writing workouts. Every change goes through one transaction that
 * reads the saved workout, changes it and saves it, so quick taps after each
 * other never overwrite one another.
 */

/** What the training rules need to know, with the history of these exercises. */
export async function loadContext(exerciseIds: readonly Id[]): Promise<TrainingContext> {
  const ids = [...new Set(exerciseIds)];
  const history =
    ids.length === 0
      ? []
      : await withDatabase(() => db.workouts.where('exerciseIds').anyOf(ids).distinct().toArray());
  return {
    exercises: snapshot(exercisesStore),
    goals: snapshot(goalsStore),
    plans: snapshot(plansStore),
    settings: snapshot(settingsStore),
    history: history.filter((w) => w.status === 'done'),
    today: dayKey(),
  };
}

const withExerciseIds = (workout: Workout): Workout => ({
  ...workout,
  exerciseIds: [...new Set(workout.entries.map((e) => e.exerciseId))],
});

export interface StartOptions {
  /** Start from this routine. */
  routineId?: Id | null;
  /** Or from a loose list of exercises, for example a past workout. */
  items?: RoutineItem[];
  /** Falls back to the routine's name, then to the time of day. */
  name?: string;
}

/** "Morning workout" and so on, for workouts without a routine. */
export function timeOfDayName(at: Timestamp = Date.now()): string {
  const hour = new Date(at).getHours();
  if (hour >= 5 && hour < 12) return 'Morning workout';
  if (hour >= 12 && hour < 17) return 'Afternoon workout';
  if (hour >= 17 && hour < 22) return 'Evening workout';
  return 'Night workout';
}

/**
 * Start a workout. There's never more than one in progress: if there already
 * is one, that one is returned instead.
 */
export async function startWorkout(options: StartOptions = {}): Promise<Workout> {
  const now = Date.now();
  const routine = options.routineId
    ? (snapshot(routinesStore).find((r) => r.id === options.routineId) ?? null)
    : null;
  const items = options.items ?? routine?.items ?? [];
  const context = await loadContext(items.map((i) => i.exerciseId));
  const name = options.name ?? routine?.name ?? timeOfDayName(now);
  const workout = buildWorkout(
    {
      name,
      // A loose list takes the shape of a routine without belonging to one.
      routine: routine
        ? { ...routine, items }
        : { id: '', name, note: '', items, weekdays: [], order: 0, programId: null, createdAt: 0, updatedAt: 0 },
      now,
    },
    context,
  );
  const fresh: Workout = { ...workout, routineId: routine?.id ?? null };

  const started = await withDatabase(() =>
    db.transaction('rw', db.workouts, async () => {
      const running = await db.workouts.where('status').equals('active').first();
      if (running) return running;
      await db.workouts.put(fresh);
      return fresh;
    }),
  );
  activeWorkoutStore.set(started);
  return started;
}

/** Items that repeat a past workout. */
export function itemsToRepeat(workout: Workout): RoutineItem[] {
  return itemsFromWorkout(workout).map((item) => ({ ...item, id: newId() }));
}

/** Change a workout with one of the functions in domain/workoutOps.ts. */
export async function updateWorkout(
  id: Id,
  change: (workout: Workout) => Workout,
): Promise<Workout | null> {
  const saved = await withDatabase(() =>
    db.transaction('rw', db.workouts, async () => {
      const before = await db.workouts.get(id);
      if (!before) return null;
      const after = change(before);
      if (after === before) return before;
      const next = withExerciseIds({ ...after, id, updatedAt: Date.now() });
      await db.workouts.put(next);
      return next;
    }),
  );
  if (saved?.status === 'active') activeWorkoutStore.set(saved);
  return saved;
}

/** Add exercises to a workout, with sets and numbers filled in. */
export async function addExercises(workoutId: Id, exerciseIds: readonly Id[]): Promise<Workout | null> {
  const context = await loadContext(exerciseIds);
  const entries = exerciseIds.flatMap((id) => {
    const exercise = context.exercises.get(id);
    return exercise ? [buildEntry(exercise, null, context)] : [];
  });
  return await updateWorkout(workoutId, (w) => addEntries(w, entries));
}

/** Swap an exercise. Sets already done stay with the old one. */
export async function replaceExercise(workoutId: Id, entryId: Id, exerciseId: Id): Promise<Workout | null> {
  const context = await loadContext([exerciseId]);
  const exercise = context.exercises.get(exerciseId);
  if (!exercise) return null;
  return await updateWorkout(workoutId, (w) => replaceEntry(w, entryId, buildEntry(exercise, null, context)));
}

/** Close the workout, and remember what was done with each suggestion. */
export async function finishWorkout(id: Id, endedAt: Timestamp = Date.now()): Promise<Workout | null> {
  const finished = await withDatabase(() =>
    db.transaction('rw', db.workouts, db.suggestionLog, async () => {
      const before = await db.workouts.get(id);
      if (!before) return null;
      const after = closeWorkout(before, endedAt);
      const log = after.entries.flatMap((entry) =>
        entry.suggestions
          .filter((s) => s.status !== 'open')
          .map(
            (s): SuggestionLogEntry => ({
              ...s,
              id: `${after.id}:${entry.id}:${s.side ?? 'both'}`,
              at: endedAt,
              workoutId: after.id,
              exerciseId: entry.exerciseId,
            }),
          ),
      );
      await db.workouts.put(after);
      await db.suggestionLog.bulkPut(log);
      return after;
    }),
  );
  if (activeWorkoutStore.get()?.id === id) activeWorkoutStore.set(null);
  return finished;
}

/** Save an edited past workout, or add one that was never logged. */
export async function saveWorkout(workout: Workout): Promise<Workout> {
  const next = withExerciseIds({ ...workout, updatedAt: Date.now() });
  await withDatabase(() => db.workouts.put(next));
  if (next.status === 'active') activeWorkoutStore.set(next);
  return next;
}

/**
 * Delete a workout with everything attached to it. Returns a function that
 * puts it all back, for an Undo button.
 */
export async function deleteWorkout(id: Id): Promise<(() => Promise<void>) | null> {
  const removed = await withDatabase(() =>
    db.transaction('rw', db.workouts, db.workoutHearts, db.suggestionLog, async () => {
      const workout = await db.workouts.get(id);
      if (!workout) return null;
      const heart: WorkoutHeart | undefined = await db.workoutHearts.get(id);
      const log = await db.suggestionLog.filter((s) => s.workoutId === id).toArray();
      await db.workouts.delete(id);
      await db.workoutHearts.delete(id);
      await db.suggestionLog.bulkDelete(log.map((s) => s.id));
      return { workout, heart, log };
    }),
  );
  if (!removed) return null;
  if (activeWorkoutStore.get()?.id === id) activeWorkoutStore.set(null);

  return async () => {
    await withDatabase(() =>
      db.transaction('rw', db.workouts, db.workoutHearts, db.suggestionLog, async () => {
        const running = await db.workouts.where('status').equals('active').first();
        // Never bring back a second workout in progress: it returns as finished instead.
        const workout =
          removed.workout.status === 'active' && running
            ? closeWorkout(removed.workout, removed.workout.updatedAt)
            : removed.workout;
        await db.workouts.put(workout);
        if (removed.heart) await db.workoutHearts.put(removed.heart);
        await db.suggestionLog.bulkPut(removed.log);
      }),
    );
  };
}
