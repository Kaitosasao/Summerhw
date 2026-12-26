import { addDays } from './dates';
import { isDone } from './sessions';
import {
  MUSCLES,
  type DayKey,
  type Id,
  type LibraryExercise,
  type Muscle,
  type Workout,
  type WorkoutSet,
} from './types';

/**
 * Weekly sets per muscle. A finished set counts 1 for the muscles it trains
 * directly and 0.5 for the ones that help. Warm-ups never count, and neither
 * do sets rated easier than the user's threshold. Unrated sets do count.
 */

export interface MuscleSets {
  /** Weighted total: what gets compared with the goal. */
  total: number;
  /** The part from exercises that train the muscle directly. */
  direct: number;
}

export type VolumeByMuscle = Record<Muscle, MuscleSets>;

export function setCredit(set: WorkoutSet, minRpe: number): number {
  if (!isDone(set) || set.kind === 'warmup') return 0;
  if (set.rpe !== null && set.rpe < minRpe) return 0;
  // One side on its own is half a set; left and right together make one.
  return set.side === null ? 1 : 0.5;
}

export function emptyVolume(): VolumeByMuscle {
  return Object.fromEntries(MUSCLES.map((m) => [m, { total: 0, direct: 0 }])) as VolumeByMuscle;
}

export function volumeByMuscle(
  workouts: readonly Workout[],
  exercises: ReadonlyMap<Id, LibraryExercise>,
  minRpe: number,
): VolumeByMuscle {
  const result = emptyVolume();
  for (const w of workouts) {
    for (const entry of w.entries) {
      const exercise = exercises.get(entry.exerciseId);
      if (!exercise) continue;
      const credit = entry.sets.reduce((sum, s) => sum + setCredit(s, minRpe), 0);
      if (credit === 0) continue;
      for (const [muscle, weight] of Object.entries(exercise.muscles) as [Muscle, number][]) {
        result[muscle].total += credit * weight;
        if (weight >= 1) result[muscle].direct += credit;
      }
    }
  }
  return result;
}

/** Workouts whose day falls in [from, to], both included. */
export function workoutsBetween(
  workouts: readonly Workout[],
  from: DayKey,
  to: DayKey,
): Workout[] {
  return workouts.filter((w) => w.day >= from && w.day <= to);
}

export interface WeekVolume {
  /** First day of the week. */
  week: DayKey;
  volume: VolumeByMuscle;
}

/** One entry per week from `firstWeek` to `lastWeek`, including empty weeks. */
export function weeklyVolumes(
  workouts: readonly Workout[],
  exercises: ReadonlyMap<Id, LibraryExercise>,
  minRpe: number,
  firstWeek: DayKey,
  lastWeek: DayKey,
): WeekVolume[] {
  const weeks: WeekVolume[] = [];
  for (let week = firstWeek; week <= lastWeek; week = addDays(week, 7)) {
    weeks.push({
      week,
      volume: volumeByMuscle(workoutsBetween(workouts, week, addDays(week, 6)), exercises, minRpe),
    });
  }
  return weeks;
}

export type VolumeStatus = 'none' | 'under' | 'in' | 'over';

/** Where a number of sets sits against a goal range. 'none' = no goal set. */
export function volumeStatus(
  sets: number,
  target: { min: number; max: number } | null,
): VolumeStatus {
  if (target === null) return 'none';
  // Half sets add up to things like 9.5; within a quarter set counts as there.
  if (sets < target.min - 0.25) return 'under';
  if (sets > target.max + 0.25) return 'over';
  return 'in';
}

export const VOLUME_STATUS_TEXT: Record<VolumeStatus, string> = {
  none: 'No target',
  under: 'Under target',
  in: 'On target',
  over: 'Over target',
};
