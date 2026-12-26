import { E1RM_MAX_REPS } from './defaults';
import type { ExerciseSession, WorkoutSet } from './types';
import { countsForRecords } from './sessions';
import { heavier } from './units';

/**
 * Estimated one-rep max (Epley): weight x (1 + reps / 30). A single is its own
 * max. Above E1RM_MAX_REPS the estimate is too loose to be worth showing.
 */
export function estimateOneRepMax(weightKg: number | null, reps: number | null): number | null {
  if (weightKg === null || reps === null) return null;
  if (weightKg <= 0 || reps < 1 || reps > E1RM_MAX_REPS) return null;
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}

/** Reps you'd expect at a weight, from an estimated max. The inverse of Epley. */
export function expectedReps(oneRepMaxKg: number, weightKg: number): number {
  if (weightKg <= 0) return 0;
  if (!heavier(oneRepMaxKg, weightKg)) return 1;
  return Math.max(1, Math.floor(30 * (oneRepMaxKg / weightKg - 1) + 1e-6));
}

export function setOneRepMax(set: WorkoutSet): number | null {
  return estimateOneRepMax(set.weightKg, set.reps);
}

/** Best estimate in a session, with the set it came from. */
export function bestOneRepMax(
  sets: readonly WorkoutSet[],
): { value: number; set: WorkoutSet } | null {
  let best: { value: number; set: WorkoutSet } | null = null;
  for (const s of sets) {
    if (!countsForRecords(s)) continue;
    const value = setOneRepMax(s);
    if (value !== null && (best === null || value > best.value)) best = { value, set: s };
  }
  return best;
}

/** Heaviest set, more reps breaking a tie. */
export function topSet(sets: readonly WorkoutSet[]): WorkoutSet | null {
  let best: WorkoutSet | null = null;
  for (const s of sets) {
    if (!countsForRecords(s) || s.weightKg === null || s.reps === null || s.reps < 1) continue;
    if (
      best === null ||
      heavier(s.weightKg, best.weightKg as number) ||
      (!heavier(best.weightKg as number, s.weightKg) && s.reps > (best.reps as number))
    ) {
      best = s;
    }
  }
  return best;
}

export interface StrengthPoint {
  day: string;
  startedAt: number;
  workoutId: string;
  value: number;
}

/** Best estimated max per session, oldest first. */
export function oneRepMaxSeries(sessions: readonly ExerciseSession[]): StrengthPoint[] {
  return sessions
    .flatMap((s) => {
      const best = bestOneRepMax(s.sets);
      return best
        ? [{ day: s.day, startedAt: s.startedAt, workoutId: s.workoutId, value: best.value }]
        : [];
    })
    .sort((a, b) => a.startedAt - b.startedAt);
}
