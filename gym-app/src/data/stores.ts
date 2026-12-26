import { mergeExercises } from '@/domain/exercises';
import { currentGoals } from '@/domain/goals';
import { defaultSettings } from '@/domain/settings';
import type { Exercise, Id, Muscle, MuscleGoal, RehabPlan, Settings, Workout } from '@/domain/types';
import { LIBRARY } from '@/library/exercises';
import { db } from './db';
import { combine, Live, useLive, useLoaded, type Readable } from './live';

/**
 * Everything the screens read. Each store is one shared, live copy of a query:
 * change the database through the functions in this folder and every screen
 * follows by itself.
 */

// ---------------------------------------------- loaded before the first screen

/** Settings saved by an older version get defaults for anything new. */
export const settingsStore = new Live<Settings>(async () => ({
  ...defaultSettings(),
  ...(await db.settings.get('app')),
}));
const customExercises = new Live(async () => await db.exercises.toArray());
const exercisePrefs = new Live(async () => await db.exercisePrefs.toArray());
export const goalRecordsStore = new Live(async () => await db.goals.toArray());
export const plansStore = new Live(async () => {
  const plans = await db.rehabPlans.toArray();
  return plans.sort((a, b) => b.createdAt - a.createdAt);
});
export const routinesStore = new Live(async () => await db.routines.orderBy('order').toArray());
export const activeWorkoutStore = new Live<Workout | null>(async () => {
  const open = await db.workouts.where('status').equals('active').toArray();
  return open.sort((a, b) => b.startedAt - a.startedAt)[0] ?? null;
});

export const bootStores = [
  settingsStore,
  customExercises,
  exercisePrefs,
  goalRecordsStore,
  plansStore,
  routinesStore,
  activeWorkoutStore,
] as const;

/** Built-in and own exercises with the user's changes applied, by id. */
export const exercisesStore: Readable<ReadonlyMap<Id, Exercise>> = combine(
  [customExercises, exercisePrefs],
  (custom, prefs) => mergeExercises(LIBRARY, custom, prefs),
);
/** The goal in force today for every muscle. */
export const goalsStore: Readable<Record<Muscle, MuscleGoal>> = combine(
  [goalRecordsStore],
  currentGoals,
);

// ------------------------------------------ loaded when a screen first asks

/** Finished workouts, newest first. */
export const workoutsStore = new Live(async () => {
  const done = await db.workouts.where('status').equals('done').toArray();
  return done.sort((a, b) => b.startedAt - a.startedAt);
});
/** Oldest first. */
export const measurementsStore = new Live(async () => await db.measurements.orderBy('day').toArray());
/** Photo details with small previews, newest first. The full image is in `photoData`. */
export const photosStore = new Live(async () => {
  const photos = await db.photos.toArray();
  return photos.sort((a, b) => (a.day === b.day ? b.createdAt - a.createdAt : a.day < b.day ? 1 : -1));
});
/** Resting heart rate, HRV and sleep per day, oldest first. */
export const healthDaysStore = new Live(async () => await db.healthDays.orderBy('day').toArray());
/** Oldest first. */
export const checkInsStore = new Live(async () => await db.checkIns.orderBy('day').toArray());
/** Newest first. */
export const flagsStore = new Live(async () => {
  const flags = await db.rehabFlags.toArray();
  return flags.sort((a, b) => b.raisedAt - a.raisedAt);
});
/** Oldest first. */
export const milestonesStore = new Live(async () => await db.milestones.orderBy('day').toArray());
/** Newest first. */
export const reviewsStore = new Live(async () => await db.reviews.orderBy('day').reverse().toArray());
/** Newest first. */
export const auditStore = new Live(async () => await db.audit.orderBy('at').reverse().toArray());

// ------------------------------------------------------------------ hooks

export const useSettings = (): Settings => useLoaded(settingsStore);
export const useExercises = (): ReadonlyMap<Id, Exercise> => useLoaded(exercisesStore);
export const useGoals = (): Record<Muscle, MuscleGoal> => useLoaded(goalsStore);
export const useGoalRecords = (): MuscleGoal[] => useLoaded(goalRecordsStore);
/** Every rehab plan. The rules in domain/rehab.ts skip the ones that aren't active. */
export const usePlans = (): RehabPlan[] => useLoaded(plansStore);
export const useRoutines = () => useLoaded(routinesStore);
/** The workout in progress, or null. */
export const useActiveWorkout = (): Workout | null => useLoaded(activeWorkoutStore);

// These are undefined for a moment the first time they're used.
export const useWorkouts = () => useLive(workoutsStore);
export const useMeasurements = () => useLive(measurementsStore);
export const usePhotos = () => useLive(photosStore);
export const useHealthDays = () => useLive(healthDaysStore);
export const useCheckIns = () => useLive(checkInsStore);
export const useFlags = () => useLive(flagsStore);
export const useMilestones = () => useLive(milestonesStore);
export const useReviews = () => useLive(reviewsStore);
export const useAudit = () => useLive(auditStore);
