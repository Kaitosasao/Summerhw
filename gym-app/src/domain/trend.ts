import { addDays, daysBetween } from './dates';
import type { DayKey } from './types';

export interface DayValue {
  day: DayKey;
  value: number;
}

/**
 * Average of the last `window` days for each day that has a value. Smooths out
 * daily swings such as water weight.
 */
export function rollingAverage(points: readonly DayValue[], window = 7): DayValue[] {
  const sorted = [...points].sort((a, b) => (a.day < b.day ? -1 : 1));
  return sorted.map((p) => {
    const from = addDays(p.day, -(window - 1));
    const inside = sorted.filter((q) => q.day >= from && q.day <= p.day);
    return { day: p.day, value: inside.reduce((s, q) => s + q.value, 0) / inside.length };
  });
}

/**
 * Straight-line change per week through the points, or null if there are fewer
 * than three or they cover under two weeks.
 */
export function changePerWeek(points: readonly DayValue[]): number | null {
  if (points.length < 3) return null;
  const sorted = [...points].sort((a, b) => (a.day < b.day ? -1 : 1));
  const first = sorted[0] as DayValue;
  const last = sorted[sorted.length - 1] as DayValue;
  if (daysBetween(first.day, last.day) < 14) return null;
  const xs = sorted.map((p) => daysBetween(first.day, p.day));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = sorted.reduce((a, p) => a + p.value, 0) / sorted.length;
  let top = 0;
  let bottom = 0;
  sorted.forEach((p, i) => {
    const dx = (xs[i] as number) - mx;
    top += dx * (p.value - my);
    bottom += dx * dx;
  });
  return bottom === 0 ? null : (top / bottom) * 7;
}
