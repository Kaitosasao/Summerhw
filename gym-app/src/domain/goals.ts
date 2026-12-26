import { BRING_UP_EXTRA_SETS, GOAL_DEFAULTS, NEW_ITEM } from './defaults';
import { newId } from './ids';
import { MINOR_MUSCLES, MUSCLE_REGION, mainMuscle } from './muscles';
import {
  MUSCLES,
  type DayKey,
  type Exercise,
  type GoalType,
  type LibraryExercise,
  type Muscle,
  type MuscleGoal,
  type Region,
  type RoutineItem,
} from './types';
import { addDays } from './dates';

/** A goal with the app's starting numbers for that type. */
export function makeGoal(muscle: Muscle, type: GoalType, startDay: DayKey): MuscleGoal {
  const d = GOAL_DEFAULTS[type];
  // Small muscles get plenty from big lifts: track them, but don't demand a
  // minimum until the user asks for one.
  const minor = MINOR_MUSCLES.has(muscle) && type !== 'rehab';
  return {
    id: newId(),
    muscle,
    type,
    setsMin: minor ? 0 : d.setsMin,
    setsMax: d.setsMax,
    repMin: d.repMin,
    repMax: d.repMax,
    method: d.method,
    restSec: d.restSec,
    bringUp: false,
    startDay,
    endDay: null,
  };
}

/** The goal in force for each muscle today. Muscles without one get "general". */
export function currentGoals(goals: readonly MuscleGoal[]): Record<Muscle, MuscleGoal> {
  const result = {} as Record<Muscle, MuscleGoal>;
  for (const muscle of MUSCLES) {
    const open = goals.filter((g) => g.muscle === muscle && g.endDay === null);
    open.sort((a, b) => (a.startDay < b.startDay ? 1 : -1));
    result[muscle] = open[0] ?? { ...makeGoal(muscle, 'general', '1970-01-01'), id: `default-${muscle}` };
  }
  return result;
}

/** The goal that was in force on a given day, or null before the first one. */
export function goalOn(goals: readonly MuscleGoal[], muscle: Muscle, day: DayKey): MuscleGoal | null {
  const match = goals
    .filter((g) => g.muscle === muscle && g.startDay <= day && (g.endDay === null || g.endDay >= day))
    .sort((a, b) => (a.startDay < b.startDay ? 1 : -1));
  return match[0] ?? null;
}

/**
 * Replace a muscle's goal from `today`. The old goal is closed the day before,
 * or dropped if it only started today. Returns what to write and delete.
 */
export function replaceGoal(
  goals: readonly MuscleGoal[],
  next: MuscleGoal,
  today: DayKey,
): { put: MuscleGoal[]; remove: string[] } {
  const put: MuscleGoal[] = [{ ...next, id: newId(), startDay: today, endDay: null }];
  const remove: string[] = [];
  for (const g of goals) {
    if (g.muscle !== next.muscle || g.endDay !== null) continue;
    if (g.startDay >= today) remove.push(g.id);
    else put.push({ ...g, endDay: addDays(today, -1) });
  }
  return { put, remove };
}

/** Weekly sets to aim for, with the bonus for muscles being brought up. */
export function weeklyTarget(goal: MuscleGoal): { min: number; max: number } | null {
  if (goal.setsMin === null || goal.setsMax === null) return null;
  if (!goal.bringUp) return { min: goal.setsMin, max: goal.setsMax };
  // Bringing a muscle up asks for more than the bare minimum, within the same ceiling.
  const base = goal.setsMin === 0 ? GOAL_DEFAULTS[goal.type].setsMin ?? 0 : goal.setsMin;
  const min = Math.min(base + BRING_UP_EXTRA_SETS, Math.max(goal.setsMax, base));
  return { min, max: Math.max(goal.setsMax, min) };
}

/** Goal of the muscle an exercise is mainly for. */
export function goalForExercise(
  exercise: LibraryExercise,
  goals: Record<Muscle, MuscleGoal>,
): MuscleGoal | null {
  const m = mainMuscle(exercise.muscles);
  return m ? goals[m] : null;
}

/** Rest after a set: the exercise's own setting first, then the goal's. */
export function restSecondsFor(
  exercise: Exercise,
  goals: Record<Muscle, MuscleGoal>,
  itemRestSec: number | null = null,
): number {
  if (itemRestSec !== null) return itemRestSec;
  if (exercise.restSec !== null) return exercise.restSec;
  if (exercise.metric === 'cardio') return 0;
  const goal = goalForExercise(exercise, goals);
  if (!goal) return GOAL_DEFAULTS.general.restSec;
  return exercise.compound ? goal.restSec : Math.max(60, goal.restSec - 30);
}

/** Sensible sets and reps when adding an exercise to a routine. */
export function newRoutineItem(
  exercise: Exercise,
  goals: Record<Muscle, MuscleGoal>,
): RoutineItem {
  const type = goalForExercise(exercise, goals)?.type ?? 'general';
  const base = {
    id: newId(),
    exerciseId: exercise.id,
    seconds: null,
    targetRpe: null,
    restSec: null,
    method: null,
    note: '',
  };
  if (exercise.metric === 'cardio') return { ...base, sets: 1, repMin: null, repMax: null, seconds: 600 };
  if (exercise.metric === 'time') return { ...base, sets: 3, repMin: null, repMax: null, seconds: 30 };
  const preset = NEW_ITEM[type === 'rehab' ? 'general' : type];
  return { ...base, ...(exercise.compound ? preset.compound : preset.isolation) };
}

export function regionGoalType(goals: Record<Muscle, MuscleGoal>, region: Region): GoalType | 'mixed' {
  const types = new Set(MUSCLES.filter((m) => MUSCLE_REGION[m] === region).map((m) => goals[m].type));
  return types.size === 1 ? ([...types][0] as GoalType) : 'mixed';
}
