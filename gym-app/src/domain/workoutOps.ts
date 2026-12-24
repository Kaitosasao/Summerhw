import { NEW_ITEM } from './defaults';
import { dayKey } from './dates';
import { goalForExercise } from './goals';
import { newId } from './ids';
import { plannedSets, suggestNext } from './progression';
import { limitWarnings, loadCeiling, rulesForExercise, type ExerciseRules } from './rehab';
import { countsForProgress, isDone, mainWeight, sessionsFor, sessionsForSide } from './sessions';
import type {
  DayKey,
  EntrySuggestion,
  Exercise,
  Id,
  Muscle,
  MuscleGoal,
  RehabPlan,
  Routine,
  RoutineItem,
  SetKind,
  SetTarget,
  SetValues,
  Settings,
  Side,
  Timestamp,
  Units,
  Workout,
  WorkoutEntry,
  WorkoutSet,
} from './types';
import { heavier, KG_PER_LB, sameWeight } from './units';

/**
 * Everything that can happen to a workout, as plain functions that return a
 * new workout. The database layer runs these inside a transaction.
 */

export interface TrainingContext {
  exercises: ReadonlyMap<Id, Exercise>;
  goals: Record<Muscle, MuscleGoal>;
  plans: readonly RehabPlan[];
  settings: Settings;
  /** Finished workouts that contain the exercises in question, any order. */
  history: readonly Workout[];
  today: DayKey;
}

export function newSet(
  kind: SetKind = 'working',
  side: Side | null = null,
  planned: (SetValues & { rpe: number | null }) | null = null,
): WorkoutSet {
  return {
    id: newId(),
    kind,
    side,
    weightKg: null,
    reps: null,
    seconds: null,
    meters: null,
    rpe: null,
    planned,
    completedAt: null,
    pain: null,
    note: '',
    limitWarnings: [],
    heart: null,
  };
}

/** Sets, reps and load to aim for: rehab plan first, then the routine, then the goal. */
export function targetFor(
  exercise: Exercise,
  item: RoutineItem | null,
  ctx: TrainingContext,
  rules: ExerciseRules,
): SetTarget {
  const p = rules.prescription;
  if (p) {
    return {
      sets: p.sets,
      repMin: p.repMin,
      repMax: p.repMax,
      seconds: p.seconds,
      meters: null,
      weightKg: loadCeiling(rules),
      rpe: null,
    };
  }
  if (item) {
    return {
      sets: item.sets,
      repMin: item.repMin,
      repMax: item.repMax,
      seconds: item.seconds,
      meters: null,
      weightKg: null,
      rpe: item.targetRpe,
    };
  }
  const last = sessionsFor(exercise.id, ctx.history)[0];
  const lastCount = last ? last.sets.filter((s) => s.kind === 'working' && s.side !== 'right').length : 0;
  const base = { meters: null, weightKg: null, rpe: null };
  if (exercise.metric === 'cardio') {
    return { ...base, sets: Math.max(1, lastCount), repMin: null, repMax: null, seconds: null };
  }
  if (exercise.metric === 'time') {
    return { ...base, sets: lastCount || 3, repMin: null, repMax: null, seconds: 30 };
  }
  const type = goalForExercise(exercise, ctx.goals)?.type ?? 'general';
  const preset = NEW_ITEM[type === 'rehab' ? 'general' : type][exercise.compound ? 'compound' : 'isolation'];
  return {
    ...base,
    sets: lastCount || preset.sets,
    repMin: preset.repMin,
    repMax: preset.repMax,
    seconds: null,
  };
}

