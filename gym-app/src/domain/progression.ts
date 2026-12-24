import {
  ADD_WEIGHT_MAX_RPE,
  DELOAD_FRACTION,
  E1RM_MAX_REPS,
  LAYOFF_DAYS,
  SECONDS_STEP,
  STALL_SESSIONS,
} from './defaults';
import { daysBetween, formatDay } from './dates';
import { averageRpe, effortText } from './effort';
import { mainRegion } from './muscles';
import { loadCeiling, NO_RULES, type ExerciseRules } from './rehab';
import { countsForProgress, fullSets, mainWeight, sessionsForSide } from './sessions';
import { estimateOneRepMax, expectedReps } from './strength';
import type {
  DayKey,
  EffortScale,
  Exercise,
  ExerciseSession,
  ProgressionMethod,
  SetTarget,
  SetValues,
  Side,
  Suggestion,
  SuggestionKind,
  Units,
  WorkoutSet,
} from './types';
import { formatClock, formatWeight, heavier, KG_PER_LB, sameWeight } from './units';

/**
 * What to lift next time, always with the reason.
 *
 * Rep range (for size): stay at a weight until every set reaches the top of
 * the range without going all out, then add a small step.
 * Linear (for strength): add a step whenever every set hits its reps; back off
 * after two misses in a row.
 */

export interface ProgressionInput {
  exercise: Exercise;
  target: SetTarget;
  method: ProgressionMethod;
  /** Finished sessions of this exercise, newest first. */
  history: readonly ExerciseSession[];
  today: DayKey;
  units: Units;
  effortScale: EffortScale;
  rules?: ExerciseRules;
  /** Work it out for one side only, when left and right are logged apart. */
  side?: Side | null;
}

/** Smallest sensible jump for an exercise, in the user's own plates. */
export function incrementFor(exercise: Exercise, units: Units): number {
  if (exercise.incrementKg !== null) return exercise.incrementKg;
  const legs = mainRegion(exercise.muscles) === 'lower';
  if (units === 'imperial') {
    if (exercise.equipment === 'dumbbell' || exercise.equipment === 'kettlebell') return 5 * KG_PER_LB;
    return (legs ? 10 : 5) * KG_PER_LB;
  }
  if (exercise.equipment === 'dumbbell' || exercise.equipment === 'kettlebell') return 2;
  return legs && exercise.equipment !== 'bodyweight' ? 5 : 2.5;
}

/** Whole steps down that land 5 to 10% lower, but always at least one step. */
export function lighterWeight(weightKg: number, stepKg: number): number {
  const steps = Math.max(1, Math.floor((weightKg * DELOAD_FRACTION) / stepKg + 1e-6));
  return Math.max(0, weightKg - steps * stepKg);
}

interface Summary {
  session: ExerciseSession;
  /** Working sets at the main weight or heavier. */
  sets: WorkoutSet[];
  weight: number | null;
  setCount: number;
  lowestReps: number;
  totalReps: number;
  averageReps: number;
  rpe: number | null;
}

function summarise(session: ExerciseSession): Summary | null {
  const working = session.sets.filter(countsForProgress);
  if (working.length === 0) return null;
  const weight = mainWeight(working);
  const sets =
    weight === null ? working : working.filter((s) => s.weightKg !== null && !heavier(weight, s.weightKg));
  const reps = sets.map((s) => s.reps ?? 0);
  const totalReps = reps.reduce((a, b) => a + b, 0);
  return {
    session,
    sets,
    weight,
    setCount: fullSets(sets),
    lowestReps: Math.min(...reps),
    totalReps,
    averageReps: totalReps / reps.length,
    rpe: averageRpe(sets),
  };
}

/** No better than the session before it, by total and by average. */
const notBetter = (newer: Summary, older: Summary): boolean =>
  newer.totalReps <= older.totalReps && newer.averageReps <= older.averageReps;

const sameLoad = (a: Summary, b: Summary): boolean =>
  a.weight === null || b.weight === null ? a.weight === b.weight : sameWeight(a.weight, b.weight);

function list(values: number[]): string {
  return values.length > 1 && values.every((v) => v === values[0])
    ? `${values.length} × ${values[0]}`
    : values.join(', ');
}

