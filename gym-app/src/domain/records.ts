import type { DayKey, ExerciseSession, Id, Metric, WorkoutSet } from './types';
import { countsForRecords } from './sessions';
import { setOneRepMax } from './strength';
import { heavier, sameWeight } from './units';

export type RecordKind = 'weight' | 'oneRepMax' | 'reps' | 'time' | 'distance';

export const RECORD_NAMES: Record<RecordKind, string> = {
  weight: 'Heaviest weight',
  oneRepMax: 'Best estimated max',
  reps: 'Most reps at this weight',
  time: 'Longest time',
  distance: 'Longest distance',
};

/** Earlier sets this one can fairly be compared with (same leg or arm). */
function comparable(set: WorkoutSet, earlier: readonly WorkoutSet[]): WorkoutSet[] {
  return earlier.filter(
    (e) => countsForRecords(e) && (set.side === null || e.side === null || e.side === set.side),
  );
}

/**
 * Records a set breaks, most impressive first. Empty when there's nothing to
 * compare with: the first time you do an exercise is a baseline, not a record.
 */
export function recordsBroken(
  set: WorkoutSet,
  earlier: readonly WorkoutSet[],
  metric: Metric,
): RecordKind[] {
  if (!countsForRecords(set)) return [];
  const past = comparable(set, earlier);
  if (past.length === 0) return [];
  const hits: RecordKind[] = [];

  if (metric === 'weightReps' || metric === 'reps') {
    if (set.reps === null || set.reps < 1) return [];
    const weight = set.weightKg ?? 0;
    const done = past.filter((p) => p.reps !== null && p.reps >= 1);
    if (done.length === 0) return [];

    if (done.every((p) => heavier(weight, p.weightKg ?? 0))) hits.push('weight');

    if (metric === 'weightReps') {
      const max = setOneRepMax(set);
      const pastMax = done.map(setOneRepMax).filter((v): v is number => v !== null);
      if (max !== null && pastMax.length > 0 && pastMax.every((v) => max > v + 0.05)) {
        hits.push('oneRepMax');
      }
    }

    // More reps than ever at this weight, and never matched with a heavier one.
    const sameOrHeavier = done.filter((p) => !heavier(weight, p.weightKg ?? 0));
    const usedBefore = done.some((p) => sameWeight(p.weightKg ?? 0, weight));
    const reps = set.reps;
    if (usedBefore && sameOrHeavier.every((p) => (p.reps as number) < reps)) hits.push('reps');
    return hits;
  }

  if (metric === 'time') {
    const seconds = set.seconds;
    if (seconds === null || seconds <= 0) return [];
    const held = past.filter((p) => p.seconds !== null && !heavier(set.weightKg ?? 0, p.weightKg ?? 0));
    if (held.length > 0 && held.every((p) => (p.seconds as number) < seconds)) hits.push('time');
    return hits;
  }

  const meters = set.meters;
  if (meters !== null && meters > 0) {
    const went = past.filter((p) => p.meters !== null);
    if (went.length > 0 && went.every((p) => (p.meters as number) < meters - 0.5)) hits.push('distance');
  }
  return hits;
}

/** Records for each set of the newest session, in the order the sets were done. */
export function recordsInSession(
  sets: readonly WorkoutSet[],
  history: readonly ExerciseSession[],
  metric: Metric,
): Map<Id, RecordKind[]> {
  const earlier = history.flatMap((s) => s.sets);
  const result = new Map<Id, RecordKind[]>();
  if (!earlier.some(countsForRecords)) return result;
  const ordered = [...sets]
    .filter((s) => s.completedAt !== null)
    .sort((a, b) => (a.completedAt as number) - (b.completedAt as number));
  for (const s of ordered) {
    const hits = recordsBroken(s, earlier, metric);
    if (hits.length > 0) result.set(s.id, hits);
    earlier.push(s);
  }
  return result;
}

export interface BestSet {
  set: WorkoutSet;
  day: DayKey;
  workoutId: Id;
  value: number;
}

export interface PersonalBests {
  weight: BestSet | null;
  oneRepMax: BestSet | null;
  reps: BestSet | null;
  time: BestSet | null;
  distance: BestSet | null;
  /** Heaviest weight for each rep count, 1 rep first. */
  byReps: { reps: number; best: BestSet }[];
}

/** All-time bests. Ties keep the earliest day, because that's when it was set. */
export function personalBests(sessions: readonly ExerciseSession[]): PersonalBests {
  const bests: PersonalBests = {
    weight: null,
    oneRepMax: null,
    reps: null,
    time: null,
    distance: null,
    byReps: [],
  };
  const byReps = new Map<number, BestSet>();
  const oldestFirst = [...sessions].sort((a, b) => a.startedAt - b.startedAt);

  for (const session of oldestFirst) {
    for (const set of session.sets) {
      if (!countsForRecords(set)) continue;
      const at = (value: number): BestSet => ({
        set,
        day: session.day,
        workoutId: session.workoutId,
        value,
      });
      const { weightKg, reps, seconds, meters } = set;

      if (reps !== null && reps >= 1) {
        if (weightKg !== null && weightKg > 0) {
          if (!bests.weight || heavier(weightKg, bests.weight.value)) bests.weight = at(weightKg);
          const max = setOneRepMax(set);
          if (max !== null && (!bests.oneRepMax || max > bests.oneRepMax.value + 0.05)) {
            bests.oneRepMax = at(max);
          }
          const row = byReps.get(reps);
          if (!row || heavier(weightKg, row.value)) byReps.set(reps, at(weightKg));
        }
        if (!bests.reps || reps > bests.reps.value) bests.reps = at(reps);
      }
      if (seconds !== null && seconds > 0 && (!bests.time || seconds > bests.time.value)) {
        bests.time = at(seconds);
      }
      if (meters !== null && meters > 0 && (!bests.distance || meters > bests.distance.value + 0.5)) {
        bests.distance = at(meters);
      }
    }
  }
  bests.byReps = [...byReps.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([reps, best]) => ({ reps, best }));
  return bests;
}