/** An exercise ready to log: sets laid out, numbers pre-filled, advice attached. */
export function buildEntry(
  exercise: Exercise,
  item: RoutineItem | null,
  ctx: TrainingContext,
): WorkoutEntry {
  const rules = rulesForExercise(exercise, ctx.plans);
  const target = targetFor(exercise, item, ctx, rules);
  const history = sessionsFor(exercise.id, ctx.history);
  const goal = goalForExercise(exercise, ctx.goals);
  const method = item?.method ?? goal?.method ?? 'repRange';
  const splitSides = exercise.unilateral && exercise.splitSides;
  const sides: (Side | null)[] = splitSides ? ['left', 'right'] : [null];

  const suggestions: EntrySuggestion[] = [];
  const perSide = sides.map((side) => {
    const suggestion = suggestNext({
      exercise,
      target,
      method,
      history,
      today: ctx.today,
      units: ctx.settings.units,
      effortScale: ctx.settings.effortScale,
      rules,
      side,
    });
    suggestions.push({ ...suggestion, side, status: 'open' });
    return plannedSets(suggestion, target, sessionsForSide(history, side)[0] ?? null);
  });

  const sets: WorkoutSet[] = [];
  for (let i = 0; i < Math.max(1, target.sets); i += 1) {
    sides.forEach((side, k) => {
      const values = perSide[k]?.[i];
      sets.push(newSet('working', side, values ? { ...values, rpe: target.rpe } : null));
    });
  }
  return {
    id: newId(),
    exerciseId: exercise.id,
    sets,
    target,
    restSec: rules.prescription?.restSec ?? item?.restSec ?? null,
    note: '',
    splitSides,
    suggestions,
  };
}

function finalise(workout: Workout, now: Timestamp): Workout {
  return {
    ...workout,
    exerciseIds: [...new Set(workout.entries.map((e) => e.exerciseId))],
    updatedAt: now,
  };
}

export function startWorkout(
  options: { name: string; routine?: Routine | null; now: Timestamp },
  ctx: TrainingContext,
): Workout {
  const { routine = null, now } = options;
  const entries = (routine?.items ?? []).flatMap((item) => {
    const exercise = ctx.exercises.get(item.exerciseId);
    if (!exercise) return [];
    return [{ ...buildEntry(exercise, item, ctx), note: '' }];
  });
  return finalise(
    {
      id: newId(),
      name: options.name,
      status: 'active',
      day: dayKey(now),
      startedAt: now,
      endedAt: null,
      routineId: routine?.id ?? null,
      source: 'app',
      importKey: null,
      note: '',
      entries,
      painAfter: null,
      rest: null,
      exerciseIds: [],
      updatedAt: now,
    },
    now,
  );
}

/** Change one entry. Leaves the workout alone if the entry is gone. */
export function mapEntry(
  workout: Workout,
  entryId: Id,
  change: (entry: WorkoutEntry) => WorkoutEntry,
): Workout {
  return {
    ...workout,
    entries: workout.entries.map((e) => (e.id === entryId ? change(e) : e)),
  };
}

export function mapSet(
  workout: Workout,
  entryId: Id,
  setId: Id,
  change: (set: WorkoutSet) => WorkoutSet,
): Workout {
  return mapEntry(workout, entryId, (e) => ({
    ...e,
    sets: e.sets.map((s) => (s.id === setId ? change(s) : s)),
  }));
}

export function addEntries(workout: Workout, entries: readonly WorkoutEntry[]): Workout {
  return finalise({ ...workout, entries: [...workout.entries, ...entries] }, workout.updatedAt);
}

export function removeEntry(workout: Workout, entryId: Id): Workout {
  return finalise(
    {
      ...workout,
      entries: workout.entries.filter((e) => e.id !== entryId),
      rest: workout.rest?.entryId === entryId ? null : workout.rest,
    },
    workout.updatedAt,
  );
}

/** Move an entry one place up (-1) or down (+1), or any distance. */
export function moveEntry(workout: Workout, entryId: Id, by: number): Workout {
  const from = workout.entries.findIndex((e) => e.id === entryId);
  const to = from + by;
  if (from < 0 || to < 0 || to >= workout.entries.length) return workout;
  const entries = [...workout.entries];
  const [moved] = entries.splice(from, 1);
  entries.splice(to, 0, moved as WorkoutEntry);
  return { ...workout, entries };
}

