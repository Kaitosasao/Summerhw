import type { SetHeart, Workout, WorkoutHeart } from './types';

/**
 * Heart rate around each set. Wrist sensors lag and slip during lifting, so
 * these are rough numbers and the app says so wherever it shows them.
 */

export interface HeartSample {
  at: number;
  bpm: number;
}

/** A set plus the climb right after it. */
const PEAK_BEFORE_MS = 90_000;
const PEAK_AFTER_MS = 30_000;
const RECOVERY_AT_MS = 60_000;
const RECOVERY_SLACK_MS = 20_000;
const MAX_POINTS = 600;

export function heartForSet(
  completedAt: number,
  previousSetAt: number | null,
  samples: readonly HeartSample[],
): SetHeart | null {
  const from = Math.max(completedAt - PEAK_BEFORE_MS, previousSetAt ?? 0);
  let peak = 0;
  let after60: number | null = null;
  let closest = RECOVERY_SLACK_MS + 1;
  for (const { at, bpm } of samples) {
    if (at >= from && at <= completedAt + PEAK_AFTER_MS && bpm > peak) peak = bpm;
    const off = Math.abs(at - (completedAt + RECOVERY_AT_MS));
    if (off < closest) {
      closest = off;
      after60 = bpm;
    }
  }
  return peak > 0 ? { peak, after60 } : null;
}

/** Fill in heart rate for every finished set that has readings around it. */
export function attachHeart(workout: Workout, samples: readonly HeartSample[]): Workout {
  const times = workout.entries
    .flatMap((e) => e.sets.map((s) => s.completedAt))
    .filter((t): t is number => t !== null)
    .sort((a, b) => a - b);
  return {
    ...workout,
    entries: workout.entries.map((e) => ({
      ...e,
      sets: e.sets.map((s) => {
        if (s.completedAt === null) return s;
        const earlier = times.filter((t) => t < (s.completedAt as number));
        const heart = heartForSet(s.completedAt, earlier[earlier.length - 1] ?? null, samples);
        return heart ? { ...s, heart } : s;
      }),
    })),
  };
}

/** Thin the samples to a drawable line and work out average and max. */
export function summariseHeart(
  workout: Pick<Workout, 'id' | 'startedAt'>,
  samples: readonly HeartSample[],
  now: number,
): WorkoutHeart | null {
  if (samples.length === 0) return null;
  const sorted = [...samples].sort((a, b) => a.at - b.at);
  const size = Math.max(1, Math.ceil(sorted.length / MAX_POINTS));
  const points: [number, number][] = [];
  for (let i = 0; i < sorted.length; i += size) {
    const bucket = sorted.slice(i, i + size);
    const at = bucket.reduce((s, x) => s + x.at, 0) / bucket.length;
    const bpm = bucket.reduce((s, x) => s + x.bpm, 0) / bucket.length;
    points.push([Math.round(at - workout.startedAt), Math.round(bpm)]);
  }
  return {
    workoutId: workout.id,
    points,
    average: Math.round(sorted.reduce((s, x) => s + x.bpm, 0) / sorted.length),
    max: Math.max(...sorted.map((x) => x.bpm)),
    updatedAt: now,
  };
}
