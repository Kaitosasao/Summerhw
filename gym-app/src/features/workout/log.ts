import { useCallback, useMemo, useRef, useState } from 'react';
import { snapshot } from '@/data/live';
import { activeWorkoutStore, goalsStore, plansStore, settingsStore } from '@/data/stores';
import { addAuditNote } from '@/data/rehab';
import * as data from '@/data/workouts';
import { restSecondsFor } from '@/domain/goals';
import { limitWarnings, NO_RULES, rulesForExercise, type ExerciseRules } from '@/domain/rehab';
import type { Exercise, Id, RehabPlan, SetValues, Workout } from '@/domain/types';
import { addEntries, buildEntry, replaceEntry, setNumber } from '@/domain/workoutOps';
import { askReason } from '@/ui/dialogs';

/**
 * One way to change a workout, whether it's the one in progress (saved with
 * every tap) or a past one being edited (saved at the end).
 */
export interface Log {
  live: boolean;
  change: (change: (workout: Workout) => Workout) => Promise<Workout | null>;
  add: (exerciseIds: readonly Id[]) => Promise<Workout | null>;
  replace: (entryId: Id, exerciseId: Id) => Promise<Workout | null>;
  /** The moment to write on a set that's ticked now. */
  now: () => number;
  /** The workout as last saved, which can be a moment ahead of what's drawn. */
  current: () => Workout | null;
}

export function useLiveLog(id: Id | null): Log {
  return useMemo(
    () => ({
      live: true,
      change: async (change) => (id ? await data.updateWorkout(id, change) : null),
      add: async (ids) => (id ? await data.addExercises(id, ids) : null),
      replace: async (entryId, exerciseId) => (id ? await data.replaceExercise(id, entryId, exerciseId) : null),
      now: () => Date.now(),
      current: () => activeWorkoutStore.get() ?? null,
    }),
    [id],
  );
}

/** Changes stay on a copy until the user saves. */
export function useDraftLog(original: Workout): { log: Log; draft: Workout; changed: boolean } {
  const [draft, setDraft] = useState(original);
  const latest = useRef(original);
  const change = useCallback(async (fn: (workout: Workout) => Workout) => {
    latest.current = fn(latest.current);
    setDraft(latest.current);
    return latest.current;
  }, []);
  const log = useMemo<Log>(
    () => ({
      live: false,
      change,
      add: async (ids) => {
        const context = await data.loadContext(ids);
        const history = context.history.filter((w) => w.startedAt < latest.current.startedAt);
        const entries = ids.flatMap((id) => {
          const exercise = context.exercises.get(id);
          // A past workout needs no advice on what to lift next.
          return exercise ? [{ ...buildEntry(exercise, null, { ...context, history }), suggestions: [] }] : [];
        });
        return await change((w) => addEntries(w, entries));
      },
      replace: async (entryId, exerciseId) => {
        const context = await data.loadContext([exerciseId]);
        const exercise = context.exercises.get(exerciseId);
        if (!exercise) return null;
        const entry = { ...buildEntry(exercise, null, context), suggestions: [] };
        return await change((w) => replaceEntry(w, entryId, entry));
      },
      now: () => latest.current.endedAt ?? latest.current.startedAt,
      current: () => latest.current,
    }),
    [change],
  );
  return { log, draft, changed: draft !== original };
}

/** Active rehab plans that have something to say about this exercise. */
export function plansAbout(exercise: Exercise, plans: readonly RehabPlan[]): RehabPlan[] {
  return plans.filter((p) => rulesForExercise(exercise, [p]) !== NO_RULES);
}

export async function noteInPlans(exercise: Exercise, summary: string, reason: string): Promise<void> {
  for (const plan of plansAbout(exercise, snapshot(plansStore))) {
    await addAuditNote(plan.id, { actor: 'user', summary, reason });
  }
}

/**
 * Going past a rehab limit is possible, but only on purpose: the user says why
 * and it goes in the plan's history. Asked once per exercise in a workout.
 */
export async function allowedByPlan(
  workout: Workout,
  entryId: Id,
  setId: Id,
  exercise: Exercise,
  rules: ExerciseRules,
  values: SetValues,
): Promise<boolean> {
  if (rules === NO_RULES) return true;
  const entry = workout.entries.find((e) => e.id === entryId);
  const set = entry?.sets.find((s) => s.id === setId);
  if (!entry || !set) return false;
  const applied = set.kind === 'warmup' ? { ...rules, maxSets: null } : rules;
  const { units } = snapshot(settingsStore);
  const warnings = limitWarnings(applied, values, setNumber(workout, entryId, setId), units);
  if (warnings.length === 0) return true;
  if (entry.sets.some((s) => s.limitWarnings.length > 0)) return true;
  const reason = await askReason({
    title: 'This goes past your rehab plan',
    body: `${warnings.join(' ')} Talk to your clinician first if you’re not sure. The set won’t count towards your progress.`,
    label: 'Why do it anyway?',
    placeholder: 'My physio said yes this morning',
    action: 'Log it anyway',
    cancel: 'Don’t log it',
    danger: true,
  });
  if (reason === null) return false;
  await noteInPlans(exercise, `Logged ${exercise.name} past a limit. ${warnings.join(' ')}`, reason);
  return true;
}

export function restFor(exercise: Exercise, entryRest: number | null): number {
  const settings = snapshot(settingsStore);
  return settings.autoRest ? restSecondsFor(exercise, snapshot(goalsStore), entryRest) : 0;
}
