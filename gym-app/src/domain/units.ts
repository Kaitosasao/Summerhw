import type { MeasurementKind, Units } from './types';

export const KG_PER_LB = 0.45359237;
export const CM_PER_INCH = 2.54;
export const METERS_PER_MILE = 1609.344;

/** Two weights closer than this are the same weight (float noise only). */
const SAME_WEIGHT_KG = 0.01;

export function sameWeight(a: number, b: number): boolean {
  return Math.abs(a - b) < SAME_WEIGHT_KG;
}

/** a is heavier than b by more than rounding noise. */
export function heavier(a: number, b: number): boolean {
  return a - b >= SAME_WEIGHT_KG;
}

export const weightUnit = (units: Units) => (units === 'metric' ? 'kg' : 'lb');
export const lengthUnit = (units: Units) => (units === 'metric' ? 'cm' : 'in');
export const distanceUnit = (units: Units) => (units === 'metric' ? 'km' : 'mi');

export function kgToDisplay(kg: number, units: Units): number {
  return units === 'metric' ? kg : kg / KG_PER_LB;
}

export function displayToKg(value: number, units: Units): number {
  return units === 'metric' ? value : value * KG_PER_LB;
}

export function cmToDisplay(cm: number, units: Units): number {
  return units === 'metric' ? cm : cm / CM_PER_INCH;
}

export function displayToCm(value: number, units: Units): number {
  return units === 'metric' ? value : value * CM_PER_INCH;
}

export function metersToDisplay(m: number, units: Units): number {
  return units === 'metric' ? m / 1000 : m / METERS_PER_MILE;
}

export function displayToMeters(value: number, units: Units): number {
  return units === 'metric' ? value * 1000 : value * METERS_PER_MILE;
}

const formatters = new Map<string, Intl.NumberFormat>();

/** Locale-aware number without needless zeros: 62.5, 60, 1,250. */
export function formatNumber(value: number, maxDecimals = 0, grouping = false): string {
  const key = `${maxDecimals}${grouping}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(undefined, {
      maximumFractionDigits: maxDecimals,
      useGrouping: grouping,
    });
    formatters.set(key, f);
  }
  // Avoid "-0".
  const rounded = Number(value.toFixed(maxDecimals));
  return f.format(rounded === 0 ? 0 : rounded);
}

/** Accepts "62.5", "62,5", " 62.5 ". Returns null for anything else. */
export function parseNumber(text: string): number | null {
  const cleaned = text.trim().replace(',', '.');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** Weight in the user's unit. Kilograms keep quarters, pounds keep halves. */
export function formatWeight(kg: number, units: Units, withUnit = false): string {
  const text = formatNumber(kgToDisplay(kg, units), units === 'metric' ? 2 : 1);
  return withUnit ? `${text} ${weightUnit(units)}` : text;
}

/** Large totals such as volume load: "12,450 kg". */
export function formatLoad(kg: number, units: Units, withUnit = true): string {
  const text = formatNumber(kgToDisplay(kg, units), 0, true);
  return withUnit ? `${text} ${weightUnit(units)}` : text;
}

export function formatDistance(m: number, units: Units, withUnit = true): string {
  const text = formatNumber(metersToDisplay(m, units), 2);
  return withUnit ? `${text} ${distanceUnit(units)}` : text;
}

/** Clock time for sets and timers: 0:45, 1:30, 1:02:33. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Length of a workout in words: "52 min", "1 h 5 min". */
export function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const rest = m % 60;
  return rest === 0 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 60)} h ${rest} min`;
}

export function measurementUnit(kind: MeasurementKind, units: Units): string {
  if (kind === 'weight') return weightUnit(units);
  if (kind === 'bodyFat') return '%';
  return lengthUnit(units);
}

export function measurementToDisplay(value: number, kind: MeasurementKind, units: Units): number {
  if (kind === 'weight') return kgToDisplay(value, units);
  if (kind === 'bodyFat') return value;
  return cmToDisplay(value, units);
}

export function measurementFromDisplay(value: number, kind: MeasurementKind, units: Units): number {
  if (kind === 'weight') return displayToKg(value, units);
  if (kind === 'bodyFat') return value;
  return displayToCm(value, units);
}

export function formatMeasurement(
  value: number,
  kind: MeasurementKind,
  units: Units,
  withUnit = true,
): string {
  const text = formatNumber(measurementToDisplay(value, kind, units), 1);
  if (!withUnit) return text;
  const unit = measurementUnit(kind, units);
  return unit === '%' ? `${text}%` : `${text} ${unit}`;
}