/**
 * Swap an exercise for another. Sets already done stay with the exercise they
 * were done on; the new exercise takes over what was left.
 */
export function replaceEntry(workout: Workout, entryId: Id, next: WorkoutEntry): Workout {
  const entries = workout.entries.flatMap((e) => {
    if (e.id !== entryId) return [e];
    const done = e.sets.filter(isDone);
    return done.length > 0 ? [{ ...e, sets: done }, next] : [next];
  });
  return finalise({ ...workout, entries }, workout.updatedAt);
}

/** Add a set of the same kind as the last one (a left and right pair if split). */
export function addSet(entry: WorkoutEntry, kind?: SetKind): WorkoutEntry {
  const last = entry.sets[entry.sets.length - 1];
  const nextKind = kind ?? (last?.kind === 'warmup' ? 'working' : (last?.kind ?? 'working'));
  const sides: (Side | null)[] = entry.splitSides ? ['left', 'right'] : [null];
  const added = sides.map((side) => newSet(nextKind, side));
  if (kind === 'warmup') {
    const lastWarmup = entry.sets.reduce((at, s, i) => (s.kind === 'warmup' ? i : at), -1);
    const sets = [...entry.sets];
    sets.splice(lastWarmup + 1, 0, ...added);
    return { ...entry, sets };
  }
  return { ...entry, sets: [...entry.sets, ...added] };
}

export function removeSet(entry: WorkoutEntry, setId: Id): WorkoutEntry {
  return { ...entry, sets: entry.sets.filter((s) => s.id !== setId) };
}

/** Turn separate left and right sets on or off for the sets still to do. */
export function setSplitSides(entry: WorkoutEntry, split: boolean): WorkoutEntry {
  if (entry.splitSides === split) return entry;
  const sets = entry.sets.flatMap((s): WorkoutSet[] => {
    if (isDone(s)) return [s];
    if (split) return [{ ...s, side: 'left' }, { ...s, id: newId(), side: 'right' }];
    return s.side === 'right' ? [] : [{ ...s, side: null }];
  });
  return { ...entry, splitSides: split, sets };
}

/** Position of a set among those of the same exercise and side, starting at 1. */
export function setNumber(workout: Workout, entryId: Id, setId: Id): number {
  const entry = workout.entries.find((e) => e.id === entryId);
  if (!entry) return 1;
  let number = 0;
  let side: Side | null | undefined;
  for (const e of workout.entries) {
    if (e.exerciseId !== entry.exerciseId) continue;
    const target = e.sets.find((s) => s.id === setId);
    if (target) side = target.side;
  }
  for (const e of workout.entries) {
    if (e.exerciseId !== entry.exerciseId) continue;
    for (const s of e.sets) {
      if (s.kind !== 'warmup' && s.side === side) number += 1;
      if (s.id === setId) return Math.max(1, number);
    }
  }
  return Math.max(1, number);
}

export interface CompleteOptions {
  now: Timestamp;
  units: Units;
  rules: ExerciseRules;
  /** Seconds to rest afterwards. 0 = no timer. */
  restSec: number;
}

/** Tick a set. Fills in the numbers, checks rehab limits and starts the rest timer. */
export function completeSet(
  workout: Workout,
  entryId: Id,
  setId: Id,
  values: SetValues,
  options: CompleteOptions,
): Workout {
  const { now, units, rules, restSec } = options;
  const entry = workout.entries.find((e) => e.id === entryId);
  const index = entry?.sets.findIndex((s) => s.id === setId) ?? -1;
  const set = entry?.sets[index];
  if (!entry || !set) return workout;

  const warnings =
    set.kind === 'warmup'
      ? limitWarnings({ ...rules, maxSets: null }, values, 1, units)
      : limitWarnings(rules, values, setNumber(workout, entryId, setId), units);
  const next = mapSet(workout, entryId, setId, (s) => ({
    ...s,
    ...values,
    completedAt: now,
    limitWarnings: warnings,
  }));

  // No rest before a drop set, or between the left and right side of a pair.
  const following = entry.sets.slice(index + 1).find((s) => !isDone(s));
  const straightOn =
    following !== undefined &&
    (following.kind === 'drop' || (set.side === 'left' && following.side === 'right'));
  if (restSec <= 0 || set.kind === 'warmup' || straightOn) return { ...next, rest: null };
  return { ...next, rest: { entryId, startedAt: now, endsAt: now + restSec * 1000 } };
}