export function suggestNext(input: ProgressionInput): Suggestion {
  const { exercise, target, method, today, units, effortScale } = input;
  const rules = input.rules ?? NO_RULES;
  const summaries = sessionsForSide(input.history, input.side ?? null)
    .map(summarise)
    .filter((s): s is Summary => s !== null);
  const last = summaries[0] ?? null;

  const make = (
    kind: SuggestionKind,
    reason: string,
    values: Partial<Pick<Suggestion, 'weightKg' | 'reps' | 'seconds'>> = {},
  ): Suggestion => ({
    kind,
    reason,
    weightKg: values.weightKg ?? null,
    reps: values.reps ?? null,
    seconds: values.seconds ?? null,
    basedOnDay: last?.session.day ?? null,
  });
  const w = (kg: number) => formatWeight(kg, units, true);
  const when = last ? formatDay(last.session.day, 'medium') : '';

  if (rules.blocked !== null) return make('blocked', rules.blocked);

  if (rules.prescription) {
    const p = rules.prescription;
    const load = loadCeiling(rules) ?? last?.weight ?? null;
    const dose =
      p.seconds !== null
        ? `${p.sets} × ${formatClock(p.seconds)}`
        : p.repMax !== null
          ? `${p.sets} × ${p.repMin !== null && p.repMin !== p.repMax ? `${p.repMin}–` : ''}${p.repMax}`
          : `${p.sets} sets`;
    const at = p.loadKg !== null ? ` at ${w(p.loadKg)}` : '';
    const open =
      p.loadKg === null && load !== null
        ? ` No weight in the plan, so this repeats your last one. Ask before going heavier.`
        : '';
    return make('prescribed', `From your rehab plan: ${dose}${at}.${open}`, {
      weightKg: load,
      reps: p.repMax,
      seconds: p.seconds,
    });
  }

  const ceiling = loadCeiling(rules);
  /** Never suggest more than the rehab plan allows. */
  const capped = (s: Suggestion): Suggestion => {
    if (ceiling !== null && s.weightKg !== null && heavier(s.weightKg, ceiling)) {
      return {
        ...s,
        kind: 'capped',
        weightKg: ceiling,
        reason: `Your rehab plan limits this to ${w(ceiling)}, so stay there.`,
      };
    }
    if (rules.maxReps !== null && s.reps !== null && s.reps > rules.maxReps) {
      return { ...s, reps: rules.maxReps };
    }
    return s;
  };

  if (exercise.metric === 'cardio') {
    if (!last) return make('first', 'First time here. Go at an easy pace and note how it felt.');
    const set = last.sets[0];
    return make('repeat', `Last time (${when}) is filled in.`, { seconds: set?.seconds ?? null });
  }

  if (exercise.metric === 'time') return capped(suggestTime(last, target, make, when));

  const goalReps = target.repMax ?? target.repMin;
  if (!last) {
    const ask =
      exercise.metric === 'reps'
        ? 'First time here. Do what you can with good form and log it.'
        : goalReps !== null
          ? `First time here. Pick a weight you could lift about ${goalReps + 2} times.`
          : 'First time here. Start light and log what you do.';
    return capped(make('first', ask, { reps: goalReps }));
  }

  const lastReps = last.sets.map((s) => s.reps ?? 0);
  const did = last.weight !== null ? `${list(lastReps)} at ${w(last.weight)}` : `${list(lastReps)} reps`;

  if (rules.holdLoad) {
    return capped(
      make(
        'repeat',
        `Last time (${when}): ${did}. Your rehab plan covers this, so stay there until your clinician says you can go up.`,
        { weightKg: last.weight, reps: lastReps[0] ?? null },
      ),
    );
  }
  if (method === 'manual' || goalReps === null) {
    return capped(
      make('repeat', `Last time (${when}): ${did}.`, { weightKg: last.weight, reps: lastReps[0] ?? null }),
    );
  }

  const step = incrementFor(exercise, units);
  const weighted = last.weight !== null && (exercise.metric === 'weightReps' || last.weight !== 0);

  const away = daysBetween(last.session.day, today);
  if (away > LAYOFF_DAYS && weighted && (last.weight as number) > 0) {
    const lighter = lighterWeight(last.weight as number, step);
    return capped(
      make(
        'reduce',
        `It's been ${Math.floor(away / 7)} weeks. Start lighter than your last ${w(last.weight as number)} and build back up.`,
        { weightKg: lighter, reps: goalReps },
      ),
    );
  }

  const enoughSets = last.setCount >= target.sets;
  const allReps = last.lowestReps >= goalReps;
  const effort = last.rpe !== null ? `, average ${effortText(last.rpe, effortScale)}` : '';
  const effortLimit = method === 'linear' ? (target.rpe ?? 10) : ADD_WEIGHT_MAX_RPE;
  const tooHard = last.rpe !== null && last.rpe > effortLimit + 1e-6;

  if (allReps && enoughSets && !tooHard) {
    if (!weighted) {
      return capped(
        make('addReps', `You did ${did} last time (${when}). Add a rep, or a little weight.`, {
          weightKg: last.weight,
          reps: last.lowestReps + 1,
        }),
      );
    }
    const next = (last.weight as number) + step;
    const reps = method === 'linear' ? goalReps : repsAtNewWeight(last, next, target, goalReps);
    return capped(
      make('addWeight', `You did ${did} last time (${when})${effort}. Try ${w(next)}.`, {
        weightKg: next,
        reps,
      }),
    );
  }

  const [, second] = summaries;
  const same = summaries.slice(0, STALL_SESSIONS).filter((s) => sameLoad(s, last));
  const hasRun = same.length === STALL_SESSIONS;

  if (weighted && (last.weight as number) > 0) {
    const missed = (s: Summary) => s.lowestReps < goalReps;
    if (method === 'linear' && second && sameLoad(last, second) && missed(last) && missed(second)) {
      const lighter = lighterWeight(last.weight as number, step);
      return capped(
        make(
          'reduce',
          `You've missed reps at ${w(last.weight as number)} two sessions in a row. Drop to ${w(lighter)} and work back up.`,
          { weightKg: lighter, reps: goalReps },
        ),
      );
    }

    const stalled = hasRun && same.every((s, i) => i === 0 || notBetter(same[i - 1] as Summary, s));
    const harder =
      hasRun &&
      same.every((s, i) => {
        if (i === 0) return s.rpe !== null;
        const newer = same[i - 1] as Summary;
        return s.rpe !== null && newer.rpe !== null && newer.rpe > s.rpe && newer.totalReps <= s.totalReps;
      });
    if (stalled || harder) {
      const lighter = lighterWeight(last.weight as number, step);
      const why = harder
        ? `${w(last.weight as number)} has felt harder three sessions in a row`
        : `No progress at ${w(last.weight as number)} in three sessions`;
      return capped(
        make('deload', `${why}. Take a lighter week at ${w(lighter)}, then come back.`, {
          weightKg: lighter,
          reps: goalReps,
        }),
      );
    }
  }

  if (allReps && enoughSets && tooHard) {
    return capped(
      make(
        'repeat',
        `You got every rep, but it was close to your limit${effort.replace(', average', ':')}. Repeat it before adding weight.`,
        { weightKg: last.weight, reps: goalReps },
      ),
    );
  }
  if (allReps && !enoughSets) {
    return capped(
      make('repeat', `You did ${last.setCount} of ${target.sets} sets last time (${when}). Finish them all before adding weight.`, {
        weightKg: last.weight,
        reps: goalReps,
      }),
    );
  }
  return capped(
    make(
      'addReps',
      method === 'linear'
        ? `You did ${did} last time (${when}). Aim for ${goalReps} on every set.`
        : `You did ${did} last time (${when}). Same weight, one more rep. Add weight once every set hits ${goalReps}.`,
      { weightKg: last.weight, reps: Math.min(goalReps, last.lowestReps + 1) },
    ),
  );
}

