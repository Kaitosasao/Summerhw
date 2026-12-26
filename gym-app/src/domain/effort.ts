import type { EffortScale } from './types';
import { formatNumber } from './units';

/**
 * Effort is stored as RPE (rating of perceived exertion). RIR, "reps in
 * reserve", is the same thing counted the other way: RIR 2 = RPE 8.
 */
export const RPE_MIN = 5;
export const RPE_MAX = 10;

export function clampRpe(rpe: number): number {
  return Math.min(RPE_MAX, Math.max(RPE_MIN, Math.round(rpe * 2) / 2));
}

export function effortName(scale: EffortScale): string {
  return scale === 'rir' ? 'RIR' : 'RPE';
}

/** Just the number in the user's scale. */
export function formatEffort(rpe: number, scale: EffortScale): string {
  return formatNumber(scale === 'rir' ? RPE_MAX - rpe : rpe, 1);
}

/** "RIR 2" or "RPE 8". */
export function effortText(rpe: number, scale: EffortScale): string {
  return `${effortName(scale)} ${formatEffort(rpe, scale)}`;
}

export interface EffortChoice {
  rpe: number;
  label: string;
  hint: string;
}

const HINTS: Record<number, string> = {
  10: 'Nothing left',
  9.5: 'Maybe one more',
  9: 'One more rep',
  8.5: 'One, maybe two',
  8: 'Two more reps',
  7.5: 'Two, maybe three',
  7: 'Three more reps',
  6.5: 'Three, maybe four',
  6: 'Four more reps',
  5: 'Five or more',
};

export function effortChoices(scale: EffortScale): EffortChoice[] {
  const steps =
    scale === 'rir' ? [10, 9, 8, 7, 6, 5] : [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
  return steps.map((rpe) => ({
    rpe,
    label: scale === 'rir' && rpe === 5 ? '5+' : formatEffort(rpe, scale),
    hint: HINTS[rpe] ?? '',
  }));
}

export function effortHint(rpe: number): string {
  return HINTS[rpe] ?? '';
}

/** Average of the rated values, or null when nothing was rated. */
export function averageRpe(sets: readonly { rpe: number | null }[]): number | null {
  const rated = sets.map((s) => s.rpe).filter((r): r is number => r !== null);
  if (rated.length === 0) return null;
  return rated.reduce((a, b) => a + b, 0) / rated.length;
}
