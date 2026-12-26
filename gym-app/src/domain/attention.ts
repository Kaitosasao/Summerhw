import { TAPE } from './defaults';
import { addDays, daysBetween, formatDay } from './dates';
import { weeklyTarget } from './goals';
import { directMuscles, MUSCLE_NAMES } from './muscles';
import { rulesForExercise } from './rehab';
import type {
  DayKey,
  Exercise,
  Id,
  Measurement,
  MeasurementKind,
  Muscle,
  MuscleGoal,
  RehabPlan,
  Workout,
} from './types';
import { MUSCLES } from './types';
import { formatNumber } from './units';
import { volumeByMuscle, workoutsBetween, type VolumeByMuscle } from './volume';

/**
 * "What should I work on?" Puts muscles in order using three things the user
 * controls or measures: how far each one is behind its weekly goal, whether
 * they marked it to bring up (usually from comparing photos), and whether the
 * tape shows it hasn't changed. The app never judges photos itself.
 */

export interface MuscleAttention {
  muscle: Muscle;
  /** Weighted sets in the last 7 days. */
  sets: number;
  target: { min: number; max: number };
  /** Sets still missing to reach the minimum. */
  missing: number;
  /** Higher = more worth training next. */
  score: number;
  /** Why it's on the list, most important first. */
  reasons: string[];
}

/** Which muscles a tape measurement says something about. */
export const MEASURED_MUSCLES: Partial<Record<MeasurementKind, Muscle[]>> = {
  chest: ['chest', 'upperBack', 'lats'],
  shoulders: ['sideDelts', 'frontDelts'],
  hips: ['glutes'],
  neck: ['neck'],
  armLeft: ['biceps', 'triceps'],
  armRight: ['biceps', 'triceps'],
  forearmLeft: ['forearms'],
  forearmRight: ['forearms'],
  thighLeft: ['quads', 'hamstrings', 'adductors'],
  thighRight: ['quads', 'hamstrings', 'adductors'],
  calfLeft: ['calves'],
  calfRight: ['calves'],
};

const tapeRule = (kind: MeasurementKind) =>
  /^(arm|forearm)/.test(kind) ? TAPE.arm : /^(thigh|calf)/.test(kind) ? TAPE.leg : TAPE.torso;

export interface FlatMeasurement {
  kind: MeasurementKind;
  /** Day of the earlier reading it's compared with. */
  since: DayKey;
  changeCm: number;
}

/**
 * Measurements that haven't grown by more than measuring error over the time
 * growth normally takes to show. Needs a recent reading and an old enough one.
 */
export function flatMeasurements(
  measurements: readonly Measurement[],
  today: DayKey,
): FlatMeasurement[] {
  const result: FlatMeasurement[] = [];
  for (const kind of Object.keys(MEASURED_MUSCLES) as MeasurementKind[]) {
    const { realChangeCm, windowDays } = tapeRule(kind);
    const readings = measurements
      .filter((m) => m.kind === kind)
      .sort((a, b) => (a.day < b.day ? 1 : -1));
    const latest = readings[0];
    if (!latest || daysBetween(latest.day, today) > 30) continue;
    const earlier = readings.find((m) => daysBetween(m.day, latest.day) >= windowDays);
    if (!earlier) continue;
    const changeCm = latest.value - earlier.value;
    if (changeCm < realChangeCm) result.push({ kind, since: earlier.day, changeCm });
  }
  return result;
}

export interface AttentionInput {
  goals: Record<Muscle, MuscleGoal>;
  workouts: readonly Workout[];
  exercises: ReadonlyMap<Id, Exercise>;
  measurements: readonly Measurement[];
  minRpe: number;
  today: DayKey;
}

/** Muscles worth training next, most important first. */
export function musclesToWorkOn(input: AttentionInput): MuscleAttention[] {
  const { goals, workouts, exercises, measurements, minRpe, today } = input;
  const recent = workoutsBetween(workouts, addDays(today, -6), today);
  const volume: VolumeByMuscle = volumeByMuscle(recent, exercises, minRpe);
  const flat = flatMeasurements(measurements, today);
  const result: MuscleAttention[] = [];

  for (const muscle of MUSCLES) {
    const goal = goals[muscle];
    // With a rehab goal the clinician sets the dose, so the app stays out of it.
    if (goal.type === 'rehab') continue;
    const target = weeklyTarget(goal);
    if (!target) continue;
    const sets = volume[muscle].total;
    const missing = Math.max(0, target.min - sets);
    if (missing < 0.5) continue;

    const reasons: string[] = [];
    let score = missing / Math.max(1, target.min);
    if (goal.bringUp) {
      score *= 1.75;
      reasons.push('You marked it to bring up.');
    }
    reasons.push(
      `${formatNumber(sets, 1)} of ${formatNumber(target.min, 1)} sets in the last 7 days.`,
    );
    const stuck = goal.type === 'hypertrophy' ? flat.find((f) => MEASURED_MUSCLES[f.kind]?.includes(muscle)) : undefined;
    if (stuck) {
      score *= 1.25;
      reasons.push(`Your tape measurement hasn’t clearly grown since ${formatDay(stuck.since, 'short')}.`);
    }
    result.push({ muscle, sets, target, missing, score, reasons });
  }
  return result.sort((a, b) => b.score - a.score || b.missing - a.missing);
}

/**
 * Exercises that train a muscle directly: ones the user has done lately first,
 * then favourites, then the rest of the library. Anything the rehab plan
 * blocks, or tells the app to hold back on, is left out.
 */
export function exercisesFor(
  muscle: Muscle,
  exercises: ReadonlyMap<Id, Exercise>,
  workouts: readonly Workout[],
  plans: readonly RehabPlan[],
  limit = 3,
): Exercise[] {
  const lastUsed = new Map<Id, number>();
  for (const w of workouts) {
    for (const id of w.exerciseIds) {
      lastUsed.set(id, Math.max(lastUsed.get(id) ?? 0, w.startedAt));
    }
  }
  return [...exercises.values()]
    .filter((e) => {
      if (e.archived || !directMuscles(e.muscles).includes(muscle)) return false;
      const rules = rulesForExercise(e, plans);
      return rules.blocked === null && !rules.holdLoad && rules.cautions.length === 0;
    })
    .map((e, index) => ({ e, index, used: lastUsed.get(e.id) ?? 0 }))
    .sort(
      (a, b) =>
        Number(b.used > 0) - Number(a.used > 0) ||
        Number(b.e.favorite) - Number(a.e.favorite) ||
        b.used - a.used ||
        a.index - b.index,
    )
    .slice(0, limit)
    .map((x) => x.e);
}

/** "Chest, lats and quads" */
export function listMuscles(muscles: readonly Muscle[]): string {
  const names = muscles.map((m, i) => (i === 0 ? MUSCLE_NAMES[m] : MUSCLE_NAMES[m].toLowerCase()));
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
