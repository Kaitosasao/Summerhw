import { PAIN_STOP_DEFAULT, RISING_PAIN_DAYS } from './defaults';
import { addDays } from './dates';
import { helperMuscles, mainMuscle, directMuscles, MUSCLE_NAMES } from './muscles';
import type {
  CheckIn,
  DayKey,
  FlagKind,
  Id,
  LibraryExercise,
  Milestone,
  MilestoneKind,
  RehabLimit,
  RehabPhase,
  RehabPlan,
  RehabPrescription,
  SetValues,
  Side,
  Units,
} from './types';
import { formatNumber, formatWeight, heavier } from './units';

/**
 * Rehab rules. The app records, reminds and warns. It never decides:
 *  - limits only come from what the user typed in from their clinician,
 *  - the plan never moves to the next phase on its own,
 *  - when something is unclear, the stricter reading wins.
 */

/** The phase whose limits apply now. Falls back to the first phase. */
export function currentPhase(plan: RehabPlan): RehabPhase | null {
  return plan.phases.find((p) => p.id === plan.currentPhaseId) ?? plan.phases[0] ?? null;
}

export function nextPhase(plan: RehabPlan): RehabPhase | null {
  const now = currentPhase(plan);
  if (!now) return null;
  return plan.phases[plan.phases.indexOf(now) + 1] ?? null;
}

export function isPhaseOverdue(phase: RehabPhase, today: DayKey): boolean {
  return phase.endDay !== null && phase.endDay < today;
}

export interface ExerciseRules {
  /** Reason the exercise is off limits, or null if it's allowed. */
  blocked: string | null;
  maxLoadKg: number | null;
  maxReps: number | null;
  maxSets: number | null;
  maxRangeDeg: number | null;
  /** Clinician's notes that apply to this exercise. */
  notes: string[];
  /** The exercise also uses a limited muscle, just not as its main job. */
  cautions: string[];
  prescription: RehabPrescription | null;
  /**
   * The exercise trains a muscle the plan covers and the clinician hasn't said
   * the user may add weight alone. The app then repeats, never increases.
   */
  holdLoad: boolean;
  /** Stop level for pain (0 to 10); null when this exercise isn't rehab related. */
  painStop: number | null;
}

export const NO_RULES: ExerciseRules = Object.freeze({
  blocked: null,
  maxLoadKg: null,
  maxReps: null,
  maxSets: null,
  maxRangeDeg: null,
  notes: [],
  cautions: [],
  prescription: null,
  holdLoad: false,
  painStop: null,
}) as ExerciseRules;

const tighter = (a: number | null, b: number | null): number | null =>
  a === null ? b : b === null ? a : Math.min(a, b);

/**
 * What the active rehab plans say about one exercise. Limits aimed at a muscle
 * apply to exercises that train it directly; if it only helps out, the user
 * gets a caution instead, because the app can't judge that for them.
 */
