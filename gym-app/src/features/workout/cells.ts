import type { ValueKey } from '@/domain/prefill';
import type { Metric, Units } from '@/domain/types';
import {
  displayToKg,
  displayToMeters,
  distanceUnit,
  formatClock,
  formatDistance,
  formatWeight,
  parseNumber,
  weightUnit,
} from '@/domain/units';

/** What the number pad does with keys, and how set values look in their cells. */

export const FIELD_NAMES: Record<ValueKey, string> = {
  weightKg: 'Weight',
  reps: 'Reps',
  seconds: 'Time',
  meters: 'Distance',
};

/** Heading above a column of cells. */
export function columnName(field: ValueKey, metric: Metric, units: Units): string {
  if (field === 'weightKg') return metric === 'weightReps' ? weightUnit(units) : `+${weightUnit(units)}`;
  if (field === 'meters') return distanceUnit(units);
  return FIELD_NAMES[field];
}

export function showValue(field: ValueKey, value: number, units: Units): string {
  switch (field) {
    case 'weightKg':
      return formatWeight(value, units).replace('-', '−');
    case 'reps':
      return String(value);
    case 'seconds':
      return formatClock(value);
    case 'meters':
      return formatDistance(value, units, false);
  }
}

/** Digits typed for a time count from the right, like on a microwave: 130 is 1:30. */
const secondsFromDigits = (digits: string): number => {
  const n = Number(digits || '0');
  return Math.floor(n / 100) * 60 + (n % 100);
};

/** What the typed text means, or null while it's empty. */
export function textToValue(field: ValueKey, text: string, units: Units): number | null {
  if (field === 'seconds') return text === '' ? null : secondsFromDigits(text);
  const n = parseNumber(text.replace('−', '-'));
  if (n === null) return null;
  if (field === 'weightKg') return displayToKg(n, units);
  if (field === 'meters') return displayToMeters(n, units);
  return Math.round(n);
}

/** How half-typed text looks in the cell. */
export function showText(field: ValueKey, text: string): string {
  if (field !== 'seconds') return text;
  const digits = text.padStart(3, '0');
  return `${Number(digits.slice(0, -2))}:${digits.slice(-2)}`;
}

/** The text after a key: a digit, '.' or 'back'. Ignores keys that make no sense. */
export function typeKey(field: ValueKey, text: string, key: string): string {
  if (key === 'back') return text.slice(0, -1);
  if (key === '.') {
    if (field === 'reps' || field === 'seconds' || text.includes('.')) return text;
    return text === '' || text === '−' ? `${text}0.` : `${text}.`;
  }
  if (!/^\d$/.test(key)) return text;
  const next = text === '0' ? key : text === '−0' ? `−${key}` : text + key;
  const [whole = '', part = ''] = next.replace('−', '').split('.');
  if (field === 'reps') return whole.length > 3 ? text : next;
  if (field === 'seconds') return text === '' && key === '0' ? '' : next.length > 5 ? text : next;
  return whole.length > 4 || part.length > 2 ? text : next;
}

/** One tap on minus or plus. Lands on whole steps and never below zero, except for assistance. */
export function stepValue(value: number | null, step: number, direction: 1 | -1, canBeNegative: boolean): number {
  const next = (value ?? 0) + step * direction;
  const clean = Math.abs(next) < 1e-6 ? 0 : next;
  return canBeNegative ? clean : Math.max(0, clean);
}
