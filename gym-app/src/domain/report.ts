import { flatMeasurements, MEASURED_MUSCLES } from './attention';
import { addDays, addMonths, daysBetween, firstDayOfMonth, formatMonth, lastDayOfMonth } from './dates';
import { exerciseOr } from './exercises';
import { goalOn, makeGoal, weeklyTarget } from './goals';
import { mainMuscle, MUSCLE_NAMES } from './muscles';
import { rulesForExercise } from './rehab';
import { countDoneSets, sessionsFor, workoutMinutes, workoutVolumeLoad } from './sessions';
import { bestOneRepMax } from './strength';
import {
  MUSCLES,
  type DayKey,
  type Exercise,
  type ExerciseSession,
  type Id,
  type Measurement,
  type Muscle,
  type MuscleGoal,
  type RehabPlan,
  type Units,
  type Workout,
} from './types';
import { formatNumber, kgToDisplay, weightUnit } from './units';
import { volumeByMuscle, volumeStatus, workoutsBetween, type VolumeStatus } from './volume';

/** What a month of training looked like. Every line carries the numbers it's based on. */

export interface MonthTotals {
  workouts: number;
  minutes: number;
  sets: number;
  loadKg: number;
}

export interface ExerciseChange {
  exerciseId: Id;
  name: string;
  /** Best of this month against the best of the two months before. */
  percent: number;
  from: string;
  to: string;
  sessions: number;
}

export interface MuscleMonth {
  muscle: Muscle;
  perWeek: number;
  target: { min: number; max: number } | null;
  status: VolumeStatus;
}

export interface ReportSuggestion {
  text: string;
  /** The numbers behind it. */
  source: string;
  to: string;
}

export interface MonthReport {
  totals: MonthTotals;
  before: MonthTotals;
  /** The month so far is compared with as many days of the month before. */
  partial: boolean;
  improved: ExerciseChange[];
  held: ExerciseChange[];
  dropped: ExerciseChange[];
  muscles: MuscleMonth[];
  suggestions: ReportSuggestion[];
}

export interface ReportInput {
  /** "2026-12" */
  month: string;
  today: DayKey;
  workouts: readonly Workout[];
  exercises: ReadonlyMap<Id, Exercise>;
  goals: readonly MuscleGoal[];
  measurements: readonly Measurement[];
  plans: readonly RehabPlan[];
  minRpe: number;
  units: Units;
}

/** Changes smaller than this are daily noise. */
const REAL_CHANGE = 1.5;
/** A lift needs this many sessions in the month before "not moving" means anything. */
const MIN_SESSIONS = 3;

function totals(workouts: readonly Workout[]): MonthTotals {
  return {
    workouts: workouts.length,
    minutes: Math.round(workouts.reduce((n, w) => n + workoutMinutes(w), 0)),
    sets: workouts.reduce((n, w) => n + countDoneSets(w), 0),
    loadKg: workouts.reduce((n, w) => n + workoutVolumeLoad(w), 0),
  };
}

/** The one number that says how strong an exercise was: estimated max, reps or time. */
function best(sessions: readonly ExerciseSession[], e: Exercise): number | null {
  const sets = sessions.flatMap((s) => s.sets).filter((s) => s.kind !== 'warmup' && s.limitWarnings.length === 0);
  if (e.metric === 'weightReps') return bestOneRepMax(sets)?.value ?? null;
  // Extra weight would make a comparison of reps unfair.
  if (e.metric === 'reps' && sets.some((s) => (s.weightKg ?? 0) !== 0)) return null;
  const values = sets.map((s) => (e.metric === 'reps' ? s.reps : e.metric === 'time' ? s.seconds : null));
  const known = values.filter((v): v is number => v !== null && v > 0);
  return known.length > 0 ? Math.max(...known) : null;
}