export function rulesForExercise(
  exercise: LibraryExercise,
  plans: readonly RehabPlan[],
): ExerciseRules {
  const rules: ExerciseRules = { ...NO_RULES, notes: [], cautions: [] };
  let related = false;

  for (const plan of plans) {
    if (plan.status !== 'active') continue;
    const phase = currentPhase(plan);
    if (!phase) continue;
    let relatedHere = false;

    const direct = new Set([...directMuscles(exercise.muscles), mainMuscle(exercise.muscles)]);
    const helpers = new Set(helperMuscles(exercise.muscles).filter((m) => !direct.has(m)));

    for (const limit of phase.limits) {
      const hits =
        limit.exerciseId === exercise.id ||
        (limit.exerciseId === null && limit.muscle !== null && direct.has(limit.muscle));
      if (hits) {
        relatedHere = true;
        const value = limit.value;
        if (limit.type === 'block') {
          const why = limit.note.trim();
          rules.blocked = why || 'Your rehab plan blocks this for now.';
        } else if (limit.type === 'maxLoad') rules.maxLoadKg = tighter(rules.maxLoadKg, value);
        else if (limit.type === 'maxReps') rules.maxReps = tighter(rules.maxReps, value);
        else if (limit.type === 'maxSets') rules.maxSets = tighter(rules.maxSets, value);
        else if (limit.type === 'maxRange') rules.maxRangeDeg = tighter(rules.maxRangeDeg, value);
        if (limit.type !== 'block' && limit.note.trim()) rules.notes.push(limit.note.trim());
      } else if (
        limit.type !== 'note' &&
        limit.exerciseId === null &&
        limit.muscle !== null &&
        helpers.has(limit.muscle)
      ) {
        relatedHere = true;
        rules.cautions.push(
          `Also works your ${MUSCLE_NAMES[limit.muscle].toLowerCase()}, which your plan limits. Ask your clinician before doing it.`,
        );
      }
    }

    const prescription = phase.prescriptions.find((p) => p.exerciseId === exercise.id) ?? null;
    if (prescription) {
      relatedHere = true;
      // Limits apply from the moment they're typed in. Exercises only count as
      // prescribed once the user confirms the clinician approved the phase.
      if (phase.approvedOn !== null) rules.prescription ??= prescription;
      else {
        rules.notes.push('This phase isn’t confirmed by your clinician yet.');
        rules.holdLoad = true;
      }
    }
    if (plan.muscles.some((m) => direct.has(m))) {
      relatedHere = true;
      if (!phase.selfProgress || phase.approvedOn === null) rules.holdLoad = true;
    }
    if (relatedHere) {
      related = true;
      rules.painStop = tighter(rules.painStop, phase.painStop);
    }
  }
  rules.cautions = [...new Set(rules.cautions)];
  rules.notes = [...new Set(rules.notes)];
  return related ? rules : NO_RULES;
}

/**
 * Plain-language warnings if a set goes past a limit. An empty list means the
 * set is within everything the plan says.
 */
export function limitWarnings(
  rules: ExerciseRules,
  set: Pick<SetValues, 'weightKg' | 'reps'>,
  setNumber: number,
  units: Units,
): string[] {
  const out: string[] = [];
  const weight = (kg: number) => formatWeight(kg, units, true);
  if (rules.blocked !== null) out.push('Your rehab plan blocks this exercise.');
  if (set.weightKg !== null) {
    const load = rules.prescription?.loadKg ?? null;
    if (rules.maxLoadKg !== null && heavier(set.weightKg, rules.maxLoadKg)) {
      out.push(`${weight(set.weightKg)} is over the ${weight(rules.maxLoadKg)} limit in your rehab plan.`);
    } else if (load !== null && heavier(set.weightKg, load)) {
      out.push(`${weight(set.weightKg)} is more than the ${weight(load)} your plan prescribes.`);
    }
  }
  if (rules.maxReps !== null && set.reps !== null && set.reps > rules.maxReps) {
    out.push(`${set.reps} reps is over the limit of ${rules.maxReps} in your rehab plan.`);
  }
  if (rules.maxSets !== null && setNumber > rules.maxSets) {
    out.push(`Set ${setNumber} is past the ${rules.maxSets} sets your rehab plan allows.`);
  }
  return out;
}

/** The heaviest weight the plan allows for this exercise, if it names one. */
export function loadCeiling(rules: ExerciseRules): number | null {
  return tighter(rules.maxLoadKg, rules.prescription?.loadKg ?? null);
}

/** Would this change let the user do more than before? Then it needs a yes from the clinician. */
export function isLoosening(before: RehabLimit | null, after: RehabLimit | null): boolean {
  if (before === null) return false;
  if (after === null) return before.type !== 'note';
  if (before.type === 'note' && after.type === 'note') return false;
  if (
    before.type !== after.type ||
    before.exerciseId !== after.exerciseId ||
    before.muscle !== after.muscle
  ) {
    return true;
  }
  if (before.type === 'weightBearing') return before.note !== after.note;
  if (before.value === null) return false;
  return after.value === null || after.value > before.value;
}

