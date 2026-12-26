import { directMuscles } from './muscles';
import type { Metric, MuscleWeights, SetValues, Side, Units, WorkoutSet } from './types';
import { formatClock, formatDistance, formatWeight, sameWeight } from './units';

/** Sets, targets and rests in words, so every screen says them the same way. */

export const SIDE_NAMES: Record<Side, string> = { left: 'Left', right: 'Right' };

/** Extra weight on a bodyweight exercise: "+10 kg", "−20 kg". Empty for none. */
export function describeExtraWeight(weightKg: number | null, units: Units): string {
  if (weightKg === null || sameWeight(weightKg, 0)) return '';
  const text = formatWeight(Math.abs(weightKg), units, true);
  return weightKg > 0 ? `+${text}` : `−${text}`;
}

/** What was done in one set: "80 kg × 8", "12 reps", "+10 kg × 8", "0:45", "2.5 km in 12:30". */
export function describeSet(set: SetValues, metric: Metric, units: Units): string {
  const { weightKg, reps, seconds, meters } = set;
  const count = `${reps ?? 0} ${reps === 1 ? 'rep' : 'reps'}`;
  switch (metric) {
    case 'weightReps':
      return weightKg === null ? count : `${formatWeight(weightKg, units, true)} × ${reps ?? 0}`;
    case 'reps': {
      const extra = describeExtraWeight(weightKg, units);
      return extra ? `${extra} × ${reps ?? 0}` : count;
    }
    case 'time': {
      const extra = describeExtraWeight(weightKg, units);
      const time = formatClock(seconds ?? 0);
      return extra ? `${time} with ${extra}` : time;
    }
    case 'cardio': {
      const far = meters !== null && meters > 0 ? formatDistance(meters, units) : '';
      const long = seconds !== null && seconds > 0 ? formatClock(seconds) : '';
      if (far && long) return `${far} in ${long}`;
      return far || long || 'No time or distance';
    }
  }
}

/**
 * Several sets in one line. Sets with the same weight are joined:
 * "80 kg × 8, 8, 7", "60 kg × 10 · 70 kg × 8". Leaves out warm-ups.
 */
export function describeSets(sets: readonly WorkoutSet[], metric: Metric, units: Units): string {
  const work = sets.filter((s) => s.kind !== 'warmup');
  const split = work.some((s) => s.side !== null);
  if (split) {
    return (['left', 'right'] as const)
      .map((side) => {
        const own = work.filter((s) => s.side === side).map((s) => ({ ...s, side: null }));
        return own.length > 0 ? `${SIDE_NAMES[side]} ${describeSets(own, metric, units)}` : '';
      })
      .concat(describeSets(work.filter((s) => s.side === null), metric, units))
      .filter(Boolean)
      .join(' · ');
  }
  if (metric === 'time' || metric === 'cardio') {
    return work.map((s) => describeSet(s, metric, units)).join(', ');
  }
  const parts: string[] = [];
  let last: WorkoutSet | null = null;
  for (const set of work) {
    const same =
      last !== null &&
      (last.weightKg === set.weightKg ||
        (last.weightKg !== null && set.weightKg !== null && sameWeight(last.weightKg, set.weightKg)));
    if (same) parts[parts.length - 1] += `, ${set.reps ?? 0}`;
    else {
      const extra =
        metric === 'reps'
          ? describeExtraWeight(set.weightKg, units)
          : set.weightKg === null
            ? ''
            : formatWeight(set.weightKg, units, true);
      parts.push(extra ? `${extra} × ${set.reps ?? 0}` : `${set.reps ?? 0}`);
    }
    last = set;
  }
  // A bare list of numbers needs a word with it.
  const plain = work.every((s) => s.weightKg === null || (metric === 'reps' && sameWeight(s.weightKg, 0)));
  return plain && parts.length > 0 ? `${parts.join(', ')} reps` : parts.join(' · ');
}

/** "8–12", "5", "from 8", or null when no reps are set. */
export function describeReps(min: number | null, max: number | null): string | null {
  if (min !== null && max !== null) return min === max ? `${min}` : `${min}–${max}`;
  if (min !== null) return `from ${min}`;
  return max === null ? null : `up to ${max}`;
}

/** What to aim for: "3 × 8–12", "3 × 0:30", "3 sets". */
export function describeTarget(target: {
  sets: number;
  repMin: number | null;
  repMax: number | null;
  seconds: number | null;
}): string {
  const what = target.seconds === null ? describeReps(target.repMin, target.repMax) : formatClock(target.seconds);
  if (what !== null) return `${target.sets} × ${what}`;
  return `${target.sets} ${target.sets === 1 ? 'set' : 'sets'}`;
}

/** Rest between sets: "No rest", "45 s", "1:30 min". */
export function describeRest(seconds: number): string {
  if (seconds <= 0) return 'No rest';
  return seconds < 60 ? `${seconds} s` : `${formatClock(seconds)} min`;
}

/** The muscles an exercise mainly trains, for a line under its name: "Chest", "Quads, glutes". */
export function describeMuscles(muscles: MuscleWeights, names: Record<string, string>): string {
  const direct = directMuscles(muscles).map((m) => names[m] ?? m);
  const text = direct.map((n) => n.toLowerCase()).join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