/** Take the tick off again. The numbers stay. */
export function reopenSet(workout: Workout, entryId: Id, setId: Id): Workout {
  const at = workout.entries
    .find((e) => e.id === entryId)
    ?.sets.find((s) => s.id === setId)?.completedAt;
  return {
    ...mapSet(workout, entryId, setId, (s) => ({
      ...s,
      completedAt: null,
      limitWarnings: [],
      pain: null,
      heart: null,
    })),
    rest: workout.rest && workout.rest.startedAt === at ? null : workout.rest,
  };
}

/**
 * Change the numbers of a set. If it's already ticked, the rehab check runs
 * again with the new numbers.
 */
export function editSet(
  workout: Workout,
  entryId: Id,
  setId: Id,
  change: Partial<Pick<WorkoutSet, keyof SetValues | 'rpe' | 'kind' | 'pain' | 'note'>>,
  check: { rules: ExerciseRules; units: Units },
): Workout {
  const next = mapSet(workout, entryId, setId, (s) => ({ ...s, ...change }));
  const set = next.entries.find((e) => e.id === entryId)?.sets.find((s) => s.id === setId);
  if (!set || !isDone(set)) return next;
  const rules = set.kind === 'warmup' ? { ...check.rules, maxSets: null } : check.rules;
  const warnings = limitWarnings(rules, set, setNumber(next, entryId, setId), check.units);
  return mapSet(next, entryId, setId, (s) => ({ ...s, limitWarnings: warnings }));
}

export function adjustRest(workout: Workout, seconds: number, now: Timestamp): Workout {
  if (!workout.rest) return workout;
  const endsAt = Math.max(now, workout.rest.endsAt + seconds * 1000);
  return { ...workout, rest: endsAt <= now ? null : { ...workout.rest, endsAt } };
}

/** Say no to a suggestion: pre-filled numbers go back to what was done last time. */
export function dismissSuggestion(
  entry: WorkoutEntry,
  side: Side | null,
  history: readonly Workout[],
): WorkoutEntry {
  const last = sessionsForSide(sessionsFor(entry.exerciseId, history), side)[0];
  const lastWorking = (last?.sets ?? []).filter((s) => s.kind === 'working');
  let position = 0;
  return {
    ...entry,
    suggestions: entry.suggestions.map((s) => (s.side === side ? { ...s, status: 'dismissed' } : s)),
    sets: entry.sets.map((s) => {
      if (s.kind !== 'working' || s.side !== side) return s;
      const before = lastWorking[position] ?? lastWorking[lastWorking.length - 1];
      position += 1;
      if (isDone(s)) return s;
      return {
        ...s,
        planned: before
          ? {
              weightKg: before.weightKg,
              reps: before.reps,
              seconds: before.seconds,
              meters: before.meters,
              rpe: s.planned?.rpe ?? null,
            }
          : null,
      };
    }),
  };
}

/** Did the user go with the suggestion? Judged by the weight they mostly used. */
function resolveSuggestion(entry: WorkoutEntry, s: EntrySuggestion): EntrySuggestion {
  if (s.status !== 'open') return s;
  const sets = entry.sets.filter((x) => countsForProgress(x) && (x.side === null || x.side === s.side));
  if (sets.length === 0) return s;
  const used = mainWeight(sets);
  const same =
    s.weightKg === null || used === null ? s.weightKg === used : sameWeight(s.weightKg, used);
  return { ...s, status: same || s.weightKg === null ? 'accepted' : 'changed' };
}

