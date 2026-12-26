import { Dexie, type Table } from 'dexie';
import { DB_NAME } from '@/config';
import type {
  AuditEntry,
  CheckIn,
  ClinicianReview,
  CustomExercise,
  DayKey,
  ExercisePrefs,
  HealthDay,
  Id,
  Measurement,
  Milestone,
  MuscleGoal,
  Photo,
  PhotoData,
  RehabFlag,
  RehabPlan,
  Routine,
  Settings,
  SuggestionLogEntry,
  Workout,
  WorkoutHeart,
} from '@/domain/types';

/**
 * The phone's own database (IndexedDB). Everything the user logs is here and
 * nowhere else, so these rules matter:
 *
 *  - Never mark a secondary index unique ('&'). On iPhones before iOS 27.3 a
 *    clash on one deletes the record instead of refusing the write.
 *  - Never edit a version that has shipped. Add a new version() with an
 *    upgrade() below it instead.
 */
export class GymDatabase extends Dexie {
  workouts!: Table<Workout, Id>;
  routines!: Table<Routine, Id>;
  exercises!: Table<CustomExercise, Id>;
  exercisePrefs!: Table<ExercisePrefs, Id>;
  goals!: Table<MuscleGoal, Id>;
  measurements!: Table<Measurement, Id>;
  photos!: Table<Photo, Id>;
  photoData!: Table<PhotoData, Id>;
  healthDays!: Table<HealthDay, DayKey>;
  workoutHearts!: Table<WorkoutHeart, Id>;
  rehabPlans!: Table<RehabPlan, Id>;
  checkIns!: Table<CheckIn, Id>;
  rehabFlags!: Table<RehabFlag, Id>;
  milestones!: Table<Milestone, Id>;
  reviews!: Table<ClinicianReview, Id>;
  audit!: Table<AuditEntry, Id>;
  settings!: Table<Settings, 'app'>;
  suggestionLog!: Table<SuggestionLogEntry, Id>;

  constructor(name: string = DB_NAME) {
    // No cache: what's on screen is always what was really saved.
    super(name, { cache: 'disabled' });
    this.version(1).stores({
      workouts: 'id, status, day, startedAt, routineId, importKey, *exerciseIds',
      routines: 'id, order',
      exercises: 'id',
      exercisePrefs: 'exerciseId',
      goals: 'id, muscle',
      measurements: 'id, kind, day',
      photos: 'id, day',
      photoData: 'id',
      healthDays: 'day',
      workoutHearts: 'workoutId',
      rehabPlans: 'id, status',
      checkIns: 'id, planId, day',
      rehabFlags: 'id, planId',
      milestones: 'id, planId, day',
      reviews: 'id, planId, day',
      audit: 'id, planId, at',
      settings: 'id',
      suggestionLog: 'id, exerciseId, at',
    });
  }
}

export const db = new GymDatabase();

/** Names of all tables, in the order they're written to a backup. */
export const TABLE_NAMES = [
  'settings',
  'exercises',
  'exercisePrefs',
  'goals',
  'routines',
  'workouts',
  'workoutHearts',
  'suggestionLog',
  'measurements',
  'photos',
  'photoData',
  'healthDays',
  'rehabPlans',
  'checkIns',
  'rehabFlags',
  'milestones',
  'reviews',
  'audit',
] as const;
export type TableName = (typeof TABLE_NAMES)[number];

/**
 * iPhones sometimes drop the connection to the database after the app has been
 * in the background for a while. Everything then fails until it's reopened.
 */
export function isConnectionLost(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { name = '', message = '', inner } = error as { name?: string; message?: string; inner?: unknown };
  if (name === 'DatabaseClosedError' || name === 'InvalidStateError') return true;
  if (/connection to indexed database|connection is closing|without an in-progress transaction/i.test(message)) {
    return true;
  }
  return inner !== undefined && inner !== error && isConnectionLost(inner);
}

/** Counts how often the connection was replaced, so nobody replaces a fresh one. */
let generation = 0;
let reopening: Promise<void> | null = null;
const afterReopen = new Set<() => void>();

export function onReopen(listener: () => void): void {
  afterReopen.add(listener);
}

/** Close and open again. Calls that overlap share one attempt. */
export function reopen(): Promise<void> {
  reopening ??= (async () => {
    db.close({ disableAutoOpen: false });
    await db.open();
    generation += 1;
    afterReopen.forEach((l) => l());
  })().finally(() => {
    reopening = null;
  });
  return reopening;
}

/**
 * Run something against the database. If the connection was lost, reopen it
 * and try once more: a transaction either happened completely or not at all.
 */
export async function withDatabase<T>(run: () => PromiseLike<T>): Promise<T> {
  const before = generation;
  try {
    return await run();
  } catch (error) {
    if (!isConnectionLost(error)) throw error;
    if (generation === before) await reopen();
    return await run();
  }
}

const ANSWER_WITHIN_MS = 2500;

/**
 * Check that the database still answers, and reopen it if not. Meant for when
 * the app comes back from the background.
 */
export async function checkConnection(): Promise<void> {
  const before = generation;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const silence = new Promise<'silent'>((resolve) => {
    timer = setTimeout(() => resolve('silent'), ANSWER_WITHIN_MS);
  });
  try {
    const answer = await Promise.race([withDatabase(() => db.settings.count()), silence]);
    if (answer === 'silent' && generation === before) await reopen();
  } finally {
    clearTimeout(timer);
  }
}