/** Same question for a prescription: more load, sets or reps than before? */
export function isHeavierPrescription(
  before: RehabPrescription | null,
  after: RehabPrescription,
): boolean {
  if (before === null) return true;
  const more = (a: number | null, b: number | null) => b !== null && (a === null || b > a);
  return (
    before.exerciseId !== after.exerciseId ||
    more(before.loadKg, after.loadKg) ||
    (before.loadKg !== null && after.loadKg === null) ||
    after.sets > before.sets ||
    more(before.repMax, after.repMax) ||
    more(before.seconds, after.seconds) ||
    more(before.perWeek, after.perWeek)
  );
}

/**
 * Everything in a changed plan that lets the user do more than before, in plain
 * words. Not empty = save it only after the user confirms their clinician
 * agreed. Every change to a plan goes through this one check.
 */
export function planLoosenings(before: RehabPlan, after: RehabPlan): string[] {
  const out: string[] = [];
  if (before.status !== 'active') return out;
  if (after.status !== 'active') return ['None of this plan’s limits apply any more.'];
  if (before.muscles.some((m) => !after.muscles.includes(m))) {
    out.push('The app stops holding back on some muscles.');
  }
  const was = currentPhase(before);
  const now = currentPhase(after);
  if (!was) return out;
  if (!now) return [...out, 'There are no limits left.'];
  if (was.id !== now.id) {
    return [...out, `The limits of “${now.name}” replace those of “${was.name}”.`];
  }
  if (now.painStop > was.painStop) out.push(`Pain may go higher before you stop: ${now.painStop} instead of ${was.painStop}.`);
  if (now.selfProgress && !was.selfProgress) out.push('The app may suggest more weight again.');
  if (now.approvedOn !== null && was.approvedOn === null) out.push('The exercises in this phase start to count as prescribed.');
  if (was.limits.some((l) => isLoosening(l, now.limits.find((x) => x.id === l.id) ?? null))) {
    out.push('A limit gets looser or goes away.');
  }
  if (
    now.approvedOn !== null &&
    now.prescriptions.some((p) => isHeavierPrescription(was.prescriptions.find((x) => x.id === p.id) ?? null, p))
  ) {
    out.push('You’ll do more than what was prescribed before.');
  }
  return out;
}

/** A new phase starts from the limits of the one before, and unapproved. */
export function followingPhase(plan: RehabPlan, newId: () => Id): RehabPhase {
  const last = plan.phases.at(-1);
  return {
    id: newId(),
    name: `Phase ${plan.phases.length + 1}`,
    startDay: null,
    endDay: null,
    approvedOn: null,
    painStop: last?.painStop ?? PAIN_STOP_DEFAULT,
    selfProgress: false,
    note: '',
    limits: (last?.limits ?? []).map((l) => ({ ...l, id: newId() })),
    prescriptions: (last?.prescriptions ?? []).map((p) => ({ ...p, id: newId() })),
  };
}

export const LIMIT_NAMES: Record<RehabLimit['type'], string> = {
  block: 'Not allowed',
  maxLoad: 'Weight limit',
  maxReps: 'Rep limit',
  maxSets: 'Set limit',
  maxRange: 'Range of motion limit',
  weightBearing: 'Weight-bearing',
  note: 'Note',
};

/** One line describing a limit: "Leg press: no more than 40 kg". */
export function describeLimit(
  limit: RehabLimit,
  exerciseName: (id: Id) => string,
  units: Units,
): string {
  const what =
    limit.exerciseId !== null
      ? exerciseName(limit.exerciseId)
      : limit.muscle !== null
        ? `${MUSCLE_NAMES[limit.muscle]} exercises`
        : null;
  const value = limit.value;
  const rule = (() => {
    switch (limit.type) {
      case 'block':
        return 'not allowed';
      case 'maxLoad':
        return value === null ? 'weight limited' : `no more than ${formatWeight(value, units, true)}`;
      case 'maxReps':
        return value === null ? 'reps limited' : `no more than ${value} reps`;
      case 'maxSets':
        return value === null ? 'sets limited' : `no more than ${value} sets`;
      case 'maxRange':
        return value === null ? 'range limited' : `bend no further than ${formatNumber(value)}°`;
      case 'weightBearing':
        return limit.note.trim() || 'weight-bearing limited';
      case 'note':
        return limit.note.trim();
    }
  })();
  const line = what ? `${what}: ${rule}` : rule.charAt(0).toUpperCase() + rule.slice(1);
  const extra =
    limit.type !== 'note' && limit.type !== 'weightBearing' && limit.note.trim()
      ? `. ${limit.note.trim()}`
      : '';
  return line + extra;
}

