import type { GoalType, ProgressionMethod } from './types';

/**
 * Every tunable training number in one place. These are starting points the
 * user can change in the app, not rules. Sources are listed in DECISIONS.md.
 */

export interface GoalDefaults {
  label: string;
  short: string;
  description: string;
  setsMin: number | null;
  setsMax: number | null;
  repMin: number | null;
  repMax: number | null;
  method: ProgressionMethod;
  restSec: number;
}

export const GOAL_DEFAULTS: Record<GoalType, GoalDefaults> = {
  hypertrophy: {
    label: 'Bigger muscles',
    short: 'Size',
    description: 'More weekly sets, medium reps, close to failure.',
    setsMin: 10,
    setsMax: 20,
    repMin: 6,
    repMax: 15,
    method: 'repRange',
    restSec: 120,
  },
  strength: {
    label: 'Strength',
    short: 'Strength',
    description: 'Heavier weights, low reps, long rests.',
    setsMin: 6,
    setsMax: 12,
    repMin: 1,
    repMax: 5,
    method: 'linear',
    restSec: 180,
  },
  general: {
    label: 'General fitness',
    short: 'General',
    description: 'A steady amount of everything.',
    setsMin: 8,
    setsMax: 12,
    repMin: 8,
    repMax: 12,
    method: 'repRange',
    restSec: 90,
  },
  rehab: {
    label: 'Rehab',
    short: 'Rehab',
    description: 'Your clinician sets the dose. The app only tracks it.',
    setsMin: null,
    setsMax: null,
    repMin: null,
    repMax: null,
    method: 'manual',
    restSec: 60,
  },
};

/** Sets and reps for a new routine item, by goal and type of lift. */
export const NEW_ITEM: Record<
  Exclude<GoalType, 'rehab'>,
  { compound: { sets: number; repMin: number; repMax: number }; isolation: { sets: number; repMin: number; repMax: number } }
> = {
  hypertrophy: {
    compound: { sets: 3, repMin: 6, repMax: 10 },
    isolation: { sets: 3, repMin: 10, repMax: 15 },
  },
  strength: {
    compound: { sets: 3, repMin: 5, repMax: 5 },
    isolation: { sets: 3, repMin: 6, repMax: 8 },
  },
  general: {
    compound: { sets: 3, repMin: 8, repMax: 12 },
    isolation: { sets: 3, repMin: 8, repMax: 12 },
  },
};

/** Extra weekly sets aimed for when the user marks a muscle to bring up. */
export const BRING_UP_EXTRA_SETS = 4;

/** Estimates from more reps than this are too loose to show. Five or fewer is best. */
export const E1RM_MAX_REPS = 10;

/** Above this average RPE, repeat the weight even if all reps were done. */
export const ADD_WEIGHT_MAX_RPE = 9;

/** Cut for a deload or after missing twice. Landing between 5% and 10%. */
export const DELOAD_FRACTION = 0.1;

/** Sessions without progress before suggesting a lighter week. */
export const STALL_SESSIONS = 3;

/** After this many days away, suggest starting lighter. */
export const LAYOFF_DAYS = 28;

/**
 * How far a tape measurement must move before it's more than measuring error,
 * and how long to wait before calling it flat. Arms change faster and measure
 * more reliably than legs.
 */
export const TAPE = {
  arm: { realChangeCm: 0.6, windowDays: 70 },
  leg: { realChangeCm: 1.3, windowDays: 98 },
  torso: { realChangeCm: 1.3, windowDays: 84 },
} as const;

export const SECONDS_STEP = 5;

/** Readiness: days of history to compare with, and how many must have data. */
export const BASELINE_DAYS = 28;
export const BASELINE_MIN_DAYS = 10;

/** Pain level that means "stop" until the user enters their clinician's number. */
export const PAIN_STOP_DEFAULT = 4;

/** Days in a row pain has to climb before it counts as a red flag. */
export const RISING_PAIN_DAYS = 3;
