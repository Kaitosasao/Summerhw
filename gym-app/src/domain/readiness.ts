import { BASELINE_DAYS, BASELINE_MIN_DAYS } from './defaults';
import { addDays } from './dates';
import type { DayKey, HealthDay } from './types';
import { formatMinutes, formatNumber } from './units';

/**
 * Compares today's resting heart rate, HRV and sleep with the user's own last
 * 28 days. It's a trend, not a diagnosis. For each reading, within one standard
 * deviation is normal, one to two is somewhat low, more than two is low. Only
 * the unhelpful direction counts (low HRV, high resting heart rate, short
 * sleep).
 *
 * On its own, a reading is past one deviation about one day in six for no
 * reason at all, so the overall status looks at all three together.
 */

export type HealthMetric = 'hrvMs' | 'restingHr' | 'sleepMin';
export type ReadinessLevel = 'normal' | 'somewhatLow' | 'low' | 'unknown';

export const HEALTH_METRICS: Record<
  HealthMetric,
  { name: string; lowIsBad: boolean; format: (v: number) => string }
> = {
  hrvMs: { name: 'HRV', lowIsBad: true, format: (v) => `${formatNumber(v)} ms` },
  restingHr: { name: 'Resting heart rate', lowIsBad: false, format: (v) => `${formatNumber(v)} bpm` },
  sleepMin: { name: 'Sleep', lowIsBad: true, format: formatMinutes },
};

export interface Baseline {
  /** Plain average, for showing. */
  average: number;
  days: number;
  /** How many deviations a value is on the unhelpful side. Negative = better. */
  score: (value: number) => number;
}

/**
 * Someone whose numbers barely move would trip the alarm on tiny changes, so
 * the spread is never treated as smaller than this.
 */
const SMALLEST_DEVIATION: Record<HealthMetric, number> = {
  hrvMs: 0.06, // on the log scale, so about 6%
  restingHr: 1.5,
  sleepMin: 25,
};

/** HRV is skewed, so it's compared on a log scale, as studies do. */
const toScale = (metric: HealthMetric, value: number): number =>
  metric === 'hrvMs' ? Math.log(Math.max(1, value)) : value;

export function valuesBetween(
  days: readonly HealthDay[],
  metric: HealthMetric,
  from: DayKey,
  to: DayKey,
): number[] {
  return days
    .filter((d) => d.day >= from && d.day <= to)
    .map((d) => d[metric])
    .filter((v): v is number => v !== null);
}

export function average(values: readonly number[]): number | null {
  return values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length;
}

/** The 28 days before `day` (that day itself not included). */
export function baselineFor(
  days: readonly HealthDay[],
  metric: HealthMetric,
  day: DayKey,
): Baseline | null {
  const values = valuesBetween(days, metric, addDays(day, -BASELINE_DAYS), addDays(day, -1));
  if (values.length < BASELINE_MIN_DAYS) return null;
  const scaled = values.map((v) => toScale(metric, v));
  const mean = average(scaled) as number;
  const variance = scaled.reduce((s, v) => s + (v - mean) ** 2, 0) / (scaled.length - 1);
  const deviation = Math.max(Math.sqrt(variance), SMALLEST_DEVIATION[metric]);
  const direction = HEALTH_METRICS[metric].lowIsBad ? -1 : 1;
  return {
    average: average(values) as number,
    days: values.length,
    score: (value) => ((toScale(metric, value) - mean) / deviation) * direction,
  };
}

export interface MetricReadiness {
  metric: HealthMetric;
  value: number | null;
  week: number | null;
  baseline: Baseline | null;
  level: ReadinessLevel;
}

export function metricReadiness(
  days: readonly HealthDay[],
  metric: HealthMetric,
  day: DayKey,
): MetricReadiness {
  const value = days.find((d) => d.day === day)?.[metric] ?? null;
  const baseline = baselineFor(days, metric, day);
  const week = average(valuesBetween(days, metric, addDays(day, -6), day));
  let level: ReadinessLevel = 'unknown';
  if (value !== null && baseline !== null) {
    const score = baseline.score(value);
    level = score > 2 ? 'low' : score > 1 ? 'somewhatLow' : 'normal';
  }
  return { metric, value, week, baseline, level };
}

export interface Readiness {
  level: ReadinessLevel;
  metrics: MetricReadiness[];
  /** What the level is based on, in one sentence. */
  reason: string;
}

export const READINESS_TEXT: Record<ReadinessLevel, string> = {
  normal: 'In your usual range',
  somewhatLow: 'A bit below usual',
  low: 'Well below usual',
  unknown: 'Not enough data yet',
};

const POINTS: Record<ReadinessLevel, number> = { unknown: 0, normal: 0, somewhatLow: 1, low: 2 };

/**
 * The day's overall status. One reading slightly off stays "normal"; it takes
 * two of them, or one far off, to move it.
 */
export function readinessOn(days: readonly HealthDay[], day: DayKey): Readiness {
  const metrics = (['hrvMs', 'restingHr', 'sleepMin'] as const).map((m) =>
    metricReadiness(days, m, day),
  );
  const known = metrics.filter((m) => m.level !== 'unknown');
  const points = known.reduce((sum, m) => sum + POINTS[m.level], 0);
  const level: ReadinessLevel =
    known.length === 0 ? 'unknown' : points >= 3 ? 'low' : points === 2 ? 'somewhatLow' : 'normal';
  const off = known.filter((m) => m.level !== 'normal');
  let reason: string;
  if (known.length === 0) {
    reason = metrics.some((m) => m.value !== null)
      ? `The app needs ${BASELINE_MIN_DAYS} days of data before it can say what's normal for you.`
      : 'No reading for this day yet.';
  } else if (off.length === 0) {
    reason = 'Close to your 28-day average.';
  } else {
    reason = `${off
      .map((m) => {
        const info = HEALTH_METRICS[m.metric];
        return `${info.name} ${info.format(m.value as number)}, usually ${info.format((m.baseline as Baseline).average)}`;
      })
      .join('. ')}.`;
  }
  return { level, metrics, reason };
}
