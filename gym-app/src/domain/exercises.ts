import type { CustomExercise, Exercise, ExercisePrefs, Id, LibraryExercise, Settings } from './types';
import { KG_PER_LB } from './units';

/** Preferences of an exercise nobody has touched yet. */
export function defaultPrefs(exerciseId: Id): ExercisePrefs {
  return {
    exerciseId,
    muscles: null,
    restSec: null,
    incrementKg: null,
    barKg: null,
    note: '',
    archived: false,
    favorite: false,
    splitSides: false,
    updatedAt: 0,
  };
}

/** The built-in list plus the user's own exercises, with preferences applied. */
export function mergeExercises(
  library: readonly LibraryExercise[],
  custom: readonly CustomExercise[],
  prefs: readonly ExercisePrefs[],
): Map<Id, Exercise> {
  const byId = new Map(prefs.map((p) => [p.exerciseId, p]));
  const merged = new Map<Id, Exercise>();
  const add = (base: LibraryExercise, isCustom: boolean) => {
    const p = byId.get(base.id) ?? defaultPrefs(base.id);
    merged.set(base.id, {
      id: base.id,
      name: base.name,
      equipment: base.equipment,
      metric: base.metric,
      compound: base.compound,
      unilateral: base.unilateral,
      muscles: p.muscles ?? base.muscles,
      bar: base.bar,
      aliases: base.aliases,
      cue: base.cue,
      custom: isCustom,
      archived: p.archived,
      favorite: p.favorite,
      restSec: p.restSec,
      incrementKg: p.incrementKg,
      barKg: p.barKg,
      splitSides: p.splitSides,
      note: p.note,
    });
  };
  for (const e of library) add(e, false);
  for (const e of custom) add(e, true);
  return merged;
}

/**
 * Stand-in for an exercise that's no longer there, so old workouts can always
 * be opened. Backups from another phone could contain one.
 */
export function missingExercise(id: Id): Exercise {
  return {
    ...defaultPrefs(id),
    id,
    name: 'Unknown exercise',
    equipment: 'other',
    metric: 'weightReps',
    compound: false,
    unilateral: false,
    muscles: {},
    bar: null,
    aliases: [],
    cue: '',
    custom: true,
    archived: true,
  } satisfies Exercise & ExercisePrefs;
}

export function exerciseOr(exercises: ReadonlyMap<Id, Exercise>, id: Id): Exercise {
  return exercises.get(id) ?? missingExercise(id);
}

/**
 * Weight of the empty bar for this exercise, or null if it isn't done with
 * one. EZ and trap bars differ per gym, so these are common sizes the user can
 * change per exercise.
 */
export function barWeight(
  exercise: Exercise,
  settings: Pick<Settings, 'units' | 'barKg'>,
): number | null {
  if (exercise.bar === null) return null;
  if (exercise.barKg !== null) return exercise.barKg;
  const metric = settings.units === 'metric';
  switch (exercise.bar) {
    case 'olympic':
      return settings.barKg;
    case 'ez':
      return metric ? 10 : 25 * KG_PER_LB;
    case 'trap':
      return metric ? 25 : 55 * KG_PER_LB;
  }
}
