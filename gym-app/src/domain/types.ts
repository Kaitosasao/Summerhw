/**
 * The data model. Pure types, no imports from React or the database.
 *
 * Conventions used everywhere:
 *  - Weights are kilograms and lengths are centimetres, whatever the user sees.
 *  - Moments are epoch milliseconds (`Timestamp`).
 *  - Calendar days are local 'YYYY-MM-DD' strings (`DayKey`).
 *  - "Not set" is `null`, never `undefined`, so records survive JSON unchanged.
 */

export type Id = string;
export type DayKey = string;
export type Timestamp = number;

// ---------------------------------------------------------------- muscles

export const MUSCLES = [
  'chest',
  'upperBack',
  'lats',
  'lowerBack',
  'frontDelts',
  'sideDelts',
  'rearDelts',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'obliques',
  'quads',
  'hamstrings',
  'glutes',
  'adductors',
  'abductors',
  'calves',
  'neck',
] as const;
export type Muscle = (typeof MUSCLES)[number];

export type Region = 'upper' | 'core' | 'lower';

/** 1 = trained directly, 0.5 = helps out. Values in between are allowed. */
export type MuscleWeights = Partial<Record<Muscle, number>>;

// -------------------------------------------------------------- exercises

export const EQUIPMENT = [
  'barbell',
  'dumbbell',
  'machine',
  'cable',
  'bodyweight',
  'kettlebell',
  'band',
  'other',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

/**
 * What a set of this exercise records.
 *  - weightReps: weight and reps
 *  - reps: bodyweight reps; weight is optional extra load (negative = assistance)
 *  - time: seconds held; weight optional
 *  - cardio: seconds and/or distance
 */
export type Metric = 'weightReps' | 'reps' | 'time' | 'cardio';

export type BarType = 'olympic' | 'ez' | 'trap';

/** A built-in exercise as it ships with the app. */
export interface LibraryExercise {
  /** Permanent slug. Never change or reuse one: logged sets point at it. */
  id: Id;
  name: string;
  equipment: Equipment;
  metric: Metric;
  compound: boolean;
  /** Done one side at a time. */
  unilateral: boolean;
  muscles: MuscleWeights;
  bar: BarType | null;
  /** Other names people search for, including the names other apps export. */
  aliases: string[];
  /** One short coaching cue. */
  cue: string;
}

/** What the user changed about an exercise. `null` means "use the default". */
export interface ExercisePrefs {
  exerciseId: Id;
  muscles: MuscleWeights | null;
  restSec: number | null;
  incrementKg: number | null;
  barKg: number | null;
  note: string;
  archived: boolean;
  favorite: boolean;
  /** Log the left and right side as separate sets. */
  splitSides: boolean;
  updatedAt: Timestamp;
}

/** An exercise the user made. */
export interface CustomExercise extends LibraryExercise {
  createdAt: Timestamp;
}

/** Library or custom exercise with the user's preferences applied. */
export interface Exercise extends LibraryExercise {
  custom: boolean;
  archived: boolean;
  favorite: boolean;
  restSec: number | null;
  incrementKg: number | null;
  barKg: number | null;
  splitSides: boolean;
  note: string;
}

// --------------------------------------------------------------- workouts

export type SetKind = 'warmup' | 'working' | 'drop';
export type Side = 'left' | 'right';

/** The numbers a set can hold. */
export interface SetValues {
  weightKg: number | null;
  reps: number | null;
  seconds: number | null;
  meters: number | null;
}

export interface SetHeart {
  /** Highest beats per minute around the set. */
  peak: number;
  /** Beats per minute about 60 s after the set, or null if no reading. */
  after60: number | null;
}

export interface WorkoutSet extends SetValues {
  id: Id;
  kind: SetKind;
  /** null = both sides together, or both sides done and logged as one set. */
  side: Side | null;
  /** 5 to 10 in half steps. RIR is stored as 10 - RIR. */
  rpe: number | null;
  /** Target copied in when the set was created, for planned vs actual. */
  planned: (SetValues & { rpe: number | null }) | null;
  /** null = not done yet. */
  completedAt: Timestamp | null;
  /** 0 to 10, asked on rehab exercises. */
  pain: number | null;
  note: string;
  /** Plain-language reasons this set went past a rehab limit. Empty = fine. */
  limitWarnings: string[];
  heart: SetHeart | null;
}

/** What to aim for on an exercise. */
export interface SetTarget {
  sets: number;
  repMin: number | null;
  repMax: number | null;
  seconds: number | null;
  meters: number | null;
  weightKg: number | null;
  rpe: number | null;
}

export type ProgressionMethod = 'repRange' | 'linear' | 'manual';

export type SuggestionKind =
  | 'first'
  | 'addWeight'
  | 'addReps'
  | 'repeat'
  | 'reduce'
  | 'deload'
  | 'capped'
  | 'prescribed'
  | 'blocked';

export interface Suggestion {
  kind: SuggestionKind;
  weightKg: number | null;
  reps: number | null;
  seconds: number | null;
  /** Always says what the suggestion is based on. */
  reason: string;
  /** Day of the session it was worked out from. */
  basedOnDay: DayKey | null;
}

export type SuggestionStatus = 'open' | 'accepted' | 'changed' | 'dismissed';

/** A suggestion as shown in a workout. One per side when sides are split. */
export interface EntrySuggestion extends Suggestion {
  side: Side | null;
  status: SuggestionStatus;
}

export interface WorkoutEntry {
  id: Id;
  exerciseId: Id;
  sets: WorkoutSet[];
  target: SetTarget | null;
  /** Rest after each set for this entry. null = work it out from defaults. */
  restSec: number | null;
  note: string;
  /** Left and right are kept as separate sets. */
  splitSides: boolean;
  suggestions: EntrySuggestion[];
}

export type WorkoutSource = 'app' | 'strong' | 'hevy' | 'health';

export interface RestTimer {
  entryId: Id;
  startedAt: Timestamp;
  endsAt: Timestamp;
}

export interface Workout {
  id: Id;
  name: string;
  status: 'active' | 'done';
  /** Local day the workout counts for. Fixed at start. */
  day: DayKey;
  startedAt: Timestamp;
  endedAt: Timestamp | null;
  routineId: Id | null;
  source: WorkoutSource;
  /** Stable key for imported workouts, so importing twice adds nothing. */
  importKey: string | null;
  note: string;
  entries: WorkoutEntry[];
  /** Pain after the session, 0 to 10. Asked when rehab work was done. */
  painAfter: number | null;
  rest: RestTimer | null;
  /** Kept in step with `entries` for lookups. Written by the data layer. */
  exerciseIds: Id[];
  updatedAt: Timestamp;
}

/** All completed sets of one exercise in one workout. */
export interface ExerciseSession {
  workoutId: Id;
  day: DayKey;
  startedAt: Timestamp;
  sets: WorkoutSet[];
  note: string;
}

// --------------------------------------------------------------- routines

/** 0 = Sunday ... 6 = Saturday, same as Date.getDay(). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface RoutineItem {
  id: Id;
  exerciseId: Id;
  sets: number;
  repMin: number | null;
  repMax: number | null;
  seconds: number | null;
  targetRpe: number | null;
  restSec: number | null;
  /** null = follow the goal of the exercise's main muscle. */
  method: ProgressionMethod | null;
  note: string;
}