function suggestTime(
  last: Summary | null,
  target: SetTarget,
  make: (k: SuggestionKind, r: string, v?: Partial<Suggestion>) => Suggestion,
  when: string,
): Suggestion {
  const goal = target.seconds;
  if (!last) return make('first', 'First time here. Stop when your form slips.', { seconds: goal });
  const held = last.sets.map((s) => s.seconds ?? 0);
  const shortest = Math.min(...held);
  const did = held.map(formatClock).join(', ');
  if (goal === null || (shortest >= goal && last.setCount >= target.sets)) {
    return make('addReps', `You held ${did} last time (${when}). Add ${SECONDS_STEP} seconds.`, {
      weightKg: last.weight,
      seconds: shortest + SECONDS_STEP,
    });
  }
  return make('repeat', `You held ${did} last time (${when}). Aim for ${formatClock(goal)} on every set.`, {
    weightKg: last.weight,
    seconds: goal,
  });
}

/** After adding weight you'll get fewer reps. Estimate how many, within the range. */
function repsAtNewWeight(last: Summary, nextKg: number, target: SetTarget, top: number): number {
  const best = Math.max(
    0,
    ...last.sets.map((s) => estimateOneRepMax(s.weightKg, Math.min(s.reps ?? 0, E1RM_MAX_REPS)) ?? 0),
  );
  const low = target.repMin ?? 1;
  if (best <= 0 || nextKg <= 0) return low;
  return Math.min(top, Math.max(low, expectedReps(best, nextKg)));
}

/**
 * Numbers to pre-fill for each set of the next session. When the plan is "one
 * more rep", only the first set that has room gets it, so ticking every set
 * without looking never claims much more than you did last time.
 */
export function plannedSets(
  suggestion: Suggestion,
  target: SetTarget,
  lastSession: ExerciseSession | null,
): SetValues[] {
  const lastWorking = (lastSession?.sets ?? []).filter(countsForProgress);
  const top = target.repMax;
  // Bodyweight work can go past the top of the range: there's no plate to add.
  const pastTop = top !== null && suggestion.reps !== null && suggestion.reps > top;
  let bonusGiven = false;

  return Array.from({ length: Math.max(1, target.sets) }, (_, i) => {
    let reps = suggestion.reps;
    const before = lastWorking[i] ?? lastWorking[lastWorking.length - 1];
    if (suggestion.kind === 'addReps' && before && before.reps !== null) {
      const room = top === null || pastTop || before.reps < top;
      reps = room && !bonusGiven ? before.reps + 1 : before.reps;
      if (room) bonusGiven = true;
      if (top !== null && !pastTop) reps = Math.min(reps, top);
    }
    return {
      weightKg: suggestion.weightKg,
      reps,
      seconds: suggestion.seconds,
      meters: target.meters,
    };
  });
}
