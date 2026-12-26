import type {
  ExerciseSession,
  Id,
  SetValues,
  Side,
  Workout,
  WorkoutEntry,
  WorkoutSet,
} from './types';
import { sameWeight } from './units';

export const isDone = (s: WorkoutSet): boolean => s.completedAt !== null;

/** Sets that decide what to lift next: finished working sets within any rehab limit. */
export const countsForProgress = (s: WorkoutSet): boolean =>
  isDone(s) && s.kind === 'working' && s.limitWarnings.length === 0;

/** Sets that can set a personal record. */
export const countsForRecords = (s: WorkoutSet): boolean =>
  isDone(s) && s.kind !== 'warmup' && s.limitWarnings.length === 0;

export function doneSets(entry: WorkoutEntry): WorkoutSet[] {
  return entry.sets.filter(isDone);
}

export function countDoneSets(workout: Workout): number {
  return workout.entries.reduce((n, e) => n + e.sets.filter(isDone).length, 0);
}

export function countOpenSets(workout: Workout): number {
  return workout.entries.reduce((n, e) => n + e.sets.filter((s) => !isDone(s)).length, 0);
}

/**
 * Every time an exercise was done, newest first. Several entries of the same
 * exercise in one workout are treated as one session.
 */
export function sessionsFor(
  exerciseId: Id,
  workouts: readonly Workout[],
  options: { excludeWorkoutId?: Id; before?: number } = {},
): ExerciseSession[] {
  const sessions: ExerciseSession[] = [];
  for (const w of workouts) {
    if (w.status !== 'done' || w.id === options.excludeWorkoutId) continue;
    if (options.before !== undefined && w.startedAt >= options.before) continue;
    const entries = w.entries.filter((e) => e.exerciseId === exerciseId);
    const sets = entries.flatMap(doneSets);
    if (sets.length === 0) continue;
    sessions.push({
      workoutId: w.id,
      day: w.day,
      startedAt: w.startedAt,
      sets,
      note: entries
        .map((e) => e.note)
        .filter(Boolean)
        .join('\n'),
    });
  }
  return sessions.sort((a, b) => b.startedAt - a.startedAt);
}

/**
 * The same sessions seen from one side: its own sets, plus sets where both
 * sides worked together. Sessions with nothing for that side drop out.
 */
export function sessionsForSide(
  sessions: readonly ExerciseSession[],
  side: Side | null,
): ExerciseSession[] {
  if (side === null) return [...sessions];
  return sessions
    .map((s) => ({ ...s, sets: s.sets.filter((x) => x.side === null || x.side === side) }))
    .filter((s) => s.sets.length > 0);
}

/** Weight times reps, summed over finished sets that aren't warm-ups. */
export function volumeLoad(sets: readonly WorkoutSet[]): number {
  let total = 0;
  for (const s of sets) {
    if (!isDone(s) || s.kind === 'warmup') continue;
    if (s.weightKg !== null && s.weightKg > 0 && s.reps !== null) total += s.weightKg * s.reps;
  }
  return total;
}

export function workoutVolumeLoad(workout: Workout): number {
  return workout.entries.reduce((sum, e) => sum + volumeLoad(e.sets), 0);
}

/**
 * How many full sets were done. When left and right are logged separately, a
 * pair is one set, so the side with fewer sets decides.
 */
export function fullSets(sets: readonly WorkoutSet[]): number {
  const both = sets.filter((s) => s.side === null).length;
  const left = sets.filter((s) => s.side === 'left').length;
  const right = sets.filter((s) => s.side === 'right').length;
  const sided = left > 0 && right > 0 ? Math.min(left, right) : Math.max(left, right);
  return both + sided;
}

/** The weight used most often; the heavier one if there's a tie. */
export function mainWeight(sets: readonly WorkoutSet[]): number | null {
  const groups: { weight: number; count: number }[] = [];
  for (const s of sets) {
    const { weightKg } = s;
    if (weightKg === null) continue;
    const g = groups.find((x) => sameWeight(x.weight, weightKg));
    if (g) g.count += 1;
    else groups.push({ weight: weightKg, count: 1 });
  }
  groups.sort((a, b) => b.count - a.count || b.weight - a.weight);
  return groups[0]?.weight ?? null;
}

export function emptyValues(): SetValues {
  return { weightKg: null, reps: null, seconds: null, meters: null };
}

/** Moment of the last thing that happened in a workout. */
export function lastActivity(workout: Workout): number {
  let last = workout.startedAt;
  for (const e of workout.entries) {
    for (const s of e.sets) {
      if (s.completedAt !== null && s.completedAt > last) last = s.completedAt;
    }
  }
  return last;
}

export function workoutMinutes(workout: Workout, now: number = Date.now()): number {
  return Math.max(0, ((workout.endedAt ?? now) - workout.startedAt) / 60_000);
}