// -------------------------------------------------------------- red flags

export const FLAG_NAMES: Record<FlagKind, string> = {
  givingWay: 'The joint gave way',
  locking: 'The joint locked or got stuck',
  severeSwelling: 'Severe swelling',
  risingPain: `Pain has gone up ${RISING_PAIN_DAYS} days in a row`,
  newInjury: 'A new injury',
};

/**
 * Warning signs in a check-in. "Rising pain" means check-ins on three days in
 * a row, each worse than the one before.
 */
export function redFlags(
  checkIn: CheckIn,
  others: readonly CheckIn[],
): { kind: FlagKind; detail: string }[] {
  const flags: { kind: FlagKind; detail: string }[] = [];
  if (checkIn.newInjury) flags.push({ kind: 'newInjury', detail: 'You reported a new injury.' });
  if (checkIn.givingWay) flags.push({ kind: 'givingWay', detail: 'You reported the joint giving way.' });
  if (checkIn.locking) flags.push({ kind: 'locking', detail: 'You reported the joint locking.' });
  if (checkIn.swelling === 'severe') {
    flags.push({ kind: 'severeSwelling', detail: 'You reported severe swelling.' });
  }

  const byDay = new Map(others.filter((c) => c.planId === checkIn.planId).map((c) => [c.day, c]));
  byDay.set(checkIn.day, checkIn);
  const run: number[] = [];
  for (let i = 0; i < RISING_PAIN_DAYS; i += 1) {
    const pain = byDay.get(addDays(checkIn.day, -i))?.pain ?? null;
    if (pain === null) break;
    run.unshift(pain);
  }
  const climbing =
    run.length === RISING_PAIN_DAYS && run.every((p, i) => i === 0 || p > (run[i - 1] as number));
  if (climbing) flags.push({ kind: 'risingPain', detail: `Pain went ${run.join(', then ')}.` });
  return flags;
}

// ------------------------------------------------------------- milestones

export const MILESTONES: Record<
  MilestoneKind,
  { name: string; unit: string; hint: string; compare: 'percent' | 'difference' | 'none' }
> = {
  extension: {
    name: 'Straightening (extension)',
    unit: '°',
    hint: 'Degrees short of fully straight. 0 is straight.',
    compare: 'difference',
  },
  flexion: { name: 'Bending (flexion)', unit: '°', hint: 'How far it bends.', compare: 'difference' },
  quadStrength: { name: 'Quad strength', unit: 'kg', hint: 'From your clinician’s test.', compare: 'percent' },
  hamstringStrength: {
    name: 'Hamstring strength',
    unit: 'kg',
    hint: 'From your clinician’s test.',
    compare: 'percent',
  },
  hop: { name: 'Single-leg hop', unit: 'cm', hint: 'Only when your clinician has cleared hopping.', compare: 'percent' },
  balance: { name: 'Single-leg balance', unit: 's', hint: 'Seconds held.', compare: 'percent' },
  custom: { name: 'Something else', unit: '', hint: '', compare: 'percent' },
};

/** Recovering side as a percentage of the other side, or null if it can't be worked out. */
export function symmetryPercent(
  m: Pick<Milestone, 'left' | 'right'>,
  injured: Side | null,
): number | null {
  if (injured === null || m.left === null || m.right === null) return null;
  const [hurt, good] = injured === 'left' ? [m.left, m.right] : [m.right, m.left];
  return good > 0 ? (hurt / good) * 100 : null;
}