export interface Routine {
  id: Id;
  name: string;
  note: string;
  items: RoutineItem[];
  weekdays: Weekday[];
  order: number;
  programId: Id | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** A starter plan that ships with the app; adding it copies its routines. */
export interface Program {
  id: Id;
  name: string;
  summary: string;
  daysPerWeek: number;
  goal: GoalType;
  routines: {
    name: string;
    weekdays: Weekday[];
    items: Omit<RoutineItem, 'id'>[];
  }[];
}

// ------------------------------------------------------------------ goals

export type GoalType = 'hypertrophy' | 'strength' | 'general' | 'rehab';

/**
 * A goal for one muscle, valid from `startDay` until `endDay` (null = current).
 * Changing a goal closes the old record and opens a new one, so charts can
 * show when the plan changed.
 */
export interface MuscleGoal {
  id: Id;
  muscle: Muscle;
  type: GoalType;
  /** Weekly sets. null for rehab: the clinician sets the dose, not the app. */
  setsMin: number | null;
  setsMax: number | null;
  repMin: number | null;
  repMax: number | null;
  method: ProgressionMethod;
  restSec: number;
  /** The user wants this muscle brought up first. */
  bringUp: boolean;
  startDay: DayKey;
  endDay: DayKey | null;
}

// ------------------------------------------------------------------- body

export const MEASUREMENT_KINDS = [
  'weight',
  'bodyFat',
  'waist',
  'chest',
  'shoulders',
  'hips',
  'neck',
  'armLeft',
  'armRight',
  'forearmLeft',
  'forearmRight',
  'thighLeft',
  'thighRight',
  'calfLeft',
  'calfRight',
  'custom',
] as const;
export type MeasurementKind = (typeof MEASUREMENT_KINDS)[number];

export interface Measurement {
  id: Id;
  kind: MeasurementKind;
  /** Only for kind 'custom'. */
  customName: string | null;
  day: DayKey;
  /** kg for weight, % for bodyFat, cm for everything else. */
  value: number;
  note: string;
  source: 'manual' | 'google';
  updatedAt: Timestamp;
}

export type PhotoAngle = 'front' | 'side' | 'back' | 'other';

/** Photo details and a small preview. The full image is in `PhotoData`. */
export interface Photo {
  id: Id;
  day: DayKey;
  angle: PhotoAngle;
  note: string;
  /** Muscles the user picked out as lagging when looking at this photo. */
  bringUp: Muscle[];
  width: number;
  height: number;
  mime: string;
  thumb: ArrayBuffer;
  createdAt: Timestamp;
}

export interface PhotoData {
  id: Id;
  bytes: ArrayBuffer;
}

// ----------------------------------------------------------------- health

export interface HealthDay {
  day: DayKey;
  restingHr: number | null;
  /** Overnight HRV (RMSSD) in milliseconds. */
  hrvMs: number | null;
  sleepMin: number | null;
  source: 'google' | 'manual';
  updatedAt: Timestamp;
}

/** Heart rate during one workout, thinned to a sensible number of points. */
export interface WorkoutHeart {
  workoutId: Id;
  /** [milliseconds since the workout started, bpm] */
  points: [number, number][];
  average: number;
  max: number;
  updatedAt: Timestamp;
}

// ------------------------------------------------------------------ rehab

export type LimitType =
  | 'block'
  | 'maxLoad'
  | 'maxReps'
  | 'maxSets'
  | 'maxRange'
  | 'weightBearing'
  | 'note';

/**
 * One limit from the clinician. It targets an exercise or a muscle; if both
 * are null it is a general note for the whole phase.
 */
export interface RehabLimit {
  id: Id;
  type: LimitType;
  exerciseId: Id | null;
  muscle: Muscle | null;
  /** Kilograms for maxLoad, degrees for maxRange, a count for the others. */
  value: number | null;
  note: string;
  createdAt: Timestamp;
}

/** An exercise the clinician asked for. */
export interface RehabPrescription {
  id: Id;
  exerciseId: Id;
  sets: number;
  repMin: number | null;
  repMax: number | null;
  seconds: number | null;
  loadKg: number | null;
  restSec: number | null;
  perWeek: number | null;
  note: string;
  /** Who it came from. The app never adds prescriptions itself. */
  source: 'clinician' | 'user';
}

export interface RehabPhase {
  id: Id;
  name: string;
  startDay: DayKey | null;
  /** Planned end. Reaching it never moves the plan on by itself. */
  endDay: DayKey | null;
  /** Day the user confirmed the clinician approved this phase. */
  approvedOn: DayKey | null;
  /** Pain at or above this (0 to 10) means stop. */
  painStop: number;
  /**
   * The clinician said the user may add weight on their own, within the limits.
   * While false, the app never suggests going heavier on covered muscles.
   */
  selfProgress: boolean;
  note: string;
  limits: RehabLimit[];
  prescriptions: RehabPrescription[];
}

export interface RehabPlan {
  id: Id;
  injury: string;
  /** The side that is recovering, for left/right comparisons. */
  side: Side | null;
  /** Muscles this plan covers. The app holds back on these. */
  muscles: Muscle[];
  surgeryDay: DayKey | null;
  clinicianName: string;
  clinicianContact: string;
  status: 'active' | 'paused' | 'completed';
  nextReviewDay: DayKey | null;
  /** Ordered. The current phase is `currentPhaseId`. */
  phases: RehabPhase[];
  currentPhaseId: Id | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type Severity = 'none' | 'mild' | 'moderate' | 'severe';

export interface CheckIn {
  id: Id;
  planId: Id;
  day: DayKey;
  pain: number | null;
  swelling: Severity | null;
  stiffness: Severity | null;
  givingWay: boolean | null;
  locking: boolean | null;
  newInjury: boolean | null;
  /** 1 to 5 */
  sleepQuality: number | null;
  note: string;
  updatedAt: Timestamp;
}

export type FlagKind =
  | 'givingWay'
  | 'locking'
  | 'severeSwelling'
  | 'risingPain'
  | 'newInjury';

/** A red flag that stays on screen until the user says they acted on it. */
export interface RehabFlag {
  id: Id;
  planId: Id;
  kind: FlagKind;
  day: DayKey;
  detail: string;
  raisedAt: Timestamp;
  /** When the user confirmed they contacted their care team. */
  handledAt: Timestamp | null;
  handledNote: string;
}

export type MilestoneKind =
  | 'extension'
  | 'flexion'
  | 'quadStrength'
  | 'hamstringStrength'
  | 'hop'
  | 'balance'
  | 'custom';

export interface Milestone {
  id: Id;
  planId: Id;
  day: DayKey;
  kind: MilestoneKind;
  customName: string | null;
  unit: string;
  left: number | null;
  right: number | null;
  source: 'clinician' | 'self';
  note: string;
  updatedAt: Timestamp;
}

export interface ClinicianReview {
  id: Id;
  planId: Id;
  day: DayKey;
  summary: string;
  changes: string;
  updatedAt: Timestamp;
}

export interface AuditEntry {
  id: Id;
  planId: Id;
  at: Timestamp;
  actor: 'user' | 'clinician' | 'app';
  /** One sentence: what changed, from what to what. */
  summary: string;
  reason: string;
}

// --------------------------------------------------------------- settings

export type Units = 'metric' | 'imperial';
export type EffortScale = 'rir' | 'rpe';

export interface Settings {
  id: 'app';
  onboardedAt: Timestamp | null;
  units: Units;
  effortScale: EffortScale;
  theme: 'system' | 'light' | 'dark';
  weekStartsOn: 0 | 1;
  /** Weight of the user's normal barbell in kg. */
  barKg: number;
  /** Plate sizes available, in kg, largest first. One entry per size. */
  platesKg: number[];
  /** Sets rated easier than this don't count toward weekly volume. */
  volumeMinRpe: number;
  autoRest: boolean;
  timerSound: boolean;
  keepAwake: boolean;
  /** Minutes without a set before asking whether the workout is over. */
  idleMinutes: number;
  rehabEnabled: boolean;
  lastBackupAt: Timestamp | null;
  googleClientId: string;
  lastHealthSyncAt: Timestamp | null;
}

/** What the user did with a suggestion. Written when a workout is finished. */
export interface SuggestionLogEntry extends EntrySuggestion {
  id: Id;
  at: Timestamp;
  workoutId: Id;
  exerciseId: Id;
}