/** Close a workout. Sets that were never ticked are dropped. */
export function finishWorkout(workout: Workout, endedAt: Timestamp): Workout {
  const entries = workout.entries
    .map((e) => ({ ...e, sets: e.sets.filter(isDone) }))
    .filter((e) => e.sets.length > 0)
    .map((e) => ({ ...e, suggestions: e.suggestions.map((s) => resolveSuggestion(e, s)) }));
  return finalise(
    {
      ...workout,
      status: 'done',
      endedAt: Math.max(endedAt, workout.startedAt),
      entries,
      rest: null,
    },
    Math.max(endedAt, workout.updatedAt),
  );
}

/** Routine items that would recreate this workout. */
export function itemsFromWorkout(workout: Workout, routine: Routine | null = null): RoutineItem[] {
  return workout.entries
    .filter((e) => e.sets.some((s) => s.kind !== 'warmup'))
    .map((e) => {
      const known = routine?.items.find((i) => i.exerciseId === e.exerciseId);
      const sets = e.sets.filter((s) => s.kind === 'working' && s.side !== 'right').length;
      return {
        id: known?.id ?? newId(),
        exerciseId: e.exerciseId,
        sets: Math.max(1, sets),
        repMin: known?.repMin ?? e.target?.repMin ?? null,
        repMax: known?.repMax ?? e.target?.repMax ?? null,
        seconds: known?.seconds ?? e.target?.seconds ?? null,
        targetRpe: known?.targetRpe ?? e.target?.rpe ?? null,
        restSec: known?.restSec ?? e.restSec,
        method: known?.method ?? null,
        note: known?.note ?? '',
      };
    });
}

/** True if the exercises, their order or the number of sets differ from the routine. */
export function differsFromRoutine(workout: Workout, routine: Routine): boolean {
  const shape = (items: readonly { exerciseId: Id; sets: number }[]) =>
    items.map((i) => `${i.exerciseId}:${i.sets}`).join('|');
  return shape(itemsFromWorkout(workout, routine)) !== shape(routine.items);
}

const WARMUP_STEPS: readonly [fraction: number, reps: number][] = [
  [0.4, 8],
  [0.6, 5],
  [0.8, 3],
];

/**
 * A short ramp up to the working weight: about 40, 60 and 80%, rounded down to
 * plates people have. Nothing below the empty bar.
 */
export function warmupPlan(
  workingKg: number,
  barKg: number | null,
  units: Units,
): { weightKg: number; reps: number }[] {
  const step = units === 'metric' ? 2.5 : 5 * KG_PER_LB;
  const plan: { weightKg: number; reps: number }[] = [];
  for (const [fraction, reps] of WARMUP_STEPS) {
    const rounded = Math.floor((workingKg * fraction) / step + 1e-6) * step;
    const weightKg = Math.max(rounded, barKg ?? 0);
    const previous = plan[plan.length - 1];
    if (weightKg <= 0 || !heavier(workingKg, weightKg)) continue;
    // With light weights the steps bunch up; skip ones that barely differ.
    if (previous && weightKg - previous.weightKg < workingKg * 0.1) continue;
    plan.push({ weightKg, reps });
  }
  return plan;
}

/** Put a warm-up ramp in front of the working sets, replacing undone warm-ups. */
export function addWarmups(
  entry: WorkoutEntry,
  plan: readonly { weightKg: number; reps: number }[],
): WorkoutEntry {
  const keep = entry.sets.filter((s) => s.kind !== 'warmup' || isDone(s));
  const doneWarmups = keep.filter((s) => s.kind === 'warmup');
  const added = plan.flatMap((p) =>
    (entry.splitSides ? (['left', 'right'] as const) : [null]).map((side) =>
      newSet('warmup', side, { weightKg: p.weightKg, reps: p.reps, seconds: null, meters: null, rpe: null }),
    ),
  );
  return { ...entry, sets: [...doneWarmups, ...added, ...keep.filter((s) => s.kind !== 'warmup')] };
}