export function monthReport(input: ReportInput): MonthReport {
  const { month, today, exercises, plans, units } = input;
  const first = firstDayOfMonth(month);
  const end = lastDayOfMonth(month);
  const last = end < today ? end : today;
  const partial = end > today;
  const length = daysBetween(first, last) + 1;
  const during = workoutsBetween(input.workouts, first, last);

  const prev = addMonths(month, -1);
  const prevFirst = firstDayOfMonth(prev);
  const prevEnd = lastDayOfMonth(prev);
  const prevLast = partial && addDays(prevFirst, length - 1) < prevEnd ? addDays(prevFirst, length - 1) : prevEnd;
  const compareFrom = firstDayOfMonth(addMonths(month, -2));
  const earlier = workoutsBetween(input.workouts, compareFrom, addDays(first, -1));

  const goals = Object.fromEntries(
    MUSCLES.map((m) => [m, goalOn(input.goals, m, last) ?? makeGoal(m, 'general', first)]),
  ) as Record<Muscle, MuscleGoal>;

  const improved: ExerciseChange[] = [];
  const held: ExerciseChange[] = [];
  const dropped: ExerciseChange[] = [];
  for (const id of new Set(during.flatMap((w) => w.exerciseIds))) {
    const e = exerciseOr(exercises, id);
    const main = mainMuscle(e.muscles);
    const rules = rulesForExercise(e, plans);
    // In rehab the clinician decides how fast things go up; that's not a stall.
    if (rules.blocked !== null || rules.holdLoad || (main && goals[main].type === 'rehab')) continue;
    const sessions = sessionsFor(id, during);
    const now = best(sessions, e);
    const then = best(sessionsFor(id, earlier), e);
    if (now === null || then === null) continue;
    const show = (v: number) =>
      e.metric === 'weightReps'
        ? `${formatNumber(kgToDisplay(v, units), 1)} ${weightUnit(units)}`
        : e.metric === 'reps' ? `${v} reps` : `${v} s`;
    const percent = ((now - then) / then) * 100;
    const change: ExerciseChange = { exerciseId: id, name: e.name, percent, from: show(then), to: show(now), sessions: sessions.length };
    if (percent >= REAL_CHANGE) improved.push(change);
    else if (sessions.length >= MIN_SESSIONS) (percent <= -REAL_CHANGE * 2 ? dropped : held).push(change);
  }
  improved.sort((a, b) => b.percent - a.percent);
  dropped.sort((a, b) => a.percent - b.percent);
  held.sort((a, b) => b.sessions - a.sessions);

  const volume = volumeByMuscle(during, exercises, input.minRpe);
  const muscles = MUSCLES.map((muscle): MuscleMonth => {
    const perWeek = (volume[muscle].total * 7) / length;
    const target = weeklyTarget(goals[muscle]);
    return { muscle, perWeek, target, status: volumeStatus(perWeek, target) };
  });

  const suggestions: ReportSuggestion[] = [];
  // A few days say nothing about a month.
  if (during.length > 0 && length >= 14) {
    const flat = flatMeasurements(input.measurements.filter((m) => m.day <= last), last);
    const short = muscles
      .filter((m) => m.status === 'under' && goals[m.muscle].type !== 'rehab')
      .map((m) => {
        const min = (m.target as { min: number }).min;
        const stuck = goals[m.muscle].type === 'hypertrophy' && flat.some((f) => MEASURED_MUSCLES[f.kind]?.includes(m.muscle));
        return { ...m, min, stuck, weight: (min - m.perWeek) / Math.max(1, min) + (goals[m.muscle].bringUp ? 1 : 0) + (stuck ? 0.25 : 0) };
      })
      .sort((a, b) => b.weight - a.weight);
    for (const m of short.slice(0, 3)) {
      const more = Math.max(1, Math.round(m.min - m.perWeek));
      suggestions.push({
        text: `Add about ${more} ${more === 1 ? 'set' : 'sets'} a week for ${MUSCLE_NAMES[m.muscle].toLowerCase()}.`,
        source: `You averaged ${formatNumber(m.perWeek, 1)} sets a week. Your goal starts at ${m.min}.${m.stuck ? ' The tape measure hasn’t clearly changed either.' : ''}`,
        to: `/progress/muscles/${m.muscle}`,
      });
    }
    for (const c of [...dropped, ...held].slice(0, 2)) {
      const main = mainMuscle(exerciseOr(exercises, c.exerciseId).muscles);
      const enough = main !== null && muscles.find((m) => m.muscle === main)?.status !== 'under';
      suggestions.push({
        text: enough
          ? `Try a lighter week or a different rep range for ${c.name}.`
          : `${c.name} may need more sets for ${main ? MUSCLE_NAMES[main].toLowerCase() : 'the muscles it trains'}, or more rest between hard days.`,
        source: `${c.sessions} sessions. Best was ${c.to}, against ${c.from} in the two months before.`,
        to: `/exercises/${c.exerciseId}`,
      });
    }
    for (const m of muscles.filter((x) => x.status === 'over').slice(0, 1)) {
      suggestions.push({
        text: `You can probably do fewer sets for ${MUSCLE_NAMES[m.muscle].toLowerCase()} and use the time elsewhere.`,
        source: `You averaged ${formatNumber(m.perWeek, 1)} sets a week. Your goal ends at ${m.target?.max}.`,
        to: `/progress/muscles/${m.muscle}`,
      });
    }
  }

  return {
    totals: totals(during),
    before: totals(workoutsBetween(input.workouts, prevFirst, prevLast)),
    partial, improved, held, dropped, muscles, suggestions,
  };
}

/** Months with workouts, newest first. The current month is always there. */
export function monthsWithWorkouts(workouts: readonly Workout[], today: DayKey): { value: string; label: string }[] {
  const months = new Set([today.slice(0, 7), ...workouts.map((w) => w.day.slice(0, 7))]);
  return [...months].sort().reverse().map((value) => ({ value, label: formatMonth(value) }));
}
