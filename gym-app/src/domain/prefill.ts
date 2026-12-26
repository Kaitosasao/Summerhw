import type { ExerciseSession, Metric, SetValues, WorkoutEntry, WorkoutSet } from './types';
import { sameWeight } from './units';

/**
 * The greyed-out numbers shown in a set you haven't done yet. Ticking the set
 * logs them, so they follow what you're actually doing:
 *  1. the weight you just used, if you strayed from the plan,
 *  2. the plan,
 *  3. the same set last time,
 *  4. the set before it.
 */
export function ghostValues(
  entry: WorkoutEntry,
  index: number,
  previous: ExerciseSession | null,
): SetValues {
  const set = entry.sets[index];
  if (!set) return { weightKg: null, reps: null, seconds: null, meters: null };
  // Sets above this one, nearest first.
  const before = entry.sets
    .slice(0, index)
    .filter((s) => s.kind === set.kind)
    .reverse();
  const sameSide = before.filter((s) => s.side === set.side);
  const lastTime =
    (previous?.sets ?? []).filter((s) => s.kind === set.kind && s.side === set.side)[
      sameSide.length
    ] ?? null;
  // The other side only fills in when this side has nothing.
  const nearest = [...sameSide, ...before.filter((s) => s.side !== set.side)];

  const pick = (key: keyof SetValues): number | null => {
    if (key === 'weightKg') {
      const done = sameSide.find((s) => s.completedAt !== null && s.weightKg !== null);
      const plan = done?.planned?.weightKg ?? null;
      if (done && (plan === null || !sameWeight(plan, done.weightKg as number))) return done.weightKg;
    }
    return (
      set.planned?.[key] ??
      lastTime?.[key] ??
      nearest.find((s) => s[key] !== null)?.[key] ??
      null
    );
  };
  return {
    weightKg: pick('weightKg'),
    reps: pick('reps'),
    seconds: pick('seconds'),
    meters: pick('meters'),
  };
}

export type ValueKey = keyof SetValues;

/** Which numbers a set of this kind can hold, in the order they're entered. */
export function fieldsFor(metric: Metric): ValueKey[] {
  switch (metric) {
    case 'weightReps':
    case 'reps':
      return ['weightKg', 'reps'];
    case 'time':
      return ['weightKg', 'seconds'];
    case 'cardio':
      return ['meters', 'seconds'];
  }
}

/** Typed values, with the greyed-out ones filling the gaps. */
export function resolveValues(set: WorkoutSet, ghost: SetValues): SetValues {
  return {
    weightKg: set.weightKg ?? ghost.weightKg,
    reps: set.reps ?? ghost.reps,
    seconds: set.seconds ?? ghost.seconds,
    meters: set.meters ?? ghost.meters,
  };
}

/** The first number still needed before the set can be ticked, or null if it's ready. */
export function missingField(metric: Metric, v: SetValues): ValueKey | null {
  switch (metric) {
    case 'weightReps':
      if (v.weightKg === null) return 'weightKg';
      return v.reps === null || v.reps < 1 ? 'reps' : null;
    case 'reps':
      return v.reps === null || v.reps < 1 ? 'reps' : null;
    case 'time':
      return v.seconds === null || v.seconds < 1 ? 'seconds' : null;
    case 'cardio':
      return (v.seconds ?? 0) < 1 && (v.meters ?? 0) <= 0 ? 'seconds' : null;
  }
}
