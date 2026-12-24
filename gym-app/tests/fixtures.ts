import { defaultSettings } from '@/domain/settings';
import { currentGoals, makeGoal } from '@/domain/goals';
import { newSet, type TrainingContext } from '@/domain/workoutOps';
import type {
  CheckIn,
  Exercise,
  GoalType,
  Muscle,
  RehabPhase,
  RehabPlan,
  Routine,
  RoutineItem,
  SetKind,
  Side,
  Workout,
  WorkoutEntry,
  WorkoutSet,
} from '@/domain/types';
import { dayKey, timestampAt } from '@/domain/dates';

let counter = 0;
const id = (prefix: string) => `${prefix}-${(counter += 1)}`;

export function exercise(over: Partial<Exercise> = {}): Exercise {
  return {
    id: 'bench',
    name: 'Bench press',
    equipment: 'barbell',
    metric: 'weightReps',
    compound: true,
    unilateral: false,
    muscles: { chest: 1, triceps: 0.5, frontDelts: 0.5 },
    bar: 'olympic',
    aliases: [],
    cue: '',
    custom: false,
    archived: false,
    favorite: false,
    restSec: null,
    incrementKg: null,
    barKg: null,
    splitSides: false,
    note: '',
    ...over,
  };
}

export const BENCH = exercise();
export const SQUAT = exercise({
  id: 'squat',
  name: 'Squat',
  muscles: { quads: 1, glutes: 0.5, adductors: 0.5, lowerBack: 0.5 },
});
export const CURL = exercise({
  id: 'curl',
  name: 'Dumbbell curl',
  equipment: 'dumbbell',
  compound: false,
  bar: null,
  muscles: { biceps: 1, forearms: 0.5 },
});
export const PULLUP = exercise({
  id: 'pullup',
  name: 'Pull-up',
  equipment: 'bodyweight',
  metric: 'reps',
  bar: null,
  muscles: { lats: 1, biceps: 0.5 },
});
export const PLANK = exercise({
  id: 'plank',
  name: 'Plank',
  equipment: 'bodyweight',
  metric: 'time',
  compound: false,
  bar: null,
  muscles: { abs: 1, obliques: 0.5 },
});
export const LEG_EXT = exercise({
  id: 'leg-ext',
  name: 'Leg extension',
  equipment: 'machine',
  compound: false,
  unilateral: true,
  bar: null,
  muscles: { quads: 1 },
});
export const ALL = [BENCH, SQUAT, CURL, PULLUP, PLANK, LEG_EXT];

export function set(
  weightKg: number | null,
  reps: number | null,
  over: Partial<WorkoutSet> & { kind?: SetKind; side?: Side | null } = {},
): WorkoutSet {
  return { ...newSet(), completedAt: 1, weightKg, reps, ...over };
}

export function entry(exerciseId: string, sets: WorkoutSet[], over: Partial<WorkoutEntry> = {}): WorkoutEntry {
  return {
    id: id('entry'),
    exerciseId,
    sets,
    target: null,
    restSec: null,
    note: '',
    splitSides: false,
    suggestions: [],
    ...over,
  };
}

/** A finished workout at 18:00 on `day`. */
export function workout(day: string, entries: WorkoutEntry[], over: Partial<Workout> = {}): Workout {
  const startedAt = timestampAt(day, '18:00');
  return {
    id: id('workout'),
    name: 'Workout',
    status: 'done',
    day,
    startedAt,
    endedAt: startedAt + 60 * 60_000,
    routineId: null,
    source: 'app',
    importKey: null,
    note: '',
    entries,
    painAfter: null,
    rest: null,
    exerciseIds: [...new Set(entries.map((e) => e.exerciseId))],
    updatedAt: startedAt,
    ...over,
  };
}

export function item(over: Partial<RoutineItem> = {}): RoutineItem {
  return {
    id: id('item'),
    exerciseId: 'bench',
    sets: 3,
    repMin: 8,
    repMax: 12,
    seconds: null,
    targetRpe: null,
    restSec: null,
    method: null,
    note: '',
    ...over,
  };
}

export function routine(over: Partial<Routine> = {}): Routine {
  return {
    id: id('routine'),
    name: 'Push',
    note: '',
    items: [item()],
    weekdays: [],
    order: 0,
    programId: null,
    createdAt: 0,
    updatedAt: 0,
    ...over,
  };
}

export function phase(over: Partial<RehabPhase> = {}): RehabPhase {
  return {
    id: id('phase'),
    name: 'Phase 1',
    startDay: '2026-01-01',
    endDay: null,
    approvedOn: '2026-01-01',
    painStop: 4,
    selfProgress: false,
    note: '',
    limits: [],
    prescriptions: [],
    ...over,
  };
}

export function plan(over: Partial<RehabPlan> = {}): RehabPlan {
  const phases = over.phases ?? [phase()];
  return {
    id: id('plan'),
    injury: 'Test injury',
    side: 'left',
    muscles: [],
    surgeryDay: null,
    clinicianName: '',
    clinicianContact: '',
    status: 'active',
    nextReviewDay: null,
    currentPhaseId: phases[0]?.id ?? null,
    createdAt: 0,
    updatedAt: 0,
    ...over,
    phases,
  };
}

export function checkIn(day: string, over: Partial<CheckIn> = {}): CheckIn {
  return {
    id: id('checkin'),
    planId: 'p',
    day,
    pain: null,
    swelling: null,
    stiffness: null,
    givingWay: null,
    locking: null,
    newInjury: null,
    sleepQuality: null,
    note: '',
    updatedAt: 0,
    ...over,
  };
}

export function context(over: Partial<TrainingContext> & { goalType?: GoalType; muscles?: Muscle[] } = {}): TrainingContext {
  const { goalType, muscles = [], ...rest } = over;
  const goals = goalType ? muscles.map((m) => makeGoal(m, goalType, '2026-01-01')) : [];
  return {
    exercises: new Map(ALL.map((e) => [e.id, e])),
    goals: currentGoals(goals),
    plans: [],
    settings: defaultSettings('en-GB'),
    history: [],
    today: dayKey(timestampAt('2026-02-01', '12:00')),
    ...rest,
  };
}
